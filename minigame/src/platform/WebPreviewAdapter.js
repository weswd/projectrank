import { PlatformAdapter } from './PlatformAdapter.js';
import { SoundFX } from './SoundFX.js';

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export class WebPreviewAdapter extends PlatformAdapter {
  constructor(config = {}) {
    super(config);
    this.platform = 'web';
    this.canvas = config.canvas || null;
    this.sfx = new SoundFX();
    this.apiBase = config.apiBase || '';
    this.sessionId = null;
    this.playerId = null;
    this.adModalRenderer = config.onAdOverlay || null;
    this.dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;
  }

  async init() {
    if (!this.canvas && typeof document !== 'undefined') {
      this.canvas = document.getElementById('game-canvas');
    }
    if (!this.canvas) {
      throw new Error('WebPreviewAdapter requires a <canvas id="game-canvas"> element');
    }

    this.playerId = this.getStorage('mc_player_id');
    if (!this.playerId) {
      this.playerId = genId('p');
      this.setStorage('mc_player_id', this.playerId);
    }
    this.sessionId = genId('s');

    this._resizeCanvas();
    if (typeof window !== 'undefined') {
      this._onResizeBound = () => this._resizeCanvas();
      window.addEventListener('resize', this._onResizeBound);
    }
    return this;
  }

  _resizeCanvas() {
    if (!this.canvas) return;
    this.dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;
    const w = this.logicalWidth;
    const h = this.logicalHeight;
    if (this.canvas.width !== Math.round(w * this.dpr) || this.canvas.height !== Math.round(h * this.dpr)) {
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
    }
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  getCanvas() {
    return this.canvas;
  }

  getLayoutMetrics() {
    return {
      logicalWidth: this.logicalWidth,
      logicalHeight: this.logicalHeight,
      dpr: this.dpr,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };
  }

  _mapClientPoint(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.logicalWidth / (rect.width || this.logicalWidth);
    const scaleY = this.logicalHeight / (rect.height || this.logicalHeight);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  onPointer(handlers) {
    if (!this.canvas) return () => {};
    let activePointerId = null;

    const handleDown = (e) => {
      if (e.cancelable) e.preventDefault();
      const pt = e.touches ? e.touches[0] : e;
      if (!pt) return;
      activePointerId = e.pointerId ?? 'touch';
      const pos = this._mapClientPoint(pt.clientX, pt.clientY);
      this.sfx._ensureCtx();
      handlers.down?.(pos);
    };

    const handleMove = (e) => {
      if (activePointerId === null) return;
      if (e.cancelable) e.preventDefault();
      const pt = e.touches ? e.touches[0] : e;
      if (!pt) return;
      const pos = this._mapClientPoint(pt.clientX, pt.clientY);
      handlers.move?.(pos);
    };

    const handleUp = (e) => {
      if (activePointerId === null) return;
      const pt = e.changedTouches ? e.changedTouches[0] : e;
      activePointerId = null;
      const pos = pt ? this._mapClientPoint(pt.clientX, pt.clientY) : { x: 0, y: 0 };
      handlers.up?.(pos);
    };

    const usePointer = typeof window !== 'undefined' && 'PointerEvent' in window;
    if (usePointer) {
      this.canvas.addEventListener('pointerdown', handleDown, { passive: false });
      window.addEventListener('pointermove', handleMove, { passive: false });
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
      return () => {
        this.canvas.removeEventListener('pointerdown', handleDown);
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
      };
    }

    this.canvas.addEventListener('touchstart', handleDown, { passive: false });
    window.addEventListener('touchmove', handleMove, { passive: false });
    window.addEventListener('touchend', handleUp);
    window.addEventListener('touchcancel', handleUp);
    this.canvas.addEventListener('mousedown', handleDown);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);

    return () => {
      this.canvas.removeEventListener('touchstart', handleDown);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleUp);
      window.removeEventListener('touchcancel', handleUp);
      this.canvas.removeEventListener('mousedown', handleDown);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }

  requestFrame(cb) {
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      return window.requestAnimationFrame(cb);
    }
    return super.requestFrame(cb);
  }

  cancelFrame(id) {
    if (typeof window !== 'undefined' && window.cancelAnimationFrame) {
      window.cancelAnimationFrame(id);
      return;
    }
    super.cancelFrame(id);
  }

  async loadJson(relativePath) {
    const clean = relativePath.replace(/^\.\//, '');
    const res = await fetch(`./${clean}`);
    if (!res.ok) {
      throw new Error(`Failed to load JSON ${clean}: HTTP ${res.status}`);
    }
    return res.json();
  }

  getStorage(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  setStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors in private mode
    }
  }

  async _post(path, body) {
    try {
      const res = await fetch(`${this.apiBase}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
      });
      if (!res.ok) return { ok: false, status: res.status };
      return await res.json().catch(() => ({ ok: true }));
    } catch {
      return { ok: false, offline: true };
    }
  }

  async registerSession(payload = {}) {
    const body = {
      sessionId: this.sessionId,
      role: payload.role || 'tester',
      channel: payload.channel || 'h5-preview',
      platform: 'web',
      game: payload.game || 'arena',
      clientVersion: '0.1.0',
    };
    return this._post('/api/telemetry/register', body);
  }

  async trackEvent(eventPayload = {}) {
    const body = {
      sessionId: this.sessionId,
      channel: 'h5-preview',
      ts: Date.now(),
      ...eventPayload,
    };
    return this._post('/api/telemetry/event', body);
  }

  async submitFeedback(feedbackPayload = {}) {
    const body = {
      sessionId: this.sessionId,
      channel: 'h5-preview',
      ...feedbackPayload,
    };
    return this._post('/api/telemetry/feedback', body);
  }

  async showRewardedAd(options = {}) {
    this.playSfx('ad');
    const durationMs = options.durationMs ?? 2000;
    if (typeof document === 'undefined') {
      await new Promise((r) => setTimeout(r, durationMs));
      return { rewarded: true, simulated: true };
    }

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'mc-ad-sim-overlay';
      overlay.innerHTML = `
        <div class="mc-ad-sim-card">
          <div class="mc-ad-sim-badge">测试激励广告 · H5 预览</div>
          <div class="mc-ad-sim-title">${options.title || '神识护脉 · 秘法加持'}</div>
          <div class="mc-ad-sim-desc">${options.reason || '正在模拟微信激励视频广告 (2 秒后发放奖励)...'}</div>
          <div class="mc-ad-sim-bar"><div class="mc-ad-sim-fill"></div></div>
          <div class="mc-ad-sim-timer">2.0s</div>
        </div>
      `;
      document.body.appendChild(overlay);

      const fill = overlay.querySelector('.mc-ad-sim-fill');
      const timerEl = overlay.querySelector('.mc-ad-sim-timer');
      const started = performance.now();

      const tick = () => {
        const elapsed = performance.now() - started;
        const pct = Math.min(1, elapsed / durationMs);
        if (fill) fill.style.width = `${Math.round(pct * 100)}%`;
        if (timerEl) {
          const left = Math.max(0, (durationMs - elapsed) / 1000);
          timerEl.textContent = left > 0 ? `${left.toFixed(1)}s` : '已领悟秘法 ✓';
        }
        if (pct >= 1) {
          setTimeout(() => {
            overlay.remove();
            resolve({ rewarded: true, simulated: true });
          }, 180);
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  playSfx(name) {
    this.sfx.play(name);
  }

  vibrate(type = 'light') {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(type === 'heavy' ? 35 : 15);
    }
  }
}
