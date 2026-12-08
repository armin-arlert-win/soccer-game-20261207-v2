// The brains of the nine players the human does not control: teammates who spread
// out and make runs, opponents who press the ball, and keepers who guard the line.
// Every decision here is a small readable rule, never a black box. Difficulty
// tunes the opponent: how many press, how well they tackle, how far the keeper
// misreads a dive, and how cleanly the away side passes and shoots.
import { BALL, PITCH, PLAYER } from './config.js';
import { angleTo, clamp, dist2 } from './random.js';

function steer(p, tx, ty, speed, dt) {
  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const ax = ((tx - p.x) / d) * PLAYER.accel;
  const ay = ((ty - p.y) / d) * PLAYER.accel;
  p.vx += ax * dt; p.vy += ay * dt;
  const sp = Math.hypot(p.vx, p.vy);
  const cap = Math.min(speed, sp);
  if (sp > cap && sp > 0.01) { p.vx = (p.vx / sp) * cap; p.vy = (p.vy / sp) * cap; }
  p.faceX = p.vx / (sp || 1); p.faceY = p.vy / (sp || 1);
}

function movePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x - 30, PITCH.x + PITCH.w + 30);
  p.y = clamp(p.y, PITCH.y - 30, PITCH.y + PITCH.h + 30);
  p.vx *= Math.pow(0.88, dt * 60);
  p.vy *= Math.pow(0.88, dt * 60);
}

// Where a player stands when their team has the ball: formation spot shifted
// toward the attack, stretched wide so a pass always has somewhere to go.
function attackSpot(p, world) {
  const dir = world.attackDir(p.team);
  const spread = p.role === 'DF' ? 0.5 : p.role === 'MF' ? 0.75 : 1;
  const tx = p.homeX + dir * 130 * spread;
  const ty = clamp(p.homeY + (world.ball.y - (PITCH.y + PITCH.h / 2)) * 0.25, PITCH.y + 30, PITCH.y + PITCH.h - 30);
  return { x: tx, y: ty };
}

// Where the designated runner goes when their team has the ball: a sprint into
// the open channel ahead of the carrier, on the side with fewer defenders, so
// a through ball has somewhere to land. One runner at a time, the furthest
// forward outfielder who does not have the ball.
function runSpot(p, world) {
  const dir = world.attackDir(p.team);
  const carrier = world.ball.owner;
  const foes = world.players.filter((q) => q.team !== p.team && q.role !== 'GK');
  const midY = PITCH.y + PITCH.h / 2;
  const foeY = foes.length
    ? foes.reduce((s, q) => s + q.y, 0) / foes.length
    : midY;
  // Run to the side the defence has left open.
  const laneY = foeY > midY ? midY - 150 : midY + 150;
  const tx = clamp((carrier ? carrier.x : p.x) + dir * 200, PITCH.x + 60, PITCH.x + PITCH.w - 60);
  const ty = clamp(laneY + (p.homeY - midY) * 0.3, PITCH.y + 30, PITCH.y + PITCH.h - 30);
  return { x: tx, y: ty };
}

// The furthest-forward outfielder of a team who is not the carrier: the runner.
function designatedRunner(world, team) {
  const dir = world.attackDir(team);
  const cands = world.players.filter((p) =>
    p.team === team && p.role !== 'GK' && p !== world.ball.owner && !p.controlled);
  if (cands.length === 0) return null;
  cands.sort((a, b) => (b.x - a.x) * dir - (a.x - b.x) * dir);
  return cands[0];
}

// Where a player stands when defending: between the ball and their own goal.
function defendSpot(p, world) {
  const goalX = world.ownGoalX(p.team);
  const t = 0.35;
  const tx = p.homeX * (1 - t) + (goalX + (world.ball.x - goalX) * 0.45) * t;
  const ty = clamp(p.homeY * 0.6 + world.ball.y * 0.4, PITCH.y + 30, PITCH.y + PITCH.h - 30);
  return { x: tx, y: ty };
}

function goalkeeperSpot(p, world) {
  const goalX = world.ownGoalX(p.team);
  const cy = PITCH.y + PITCH.h / 2;
  // Stand a step off the line, tracking the ball's height on the pitch.
  const ty = clamp(cy + (world.ball.y - cy) * 0.45, cy - PITCH.goalHalf + 8, cy + PITCH.goalHalf - 8);
  return { x: goalX + (p.team === 'home' ? 14 : -14) * world.defendDir(p.team), y: ty };
}

// Press only when it is worth it: the carrier is in our half, has dwelled on
// the ball too long, or is already close to our goal. Otherwise hold shape —
// a press that chases everywhere leaves the defence open behind it.
function shouldPress(world, team) {
  const carrier = world.ball.owner;
  if (!carrier || carrier.team === team) return false;
  const dir = world.attackDir(team);
  const midX = PITCH.x + PITCH.w / 2;
  const inOwnHalf = (carrier.x - midX) * dir < 0;
  const nearOwnGoal = Math.abs(carrier.x - world.ownGoalX(team)) < 300;
  const dwelled = world.carrierDwell > 2;
  return inOwnHalf || nearOwnGoal || dwelled;
}

