import { COLORS, FONT_FAMILY, prefersReducedMotion } from './Tokens.js';

export class JuiceEngine {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.floaters = [];
    this.shakeAmp = 0;
    this.shakeTimer = 0;
    this.shakeDuration = 0;
    this.flashAlpha = 0;
    this.flashColor = COLORS.amberCore;
    this.dangerPulse = 0;
    this.reducedMotion = prefersReducedMotion();
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.floaters.length = 0;
    this.shakeAmp = 0;
    this.shakeTimer = 0;
    this.flashAlpha = 0;
    this.dangerPulse = 0;
  }

  spawnBurst(x, y, count, color, opts = {}) {
    const actualCount = this.reducedMotion ? Math.max(2, Math.ceil(count / 2)) : count;
    const minSpeed = opts.minSpeed ?? 45;
    const maxSpeed = opts.maxSpeed ?? 185;
    const life = opts.life ?? 0.36;
    const size = opts.size ?? 3;
    const streak = !!opts.streak;
    const gravity = opts.gravity ?? 0;

    for (let i = 0; i < actualCount; i++) {
      const angle = opts.angle !== undefined
        ? opts.angle + (Math.random() - 0.5) * (opts.spread ?? 0.9)
        : Math.random() * Math.PI * 2;
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: size * (0.75 + Math.random() * 0.5),
        color,
        streak,
        gravity,
      });
    }
  }

  spawnRing(x, y, color, maxRadius = 64, life = 0.42) {
    this.rings.push({
      x,
      y,
      r: 10,
      maxRadius,
      life,
      maxLife: life,
      color,
    });
  }

  spawnFloater(x, y, text, color = COLORS.textPrimary, size = 16, life = 0.65) {
    this.floaters.push({
      x,
      y,
      text,
      color,
      size,
      life,
      maxLife: life,
      vy: -36,
    });
  }

  triggerShake(amp, duration = 0.16) {
    if (this.reducedMotion) return;
    if (amp >= this.shakeAmp) {
      this.shakeAmp = amp;
      this.shakeTimer = duration;
      this.shakeDuration = duration;
    }
  }

  triggerFlash(color = COLORS.amberCore, alpha = 0.22) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  update(dt) {
    const lowPerf = dt > 0.04;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeAmp = 0;
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }
    if (lowPerf && this.particles.length > 70) {
      this.particles.length = 70;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.r = 10 + (r.maxRadius - 10) * (1 - Math.pow(1 - t, 2));
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floaters.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.95;
    }
  }

  getShakeOffset() {
    if (this.shakeTimer <= 0 || this.shakeDuration <= 0 || this.reducedMotion) {
      return { x: 0, y: 0 };
    }
    const decay = this.shakeTimer / this.shakeDuration;
    const amp = this.shakeAmp * decay;
    return {
      x: (Math.random() * 2 - 1) * amp,
      y: (Math.random() * 2 - 1) * amp,
    };
  }

  draw(ctx, width, height) {
    // Rings
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5 * alpha + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      if (p.streak) {
        const angle = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.fillRect(-p.size * 1.8, -p.size * 0.45, p.size * 3.6, p.size * 0.9);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating combat / purity text
    for (const f of this.floaters) {
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${f.size}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.bgObsidian;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    // Screen flash
    if (this.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Danger crimson edge vignette
    if (this.dangerPulse > 0.01) {
      ctx.save();
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.25,
        width / 2,
        height / 2,
        height * 0.65
      );
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(1, `rgba(239, 68, 68, ${0.38 * this.dangerPulse})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}
