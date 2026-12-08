// Boot and the frame loop. With ?shot=… the page renders one frozen frame for a
// screenshot and stops; without it, it runs the match. window.__world exposes the
// live state for play-testing from the console.
import { CANVAS_H, CANVAS_W } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { buildShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const sounds = new SoundBank();
const renderer = new Renderer(7);

function firstGesture() {
  sounds.ensure();
}

if (params.has('shot')) {
  // Screenshot mode: one deterministic frame, no loop, no sound.
  const world = buildShot(params.get('shot'), Number(params.get('seed') || 1));
  window.__world = world;
  document.title = `Garuda Cup — ${params.get('shot')}`;
  renderer.render(ctx, world, 1200);
} else {
  const world = new World((Date.now() % 2147483647) || 1);
  const input = new Input(canvas);
  window.__world = world;
  window.addEventListener('keydown', firstGesture, { once: true });
  canvas.addEventListener('mousedown', firstGesture, { once: true });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    world.step(dt, input, sounds);
    sounds.setCrowd(world.crowd);
    renderer.render(ctx, world, now);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
