// Ember Apex GP — bootstrap: build the game, run the frame loop, and stage
// a deterministic screenshot when the page is opened with ?shot=.
import { Game } from './game.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1');
if (Number.isFinite(seed)) game.seed = seed;

if (shot) {
  stageShot(game, shot);
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    game.update(dt);
    game.render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // A staged screenshot still needs one rendered frame.
  game.render();
}
// Expose the game for playtesting and debugging from the console.
window.__game = game;
