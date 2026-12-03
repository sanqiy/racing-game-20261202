// Ember Apex GP — particles and skid marks: dust kicked up on the grass,
// tyre smoke while drifting, sparks on contact, boost flames and finish
// confetti. Purely visual, capped so it can never grow without bound.
import { mulberry32 } from './random.js';

export class Particles {
  constructor() {
    this.list = [];
    this.skids = [];
    this.lastWheels = new Map();
    this.rng = mulberry32(20261202);
  }

  spawn(x, y, vx, vy, life, size, color, kind) {
    if (this.list.length > 420) this.list.shift();
    this.list.push({ x, y, vx, vy, life, maxLife: life, size, color, kind });
  }

  dust(car) {
    for (let i = 0; i < 2; i++) {
      this.spawn(
        car.x - Math.cos(car.heading) * 14 + (this.rng() - 0.5) * 18,
        car.y - Math.sin(car.heading) * 14 + (this.rng() - 0.5) * 18,
        -car.vx * 0.12 + (this.rng() - 0.5) * 40,
        -car.vy * 0.12 + (this.rng() - 0.5) * 40,
        0.5 + this.rng() * 0.4, 5 + this.rng() * 7, '#c9b18a', 'dust',
      );
    }
  }

  smoke(car) {
    const back = car.length / 2;
    for (const side of [-1, 1]) {
      const px = car.x - Math.cos(car.heading) * back + -Math.sin(car.heading) * side * car.width * 0.42;
      const py = car.y - Math.sin(car.heading) * back + Math.cos(car.heading) * side * car.width * 0.42;
      this.spawn(px, py, -car.vx * 0.08, -car.vy * 0.08, 0.7, 6 + this.rng() * 6, '#d8d8d8', 'smoke');
    }
  }

  sparks(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = 120 + this.rng() * 180;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.3, 2.5, '#ffd32a', 'spark');
    }
  }

  boostFlame(car) {
    const back = car.length / 2 + 4;
    const bx = car.x - Math.cos(car.heading) * back;
    const by = car.y - Math.sin(car.heading) * back;
    this.spawn(bx, by, -Math.cos(car.heading) * 120, -Math.sin(car.heading) * 120, 0.28, 7, '#37c8ff', 'flame');
    this.spawn(bx, by, -Math.cos(car.heading) * 90, -Math.sin(car.heading) * 90, 0.2, 5, '#ff9f1a', 'flame');
  }

  confetti(x, y) {
    const colors = ['#ff7a1a', '#19c2c2', '#ffd32a', '#a55eea', '#3ddc5a'];
    for (let i = 0; i < 90; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = 60 + this.rng() * 320;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s - 120, 1.2 + this.rng(), 4, colors[i % colors.length], 'confetti');
    }
  }

  // Skid marks: one short segment per rear wheel per frame while drifting,
  // each fading over five seconds. Last wheel positions are kept per car.
  addSkid(car) {
    const back = car.length / 2 - 2;
    const wheels = [-1, 1].map((side) => ({
      x: car.x - Math.cos(car.heading) * back + -Math.sin(car.heading) * side * car.width * 0.4,
      y: car.y - Math.sin(car.heading) * back + Math.cos(car.heading) * side * car.width * 0.4,
    }));
    const prev = this.lastWheels.get(car.index);
    if (prev) {
      for (let i = 0; i < 2; i++) {
        this.skids.push({ x1: prev[i].x, y1: prev[i].y, x2: wheels[i].x, y2: wheels[i].y, life: 5 });
      }
    }
    this.lastWheels.set(car.index, wheels);
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  clearSkidsFor(car) {
    this.lastWheels.delete(car.index);
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) { this.list.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2.2 * dt);
      p.vy *= Math.exp(-2.2 * dt);
      if (p.kind === 'confetti') p.vy += 260 * dt;
    }
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life -= dt;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }
  }
}
