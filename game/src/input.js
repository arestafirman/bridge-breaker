// Bridge Breaker — keyboard and pointer input. One-shot key presses (test, build,
// clear, mute, tool keys) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. Pointer positions
// are converted to the game's 1280x800 logical coordinates here, so the loop and the
// shot stager both work in the same space.

import { FIELD } from './config.js';

export const ACTION_TEST = 1;
export const ACTION_BUILD = 2;
export const ACTION_CLEAR = 4;
export const ACTION_AUTO = 8;
export const ACTION_MUTE = 16;
export const ACTION_RETRY = 32;
export const ACTION_HEAVIER = 64;

const KEY_ACTIONS = new Map([
  ['KeyT', ACTION_TEST],
  ['KeyB', ACTION_BUILD],
  ['KeyC', ACTION_CLEAR],
  ['KeyA', ACTION_AUTO],
  ['KeyM', ACTION_MUTE],
  ['KeyR', ACTION_RETRY],
  ['KeyH', ACTION_HEAVIER],
]);

export function createInput(canvas) {
  let actions = 0;
  const keys = new Set();
  const pointer = { x: FIELD.width / 2, y: FIELD.height / 2, down: false };
  let clicked = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const action = KEY_ACTIONS.get(event.code);
    if (action) {
      actions |= action;
      event.preventDefault();
      return;
    }
    // Tool keys 1-5 / x are read live by the loop, not queued.
    if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyX'].includes(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => keys.clear());

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    clicked = p;
  });
  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  return {
    /** The pointer's logical position, and whether it is held down. */
    pointer() {
      return pointer;
    },
    /** The click since the last call, as {x, y}, or null. */
    takeClick() {
      const taken = clicked;
      clicked = null;
      return taken;
    },
    /** The one-shot key actions since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A tool key pressed since the last call ('1'..'5' or 'x'), or null. */
    takeToolKey() {
      for (const code of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyX']) {
        if (keys.has(code)) {
          keys.delete(code);
          return code === 'KeyX' ? 'x' : code.slice(-1);
        }
      }
      return null;
    },
  };
}
