// The ball: position, velocity and height. Height (z) is only visual — a shot
// rises off the ground and its shadow stays behind — but it is what makes a shot
// read as a shot instead of a fast pass. Physics never reads the DOM.
import { BALL, PITCH } from './config.js';
import { clamp } from './random.js';

export class Ball {
  constructor() {
    this.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  }

  reset(x, y) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.z = 0; this.vz = 0;
    this.lastTouch = null; // team key that touched it last
    this.owner = null;     // player currently dribbling it, if any
    this.noTrap = null;
    this.noTrapT = 0;
    this.speedTrail = 0;   // 0..1, how fast it moves, for the motion trail
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  step(dt) {
    this.noTrapT = Math.max(0, this.noTrapT - dt);
    if (this.owner) {
      // Dribbling: the ball rides a step ahead of its owner.
      this.x = this.owner.x + this.owner.faceX * 16;
      this.y = this.owner.y + this.owner.faceY * 16;
      this.vx = 0; this.vy = 0;
      this.z = 0;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Height is a little parabola: it rises, then falls back to the grass.
    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dt;
      this.vz -= 520 * dt;
      if (this.z <= 0) { this.z = 0; this.vz = 0; }
    }
    const f = Math.pow(BALL.friction, dt * 60);
    this.vx *= f; this.vy *= f;
    if (this.speed < BALL.stopSpeed) { this.vx = 0; this.vy = 0; }
    this.speedTrail = clamp(this.speed / 700, 0, 1);
    this._bouncePosts();
  }

  // The posts are the only hard obstacles: a ball hitting one pings off.
  _bouncePosts() {
    const cy = PITCH.y + PITCH.h / 2;
    const gh = PITCH.goalHalf;
    for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
      for (const py of [cy - gh, cy + gh]) {
        const dx = this.x - gx, dy = this.y - py;
        const d = Math.hypot(dx, dy);
        if (d < BALL.radius + 4 && d > 0.01) {
          const nx = dx / d, ny = dy / d;
          const dot = this.vx * nx + this.vy * ny;
          if (dot < 0) {
            this.vx -= 2 * dot * nx;
            this.vy -= 2 * dot * ny;
            this.vx *= 0.7; this.vy *= 0.7;
          }
          this.x = gx + nx * (BALL.radius + 4);
          this.y = py + ny * (BALL.radius + 4);
        }
      }
    }
  }

  // A pass travels to a spot (usually a teammate's run), a shot flies at goal.
  // Either way the kicker may not catch their own ball back in the same breath.
  kick(angle, power, rise) {
    if (this.owner) { this.noTrap = this.owner; this.noTrapT = 0.35; }
    const speed = BALL.shootBase + (BALL.shootMax - BALL.shootBase) * power;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.vz = rise * 260;
    this.z = 0.1;
    this.owner = null;
  }

  passTo(x, y) {
    if (this.owner) { this.noTrap = this.owner; this.noTrapT = 0.35; }
    const d = Math.hypot(x - this.x, y - this.y);
    const speed = Math.min(BALL.passSpeed, 240 + d * 1.15);
    this.vx = ((x - this.x) / d) * speed;
    this.vy = ((y - this.y) / d) * speed;
    this.vz = 0; this.z = 0;
    this.owner = null;
  }

  // A loose ball a player runs into sticks to their feet when it is slow enough.
  // A ball too hot to control (a full-power shot) cannot be trapped at all; a
  // keeper in its path may still parry it away, or it flies straight through.
  // The keeper's parry reach is wider than a trap: a dive covers more grass.
  // A hard shot at the keeper is never a certain catch: held, parried, or
  // squeezed through, with hotter balls harder to hold.
  tryTrap(player, rng) {
    if (this.owner || this.z > 26) return false;
    if (this.noTrapT > 0 && player === this.noTrap) return false;
    const d = Math.hypot(this.x - player.x, this.y - player.y);
    const parryRadius = player.role === 'GK' ? 30 : BALL.trapRadius;
    if (d >= parryRadius) return false;
    if (player.role === 'GK' && this.speed > 420) {
      const roll = rng ? rng() : 0.5;
      if (this.speed > 640) {
        if (roll < 0.6) return this._parry(player, rng);
        return false;
      }
      if (roll < 0.5) {
        // Held: fall through to the trap below (needs d < trapRadius).
      } else if (roll < 0.8) {
        return this._parry(player, rng);
      } else {
        return false;
      }
    } else if (this.speed > 640) {
      return false; // too hot for anyone but a keeper to touch
    }
    if (d < BALL.trapRadius) {
      this.owner = player;
      this.lastTouch = player.team;
      this.vx = 0; this.vy = 0;
      return true;
    }
    return false;
  }

  // A keeper's parry: the ball spills away from the keeper at half speed.
  _parry(player, rng) {
    const a = Math.atan2(this.y - player.y, this.x - player.x) + (rng() - 0.5) * 0.8;
    this.vx = Math.cos(a) * this.speed * 0.45;
    this.vy = Math.sin(a) * this.speed * 0.45;
    this.lastTouch = player.team;
    return 'parry';
  }
}
