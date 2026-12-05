/**
 * Zero-dependency procedural WebAudio synthesizer for tactile cultivation SFX.
 * Runs safely on Web; silently no-ops when AudioContext is unavailable (e.g. headless/WeChat fallback).
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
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

  _tone(freq, duration, type = 'sine', gainVal = 0.08, slideTo = null) {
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
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(name) {
    switch (name) {
      case 'tap':
        this._tone(520, 0.06, 'triangle', 0.06, 680);
        break;
      case 'place':
        this._tone(360, 0.09, 'sine', 0.09, 540);
        break;
      case 'resonance':
        this._tone(523.25, 0.14, 'triangle', 0.09, 783.99);
        setTimeout(() => this._tone(1046.5, 0.18, 'sine', 0.07), 55);
        break;
      case 'sword':
        this._tone(920, 0.08, 'sawtooth', 0.04, 240);
        break;
      case 'hit':
        this._tone(160, 0.09, 'square', 0.05, 75);
        break;
      case 'pour':
        this._tone(420, 0.14, 'sine', 0.07, 660);
        break;
      case 'seal':
        this._tone(587.33, 0.12, 'triangle', 0.09, 880);
        setTimeout(() => this._tone(1174.66, 0.25, 'sine', 0.08), 70);
        break;
      case 'thunder':
        this._tone(110, 0.28, 'sawtooth', 0.1, 45);
        setTimeout(() => this._tone(220, 0.2, 'square', 0.06, 65), 40);
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          setTimeout(() => this._tone(f, 0.18, 'triangle', 0.08), idx * 75);
        });
        break;
      case 'fail':
        this._tone(280, 0.22, 'sawtooth', 0.06, 130);
        break;
      case 'ad':
        this._tone(440, 0.12, 'sine', 0.07, 880);
        break;
      default:
        this._tone(480, 0.05, 'sine', 0.05);
    }
  }
}
