// input.js — keyboard + mouse state for Through Ball.
// One job: listen to the DOM and expose the current input. No game logic.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 640, y: 400, down: false, clicked: false };
  let anyKey = false;

  const toCanvas = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.code);
    anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
    mouse.down = true; mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  const down = (...codes) => codes.some((c) => keys.has(c));

  return {
    mouse,
    get anyKey() { return anyKey; },
    consumeAnyKey() { anyKey = false; },
    consumeClick() { const c = mouse.clicked; mouse.clicked = false; return c; },
    // Movement axis, -1..1 on each axis, normalised.
    axis() {
      let x = 0, y = 0;
      if (down('KeyA', 'ArrowLeft')) x -= 1;
      if (down('KeyD', 'ArrowRight')) x += 1;
      if (down('KeyW', 'ArrowUp')) y -= 1;
      if (down('KeyS', 'ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    sprint() { return down('ShiftLeft', 'ShiftRight'); },
    shootHeld() { return down('Space'); },
    restartPressed() { return down('KeyR'); },
    startPressed() { return down('Enter', 'Space'); },
  };
}
