// Every sound is synthesized with WebAudio: no audio files, no network. A kick is
// a low sine thump, the whistle two square tones, the crowd a swell of filtered
// noise, and a goal adds a little brass-ish horn. Created lazily on first user
// gesture, so autoplay rules never block it.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdLevel = 0; // 0 quiet .. 1 roaring; the crowd reacts to the ball
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._crowd = this._startCrowdBed();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  _startCrowdBed() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 480; filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    this._crowdGain = gain;
    return src;
  }

  // Called every frame: the bed follows the match (goal roar fades back to murmur).
  setCrowd(level) {
    this.crowdLevel = level;
    if (this._crowdGain && !this.muted) {
      this._crowdGain.gain.setTargetAtTime(0.015 + level * 0.11, this.ctx.currentTime, 0.4);
    }
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  kick(power) {
    this._tone(150 + power * 60, 0.09, 'sine', 0.25 + power * 0.3, 55);
  }

  bounce() {
    this._tone(220, 0.05, 'sine', 0.08, 140);
  }

  whistle(times) {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < times; i++) {
      setTimeout(() => this._tone(2350, 0.32, 'square', 0.10), i * 380);
    }
  }

  goalHorn() {
    this._tone(392, 0.5, 'sawtooth', 0.10, 392);
    setTimeout(() => this._tone(523, 0.6, 'sawtooth', 0.10), 120);
  }

  cheer() {
    this.setCrowd(1);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this._crowdGain) this._crowdGain.gain.value = this.muted ? 0 : 0.015;
    return this.muted;
  }
}
