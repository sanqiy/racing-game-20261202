// Ember Apex GP — car physics. An arcade vector model: the car has a heading
// and a velocity vector; drive force pushes along the heading, lateral grip
// scrubs sideways slide (weak on grass, weaker still with the handbrake held),
// and drag caps the speed. Off the road the car is slower and looser.
import { CAR_RADIUS, ROAD_HALF, TUNING } from './config.js';
import { wrapDistance } from './track.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class Car {
  constructor(spec, index) {
    this.spec = spec;
    this.index = index;
    this.name = spec.name;
    this.color = spec.color;
    this.dark = spec.dark;
    this.length = spec.length;
    this.width = spec.width;
    this.x = 0;
    this.y = 0;
    this.heading = 0;
    this.vx = 0;
    this.vy = 0;
    this.dist = 0; // distance along the lap, 0..track.length
    this.totalProgress = 0; // keeps growing across laps (can go down if reversing)
    this.nearestIndex = 0;
    this.offRoad = false;
    this.drifting = false;
    this.boostTimer = 0;
    this.boostCooldown = 0;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapsCompleted = -1; // totalProgress starts negative on the grid
    this.lastLapMark = 0;
    this.wrongWayTimer = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get lap() {
    return Math.min(Math.max(1, Math.floor(this.totalProgress / this.trackLength) + 1), 999);
  }

  // Place the car on the starting grid, slot 0 at the front.
  placeOnGrid(track, slot) {
    this.trackLength = track.length;
    const back = 58 * slot + 30;
    const side = slot % 2 === 0 ? -20 : 20;
    const at = track.pointAt(-back);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    this.x = at.x + nx * side;
    this.y = at.y + ny * side;
    this.heading = at.angle;
    this.vx = 0;
    this.vy = 0;
    this.dist = wrapDistance(-back, track.length);
    this.totalProgress = -back;
    this.nearestIndex = track.nearest(this.x, this.y).index;
    this.offRoad = false;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapsCompleted = 0;
    this.lastLapMark = 0;
  }

  // Put the car at an arbitrary distance along the lap (used by screenshots).
  placeAtDistance(track, dist, side = 0) {
    this.trackLength = track.length;
    const at = track.pointAt(dist);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    this.x = at.x + nx * side;
    this.y = at.y + ny * side;
    this.heading = at.angle;
    const s = track.pointAt(dist + 40);
    this.vx = Math.cos(s.angle) * 300;
    this.vy = Math.sin(s.angle) * 300;
    this.dist = wrapDistance(dist, track.length);
    this.totalProgress = dist;
    this.nearestIndex = track.nearest(this.x, this.y).index;
  }

  update(dt, input, track, effects) {
    if (this.finished) {
      // A finished car coasts gently to a stop past the line.
      this.vx *= Math.exp(-1.2 * dt);
      this.vy *= Math.exp(-1.2 * dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }
    const info = track.roadInfo(this.x, this.y, this.nearestIndex);
    this.nearestIndex = info.index;
    this.offRoad = info.offRoad;
    this.boostCooldown = Math.max(0, this.boostCooldown - dt);

    const forwardX = Math.cos(this.heading);
    const forwardY = Math.sin(this.heading);
    const forwardSpeed = this.vx * forwardX + this.vy * forwardY;
    const lateralX = -forwardY;
    const lateralY = forwardX;
    const lateralSpeed = this.vx * lateralX + this.vy * lateralY;

    const gripBase = this.offRoad ? TUNING.grassGrip : TUNING.roadGrip;
    const grip = input.drift ? TUNING.driftGrip : gripBase;
    this.drifting = input.drift && Math.abs(forwardSpeed) > 120 && Math.abs(input.steer) > 0.15;

    // Steering: sharper at low speed, calmer flat-out, useless in reverse.
    const speedFactor = clamp(Math.abs(forwardSpeed) / 140, 0, 1);
    const highSpeedCalm = 1 - clamp((Math.abs(forwardSpeed) - 380) / 500, 0, 0.45);
    const steerSign = forwardSpeed >= -5 ? 1 : -1;
    this.heading += input.steer * TUNING.steerRate * speedFactor * highSpeedCalm * steerSign * dt;

    // Drive force along the heading.
    const accelScale = this.offRoad ? TUNING.offroadAccel : 1;
    const topSpeed = this.offRoad ? TUNING.offroadTopSpeed : TUNING.playerTopSpeed;
    const nx = Math.cos(this.heading);
    const ny = Math.sin(this.heading);
    if (input.throttle > 0 && forwardSpeed < topSpeed) {
      const a = TUNING.playerAccel * accelScale * input.throttle;
      this.vx += nx * a * dt;
      this.vy += ny * a * dt;
    } else if (input.throttle < 0 && forwardSpeed > -TUNING.reverseTopSpeed) {
      const a = TUNING.playerAccel * 0.7 * -input.throttle;
      this.vx -= nx * a * dt;
      this.vy -= ny * a * dt;
    }

    // Boost pads: a strip across the road adds a kick, with a cooldown.
    if (this.boostCooldown <= 0) {
      for (const pad of track.boosts) {
        const along = wrapDistance(this.dist - pad.dist, track.length);
        const wrapped = Math.min(along, track.length - along);
        if (wrapped < 46 && info.dist < ROAD_HALF + 6) {
          this.vx += nx * TUNING.boostImpulse;
          this.vy += ny * TUNING.boostImpulse;
          this.boostCooldown = TUNING.boostCooldown;
          this.boostTimer = 0.6;
          if (effects) effects.boost(this);
          break;
        }
      }
    }
    this.boostTimer = Math.max(0, this.boostTimer - dt);

    // Rebuild velocity from forward + lateral parts, scrubbing the slide.
    const fwd = this.vx * nx + this.vy * ny;
    const lat = this.vx * -ny + this.vy * nx;
    const latKept = lat * Math.exp(-grip * dt);
    const dragKept = Math.exp(-TUNING.drag * dt);
    let newFwd = fwd * dragKept;
    if (newFwd > topSpeed && input.throttle <= 0) newFwd = Math.max(topSpeed, newFwd * Math.exp(-0.8 * dt));
    this.vx = (nx * newFwd + -ny * latKept);
    this.vy = (ny * newFwd + nx * latKept);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Progress along the lap, handling the wrap at the start line.
    const after = track.roadInfo(this.x, this.y, this.nearestIndex);
    this.nearestIndex = after.index;
    let delta = after.along - this.dist;
    if (delta < -track.length / 2) delta += track.length;
    if (delta > track.length / 2) delta -= track.length;
    // Ignore wild jumps (e.g. a teleport) so a bump cannot fake a lap.
    if (Math.abs(delta) < 120) {
      this.totalProgress += delta;
      this.dist = after.along;
    }
    if (delta < -0.5) this.wrongWayTimer += dt; else this.wrongWayTimer = 0;
    if (this.offRoad && this.speed > 140 && effects) effects.dust(this);
    if (this.drifting && effects) effects.smoke(this);
    void lateralSpeed;
  }
}

// Push two overlapping cars apart and trade a little speed along the normal.
export function resolveCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_RADIUS * 2 - 4;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const relVx = b.vx - a.vx;
  const relVy = b.vy - a.vy;
  const along = relVx * nx + relVy * ny;
  if (along < 0) {
    const impulse = -along * 0.55;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
    return true;
  }
  return false;
}
