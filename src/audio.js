/**
 * audio.js
 * Every sound is made with code (no downloads): engines, horns, punches,
 * footsteps, breaking glass and the hum of the street.
 */
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  /* Phones only allow sound after the first touch, so this runs on "Play". */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    this.out.connect(c.destination);

    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;

    // street hum: low rumble + a distant generator
    const air = this.loopNoise(260, 0.11);
    this.air = air;
    const gen = c.createOscillator(), gg = c.createGain(), gf = c.createBiquadFilter();
    gen.type = 'sawtooth'; gen.frequency.value = 52; gf.type = 'lowpass'; gf.frequency.value = 170; gg.gain.value = 0.022;
    gen.connect(gf).connect(gg).connect(this.out); gen.start();

    // engine of the vehicle you are driving
    this.eng = [c.createOscillator(), c.createOscillator()];
    this.engGain = c.createGain(); this.engFilter = c.createBiquadFilter();
    this.engGain.gain.value = 0; this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 500;
    this.eng.forEach((o, i) => { o.type = i ? 'square' : 'sawtooth'; o.connect(this.engFilter); o.start(); });
    this.engFilter.connect(this.engGain).connect(this.out);
  }

  loopNoise(freq, vol) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(this.out); s.start();
    return g;
  }

  burst(freq, dur, vol, type = 'lowpass', q = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  tone(freq, dur, vol, type = 'square', slide = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }

  step(hard) { this.burst(hard ? 620 : 380, 0.07, hard ? 0.10 : 0.06); }
  punch() { this.burst(240, 0.13, 0.75); this.tone(95, 0.1, 0.3, 'sine', 0.5); }
  whoosh() { this.burst(900, 0.14, 0.1, 'bandpass', 1.5); }
  glass() { this.burst(4200, 0.35, 0.4, 'highpass'); this.tone(2300, 0.1, 0.05, 'triangle', 1.6); }
  crash(v) { this.burst(500, 0.35, Math.min(0.8, 0.2 + v * 0.05)); }
  horn(vol = 0.05, pitch = 1) { this.tone(392 * pitch, 0.32, vol); this.tone(494 * pitch, 0.32, vol); }
  coin() { this.tone(880, 0.07, 0.09, 'triangle'); setTimeout(() => this.tone(1320, 0.14, 0.09, 'triangle'), 70); }
  click() { this.tone(520, 0.04, 0.05, 'triangle'); }
  siren() { this.tone(720, 0.35, 0.05, 'sawtooth', 1.5); }

  shot(far = 0) { const v = 1 - far * 0.8; this.burst(1800, 0.12, 0.8 * v); this.burst(220, 0.3, 0.7 * v); this.tone(140, 0.12, 0.25 * v, 'sawtooth', 0.4); }

  /* Police siren. loud goes from 0 (silent) to 1 (right behind you). */
  sirenLoop(loud) {
    if (!this.ctx) return;
    if (!this.sir) {
      if (loud <= 0) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = 820; f.type = 'bandpass'; f.frequency.value = 1100; lfo.frequency.value = 0.42; lg.gain.value = 290; g.gain.value = 0;
      lfo.connect(lg).connect(o.frequency); o.connect(f).connect(g).connect(this.out); o.start(); lfo.start(); this.sir = g;
    }
    this.sir.gain.setTargetAtTime(Math.max(0, loud) ** 2 * 0.09, this.ctx.currentTime, 0.25);
  }

  engine(on, speed, type) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, base = { okada: 62, keke: 54, danfo: 38, car: 44, taxi: 44, bus: 32, police: 46 }[type] ?? 45;
    const gear = (Math.abs(speed) % 7) / 7, f = base * (1 + gear * 0.9 + Math.abs(speed) * 0.035);
    this.eng[0].frequency.setTargetAtTime(f, t, 0.06); this.eng[1].frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.engFilter.frequency.setTargetAtTime(260 + Math.abs(speed) * 38, t, 0.1);
    this.engGain.gain.setTargetAtTime(on ? 0.085 : 0, t, 0.12);
  }

  toggle() { this.muted = !this.muted; if (this.out) this.out.gain.value = this.muted ? 0 : 0.8; return this.muted; }
}
