// Bridge Breaker — the physics: an XPBD truss solver written from scratch.
// Nodes are Verlet particles; members are distance constraints solved with
// extended position-based dynamics, so a long truss converges instead of sagging
// like a rope. Each member carries a Lagrange multiplier whose size IS the force
// it exerts (multiplier / dt^2), and a member snaps — with debris — only after
// 0.12 s above its rated strength, so a brief jolt does not kill a bridge that
// can hold the load. The truck's weight is applied as a real force spread over
// the three nearest deck nodes, the way a deck spreads an axle load, so a weak
// bridge sags, reddens and collapses in front of the player instead of failing
// on a number.
import {
  GORGE, GRAVITY, PARTS, SOLVER_PASSES, SUBSTEPS, TRUCK,
} from './config.js';
import { range } from './random.js';

export const EVENT_BREAK = 1;
export const EVENT_COLLAPSE = 2;
export const EVENT_TRUCK_FELL = 4;

/** Air drag on the Verlet velocity, per substep. */
const DAMPING = 0.97;
/** A member snaps only when its stress ratio passes this (1.0 = its rated strength). */
const BREAK_AT = 1.0;
/** Seconds a member must sit above its rating before it snaps. */
const OVERLOAD_TIME = 0.12;

/** The live endpoint positions of a member (pillars end on a fixed ground anchor). */
export function memberEnds(bridge, member) {
  const a = bridge.nodes[member.a];
  const b = member.b >= 1000
    ? bridge.groundAnchors[member.b - 1000]
    : bridge.nodes[member.b];
  return { a, b };
}

/** The deck height under x, interpolated from the two nearest live deck nodes. */
export function deckHeightAt(bridge, x) {
  let left = null;
  let right = null;
  for (const node of bridge.nodes) {
    if (!node.deck || !node.live) continue;
    if (node.x <= x && (!left || node.x > left.x)) left = node;
    if (node.x >= x && (!right || node.x < right.x)) right = node;
  }
  if (!left && !right) return { y: GORGE.deckY, ok: false };
  if (!left) return { y: right.y, ok: Math.abs(right.x - x) < 120 };
  if (!right) return { y: left.y, ok: Math.abs(left.x - x) < 120 };
  if (left === right) return { y: left.y, ok: true };
  const t = (x - left.x) / (right.x - left.x);
  return { y: left.y + (right.y - left.y) * t, ok: true };
}

/** Push a burst of dust/splash particles at (x, y). */
function burst(bridge, rand, x, y, count, color, speed) {
  for (let i = 0; i < count; i += 1) {
    bridge.particles.push({
      x, y,
      vx: range(rand, -speed, speed),
      vy: range(rand, -speed, speed * 0.6),
      life: range(rand, 0.35, 0.8), maxLife: 0.8,
      size: range(rand, 2, 5), color,
    });
  }
}

/** Turn a snapped member into a falling, spinning debris segment. */
function spawnDebris(bridge, rand, member) {
  const { a, b } = memberEnds(bridge, member);
  if (!a || !b) return;
  const avx = (a.x - a.px) * 30;
  const avy = (a.y - a.py) * 30;
  const bvx = (b.x - b.px) * 30;
  const bvy = (b.y - b.py) * 30;
  bridge.debris.push({
    x1: a.x, y1: a.y, x2: b.x, y2: b.y,
    vx: (avx + bvx) / 2 + range(rand, -30, 30),
    vy: (avy + bvy) / 2 + range(rand, -40, 10),
    vr: range(rand, -3.5, 3.5), rot: 0,
    type: member.type, life: 3,
  });
  burst(bridge, rand, (a.x + b.x) / 2, (a.y + b.y) / 2, 7, '#b9a68f', 90);
  bridge.brokenCount += 1;
}

