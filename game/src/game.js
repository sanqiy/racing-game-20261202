// Ember Apex GP — the game itself: state machine (title, countdown, racing,
// finishing, finished, paused), keyboard and mouse input, lap timing, race
// positions, results, and the per-frame update that ties cars, AI, sound and
// particles together.
import { CANVAS_W, CANVAS_H, LAPS, RACERS, TRACKS, DIFFICULTY, TUNING } from './config.js';
import { Track } from './track.js';
import { Car, resolveCollision } from './car.js';
import { AiDriver, projectedFinishTime } from './ai.js';
import { Particles } from './particles.js';
import { SoundEngine } from './audio.js';
import { Renderer } from './render.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sound = new SoundEngine();
    this.particles = new Particles();
    this.tracks = TRACKS;
    this.difficulties = DIFFICULTY;
    this.seed = 1;
    this.state = 'title';
    this.trackIndex = 0;
    this.difficulty = DIFFICULTY[1];
    this.track = new Track(TRACKS[0]);
    this.cars = [];
    this.drivers = [];
    this.player = null;
    this.raceTime = 0;
    this.countdown = 3;
    this.lastCount = 4;
    this.bestLap = null;
    this.message = '';
    this.messageTimer = 0;
    this.position = 1;
    this.results = [];
    this.finishWait = 0;
    this.uiButtons = [];
    this.frozen = false; // screenshot staging freezes the simulation
    this.keys = {};
    this.buildField();
    this.bindInput();
  }

  buildField() {
    this.cars = RACERS.map((spec, i) => new Car(spec, i));
    this.player = this.cars[0];
    this.drivers = this.cars.slice(1).map((car, i) => {
      const spec = RACERS[i + 1];
      const lanes = [-16, 14, -8, 18];
      return new AiDriver(car, spec.skill || 0.9, lanes[i % lanes.length], this.difficulty.ai);
    });
    // Grid order: the player starts last, so the race is a fight forward.
    const order = [this.cars[1], this.cars[2], this.cars[3], this.cars[4], this.cars[0]];
    order.forEach((car, slot) => car.placeOnGrid(this.track, slot));
    this.raceTime = 0;
    this.bestLap = null;
    this.results = [];
    this.finishWait = 0;
    this.position = 5;
    this.message = '';
    this.messageTimer = 0;
  }

  selectTrack(id) {
    const i = TRACKS.findIndex((t) => t.id === id);
    if (i < 0) return;
    this.trackIndex = i;
    this.track = new Track(TRACKS[i]);
    this.buildField();
  }

  selectDifficulty(id) {
    const d = DIFFICULTY.find((x) => x.id === id);
    if (!d) return;
    this.difficulty = d;
    for (const driver of this.drivers) driver.difficulty = d.ai;
  }

  startRace() {
    this.buildField();
    this.state = 'countdown';
    this.countdown = 3.0;
    this.lastCount = 4;
    this.raceTime = 0;
    this.message = 'GET READY';
    this.messageTimer = 2;
    this.sound.ensure();
  }

  restart() {
    this.state = 'title';
    this.buildField();
  }

  // ---- input ----

  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.sound.ensure();
      this.keys[e.key.toLowerCase()] = true;
      if (e.key === 'Enter' && (this.state === 'title' || this.state === 'finished')) this.startRace();
      if ((e.key === 'r' || e.key === 'R') && this.state !== 'title') this.startRace();
      if ((e.key === 'p' || e.key === 'P') && (this.state === 'racing' || this.state === 'paused')) {
        this.state = this.state === 'racing' ? 'paused' : 'racing';
      }
      if (e.key === 'm' || e.key === 'M') this.sound.toggleMute();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
    this.canvas.addEventListener('click', (e) => {
      this.sound.ensure();
      const rect = this.canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (CANVAS_W / rect.width);
      const y = (e.clientY - rect.top) * (CANVAS_H / rect.height);
      for (const b of this.uiButtons) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          this.handleAction(b.action);
          return;
        }
      }
      if (this.state === 'title') this.startRace();
    });
  }

  handleAction(action) {
    if (action === 'start' || action === 'restart') this.startRace();
    else if (action === 'resume') this.state = 'racing';
    else if (action.startsWith('track:')) this.selectTrack(action.slice(6));
    else if (action.startsWith('difficulty:')) this.selectDifficulty(action.slice(11));
  }

  playerInput() {
    const k = this.keys;
    const up = k['w'] || k['arrowup'];
    const down = k['s'] || k['arrowdown'];
    const left = k['a'] || k['arrowleft'];
    const right = k['d'] || k['arrowright'];
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      drift: !!k[' '],
    };
  }

  // ---- race logic ----

  update(dt) {
    if (this.frozen) return;
    dt = Math.min(dt, 1 / 30);
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n !== this.lastCount && n >= 0) {
        this.lastCount = n;
        this.sound.countBeep(n === 0);
      }
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.message = 'GO!';
        this.messageTimer = 1.2;
      }
      this.particles.update(dt);
      return;
    }
    if (this.state !== 'racing' && this.state !== 'finishing') {
      this.particles.update(dt);
      return;
    }
    this.raceTime += dt;
    this.messageTimer = Math.max(0, this.messageTimer - dt);
    if (this.messageTimer === 0) this.message = '';

    const effects = {
      dust: (car) => this.particles.dust(car),
      smoke: (car) => { this.particles.smoke(car); this.particles.addSkid(car); },
      boost: (car) => { this.sound.boost(); this.particles.boostFlame(car); },
    };
    const playerInput = this.state === 'racing' ? this.playerInput() : { throttle: 0, steer: 0, drift: false };
    this.player.update(dt, playerInput, this.track, effects);
    if (this.player.boostTimer > 0) this.particles.boostFlame(this.player);
    for (let i = 0; i < this.drivers.length; i++) {
      const car = this.cars[i + 1];
      // Rivals keep racing until they cross the line, even after the player
      // has finished, so the results table is real.
      const input = this.drivers[i].drive(dt, this.track, this.player.totalProgress);
      car.update(dt, input, this.track, effects);
      if (car.boostTimer > 0) this.particles.boostFlame(car);
    }
    // Car-to-car contact.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        if (resolveCollision(this.cars[i], this.cars[j])) {
          const a = this.cars[i];
          const b = this.cars[j];
          this.particles.sparks((a.x + b.x) / 2, (a.y + b.y) / 2);
          if (a.spec.player || b.spec.player) this.sound.thud();
        }
      }
    }
    // Laps, finish and positions.
    const raceLen = LAPS * this.track.length;
    for (const car of this.cars) {
      const lapsDone = Math.floor(car.totalProgress / this.track.length);
      if (!car.finished && car.totalProgress >= raceLen) {
        car.finished = true;
        car.finishTime = this.raceTime;
        const lapTime = this.raceTime - car.lastLapMark;
        car.lapTimes.push(lapTime);
        car.lapsCompleted = LAPS;
        if (car.spec.player) {
          this.message = 'FINISH!';
          this.messageTimer = 2;
          this.sound.lapChime();
          this.particles.confetti(car.x, car.y);
        }
      } else if (!car.finished && lapsDone > car.lapsCompleted && lapsDone >= 1) {
        const lapTime = this.raceTime - car.lastLapMark;
        car.lastLapMark = this.raceTime;
        car.lapTimes.push(lapTime);
        car.lapsCompleted = lapsDone;
        if (car.spec.player) {
          if (this.bestLap == null || lapTime < this.bestLap) this.bestLap = lapTime;
          this.message = lapsDone + 1 === LAPS ? 'FINAL LAP!' : `LAP ${lapsDone + 1}/${LAPS}`;
          this.messageTimer = 1.6;
          this.sound.lapChime();
        }
      }
    }
    const ordered = [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    this.position = ordered.indexOf(this.player) + 1;
    if (this.player.finished && this.state === 'racing') {
      this.state = 'finishing';
      this.finishWait = 0;
    }
    if (this.state === 'finishing') {
      this.finishWait += dt;
      const allDone = this.cars.every((c) => c.finished);
      if (allDone || this.finishWait > 14) this.showResults();
    }
    this.particles.update(dt);
    const speedRatio = clamp(this.player.speed / TUNING.playerTopSpeed, 0, 1);
    this.sound.engine(speedRatio, this.state === 'racing');
  }

  showResults() {
    this.state = 'finished';
    this.results = [...this.cars]
      .map((car) => ({
        car,
        total: car.finished ? car.finishTime : projectedFinishTime(car, this.track, this.raceTime),
        bestLap: car.lapTimes.length ? Math.min(...car.lapTimes) : null,
      }))
      .sort((a, b) => a.total - b.total);
    this.sound.engine(0, false);
  }

  render() {
    this.renderer.draw(this);
  }
}
