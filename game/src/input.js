// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (start or
// restart, pause) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;   // Enter / click — start or restart
export const ACTION_PAUSE = 2;     // P / Escape — pause (unused in this build)
export const ACTION_JUMP = 4;      // Space / W — jump
export const ACTION_DUCK = 8;      // S / ArrowDown — duck/slide
export const ACTION_MUTE = 16;     // M — toggle mute

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter', 'NumpadEnter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const JUMP = new Set(['Space', 'KeyW', 'ArrowUp']);
const DUCK = new Set(['KeyS', 'ArrowDown']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let left = false;
  let right = false;
  let jumpHeld = false;
  let duckHeld = false;
  let actions = 0;

  function onKeyDown(event) {
    const code = event.code;
    if (LEFT.has(code)) {
      left = true;
    } else if (RIGHT.has(code)) {
      right = true;
    } else if (JUMP.has(code)) {
      if (!event.repeat) {
        jumpHeld = true;
        actions |= ACTION_JUMP;
      }
    } else if (DUCK.has(code)) {
      if (!event.repeat) {
        duckHeld = true;
        actions |= ACTION_DUCK;
      }
    } else if (CONFIRM.has(code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
    event.preventDefault();
  }

  function onKeyUp(event) {
    const code = event.code;
    if (LEFT.has(code)) left = false;
    else if (RIGHT.has(code)) right = false;
    else if (JUMP.has(code)) jumpHeld = false;
    else if (DUCK.has(code)) duckHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    jumpHeld = false;
    duckHeld = false;
  });

  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** True if jump key is currently held (for variable jump height). */
    isJumpHeld() {
      return jumpHeld;
    },
    /** True if duck key is currently held. */
    isDuckHeld() {
      return duckHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}