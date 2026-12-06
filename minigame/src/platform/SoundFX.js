/**
 * Zero-dependency WebAudio procedural sound synthesizer for untangle feedback.
 */
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration = 0.08, type = 'sine', vol = 0.08, slideTo = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(name, meta = {}) {
    switch (name) {
      case 'tap':
        this._tone(480, 0.04, 'triangle', 0.06);
        break;
      case 'place':
        this._tone(620, 0.07, 'sine', 0.08);
        break;
      case 'pop': {
        const combo = Math.max(1, meta.combo || 1);
        const freq = PENTATONIC[Math.min(PENTATONIC.length - 1, combo - 1)];
        this._tone(freq, 0.14, 'triangle', 0.1);
        break;
      }
      case 'unlock':
        this._tone(880, 0.18, 'triangle', 0.11);
        break;
      case 'scissor':
        this._tone(900, 0.12, 'sawtooth', 0.08, 320);
        break;
      case 'undo':
        this._tone(400, 0.08, 'sine', 0.07);
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          setTimeout(() => this._tone(f, 0.18, 'triangle', 0.09), idx * 75);
        });
        break;
      case 'fail':
        this._tone(190, 0.22, 'sawtooth', 0.08);
        break;
      case 'ad':
        this._tone(520, 0.12, 'sine', 0.07, 880);
        break;
      default:
        this._tone(480, 0.05, 'sine', 0.05);
    }
  }
}
