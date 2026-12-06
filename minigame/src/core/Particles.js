/**
 * Tactile particle bursts, shockwaves, floating text badges, and micro screen shake.
 */
export class EffectsSystem {
  constructor() {
    this.particles = [];
    this.shockwaves = [];
    this.floaters = [];
    this.shakeAmt = 0;
  }

  reset() {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.floaters.length = 0;
    this.shakeAmt = 0;
  }

  spawnBurst(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 3.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.1,
        r: 2.3 + Math.random() * 2.8,
        color,
        life: 1,
      });
    }
  }

  spawnShockwave(x, y, color, maxR = 46) {
    this.shockwaves.push({ x, y, r: 8, maxR, color, life: 1 });
  }

  addFloater(x, y, text, color = '#FDE68A') {
    this.floaters.push({ x, y, text, color, life: 1 });
  }

  shake(amount = 4) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  step() {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.2;
      sw.life -= 0.055;
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12;
      p.life -= 0.032;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.y -= 0.72;
      f.life -= 0.017;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }

    if (this.shakeAmt > 0.1) this.shakeAmt *= 0.82;
    else this.shakeAmt = 0;
  }

  draw(ctx) {
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = sw.life * 0.72;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const f of this.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life * 1.4);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 12.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }
}
