import { PlatformAdapter } from './PlatformAdapter.js';

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * WeChat Mini-Game Adapter wrapping native wx.* APIs:
 * - wx.createCanvas() & wx.onTouchStart/Move/End
 * - wx.createRewardedVideoAd()
 * - wx.login()
 * - wx.request() / wx.cloud
 */
export class WeChatAdapter extends PlatformAdapter {
  constructor(config = {}) {
    super(config);
    this.platform = 'wechat';
    this.canvas = null;
    this.apiBase = config.apiBase || 'https://test.projectrank.top';
    this.adUnitId = config.adUnitId || '';
    this.cloudEnv = config.cloudEnv || '';
    this.rewardedAd = null;
    this.playerId = null;
    this.sessionId = null;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  async init() {
    if (typeof wx === 'undefined') {
      throw new Error('WeChatAdapter requires wx global runtime');
    }
    const sys = wx.getSystemInfoSync();
    this.dpr = Math.min(sys.pixelRatio || 1, 2.5);
    const screenW = sys.windowWidth || 390;
    const screenH = sys.windowHeight || 844;

    this.canvas = wx.createCanvas();
    this.canvas.width = Math.round(screenW * this.dpr);
    this.canvas.height = Math.round(screenH * this.dpr);

    const scaleX = screenW / this.logicalWidth;
    const scaleY = screenH / this.logicalHeight;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (screenW - this.logicalWidth * this.scale) / 2;
    this.offsetY = (screenH - this.logicalHeight * this.scale) / 2;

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

    this.playerId = this.getStorage('mc_player_id');
    if (!this.playerId) {
      this.playerId = genId('wx');
      this.setStorage('mc_player_id', this.playerId);
    }
    this.sessionId = genId('wxs');

    if (this.cloudEnv && wx.cloud) {
      try {
        wx.cloud.init({ env: this.cloudEnv, traceUser: true });
      } catch {
        // Cloud init optional
      }
    }

    if (this.adUnitId && wx.createRewardedVideoAd) {
      try {
        this.rewardedAd = wx.createRewardedVideoAd({ adUnitId: this.adUnitId });
      } catch {
        this.rewardedAd = null;
      }
    }

    return this;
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

  _toLogical(touch) {
    return {
      x: (touch.clientX - this.offsetX) / this.scale,
      y: (touch.clientY - this.offsetY) / this.scale,
    };
  }

  onPointer(handlers) {
    if (typeof wx === 'undefined') return () => {};
    const onStart = (res) => {
      const t = res.touches?.[0];
      if (t) handlers.down?.(this._toLogical(t));
    };
    const onMove = (res) => {
      const t = res.touches?.[0];
      if (t) handlers.move?.(this._toLogical(t));
    };
    const onEnd = (res) => {
      const t = res.changedTouches?.[0];
      handlers.up?.(t ? this._toLogical(t) : { x: 0, y: 0 });
    };
    wx.onTouchStart(onStart);
    wx.onTouchMove(onMove);
    wx.onTouchEnd(onEnd);
    wx.onTouchCancel(onEnd);
    return () => {
      wx.offTouchStart?.(onStart);
      wx.offTouchMove?.(onMove);
      wx.offTouchEnd?.(onEnd);
      wx.offTouchCancel?.(onEnd);
    };
  }

  requestFrame(cb) {
    if (typeof requestAnimationFrame === 'function') {
      return requestAnimationFrame(cb);
    }
    return super.requestFrame(cb);
  }

  cancelFrame(id) {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
      return;
    }
    super.cancelFrame(id);
  }

  async loadJson(relativePath) {
    const clean = relativePath.replace(/^\.\//, '');
    try {
      const fs = wx.getFileSystemManager();
      const raw = fs.readFileSync(clean, 'utf8');
      return JSON.parse(raw);
    } catch {
      // Fallback for bundled CJS require if available
      if (typeof require === 'function') {
        return require(`../../${clean}`);
      }
      throw new Error(`WeChatAdapter failed to load ${clean}`);
    }
  }

  getStorage(key, fallback = null) {
    try {
      const val = wx.getStorageSync(key);
      return val === '' || val === undefined || val === null ? fallback : val;
    } catch {
      return fallback;
    }
  }

  setStorage(key, value) {
    try {
      wx.setStorageSync(key, value);
    } catch {
      // Ignore storage error
    }
  }

  async login() {
    return new Promise((resolve) => {
      wx.login({
        success: (res) => resolve({ ok: true, code: res.code, provider: 'wechat' }),
        fail: (err) => resolve({ ok: false, error: err?.errMsg || 'login_failed' }),
      });
    });
  }

  async _wxPost(path, data) {
    if (this.cloudEnv && wx.cloud?.callFunction) {
      try {
        const res = await wx.cloud.callFunction({
          name: 'telemetry',
          data: { path, payload: data },
        });
        return { ok: true, result: res.result };
      } catch {
        // Fall through to wx.request
      }
    }
    return new Promise((resolve) => {
      wx.request({
        url: `${this.apiBase}${path}`,
        method: 'POST',
        header: { 'content-type': 'application/json' },
        data,
        success: (res) => resolve({ ok: res.statusCode < 400, status: res.statusCode, data: res.data }),
        fail: () => resolve({ ok: false, offline: true }),
      });
    });
  }

  async registerSession(payload = {}) {
    await this.login();
    return this._wxPost('/api/telemetry/register', {
      sessionId: this.sessionId,
      role: payload.role || 'player',
      channel: payload.channel || 'wechat-minigame',
      platform: 'wechat',
      game: payload.game || 'arena',
      clientVersion: '0.1.0',
    });
  }

  async trackEvent(eventPayload = {}) {
    return this._wxPost('/api/telemetry/event', {
      sessionId: this.sessionId,
      channel: 'wechat-minigame',
      ts: Date.now(),
      ...eventPayload,
    });
  }

  async submitFeedback(feedbackPayload = {}) {
    return this._wxPost('/api/telemetry/feedback', {
      sessionId: this.sessionId,
      channel: 'wechat-minigame',
      ...feedbackPayload,
    });
  }

  async showRewardedAd(_options = {}) {
    if (!this.rewardedAd) {
      // Dev fallback when adUnitId is not yet configured in staging
      await new Promise((r) => setTimeout(r, 1200));
      return { rewarded: true, simulated: true };
    }

    return new Promise((resolve) => {
      const onClose = (res) => {
        this.rewardedAd.offClose(onClose);
        this.rewardedAd.offError(onError);
        const rewarded = !!(res && res.isEnded);
        resolve({ rewarded, simulated: false });
      };
      const onError = () => {
        this.rewardedAd.offClose(onClose);
        this.rewardedAd.offError(onError);
        resolve({ rewarded: false, reason: 'ad_error' });
      };

      this.rewardedAd.onClose(onClose);
      this.rewardedAd.onError(onError);

      this.rewardedAd.show().catch(() => {
        this.rewardedAd.load()
          .then(() => this.rewardedAd.show())
          .catch(() => {
            this.rewardedAd.offClose(onClose);
            this.rewardedAd.offError(onError);
            resolve({ rewarded: false, reason: 'ad_load_failed' });
          });
      });
    });
  }

  vibrate(type = 'light') {
    wx.vibrateShort?.({ type: type === 'heavy' ? 'heavy' : 'light' });
  }
}
