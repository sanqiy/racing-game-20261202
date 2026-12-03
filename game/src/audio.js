// Ember Apex GP — synthesized sound. No audio files: every sound is built
// with the Web Audio API (engine hum, countdown beeps, lap chime, boost
// whoosh, collision thud), so the game loads nothing over the network.
// Audio only starts after a user gesture; everything here guards against a
// missing or suspended AudioContext.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.muted = false;
    this.started = false;
  }

  // Call from a keydown / click handler: browsers require a gesture.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 110;
      const gain2 = this.ctx.createGain();
      gain2.gain.value = 0.35;
      this.engineOsc.connect(this.engineGain);
      this.engineOsc2.connect(gain2);
      gain2.connect(this.engineGain);
      this.engineOsc.start();
      this.engineOsc2.start();
      this.started = true;
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = this.muted ? 0 : 0.05;
    return this.muted;
  }

  // Engine note follows the car's speed; call every frame while racing.
  engine(speedRatio, racing) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    const target = this.muted ? 0 : racing ? 0.035 + speedRatio * 0.035 : 0.02;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    const freq = 52 + speedRatio * 175;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 2.02, t, 0.06);
  }

  beep(freq, dur = 0.14, type = 'sine', vol = 0.22) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* sound is decoration; never break the game */ }
  }

  countBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.4 : 0.16, 'square', 0.16);
  }

  lapChime() {
    this.beep(660, 0.12);
    setTimeout(() => this.beep(990, 0.2), 110);
  }

  thud() {
    this.beep(90, 0.16, 'triangle', 0.3);
  }

  boost() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const dur = 0.45;
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, t);
      filter.frequency.exponentialRampToValueAtTime(3200, t + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t);
    } catch { /* decoration only */ }
  }
}
