// The match itself: the state machine (title, kickoff, play, goal, halftime,
// full time), the clock, the score, the restarts, and the human's player. The
// physics lives in physics.js and the brains in ai.js; this file decides what a
// goal, a throw-in or a half-time means. Difficulty, formations and match
// statistics plug in here: the title menu picks them, the play step records
// them, and the halftime/full-time panels read them.
import { BALL, CANVAS_W, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { Ball } from './physics.js';
import { updateAI, bestPassTarget, bestThroughBallTarget } from './ai.js';
import { clamp, makeRng } from './random.js';
import { difficultySettings, stepDifficulty, DIFFICULTY_ORDER } from './difficulty.js';
import { formationSpots, stepFormation, FORMATION_ORDER, DEFAULT_FORMATION } from './formations.js';
import { MatchStats } from './matchStats.js';

const NAMES = {
  home: ['Bambang', 'Agus', 'Slamet', 'Rian', 'Joko'],
  away: ['Dedi', 'Eko', 'Fajar', 'Gilang', 'Hendra'],
};
const NUMBERS = [1, 2, 3, 7, 9];

// Title-menu geometry, shared with render.js so a click on a drawn box and a
// click test in this file can never drift apart. Rows: 0 difficulty, 1 formation.
export const TITLE_MENU = {
  rows: [
    { key: 'difficulty', label: 'KESULITAN', y: 408 },
    { key: 'formation', label: 'FORMASI', y: 498 },
  ],
  boxW: 200, boxH: 42, gap: 20,
};

export function titleMenuBoxes() {
  const total = TITLE_MENU.boxW * 3 + TITLE_MENU.gap * 2;
  const x0 = (CANVAS_W - total) / 2;
  const boxes = [];
  TITLE_MENU.rows.forEach((row, ri) => {
    for (let i = 0; i < 3; i++) {
      boxes.push({
        row: ri, key: row.key, index: i,
        x: x0 + i * (TITLE_MENU.boxW + TITLE_MENU.gap),
        y: row.y, w: TITLE_MENU.boxW, h: TITLE_MENU.boxH,
      });
    }
  });
  return boxes;
}

export class World {
  constructor(seed = 1) {
    this.rng = makeRng(seed);
    this.ball = new Ball();
    this.players = [];
    this.log = [];
    this.sounds = null;
    this.difficultyKey = 'medium';
    this.formationKey = DEFAULT_FORMATION;
    this.menuRow = 0;
    this.stats = new MatchStats();
    this.resetMatch();
  }

  difficulty() {
    return difficultySettings(this.difficultyKey);
  }

  resetMatch() {
    this.state = 'title';
    this.stateT = 0;
    this.paused = false;
    this.score = { home: 0, away: 0 };
    this.clock = 0;          // real seconds of play elapsed
    this.half = 1;
    this.scorers = [];
    this.charge = 0;
    this.charging = false;
    this.shake = 0;
    this.crowd = 0.15;
    this.restartFreeze = 0;
    this.banner = null;
    this.shotAim = null;     // where the mouse told the next shot to go
    this.passInFlight = null;
    this.carrierDwell = 0;   // seconds the current carrier has held the ball
    this._dwellCarrier = null;
    this.lastScorerTeam = null;
    this.celebration = 0;
    this.stats.reset();
    this.players = [];
    const homeSpots = formationSpots(this.formationKey);
    const awaySpots = formationSpots(DEFAULT_FORMATION);
    for (const team of ['home', 'away']) {
      const spots = team === 'home' ? homeSpots : awaySpots;
      spots.forEach((spot, i) => {
        this.players.push({
          team, role: spot.role, num: NUMBERS[i], name: NAMES[team][i],
          x: 0, y: 0, vx: 0, vy: 0, faceX: 1, faceY: 0,
          stamina: PLAYER.staminaMax, tackleCd: 0,
          homeX: 0, homeY: 0, controlled: false,
          formation: spots, spotIndex: i,
        });
      });
    }
    this.controlled = null;
    this._carrier = null; // who had the ball last frame: control follows a change
    this._placeFormation('home');
  }

  // +1 attacks right, -1 attacks left. Home starts attacking right.
  attackDir(team) {
    const homeRight = this.half === 1;
    if (team === 'home') return homeRight ? 1 : -1;
    return homeRight ? -1 : 1;
  }
  defendDir(team) { return this.attackDir(team); }
  ownGoalX(team) { return this.attackDir(team) > 0 ? PITCH.x : PITCH.x + PITCH.w; }
  oppGoalX(team) { return this.attackDir(team) > 0 ? PITCH.x + PITCH.w : PITCH.x; }

  _placeFormation(kickoffTeam) {
    for (const p of this.players) {
      const spot = p.formation[p.spotIndex];
      const dir = this.attackDir(p.team);
      const gx = this.ownGoalX(p.team);
      p.homeX = gx + dir * spot.x * PITCH.w;
      p.homeY = PITCH.y + spot.y * PITCH.h;
      p.x = p.homeX; p.y = p.homeY;
      p.vx = 0; p.vy = 0;
      p.faceX = dir; p.faceY = 0;
      p.stamina = PLAYER.staminaMax;
    }
    const cy = PITCH.y + PITCH.h / 2;
    const cx = PITCH.x + PITCH.w / 2;
    this.ball.reset(cx, cy);
    // The striker takes the kick-off; a formation without one (2-2-0) sends its
    // furthest-forward midfielder instead.
    const kicker = this.players.find((p) => p.team === kickoffTeam && p.role === 'FW')
      || this.players
        .filter((p) => p.team === kickoffTeam && p.role !== 'GK')
        .sort((a, b) => b.formation[b.spotIndex].x - a.formation[a.spotIndex].x)[0];
    kicker.x = cx - this.attackDir(kickoffTeam) * 24;
    kicker.y = cy + 10;
    kicker.faceX = this.attackDir(kickoffTeam);
    this.ball.owner = kicker;
    this.ball.lastTouch = kickoffTeam;
    this._carrier = kicker;
    this._setControlled(this.players.find((p) => p.team === 'home' && p.role === 'FW')
      || this.players.find((p) => p.team === 'home' && p.role === 'MF'));
  }

  _setControlled(p) {
    if (!p || p.role === 'GK') return;
    for (const q of this.players) q.controlled = false;
    p.controlled = true;
    this.controlled = p;
  }

  startMatch() {
    this.resetMatch();
    this.state = 'kickoff';
    this.stateT = 0;
    this._placeFormation('home');
    this.banner = { text: 'GARUDA CUP', sub: 'Garuda Merah vs Biru Samudra — tekan ENTER untuk kick-off', t: 0 };
    if (this.sounds) this.sounds.whistle(1);
    this.log.push('kickoff home');
  }

  displayClock() {
    const total = Math.min(Math.floor(this.clock * 30), 90 * 60);
    const m = Math.floor(total / 60), s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ---- events the other modules call back into ---------------------------

  onKick(p, power) {
    this.crowd = clamp(this.crowd + 0.08 + power * 0.1, 0, 1);
    if (this.sounds) this.sounds.kick(power);
  }

  onTackle(p) {
    this.crowd = clamp(this.crowd + 0.1, 0, 1);
    this.log.push(`tackle ${p.team} ${p.name}`);
  }

  onGoal(team, scorer) {
    this.score[team] += 1;
    this.scorers.push({ team, name: scorer.name, minute: this.displayClock() });
    this.state = 'goal';
    this.stateT = 0;
    this.shake = 7;
    this.crowd = 1;
    this.lastScorerTeam = team;
    this.celebration = MATCH.goalPause;
    this.banner = { text: 'GOOOL!', sub: `${TEAMS[team].name} — ${scorer.name} ${this.displayClock()}`, t: 0 };
    if (this.sounds) { this.sounds.cheer(); this.sounds.goalHorn(); }
    this.log.push(`goal ${team} ${scorer.name} ${this.score.home}-${this.score.away}`);
  }

  // A shot leaves a foot: count it, and whether it was on target.
  noteShot(team, onTarget) {
    this.stats.recordShot(team, onTarget);
  }

  // A pass leaves a foot: count the attempt and watch for its receiver.
  notePass(team) {
    this.stats.recordPassAttempt(team);
    this.passInFlight = { team, t: 1.2 };
  }

  // ---- title menu --------------------------------------------------------

  _titleMenuStep(input) {
    if (input.menuUpPressed) this.menuRow = 0;
    if (input.menuDownPressed) this.menuRow = 1;
    if (input.menuLeftPressed) this._stepMenuRow(-1);
    if (input.menuRightPressed) this._stepMenuRow(1);
    const digit = input.digitPressed();
    if (digit) {
      this.difficultyKey = DIFFICULTY_ORDER[Number(digit) - 1];
      this.menuRow = 0;
    }
    if (input.formationCyclePressed) {
      this.formationKey = stepFormation(this.formationKey, 1);
      this.menuRow = 1;
    }
    const click = input.click();
    if (click) {
      const box = titleMenuBoxes().find((b) =>
        click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
      if (box) {
        this.menuRow = box.row;
        if (box.key === 'difficulty') this.difficultyKey = DIFFICULTY_ORDER[box.index];
        else this.formationKey = FORMATION_ORDER[box.index];
      }
    }
    if (input.startPressed) this.startMatch();
  }

  _stepMenuRow(dir) {
    if (this.menuRow === 0) this.difficultyKey = stepDifficulty(this.difficultyKey, dir);
    else this.formationKey = stepFormation(this.formationKey, dir);
  }

  // ---- per-frame update ---------------------------------------------------

  step(dt, input, sounds) {
    this.sounds = sounds;
    this.stateT += dt;
    this.shake = Math.max(0, this.shake - dt * 14);
    this.crowd = Math.max(0.12, this.crowd - dt * 0.12);
    this.celebration = Math.max(0, this.celebration - dt);
    if (this.banner) this.banner.t += dt;

    if (input) {
      if (input.mutePressed && sounds) sounds.toggleMute();
      if (this.state === 'title') { this._titleMenuStep(input); return; }
      if (this.state === 'fulltime' && input.restartPressed) { this.startMatch(); return; }
      if (input.pausePressed && (this.state === 'play' || this.paused)) this.paused = !this.paused;
    }
    if (this.paused) return;

    switch (this.state) {
      case 'title': break;
      case 'kickoff':
        if (this.stateT >= MATCH.kickoffPause) { this.state = 'play'; this.stateT = 0; }
        break;
      case 'goal':
        if (this.stateT >= MATCH.goalPause) {
          const conceding = this.scorers[this.scorers.length - 1].team === 'home' ? 'away' : 'home';
          this._placeFormation(conceding);
          this.state = 'kickoff'; this.stateT = 0; this.banner = null;
        }
        break;
      case 'halftime':
        if (this.stateT >= MATCH.halftimePause) {
          this.half = 2;
          this._placeFormation('away');
          this.state = 'kickoff'; this.stateT = 0; this.banner = null;
        }
        break;
      case 'restart':
        if (this.stateT >= 0.8) { this.state = 'play'; this.stateT = 0; }
        break;
      case 'play':
        this.clock += dt;
        this._playStep(dt, input);
        if (this.clock >= MATCH.halfSeconds * 2) this._fullTime();
        else if (this.half === 1 && this.clock >= MATCH.halfSeconds) this._halfTime();
        break;
      case 'fulltime': break;
    }
  }

  _halfTime() {
    this.state = 'halftime'; this.stateT = 0;
    this.banner = { text: 'JEDA BABAK', sub: `Garuda Merah ${this.score.home} — ${this.score.away} Biru Samudra`, t: 0 };
    if (this.sounds) this.sounds.whistle(2);
    this.log.push('halftime');
  }

  _fullTime() {
    this.state = 'fulltime'; this.stateT = 0;
    const h = this.score.home, a = this.score.away;
    const result = h > a ? 'GARUDA MERAH MENANG!' : a > h ? 'BIRU SAMUDRA MENANG!' : 'IMBANG!';
    this.banner = { text: 'PELUIT PANJANG', sub: `${result} ${h} — ${a}`, t: 0 };
    if (this.sounds) this.sounds.whistle(3);
    this.log.push(`fulltime ${h}-${a}`);
  }

  _playStep(dt, input) {
    const ball = this.ball;
    // Possession: whoever holds it, or whoever touched it last on a loose ball.
    this.stats.addPossession(ball.owner ? ball.owner.team : ball.lastTouch, dt);
    // How long the carrier has held it: the press trigger reads this.
    if (ball.owner === this._dwellCarrier && ball.owner) this.carrierDwell += dt;
    else { this._dwellCarrier = ball.owner; this.carrierDwell = 0; }
    if (this.passInFlight) {
      this.passInFlight.t -= dt;
      if (this.passInFlight.t <= 0) this.passInFlight = null;
    }
    // Control follows the ball when possession changes hands — a pass received,
    // a trap, a kick-off — but never every frame: a player who Tabs away from
    // the carrier stays switched until the ball changes hands.
    if (ball.owner !== this._carrier) {
      this._carrier = ball.owner;
      if (ball.owner && ball.owner.team === 'home' && !ball.owner.controlled) {
        this._setControlled(ball.owner);
      }
    }
    if (input) this._controlStep(dt, input);
    updateAI(this, dt);
    // Separation: players are solid and never stack on one spot.
    this._separate();
    ball.step(dt);
    for (const p of this.players) {
      const caught = ball.tryTrap(p, this.rng);
      if (caught === 'parry') this.log.push(`save ${p.team} ${p.name}`);
      if (caught === true && this.passInFlight && this.passInFlight.team === p.team) {
        this.stats.recordPassComplete(p.team);
        this.passInFlight = null;
      }
    }
    this._checkBounds();
  }

  _controlStep(dt, input) {
    const p = this.controlled;
    if (!p || this.state !== 'play') return;
    const diff = this.difficulty();
    const mv = input.moveVector();
    const wantSprint = input.sprint && p.stamina > 1 && (mv.x !== 0 || mv.y !== 0);
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * diff.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    if (mv.x !== 0 || mv.y !== 0) {
      p.vx += mv.x * PLAYER.accel * dt;
      p.vy += mv.y * PLAYER.accel * dt;
      p.faceX = mv.x; p.faceY = mv.y;
    }
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > speed) { p.vx = (p.vx / sp) * speed; p.vy = (p.vy / sp) * speed; }
    p.x = clamp(p.x + p.vx * dt, PITCH.x - 30, PITCH.x + PITCH.w + 30);
    p.y = clamp(p.y + p.vy * dt, PITCH.y - 30, PITCH.y + PITCH.h + 30);
    p.vx *= Math.pow(0.88, dt * 60);
    p.vy *= Math.pow(0.88, dt * 60);

    const hasBall = this.ball.owner === p;
    if (input.switchPressed) this._switchControl();
    if (hasBall && input.passPressed) this._doPass(null, false);
    if (hasBall && input.throughBallPressed) this._doThroughBall();
    const click = input.click();
    if (hasBall && click) {
      const mate = this.players.find((q) =>
        q.team === 'home' && q !== p && q.role !== 'GK' &&
        Math.hypot(q.x - click.x, q.y - click.y) < 42);
      if (mate) this._doPass(mate, false);
      // A click on open grass aims the next shot: the crosshair shows where.
      else this.shotAim = { x: click.x, y: click.y };
    }
    if (hasBall && input.shootHeld) {
      this.charging = true;
      this.charge = Math.min(1, this.charge + dt / 0.9);
    } else if (hasBall && this.charging && input.shootReleased) {
      this._doShoot();
    }
    if (!hasBall) { this.charging = false; this.charge = 0; }
    // Tackle without the ball: a press of X near the carrier pokes it loose.
    // A wild miss is a foul, and the stats count it.
    if (!hasBall && input.passPressed) {
      const carrier = this.ball.owner;
      if (carrier && carrier.team !== 'home' &&
          Math.hypot(carrier.x - p.x, carrier.y - p.y) < PLAYER.tackleRange + 14 &&
          p.tackleCd <= 0) {
        p.tackleCd = PLAYER.tackleCooldown;
        if (this.rng() < diff.tackleWin) {
          const a = Math.atan2(carrier.y - p.y, carrier.x - p.x) + (this.rng() - 0.5);
          this.ball.owner = null;
          this.ball.vx = Math.cos(a) * 280; this.ball.vy = Math.sin(a) * 280;
          this.ball.lastTouch = 'home';
          this.stats.recordTackleWon('home');
          this.onTackle(p);
        } else {
          this.stats.recordFoul('home');
        }
      }
    }
    p.tackleCd = Math.max(0, p.tackleCd - dt);
  }

  _switchControl() {
    const cands = this.players.filter((q) => q.team === 'home' && q.role !== 'GK');
    cands.sort((a, b) =>
      Math.hypot(a.x - this.ball.x, a.y - this.ball.y) - Math.hypot(b.x - this.ball.x, b.y - this.ball.y));
    const next = cands.find((q) => q !== this.controlled) || cands[0];
    this._setControlled(next);
  }

  _doPass(mate, through) {
    const p = this.controlled;
    const target = mate || bestPassTarget(this, p);
    if (!target) return;
    const dir = this.attackDir('home');
    const tx = through
      ? target.x + dir * 85 + target.vx * 0.3
      : target.x + target.vx * 0.22;
    const ty = through
      ? target.y + target.vy * 0.3
      : target.y + target.vy * 0.22;
    this.ball.passTo(tx, ty);
    this.ball.lastTouch = 'home';
    this.notePass('home');
    this.onKick(p, 0.35);
    this.log.push(`pass ${p.name} -> ${target.name}${through ? ' (through)' : ''}`);
  }

  // A through ball: played into the space ahead of a runner, not at their feet.
  _doThroughBall() {
    const p = this.controlled;
    const runner = bestThroughBallTarget(this, p);
    if (!runner) { this._doPass(null, false); return; }
    this._doPass(runner, true);
  }

  _doShoot() {
    const p = this.controlled;
    const power = 0.35 + 0.65 * this.charge;
    const goalX = this.oppGoalX('home');
    const cy = PITCH.y + PITCH.h / 2;
    let angle, onTarget;
    if (this.shotAim) {
      // The mouse said where: aim straight at the clicked spot.
      angle = Math.atan2(this.shotAim.y - this.ball.y, this.shotAim.x - this.ball.x);
      onTarget = Math.abs(this.shotAim.y - cy) < PITCH.goalHalf + 12
        && ((goalX > this.ball.x && this.shotAim.x > goalX - 40)
          || (goalX < this.ball.x && this.shotAim.x < goalX + 40));
      this.shotAim = null;
    } else {
      const mvY = p.faceY;
      // A harder difficulty steadies the boot; an easy one sprays the aim.
      const aimY = cy + (mvY < -0.3 ? -40 : mvY > 0.3 ? 40 : (this.rng() - 0.5) * 30)
        + (this.rng() - 0.5) * 2 * this.difficulty().shotError;
      // Aim from the ball, not the player: the ball rides a step ahead of its
      // carrier, and from close range that offset is the difference between the
      // corner and the post.
      angle = Math.atan2(aimY - this.ball.y, goalX - this.ball.x);
      onTarget = Math.abs(aimY - cy) < PITCH.goalHalf + 12;
    }
    this.ball.kick(angle, power, power * 0.85);
    this.ball.lastTouch = 'home';
    this.noteShot('home', onTarget);
    this.crowd = clamp(this.crowd + 0.3, 0, 1);
    this.onKick(p, power);
    this.log.push(`shot ${p.name} power ${power.toFixed(2)}`);
    this.charging = false;
    this.charge = 0;
  }

  _separate() {
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
  }

  _checkBounds() {
    const ball = this.ball;
    // A dribbled ball never leaves the pitch — and never scores by being
    // carried over the line: the ball rides a step ahead of its carrier, so a
    // keeper who catches it on the line would otherwise score an own goal
    // with the ball at his feet. Check the owner before the goal.
    if (ball.owner) return;
    const cy = PITCH.y + PITCH.h / 2;
    const inMouth = Math.abs(ball.y - cy) < PITCH.goalHalf;
    // A goal: the ball crosses the line inside the mouth, under the bar.
    // Who scored is the team attacking that end this half.
    if (ball.z < 34) {
      if (ball.x < PITCH.x && inMouth) return this._goalFor(this.attackDir('home') < 0 ? 'home' : 'away');
      if (ball.x > PITCH.x + PITCH.w && inMouth) return this._goalFor(this.attackDir('home') > 0 ? 'home' : 'away');
    }
    if (ball.x < PITCH.x - 4 || ball.x > PITCH.x + PITCH.w + 4) {
      // Past the goal line outside the mouth: goal kick or corner.
      const rightEnd = ball.x > PITCH.x + PITCH.w / 2;
      const defender = this.attackDir('home') > 0
        ? (rightEnd ? 'away' : 'home') : (rightEnd ? 'home' : 'away');
      const attacker = defender === 'home' ? 'away' : 'home';
      if (ball.lastTouch === attacker) this._restartGoalKick(defender);
      else this._restartCorner(attacker, rightEnd);
      return;
    }
    if (ball.y < PITCH.y - 4 || ball.y > PITCH.y + PITCH.h + 4) {
      const team = ball.lastTouch === 'home' ? 'away' : 'home';
      this._restartThrowIn(team);
    }
  }

  _goalFor(scoringTeam) {
    // The scorer is the player who had it, or the nearest of the scoring team.
    const scorer = (this.ball.owner && this.ball.owner.team === scoringTeam)
      ? this.ball.owner
      : this.players
        .filter((p) => p.team === scoringTeam)
        .sort((a, b) => Math.hypot(a.x - this.ball.x, a.y - this.ball.y) - Math.hypot(b.x - this.ball.x, b.y - this.ball.y))[0];
    this.ball.owner = null;
    this.onGoal(scoringTeam, scorer);
  }

  _restartThrowIn(team) {
    const ball = this.ball;
    const y = ball.y < PITCH.y ? PITCH.y + 6 : PITCH.y + PITCH.h - 6;
    const x = clamp(ball.x, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const taker = this._nearestOutfielder(team, x, y);
    this._placeRestart(taker, x, y, team);
    this.log.push(`throw-in ${team}`);
  }

  _restartCorner(team, attackingRight) {
    const x = attackingRight ? PITCH.x + PITCH.w - 12 : PITCH.x + 12;
    const y = this.ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 12 : PITCH.y + PITCH.h - 12;
    const taker = this._nearestOutfielder(team, x, y);
    this._placeRestart(taker, x, y, team);
    this.log.push(`corner ${team}`);
  }

  _restartGoalKick(team) {
    const dir = this.attackDir(team);
    const gx = this.ownGoalX(team);
    const x = gx + dir * PITCH.w * MATCH.goalKickSpot;
    const y = PITCH.y + PITCH.h / 2;
    const taker = this.players.find((p) => p.team === team && p.role === 'GK');
    this._placeRestart(taker, x, y, team);
    this.log.push(`goal-kick ${team}`);
  }

  _nearestOutfielder(team, x, y) {
    return this.players
      .filter((p) => p.team === team && p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  }

  _placeRestart(taker, x, y, team) {
    taker.x = x; taker.y = y;
    this.ball.reset(x, y);
    this.ball.owner = taker;
    this.ball.lastTouch = team;
    this._carrier = taker;
    if (team === 'home') this._setControlled(taker);
    this.state = 'restart';
    this.stateT = 0;
  }
}
