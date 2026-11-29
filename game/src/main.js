// Bridge Breaker — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one), and
// the renderer paints what is there. The game moves between three screens: build,
// load test and result. A load test that ends waits a beat — so the collapse is
// visible — before the result panel opens.
//
// ?seed=N fixes the particle bursts. ?shot=build|load|collapse|result (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TRUCKS, UI, UNLOCK_KEY } from './config.js';
import { createRandom } from './random.js';
import {
  autoTruss, clearBridge, createBridge, hottestMember, resetPose,
} from './bridge.js';
import {
  buildClick, buildHover, createBuilder, flash, selectToolByKey, toolbarClick,
} from './builder.js';
import {
  createLoadTest, stepLoadTest, testResult, TEST_FAILED, TEST_PASSED,
} from './loadtest.js';
import {
  ACTION_AUTO, ACTION_BUILD, ACTION_CLEAR, ACTION_HEAVIER, ACTION_MUTE,
  ACTION_RETRY, ACTION_TEST, createInput,
} from './input.js';
import {
  createRenderer, resultButtonRects, SCREEN_BUILD, SCREEN_RESULT, SCREEN_TEST,
} from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds the finished test stays on screen before the result panel opens. */
const RESULT_DELAY_PASS = 1.0;
const RESULT_DELAY_FAIL = 1.8;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();

