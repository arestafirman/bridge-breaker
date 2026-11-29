// Bridge Breaker — the renderer: every pixel is drawn procedurally on one canvas.
// The sky, cliffs, river, members, truck and HUD are all shapes and gradients, so the
// game needs no image, font or sound file and runs fully offline. Members are coloured
// by their live stress (green -> amber -> red), so the strain is visible, not a number.
import {
  FIELD, GORGE, PARTS, PART_ORDER, STRESS_COLORS, TRUCK, UI,
} from './config.js';
import { eraseCardRect, helperButtonRects, partCardRect } from './builder.js';
import { deckHeightAt, memberEnds } from './physics.js';
import { testProgress } from './loadtest.js';

export const SCREEN_BUILD = 'build';
export const SCREEN_TEST = 'test';
export const SCREEN_RESULT = 'result';

/** Result-panel buttons, in logical pixels. */
export function resultButtonRects() {
  const r = UI.result;
  const y = r.y + r.h - 74;
  return {
    build: { x: r.x + 24, y, w: 140, h: 48 },
    retry: { x: r.x + 180, y, w: 140, h: 48 },
    heavier: { x: r.x + 336, y, w: 140, h: 48 },
  };
}

/** Blend the stress stops into an rgb() string for a stress ratio 0..1+. */
export function stressColor(ratio) {
  const r = Math.max(0, Math.min(1.15, ratio));
  let from = STRESS_COLORS[0];
  let to = STRESS_COLORS[STRESS_COLORS.length - 1];
  for (let i = 0; i < STRESS_COLORS.length - 1; i += 1) {
    if (r >= STRESS_COLORS[i].at && r <= STRESS_COLORS[i + 1].at) {
      from = STRESS_COLORS[i];
      to = STRESS_COLORS[i + 1];
      break;
    }
  }
  const span = (to.at - from.at) || 1;
  const t = Math.max(0, Math.min(1, (r - from.at) / span));
  const mix = from.color.map((c, i) => Math.round(c + (to.color[i] - c) * t));
  return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth * dpr;
    const h = canvas.clientHeight * dpr;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.fillStyle = '#10161d';
    ctx.fillRect(-ox / scale, -oy / scale, canvas.width / scale, canvas.height / scale);
  }

  function drawSky() {
    const grad = ctx.createLinearGradient(0, 0, 0, GORGE.riverY);
    grad.addColorStop(0, '#7fb6dd');
    grad.addColorStop(0.55, '#cfe8f2');
    grad.addColorStop(1, '#ffd9a0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Low sun, upper right.
    ctx.fillStyle = '#ffdf8a';
    ctx.beginPath();
    ctx.arc(1120, 120, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 223, 138, 0.25)';
    ctx.beginPath();
    ctx.arc(1120, 120, 70, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[300, 90, 1], [620, 60, 0.7], [900, 150, 0.85], [150, 170, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * s, cy + 6, 38 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills behind the gorge.
    ctx.fillStyle = '#6f9a7d';
    ctx.beginPath();
    ctx.moveTo(200, 300);
    ctx.quadraticCurveTo(420, 210, 640, 290);
    ctx.quadraticCurveTo(860, 220, 1080, 292);
    ctx.lineTo(1280, 300);
    ctx.lineTo(1280, 320);
    ctx.lineTo(200, 320);
    ctx.closePath();
    ctx.fill();
  }

  function drawGorge() {
    // Cliff faces and grassy tops.
    for (const [x0, x1] of [[200, GORGE.leftEdge], [GORGE.rightEdge, 1280]]) {
      ctx.fillStyle = '#7a5a3c';
      ctx.fillRect(x0, GORGE.cliffTop, x1 - x0, 500);
      ctx.fillStyle = '#6b4e33';
      for (let i = 0; i < 5; i += 1) {
        const y = GORGE.cliffTop + 60 + i * 78;
        ctx.fillRect(x0, y, x1 - x0, 10);
      }
      ctx.fillStyle = '#5d8a3c';
      ctx.fillRect(x0, GORGE.cliffTop - 8, x1 - x0, 14);
      ctx.fillStyle = '#4c7432';
      for (let x = x0 + 8; x < x1; x += 26) {
        ctx.fillRect(x, GORGE.cliffTop - 14, 4, 8);
      }
    }
    // The river at the bottom of the gorge.
    const grad = ctx.createLinearGradient(0, GORGE.riverY, 0, FIELD.height);
    grad.addColorStop(0, '#4f9ec4');
    grad.addColorStop(1, '#2c6d94');
    ctx.fillStyle = grad;
    ctx.fillRect(GORGE.leftEdge, GORGE.riverY, GORGE.rightEdge - GORGE.leftEdge, FIELD.height - GORGE.riverY);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i += 1) {
      const y = GORGE.riverY + 14 + i * 16;
      ctx.beginPath();
      ctx.moveTo(GORGE.leftEdge + 20 + (i % 2) * 30, y);
      ctx.lineTo(GORGE.leftEdge + 120 + (i % 2) * 30, y);
      ctx.stroke();
    }
    // Warning chevrons on the cliff edges.
    ctx.fillStyle = '#d63030';
    for (const x of [GORGE.leftEdge - 14, GORGE.rightEdge - 2]) {
      ctx.beginPath();
      ctx.moveTo(x, GORGE.cliffTop - 2);
      ctx.lineTo(x + 14, GORGE.cliffTop - 2);
      ctx.lineTo(x + 7, GORGE.cliffTop + 12);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawGrid(bridge) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const node of bridge.nodes) {
      if (node.fixed) continue;
      ctx.beginPath();
      ctx.arc(node.ox, node.oy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cliff anchors are bolts, not grid dots.
    for (const node of bridge.nodes) {
      if (!node.fixed) continue;
      ctx.fillStyle = '#2c2f33';
      ctx.beginPath();
      ctx.arc(node.ox, node.oy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a929c';
      ctx.beginPath();
      ctx.arc(node.ox, node.oy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRoad(bridge, screen) {
    const deck = bridge.nodes.filter((n) => n.deck).sort((a, b) => a.x - b.x);
    ctx.lineCap = 'round';
    for (let i = 0; i < deck.length - 1; i += 1) {
      const a = deck[i];
      const b = deck[i + 1];
      if (screen !== SCREEN_BUILD && (!a.live || !b.live)) continue;
      const ax = screen === SCREEN_BUILD ? a.ox : a.x;
      const ay = screen === SCREEN_BUILD ? a.oy : a.y;
      const bx = screen === SCREEN_BUILD ? b.ox : b.x;
      const by = screen === SCREEN_BUILD ? b.oy : b.y;
      ctx.strokeStyle = '#6d4c2a';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(ax, ay + 4);
      ctx.lineTo(bx, by + 4);
      ctx.stroke();
      ctx.strokeStyle = '#a67c4d';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(ax, ay + 2);
      ctx.lineTo(bx, by + 2);
      ctx.stroke();
    }
  }

  function drawMembers(bridge, screen) {
    ctx.lineCap = 'round';
    for (const member of bridge.members) {
      if (member.broken) continue;
      const { a, b } = memberEnds(bridge, member);
      if (!a || !b) continue;
      const part = PARTS[member.type];
      const ax = screen === SCREEN_BUILD ? (a.ox ?? a.x) : a.x;
      const ay = screen === SCREEN_BUILD ? (a.oy ?? a.y) : a.y;
      const bx = b.x;
      const by = b.y;
      if (member.type === 'pillar') {
        // A stone column: stacked blocks from the deck down to the riverbed.
        const w = part.width + 6;
        ctx.fillStyle = part.color;
        ctx.fillRect(ax - w / 2, ay, w, by - ay);
        ctx.fillStyle = part.dark;
        for (let y = ay + 18; y < by - 8; y += 30) {
          ctx.fillRect(ax - w / 2, y, w, 4);
        }
        ctx.fillStyle = '#7d766d';
        ctx.fillRect(ax - w / 2 - 5, ay - 4, w + 10, 8);
        continue;
      }
      const len = Math.hypot(bx - ax, by - ay);
      if (part.tensionOnly && len < member.rest - 1) {
        // A slack cable sags instead of pulling straight.
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2 + 14;
        ctx.strokeStyle = part.dark;
        ctx.lineWidth = part.width + 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
        continue;
      }
      const hot = screen === SCREEN_BUILD ? 0 : member.stress;
      ctx.strokeStyle = part.dark;
      ctx.lineWidth = part.width + 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = hot > 0.02 ? stressColor(hot) : part.color;
      ctx.lineWidth = part.width;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      if (member.type === 'steel') {
        // Rivets at both ends.
        ctx.fillStyle = '#d7dee6';
        ctx.beginPath();
        ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
        ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Node pins on the deck row.
    for (const node of bridge.nodes) {
      if (!node.deck || !node.live) continue;
      const x = screen === SCREEN_BUILD ? node.ox : node.x;
      const y = screen === SCREEN_BUILD ? node.oy : node.y;
      ctx.fillStyle = '#2c2f33';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDebris(bridge) {
    for (const piece of bridge.debris) {
      const part = PARTS[piece.type] ?? PARTS.wood;
      ctx.strokeStyle = part.dark;
      ctx.lineWidth = part.width + 2;
      ctx.globalAlpha = Math.max(0, Math.min(1, piece.life));
      ctx.beginPath();
      ctx.moveTo(piece.x1, piece.y1);
      ctx.lineTo(piece.x2, piece.y2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const p of bridge.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTruck(test, bridge) {
    const truck = test.truck;
    // Tilt with the deck under the wheels, so the truck follows a sagging bridge.
    let slope = 0;
    if (!truck.falling) {
      const h1 = deckHeightAt(bridge, truck.x - 40);
      const h2 = deckHeightAt(bridge, truck.x + 40);
      if (h1.ok && h2.ok) slope = Math.atan2(h2.y - h1.y, 80);
    }
    ctx.save();
    ctx.translate(truck.x, truck.y);
    ctx.rotate(truck.rot + slope);
    // Cargo box.
    ctx.fillStyle = '#c96a1e';
    roundRect(ctx, -TRUCK.width / 2, -TRUCK.height, TRUCK.width - 30, TRUCK.height - 12, 4);
    ctx.fill();
    ctx.fillStyle = '#e08a3c';
    ctx.fillRect(-TRUCK.width / 2 + 6, -TRUCK.height + 6, TRUCK.width - 42, 8);
    // Cab.
    ctx.fillStyle = '#2f6fb2';
    roundRect(ctx, TRUCK.width / 2 - 30, -TRUCK.height + 6, 30, TRUCK.height - 18, 4);
    ctx.fill();
    ctx.fillStyle = '#bfe3f5';
    ctx.fillRect(TRUCK.width / 2 - 26, -TRUCK.height + 10, 12, 12);
    // Wheels.
    for (const wx of [-TRUCK.width / 2 + 16, -TRUCK.width / 2 + 44, TRUCK.width / 2 - 14]) {
      ctx.fillStyle = '#1d2126';
      ctx.beginPath();
      ctx.arc(wx, 0, TRUCK.wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a929c';
      ctx.beginPath();
      ctx.arc(wx, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Weight label above the truck.
    ctx.fillStyle = '#1d2733';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${test.spec.mass.toLocaleString('en-US')} kg`, truck.x, truck.y - TRUCK.height - 12);
    ctx.textAlign = 'left';
  }

  function drawHud(state) {
    const { bridge, test, screen } = state;
    ctx.fillStyle = '#1d2733';
    ctx.fillRect(0, 0, FIELD.width, UI.hudH);
    ctx.fillStyle = '#ffb703';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BRIDGE BREAKER', 16, 34);
    ctx.fillStyle = '#9fb2c3';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Build it. Load it. Break it.', 16, 54);
    const left = bridge.budget - bridge.spent;
    const stats = [
      ['BUDGET', `$${left.toLocaleString('en-US')} left`, left < 100 ? '#ff6b6b' : '#e8f0f6'],
      ['MASS', `${bridge.members.reduce((s, m) => s + (m.broken ? 0 : m.mass), 0)} kg`, '#e8f0f6'],
      ['LOAD', test ? `${test.spec.mass.toLocaleString('en-US')} kg` : '—', '#e8f0f6'],
      ['MAX HELD', test && test.maxLoad ? `${test.maxLoad.toLocaleString('en-US')} kg` : `${state.bestLoad.toLocaleString('en-US')} kg`, '#e8f0f6'],
      ['EFFICIENCY', bridge.spent > 0 ? `${(test && test.maxLoad ? test.maxLoad / bridge.spent : state.bestEff).toFixed(1)} kg/$` : '—', '#e8f0f6'],
    ];
    let sx = 330;
    for (const [label, value, color] of stats) {
      ctx.fillStyle = '#7d93a8';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(label, sx, 22);
      ctx.fillStyle = color;
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillText(value, sx, 48);
      sx += label === 'EFFICIENCY' ? 130 : 120;
    }
    const btn = UI.buttons.test;
    ctx.textAlign = 'center';
    if (screen === SCREEN_BUILD) {
      ctx.fillStyle = '#2e9e4f';
      roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText('▶ TEST LOAD', btn.x + btn.w / 2, btn.y + 28);
    } else {
      ctx.fillStyle = '#c96a1e';
      roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText('◀ BUILD', btn.x + btn.w / 2, btn.y + 28);
    }
    const clr = UI.buttons.clear;
    ctx.fillStyle = '#3a4a5c';
    roundRect(ctx, clr.x, clr.y, clr.w, clr.h, 8);
    ctx.fill();
    ctx.fillStyle = '#dbe6ef';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(state.muted ? 'MUTED' : '♪ SOUND', clr.x + clr.w / 2, clr.y + 28);
    ctx.textAlign = 'left';
    // Load-test progress bar under the HUD.
    if (screen === SCREEN_TEST && test) {
      const p = testProgress(test);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(200, UI.hudH, FIELD.width - 200, 10);
      ctx.fillStyle = p > 0.9 ? '#2e9e4f' : '#ffb703';
      ctx.fillRect(200, UI.hudH, (FIELD.width - 200) * p, 10);
    }
  }

  function drawToolbar(state) {
    const { builder } = state;
    const tb = UI.toolbar;
    ctx.fillStyle = '#22303e';
    ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
    ctx.fillStyle = '#e8f0f6';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('PARTS', tb.x + 12, tb.y + 26);
    ctx.fillStyle = '#9fb2c3';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Click a part, then', tb.x + 12, tb.y + 48);
    ctx.fillText('two grid points.', tb.x + 12, tb.y + 66);
    PART_ORDER.forEach((id, i) => {
      const part = PARTS[id];
      const r = partCardRect(i);
      const selected = builder.tool === id;
      ctx.fillStyle = selected ? '#3a4a2e' : '#2c3c4c';
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffb703' : '#46586a';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.fillStyle = '#ffb703';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`[${part.key}]`, r.x + 10, r.y + 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(part.name, r.x + 40, r.y + 20);
      ctx.fillStyle = '#9fb2c3';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(`$${part.cost}   ${part.mass} kg   ${part.strength >= 1e9 ? '∞' : `${Math.round(part.strength / 1000)} kN`}`, r.x + 10, r.y + 44);
      ctx.fillText(part.blurb, r.x + 10, r.y + 64);
      // A material swatch.
      ctx.strokeStyle = part.color;
      ctx.lineWidth = part.width;
      ctx.beginPath();
      ctx.moveTo(r.x + 12, r.y + 78);
      ctx.lineTo(r.x + 70, r.y + 78);
      ctx.stroke();
      ctx.fillStyle = '#7d93a8';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(part.id === 'cable' ? 'tension only' : part.id === 'pillar' ? 'deck → riverbed' : 'beam', r.x + 80, r.y + 82);
    });
    const helper = helperButtonRects();
    ctx.fillStyle = '#2e6fb2';
    roundRect(ctx, helper.auto.x, helper.auto.y, helper.auto.w, helper.auto.h, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AUTO TRUSS  [A]', helper.auto.x + helper.auto.w / 2, helper.auto.y + 25);
    ctx.fillStyle = '#3a4a5c';
    roundRect(ctx, helper.clear.x, helper.clear.y, helper.clear.w, helper.clear.h, 8);
    ctx.fill();
    ctx.fillStyle = '#dbe6ef';
    ctx.fillText('CLEAR ALL  [C]', helper.clear.x + helper.clear.w / 2, helper.clear.y + 25);
    const erase = eraseCardRect();
    const eraseOn = builder.tool === 'erase';
    ctx.fillStyle = eraseOn ? '#4a2e2e' : '#2c3c4c';
    roundRect(ctx, erase.x, erase.y, erase.w, erase.h, 8);
    ctx.fill();
    ctx.strokeStyle = eraseOn ? '#ff6b6b' : '#46586a';
    ctx.lineWidth = eraseOn ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('[5] ERASE  (½ refund)', erase.x + 12, erase.y + 22);
    ctx.fillStyle = '#9fb2c3';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Click a member to remove it', erase.x + 12, erase.y + 42);
    // Flash message, hottest-member gauge and key hints at the bottom.
    const base = tb.y + 96 + PART_ORDER.length * 96;
    const now = state.now;
    if (builder.message && now < builder.messageUntil) {
      ctx.fillStyle = '#ffb703';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(builder.message, tb.x + 12, base + 150, tb.w - 24);
    }
    const hot = state.hottest;
    ctx.fillStyle = '#9fb2c3';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('HOTTEST MEMBER', tb.x + 12, base + 172);
    const ratio = Math.min(1, hot ? hot.stress : 0);
    ctx.fillStyle = '#16202b';
    ctx.fillRect(tb.x + 12, base + 180, tb.w - 24, 12);
    ctx.fillStyle = stressColor(ratio);
    ctx.fillRect(tb.x + 12, base + 180, (tb.w - 24) * ratio, 12);
    ctx.fillStyle = '#e8f0f6';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(hot ? `${Math.round(ratio * 100)}% of breaking load` : 'no load yet', tb.x + 12, base + 206);
    ctx.fillStyle = '#7d93a8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('T = test   B = build', tb.x + 12, base + 228);
    ctx.fillText('M = mute', tb.x + 12, base + 244);
  }

  function drawGhost(state) {
    const { builder } = state;
    if (builder.startNode) {
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.arc(builder.startNode.ox, builder.startNode.oy, 9, 0, Math.PI * 2);
      ctx.fill();
      const part = PARTS[builder.tool] ?? PARTS.steel;
      const len = Math.hypot(builder.hover.x - builder.startNode.ox, builder.hover.y - builder.startNode.oy);
      ctx.strokeStyle = len <= 175 ? 'rgba(255,183,3,0.9)' : 'rgba(214,48,48,0.9)';
      ctx.lineWidth = part.width;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(builder.startNode.ox, builder.startNode.oy);
      ctx.lineTo(builder.hover.x, builder.hover.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (builder.hoverNode) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(builder.hoverNode.ox, builder.hoverNode.oy, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawResult(state) {
    const r = UI.result;
    const res = state.result;
    ctx.fillStyle = 'rgba(10,14,18,0.55)';
    ctx.fillRect(200, UI.hudH, FIELD.width - 200, FIELD.height - UI.hudH);
    ctx.fillStyle = '#1d2733';
    roundRect(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fill();
    ctx.strokeStyle = res.passed ? '#2e9e4f' : '#d63030';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = res.passed ? '#4ade80' : '#ff6b6b';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(res.passed ? 'LOAD TEST PASSED' : 'BRIDGE FAILED', r.x + r.w / 2, r.y + 52);
    ctx.fillStyle = '#e8f0f6';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`TRUCK ${res.level} · ${res.truckMass.toLocaleString('en-US')} kg`, r.x + r.w / 2, r.y + 86);
    ctx.fillStyle = '#ffb703';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(`${res.maxLoad.toLocaleString('en-US')} kg`, r.x + r.w / 2, r.y + 150);
    ctx.fillStyle = '#9fb2c3';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(res.passed ? 'carried across the gorge' : `held for ${res.progress}% of the crossing`, r.x + r.w / 2, r.y + 178);
    const rows = [
      ['Material cost', `$${res.cost}`],
      ['Efficiency', `${res.efficiency.toFixed(1)} kg per $`],
      ['Best efficiency', `${state.bestEff.toFixed(1)} kg per $`],
      ['Hottest member', `${Math.round(Math.min(1, res.hottest) * 100)}% of breaking load`],
    ];
    if (!res.passed) rows.push(['Why it failed', res.failReason]);
    let y = r.y + 214;
    ctx.textAlign = 'left';
    for (const [label, value] of rows) {
      ctx.fillStyle = '#7d93a8';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(label, r.x + 36, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(value, r.x + r.w - 36, y);
      ctx.textAlign = 'left';
      y += 30;
    }
    const btns = resultButtonRects();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2e9e4f';
    roundRect(ctx, btns.build.x, btns.build.y, btns.build.w, btns.build.h, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('◀ BACK TO BUILD', btns.build.x + btns.build.w / 2, btns.build.y + 30);
    ctx.fillStyle = '#2e6fb2';
    roundRect(ctx, btns.retry.x, btns.retry.y, btns.retry.w, btns.retry.h, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('RETRY', btns.retry.x + btns.retry.w / 2, btns.retry.y + 30);
    if (res.passed && res.level < 3) {
      ctx.fillStyle = '#c96a1e';
      roundRect(ctx, btns.heavier.x, btns.heavier.y, btns.heavier.w, btns.heavier.h, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText('HEAVIER ▶', btns.heavier.x + btns.heavier.w / 2, btns.heavier.y + 30);
    } else {
      ctx.fillStyle = '#3a4a5c';
      roundRect(ctx, btns.heavier.x, btns.heavier.y, btns.heavier.w, btns.heavier.h, 8);
      ctx.fill();
      ctx.fillStyle = '#7d93a8';
      ctx.fillText(res.level >= 3 ? 'MAX TRUCK' : 'FIX & RETRY', btns.heavier.x + btns.heavier.w / 2, btns.heavier.y + 30);
    }
    ctx.textAlign = 'left';
  }

  function draw(state) {
    fitCanvas();
    const { bridge, screen } = state;
    drawSky();
    drawGorge();
    if (screen === SCREEN_BUILD) drawGrid(bridge);
    drawRoad(bridge, screen);
    drawMembers(bridge, screen);
    drawDebris(bridge);
    if (screen === SCREEN_BUILD) drawGhost(state);
    if (state.test && screen !== SCREEN_BUILD) drawTruck(state.test, bridge);
    drawHud(state);
    if (screen === SCREEN_BUILD) drawToolbar(state);
    if (screen === SCREEN_RESULT && state.result) drawResult(state);
    if (screen === SCREEN_TEST && state.test && state.test.status === 'running') {
      ctx.fillStyle = '#1d2733';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${state.test.spec.label} · ${state.test.spec.mass.toLocaleString('en-US')} kg crossing…`, FIELD.width / 2 + 100, UI.hudH + 34);
      ctx.textAlign = 'left';
    }
  }

  return { draw };
}
