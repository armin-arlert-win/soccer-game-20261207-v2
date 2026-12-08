// Keyboard and mouse, read once per frame. The game never reads a key directly:
// main.js asks this module what the player means (move vector, pass, shoot, sprint).
// Mouse clicks name a teammate to pass to, so the game plays with mouse alone too.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.edges = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this._down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(e.key)) e.preventDefault();
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!e.repeat) {
        this.keys.add(key);
        this.edges.add(key);
      }
    };
    this._up = (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.delete(key);
      if (key === ' ' || key === 'z') this.edges.add('shootRelease');
    };
    this._move = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    };
    this._click = (e) => {
      this._move(e);
      this.mouse.clicked = true;
      this.mouse.clickX = this.mouse.x;
      this.mouse.clickY = this.mouse.y;
    };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    canvas.addEventListener('mousemove', this._move);
    canvas.addEventListener('mousedown', this._click);
  }

  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // -1/0/+1 per axis from WASD or the arrow keys.
  moveVector() {
    let x = 0, y = 0;
    if (this.held('a', 'ArrowLeft')) x -= 1;
    if (this.held('d', 'ArrowRight')) x += 1;
    if (this.held('w', 'ArrowUp')) y -= 1;
    if (this.held('s', 'ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }

  get sprint() { return this.held('Shift'); }
  get shootHeld() { return this.held(' ', 'z'); }

  // Edge-triggered actions: true once, on the frame the key went down.
  pressed(...names) {
    for (const n of names) {
      if (this.edges.has(n)) { this.edges.delete(n); return true; }
    }
    return false;
  }

  get passPressed() { return this.pressed('x', 'k'); }
  get throughBallPressed() { return this.pressed('q'); }
  get shootReleased() { return this.pressed('shootRelease'); }
  get switchPressed() { return this.pressed('Tab', 'c'); }
  get restartPressed() { return this.pressed('r'); }
  get startPressed() { return this.pressed('Enter'); }
  get pausePressed() { return this.pressed('p', 'Escape'); }
  get mutePressed() { return this.pressed('m'); }

  // Title-menu navigation: up/down pick the row, left/right change its value.
  get menuUpPressed() { return this.pressed('ArrowUp', 'w'); }
  get menuDownPressed() { return this.pressed('ArrowDown', 's'); }
  get menuLeftPressed() { return this.pressed('ArrowLeft', 'a'); }
  get menuRightPressed() { return this.pressed('ArrowRight', 'd'); }
  get formationCyclePressed() { return this.pressed('f'); }

  // Which difficulty digit (1/2/3) was pressed this frame, or null.
  digitPressed() {
    for (const n of ['1', '2', '3']) {
      if (this.edges.has(n)) { this.edges.delete(n); return n; }
    }
    return null;
  }

  click() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.clickX, y: this.mouse.clickY };
  }

  endFrame() {
    this.edges.clear();
  }
}
