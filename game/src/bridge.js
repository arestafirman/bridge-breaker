// Bridge Breaker — the bridge itself: its grid of nodes, its members, the budget,
// and the build operations. No drawing and no physics here; physics.js moves these
// nodes, render.js draws them, builder.js calls these operations from clicks.
import {
  BUDGET, GORGE, GRID, MAX_MEMBER_LEN, MAX_PILLARS, PARTS, REFUND,
} from './config.js';

let nextMemberId = 1;

/** A node: a grid point that can hold members. `live` means it has at least one member. */
function makeNode(id, col, row, x, y, fixed, deck) {
  return {
    id, col, row, x, y, px: x, py: y, ox: x, oy: y,
    fixed, deck, live: fixed, mass: 8,
  };
}

/** A member: a beam, cable or pillar joining two nodes. */
function makeMember(a, b, type) {
  const part = PARTS[type];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    id: nextMemberId += 1,
    a: a.id, b: b.id, type,
    rest: Math.hypot(dx, dy),
    stress: 0, signed: 0, broken: false,
    cost: part.cost, mass: part.mass,
    correction: 0, force: 0, lambda: 0, over: 0,
  };
}

/** A fresh, empty bridge over the gorge, with cliff anchors and a riverbed below. */
export function createBridge() {
  const nodes = [];
  let id = 0;
  for (let col = 0; col < GRID.columns; col += 1) {
    const x = GRID.x0 + col * GRID.xStep;
    for (let row = 0; row < GRID.rowsY.length; row += 1) {
      const y = GRID.rowsY[row];
      const onCliff = x <= GORGE.leftEdge || x >= GORGE.rightEdge;
      nodes.push(makeNode(id, col, row, x, y, onCliff, row === 0));
      id += 1;
    }
  }
  // Fixed ground anchors under the riverbed, one per deck column, for pillars.
  const groundAnchors = [];
  for (let col = 0; col < GRID.columns; col += 1) {
    const x = GRID.x0 + col * GRID.xStep;
    groundAnchors.push({ id: 1000 + col, col, x, y: GORGE.riverY, fixed: true });
  }
  return {
    nodes,
    groundAnchors,
    members: [],
    debris: [],
    particles: [],
    budget: BUDGET,
    spent: 0,
    pillars: 0,
    brokenCount: 0,
  };
}

/** The node at grid (col, row), or null outside the grid. */
export function nodeAt(bridge, col, row) {
  if (col < 0 || col >= GRID.columns || row < 0 || row >= GRID.rowsY.length) return null;
  return bridge.nodes[row + col * GRID.rowsY.length];
}

