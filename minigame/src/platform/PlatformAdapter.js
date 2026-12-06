/**
 * Abstract PlatformAdapter for dual-target execution:
 * - WebPreviewAdapter (H5 preview & test.projectrank.top)
 * - WeChatAdapter (WeChat Mini-Game runtime / miniprogram-ci)
 */
export class PlatformAdapter {
  constructor(config = {}) {
    this.config = config;
    this.platform = 'base';
    this.logicalWidth = config.logicalWidth || 360;
    this.logicalHeight = config.logicalHeight || 680;
  }

  async init() {
    throw new Error('PlatformAdapter.init() must be implemented by subclass');
  }

  getCanvas() {
    throw new Error('PlatformAdapter.getCanvas() must be implemented by subclass');
  }

  getContext2D() {
    return this.getCanvas().getContext('2d');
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

  setupShare(_provider) {}

  async shareToFriend(_payload) {
    return { ok: false };
  }

  setGameClubVisible(_visible, _logicalRect = null) {}

  openGameClubFallback(_payload) {}

  playSfx(_name, _meta) {}

  vibrate(_type = 'light') {}
}