export function updateAI(world, dt) {
  const ball = world.ball;
  const diff = world.difficulty();
  const runner = ball.owner ? designatedRunner(world, ball.owner.team) : null;
  for (const p of world.players) {
    if (p.controlled) continue;
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    // The away side plays at the difficulty's pace; the home AI teammates do not.
    const speedMul = p.team === 'away' ? diff.aiSpeed : 1;

    if (p.role === 'GK') {
      // A keeper who catches the ball never dribbles: they distribute at once,
      // up the pitch. This check comes first — without it a keeper who traps
      // a shot would stand on the line holding it until someone tackles them.
      if (ball.owner === p) {
        aiWithBall(world, p, dt);
        movePlayer(p, dt);
        continue;
      }
      const spot = goalkeeperSpot(p, world);
      // A shot flying at the goal: dive for where it will cross the line.
      if (!ball.owner && ball.lastTouch !== p.team && Math.abs(ball.vx) > 240) {
        const goalX = world.ownGoalX(p.team);
        const t = (goalX - ball.x) / (ball.vx || 1);
        if (t > 0 && t < 1.1) {
          const iy = ball.y + ball.vy * t;
          if (Math.abs(iy - (PITCH.y + PITCH.h / 2)) < PITCH.goalHalf + 30) {
            // A dive is a guess, not a certainty: the keeper reads the line
            // with an error set by the difficulty, and dives a touch slower
            // than a sprint.
            const guess = iy + (world.rng() - 0.5) * diff.keeperDiveError;
            steer(p, goalX, guess, PLAYER.sprintSpeed * 0.95 * speedMul, dt);
            movePlayer(p, dt);
            continue;
          }
        }
      }
      steer(p, spot.x, spot.y, PLAYER.walkSpeed * 0.9, dt);
      movePlayer(p, dt);
      continue;
    }

    const hasBall = ball.owner && ball.owner.team === p.team;
    const carrier = ball.owner;
    if (hasBall) {
      if (carrier === p) {
        aiWithBall(world, p, dt);
      } else if (p === runner) {
        // The runner sprints into the open channel for a through ball.
        const spot = runSpot(p, world);
        steer(p, spot.x, spot.y, PLAYER.sprintSpeed * 0.95, dt);
      } else {
        const spot = attackSpot(p, world);
        steer(p, spot.x, spot.y, PLAYER.walkSpeed * speedMul, dt);
      }
    } else if (!ball.owner) {
      // Loose ball: the nearest two of each side chase it, the rest hold shape.
      const near = nearestChasers(world, p.team, 2).includes(p);
      if (near) steer(p, ball.x, ball.y, PLAYER.sprintSpeed * 0.92 * speedMul, dt);
      else {
        const spot = defendSpot(p, world);
        steer(p, spot.x, spot.y, PLAYER.walkSpeed * speedMul, dt);
      }
    } else {
      // Opponents have it: the nearest pressers close in only when the trigger
      // says so; the rest fall back and keep their shape.
      const pressers = nearestChasers(world, p.team, diff.pressers);
      if (pressers.includes(p) && shouldPress(world, p.team)) {
        steer(p, carrier.x, carrier.y, PLAYER.sprintSpeed * 0.95 * speedMul, dt);
        tryTackle(world, p, carrier, dt);
      } else {
        const spot = defendSpot(p, world);
        steer(p, spot.x, spot.y, PLAYER.walkSpeed * 1.05 * speedMul, dt);
      }
    }
    movePlayer(p, dt);
  }
}

function nearestChasers(world, team, n) {
  // The controlled player never counts: the presser slots are always AI
  // players, or an easy game with one presser stalls when the human's own
  // player happens to be nearest the ball.
  return world.players
    .filter((p) => p.team === team && p.role !== 'GK' && !p.controlled)
    .sort((a, b) => dist2(a.x, a.y, world.ball.x, world.ball.y) - dist2(b.x, b.y, world.ball.x, world.ball.y))
    .slice(0, n);
}

