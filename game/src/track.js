// Ember Apex GP — track geometry. A track is a closed Catmull-Rom spline
// through its control points, sampled into a dense polyline with a running
// length, so any distance along the lap maps to a position and a heading,
// and any car can ask how far along the lap it is and whether it is on the
// road or on the grass.
import { ROAD_HALF } from './config.js';

const SAMPLES_PER_SEGMENT = 32;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function wrapDistance(d, length) {
  let v = d % length;
  if (v < 0) v += length;
  return v;
}

export class Track {
  constructor(def) {
    this.def = def;
    this.name = def.name;
    this.id = def.id;
    const pts = def.points;
    const n = pts.length;
    const samples = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
        samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
      }
    }
    this.samples = samples;
    // Cumulative length and heading per sample.
    this.cum = [0];
    for (let i = 1; i <= samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i % samples.length];
      this.cum.push(this.cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this.cum[samples.length];
    this.bounds = this.measureBounds();
    // Boost pads: distances along the lap plus the heading there.
    this.boosts = (def.boosts || []).map((frac) => {
      const d = frac * this.length;
      const at = this.pointAt(d);
      return { dist: d, x: at.x, y: at.y, angle: at.angle };
    });
  }

  measureBounds() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of this.samples) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const pad = ROAD_HALF + 70;
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }

  // Position + heading at a distance along the lap (wraps).
  pointAt(d) {
    const dist = wrapDistance(d, this.length);
    let lo = 0;
    let hi = this.cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= dist) lo = mid; else hi = mid;
    }
    const i = lo % this.samples.length;
    const j = (i + 1) % this.samples.length;
    const segLen = this.cum[i + 1] - this.cum[i] || 1;
    const t = (dist - this.cum[i]) / segLen;
    const a = this.samples[i];
    const b = this.samples[j];
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
  }

  // How sharply the road turns ahead of a distance: the heading change over
  // the next `look` pixels, used by the AI to pick a cornering speed.
  turnAhead(d, look) {
    const a0 = this.pointAt(d).angle;
    const a1 = this.pointAt(d + look).angle;
    let diff = a1 - a0;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff;
  }

  // Nearest sample to a point, searching around a previous guess first so a
  // car moving along the road stays cheap; falls back to a full scan.
  nearest(x, y, guessIndex = -1) {
    const samples = this.samples;
    const total = samples.length;
    let best = -1;
    let bestD2 = Infinity;
    const consider = (i) => {
      const s = samples[i];
      const dx = s[0] - x;
      const dy = s[1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    };
    if (guessIndex >= 0) {
      for (let k = -48; k <= 48; k++) {
        consider((guessIndex + k + total) % total);
      }
      // If the best local hit is far away, the guess was stale: rescan all.
      if (bestD2 > (ROAD_HALF + 260) * (ROAD_HALF + 260)) {
        bestD2 = Infinity;
        for (let i = 0; i < total; i++) consider(i);
      }
    } else {
      for (let i = 0; i < total; i++) consider(i);
    }
    return { index: best, dist: Math.sqrt(bestD2), along: this.cum[best] };
  }

  // Distance from the centreline and whether the point is on the road.
  roadInfo(x, y, guessIndex = -1) {
    const near = this.nearest(x, y, guessIndex);
    return { ...near, offRoad: near.dist > ROAD_HALF, roadHalf: ROAD_HALF };
  }
}

export { wrapDistance };
