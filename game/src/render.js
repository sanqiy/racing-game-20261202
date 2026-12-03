// Ember Apex GP — everything drawn: the grass and track, the cars, the
// particles, and the whole interface (lap counter, speedometer, position,
// progress bar, countdown, title and results screens). The HUD is drawn in
// screen space; the world is drawn through a fit transform so the whole
// circuit is always visible, which is what makes the track recognisable
// from a single screenshot.
import { CANVAS_W, CANVAS_H, LAPS, ROAD_HALF } from './config.js';
import { hashString, mulberry32, range } from './random.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.grassCache = null;
    this.grassKey = '';
  }

  // Fit the track bounds into the screen below the top HUD strip.
  fitTransform(track) {
    const b = track.bounds;
    const availW = CANVAS_W - 24;
    const availH = CANVAS_H - 84;
    const scale = Math.min(availW / (b.maxX - b.minX), availH / (b.maxY - b.minY));
    const ox = 12 + (availW - (b.maxX - b.minX) * scale) / 2 - b.minX * scale;
    const oy = 72 + (availH - (b.maxY - b.minY) * scale) / 2 - b.minY * scale;
    return { scale, ox, oy };
  }

  toScreen(game, wx, wy) {
    const t = this.fitTransform(game.track);
    return { x: wx * t.scale + t.ox, y: wy * t.scale + t.oy };
  }

  // The camera: on the title screen the whole circuit fits the screen; once
  // racing, it follows the player with a little lookahead, smoothed, and
  // clamped so it never shows past the grass around the track.
  cameraTransform(game) {
    if (game.state === 'title') {
      this.follow = null;
      return this.fitTransform(game.track);
    }
    const scale = 0.8;
    const p = game.player;
    const tx = p.x + p.vx * 0.32;
    const ty = p.y + p.vy * 0.32;
    if (!this.follow || game.frozen) this.follow = { x: tx, y: ty };
    else {
      this.follow.x += (tx - this.follow.x) * 0.1;
      this.follow.y += (ty - this.follow.y) * 0.1;
    }
    const b = game.track.bounds;
    const viewHalfW = (CANVAS_W / 2) / scale;
    const viewHalfH = ((CANVAS_H - 62) / 2) / scale;
    const cx = Math.max(b.minX - 120 + viewHalfW, Math.min(b.maxX + 120 - viewHalfW, this.follow.x));
    const cy = Math.max(b.minY - 120 + viewHalfH, Math.min(b.maxY + 120 - viewHalfH, this.follow.y));
    const centerY = 62 + (CANVAS_H - 62) / 2;
    return { scale, ox: CANVAS_W / 2 - cx * scale, oy: centerY - cy * scale };
  }

  // Pre-render the grass, trees and stands once per track into an offscreen
  // canvas in world coordinates, so the frame loop only blits it.
  grassLayer(game) {
    const key = `${game.track.id}:${game.seed}`;
    if (this.grassCache && this.grassKey === key) return this.grassCache;
    const b = game.track.bounds;
    const off = document.createElement('canvas');
    off.width = Math.ceil(b.maxX - b.minX);
    off.height = Math.ceil(b.maxY - b.minY);
    const g = off.getContext('2d');
    const rng = mulberry32(hashString(game.track.id) ^ game.seed);
    g.translate(-b.minX, -b.minY);
    // Grass with mowed stripes.
    g.fillStyle = '#4c9a3f';
    g.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    for (let y = b.minY; y < b.maxY; y += 90) {
      g.fillStyle = (Math.floor(y / 90) % 2 === 0) ? '#47913a' : '#51a344';
      g.fillRect(b.minX, y, b.maxX - b.minX, 90);
    }
    // Speckles.
    for (let i = 0; i < 500; i++) {
      g.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
      g.fillRect(range(rng, b.minX, b.maxX), range(rng, b.minY, b.maxY), 3, 3);
    }
    // Trees and bushes, kept well clear of the road.
    for (let i = 0; i < 70; i++) {
      const x = range(rng, b.minX + 30, b.maxX - 30);
      const y = range(rng, b.minY + 30, b.maxY - 30);
      const info = game.track.roadInfo(x, y);
      if (info.dist < ROAD_HALF + 55) continue;
      const r = 12 + rng() * 16;
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath(); g.ellipse(x + 5, y + 6, r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = rng() > 0.5 ? '#2f7d2c' : '#3a8f35';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#57a84e';
      g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, Math.PI * 2); g.fill();
    }
    // Grandstand beside the start straight.
    const start = game.track.pointAt(0);
    g.save();
    g.translate(start.x, start.y);
    g.rotate(start.angle);
    g.fillStyle = '#8d99ae';
    g.fillRect(-150, -ROAD_HALF - 105, 300, 62);
    g.fillStyle = '#e9ecef';
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 14; i++) {
        g.fillStyle = ['#ff7a1a', '#19c2c2', '#ffd32a', '#a55eea'][Math.floor(rng() * 4)];
        g.fillRect(-140 + i * 20, -ROAD_HALF - 98 + row * 18, 12, 12);
      }
    }
    g.restore();
    this.grassCache = off;
    this.grassKey = key;
    return off;
  }

  draw(game) {
    const ctx = this.ctx;
    game.uiButtons = [];
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    const { scale, ox, oy } = this.cameraTransform(game);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    const b = game.track.bounds;
    ctx.drawImage(this.grassLayer(game), b.minX, b.minY);
    this.drawTrack(ctx, game);
    this.drawSkids(ctx, game);
    this.drawParticles(ctx, game);
    this.drawCars(ctx, game);
    ctx.restore();
    this.drawHud(ctx, game);
    if (game.state === 'title') this.drawTitle(ctx, game);
    if (game.state === 'countdown') this.drawCountdown(ctx, game);
    if (game.state === 'finished') this.drawResults(ctx, game);
    if (game.state === 'paused') this.drawPaused(ctx, game);
  }

  drawTrack(ctx, game) {
    const track = game.track;
    const pts = track.samples;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Asphalt.
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines hugging both sides of the road.
    ctx.strokeStyle = 'rgba(248,249,250,0.9)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= pts.length; i++) {
        const p = pts[i % pts.length];
        const q = pts[(i + 1) % pts.length];
        const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        const x = p[0] + nx * side * (ROAD_HALF - 4);
        const y = p[1] + ny * side * (ROAD_HALF - 4);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    // Red/white curbs where the road bends hard.
    for (let i = 0; i < pts.length; i += 5) {
      const d = track.cum[i];
      const turn = Math.abs(track.turnAhead(d, 70));
      if (turn < 0.075) continue;
      const at = track.pointAt(d);
      const nx = -Math.sin(at.angle);
      const ny = Math.cos(at.angle);
      const red = (Math.floor(d / 26) % 2 === 0);
      ctx.fillStyle = red ? '#e63946' : '#f8f9fa';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(at.x + nx * side * (ROAD_HALF + 2), at.y + ny * side * (ROAD_HALF + 2), 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Start / finish checker band.
    const start = track.pointAt(0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(start.angle);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(-12 + row * 12, -ROAD_HALF + col * (ROAD_HALF * 2 / 8), 12, ROAD_HALF * 2 / 8);
      }
    }
    ctx.restore();
    // Boost pads: cyan chevrons across the road.
    for (const pad of track.boosts) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = '#22d3ee';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 16 - 8, -ROAD_HALF + 10);
        ctx.lineTo(k * 16 + 8, -ROAD_HALF + 10);
        ctx.lineTo(k * 16 + 20, 0);
        ctx.lineTo(k * 16 + 8, ROAD_HALF - 10);
        ctx.lineTo(k * 16 - 8, ROAD_HALF - 10);
        ctx.lineTo(k * 16 + 4, 0);
        ctx.closePath();
        ctx.globalAlpha = 0.85;
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawSkids(ctx, game) {
    ctx.strokeStyle = 'rgba(20,20,20,0.35)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of game.particles.skids) {
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
    }
    ctx.stroke();
  }

  drawParticles(ctx, game) {
    for (const p of game.particles.list) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.kind === 'smoke' ? a * 0.45 : a * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCars(ctx, game) {
    // Slowest first so the leader draws on top.
    const ordered = [...game.cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of ordered) this.drawCar(ctx, game, car);
  }

  drawCar(ctx, game, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 5, car.length * 0.55, car.width * 0.55, car.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading);
    // Boost flame behind the car.
    if (car.boostTimer > 0) {
      ctx.fillStyle = '#37c8ff';
      ctx.beginPath();
      ctx.moveTo(-car.length / 2, -7);
      ctx.lineTo(-car.length / 2 - 22 - Math.random() * 8, 0);
      ctx.lineTo(-car.length / 2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff9f1a';
      ctx.beginPath();
      ctx.moveTo(-car.length / 2, -4);
      ctx.lineTo(-car.length / 2 - 13, 0);
      ctx.lineTo(-car.length / 2, 4);
      ctx.closePath();
      ctx.fill();
    }
    // Body: each racer's silhouette differs in length and width.
    ctx.fillStyle = car.dark;
    roundRect(ctx, -car.length / 2 - 1, -car.width / 2 - 1, car.length + 2, car.width + 2, 8);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(ctx, -car.length / 2, -car.width / 2, car.length, car.width, 7);
    ctx.fill();
    // Nose stripe and windshield.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(car.length * 0.18, -3, car.length * 0.32, 6);
    ctx.fillStyle = '#1b263b';
    roundRect(ctx, car.length * 0.02, -car.width / 2 + 4, car.length * 0.2, car.width - 8, 4);
    ctx.fill();
    // Rear wing and wheels.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-car.length / 2 - 2, -car.width / 2 - 1, 6, car.width + 2);
    ctx.fillStyle = '#111';
    for (const [wx, wy] of [[car.length * 0.28, -car.width / 2 - 2], [car.length * 0.28, car.width / 2 - 2], [-car.length * 0.28, -car.width / 2 - 2], [-car.length * 0.28, car.width / 2 - 2]]) {
      roundRect(ctx, wx - 5, wy - 2, 10, 5, 2);
      ctx.fill();
    }
    ctx.restore();
    // The player's car gets a white ring so it is easy to find.
    if (car.spec.player) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, car.length * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Name tag.
    ctx.save();
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(car.name, car.x + 1, car.y - car.width / 2 - 8 + 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(car.name, car.x, car.y - car.width / 2 - 8);
    ctx.restore();
  }

  // ---- interface, drawn in screen space ----

  button(ctx, x, y, w, h, label, action, active, sub) {
    ctx.fillStyle = active ? '#ff7a1a' : 'rgba(20,26,38,0.85)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd32a' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 20px "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 - (sub ? 8 : 0));
    if (sub) {
      ctx.font = '13px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText(sub, x + w / 2, y + h / 2 + 14);
    }
    ctx.textBaseline = 'alphabetic';
    return { x, y, w, h, action };
  }

  drawHud(ctx, game) {
    const player = game.player;
    // Top strip.
    ctx.fillStyle = 'rgba(12,18,30,0.88)';
    ctx.fillRect(0, 0, CANVAS_W, 62);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(0, 62, CANVAS_W, 3);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = '900 30px "Arial Black", Arial, sans-serif';
    const lapText = game.state === 'racing' || game.state === 'countdown' || game.state === 'finishing' || game.state === 'finished'
      ? `LAP ${Math.min(player.lap, LAPS)}/${LAPS}` : 'EMBER APEX GP';
    ctx.fillText(lapText, 18, 40);
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`TIME ${fmtTime(game.raceTime)}   BEST ${fmtTime(game.bestLap)}`, 18, 56);
    // Centre: track name + message.
    ctx.textAlign = 'center';
    ctx.font = '900 22px "Arial Black", Arial, sans-serif';
    ctx.fillStyle = '#ffd32a';
    ctx.fillText(game.track.name.toUpperCase(), CANVAS_W / 2, 30);
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(game.message || '', CANVAS_W / 2, 52);
    // Position, top right.
    ctx.textAlign = 'right';
    ctx.font = '900 30px "Arial Black", Arial, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(`P${game.position}/5`, CANVAS_W - 18, 40);
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`${game.difficulty.name}  •  ${game.track.name}`, CANVAS_W - 18, 56);
    ctx.textAlign = 'left';

    if (game.state === 'racing' || game.state === 'countdown' || game.state === 'finishing') {
      // Speedometer, bottom right: the number, with "km/h" tucked to its left.
      const kmh = Math.round(player.speed * 0.46);
      ctx.textAlign = 'right';
      ctx.font = '900 58px "Arial Black", Arial, sans-serif';
      ctx.fillStyle = player.boostTimer > 0 ? '#22d3ee' : '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 6;
      const numText = String(kmh);
      const numWidth = ctx.measureText(numText).width;
      ctx.strokeText(numText, CANVAS_W - 24, CANVAS_H - 18);
      ctx.fillText(numText, CANVAS_W - 24, CANVAS_H - 18);
      ctx.font = 'bold 16px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('km/h', CANVAS_W - 24 - numWidth - 10, CANVAS_H - 18);
      ctx.textAlign = 'left';
      // Wrong-way warning.
      if (player.wrongWayTimer > 0.8) {
        ctx.textAlign = 'center';
        ctx.font = '900 34px "Arial Black", Arial, sans-serif';
        ctx.fillStyle = '#e63946';
        ctx.fillText('WRONG WAY!', CANVAS_W / 2, 130);
        ctx.textAlign = 'left';
      }
      // Minimap, bottom left: the whole circuit shape with every car on it.
      const mapX = 14;
      const mapY = CANVAS_H - 148;
      const mapW = 216;
      const mapH = 132;
      ctx.fillStyle = 'rgba(12,18,30,0.7)';
      roundRect(ctx, mapX, mapY, mapW, mapH, 10);
      ctx.fill();
      const tb = game.track.bounds;
      const mScale = Math.min((mapW - 16) / (tb.maxX - tb.minX), (mapH - 16) / (tb.maxY - tb.minY));
      const mOx = mapX + 8 + ((mapW - 16) - (tb.maxX - tb.minX) * mScale) / 2 - tb.minX * mScale;
      const mOy = mapY + 8 + ((mapH - 16) - (tb.maxY - tb.minY) * mScale) / 2 - tb.minY * mScale;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const pts = game.track.samples;
      ctx.moveTo(pts[0][0] * mScale + mOx, pts[0][1] * mScale + mOy);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * mScale + mOx, pts[i][1] * mScale + mOy);
      ctx.closePath();
      ctx.stroke();
      for (const car of game.cars) {
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.arc(car.x * mScale + mOx, car.y * mScale + mOy, car.spec.player ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (car.spec.player) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      // Progress bar along the bottom, beside the minimap.
      const barX = 250;
      const barY = CANVAS_H - 26;
      const barW = CANVAS_W - 250 - 320;
      ctx.fillStyle = 'rgba(12,18,30,0.7)';
      roundRect(ctx, barX - 8, barY - 8, barW + 16, 22, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(barX, barY + 3);
      ctx.lineTo(barX + barW, barY + 3);
      ctx.stroke();
      for (const car of game.cars) {
        const frac = Math.max(0, Math.min(1, car.totalProgress / (LAPS * game.track.length)));
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.arc(barX + frac * barW, barY + 3, car.spec.player ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // Checkered flag drawn at the end of the bar.
      const flagX = barX + barW + 8;
      const flagY = barY - 5;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
          ctx.fillRect(flagX + col * 6, flagY + row * 6, 6, 6);
        }
      }
    }
  }

  drawCountdown(ctx, game) {
    const n = Math.ceil(game.countdown);
    ctx.textAlign = 'center';
    // Starting lights.
    const cx = CANVAS_W / 2;
    for (let i = 0; i < 3; i++) {
      const lit = game.countdown <= 3 - i;
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(cx - 70 + i * 70, 150, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lit ? '#ff2e2e' : '#3a0d0d';
      ctx.beginPath(); ctx.arc(cx - 70 + i * 70, 150, 24, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = '900 120px "Arial Black", Arial, sans-serif';
    ctx.fillStyle = n > 0 ? '#fff' : '#3ddc5a';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 10;
    const text = n > 0 ? String(n) : 'GO!';
    ctx.strokeText(text, cx, 330);
    ctx.fillText(text, cx, 330);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('Hold W / ↑ to launch — Space to drift', cx, 380);
    ctx.textAlign = 'left';
  }

  drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,22,0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd32a';
    ctx.font = '900 64px "Arial Black", Arial, sans-serif';
    ctx.fillText('EMBER APEX GP', CANVAS_W / 2, 130);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('Five cars. Three laps. One checkered flag.', CANVAS_W / 2, 168);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('W / ↑ accelerate  •  S / ↓ brake  •  A D steer  •  SPACE drift  •  P pause  •  R restart', CANVAS_W / 2, 196);
    // Track cards.
    const cards = [];
    game.tracks.forEach((t, i) => {
      const x = CANVAS_W / 2 - 430 + i * 450;
      const y = 230;
      const w = 410;
      const h = 150;
      const active = game.track.id === t.id;
      ctx.fillStyle = active ? 'rgba(255,122,26,0.92)' : 'rgba(20,26,38,0.9)';
      roundRect(ctx, x, y, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = active ? '#ffd32a' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 26px "Arial Black", Arial, sans-serif';
      ctx.fillText(t.name.toUpperCase(), x + w / 2, y + 46);
      ctx.font = '15px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(t.blurb, x + w / 2, y + 78);
      ctx.fillText(active ? '● SELECTED — click the other track to switch' : 'Click to select this track', x + w / 2, y + 112);
      cards.push({ x, y, w, h, action: `track:${t.id}` });
    });
    // Difficulty buttons.
    game.difficulties.forEach((d, i) => {
      const x = CANVAS_W / 2 - 270 + i * 190;
      const b = this.button(ctx, x, 410, 170, 54, d.name, `difficulty:${d.id}`, game.difficulty.id === d.id, d.label);
      game.uiButtons.push(b);
    });
    game.uiButtons.push(...cards);
    // Start button.
    game.uiButtons.push(this.button(ctx, CANVAS_W / 2 - 140, 500, 280, 64, 'START RACE', 'start', false, 'or press Enter'));
    ctx.font = '14px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('An original arcade racer — art, sounds and tracks made for this game.', CANVAS_W / 2, 610);
    ctx.textAlign = 'left';
  }

  drawResults(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,22,0.78)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const cx = CANVAS_W / 2;
    ctx.textAlign = 'center';
    const playerPlace = game.results.findIndex((r) => r.car.spec.player) + 1;
    ctx.fillStyle = playerPlace === 1 ? '#ffd32a' : '#fff';
    ctx.font = '900 52px "Arial Black", Arial, sans-serif';
    ctx.fillText(playerPlace === 1 ? 'YOU WIN!' : `P${playerPlace} — RACE OVER`, cx, 110);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(`${game.track.name}  •  ${LAPS} laps  •  ${game.difficulty.name}`, cx, 146);
    // Table.
    const x0 = cx - 330;
    const y0 = 180;
    ctx.fillStyle = 'rgba(20,26,38,0.92)';
    roundRect(ctx, x0, y0, 660, 46 + game.results.length * 44, 14);
    ctx.fill();
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('POS', x0 + 40, y0 + 30);
    ctx.fillText('DRIVER', x0 + 130, y0 + 30);
    ctx.fillText('BEST LAP', x0 + 400, y0 + 30);
    ctx.fillText('TOTAL', x0 + 560, y0 + 30);
    game.results.forEach((r, i) => {
      const y = y0 + 46 + i * 44;
      ctx.fillStyle = r.car.spec.player ? '#ff7a1a' : '#fff';
      ctx.font = '900 20px "Arial Black", Arial, sans-serif';
      ctx.fillText(String(i + 1), x0 + 40, y + 22);
      ctx.font = 'bold 19px Arial, sans-serif';
      ctx.fillText(r.car.name, x0 + 130, y + 22);
      ctx.font = '17px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(fmtTime(r.bestLap), x0 + 400, y + 22);
      ctx.fillText(fmtTime(r.total), x0 + 560, y + 22);
    });
    game.uiButtons.push(this.button(ctx, cx - 140, 560, 280, 60, 'RACE AGAIN', 'restart', false, 'or press R'));
    ctx.textAlign = 'left';
  }

  drawPaused(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,22,0.65)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 54px "Arial Black", Arial, sans-serif';
    ctx.fillText('PAUSED', CANVAS_W / 2, 320);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Press P or click Resume to keep racing', CANVAS_W / 2, 360);
    game.uiButtons.push(this.button(ctx, CANVAS_W / 2 - 120, 400, 240, 56, 'RESUME', 'resume'));
    ctx.textAlign = 'left';
  }
}