// The away AI's decisions with the ball: dribble upfield, pass when pressed,
// shoot when the goal is close enough to threaten. A keeper who catches the
// ball never dribbles: they distribute at once, up the pitch.
function aiWithBall(world, p, dt) {
  const ball = world.ball;
  const diff = world.difficulty();
  if (p.role === 'GK') {
    const mate = bestPassTarget(world, p);
    if (mate) {
      ball.passTo(mate.x + mate.vx * 0.25, mate.y + mate.vy * 0.25);
      world.notePass(p.team);
    } else {
      // Nobody open: clear it long toward the far end.
      ball.kick(angleTo(p.x, p.y, world.oppGoalX(p.team), PITCH.y + PITCH.h / 2), 0.45, 0.25);
    }
    ball.lastTouch = p.team;
    world.onKick(p, 0.4);
    return;
  }
  const goalX = world.oppGoalX(p.team);
  const cy = PITCH.y + PITCH.h / 2;
  const dGoal = Math.hypot(goalX - p.x, cy - p.y);
  const presser = world.players
    .filter((q) => q.team !== p.team && q.role !== 'GK')
    .reduce((best, q) => {
      const d = dist2(q.x, q.y, p.x, p.y);
      return d < best.d ? { q, d } : best;
    }, { q: null, d: Infinity });

  if (dGoal < diff.aiShootRange && Math.abs(p.y - cy) < 200 && ball.z === 0) {
    // In range: shoot at the far corner, power by distance. Aim from the ball,
    // which rides a step ahead of the carrier, not from the carrier.
    const aimY = cy + (p.y > cy ? -38 : 38);
    ball.kick(angleTo(ball.x, ball.y, goalX, aimY), clamp(0.55 + (300 - dGoal) / 500, 0.4, 1), 0.45);
    ball.lastTouch = p.team;
    world.noteShot(p.team, true);
    world.onKick(p, 0.8);
    return;
  }
  if (presser.d < 42 * 42 && world.rng() < 0.5) {
    // Pressed: pass to the most open teammate upfield, with a difficulty-sized
    // error on the delivery.
    const mate = bestPassTarget(world, p);
    if (mate) {
      const err = diff.aiPassError * 60;
      ball.passTo(
        mate.x + mate.vx * 0.25 + (world.rng() - 0.5) * 2 * err,
        mate.y + mate.vy * 0.25 + (world.rng() - 0.5) * 2 * err,
      );
      ball.lastTouch = p.team;
      world.notePass(p.team);
      world.onKick(p, 0.4);
      return;
    }
  }
  // Otherwise dribble toward goal, veering away from the nearest presser.
  let tx = goalX, ty = cy + (p.y - cy) * 0.4;
  if (presser.q) {
    const away = angleTo(presser.q.x, presser.q.y, p.x, p.y);
    tx = p.x + Math.cos(away) * 60 + (goalX - p.x) * 0.3;
    ty = p.y + Math.sin(away) * 60;
  }
  steer(p, tx, ty, PLAYER.walkSpeed * 1.05, dt);
}

// Best pass target: open, upfield, and roughly in the direction the carrier faces.
export function bestPassTarget(world, from) {
  const dir = world.attackDir(from.team);
  let best = null, bestScore = -Infinity;
  for (const m of world.players) {
    if (m.team !== from.team || m === from || m.role === 'GK') continue;
    const dx = m.x - from.x, dy = m.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 460) continue;
    const forward = (dx * dir) / d;
    const nearestFoe = Math.min(...world.players
      .filter((q) => q.team !== from.team)
      .map((q) => Math.hypot(q.x - m.x, q.y - m.y)));
    const score = forward * 2 + Math.min(nearestFoe, 120) / 60 - d / 400;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// Best through-ball runner: the teammate furthest upfield with the most space
// around them, so the pass lands in front of a run, not at standing feet.
export function bestThroughBallTarget(world, from) {
  const dir = world.attackDir(from.team);
  let best = null, bestScore = -Infinity;
  for (const m of world.players) {
    if (m.team !== from.team || m === from || m.role === 'GK') continue;
    const dx = m.x - from.x;
    const forward = dx * dir;
    if (forward < 20) continue; // only runners ahead of the ball
    const nearestFoe = Math.min(...world.players
      .filter((q) => q.team !== from.team)
      .map((q) => Math.hypot(q.x - m.x, q.y - m.y)));
    const score = forward / 100 + Math.min(nearestFoe, 160) / 80;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

function tryTackle(world, p, carrier, dt) {
  if (p.tackleCd > 0) return;
  const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
  if (d > PLAYER.tackleRange) return;
  p.tackleCd = PLAYER.tackleCooldown;
  const winChance = p.team === 'away' ? world.difficulty().tackleWin : 0.62;
  if (world.rng() < winChance) {
    // Poke it loose: the ball spills away from the tackler.
    const a = angleTo(p.x, p.y, carrier.x, carrier.y) + (world.rng() - 0.5) * 1.2;
    world.ball.owner = null;
    world.ball.vx = Math.cos(a) * 260;
    world.ball.vy = Math.sin(a) * 260;
    world.ball.lastTouch = p.team;
    world.stats.recordTackleWon(p.team);
    world.onTackle(p);
  } else {
    // Missed: the tackler stumbles a step and the carrier keeps it — a foul.
    world.stats.recordFoul(p.team);
    p.vx *= 0.2; p.vy *= 0.2;
  }
}
