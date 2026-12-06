import { PlatformAdapter } from './PlatformAdapter.js';
import { SoundFX } from './SoundFX.js';

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * WeChat Mini-Game Adapter wrapping native wx.* APIs:
 * - wx.createCanvas() & touch events mapped to 360x680 Level30 logical frame
 * - wx.showShareMenu() + wx.onShareAppMessage() + wx.shareAppMessage() (Share to Friends / Moments)
 * - wx.createGameClubButton() overlaid transparently on canvas Game Club button
 * - wx.createRewardedVideoAd()
 * - wx.request() telemetry
 */
export class WeChatAdapter extends PlatformAdapter {
  constructor(config = {}) {
    super(config);
    this.platform = 'wechat';
    this.canvas = null;
    this.apiBase = config.apiBase || 'https://test.projectrank.top';
    this.adUnitId = config.adUnitId || '';
    this.rewardedAd = null;
    this.gameClubBtn = null;
    this.shareProvider = null;
    this.sfx = new SoundFX();
    this.playerId = null;
    this.sessionId = null;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.screenW = 360;
    this.screenH = 680;
  }

  async init() {
    if (typeof wx === 'undefined') {
      throw new Error('WeChatAdapter requires wx global runtime');
    }
    const sys = wx.getSystemInfoSync();
    this.dpr = Math.min(sys.pixelRatio || 1, 2.5);
    this.screenW = sys.windowWidth || 360;
    this.screenH = sys.windowHeight || 680;

    this.canvas = wx.createCanvas();
    this.canvas.width = Math.round(this.screenW * this.dpr);
    this.canvas.height = Math.round(this.screenH * this.dpr);

    const scaleX = this.screenW / this.logicalWidth;
    const scaleY = this.screenH / this.logicalHeight;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (this.screenW - this.logicalWidth * this.scale) / 2;
    this.offsetY = (this.screenH - this.logicalHeight * this.scale) / 2;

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

    this.playerId = this.getStorage('ur_player_id');
    if (!this.playerId) {
      this.playerId = genId('wx');
      this.setStorage('ur_player_id', this.playerId);
    }
    this.sessionId = genId('wxs');

    // Enable WeChat Native Share to Friends & Timeline (Moments)
    if (wx.showShareMenu) {
      try {
        wx.showShareMenu({
          withShareTicket: true,
          menus: ['shareAppMessage', 'shareTimeline'],
        });
      } catch {
        // Ignore if unsupported in simulator
      }
    }

    if (wx.onShareAppMessage) {
      wx.onShareAppMessage(() => {
        const info = this.shareProvider ? this.shareProvider({}) : {};
        return {
          title: info.title || `第 ${info.level || 1} 关太烧脑了，你能几步解开这些绳结？`,
          query: `from=share&lv=${info.level || 1}`,
        };
      });
    }

    if (wx.onShareTimeline) {
      wx.onShareTimeline(() => {
        const info = this.shareProvider ? this.shareProvider({}) : {};
        return {
          title: info.title || `指尖解结 30 关挑战 · 已闯至第 ${info.level || 1} 关！`,
          query: `from=timeline&lv=${info.level || 1}`,
        };
      });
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

  _post(urlPath, body) {
    if (typeof wx === 'undefined' || !wx.request) return Promise.resolve({ ok: false });
    return new Promise((resolve) => {
      wx.request({
        url: `${this.apiBase}${urlPath}`,
        method: 'POST',
        header: { 'content-type': 'application/json' },
        data: body,
        success: (res) => resolve({ ok: res.statusCode < 400, status: res.statusCode }),
        fail: () => resolve({ ok: false }),
      });
    });
  }

  async registerSession(payload = {}) {
    return this._post('/api/telemetry/register', {
      sessionId: this.sessionId,
      role: payload.role || 'player',
      channel: payload.channel || 'wechat-minigame',
      platform: 'wechat',
      game: 'arena',
      clientVersion: '0.2.0',
    });
  }

  async trackEvent(eventPayload = {}) {
    return this._post('/api/telemetry/event', {
      sessionId: this.sessionId,
      channel: 'wechat-minigame',
      game: 'arena',
      ts: Date.now(),
      ...eventPayload,
    });
  }

  async submitFeedback(feedbackPayload = {}) {
    return this._post('/api/telemetry/feedback', {
      sessionId: this.sessionId,
      channel: 'wechat-minigame',
      prototype: 'storage-rogue',
      ...feedbackPayload,
    });
  }

  setupShare(provider) {
    this.shareProvider = provider;
  }

  async shareToFriend(payload = {}) {
    const info = this.shareProvider ? this.shareProvider(payload) : payload;
    if (typeof wx !== 'undefined' && wx.shareAppMessage) {
      try {
        wx.shareAppMessage({
          title: info.title || `第 ${info.level || 1} 关太烧脑了，敢来试试你能几步解开？`,
          query: `from=share&lv=${info.level || 1}`,
        });
        return { ok: true, method: 'wx.shareAppMessage' };
      } catch {
        return { ok: false };
      }
    }
    return { ok: false };
  }

  setGameClubVisible(visible, logicalRect = null) {
    if (typeof wx === 'undefined' || !wx.createGameClubButton) return;
    if (!visible) {
      if (this.gameClubBtn) this.gameClubBtn.hide?.();
      return;
    }

    if (!this.gameClubBtn && logicalRect) {
      const style = {
        left: Math.round(this.offsetX + logicalRect.x * this.scale),
        top: Math.round(this.offsetY + logicalRect.y * this.scale),
        width: Math.round(logicalRect.w * this.scale),
        height: Math.round(logicalRect.h * this.scale),
        backgroundColor: 'rgba(0,0,0,0)',
        borderColor: 'rgba(0,0,0,0)',
        borderWidth: 0,
        borderRadius: 16,
        color: '#ffffff',
        textAlign: 'center',
        fontSize: 12,
        lineHeight: Math.round(logicalRect.h * this.scale),
      };
      try {
        this.gameClubBtn = wx.createGameClubButton({
          type: 'text',
          text: '',
          style,
        });
        this.gameClubBtn.onTap?.(() => {
          this.trackEvent({ eventType: 'click', button: 'game_club' });
        });
      } catch {
        this.gameClubBtn = null;
      }
    } else if (this.gameClubBtn && logicalRect) {
      try {
        this.gameClubBtn.style.left = Math.round(this.offsetX + logicalRect.x * this.scale);
        this.gameClubBtn.style.top = Math.round(this.offsetY + logicalRect.y * this.scale);
        this.gameClubBtn.style.width = Math.round(logicalRect.w * this.scale);
        this.gameClubBtn.style.height = Math.round(logicalRect.h * this.scale);
      } catch {
        // Ignore style sync fallback
      }
    }

    this.gameClubBtn?.show?.();
  }

  async showRewardedAd(options = {}) {
    if (!this.rewardedAd) {
      if (typeof wx !== 'undefined' && wx.showModal) {
        return new Promise((resolve) => {
          wx.showModal({
            title: options.title || '激励解锁提示',
            content: options.reason || '测试环境暂无广告位 ID，确认直接发放奖励体验？',
            confirmText: '领取奖励',
            success: (res) => resolve({ rewarded: Boolean(res.confirm), simulated: true }),
            fail: () => resolve({ rewarded: false }),
          });
        });
      }
      return { rewarded: true, simulated: true };
    }

    return new Promise((resolve) => {
      const onClose = (res) => {
        this.rewardedAd.offClose?.(onClose);
        resolve({ rewarded: Boolean(res?.isEnded), simulated: false });
      };
      this.rewardedAd.onClose?.(onClose);
      this.rewardedAd.show().catch(() => {
        this.rewardedAd.load?.()
          .then(() => this.rewardedAd.show())
          .catch(() => resolve({ rewarded: false }));
      });
    });
  }

  playSfx(name, meta) {
    this.sfx.play(name, meta);
  }

  vibrate(type = 'light') {
    if (typeof wx === 'undefined') return;
    if (type === 'heavy') wx.vibrateLong?.();
    else wx.vibrateShort?.({ type: 'light' });
  }
}
