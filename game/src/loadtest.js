// Bridge Breaker — the load test: a truck drives across the deck, the bridge's
// members take its weight through physics.js, and the run ends in a pass (the
// truck reaches the far cliff) or a failure (the truck falls or the deck gives
// way). The result is honest numbers only: load carried, cost, efficiency.
import { GORGE, TRUCK, TRUCKS } from './config.js';
import { deckHeightAt, EVENT_COLLAPSE, EVENT_TRUCK_FELL, stepPhysics } from './physics.js';
import { hottestMember } from './bridge.js';

export const TEST_RUNNING = 'running';
export const TEST_PASSED = 'passed';
export const TEST_FAILED = 'failed';

/** A fresh load test at `level` (1-based into TRUCKS) on the current bridge. */
export function createLoadTest(bridge, level) {
  const spec = TRUCKS[Math.min(level, TRUCKS.length) - 1];
  return {
    level: spec.level,
    spec,
    truck: {
      x: TRUCK.startX, y: GORGE.deckY - TRUCK.wheelR, vy: 0,
      massKg: spec.mass, active: true, falling: false, rot: 0, vr: 0,
    },
    status: TEST_RUNNING,
    time: 0,
    maxLoad: 0,
    failReason: '',
    hottest: 0,
  };
}

/** How far across the gap the truck has got, 0..1. */
export function testProgress(test) {
  const span = TRUCK.finishX - TRUCK.startX;
  return Math.max(0, Math.min(1, (test.truck.x - TRUCK.startX) / span));
}

/**
 * Advance one step. Moves the truck along the deck (or lets it tumble once its
 * support is gone), runs the physics, and settles the pass/fail verdict.
 */
export function stepLoadTest(test, bridge, dt, rand) {
  if (test.status !== TEST_RUNNING) return;
  test.time += dt;
  const truck = test.truck;
  if (!truck.falling) {
    truck.x += test.spec.speed * dt;
    const support = deckHeightAt(bridge, truck.x);
    if (support.ok) truck.y = support.y - TRUCK.wheelR;
  } else {
    truck.vy += 900 * dt;
    truck.y += truck.vy * dt;
    truck.rot += truck.vr * dt;
    truck.x += 18 * dt;
  }
  const events = stepPhysics(bridge, dt, rand, truck);
  const hot = hottestMember(bridge);
  if (hot) test.hottest = Math.max(test.hottest, hot.stress);
  if (events & EVENT_TRUCK_FELL) {
    test.status = TEST_FAILED;
    test.failReason = 'The truck fell through the deck';
    truck.vr = 2.2;
  } else if (events & EVENT_COLLAPSE) {
    test.status = TEST_FAILED;
    test.failReason = 'The bridge gave way under the load';
  }
  if (test.status === TEST_RUNNING && truck.x >= TRUCK.finishX) {
    test.status = TEST_PASSED;
    test.maxLoad = test.spec.mass;
  }
  if (test.status === TEST_FAILED) {
    test.maxLoad = Math.round(test.spec.mass * testProgress(test));
  }
}

/** The result numbers the result screen shows. */
export function testResult(test, bridge) {
  const efficiency = bridge.spent > 0
    ? test.maxLoad / bridge.spent
    : 0;
  return {
    passed: test.status === TEST_PASSED,
    level: test.level,
    truckMass: test.spec.mass,
    maxLoad: test.maxLoad,
    progress: Math.round(testProgress(test) * 100),
    cost: bridge.spent,
    efficiency,
    time: test.time,
    failReason: test.failReason,
    hottest: test.hottest,
  };
}
