// Bridge Breaker — build mode: the toolbar selection, the two-click member
// placement, the erase tool and the ghost preview line. Click handling lives here;
// main.js only forwards pointer positions and asks what changed.
import { PART_ORDER, PARTS, UI } from './config.js';
import {
  addMember, addPillar, nearestMember, nearestNode, nodeAt, removeMember,
} from './bridge.js';

export const TOOL_ERASE = 'erase';

/** Toolbar card geometry for one part, in logical pixels. */
export function partCardRect(index) {
  const tb = UI.toolbar;
  return {
    x: tb.x + 10, y: tb.y + 96 + index * 96, w: tb.w - 20, h: 88,
  };
}

/** The auto-truss and clear buttons, in logical pixels. */
export function helperButtonRects() {
  const tb = UI.toolbar;
  return {
    auto: { x: tb.x + 10, y: tb.y + 96 + PART_ORDER.length * 96 + 8, w: tb.w - 20, h: 36 },
    clear: { x: tb.x + 10, y: tb.y + 96 + PART_ORDER.length * 96 + 48, w: tb.w - 20, h: 36 },
  };
}

/** The erase-tool card, below the part cards. */
export function eraseCardRect() {
  const tb = UI.toolbar;
  return {
    x: tb.x + 10, y: tb.y + 96 + PART_ORDER.length * 96 + 88, w: tb.w - 20, h: 50,
  };
}

/** Fresh builder state: steel selected, nothing picked yet. */
export function createBuilder() {
  return {
    tool: 'steel',
    startNode: null,
    hover: { x: 0, y: 0 },
    hoverNode: null,
    message: '',
    messageUntil: 0,
  };
}

/** A short-lived hint line shown under the toolbar (seconds from `now`). */
export function flash(builder, message, now, seconds = 2.5) {
  builder.message = message;
  builder.messageUntil = now + seconds;
}

/** Pick a tool by its keyboard key ('1'..'4' = parts, '5' or 'x' = erase). */
export function selectToolByKey(builder, key) {
  const part = PART_ORDER.find((id) => PARTS[id].key === key);
  if (part) {
    builder.tool = part;
    builder.startNode = null;
    return true;
  }
  if (key === '5' || key === 'x' || key === 'X') {
    builder.tool = TOOL_ERASE;
    builder.startNode = null;
    return true;
  }
  return false;
}

/**
 * A click in the toolbar: select a part, the erase tool, or run a helper button.
 * Returns 'tool' | 'auto' | 'clear' | null (click missed every control).
 */
export function toolbarClick(builder, bridge, x, y, now) {
  for (let i = 0; i < PART_ORDER.length; i += 1) {
    const r = partCardRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      builder.tool = PART_ORDER[i];
      builder.startNode = null;
      return 'tool';
    }
  }
  const erase = eraseCardRect();
  if (x >= erase.x && x <= erase.x + erase.w && y >= erase.y && y <= erase.y + erase.h) {
    builder.tool = TOOL_ERASE;
    builder.startNode = null;
    return 'tool';
  }
  const helper = helperButtonRects();
  if (x >= helper.auto.x && x <= helper.auto.x + helper.auto.w
    && y >= helper.auto.y && y <= helper.auto.y + helper.auto.h) {
    return 'auto';
  }
  if (x >= helper.clear.x && x <= helper.clear.x + helper.clear.w
    && y >= helper.clear.y && y <= helper.clear.y + helper.clear.h) {
    return 'clear';
  }
  return null;
}

/**
 * A click on the build area. With a part selected: first click picks the start
 * node, second click places the member (or a pillar, for the pillar tool). With
 * erase selected: the nearest member under the cursor is removed.
 * Returns 'placed' | 'picked' | 'erased' | 'pillar' | 'error' | null.
 */
export function buildClick(builder, bridge, x, y, now, onPlace) {
  if (builder.tool === TOOL_ERASE) {
    const member = nearestMember(bridge, x, y, 9);
    if (member) {
      removeMember(bridge, member);
      flash(builder, `${PARTS[member.type].name} removed — half refunded`, now);
      if (onPlace) onPlace('erase');
      return 'erased';
    }
    flash(builder, 'Nothing to erase here', now, 1.2);
    return 'error';
  }
  if (builder.tool === 'pillar') {
    const node = nearestNode(bridge, x, y, 18);
    const got = addPillar(bridge, node);
    if (typeof got === 'string') {
      flash(builder, got, now);
      return 'error';
    }
    flash(builder, `Pillar raised under the deck — $${got.cost}`, now);
    if (onPlace) onPlace('place');
    return 'pillar';
  }
  const node = nearestNode(bridge, x, y, 18);
  if (!node) {
    flash(builder, 'Click a grid point to start a member', now, 1.5);
    return 'error';
  }
  if (!builder.startNode) {
    builder.startNode = node;
    return 'picked';
  }
  const start = builder.startNode;
  builder.startNode = null;
  if (start.id === node.id) return 'picked';
  const got = addMember(bridge, start, node, builder.tool);
  if (typeof got === 'string') {
    flash(builder, got, now);
    return 'error';
  }
  if (onPlace) onPlace('place');
  return 'placed';
}

/** Track the pointer for the ghost preview and node highlight. */
export function buildHover(builder, bridge, x, y) {
  builder.hover = { x, y };
  builder.hoverNode = nearestNode(bridge, x, y, 18);
}

/** The straight line the ghost preview would draw, or null when nothing is picked. */
export function ghostLine(builder) {
  if (!builder.startNode) return null;
  return {
    x1: builder.startNode.x, y1: builder.startNode.y,
    x2: builder.hover.x, y2: builder.hover.y,
  };
}

/** Node lookup helper re-exported for the shot stager. */
export { nodeAt };
