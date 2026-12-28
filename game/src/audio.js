// audio.js — every sound is synthesised with WebAudio: the rumble of a stone
// on pebbled ice, the granite clack of a takeout, brush swishes and the
// little chime when an end is scored. No audio files, no network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.slideFilter = null;
    this.sweepGain = null;
  }

  // Browsers only allow audio after a gesture; call this from any input.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoiseBuffer();
    this.buildSlideLoop();
    this.buildSweepLoop();
  }

  makeNoiseBuffer() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // soften toward a rumble
      data[i] = last * 1.6;
    }
    return buffer;
  }

  buildSlideLoop() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    this.slideFilter = this.ctx.createBiquadFilter();
    this.slideFilter.type = 'lowpass';
    this.slideFilter.frequency.value = 420;
    this.slideGain = this.ctx.createGain();
    this.slideGain.gain.value = 0;
    source.connect(this.slideFilter).connect(this.slideGain).connect(this.master);
    source.start();
  }

  buildSweepLoop() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.playbackRate.value = 1.7;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2400;
    band.Q.value = 0.8;
    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;
    source.connect(band).connect(this.sweepGain).connect(this.master);
    source.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
  }

  // Called every frame while a stone travels; loudness follows its speed.
  updateSlide(speed, sweeping) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = Math.min(0.34, speed / 1400);
    this.slideGain.gain.setTargetAtTime(level, t, 0.06);
    this.slideFilter.frequency.setTargetAtTime(300 + speed * 1.5, t, 0.08);
    const swish = sweeping && speed > 20 ? 0.10 + 0.05 * Math.sin(t * 22) : 0;
    this.sweepGain.gain.setTargetAtTime(Math.max(0, swish), t, 0.04);
  }

  stopSlide() {
    this.updateSlide(0, false);
  }

  // Granite on granite: a short bright burst plus a low knock.
  clack(strength) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const loud = Math.min(0.85, 0.18 + strength / 320);
    const burst = this.ctx.createBufferSource();
    burst.buffer = this.noiseBuffer;
    burst.playbackRate.value = 2.4;
    const high = this.ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 1800;
    const burstGain = this.ctx.createGain();
    burstGain.gain.setValueAtTime(loud, t);
    burstGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    burst.connect(high).connect(burstGain).connect(this.master);
    burst.start(t, Math.random() * 1.5);
    burst.stop(t + 0.12);

    const knock = this.ctx.createOscillator();
    knock.type = 'sine';
    knock.frequency.setValueAtTime(210, t);
    knock.frequency.exponentialRampToValueAtTime(96, t + 0.13);
    const knockGain = this.ctx.createGain();
    knockGain.gain.setValueAtTime(loud * 0.7, t);
    knockGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    knock.connect(knockGain).connect(this.master);
    knock.start(t);
    knock.stop(t + 0.18);
  }

  release() {
    this.tone(330, 0.10, 0.10, 'triangle');
  }

  button() {
    this.tone(520, 0.06, 0.08, 'triangle');
  }

  denied() {
    this.tone(160, 0.14, 0.10, 'square');
  }

  // A small rising figure when points go on the board.
  scoreChime(points) {
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.min(notes.length, 1 + points);
    for (let i = 0; i < count; i++) {
      this.tone(notes[i], 0.22, 0.12, 'sine', i * 0.11);
    }
  }

  matchFanfare(won) {
    const notes = won ? [392, 523.25, 659.25, 783.99] : [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => this.tone(freq, 0.34, 0.13, 'triangle', i * 0.16));
  }

  tone(freq, seconds, level, type, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.03);
  }
}
