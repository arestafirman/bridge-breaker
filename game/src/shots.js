// Bridge Breaker — the deterministic screenshot scenes behind
// ?shot=build|load|collapse|result. Each one plays the real rules forward from a
// fresh bridge for a fixed number of steps, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { GRID, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  addMember, autoTruss, nodeAt, resetPose,
} from './bridge.js';
import {
  createLoadTest, stepLoadTest, testResult, TEST_FAILED, TEST_PASSED,
} from './loadtest.js';
import { SCREEN_BUILD, SCREEN_RESULT, SCREEN_TEST } from './render.js';

/** A Warren truss built entirely from steel, two rows deep like autoTruss. */
function steelTruss(bridge) {
  const deck = (col) => nodeAt(bridge, col, 0);
  const top = (col) => nodeAt(bridge, col, 2);
  for (let col = 0; col < GRID.columns - 1; col += 1) {
    addMember(bridge, deck(col), deck(col + 1), 'steel');
    addMember(bridge, top(col), top(col + 1), 'steel');
  }
  for (let col = 0; col < GRID.columns - 1; col += 1) {
    if (col % 2 === 0) addMember(bridge, deck(col), top(col + 1), 'steel');
    else addMember(bridge, top(col), deck(col + 1), 'steel');
  }
}

/** A thin wood bridge: deck chords and every other diagonal, no top chord. */
function weakWoodBridge(bridge) {
  const deck = (col) => nodeAt(bridge, col, 0);
  const top = (col) => nodeAt(bridge, col, 1);
  for (let col = 0; col < GRID.columns - 1; col += 1) {
    addMember(bridge, deck(col), deck(col + 1), 'wood');
  }
  for (let col = 0; col < GRID.columns - 1; col += 2) {
    addMember(bridge, deck(col), top(col + 1), 'wood');
  }
}

/** Run a load test forward until `stop` says enough, or 40 simulated seconds pass. */
function runTest(game, test, stop) {
  const rand = game.rand;
  for (let i = 0; i < 40 / STEP; i += 1) {
    stepLoadTest(test, game.bridge, STEP, rand);
    if (stop(test)) break;
  }
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * game = { bridge, builder, test, result, rand } as built by main.js.
 */
export function stageShot(name, game) {
  const { bridge, builder } = game;
  const rand = createRandom(7);
  game.rand = rand;

  if (name === 'load') {
    steelTruss(bridge);
    resetPose(bridge);
    const test = createLoadTest(bridge, 2);
    game.test = test;
    runTest(game, test, (t) => t.truck.x >= 640 || t.status !== 'running');
    return { screen: SCREEN_TEST };
  }

  if (name === 'collapse') {
    weakWoodBridge(bridge);
    resetPose(bridge);
    const test = createLoadTest(bridge, 1);
    game.test = test;
    runTest(game, test, (t) => t.status === TEST_FAILED);
    // A little longer, so the debris is mid-air and the truck is tipping.
    for (let i = 0; i < 0.7 / STEP; i += 1) {
      stepLoadTest(test, bridge, STEP, rand);
    }
    return { screen: SCREEN_TEST };
  }

  if (name === 'result') {
    steelTruss(bridge);
    resetPose(bridge);
    const test = createLoadTest(bridge, 2);
    game.test = test;
    runTest(game, test, (t) => t.status === TEST_PASSED);
    game.result = testResult(test, bridge);
    return { screen: SCREEN_RESULT };
  }

  // Default: 'build' — a truss half finished, steel selected, the ghost line
  // reaching from a top node toward the next deck node.
  autoTruss(bridge);
  resetPose(bridge);
  // Undo the diagonals past column 5, so the bridge is visibly unfinished.
  bridge.members = bridge.members.filter((m) => {
    const a = bridge.nodes[m.a];
    const b = bridge.nodes[m.b];
    if (!a || !b || m.type === 'steel') return true;
    const topCol = Math.max(a.col, b.col);
    const isDiagonal = a.row !== b.row;
    if (isDiagonal && topCol > 5) {
      bridge.spent -= m.cost;
      return false;
    }
    return true;
  });
  builder.tool = 'steel';
  builder.startNode = nodeAt(bridge, 6, 1);
  builder.hover = { x: nodeAt(bridge, 7, 0).x, y: nodeAt(bridge, 7, 0).y };
  builder.hoverNode = nodeAt(bridge, 7, 0);
  builder.message = 'Click two grid points to place a beam';
  builder.messageUntil = 999999;
  return { screen: SCREEN_BUILD };
}
