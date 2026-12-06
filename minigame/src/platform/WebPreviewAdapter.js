import { PlatformAdapter } from './PlatformAdapter.js';
import { SoundFX } from './SoundFX.js';

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * H5 Browser Preview Adapter for test.projectrank.top & local dev.
 * Bridges pointer events, localStorage, WebAudio, H5 share/game-club fallback,
 * simulated 2s rewarded ads, and studio-server telemetry.
 */
export class WebPreviewAdapter extends PlatformAdapter {
  constructor(config = {}) {
    super(config);
    this.platform = 'web';
    this.canvas = config.canvas;
    this.apiBase = config.apiBase || '';
    this.sfx = new SoundFX();
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.playerId = null;
    this.sessionId = null;
    this.shareProvider = null;
    this.onOpenGameClub = config.onOpenGameClub || null;
    this.onShareToast = config.onShareToast || null;
    this._onResize = () => this._resizeCanvas();
  }

  async init() {
    if (!this.canvas && typeof document !== 'undefined') {
      this.canvas = document.getElementById('game-canvas');
    }
    if (!this.canvas) {
      throw new Error('WebPreviewAdapter requires a canvas element');
    }

    this.playerId = this.getStorage('ur_player_id');
    if (!this.playerId) {
      this.playerId = genId('web');
      this.setStorage('ur_player_id', this.playerId);
    }
    this.sessionId = genId('sess');

    this._resizeCanvas();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._onResize);
    }
    return this;
  }

  destroy() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this._onResize);
    }
  }

  _resizeCanvas() {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: 360, height: 680 };
    const cssW = Math.max(300, rect.width || 360);
    const cssH = Math.max(520, rect.height || 680);

    this.dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);

    const scaleX = cssW / this.logicalWidth;
    const scaleY = cssH / this.logicalHeight;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (cssW - this.logicalWidth * this.scale) / 2;
    this.offsetY = (cssH - this.logicalHeight * this.scale) / 2;

    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(
        this.dpr * this.scale,
        0,
        0,
        this.dpr * this.scale,
        this.offsetX * this.dpr,
        this.offsetY * this.dpr
      );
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
      scale: this.scale,
      offsetX: this.offsetX,
      offsetY: this.offsetY,
    };
  }

  _clientToLogical(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.offsetX) / this.scale,
      y: (clientY - rect.top - this.offsetY) / this.scale,
    };
  }

  onPointer(handlers) {
    let activeTouch = false;

    const handleDown = (e) => {
      if (e.type === 'touchstart') activeTouch = true;
      else if (activeTouch) return;
      const pt = e.touches ? e.touches[0] : e;
      if (!pt) return;
      if (e.cancelable) e.preventDefault();
      handlers.down?.(this._clientToLogical(pt.clientX, pt.clientY));
    };

    const handleMove = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      if (!pt) return;
      handlers.move?.(this._clientToLogical(pt.clientX, pt.clientY));
    };

    const handleUp = (e) => {
      if (e.type === 'touchend' || e.type === 'touchcancel') {
        setTimeout(() => { activeTouch = false; }, 120);
      } else if (activeTouch) {
        return;
      }
      const pt = e.changedTouches ? e.changedTouches[0] : e;
      handlers.up?.(pt ? this._clientToLogical(pt.clientX, pt.clientY) : { x: 0, y: 0 });
    };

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
      // Ignore storage quota errors
    }
  }

  async _post(urlPath, body) {
    try {
      const res = await fetch(`${this.apiBase}${urlPath}`, {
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
    return this._post('/api/telemetry/register', {
      sessionId: this.sessionId,
      role: payload.role || 'tester',
      channel: payload.channel || 'h5-preview',
      platform: 'web',
      game: 'arena',
      clientVersion: '0.2.0',
    });
  }

  async trackEvent(eventPayload = {}) {
    return this._post('/api/telemetry/event', {
      sessionId: this.sessionId,
      channel: 'h5-preview',
      game: 'arena',
      ts: Date.now(),
      ...eventPayload,
    });
  }

  async submitFeedback(feedbackPayload = {}) {
    return this._post('/api/telemetry/feedback', {
      sessionId: this.sessionId,
      channel: 'h5-preview',
      prototype: 'storage-rogue',
      ...feedbackPayload,
    });
  }

  setupShare(provider) {
    this.shareProvider = provider;
  }

  async shareToFriend(payload = {}) {
    this.playSfx('tap');
    const info = this.shareProvider ? this.shareProvider(payload) : payload;
    const shareTitle = info?.title || `第 ${info?.level || 1} 关太烧脑了！快来帮我解开这团死结！`;
    const shareUrl = typeof window !== 'undefined' ? window.location.href : 'https://test.projectrank.top/';

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: '指尖解结 · 30关脑力挑战', text: shareTitle, url: shareUrl });
        this.onShareToast?.('📤 分享成功！已邀请好友来解结');
        return { ok: true, method: 'web-share' };
      } catch {
        // User canceled or unsupported; fall back to clipboard
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(`${shareTitle}\n${shareUrl}`);
        this.onShareToast?.('📋 已复制挑战链接，快发给微信好友吧！');
        return { ok: true, method: 'clipboard' };
      } catch {
        // Ignore clipboard errors
      }
    }

    this.onShareToast?.('📤 已生成好友挑战口令（微信环境可直发好友卡片）');
    return { ok: true, method: 'toast' };
  }

  openGameClubFallback(payload = {}) {
    this.playSfx('tap');
    this.onOpenGameClub?.(payload);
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
          <div class="mc-ad-sim-title">${options.title || '解结秘宝 · 道具加持'}</div>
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
          timerEl.textContent = left > 0 ? `${left.toFixed(1)}s` : '奖励已发放 ✓';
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

  playSfx(name, meta) {
    this.sfx.play(name, meta);
  }

  vibrate(type = 'light') {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(type === 'heavy' ? 35 : 15);
    }
  }
}
