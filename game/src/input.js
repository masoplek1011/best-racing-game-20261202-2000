// Keyboard and pointer input. Held keys give steering and throttle; one-shot
// presses (confirm, pause, mute, stage picks) are queued as flags and taken
// once by the loop, so a press between two frames is never lost or counted
// twice. A key released while the tab is hidden never sends keyup, so blur
// lets go of everything.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_TITLE = 8;
export const ACTION_NEXT_STAGE = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const HANDBRAKE = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const TITLE = new Set(['KeyT']);
const NEXT = new Set(['KeyN']);
const STAGE_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let handbrake = false;
  let actions = 0;
  let stagePick = -1;
  let pointer = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (HANDBRAKE.has(event.code)) {
      handbrake = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (TITLE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_TITLE;
    } else if (NEXT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_NEXT_STAGE;
    } else if (STAGE_KEYS.has(event.code)) {
      stagePick = Number(event.code.slice(-1)) - 1;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (HANDBRAKE.has(event.code)) handbrake = false;
  });
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    handbrake = false;
  });
  target.addEventListener('pointerdown', (event) => {
    // Clicks are handled by position (stage buttons, panels), not as a
    // confirm key, so a click on a stage button never also starts the race.
    pointer = { x: event.clientX, y: event.clientY };
  });

  return {
    /** The driving control for this frame: steer -1..1, throttle, brake, handbrake. */
    control() {
      return {
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        throttle: up ? 1 : 0,
        brake: down,
        handbrake,
      };
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A stage number picked with keys 1-5 since the last call, or -1. */
    takeStagePick() {
      const pick = stagePick;
      stagePick = -1;
      return pick;
    },
    /** The last pointer press in client pixels, or null. */
    takePointer() {
      const p = pointer;
      pointer = null;
      return p;
    },
  };
}