function readNumber(key, fallback) {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(key) ?? '');
    return Number.isFinite(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function saveNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

/** The whole game state, shared by the loop and the shot stager. */
function createGame() {
  return {
    bridge: createBridge(),
    builder: createBuilder(),
    test: null,
    result: null,
    screen: SCREEN_BUILD,
    rand: createRandom(seed),
    testLevel: readNumber(UNLOCK_KEY, 1),
    bestEff: readNumber(BEST_KEY, 0),
    bestLoad: 0,
    resultAt: 0,
    now: 0,
    muted: false,
  };
}

const game = createGame();
const renderer = createRenderer(canvas);

// Test hook: the live game state, so an automated play-test can drive the real
// loop (click the auto-truss button, run a load test, read the result) without
// reaching into module scope. It changes nothing the player sees.
window.__bridgeBreaker = game;

function announce(message) {
  status.textContent = message;
}

function startTest(game, level) {
  if (game.bridge.members.length === 0) {
    flash(game.builder, 'Build something first — the truck needs a bridge', game.now);
    return;
  }
  resetPose(game.bridge);
  game.test = createLoadTest(game.bridge, level);
  game.testLevel = level;
  game.result = null;
  game.screen = SCREEN_TEST;
  game.resultAt = 0;
  announce(`Load test: truck ${level}, ${game.test.spec.mass.toLocaleString('en-US')} kilograms.`);
}

function backToBuild(game) {
  resetPose(game.bridge);
  game.screen = SCREEN_BUILD;
  game.resultAt = 0;
  announce('Back to build. Strengthen the bridge and test again.');
}

function finishTest(game) {
  const result = testResult(game.test, game.bridge);
  game.result = result;
  game.screen = SCREEN_RESULT;
  audio.stopCreak();
  if (result.passed) {
    audio.fanfare();
    if (result.efficiency > game.bestEff) {
      game.bestEff = result.efficiency;
      saveNumber(BEST_KEY, game.bestEff);
    }
    game.bestLoad = Math.max(game.bestLoad, result.maxLoad);
    if (result.level >= game.testLevel && result.level < TRUCKS.length) {
      game.testLevel = result.level + 1;
      saveNumber(UNLOCK_KEY, game.testLevel);
    }
    announce(`Passed! The bridge held ${result.maxLoad.toLocaleString('en-US')} kilograms.`);
  } else {
    audio.fail();
    announce(`Failed. ${result.failReason}. Back to build to fix it.`);
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  game.screen = scene.screen;
  game.now = 0;
  // The result shot's numbers come from the test that just ran.
  if (game.result) {
    game.bestEff = Math.max(game.bestEff, game.result.efficiency);
    game.bestLoad = game.result.maxLoad;
  }
  let painted = 0;
  function paint() {
    renderer.draw({
      bridge: game.bridge,
      builder: game.builder,
      test: game.test,
      result: game.result,
      screen: game.screen,
      now: game.now,
      hottest: hottestMember(game.bridge),
      bestEff: game.bestEff,
      bestLoad: game.bestLoad,
      muted: game.muted,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_BUILD;
  let accumulator = 0;
  let last = performance.now();

  function drawState() {
    return {
      bridge: game.bridge,
      builder: game.builder,
      test: game.test,
      result: game.result,
      screen,
      now: game.now,
      hottest: hottestMember(game.bridge),
      bestEff: game.bestEff,
      bestLoad: game.bestLoad,
      muted: game.muted,
    };
  }

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function handleClick(click) {
    audio.unlock();
    const { x, y } = click;
    if (y < UI.hudH) {
      if (inRect(x, y, UI.buttons.test)) {
        if (screen === SCREEN_BUILD) startTest(game, game.testLevel);
        else backToBuild(game);
        screen = game.screen;
        return;
      }
      if (inRect(x, y, UI.buttons.clear)) {
        game.muted = audio.toggleMute();
        return;
      }
      return;
    }
    if (screen === SCREEN_BUILD) {
      if (x < UI.toolbar.w) {
        const hit = toolbarClick(game.builder, game.bridge, x, y, game.now);
        if (hit === 'auto') {
          const got = autoTruss(game.bridge);
          if (typeof got === 'string') flash(game.builder, got, game.now);
          else {
            flash(game.builder, `Warren truss built — $${game.bridge.spent} of $${game.bridge.budget}`, game.now);
            audio.place();
          }
        } else if (hit === 'clear') {
          clearBridge(game.bridge);
          flash(game.builder, 'Cleared — full refund', game.now);
          audio.click();
        } else if (hit === 'tool') {
          audio.click();
        }
        return;
      }
      const outcome = buildClick(game.builder, game.bridge, x, y, game.now, (kind) => {
        if (kind === 'place') audio.place();
        else audio.click();
      });
      if (outcome === 'picked') audio.click();
      return;
    }
    if (screen === SCREEN_RESULT) {
      const btns = resultButtonRects();
      if (inRect(x, y, btns.build)) {
        backToBuild(game);
        screen = game.screen;
      } else if (inRect(x, y, btns.retry)) {
        startTest(game, game.test.level);
        screen = game.screen;
      } else if (inRect(x, y, btns.heavier) && game.result && game.result.passed && game.result.level < TRUCKS.length) {
        startTest(game, game.result.level + 1);
        screen = game.screen;
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const toolKey = input.takeToolKey();
    if (toolKey && screen === SCREEN_BUILD) {
      selectToolByKey(game.builder, toolKey);
      audio.click();
    }
    if (actions & ACTION_MUTE) game.muted = audio.toggleMute();
    if (actions & ACTION_TEST && screen === SCREEN_BUILD) {
      startTest(game, game.testLevel);
      screen = game.screen;
    } else if (actions & ACTION_BUILD && screen !== SCREEN_BUILD) {
      backToBuild(game);
      screen = game.screen;
    }
    if (screen === SCREEN_BUILD) {
      if (actions & ACTION_AUTO) {
        const got = autoTruss(game.bridge);
        if (typeof got === 'string') flash(game.builder, got, game.now);
        else audio.place();
      } else if (actions & ACTION_CLEAR) {
        clearBridge(game.bridge);
        flash(game.builder, 'Cleared — full refund', game.now);
      }
    } else if (screen === SCREEN_RESULT) {
      if (actions & ACTION_RETRY) {
        startTest(game, game.test.level);
        screen = game.screen;
      } else if (actions & ACTION_HEAVIER && game.result && game.result.passed && game.result.level < TRUCKS.length) {
        startTest(game, game.result.level + 1);
        screen = game.screen;
      }
    }
  }

  function step() {
    if (screen === SCREEN_TEST && game.test) {
      const before = game.bridge.brokenCount;
      stepLoadTest(game.test, game.bridge, STEP, game.rand);
      if (game.bridge.brokenCount > before) {
        audio.snap();
        if (game.bridge.brokenCount > before + 2) audio.rumble();
      }
      const hot = hottestMember(game.bridge);
      audio.creak(hot ? Math.min(1, hot.stress) : 0);
      if (game.test.status === TEST_PASSED || game.test.status === TEST_FAILED) {
        if (game.resultAt === 0) {
          game.resultAt = game.now + (game.test.status === TEST_PASSED ? RESULT_DELAY_PASS : RESULT_DELAY_FAIL);
        } else if (game.now >= game.resultAt) {
          finishTest(game);
          screen = game.screen;
        }
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    game.now += dt;
    handleActions();
    const click = input.takeClick();
    if (click) handleClick(click);
    if (screen === SCREEN_BUILD) {
      const pointer = input.pointer();
      buildHover(game.builder, game.bridge, pointer.x, pointer.y);
    }
    while (accumulator >= STEP) {
      step();
      accumulator -= STEP;
    }
    renderer.draw(drawState());
  }

  // Leaving the tab stops the creak rather than letting it drone unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.stopCreak();
  });

  announce('Bridge Breaker. Build a bridge across the gorge, then press T to test it with a truck.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
