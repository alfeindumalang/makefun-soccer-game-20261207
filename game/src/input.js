// Keyboard and mouse input for Sawah Cup. WASD or the arrow keys move the
// number 10, Shift sprints, Space passes on a tap and shoots when held, and
// a mouse click passes the ball toward the cursor. The module only records
// what is pressed; the world decides what a press means.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_SHOOT = 'shoot';

/** Key codes the game listens to, so the world never spells them out. */
const MOVE_KEYS = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

/**
 * Attach listeners to `canvas` and return the live input state. `onAction`
 * fires once per press for the confirm, pause and shoot actions.
 */
export function createInput(canvas, onAction) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  const pointer = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
  let chargeHeld = false;
  let chargeStartedAt = 0;

  function scalePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 1280;
    pointer.y = ((event.clientY - rect.top) / rect.height) * 720;
  }

  function onKeyDown(event) {
    const direction = MOVE_KEYS[event.code];
    if (direction) {
      held[direction] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      held.sprint = true;
      return;
    }
    if (event.code === 'Space') {
      if (!event.repeat) {
        chargeHeld = true;
        chargeStartedAt = performance.now();
        onAction(ACTION_SHOOT, 'down');
      }
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter') {
      onAction(ACTION_CONFIRM, 'down');
      return;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') {
      onAction(ACTION_PAUSE, 'down');
    }
  }

  function onKeyUp(event) {
    const direction = MOVE_KEYS[event.code];
    if (direction) {
      held[direction] = false;
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      held.sprint = false;
      return;
    }
    if (event.code === 'Space') {
      chargeHeld = false;
      onAction(ACTION_SHOOT, 'up');
    }
  }

  function onMouseDown(event) {
    scalePointer(event);
    pointer.clicked = true;
    pointer.clickX = pointer.x;
    pointer.clickY = pointer.y;
  }

  function onMouseMove(event) {
    scalePointer(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);

  return {
    held,
    pointer,
    /** How long Space has been held, in seconds (0 when released). */
    chargeSeconds() {
      if (!chargeHeld) return 0;
      return (performance.now() - chargeStartedAt) / 1000;
    },
    /** Take and clear a pending mouse click, if the player made one. */
    takeClick() {
      if (!pointer.clicked) return null;
      pointer.clicked = false;
      return { x: pointer.clickX, y: pointer.clickY };
    },
  };
}
