/**
 * Abstract PlatformAdapter interface for dual-target execution:
 * - WebPreviewAdapter (H5 browser preview & test.projectrank.top)
 * - WeChatAdapter (WeChat Mini-Game runtime / miniprogram-ci)
 */
export class PlatformAdapter {
  constructor(config = {}) {
    this.config = config;
    this.platform = 'base';
    this.logicalWidth = config.logicalWidth || 390;
    this.logicalHeight = config.logicalHeight || 844;
  }

  async init() {
    throw new Error('PlatformAdapter.init() must be implemented by subclass');
  }

  getCanvas() {
    throw new Error('PlatformAdapter.getCanvas() must be implemented by subclass');
  }

  getContext2D() {
    const canvas = this.getCanvas();
    return canvas.getContext('2d');
  }

  getLayoutMetrics() {
    return {
      logicalWidth: this.logicalWidth,
      logicalHeight: this.logicalHeight,
      dpr: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };
  }

  onPointer(_handlers) {
    return () => {};
  }

  requestFrame(cb) {
    return setTimeout(() => cb(Date.now()), 16);
  }

  cancelFrame(id) {
    clearTimeout(id);
  }

  async loadJson(_relativePath) {
    throw new Error('PlatformAdapter.loadJson() must be implemented by subclass');
  }

  getStorage(_key, fallback = null) {
    return fallback;
  }

  setStorage(_key, _value) {}

  async login() {
    return { ok: true, provider: this.platform };
  }

  async registerSession(_payload) {
    return { ok: true };
  }

  async trackEvent(_eventPayload) {
    return { ok: true };
  }

  async submitFeedback(_feedbackPayload) {
    return { ok: true };
  }

  async showRewardedAd(_options) {
    return { rewarded: false, reason: 'not_implemented' };
  }

  playSfx(_name) {}

  vibrate(_type = 'light') {}
}
