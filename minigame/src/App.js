import { COLORS, FONT_FAMILY, LOGICAL_HEIGHT, LOGICAL_WIDTH } from './core/Tokens.js';
import { JuiceEngine } from './core/Particles.js';
import { drawButton, hitTest, roundRectPath } from './core/CanvasUI.js';
import { StorageRogueGame } from './games/StorageRogueGame.js';
import { AlchemySortGame } from './games/AlchemySortGame.js';

export class MiniGameArenaApp {
  constructor(adapter, uiHooks = {}) {
    this.adapter = adapter;
    this.uiHooks = uiHooks;
    this.juice = new JuiceEngine();
    this.ctx = null;

    this.games = {
      'storage-rogue': new StorageRogueGame({
        adapter,
        juice: this.juice,
        onProgressUpdate: (info) => this.uiHooks.onProgress?.(info),
        onSuggestFeedback: (lv) => this._suggestFeedback(lv),
      }),
      'alchemy-sort': new AlchemySortGame({
        adapter,
        juice: this.juice,
        onProgressUpdate: (info) => this.uiHooks.onProgress?.(info),
        onSuggestFeedback: (lv) => this._suggestFeedback(lv),
      }),
    };

    const savedProto = this.adapter.getStorage('mc_active_proto', 'storage-rogue');
    this.activeId = this.games[savedProto] ? savedProto : 'storage-rogue';
    this.muted = !!this.adapter.getStorage('mc_muted', false);
    if (this.adapter.sfx) {
      this.adapter.sfx.muted = this.muted;
    }

    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.sessionStartMs = Date.now();
    this.feedbackNudgeTimer = 0;
    this.feedbackNudgeLevel = null;

    // Top row hitboxes
    this.btnProtoA = null;
    this.btnProtoB = null;
    this.btnFeedback = null;
    this.btnMute = null;
    this.btnNudgeFeedback = null;
    this.unsubPointer = null;
  }

  getActiveGame() {
    return this.games[this.activeId];
  }

  getCurrentLevel() {
    return this.getActiveGame()?.level?.level || 1;
  }

  async start() {
    await this.adapter.init();
    this.ctx = this.adapter.getContext2D();

    await Promise.all([
      this.games['storage-rogue'].init(),
      this.games['alchemy-sort'].init(),
    ]);

    await this.adapter.registerSession({
      role: 'player',
      game: this.activeId,
    });
    this.adapter.trackEvent({
      eventType: 'game_launch',
      game: this.activeId,
      level: this.getCurrentLevel(),
    });

    this.unsubPointer = this.adapter.onPointer({
      down: (pt) => this._onDown(pt),
      move: (pt) => this._onMove(pt),
      up: (pt) => this._onUp(pt),
    });

    this.running = true;
    this.lastTime = Date.now();
    const loop = () => {
      if (!this.running) return;
      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this._update(dt);
      this._draw();
      this.rafId = this.adapter.requestFrame(loop);
    };
    this.rafId = this.adapter.requestFrame(loop);
  }

  destroy() {
    this.running = false;
    if (this.rafId) this.adapter.cancelFrame(this.rafId);
    if (this.unsubPointer) this.unsubPointer();
    this.adapter.trackEvent({
      eventType: 'session_duration',
      game: this.activeId,
      sessionDurationMs: Date.now() - this.sessionStartMs,
    });
  }

  switchPrototype(nextId) {
    if (!this.games[nextId] || nextId === this.activeId) return;
    this.activeId = nextId;
    this.adapter.setStorage('mc_active_proto', nextId);
    this.juice.clear();
    this.feedbackNudgeTimer = 0;
    this.adapter.playSfx('tap');
    this.adapter.trackEvent({
      eventType: 'click',
      game: nextId,
      button: `switch_${nextId}`,
    });
    this.adapter.trackEvent({
      eventType: 'game_launch',
      game: nextId,
      level: this.getCurrentLevel(),
    });
  }

  _suggestFeedback(level) {
    this.feedbackNudgeTimer = 7.0;
    this.feedbackNudgeLevel = level;
  }

