// Ember Apex GP — the AI drivers. Each rival chases a point ahead on the
// racing line, brakes for the corner it can see coming, and rubber-bands
// gently toward the player so the field stays close for a whole race.
import { LAPS } from './config.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export class AiDriver {
  // skill: 0..1 base ability; lane: the rival's preferred offset from the
  // centreline; difficulty: the selected difficulty multiplier.
  constructor(car, skill, lane, difficulty) {
    this.car = car;
    this.skill = skill;
    this.lane = lane;
    this.difficulty = difficulty;
    this.targetSpeed = 0;
  }

  drive(dt, track, playerProgress) {
    const car = this.car;
    const speed = car.speed;
    // Look further ahead the faster the car goes.
    const lookahead = 70 + speed * 0.42;
    const ahead = track.pointAt(car.dist + lookahead);
    const lane = this.lane + Math.sin(car.totalProgress / 700 + this.lane * 3) * 8;
    const nx = -Math.sin(ahead.angle);
    const ny = Math.cos(ahead.angle);
    const tx = ahead.x + nx * lane;
    const ty = ahead.y + ny * lane;
    const wantAngle = Math.atan2(ty - car.y, tx - car.x);
    const steer = clamp(angleDiff(wantAngle, car.heading) * 2.4, -1, 1);

    // Cornering speed: the sharper the turn ahead, the slower the target.
    const turn = Math.abs(track.turnAhead(car.dist + 30, 170));
    const cornerFactor = clamp(1 - turn * 1.15, 0.42, 1);
    let target = 560 * this.skill * this.difficulty * cornerFactor;
    if (car.offRoad) target = Math.min(target, 330);
    // Rubber band: reel a distant leader back in, let a straggler catch up.
    const gap = playerProgress - car.totalProgress;
    target *= 1 + clamp(gap / track.length, -0.14, 0.14);
    this.targetSpeed = target;

    let throttle = 0;
    if (speed < target - 12) throttle = 1;
    else if (speed > target + 40) throttle = -0.8;
    else if (speed > target + 12) throttle = 0;

    return { throttle, steer, drift: false };
  }
}

// Where a finished rival's result time comes from while the player waits:
// project the remaining distance at the rival's cruising speed.
export function projectedFinishTime(car, track, raceTime) {
  const remaining = Math.max(0, LAPS * track.length - car.totalProgress);
  const cruise = Math.max(240, car.speed || 420);
  return raceTime + remaining / cruise;
}
