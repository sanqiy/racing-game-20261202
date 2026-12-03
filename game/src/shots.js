// Ember Apex GP — screenshot staging. Opening the game with ?shot=start,
// ?shot=play or ?shot=end (plus &seed=) puts it in a fixed, deterministic
// scene and freezes the simulation, so the screenshots are real renders of
// the game's own code: the grid at the lights, a mid-race fight, and the
// results table.
import { LAPS } from './config.js';

export function stageShot(game, name) {
  game.frozen = true;
  if (name === 'start') {
    game.state = 'countdown';
    game.countdown = 1.6; // two lights lit, "2" on the board
    game.lastCount = 2;
    game.message = 'GET READY';
    game.raceTime = 0;
  } else if (name === 'play') {
    game.state = 'racing';
    game.raceTime = 74.6;
    game.bestLap = 31.2;
    game.message = 'LAP 2/3';
    game.messageTimer = 99;
    const track = game.track;
    const raceLen = track.length;
    // Spread the field along lap two, the player mid-pack and closing.
    const places = [
      { car: game.cars[1], at: 0.62, side: -12 },
      { car: game.cars[2], at: 0.55, side: 16 },
      { car: game.cars[0], at: 0.50, side: -6 },
      { car: game.cars[3], at: 0.44, side: 14 },
      { car: game.cars[4], at: 0.36, side: -16 },
    ];
    for (const p of places) {
      const dist = raceLen + p.at * raceLen;
      p.car.placeAtDistance(track, dist, p.side);
      p.car.lastLapMark = 31.2;
      p.car.lapTimes = [31.2];
    }
    game.player.drifting = true;
    game.particles.smoke(game.player);
    game.particles.smoke(game.player);
    game.position = 3;
  } else if (name === 'end') {
    game.state = 'finished';
    game.raceTime = 104.8;
    game.bestLap = 30.4;
    const track = game.track;
    const finals = [
      { car: game.cars[0], total: 98.4, best: 30.4 },
      { car: game.cars[1], total: 99.7, best: 31.1 },
      { car: game.cars[2], total: 101.9, best: 31.8 },
      { car: game.cars[3], total: 104.2, best: 32.5 },
      { car: game.cars[4], total: 107.6, best: 33.9 },
    ];
    for (const f of finals) {
      f.car.finished = true;
      f.car.finishTime = f.total;
      f.car.lapTimes = [f.best, f.best + 1.3, f.total - 2 * f.best - 1.3];
      f.car.totalProgress = LAPS * track.length + 40;
      f.car.placeAtDistance(track, LAPS * track.length + 40 + finals.indexOf(f) * 30, -14);
      f.car.vx = 0;
      f.car.vy = 0;
    }
    game.results = finals.map((f) => ({ car: f.car, total: f.total, bestLap: f.best }));
    game.position = 1;
  }
  // Render the staged frame once; the frozen loop keeps repainting it.
  game.render();
  const loop = () => {
    game.render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
