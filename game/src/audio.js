// All sound is synthesised with WebAudio: soft marimba plucks for pickups, a
// rising chime for Sun Keys, a gate fanfare, beetle buzzes and a gentle
// pentatonic music-box loop under the run. No audio files, no network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.noteIndex = 0;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startMusic();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, { type = 'sine', seconds = 0.25, gain = 0.2, delay = 0, slideTo = null } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  firefly() { this.tone(1180 + Math.random() * 320, { type: 'triangle', seconds: 0.18, gain: 0.12 }); }
  sunKey() { [659, 880, 1318].forEach((f, i) => this.tone(f, { type: 'triangle', seconds: 0.42, gain: 0.2, delay: i * 0.09 })); }
  hourglass() { this.tone(520, { type: 'sine', seconds: 0.4, gain: 0.16, slideTo: 1040 }); }
  flarePickup() { this.tone(784, { type: 'triangle', seconds: 0.3, gain: 0.16 }); this.tone(1175, { type: 'triangle', seconds: 0.34, gain: 0.14, delay: 0.08 }); }
  flareUsed() { this.tone(300, { type: 'sawtooth', seconds: 0.5, gain: 0.07, slideTo: 1500 }); }
  chalk() { this.tone(1900, { type: 'square', seconds: 0.07, gain: 0.045 }); }
  hurt() { this.tone(220, { type: 'sawtooth', seconds: 0.32, gain: 0.16, slideTo: 110 }); }
  thorn() { this.tone(340, { type: 'square', seconds: 0.12, gain: 0.07, slideTo: 240 }); }
  portal() { this.tone(440, { type: 'sine', seconds: 0.55, gain: 0.16, slideTo: 1760 }); this.tone(220, { type: 'sine', seconds: 0.55, gain: 0.1, slideTo: 880, delay: 0.05 }); }
  gateOpen() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, { type: 'triangle', seconds: 0.6, gain: 0.2, delay: i * 0.13 })); }
  levelDone() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, { type: 'triangle', seconds: 0.75, gain: 0.2, delay: i * 0.12 })); }
  timeUp() { [392, 330, 262].forEach((f, i) => this.tone(f, { type: 'triangle', seconds: 0.55, gain: 0.18, delay: i * 0.2 })); }
  heart() { this.tone(880, { type: 'sine', seconds: 0.35, gain: 0.18 }); this.tone(1174, { type: 'sine', seconds: 0.45, gain: 0.16, delay: 0.1 }); }
  click() { this.tone(700, { type: 'triangle', seconds: 0.09, gain: 0.08 }); }

  // A slow music-box arpeggio in C major pentatonic, quiet enough to think over.
  startMusic() {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 880, 783.99];
    const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 3, 4, 6, 5, 4, 2];
    const tick = () => {
      if (!this.muted && this.ctx) {
        const step = pattern[this.noteIndex % pattern.length];
        this.tone(scale[step % scale.length], { type: 'sine', seconds: 1.15, gain: 0.045 });
        if (this.noteIndex % 8 === 0) this.tone(261.63, { type: 'sine', seconds: 2.4, gain: 0.035 });
        this.noteIndex++;
      }
      this.musicTimer = setTimeout(tick, 460);
    };
    tick();
  }
}
