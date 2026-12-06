import { UntangleRopesGame } from './games/UntangleRopesGame.js';

export class UntangleApp {
  constructor(adapter, hooks = {}) {
    this.adapter = adapter;
    this.hooks = hooks;
    this.game = null;
    this.rafId = null;
    this.unsubPointer = null;
    this.destroyed = false;
  }

  getCurrentLevel() {
    return this.game?.getCurrentLevelNumber() || 1;
  }

  getSharePayload() {
    return this.game?.getSharePayload() || { level: 1, title: '指尖解结 · 30关挑战' };
  }

  async start() {
    await this.adapter.init();
    const levelsData = await this.adapter.loadJson('levels/rope-levels.json');

    this.game = new UntangleRopesGame({
      adapter: this.adapter,
      levelsData,
      onStateChange: (info) => this.hooks.onStateChange?.(info),
    });

    this.adapter.setupShare(() => this.game.getSharePayload());
    this.game.loadLevel(this.game.getCurrentLevelNumber());

    this.adapter.registerSession({ game: 'arena' });
    this.adapter.trackEvent({ eventType: 'game_launch' });

    this.unsubPointer = this.adapter.onPointer({
      down: (pt) => this.game.onDown(pt),
      move: (pt) => this.game.onMove(pt),
      up: (pt) => this.game.onUp(pt),
    });

    const ctx = this.adapter.getContext2D();
    const tick = () => {
      if (this.destroyed) return;
      this.game.step();
      this.game.render(ctx);
      this.rafId = this.adapter.requestFrame(tick);
    };
    this.rafId = this.adapter.requestFrame(tick);
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId !== null) {
      this.adapter.cancelFrame(this.rafId);
      this.rafId = null;
    }
    if (this.unsubPointer) {
      this.unsubPointer();
      this.unsubPointer = null;
    }
    this.adapter.setGameClubVisible(false);
    this.adapter.destroy?.();
  }
}
