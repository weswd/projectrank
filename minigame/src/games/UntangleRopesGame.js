import { EffectsSystem } from '../core/Particles.js';
import { THEMES, VIEWPORT } from '../core/Tokens.js';

const W = VIEWPORT.width;
const H = VIEWPORT.height;
const CX = VIEWPORT.cx;
const CY = VIEWPORT.cy;
const SEGMENTS = 16;

// Game Club pill logical rect (also synced to native wx.createGameClubButton)
const GAME_CLUB_RECT = Object.freeze({ x: 186, y: 568, w: 150, h: 36 });
const SHARE_BTN_RECT = Object.freeze({ x: 24, y: 568, w: 150, h: 36 });

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawRopeCurve(ctx, nodes, width, strokeStyle, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = strokeStyle;
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length - 1; i++) {
    const xc = (nodes[i].x + nodes[i + 1].x) * 0.5;
    const yc = (nodes[i].y + nodes[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(nodes[i].x, nodes[i].y, xc, yc);
  }
  const last = nodes[nodes.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function segmentsIntersect(a1, a2, b1, b2) {
  const dx1 = a2.x - a1.x;
  const dy1 = a2.y - a1.y;
  const dx2 = b2.x - b1.x;
  const dy2 = b2.y - b1.y;
  const d = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(d) < 1e-6) return false;
  const ua = ((b1.x - a1.x) * dy2 - (b1.y - a1.y) * dx2) / d;
  const ub = ((b1.x - a1.x) * dy1 - (b1.y - a1.y) * dx1) / d;
  return ua > 0.025 && ua < 0.975 && ub > 0.025 && ub < 0.975;
}

function pointToSegDist(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - a.x) * dx + (py - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export class UntangleRopesGame {
  constructor({ adapter, levelsData, onStateChange }) {
    this.adapter = adapter;
    this.levels = levelsData?.levels || [];
    this.onStateChange = onStateChange || (() => {});
    this.effects = new EffectsSystem();

    this.themeMode = adapter.getStorage('ur_theme', 'dark');
    this.threadsCurrency = Number(adapter.getStorage('ur_threads', 240)) || 240;
    this.maxUnlockedLevel = Math.min(
      this.levels.length || 30,
      Math.max(1, Number(adapter.getStorage('ur_max_level', 1)) || 1)
    );
    this.clearedSet = new Set(adapter.getStorage('ur_cleared_levels', []) || []);
    this.currentLevelNum = Math.min(
      this.levels.length || 30,
      Math.max(1, Number(adapter.getStorage('ur_cur_level', 1)) || 1)
    );

    this.soundOn = true;
    this.pins = [];
    this.extraPin = null;
    this.ropes = [];
    this.undoStack = [];
    this.movesLeft = 6;
    this.maxMoves = 6;
    this.freeUndos = 1;
    this.scissorMode = false;
    this.adToast = null;
    this.dragState = null;
    this.levelCleared = false;
    this.outOfMoves = false;
    this.clearCombo = 0;
    this.levelSelectOpen = false;
    this.levelPage = 0; // 0 => 1..15, 1 => 16..30
    this.levelStartTs = Date.now();
    this.levelSpec = null;
  }

  getCurrentLevelNumber() {
    return this.currentLevelNum;
  }

  getSharePayload() {
    const lvName = this.levelSpec?.name || '解绳困局';
    return {
      level: this.currentLevelNum,
      title: this.levelCleared
        ? `我用剩余 ${this.movesLeft} 步通关《指尖解结》第 ${this.currentLevelNum} 关「${lvName}」，敢来挑战吗？`
        : `卡在第 ${this.currentLevelNum} 关「${lvName}」了！${this.levelSpec?.initialCrossings || ''} 处交叉谁来帮我解？`,
    };
  }

  _persistProgress() {
    this.adapter.setStorage('ur_theme', this.themeMode);
    this.adapter.setStorage('ur_threads', this.threadsCurrency);
    this.adapter.setStorage('ur_max_level', this.maxUnlockedLevel);
    this.adapter.setStorage('ur_cur_level', this.currentLevelNum);
    this.adapter.setStorage('ur_cleared_levels', Array.from(this.clearedSet));
  }

  _syncGameClubVisibility() {
    const show = !this.levelCleared && !this.outOfMoves && !this.levelSelectOpen;
    this.adapter.setGameClubVisible(show, GAME_CLUB_RECT);
  }

  loadLevel(levelNum) {
    const clamped = Math.max(1, Math.min(this.levels.length, levelNum));
    this.currentLevelNum = clamped;
    this.levelPage = clamped > 15 ? 1 : 0;
    this.levelSpec = this.levels[clamped - 1];

    // Shift board Y slightly (-6px) so pins sit comfortably inside boardY=118..466 above bottom dock
    this.pins = this.levelSpec.pins.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y - 8,
      locked: Boolean(p.locked),
      extra: false,
      visible: true,
    }));
    // Extra emergency pin available via +备用孔
    this.extraPin = {
      id: this.pins.length,
      x: CX,
      y: 446,
      locked: false,
      extra: true,
      visible: false,
    };

    this.ropes = this.levelSpec.ropes.map((r) => {
      const pA = this.pins[r.a];
      const pB = this.pins[r.b];
      return {
        ...r,
        pinA: pA,
        pinB: pB,
        nodes: this._createRopeNodes(pA, pB),
        solved: false,
        fade: 1,
      };
    });

    this.undoStack = [];
    this.effects.reset();
    this.maxMoves = this.levelSpec.maxMoves;
    this.movesLeft = this.levelSpec.maxMoves;
    this.freeUndos = 1;
    this.scissorMode = false;
    this.adToast = null;
    this.dragState = null;
    this.levelCleared = false;
    this.outOfMoves = false;
    this.clearCombo = 0;
    this.levelSelectOpen = false;
    this.levelStartTs = Date.now();

    this._persistProgress();
    this._syncGameClubVisibility();
    this.onStateChange({ level: this.currentLevelNum, name: this.levelSpec.name });

    this.adapter.trackEvent({
      eventType: 'level_start',
      level: this.currentLevelNum,
    });
  }

  _createRopeNodes(pA, pB) {
    const nodes = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const x = pA.x + (pB.x - pA.x) * t;
      const y = pA.y + (pB.y - pA.y) * t + Math.sin(t * Math.PI) * 9;
      nodes.push({ x, y, ox: x, oy: y });
    }
    return nodes;
  }

  _getEndpointCoords(rope, endKey) {
    if (this.dragState && this.dragState.rope === rope && this.dragState.endKey === endKey) {
      return { x: this.dragState.x, y: this.dragState.y };
    }
    const pin = endKey === 'a' ? rope.pinA : rope.pinB;
    return { x: pin.x, y: pin.y };
  }

  _countCrossings() {
    const active = this.ropes.filter((r) => !r.solved);
    let count = 0;
    const perRope = new Map(active.map((r) => [r.id, 0]));
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const r1 = active[i];
        const r2 = active[j];
        const a1 = this._getEndpointCoords(r1, 'a');
        const a2 = this._getEndpointCoords(r1, 'b');
        const b1 = this._getEndpointCoords(r2, 'a');
        const b2 = this._getEndpointCoords(r2, 'b');
        if (segmentsIntersect(a1, a2, b1, b2)) {
          count++;
          perRope.set(r1.id, perRope.get(r1.id) + 1);
          perRope.set(r2.id, perRope.get(r2.id) + 1);
        }
      }
    }
    return { total: count, perRope };
  }

  _allVisiblePins() {
    return this.extraPin && this.extraPin.visible ? [...this.pins, this.extraPin] : this.pins;
  }

  _isPinAvailable(pin, ignoreRope, ignoreEndKey) {
    if (!pin || !pin.visible || pin.locked) return false;
    for (const r of this.ropes) {
      if (r.solved) continue;
      if (!(r === ignoreRope && ignoreEndKey === 'a') && r.pinA === pin) return false;
      if (!(r === ignoreRope && ignoreEndKey === 'b') && r.pinB === pin) return false;
    }
    return true;
  }

  _resolvePoppedRopes() {
    let changed = true;
    while (changed) {
      changed = false;
      const { perRope } = this._countCrossings();
      for (const r of this.ropes) {
        if (r.solved) continue;
        if ((perRope.get(r.id) || 0) === 0) {
          r.solved = true;
          changed = true;
          this.clearCombo++;
          const mx = (r.pinA.x + r.pinB.x) / 2;
          const my = (r.pinA.y + r.pinB.y) / 2;
          this.effects.spawnBurst(mx, my, r.color, 22);
          this.effects.spawnShockwave(mx, my, r.highlight, 46);
          this.effects.shake(4);
          this.adapter.playSfx('pop', { combo: this.clearCombo });
          this.adapter.vibrate('light');
          this.threadsCurrency += 15;

          const lockedPin = this.pins.find((p) => p.locked);
          if (r.isKey && lockedPin) {
            lockedPin.locked = false;
            this.effects.spawnBurst(lockedPin.x, lockedPin.y, '#F59E0B', 26);
            this.effects.spawnShockwave(lockedPin.x, lockedPin.y, '#FDE68A', 54);
            this.effects.addFloater(mx, my - 10, '🔑 钥匙解开！锁孔已开启', '#FDE68A');
            this.adapter.playSfx('unlock');
          } else {
            this.effects.addFloater(mx, my - 10, `✨ ${r.name} 弹消！`, r.highlight);
          }
        }
      }
    }

    if (this.ropes.every((r) => r.solved) && !this.levelCleared) {
      this.levelCleared = true;
      this.threadsCurrency += 50;
      this.clearedSet.add(this.currentLevelNum);
      if (this.currentLevelNum >= this.maxUnlockedLevel && this.currentLevelNum < this.levels.length) {
        this.maxUnlockedLevel = this.currentLevelNum + 1;
      }
      this._persistProgress();
      this._syncGameClubVisibility();
      this.adapter.playSfx('win');
      this.adapter.vibrate('heavy');
      this.adapter.trackEvent({
        eventType: 'level_complete',
        level: this.currentLevelNum,
        durationMs: Date.now() - this.levelStartTs,
        score: this.movesLeft,
      });
    } else if (this.movesLeft <= 0 && !this.levelCleared) {
      this.outOfMoves = true;
      this._syncGameClubVisibility();
      this.adapter.playSfx('fail');
      this.adapter.trackEvent({
        eventType: 'level_fail',
        level: this.currentLevelNum,
        durationMs: Date.now() - this.levelStartTs,
      });
    } else {
      this._persistProgress();
    }
  }

  _pushUndo() {
    this.undoStack.push(
      this.ropes.map((r) => ({
        id: r.id,
        a: r.pinA.id,
        b: r.pinB.id,
        solved: r.solved,
      }))
    );
  }

  _findPinById(id) {
    if (this.extraPin && this.extraPin.id === id) return this.extraPin;
    return this.pins[id];
  }

  async _handleUndo() {
    if (this.undoStack.length === 0 || this.levelCleared) return;
    if (this.freeUndos > 0) {
      this.freeUndos--;
    } else {
      this.adapter.trackEvent({ eventType: 'ad_prompt_shown', level: this.currentLevelNum, button: 'undo' });
      const res = await this.adapter.showRewardedAd({
        title: '步数撤回 · 时光倒流',
        reason: '观看激励视频恢复 1 次精准撤回（H5 测试 2 秒模拟）',
      });
      if (!res?.rewarded) return;
      this.adapter.trackEvent({ eventType: 'ad_watched', level: this.currentLevelNum, button: 'undo' });
      this.adToast = { text: '📺 激励奖励：已恢复 1 次撤回', until: Date.now() + 2000 };
    }

    const prev = this.undoStack.pop();
    for (const r of this.ropes) {
      const snap = prev.find((s) => s.id === r.id);
      if (snap) {
        r.pinA = this._findPinById(snap.a);
        r.pinB = this._findPinById(snap.b);
        r.solved = snap.solved;
        r.fade = snap.solved ? 0 : 1;
      }
    }
    this.movesLeft = Math.min(this.maxMoves, this.movesLeft + 1);
    this.outOfMoves = false;
    this._syncGameClubVisibility();
    this.adapter.playSfx('undo');
  }

  async _handleExtraHole() {
    const lockedPin = this.pins.find((p) => p.locked);
    if (!lockedPin && this.extraPin.visible) return;
    this.adapter.trackEvent({ eventType: 'ad_prompt_shown', level: this.currentLevelNum, button: 'extra_hole' });
    const res = await this.adapter.showRewardedAd({
      title: lockedPin ? '破锁开孔 · 直通中心' : '开启底部急救孔',
      reason: '解锁 1 个高价值空位，瞬间打破死结僵局！',
    });
    if (!res?.rewarded) return;
    this.adapter.trackEvent({ eventType: 'ad_watched', level: this.currentLevelNum, button: 'extra_hole' });

    if (lockedPin) {
      lockedPin.locked = false;
      this.effects.spawnBurst(lockedPin.x, lockedPin.y, '#F59E0B', 24);
      this.effects.spawnShockwave(lockedPin.x, lockedPin.y, '#FDE68A', 46);
      this.adToast = { text: '📺 中央铁锁已提前砸开！', until: Date.now() + 2200 };
    } else if (!this.extraPin.visible) {
      this.extraPin.visible = true;
      this.effects.spawnBurst(this.extraPin.x, this.extraPin.y, '#F59E0B', 24);
      this.effects.spawnShockwave(this.extraPin.x, this.extraPin.y, '#FDE68A', 46);
      this.adToast = { text: '📺 底部金色备用孔已开启！', until: Date.now() + 2200 };
    }
    this.adapter.playSfx('unlock');
  }

  async _handleScissorTrigger() {
    if (this.levelCleared || this.outOfMoves) return;
    if (this.scissorMode) {
      this.scissorMode = false;
      this.adapter.playSfx('tap');
      return;
    }
    this.adapter.trackEvent({ eventType: 'ad_prompt_shown', level: this.currentLevelNum, button: 'scissor' });
    const res = await this.adapter.showRewardedAd({
      title: '神剪刀激活 · 隔空断绳',
      reason: '激活后点击盘面上任意一根缠绕绳即可直接剪断清场！',
    });
    if (!res?.rewarded) return;
    this.adapter.trackEvent({ eventType: 'ad_watched', level: this.currentLevelNum, button: 'scissor' });
    this.scissorMode = true;
    this.adToast = { text: '✂️ 神剪刀已激活，请点击任意绳子！', until: Date.now() + 2200 };
  }

  async _handleReviveMoves() {
    this.adapter.trackEvent({ eventType: 'ad_prompt_shown', level: this.currentLevelNum, button: 'revive_4moves' });
    const res = await this.adapter.showRewardedAd({
      title: '步数救援 · +4 步继续破局',
      reason: '只差一点就能全部解开！补充 +4 步完成挑战',
    });
    if (!res?.rewarded) return;
    this.adapter.trackEvent({ eventType: 'ad_watched', level: this.currentLevelNum, button: 'revive_4moves' });
    this.movesLeft += 4;
    this.outOfMoves = false;
    this._syncGameClubVisibility();
    this.adToast = { text: '📺 已补充 +4 步，一鼓作气解完！', until: Date.now() + 2200 };
    this.adapter.playSfx('unlock');
  }

  onDown(pt) {
    // 1. Level Selector Overlay clicks
    if (this.levelSelectOpen) {
      // Close button / backdrop outside modal
      if (pt.x < 24 || pt.x > W - 24 || pt.y < 110 || pt.y > 570 || (pt.x >= W - 64 && pt.y <= 156)) {
        this.levelSelectOpen = false;
        this._syncGameClubVisibility();
        this.adapter.playSfx('tap');
        return;
      }
      // Page switcher tabs (1-15 / 16-30)
      if (pt.y >= 162 && pt.y <= 194) {
        if (pt.x >= 44 && pt.x <= 174) {
          this.levelPage = 0;
          this.adapter.playSfx('tap');
          return;
        }
        if (pt.x >= 186 && pt.x <= 316) {
          this.levelPage = 1;
          this.adapter.playSfx('tap');
          return;
        }
      }
      // 3 cols x 5 rows grid cells
      const startLv = this.levelPage * 15 + 1;
      for (let idx = 0; idx < 15; idx++) {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const cx = 42 + col * 94;
        const cy = 208 + row * 68;
        if (pt.x >= cx && pt.x <= cx + 88 && pt.y >= cy && pt.y <= cy + 58) {
          const targetLv = startLv + idx;
          if (targetLv <= this.levels.length) {
            this.adapter.playSfx('tap');
            this.loadLevel(targetLv);
          }
          return;
        }
      }
      return;
    }

    // 2. Victory Modal
    if (this.levelCleared) {
      // Primary Next Level / Replay Lv1
      if (pt.x >= 56 && pt.x <= W - 56 && pt.y >= 344 && pt.y <= 388) {
        this.adapter.playSfx('tap');
        const nextLv = this.currentLevelNum < this.levels.length ? this.currentLevelNum + 1 : 1;
        this.loadLevel(nextLv);
        return;
      }
      // Share to Friend on Victory
      if (pt.x >= 56 && pt.x <= W - 56 && pt.y >= 398 && pt.y <= 436) {
        this.adapter.trackEvent({ eventType: 'click', button: 'share_victory', level: this.currentLevelNum });
        this.adapter.shareToFriend(this.getSharePayload());
        return;
      }
      return;
    }

    // 3. Out-Of-Moves Rescue Modal
    if (this.outOfMoves) {
      if (pt.x >= 58 && pt.x <= W - 58 && pt.y >= 332 && pt.y <= 376) {
        this._handleReviveMoves();
        return;
      }
      if (pt.x >= 58 && pt.x <= W - 58 && pt.y >= 386 && pt.y <= 424) {
        this.loadLevel(this.currentLevelNum);
        return;
      }
      if (pt.x >= 58 && pt.x <= W - 58 && pt.y >= 432 && pt.y <= 466) {
        this.adapter.trackEvent({ eventType: 'click', button: 'share_help', level: this.currentLevelNum });
        this.adapter.shareToFriend(this.getSharePayload());
        return;
      }
      return;
    }

    // 4. Top Bar Icons
    if (pt.y >= 14 && pt.y <= 44) {
      if (pt.x >= 18 && pt.x <= 48) {
        this.adapter.playSfx('tap');
        this.loadLevel(this.currentLevelNum);
        return;
      }
      if (pt.x >= 54 && pt.x <= 84) {
        this.soundOn = !this.soundOn;
        this.adapter.sfx.muted = !this.soundOn;
        if (this.soundOn) this.adapter.playSfx('tap');
        return;
      }
      if (pt.x >= 176 && pt.x <= 206) {
        this.themeMode = this.themeMode === 'dark' ? 'wood' : 'dark';
        this._persistProgress();
        this.adapter.playSfx('tap');
        return;
      }
    }

    // 5. Level Selector Pill (Row 2 left)
    if (pt.x >= 18 && pt.x <= 152 && pt.y >= 54 && pt.y <= 86) {
      this.levelSelectOpen = true;
      this.levelPage = this.currentLevelNum > 15 ? 1 : 0;
      this._syncGameClubVisibility();
      this.adapter.playSfx('tap');
      return;
    }

    // 6. Bottom Power-Ups Dock
    const dockY = VIEWPORT.dockY;
    if (pt.y >= dockY && pt.y <= dockY + 76) {
      if (pt.x >= 24 && pt.x <= 120) {
        this._handleUndo();
        return;
      }
      if (pt.x >= 132 && pt.x <= 228) {
        this._handleScissorTrigger();
        return;
      }
      if (pt.x >= 240 && pt.x <= 336) {
        this._handleExtraHole();
        return;
      }
    }

    // 7. Bottom Social Bar: Share to Friend & Game Club
    if (pt.y >= SHARE_BTN_RECT.y && pt.y <= SHARE_BTN_RECT.y + SHARE_BTN_RECT.h) {
      if (pt.x >= SHARE_BTN_RECT.x && pt.x <= SHARE_BTN_RECT.x + SHARE_BTN_RECT.w) {
        this.adapter.trackEvent({ eventType: 'click', button: 'share_friend', level: this.currentLevelNum });
        this.adapter.shareToFriend(this.getSharePayload());
        return;
      }
      if (pt.x >= GAME_CLUB_RECT.x && pt.x <= GAME_CLUB_RECT.x + GAME_CLUB_RECT.w) {
        this.adapter.trackEvent({ eventType: 'click', button: 'game_club', level: this.currentLevelNum });
        this.adapter.openGameClubFallback(this.getSharePayload());
        return;
      }
    }

    // 8. Scissor Target Tap
    if (this.scissorMode) {
      let hitRope = null;
      let minD = 18;
      for (const r of this.ropes) {
        if (r.solved) continue;
        const d = pointToSegDist(pt.x, pt.y, r.pinA, r.pinB);
        if (d < minD) {
          minD = d;
          hitRope = r;
        }
      }
      if (hitRope) {
        this._pushUndo();
        hitRope.solved = true;
        this.scissorMode = false;
        const mx = (hitRope.pinA.x + hitRope.pinB.x) / 2;
        const my = (hitRope.pinA.y + hitRope.pinB.y) / 2;
        this.effects.spawnBurst(mx, my, hitRope.color, 28);
        this.effects.spawnShockwave(mx, my, '#FFFFFF', 54);
        this.effects.shake(6);
        this.effects.addFloater(mx, my - 10, `✂️ ${hitRope.name} 已剪断！`, '#FDE68A');
        this.adapter.playSfx('scissor');
        this.adapter.vibrate('heavy');

        const lockedPin = this.pins.find((p) => p.locked);
        if (hitRope.isKey && lockedPin) {
          lockedPin.locked = false;
          this.effects.spawnBurst(lockedPin.x, lockedPin.y, '#F59E0B', 26);
          this.effects.addFloater(lockedPin.x, lockedPin.y - 16, '🔓 锁孔已开启', '#FDE68A');
        }
        this._resolvePoppedRopes();
      }
      return;
    }

    // 9. Rope Endpoint Peg Drag
    let best = null;
    let bestDist = 24;
    for (const r of this.ropes) {
      if (r.solved) continue;
      for (const endKey of ['a', 'b']) {
        const pin = endKey === 'a' ? r.pinA : r.pinB;
        const d = Math.hypot(pt.x - pin.x, pt.y - pin.y);
        if (d < bestDist) {
          bestDist = d;
          best = { rope: r, endKey, origPin: pin };
        }
      }
    }
    if (best) {
      this.dragState = {
        rope: best.rope,
        endKey: best.endKey,
        origPin: best.origPin,
        x: pt.x,
        y: pt.y - 16,
        hoveredPin: null,
      };
      this.adapter.playSfx('tap');
    }
  }

  onMove(pt) {
    if (!this.dragState) return;
    const liftY = pt.y - 16;
    let hovered = null;
    let minD = 26;
    for (const pin of this._allVisiblePins()) {
      if (!this._isPinAvailable(pin, this.dragState.rope, this.dragState.endKey)) continue;
      const d = Math.hypot(pt.x - pin.x, liftY - pin.y);
      if (d < minD) {
        minD = d;
        hovered = pin;
      }
    }
    this.dragState.hoveredPin = hovered;
    this.dragState.x = hovered ? hovered.x : Math.max(30, Math.min(W - 30, pt.x));
    this.dragState.y = hovered ? hovered.y : Math.max(132, Math.min(460, liftY));
  }

  onUp() {
    if (!this.dragState) return;
    const { rope, endKey, origPin, hoveredPin } = this.dragState;
    this.dragState = null;

    if (hoveredPin && hoveredPin !== origPin) {
      this._pushUndo();
      if (endKey === 'a') rope.pinA = hoveredPin;
      else rope.pinB = hoveredPin;
      this.movesLeft--;
      this.adapter.playSfx('place');
      this.effects.spawnBurst(hoveredPin.x, hoveredPin.y, rope.color, 10);
      this._resolvePoppedRopes();
    }
  }

  step() {
    for (const r of this.ropes) {
      const pA = this._getEndpointCoords(r, 'a');
      const pB = this._getEndpointCoords(r, 'b');
      const dist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
      const restLen = Math.max(dist * 1.02, 76) / SEGMENTS;

      for (let i = 1; i < r.nodes.length - 1; i++) {
        const n = r.nodes[i];
        const vx = (n.x - n.ox) * 0.82;
        const vy = (n.y - n.oy) * 0.82;
        n.ox = n.x;
        n.oy = n.y;
        n.x += vx;
        n.y += vy + (r.solved ? 0 : 0.3);
      }

      for (let iter = 0; iter < 6; iter++) {
        r.nodes[0].x = pA.x;
        r.nodes[0].y = pA.y;
        r.nodes[SEGMENTS].x = pB.x;
        r.nodes[SEGMENTS].y = pB.y;
        for (let i = 0; i < SEGMENTS; i++) {
          const n1 = r.nodes[i];
          const n2 = r.nodes[i + 1];
          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const diff = (d - restLen) / d;
          if (i > 0) {
            n1.x += dx * diff * 0.5;
            n1.y += dy * diff * 0.5;
          }
          if (i + 1 < SEGMENTS) {
            n2.x -= dx * diff * 0.5;
            n2.y -= dy * diff * 0.5;
          }
        }
      }

      if (r.solved && r.fade > 0) {
        r.fade = Math.max(0, r.fade - 0.068);
      }
    }

    this.effects.step();
  }

  _drawLayoutGuide(ctx, T) {
    const g = this.levelSpec?.guide;
    if (!g) return;
    ctx.save();
    ctx.strokeStyle = T.guideStroke;
    ctx.lineWidth = 2;
    if (g.type === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(CX, CY - 8, g.rx, g.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (g.type === 'poly' && Array.isArray(g.pts)) {
      ctx.beginPath();
      g.pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y - 8);
        else ctx.lineTo(pt.x, pt.y - 8);
      });
      ctx.closePath();
      ctx.stroke();
    } else if (g.type === 'dual_ellipse') {
      ctx.beginPath();
      ctx.ellipse(CX - g.dx, CY - 8, g.rx, g.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(CX + g.dx, CY - 8, g.rx, g.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (g.type === 'cat_paw') {
      ctx.beginPath();
      ctx.ellipse(CX, CY + 24, 96, 84, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (g.type === 'gourd') {
      ctx.beginPath();
      ctx.ellipse(CX, 206, 78, 56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(CX, 376, 108, 74, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (g.type === 'clover') {
      [
        { x: 108, y: 214 },
        { x: 252, y: 214 },
        { x: 108, y: 382 },
        { x: 252, y: 382 },
      ].forEach((c) => {
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, 62, 54, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  render(ctx) {
    const now = Date.now();
    const T = THEMES[this.themeMode] || THEMES.dark;
    const { total: crossTotal } = this._countCrossings();
    const totalRopes = this.ropes.length;
    const remainingRopes = this.ropes.filter((r) => !r.solved).length;

    // Fill outer letterbox background seamlessly on tall devices
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = T.bgTop;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();

    ctx.save();
    if (this.effects.shakeAmt > 0) {
      ctx.translate((Math.random() - 0.5) * this.effects.shakeAmt, (Math.random() - 0.5) * this.effects.shakeAmt);
    }

    // 9:16 Main Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, T.bgTop);
    bgGrad.addColorStop(1, T.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // --- TOP HUD ROW 1 ---
    // WeChat Capsule safe indicator
    ctx.save();
    ctx.fillStyle = T.capsuleBg;
    drawRoundedRect(ctx, W - 96, 14, 82, 26, 13);
    ctx.fill();
    ctx.fillStyle = T.capsuleText;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('微信胶囊区', W - 55, 31);
    ctx.restore();

    // Controls: Reset, Sound, Theme
    [
      { x: 18, y: 14, label: '↻' },
      { x: 54, y: 14, label: this.soundOn ? '🔊' : '🔇' },
      { x: 176, y: 14, label: this.themeMode === 'dark' ? '🌙' : '☀️' },
    ].forEach((b) => {
      ctx.save();
      ctx.fillStyle = T.btnBg;
      ctx.strokeStyle = T.btnBorder;
      drawRoundedRect(ctx, b.x, b.y, 30, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = T.btnText;
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x + 15, b.y + 16);
      ctx.restore();
    });

    // Thread Currency Pill
    ctx.save();
    ctx.fillStyle = T.goldBg;
    ctx.strokeStyle = T.goldBorder;
    drawRoundedRect(ctx, 92, 14, 78, 30, 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = T.goldText;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🧶 ${this.threadsCurrency}`, 131, 30);
    ctx.restore();

    // --- TOP HUD ROW 2: Level Pill (Clickable Selector) + Dual-Pressure Counter ---
    ctx.save();
    ctx.fillStyle = T.pillBg;
    ctx.strokeStyle = T.pillBorder;
    drawRoundedRect(ctx, 18, 54, 134, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = T.pillText;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`第 ${this.currentLevelNum} 关 · ${this.levelSpec?.name || ''} ▾`, 85, 71);
    ctx.restore();

    const lowMoves = this.movesLeft <= 3 && !this.levelCleared;
    const pulseDanger = lowMoves ? 0.65 + 0.35 * Math.sin(now * 0.01) : 1;
    ctx.save();
    ctx.globalAlpha = pulseDanger;
    ctx.fillStyle = lowMoves ? 'rgba(239, 68, 68, 0.24)' : T.safeBg;
    ctx.strokeStyle = lowMoves ? '#EF4444' : T.safeBorder;
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 160, 54, 182, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = lowMoves ? '#FCA5A5' : T.safeText;
    ctx.font = 'bold 12.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`剩余 ${this.movesLeft} 步  |  交叉 ${crossTotal} 处`, 251, 71);
    ctx.restore();

    // Subtitle
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '11px sans-serif';
    if (this.scissorMode) {
      ctx.fillStyle = '#F59E0B';
      ctx.fillText('✂️ 剪刀已就绪：点击任意一根绳子直接剪断！', W / 2, 102);
    } else {
      ctx.fillStyle = T.subText;
      const hintTxt = this.levelSpec?.hint || '';
      ctx.fillText(
        `已解 ${totalRopes - remainingRopes}/${totalRopes} 根 · ${hintTxt.slice(0, 24)}`,
        W / 2,
        102
      );
    }
    ctx.restore();

    // --- MIDDLE ARENA CARD ---
    ctx.save();
    ctx.shadowColor = T.boardShadow;
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = T.boardFill;
    drawRoundedRect(ctx, VIEWPORT.boardX, VIEWPORT.boardY - 4, VIEWPORT.boardW, 348, 26);
    ctx.fill();
    ctx.restore();

    this._drawLayoutGuide(ctx, T);

    // Draw Sockets
    for (const pin of this._allVisiblePins()) {
      const isHovered = this.dragState && this.dragState.hoveredPin === pin;
      const isAvail = this._isPinAvailable(pin, this.dragState?.rope, this.dragState?.endKey);
      ctx.save();

      if (this.dragState && isAvail) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, isHovered ? 22 : 17 + pulse * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = isHovered ? 'rgba(245, 158, 11, 0.38)' : 'rgba(16, 185, 129, 0.18)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(pin.x, pin.y, pin.locked ? 16 : 13, 0, Math.PI * 2);
      ctx.fillStyle = pin.locked ? T.pinLockFill : pin.extra ? '#422006' : T.pinFill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pin.locked ? '#F59E0B' : isHovered ? '#F59E0B' : T.pinBorder;
      ctx.stroke();

      if (pin.locked) {
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔒', pin.x, pin.y + 1);
      } else {
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = pin.extra ? '#F59E0B' : T.pinInner;
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw Ropes sorted by Z-order
    const sortedRopes = [...this.ropes].sort((a, b) => {
      const az = this.dragState && this.dragState.rope === a ? 99 : a.z;
      const bz = this.dragState && this.dragState.rope === b ? 99 : b.z;
      return az - bz;
    });

    for (const r of sortedRopes) {
      if (r.fade <= 0) continue;
      const isScissorTarget = this.scissorMode && !r.solved;
      const shadowNodes = r.nodes.map((n) => ({ x: n.x + 2.5, y: n.y + 6 }));
      drawRopeCurve(ctx, shadowNodes, 12, 'rgba(0,0,0,0.44)', r.fade);
      drawRopeCurve(ctx, r.nodes, 11, isScissorTarget ? '#FFFFFF' : r.dark, r.fade);
      drawRopeCurve(ctx, r.nodes, 7.6, r.color, r.fade);

      const hlNodes = r.nodes.map((n) => ({ x: n.x - 0.7, y: n.y - 1.4 }));
      drawRopeCurve(ctx, hlNodes, 2.2, r.highlight, r.fade * 0.8);

      if (r.isKey && !r.solved) {
        const mid = r.nodes[Math.floor(SEGMENTS / 2)];
        ctx.save();
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mid.x, mid.y, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '10.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔑', mid.x, mid.y + 1);
        ctx.restore();
      }

      ['a', 'b'].forEach((endKey) => {
        const pos = this._getEndpointCoords(r, endKey);
        const isBeingDragged = this.dragState && this.dragState.rope === r && this.dragState.endKey === endKey;
        ctx.save();
        ctx.globalAlpha = r.fade;
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = isBeingDragged ? 12 : 5;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, isBeingDragged ? 13 : 9.8, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();
      });
    }

    this.effects.draw(ctx);

    // --- BOTTOM POWER-UPS DOCK (Level30 UI Design) ---
    const dockY = VIEWPORT.dockY;
    const lockedPin = this.pins.find((p) => p.locked);
    const canAddHole = Boolean(lockedPin) || !this.extraPin.visible;
    const tools = [
      {
        x: 24,
        icon: '↩️',
        label: '撤回',
        sub: this.freeUndos > 0 ? `免费×${this.freeUndos}` : '📺 看广恢复',
        active: this.undoStack.length > 0 && !this.levelCleared,
        badgeAd: this.freeUndos === 0,
      },
      {
        x: 132,
        icon: '✂️',
        label: this.scissorMode ? '点选绳子' : '神剪刀',
        sub: this.scissorMode ? '点击取消' : '📺 剪断1根',
        active: !this.levelCleared && !this.outOfMoves,
        highlight: this.scissorMode,
        badgeAd: !this.scissorMode,
      },
      {
        x: 240,
        icon: '➕',
        label: lockedPin ? '解锁中孔' : '加备用孔',
        sub: canAddHole ? '📺 立即开启' : '已开启',
        active: canAddHole && !this.levelCleared && !this.outOfMoves,
        badgeAd: canAddHole,
      },
    ];

    tools.forEach((t) => {
      ctx.save();
      ctx.globalAlpha = t.active ? 1 : 0.45;
      ctx.fillStyle = t.highlight ? 'rgba(245, 158, 11, 0.24)' : T.toolBg;
      ctx.strokeStyle = t.highlight ? '#F59E0B' : T.toolBorder;
      ctx.lineWidth = t.highlight ? 2 : 1.5;
      drawRoundedRect(ctx, t.x, dockY - 24, 96, 76, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.icon, t.x + 48, dockY + 3);

      ctx.fillStyle = T.toolText;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(t.label, t.x + 48, dockY + 24);

      ctx.fillStyle = t.badgeAd ? '#F59E0B' : '#10B981';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(t.sub, t.x + 48, dockY + 41);
      ctx.restore();
    });

    // --- BOTTOM SOCIAL BAR: Share to Friend & Game Club ---
    [
      { rect: SHARE_BTN_RECT, text: '📤 分享给朋友', border: 'rgba(16, 185, 129, 0.45)', bg: T.safeBg, fg: T.safeText },
      { rect: GAME_CLUB_RECT, text: '💬 微信游戏圈', border: 'rgba(56, 189, 248, 0.45)', bg: T.pillBg, fg: T.pillText },
    ].forEach((sb) => {
      ctx.save();
      ctx.fillStyle = sb.bg;
      ctx.strokeStyle = sb.border;
      ctx.lineWidth = 1.4;
      drawRoundedRect(ctx, sb.rect.x, sb.rect.y, sb.rect.w, sb.rect.h, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sb.fg;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sb.text, sb.rect.x + sb.rect.w / 2, sb.rect.y + sb.rect.h / 2 + 1);
      ctx.restore();
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '10.5px sans-serif';
    ctx.fillStyle = T.tipText;
    ctx.fillText(`第 ${this.currentLevelNum}/30 关 · 每关不同空穴阵型，难度层层递进`, W / 2, 628);
    ctx.restore();

    // --- LEVEL SELECTOR OVERLAY (1..30) ---
    if (this.levelSelectOpen) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = T.modalBg;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, 24, 110, W - 48, 460, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = T.modalTitle;
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('选择关卡（共 30 关不同阵型）', 42, 142);

      ctx.fillStyle = T.secBtnBg;
      drawRoundedRect(ctx, W - 64, 122, 28, 28, 14);
      ctx.fill();
      ctx.fillStyle = T.modalTitle;
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✕', W - 50, 140);

      // Page Tabs
      [
        { idx: 0, x: 44, label: '第 1 - 15 关' },
        { idx: 1, x: 186, label: '第 16 - 30 关' },
      ].forEach((tab) => {
        const active = this.levelPage === tab.idx;
        ctx.fillStyle = active ? '#10B981' : T.secBtnBg;
        drawRoundedRect(ctx, tab.x, 162, 130, 32, 14);
        ctx.fill();
        ctx.fillStyle = active ? '#FFFFFF' : T.modalSub;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tab.label, tab.x + 65, 182);
      });

      const startLv = this.levelPage * 15 + 1;
      for (let i = 0; i < 15; i++) {
        const lv = startLv + i;
        if (lv > this.levels.length) break;
        const lvObj = this.levels[lv - 1];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const cx = 42 + col * 94;
        const cy = 208 + row * 68;
        const isCurrent = lv === this.currentLevelNum;
        const isCleared = this.clearedSet.has(lv);

        ctx.fillStyle = isCurrent
          ? 'rgba(245, 158, 11, 0.22)'
          : isCleared
            ? 'rgba(16, 185, 129, 0.16)'
            : T.secBtnBg;
        ctx.strokeStyle = isCurrent ? '#F59E0B' : isCleared ? '#10B981' : 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 1.4;
        drawRoundedRect(ctx, cx, cy, 88, 58, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isCurrent ? '#FDE68A' : T.modalTitle;
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${isCleared ? '✓ ' : ''}Lv.${lv}`, cx + 44, cy + 23);

        ctx.fillStyle = T.modalSub;
        ctx.font = '10px sans-serif';
        ctx.fillText(lvObj.name, cx + 44, cy + 43);
      }
      ctx.restore();
    }

    // --- OUT-OF-MOVES MODAL ---
    if (this.outOfMoves && !this.levelCleared) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.74)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = T.modalBg;
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 40, 204, W - 80, 276, 24);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '32px sans-serif';
      ctx.fillText('💥', W / 2, 248);

      ctx.fillStyle = T.modalTitle;
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText('步数用尽，就差一步！', W / 2, 286);

      ctx.fillStyle = T.modalSub;
      ctx.font = '13px sans-serif';
      ctx.fillText(`第 ${this.currentLevelNum} 关仅剩 ${remainingRopes} 根绳（${crossTotal} 处交叉）`, W / 2, 312);

      ctx.fillStyle = '#F59E0B';
      drawRoundedRect(ctx, 58, 332, W - 116, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('📺 +4 步继续破局', W / 2, 355);

      ctx.fillStyle = T.secBtnBg;
      drawRoundedRect(ctx, 58, 386, W - 116, 38, 19);
      ctx.fill();
      ctx.fillStyle = T.secBtnText;
      ctx.font = '13px sans-serif';
      ctx.fillText(`↻ 重新挑战第 ${this.currentLevelNum} 关`, W / 2, 406);

      ctx.fillStyle = T.safeBg;
      ctx.strokeStyle = T.safeBorder;
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, 58, 432, W - 116, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = T.safeText;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('📤 分享向朋友求助', W / 2, 450);
      ctx.restore();
    }

    // --- VICTORY MODAL ---
    if (this.levelCleared) {
      const isFinal = this.currentLevelNum >= this.levels.length;
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.74)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = T.modalBg;
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 40, 208, W - 80, 246, 24);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '34px sans-serif';
      ctx.fillText(isFinal ? '👑' : '🏆', W / 2, 250);

      ctx.fillStyle = T.modalTitle;
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(
        isFinal ? '30 关全制霸 · 解结大师！' : `第 ${this.currentLevelNum} 关 · 绝境解结！`,
        W / 2,
        290
      );

      ctx.fillStyle = '#10B981';
      ctx.font = '13px sans-serif';
      ctx.fillText(`剩余 ${this.movesLeft} 步通关 · +50 🧶 灵丝`, W / 2, 318);

      ctx.fillStyle = '#10B981';
      drawRoundedRect(ctx, 56, 344, W - 112, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(isFinal ? '重温第 1 关 ↻' : `进入第 ${this.currentLevelNum + 1} 关 ➔`, W / 2, 367);

      ctx.fillStyle = T.secBtnBg;
      drawRoundedRect(ctx, 56, 398, W - 112, 38, 19);
      ctx.fill();
      ctx.fillStyle = T.goldText;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('📤 分享战绩给朋友', W / 2, 418);
      ctx.restore();
    }

    // --- TOAST ---
    if (this.adToast && now < this.adToast.until) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#F59E0B';
      drawRoundedRect(ctx, 44, 442, W - 88, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.adToast.text, W / 2, 463);
      ctx.restore();
    }

    ctx.restore();
  }
}
