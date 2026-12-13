// Keyboard + mouse: WASD/arrows to walk, Shift/Space to dash, F flare, C chalk,
// click a corridor to pathfind there, right-click to chalk, hover previews the route.

export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks; // { onAction(name), onClickCell(cell), onHoverCell(cell), screenToCell(x,y) }
    this.mouse = { x: 0, y: 0, inside: false };

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(key);
      const actions = {
        f: 'flare', c: 'chalk', p: 'pause', escape: 'pause', m: 'mute',
        r: 'restart', enter: 'confirm', ' ': 'confirm-or-dash',
      };
      if (actions[key]) hooks.onAction(actions[key]);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    const toCanvas = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener('mousemove', (event) => {
      const pos = toCanvas(event);
      this.mouse = { ...pos, inside: true };
      hooks.onHoverCell(hooks.screenToCell(pos.x, pos.y));
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
      hooks.onHoverCell(null);
    });
    canvas.addEventListener('mousedown', (event) => {
      const pos = toCanvas(event);
      hooks.onAnyInput();
      if (event.button === 2) { hooks.onAction('chalk'); return; }
      const cell = hooks.screenToCell(pos.x, pos.y);
      if (cell) hooks.onClickCell(cell);
      else hooks.onAction('confirm');
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    // Touch: tap a corridor to walk there, two-finger tap flares.
    canvas.addEventListener('touchstart', (event) => {
      event.preventDefault();
      hooks.onAnyInput();
      if (event.touches.length > 1) { hooks.onAction('flare'); return; }
      const touch = event.touches[0];
      const pos = toCanvas(touch);
      const cell = hooks.screenToCell(pos.x, pos.y);
      if (cell) hooks.onClickCell(cell);
      else hooks.onAction('confirm');
    }, { passive: false });
  }

  direction() {
    const k = this.keys;
    return {
      x: (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0),
      y: (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0),
      dash: k.has('shift') || k.has(' '),
    };
  }
}
