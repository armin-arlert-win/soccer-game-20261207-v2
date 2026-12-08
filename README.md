# Garuda Cup — Liga Kampung (Make the best soccer game)

[![Competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/armin-arlert-win/soccer-game-20261207-v2/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/armin-arlert-win/soccer-game-20261207-v2/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A 5-a-side soccer game from a neighbourhood league in Indonesia. Garuda Merah
take on Biru Samudra over two 45-minute halves (three real minutes), on a fully
marked pitch with two goals, a live scoreboard and a clock — and a crowd in the
stands that leaps up when the ball crosses the line.

## What is new in v2

- **Title menu** — pick a difficulty (Mudah / Sedang / Sulit, changing the
  opponent's pressing, tackling, keeper and passing, plus your stamina drain
  and shot error) and a formation (2-1-1, 1-2-1, 2-2-0) with arrow keys,
  number keys, F, or the mouse, before kick-off.
- **Match statistics** — shots, shots on target, possession %, pass accuracy,
  fouls and tackles won, shown in a table at half-time and at full time.
- **Through balls** — Q plays a pass into the space ahead of a runner, and
  teammates now make off-ball runs into the open channel. The away side only
  presses when the carrier is in its half, dwells too long, or nears its goal.
- **Readable at a glance** — a bigger ball with a longer trail, stronger
  pitch markings, a stamina bar under every player, a shot power meter and a
  stamina HUD, and a scoreboard that also shows difficulty and formation.
- **Mouse aiming** — click a teammate to pass to them, or click open grass to
  aim your next shot (a gold crosshair marks the spot).
- **Feel** — a whistle at kick-off, half-time and full time, and a goal
  celebration: the scorers bounce while the crowd roars.

## How to play

- **Move** — WASD or the arrow keys. The gold ring marks your player.
- **Pass** — X, or click a teammate to pass straight to them. Passes lead the
  receiver's run; teammates spread out and make runs of their own.
- **Through ball** — Q plays it into the space ahead of the runner.
- **Shoot** — hold SPACE to charge, release to shoot. A harder shot rises
  higher off the grass and flies faster; aim up or down for the far corner, or
  click the grass to aim with the mouse. The power meter shows the charge.
- **Sprint** — SHIFT, which drains stamina (the bar above your player and in
  the HUD). A gassed player cannot sprint until they recover.
- **Tackle** — X without the ball, close to the carrier, pokes it loose.
  A wild miss counts as a foul.
- **Switch player** — TAB picks the teammate nearest the ball.
- **P** pauses, **M** mutes, **R** starts a new match after full time.

## The match

Kick-off, throw-ins, corners and goal kicks all restart play. The away side
presses the ball when the trigger says so, its keeper tracks the line and
dives at shots, and its forwards shoot when they get in range. A goal freezes
the game on a GOOOL! banner while the crowd roars and the scorers celebrate,
then play restarts from the centre. At 45:00 the teams swap ends and the
half-time panel shows the match statistics; at 90:00 the long whistle blows
and the full-time panel shows the scorers and the full statistics table.

## Tech

- `game/` is plain static files — `index.html` plus one ES module per job
  (`config`, `random`, `input`, `audio`, `physics`, `ai`, `world`, `render`,
  `shots`, `main`, plus `difficulty`, `formations`, `matchStats`). No library,
  no build step, no network request.
- All art is painted in code on a 2D canvas; all sound is synthesized with
  WebAudio (kick thump, whistle, crowd bed, goal horn). No image or audio
  files ship in the game.
- `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and
  writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
- Serve it locally with `node serve.ts`, then open http://localhost:8080.