/** One solver substep: integrate, pull the members back to length, measure force. */
function substep(bridge, dt, rand, truck) {
  let events = 0;
  // The truck's weight presses on the deck, spread over the three nearest live
  // deck nodes, weighted by closeness, the way a real deck spreads an axle load.
  const truckNodes = [];
  if (truck && truck.active && !truck.falling) {
    const near = bridge.nodes
      .filter((n) => n.deck && n.live && Math.abs(n.x - truck.x) < 150)
      .sort((p, q) => Math.abs(p.x - truck.x) - Math.abs(q.x - truck.x))
      .slice(0, 3);
    const weights = near.map((n) => 1 / (Math.abs(n.x - truck.x) + 20));
    const wTotal = weights.reduce((s, w) => s + w, 0) || 1;
    near.forEach((n, i) => truckNodes.push({ node: n, share: weights[i] / wTotal }));
  }

  for (const node of bridge.nodes) {
    if (!node.live || node.fixed) continue;
    let ax = 0;
    let ay = GRAVITY;
    for (const entry of truckNodes) {
      if (entry.node === node) {
        ay += (entry.share * truck.massKg * GRAVITY) / node.mass;
      }
    }
    const nx = node.x + (node.x - node.px) * DAMPING + ax * dt * dt;
    const ny = node.y + (node.y - node.py) * DAMPING + ay * dt * dt;
    node.px = node.x;
    node.py = node.y;
    node.x = nx;
    node.y = ny;
  }

  // XPBD: each member carries a Lagrange multiplier lambda that accumulates
  // over the passes of one substep. The force the member exerts is lambda / dt^2
  // (the impulse it applied, per unit time squared) — a real, stable load reading
  // even for a stiff truss whose residual stretch is nearly zero. Compliance alpha
  // (per material) lets the truss flex a visible amount under load instead of
  // pretending to be infinitely rigid.
  for (const member of bridge.members) member.lambda = 0;
  for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
    for (const member of bridge.members) {
      if (member.broken) continue;
      const { a, b } = memberEnds(bridge, member);
      if (!a || !b) continue;
      const part = PARTS[member.type];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 0.0001;
      const err = len - member.rest;
      if (part.tensionOnly && err < 0) continue; // a slack cable pulls nothing
      const wa = a.fixed ? 0 : 1 / a.mass;
      const wb = b.fixed ? 0 : 1 / (b.mass ?? 1);
      const wSum = wa + wb;
      if (wSum === 0) continue;
      const alphaTilde = part.compliance / (dt * dt);
      const dLambda = (-err - alphaTilde * member.lambda) / (wSum + alphaTilde);
      member.lambda += dLambda;
      const ux = dx / len;
      const uy = dy / len;
      if (!a.fixed) {
        a.x -= dLambda * wa * ux;
        a.y -= dLambda * wa * uy;
      }
      if (!b.fixed) {
        b.x += dLambda * wb * ux;
        b.y += dLambda * wb * uy;
      }
    }
  }

  // The riverbed stops anything that falls into it.
  for (const node of bridge.nodes) {
    if (!node.live || node.fixed) continue;
    if (node.y > GORGE.riverY - 4) {
      node.y = GORGE.riverY - 4;
      node.py = node.y;
      node.px += (node.x - node.px) * 0.6; // friction on the riverbed
    }
  }

  // Turn each member's multiplier into a force, and snap members that sit above
  // their rating for longer than a brief jolt.
  const dt2 = dt * dt;
  for (const member of bridge.members) {
    if (member.broken) continue;
    const { a, b } = memberEnds(bridge, member);
    if (!a || !b) continue;
    const part = PARTS[member.type];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const strain = (len - member.rest) / member.rest;
    member.signed = part.tensionOnly && strain < 0 ? 0 : strain;
    const force = Math.abs(member.lambda) / dt2;
    member.force = Math.max(member.force, force);
    member.stress = Math.max(member.stress, force / part.strength);
    if (member.stress > BREAK_AT) {
      member.over = (member.over ?? 0) + dt;
      if (member.over > OVERLOAD_TIME) {
        member.broken = true;
        spawnDebris(bridge, rand, member);
        events |= EVENT_BREAK;
      }
    } else {
      member.over = 0;
    }
  }
  return events;
}

/** Debris and particles fall, spin, splash and fade. */
function stepDebris(bridge, dt, rand) {
  for (const piece of bridge.debris) {
    piece.vy += GRAVITY * dt;
    const mx = (piece.x1 + piece.x2) / 2;
    const my = (piece.y1 + piece.y2) / 2;
    const hx = (piece.x2 - piece.x1) / 2;
    const hy = (piece.y2 - piece.y1) / 2;
    const nmx = mx + piece.vx * dt;
    const nmy = my + piece.vy * dt;
    piece.rot += piece.vr * dt;
    const cos = Math.cos(piece.rot);
    const sin = Math.sin(piece.rot);
    const rx = hx * cos - hy * sin;
    const ry = hx * sin + hy * cos;
    piece.x1 = nmx - rx;
    piece.y1 = nmy - ry;
    piece.x2 = nmx + rx;
    piece.y2 = nmy + ry;
    piece.vx *= 0.995;
    piece.life -= dt;
    if (nmy > GORGE.riverY && piece.vy > 0) {
      burst(bridge, rand, nmx, GORGE.riverY, 6, '#7fb8d8', 70);
      piece.vy = -piece.vy * 0.25;
      piece.y1 -= 6;
      piece.y2 -= 6;
    }
  }
  bridge.debris = bridge.debris.filter((p) => p.life > 0 && p.y1 < 780 && p.y2 < 780);
  for (const particle of bridge.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += GRAVITY * 0.4 * dt;
    particle.life -= dt;
  }
  bridge.particles = bridge.particles.filter((p) => p.life > 0);
}

/**
 * Advance the bridge `dt` seconds under gravity and the truck's weight.
 * Returns EVENT_* flags: a member snapped, the bridge gave way, the truck fell.
 */
export function stepPhysics(bridge, dt, rand, truck) {
  let events = 0;
  // Stress is this step's load, not history: clear it before the substeps refill it.
  for (const member of bridge.members) {
    member.force = 0;
    member.stress = 0;
  }
  const sub = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i += 1) {
    events |= substep(bridge, sub, rand, truck);
  }
  stepDebris(bridge, dt, rand);

  let collapsed = bridge.brokenCount >= 5;
  for (const node of bridge.nodes) {
    if (node.deck && node.live && !node.fixed && node.y > GORGE.deckY + 200) collapsed = true;
  }
  if (collapsed) events |= EVENT_COLLAPSE;
  if (truck && truck.active && !truck.falling) {
    const support = deckHeightAt(bridge, truck.x);
    if (!support.ok || support.y > GORGE.deckY + TRUCK.dropLimit) {
      truck.falling = true;
      events |= EVENT_TRUCK_FELL;
    }
  }
  return events;
}
