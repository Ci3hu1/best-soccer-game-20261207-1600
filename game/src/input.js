// DERBY SENJA — input: keyboard and mouse, read into one small shape
// the loop consumes. Keys are the actions (move, sprint, shoot, pass,
// pause, mute, confirm); a mouse click is a pass or a shot toward the
// point that was clicked. Nothing here knows the rules.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const MOVE_KEYS = {
  KeyW: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

/** Read keyboard + mouse on `canvas`; `take*` drains what the loop has not yet read. */
export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let actions = 0;
  let click = null;

  function onKeyDown(event) {
    if (event.repeat) return;
    down.add(event.code);
    pressed.add(event.code);
    if (event.code === 'Enter' || event.code === 'NumpadEnter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }
  function onKeyUp(event) {
    down.delete(event.code);
  }
  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onBlur() {
    down.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);

  /** The movement vector this frame, normalised, plus whether to sprint. */
  function move() {
    let x = 0;
    let y = 0;
    for (const code of down) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        x += dir.x;
        y += dir.y;
      }
    }
    const len = Math.hypot(x, y);
    return {
      x: len > 0 ? x / len : 0,
      y: len > 0 ? y / len : 0,
      sprint: down.has('ShiftLeft') || down.has('ShiftRight'),
    };
  }
  /** True once per press of Space (shoot) or KeyX (pass). */
  function takeShoot() {
    if (pressed.has('Space')) {
      pressed.delete('Space');
      return true;
    }
    return false;
  }
  function takePass() {
    if (pressed.has('KeyX')) {
      pressed.delete('KeyX');
      return true;
    }
    return false;
  }
  /** Actions (confirm / pause / restart / mute) pressed since the last read. */
  function takeActions() {
    const out = actions;
    actions = 0;
    return out;
  }
  /** The last mouse click, in canvas pixels, once per click. */
  function takeClick() {
    const out = click;
    click = null;
    return out;
  }

  return { move, takeShoot, takePass, takeActions, takeClick };
}