/** The node nearest (x, y) within `radius` px, or null. */
export function nearestNode(bridge, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const node of bridge.nodes) {
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Recompute each node's mass and live flag from the members attached to it. */
export function refreshNodes(bridge) {
  for (const node of bridge.nodes) {
    node.mass = 8;
    node.live = node.fixed;
  }
  for (const member of bridge.members) {
    if (member.broken) continue;
    const a = bridge.nodes[member.a];
    const b = bridge.nodes[member.b];
    if (a) {
      a.mass += member.mass / 2;
      a.live = true;
    }
    if (b) {
      b.mass += member.mass / 2;
      b.live = true;
    }
  }
}

/** The member joining nodes a and b, if one already exists. */
export function findMember(bridge, aId, bId) {
  return bridge.members.find((m) => !m.broken
    && ((m.a === aId && m.b === bId) || (m.a === bId && m.b === aId))) ?? null;
}

/** Can nodes a and b be joined at all? Returns an error string, or null when fine. */
export function joinError(bridge, a, b, type) {
  if (!a || !b) return 'Pick two grid points';
  if (a.id === b.id) return 'Pick two different points';
  if (type === 'pillar') return 'Pillars stand on deck points only — see below';
  const len = Math.hypot(a.x - b.x, a.y - b.y);
  if (len > MAX_MEMBER_LEN) return 'Too far apart — join neighbours';
  if (findMember(bridge, a.id, b.id)) return 'Already joined';
  const part = PARTS[type];
  if (bridge.spent + part.cost > bridge.budget) return 'Over budget';
  return null;
}

/**
 * Join nodes a and b with `type`. Returns the new member, or an error string when
 * the join is not allowed (too far, duplicate, over budget).
 */
export function addMember(bridge, a, b, type) {
  const error = joinError(bridge, a, b, type);
  if (error) return error;
  const member = makeMember(a, b, type);
  bridge.members.push(member);
  bridge.spent += member.cost;
  refreshNodes(bridge);
  return member;
}

/**
 * Raise a stone pillar under deck node `node`: a member from the node straight down
 * to its fixed riverbed anchor. Returns the member or an error string.
 */
export function addPillar(bridge, node) {
  if (!node || !node.deck) return 'Pillars stand under deck points only';
  if (node.fixed) return 'That point is already on solid cliff';
  if (bridge.pillars >= MAX_PILLARS) return `Only ${MAX_PILLARS} pillars fit in the river`;
  const anchor = bridge.groundAnchors[node.col];
  if (bridge.members.some((m) => !m.broken && m.type === 'pillar' && m.a === node.id)) {
    return 'A pillar already stands here';
  }
  const part = PARTS.pillar;
  if (bridge.spent + part.cost > bridge.budget) return 'Over budget';
  const member = {
    id: nextMemberId += 1,
    a: node.id, b: anchor.id, type: 'pillar',
    rest: anchor.y - node.y,
    stress: 0, signed: 0, broken: false,
    cost: part.cost, mass: part.mass,
    correction: 0, force: 0, lambda: 0, over: 0,
  };
  bridge.members.push(member);
  bridge.spent += part.cost;
  bridge.pillars += 1;
  refreshNodes(bridge);
  return member;
}

/** Remove a member, refunding half its cost. */
export function removeMember(bridge, member) {
  const index = bridge.members.indexOf(member);
  if (index === -1) return false;
  bridge.members.splice(index, 1);
  bridge.spent = Math.max(0, bridge.spent - Math.floor(member.cost * REFUND));
  if (member.type === 'pillar') bridge.pillars = Math.max(0, bridge.pillars - 1);
  refreshNodes(bridge);
  return true;
}

/** The member whose line passes within `radius` px of (x, y), or null. */
export function nearestMember(bridge, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const member of bridge.members) {
    if (member.broken) continue;
    const a = member.a >= 1000
      ? bridge.groundAnchors[member.a - 1000]
      : bridge.nodes[member.a];
    const b = member.b >= 1000
      ? bridge.groundAnchors[member.b - 1000]
      : bridge.nodes[member.b];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
    const d = Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
    if (d < bestD) {
      bestD = d;
      best = member;
    }
  }
  return best;
}

/** Put every node back on its rest position and clear debris and particles. */
export function resetPose(bridge) {
  for (const node of bridge.nodes) {
    node.x = node.ox;
    node.y = node.oy;
    node.px = node.ox;
    node.py = node.oy;
    node.stress = 0;
  }
  for (const member of bridge.members) {
    member.stress = 0;
    member.signed = 0;
  }
  bridge.debris.length = 0;
  bridge.particles.length = 0;
  bridge.brokenCount = 0;
}

/** Remove every member and refund the whole build. */
export function clearBridge(bridge) {
  bridge.members.length = 0;
  bridge.spent = 0;
  bridge.pillars = 0;
  resetPose(bridge);
  refreshNodes(bridge);
}

/**
 * A deep Warren truss over the gap: steel deck chords, wood top chords two rows
 * up (140 px deep, so the chords carry half the force of a shallow truss),
 * alternating wood diagonals — the honest starting point a player can improve
 * on. Returns the members added, or an error string when the budget cannot cover it.
 */
export function autoTruss(bridge) {
  clearBridge(bridge);
  const deck = (col) => nodeAt(bridge, col, 0);
  const top = (col) => nodeAt(bridge, col, 2);
  const added = [];
  const place = (a, b, type) => {
    const got = addMember(bridge, a, b, type);
    if (typeof got === 'string') return got;
    added.push(got);
    return null;
  };
  for (let col = 0; col < GRID.columns - 1; col += 1) {
    const err = place(deck(col), deck(col + 1), 'steel')
      || place(top(col), top(col + 1), 'wood');
    if (err) return err;
  }
  for (let col = 0; col < GRID.columns - 1; col += 1) {
    const err = col % 2 === 0
      ? place(deck(col), top(col + 1), 'wood')
      : place(top(col), deck(col + 1), 'wood');
    if (err) return err;
  }
  return added;
}

/** Total mass of the built members, in kg. */
export function totalMass(bridge) {
  return bridge.members.reduce((sum, m) => sum + (m.broken ? 0 : m.mass), 0);
}

/** The unbroken member under the most stress, or null when nothing is built. */
export function hottestMember(bridge) {
  let best = null;
  for (const member of bridge.members) {
    if (member.broken) continue;
    if (!best || member.stress > best.stress) best = member;
  }
  return best;
}