  _onDown(pt) {
    if (this.feedbackNudgeTimer > 0 && hitTest(this.btnNudgeFeedback, pt)) {
      this.feedbackNudgeTimer = 0;
      this.adapter.playSfx('tap');
      this.uiHooks.onOpenFeedback?.({
        prototype: this.activeId,
        level: this.getCurrentLevel(),
      });
      return;
    }

    if (this.adapter.platform !== 'wechat') {
      if (hitTest(this.btnProtoA, pt)) {
        this.switchPrototype('storage-rogue');
        return;
      }
      if (hitTest(this.btnProtoB, pt)) {
        this.switchPrototype('alchemy-sort');
        return;
      }
    }

    if (hitTest(this.btnFeedback, pt)) {
      this.adapter.playSfx('tap');
      this.adapter.trackEvent({
        eventType: 'click',
        game: this.activeId,
        level: this.getCurrentLevel(),
        button: 'open_feedback',
      });
      this.uiHooks.onOpenFeedback?.({
        prototype: this.activeId,
        level: this.getCurrentLevel(),
      });
      return;
    }

    if (hitTest(this.btnMute, pt)) {
      this.muted = !this.muted;
      this.adapter.setStorage('mc_muted', this.muted);
      if (this.adapter.sfx) this.adapter.sfx.muted = this.muted;
      if (!this.muted) this.adapter.playSfx('tap');
      return;
    }

    this.getActiveGame().onPointerDown(pt);
  }

  _onMove(pt) {
    this.getActiveGame().onPointerMove(pt);
  }

  _onUp(pt) {
    this.getActiveGame().onPointerUp(pt);
  }

  _update(dt) {
    if (this.feedbackNudgeTimer > 0) {
      this.feedbackNudgeTimer = Math.max(0, this.feedbackNudgeTimer - dt);
    }
    this.getActiveGame().update(dt);
    this.juice.update(dt);
  }

  _draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const shake = this.juice.getShakeOffset();

    ctx.save();
    ctx.fillStyle = COLORS.bgObsidian;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.translate(shake.x, shake.y);
    this._drawTopBar(ctx);
    this.getActiveGame().draw(ctx);
    ctx.restore();

    // Draw particles, floaters & screen flash on top
    this.juice.draw(ctx, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    if (this.feedbackNudgeTimer > 0) {
      this.btnNudgeFeedback = { x: 85, y: LOGICAL_HEIGHT - 44, w: 220, h: 32 };
      drawButton(ctx, this.btnNudgeFeedback, '觉得好玩吗？1秒打分 ★', {
        variant: 'gold',
        fontSize: 12,
        radius: 16,
      });
    } else {
      this.btnNudgeFeedback = null;
    }
  }

  _drawTopBar(ctx) {
    const y = 10;
    const h = 38;
    const isWeChat = this.adapter.platform === 'wechat';

    if (!isWeChat) {
      // Compact 375px-safe Switcher: [A 储物袋 | B 淬丹录] + [★ 反馈] + [🔊]
      this.btnProtoA = { x: 12, y, w: 102, h };
      this.btnProtoB = { x: 118, y, w: 102, h };
      this.btnFeedback = { x: 244, y, w: 86, h };
      this.btnMute = { x: 336, y, w: 42, h };

      drawButton(ctx, this.btnProtoA, 'A 储物袋', {
        variant: this.activeId === 'storage-rogue' ? 'jade' : 'default',
        fontSize: 13,
        radius: 10,
      });
      drawButton(ctx, this.btnProtoB, 'B 淬丹录', {
        variant: this.activeId === 'alchemy-sort' ? 'jade' : 'default',
        fontSize: 13,
        radius: 10,
      });
      drawButton(ctx, this.btnFeedback, '★ 反馈', {
        stroke: COLORS.borderGold,
        fontSize: 12,
        radius: 10,
      });
      drawButton(ctx, this.btnMute, this.muted ? '🔇' : '🔊', {
        fontSize: 14,
        radius: 10,
      });
    } else {
      // WeChat mode: hide switcher & reserve top-right 98px for WeChat capsule
      this.btnProtoA = null;
      this.btnProtoB = null;
      this.btnFeedback = { x: 12, y, w: 88, h };
      this.btnMute = { x: 108, y, w: 44, h };

      drawButton(ctx, this.btnFeedback, '★ 反馈', {
        stroke: COLORS.borderGold,
        fontSize: 12,
        radius: 10,
      });
      drawButton(ctx, this.btnMute, this.muted ? '🔇' : '🔊', {
        fontSize: 14,
        radius: 10,
      });

      ctx.save();
      roundRectPath(ctx, 160, y, 118, h, 10);
      ctx.fillStyle = 'rgba(18, 26, 43, 0.85)';
      ctx.fill();
      ctx.fillStyle = COLORS.jadeBright;
      ctx.font = `700 12px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.getActiveGame().title, 219, y + h / 2);
      ctx.restore();
    }
  }
}
