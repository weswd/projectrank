import { COLORS, FONT_FAMILY, LOGICAL_WIDTH, ZONES, ESSENCES, resolveEssence } from '../core/Tokens.js';
import { drawButton, drawHandPointer, drawMicroBadge, drawPanel, hitTest, roundRectPath } from '../core/CanvasUI.js';

export class AlchemySortGame {
  constructor({ adapter, juice, onProgressUpdate, onSuggestFeedback }) {
    this.id = 'alchemy-sort';
    this.title = '废灵根淬丹录';
    this.adapter = adapter;
    this.juice = juice;
    this.onProgressUpdate = onProgressUpdate || (() => {});
    this.onSuggestFeedback = onSuggestFeedback || (() => {});

    this.levelsData = null;
    this.essencesById = {};
    this.currentLevelIndex = 0; // 0-based -> Lv1
    this.spiritStones = this.adapter.getStorage('mc_alchemy_stones', 0);
    this.highestLevel = this.adapter.getStorage('mc_alchemy_best', 1);

    // Live level state
    this.level = null;
    this.vials = [];
    this.capacity = 4;
    this.selectedVial = -1;
    this.history = [];
    this.moves = 0;
    this.undoCharges = 3;
    this.heat = 0; // 0..100
    this.purityCombo = 0;
    this.sealedVials = new Set();
    this.extraVialAdded = false;
    this.usedAd = false;

    this.time = 0;
    this.levelStartMs = Date.now();
    this.idleHintTimer = 0;
    this.firstMoveDone = false;

    // Liquid pour animation
    this.pourAnim = null; // { from, to, color, glyph, count, progress, duration }
    this.cauldronBeam = null; // { x, y, color, life, maxLife }
    this.lightningTimer = 0;

    // State machine: 'playing' | 'pain_point' | 'won'
    this.state = 'playing';
    this.failReason = '';
    this.adBusy = false;

    // Interactive hitboxes
    this.vialRects = [];
    this.btnUndo = null;
    this.btnExtraVial = null;
    this.btnRestart = null;
    this.btnLevelPrev = null;
    this.btnLevelNext = null;
    this.btnSheetPrimary = null;
    this.btnSheetSecondary = null;
  }

  async init() {
    this.levelsData = await this.adapter.loadJson('levels/alchemy-levels.json');
    if (Array.isArray(this.levelsData?.essencesMeta)) {
      for (const meta of this.levelsData.essencesMeta) {
        this.essencesById[meta.id] = {
          id: meta.id,
          name: meta.name,
          hex: meta.color,
          light: meta.glow || meta.color,
          glyph: meta.element || '灵',
        };
      }
    }
    const savedLv = this.adapter.getStorage('mc_alchemy_level', 1);
    const idx = Math.max(0, Math.min((this.levelsData?.levels?.length || 1) - 1, savedLv - 1));
    this.loadLevel(idx);
  }

  _getEssence(id) {
    if (this.essencesById[id]) return this.essencesById[id];
    const fallback = resolveEssence(id);
    return {
      id,
      name: fallback.name,
      hex: fallback.hex,
      light: fallback.light,
      glyph: fallback.glyph,
    };
  }

  loadLevel(index) {
    const levels = this.levelsData?.levels || [];
    const safeIdx = Math.max(0, Math.min(levels.length - 1, index));
    this.currentLevelIndex = safeIdx;
    this.level = levels[safeIdx];
    this.capacity = this.level.capacity || 4;
    this.vials = (this.level.vials || []).map((v) => [...v]);
    this.selectedVial = -1;
    this.history = [];
    this.moves = 0;
    this.undoCharges = this.level.level <= 2 ? 3 : 2;
    this.heat = 12;
    this.purityCombo = 0;
    this.sealedVials = new Set();
    this.extraVialAdded = false;
    this.usedAd = false;
    this.state = 'playing';
    this.failReason = '';
    this.pourAnim = null;
    this.cauldronBeam = null;
    this.lightningTimer = 0;
    this.idleHintTimer = 0;
    this.firstMoveDone = false;
    this.levelStartMs = Date.now();
    this.juice.clear();

    this.adapter.setStorage('mc_alchemy_level', this.level.level);
    this._syncSealed();
    this._notifyHud();

    this.adapter.trackEvent({
      eventType: 'level_start',
      game: this.id,
      level: this.level.level,
    });
  }

  _notifyHud() {
    this.onProgressUpdate({
      game: this.id,
      level: this.level?.level || 1,
      realm: this.level?.realm || '炼气一层',
      stones: this.spiritStones,
    });
  }

  _isVialPureComplete(vial) {
    if (vial.length !== this.capacity) return false;
    const first = vial[0];
    return vial.every((e) => e === first);
  }

  _syncSealed() {
    this.sealedVials.clear();
    for (let i = 0; i < this.vials.length; i++) {
      if (this._isVialPureComplete(this.vials[i])) {
        this.sealedVials.add(i);
      }
    }
  }

  _canPour(fromIdx, toIdx) {
    if (fromIdx === toIdx) return false;
    const src = this.vials[fromIdx];
    const dst = this.vials[toIdx];
    if (!src || !dst || src.length === 0) return false;
    if (this.sealedVials.has(fromIdx)) return false;
    if (dst.length >= this.capacity) return false;
    if (dst.length === 0) return true;
    return src[src.length - 1] === dst[dst.length - 1];
  }

  _countTopMatching(vial) {
    if (vial.length === 0) return 0;
    const top = vial[vial.length - 1];
    let count = 0;
    for (let i = vial.length - 1; i >= 0; i--) {
      if (vial[i] === top) count++;
      else break;
    }
    return count;
  }

  _hasAnyValidMove() {
    for (let i = 0; i < this.vials.length; i++) {
      if (this.vials[i].length === 0 || this.sealedVials.has(i)) continue;
      for (let j = 0; j < this.vials.length; j++) {
        if (this._canPour(i, j)) {
          // Avoid pointless moving full mono-color vial to empty vial
          const srcAllSame = this.vials[i].every((x) => x === this.vials[i][0]);
          if (srcAllSame && this.vials[j].length === 0) continue;
          return true;
        }
      }
    }
    return false;
  }

  _checkWin() {
    return this.vials.every((v) => v.length === 0 || this._isVialPureComplete(v));
  }

  _performPour(fromIdx, toIdx) {
    const src = this.vials[fromIdx];
    const dst = this.vials[toIdx];
    const essenceId = src[src.length - 1];
    const matchCount = this._countTopMatching(src);
    const space = this.capacity - dst.length;
    const moveCount = Math.min(matchCount, space);
    if (moveCount <= 0) return;

    this.history.push({
      vials: this.vials.map((v) => [...v]),
      heat: this.heat,
      purityCombo: this.purityCombo,
    });

    const wasMatchingMerge = dst.length > 0;
    for (let k = 0; k < moveCount; k++) {
      dst.push(src.pop());
    }

    this.moves += 1;
    this.firstMoveDone = true;
    this.selectedVial = -1;

    // Cauldron Heat mechanics: merging cools more than dumping into empty
    const heatDelta = wasMatchingMerge ? 6 : 13;
    this.heat = Math.min(100, this.heat + heatDelta);

    const ess = this._getEssence(essenceId);
    const fromRect = this.vialRects[fromIdx];
    const toRect = this.vialRects[toIdx];

    if (fromRect && toRect) {
      this.pourAnim = {
        fromX: fromRect.x + fromRect.w / 2,
        fromY: fromRect.y + 8,
        toX: toRect.x + toRect.w / 2,
        toY: toRect.y + 12,
        color: ess.hex,
        progress: 0,
        duration: 0.22,
      };
      this.juice.spawnBurst(toRect.x + toRect.w / 2, toRect.y + 18, 10, ess.light, {
        minSpeed: 35,
        maxSpeed: 120,
        life: 0.26,
      });
    }

    this.adapter.playSfx('pour');
    this.adapter.vibrate('light');

    // Check if destination vial sealed!
    if (this._isVialPureComplete(dst)) {
      this.sealedVials.add(toIdx);
      this.purityCombo += 1;
      // Mechanical twist: sealing pure vial cools cauldron heat, grants +1 undo & bonus stones
      const pr = this.level?.purityReward || {};
      this.heat = Math.max(0, this.heat - (pr.heatCool ?? 35));
      this.undoCharges = Math.min(5, this.undoCharges + (pr.undoBonus ?? 1));
      if (pr.spiritStones) {
        this.spiritStones += pr.spiritStones;
        this.adapter.setStorage('mc_alchemy_stones', this.spiritStones);
        this._notifyHud();
      }
      this.adapter.playSfx('seal');
      this.adapter.vibrate('heavy');

      if (toRect) {
        this.juice.spawnBurst(toRect.x + toRect.w / 2, toRect.y + toRect.h * 0.45, 24, COLORS.amberCore, {
          minSpeed: 60,
          maxSpeed: 190,
          life: 0.42,
          size: 4,
        });
        this.juice.spawnRing(toRect.x + toRect.w / 2, toRect.y + toRect.h * 0.45, ess.hex, 64, 0.42);
        this.juice.spawnFloater(toRect.x + toRect.w / 2, toRect.y - 10, '淬纯成丹!', COLORS.amberCore, 18);
        this.cauldronBeam = {
          x: toRect.x + toRect.w / 2,
          y: toRect.y,
          color: ess.hex,
          life: 0.45,
          maxLife: 0.45,
        };
      }
      this.juice.triggerShake(2, 0.08);

      // Lv3 & tribulation climax: Sky Tribulation Lightning Strike!
      const isTribulation =
        this.level.twist === 'core_tribulation' ||
        this.level.level === 3 ||
        this.level.level === 5 ||
        this.level.level === 8 ||
        this.level.level % 10 === 0;
      if (isTribulation && this.sealedVials.size >= 2) {
        this._triggerTribulationLightning();
      }
    }

    if (this._checkWin()) {
      this._handleWin();
      return;
    }

    // Check pain point (heat overflow OR deadlock)
    if (this.heat >= 100 || !this._hasAnyValidMove()) {
      this.failReason = this.heat >= 100 ? 'cauldron_overheat' : 'deadlock';
      this._triggerPainPoint();
    }
  }

  _triggerTribulationLightning() {
    this.lightningTimer = 0.55;
    this.adapter.playSfx('thunder');
    this.juice.triggerShake(8, 0.24);
    this.juice.triggerFlash(COLORS.amberCore, 0.22);
    this.juice.spawnBurst(LOGICAL_WIDTH / 2, 265, 52, COLORS.amberPale, {
      minSpeed: 80,
      maxSpeed: 280,
      life: 0.58,
      size: 4.5,
      streak: true,
    });
    this.juice.spawnRing(LOGICAL_WIDTH / 2, 265, COLORS.crimsonTribulation, 110, 0.48);
    this.juice.spawnFloater(LOGICAL_WIDTH / 2, 220, '九霄雷淬!', COLORS.amberPale, 22, 0.9);
  }

  _triggerPainPoint() {
    if (!this.extraVialAdded) {
      this.state = 'pain_point';
      this.juice.dangerPulse = 1;
      this.juice.triggerShake(5, 0.16);
      this.adapter.playSfx('fail');
      this.adapter.trackEvent({
        eventType: 'ad_prompt_shown',
        game: this.id,
        level: this.level.level,
        adPlacement: this.level.adHookReason || this.failReason,
      });
    } else {
      // Even with extra vial, ran out of moves -> instant restart option
      this.state = 'pain_point';
      this.adapter.playSfx('fail');
      this.adapter.trackEvent({
        eventType: 'level_fail',
        game: this.id,
        level: this.level.level,
        moves: this.moves,
        won: false,
      });
    }
  }

  _handleWin() {
    this.state = 'won';
    this.juice.dangerPulse = 0;
    const reward = 15 + Math.min(25, this.level.level * 5);
    this.spiritStones += reward;
    this.highestLevel = Math.max(this.highestLevel, this.level.level + 1);
    this.adapter.setStorage('mc_alchemy_stones', this.spiritStones);
    this.adapter.setStorage('mc_alchemy_best', this.highestLevel);

    this.adapter.playSfx('win');
    this.adapter.vibrate('heavy');
    this.juice.spawnBurst(LOGICAL_WIDTH / 2, 280, 36, COLORS.amberCore, {
      minSpeed: 50,
      maxSpeed: 210,
      life: 0.55,
      gravity: -80,
    });
    this.juice.spawnFloater(LOGICAL_WIDTH / 2, 230, '丹成破境!', COLORS.amberPale, 22, 0.9);
    this._notifyHud();

    this.adapter.trackEvent({
      eventType: 'level_complete',
      game: this.id,
      level: this.level.level,
      durationMs: Date.now() - this.levelStartMs,
      moves: this.moves,
      won: true,
      assistedByAd: this.usedAd,
    });

    if (this.level.level === 3 || this.level.level === 10) {
      this.onSuggestFeedback(this.level.level);
    }
  }

  _undo() {
    if (this.state !== 'playing' || this.history.length === 0 || this.undoCharges <= 0) return;
    const prev = this.history.pop();
    this.vials = prev.vials;
    this.heat = prev.heat;
    this.purityCombo = prev.purityCombo;
    this.undoCharges -= 1;
    this.selectedVial = -1;
    this._syncSealed();
    this.adapter.playSfx('tap');
    this.adapter.trackEvent({
      eventType: 'click',
      game: this.id,
      level: this.level.level,
      button: 'alchemy_undo',
    });
  }

  async _activateExtraCauldronAd() {
    if (this.adBusy || this.extraVialAdded) return;
    this.adBusy = true;
    const adPlacement = this.level.adHookReason || 'extra_cauldron_vial';
    this.adapter.trackEvent({
      eventType: 'ad_prompt_shown',
      game: this.id,
      level: this.level.level,
      adPlacement,
    });

    const res = await this.adapter.showRewardedAd({
      title: '开辟备用丹炉',
      reason: '激活备用虚空丹炉 +1 并镇压丹炉灵压（2秒试炼）',
    });
    this.adBusy = false;

    if (res?.rewarded) {
      this.extraVialAdded = true;
      this.usedAd = true;
      this.vials.push([]);
      this.heat = Math.max(0, this.heat - 55);
      this.juice.dangerPulse = 0;
      this.state = 'playing';
      this.selectedVial = -1;
      this.adapter.playSfx('seal');
      this.juice.spawnRing(LOGICAL_WIDTH / 2, 620, COLORS.amberCore, 95, 0.45);
      this.juice.spawnFloater(LOGICAL_WIDTH / 2, 560, '备用丹炉 +1!', COLORS.amberPale, 20);
      this.adapter.trackEvent({
        eventType: 'ad_watched',
        game: this.id,
        level: this.level.level,
        adPlacement,
      });
    }
  }

  onPointerDown(pt) {
    if (this.adBusy) return;

    // Level jump pills in Top HUD (y: 66..94)
    if (hitTest(this.btnLevelPrev, pt) && this.currentLevelIndex > 0) {
      this.adapter.playSfx('tap');
      this.loadLevel(this.currentLevelIndex - 1);
      return;
    }
    if (hitTest(this.btnLevelNext, pt) && this.currentLevelIndex < (this.levelsData?.levels?.length || 1) - 1) {
      this.adapter.playSfx('tap');
      this.loadLevel(this.currentLevelIndex + 1);
      return;
    }
    if (hitTest(this.btnRestart, pt) || hitTest(this._btnResetBottom, pt)) {
      this.adapter.playSfx('tap');
      this.adapter.trackEvent({
        eventType: 'click',
        game: this.id,
        level: this.level.level,
        button: 'alchemy_restart',
      });
      this.loadLevel(this.currentLevelIndex);
      return;
    }

    if (this.state === 'won') {
      if (hitTest(this.btnSheetPrimary, pt)) {
        this.adapter.playSfx('tap');
        const nextIdx = (this.currentLevelIndex + 1) % this.levelsData.levels.length;
        this.loadLevel(nextIdx);
      } else if (hitTest(this.btnSheetSecondary, pt)) {
        this.adapter.playSfx('tap');
        this.loadLevel(this.currentLevelIndex);
      }
      return;
    }

    if (this.state === 'pain_point') {
      if (!this.extraVialAdded && hitTest(this.btnSheetPrimary, pt)) {
        this._activateExtraCauldronAd();
      } else if (hitTest(this.btnSheetSecondary, pt) || (this.extraVialAdded && hitTest(this.btnSheetPrimary, pt))) {
        this.adapter.trackEvent({
          eventType: 'level_fail',
          game: this.id,
          level: this.level.level,
          moves: this.moves,
          won: false,
        });
        this.loadLevel(this.currentLevelIndex);
      }
      return;
    }

    // Bottom utility buttons
    if (hitTest(this.btnUndo, pt)) {
      this._undo();
      return;
    }
    if (hitTest(this.btnExtraVial, pt) && !this.extraVialAdded) {
      this._activateExtraCauldronAd();
      return;
    }

    // Check vial taps
    for (let i = 0; i < this.vialRects.length; i++) {
      if (hitTest(this.vialRects[i], pt)) {
        this._onVialTap(i);
        return;
      }
    }

    this.selectedVial = -1;
  }

  onPointerMove(_pt) {}
  onPointerUp(_pt) {}

  _onVialTap(idx) {
    if (this.selectedVial === -1) {
      if (this.vials[idx].length === 0 || this.sealedVials.has(idx)) return;
      this.selectedVial = idx;
      this.adapter.playSfx('tap');
      return;
    }

    if (this.selectedVial === idx) {
      this.selectedVial = -1;
      this.adapter.playSfx('tap');
      return;
    }

    if (this._canPour(this.selectedVial, idx)) {
      this._performPour(this.selectedVial, idx);
    } else if (this.vials[idx].length > 0 && !this.sealedVials.has(idx)) {
      this.selectedVial = idx;
      this.adapter.playSfx('tap');
    } else {
      this.selectedVial = -1;
      this.adapter.playSfx('tap');
    }
  }

  update(dt) {
    this.time += dt;
    this.idleHintTimer += dt;
    if (this.pourAnim) {
      this.pourAnim.progress += dt / this.pourAnim.duration;
      if (this.pourAnim.progress >= 1) this.pourAnim = null;
    }
    if (this.cauldronBeam) {
      this.cauldronBeam.life -= dt;
      if (this.cauldronBeam.life <= 0) this.cauldronBeam = null;
    }
    if (this.lightningTimer > 0) {
      this.lightningTimer = Math.max(0, this.lightningTimer - dt);
    }
    if (this.state === 'playing') {
      this.juice.dangerPulse = this.heat >= 80 ? (0.4 + 0.4 * Math.sin(this.time * 6)) : 0;
    }
  }

  draw(ctx) {
    this._drawSubHud(ctx);
    this._drawCauldronStage(ctx);
    this._drawVialHotZone(ctx);
    if (this.state === 'pain_point') {
      this._drawPainPointSheet(ctx);
    } else if (this.state === 'won') {
      this._drawWinSheet(ctx);
    }
  }

  _drawSubHud(ctx) {
    // Row 2 inside Top 15% (y: 52..118)
    const y = 56;
    drawPanel(ctx, 12, y, LOGICAL_WIDTH - 24, 56, { radius: 12, fill: 'rgba(18, 26, 43, 0.9)' });

    // Realm badge
    ctx.save();
    roundRectPath(ctx, 20, y + 10, 92, 36, 9);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.strokeStyle = COLORS.borderJade;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.jadeBright;
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.level?.realm || '炼气一层', 66, y + 28);
    ctx.restore();

    // Level selector [< Lv.1/100 >]
    this.btnLevelPrev = { x: 120, y: y + 10, w: 30, h: 36 };
    this.btnLevelNext = { x: 228, y: y + 10, w: 30, h: 36 };
    drawButton(ctx, this.btnLevelPrev, '‹', { fontSize: 18, radius: 8 });
    drawButton(ctx, this.btnLevelNext, '›', { fontSize: 18, radius: 8 });

    ctx.save();
    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`第${this.level?.level || 1}关`, 189, y + 21);
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 10px ${FONT_FAMILY}`;
    ctx.fillText(`灵石 ${this.spiritStones}`, 189, y + 38);
    ctx.restore();

    // Instant Restart (↻)
    this.btnRestart = { x: LOGICAL_WIDTH - 64, y: y + 10, w: 44, h: 36 };
    drawButton(ctx, this.btnRestart, '↻', { fontSize: 18, radius: 9 });
  }

  _drawCauldronStage(ctx) {
    const sy = ZONES.STAGE_Y;
    const sh = ZONES.STAGE_H;

    // Atmospheric stage card
    drawPanel(ctx, 12, sy, LOGICAL_WIDTH - 24, sh - 8, {
      radius: 16,
      fill: 'rgba(11, 16, 27, 0.85)',
      stroke: this.heat >= 80 ? COLORS.borderCrimson : COLORS.borderJade,
    });

    // Title & Move Counter
    ctx.save();
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillText(this.level?.title || '淬灵丹房', 26, sy + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = this.moves <= (this.level?.parMoves || 99) ? COLORS.jadeBright : COLORS.amberCore;
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.fillText(`步数 ${this.moves}/${this.level?.parMoves || 8}`, LOGICAL_WIDTH - 26, sy + 24);
    ctx.restore();

    const cx = LOGICAL_WIDTH / 2;
    const cy = sy + 165;

    // Tribulation Storm Clouds on Lv3+ / core_tribulation
    const isStorm = this.level?.level >= 3 && (this.level.level === 3 || this.level.level % 5 === 0 || this.heat >= 70);
    if (isStorm) {
      ctx.save();
      const cloudAlpha = 0.25 + 0.1 * Math.sin(this.time * 2.5);
      ctx.fillStyle = `rgba(139, 92, 246, ${cloudAlpha})`;
      ctx.beginPath();
      ctx.ellipse(cx - 50, sy + 64, 65, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 42, sy + 60, 72, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rotating Daoist Formation Ring behind cauldron
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 0.45);
    ctx.strokeStyle = this.purityCombo > 0 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(16, 185, 129, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Cauldron Aura Glow
    const glowColor = this.heat >= 80
      ? 'rgba(239, 68, 68, 0.26)'
      : this.purityCombo > 0
        ? 'rgba(245, 158, 11, 0.24)'
        : 'rgba(16, 185, 129, 0.2)';
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 82);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(11, 16, 27, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fill();

    // Spirit Cauldron Body (Ink-Jade + Gold trim)
    const bob = Math.sin(this.time * 2.2) * 3;
    ctx.save();
    ctx.translate(cx, cy + bob);

    // Cauldron legs
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-34, 28, 10, 18);
    ctx.fillRect(24, 28, 10, 18);
    ctx.fillRect(-5, 32, 10, 16);

    // Main pot
    ctx.beginPath();
    ctx.ellipse(0, 8, 48, 34, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#121A2B';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.heat >= 80 ? COLORS.crimsonTribulation : (this.purityCombo > 0 ? COLORS.amberCore : COLORS.jadeSpirit);
    ctx.stroke();

    // Rim
    ctx.beginPath();
    ctx.ellipse(0, -18, 36, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1A253C';
    ctx.fill();
    ctx.stroke();

    // Core Rune inside cauldron
    ctx.fillStyle = this.heat >= 80 ? COLORS.crimsonTribulation : (this.purityCombo > 0 ? COLORS.amberPale : COLORS.jadeBright);
    ctx.font = `800 20px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.purityCombo > 0 ? `淬×${this.purityCombo}` : '丹炉', 0, 10);
    ctx.restore();

    // Upward beam when a pure vial seals
    if (this.cauldronBeam) {
      const t = this.cauldronBeam.life / this.cauldronBeam.maxLife;
      ctx.save();
      ctx.globalAlpha = t;
      ctx.strokeStyle = this.cauldronBeam.color;
      ctx.lineWidth = 5 * t;
      ctx.beginPath();
      ctx.moveTo(this.cauldronBeam.x, this.cauldronBeam.y);
      ctx.quadraticCurveTo(cx, cy + 50, cx, cy);
      ctx.stroke();
      ctx.restore();
    }

    // Sky Tribulation Lightning Bolt
    if (this.lightningTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.lightningTimer * 2);
      ctx.strokeStyle = COLORS.amberPale;
      ctx.shadowColor = COLORS.amberCore;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + 12, sy + 20);
      ctx.lineTo(cx - 18, sy + 72);
      ctx.lineTo(cx + 14, sy + 106);
      ctx.lineTo(cx - 6, cy - 10);
      ctx.stroke();
      ctx.restore();
    }

    // Cauldron Heat / Spirit Pressure Bar + Purity Progress
    const barW = 220;
    const barX = cx - barW / 2;
    const barY = sy + 258;
    ctx.save();
    roundRectPath(ctx, barX, barY, barW, 12, 6);
    ctx.fillStyle = '#1A253C';
    ctx.fill();
    const fillW = Math.max(8, (barW * this.heat) / 100);
    roundRectPath(ctx, barX, barY, fillW, 12, 6);
    ctx.fillStyle = this.heat >= 80 ? COLORS.crimsonTribulation : (this.heat >= 50 ? COLORS.amberCore : COLORS.jadeSpirit);
    ctx.fill();

    ctx.fillStyle = this.heat >= 80 ? '#FCA5A5' : COLORS.textMuted;
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(`炉温灵压 ${Math.round(this.heat)}% · 成丹即降温回溯`, cx, barY + 26);

    // Pure sealed counter pills
    const totalEssences = this.level?.essenceCount || 2;
    ctx.fillStyle = COLORS.jadeBright;
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.fillText(`已淬成丹 ${this.sealedVials.size}/${totalEssences}`, cx, barY + 46);
    ctx.restore();
  }

  _drawVialHotZone(ctx) {
    const hy = ZONES.HOT_Y;
    drawPanel(ctx, 12, hy, LOGICAL_WIDTH - 24, ZONES.HOT_H - 12, {
      radius: 16,
      fill: 'rgba(18, 26, 43, 0.94)',
    });

    const count = this.vials.length;
    const rows = count <= 5 ? 1 : 2;
    const perRowFirst = rows === 1 ? count : Math.ceil(count / 2);
    const vialW = count <= 5 ? 52 : (count <= 10 ? 46 : 42);
    const vialH = rows === 1 ? 148 : 118;
    const gapX = count <= 5 ? 14 : 10;

    this.vialRects = [];
    for (let i = 0; i < count; i++) {
      const rIdx = rows === 1 ? 0 : (i < perRowFirst ? 0 : 1);
      const colIdx = rIdx === 0 ? i : i - perRowFirst;
      const itemsInRow = rIdx === 0 ? perRowFirst : count - perRowFirst;
      const rowWidth = itemsInRow * vialW + (itemsInRow - 1) * gapX;
      const startX = (LOGICAL_WIDTH - rowWidth) / 2;
      const baseY = rows === 1 ? hy + 72 : hy + 26 + rIdx * (vialH + 22);
      const lift = this.selectedVial === i ? -12 : 0;

      const rect = {
        x: startX + colIdx * (vialW + gapX),
        y: baseY + lift,
        w: vialW,
        h: vialH,
      };
      this.vialRects.push(rect);
      this._drawSingleVial(ctx, i, rect);
    }

    // Liquid arc pouring animation
    if (this.pourAnim) {
      const t = this.pourAnim.progress;
      const mx = (this.pourAnim.fromX + this.pourAnim.toX) / 2;
      const my = Math.min(this.pourAnim.fromY, this.pourAnim.toY) - 42;
      ctx.save();
      ctx.strokeStyle = this.pourAnim.color;
      ctx.lineWidth = 6 * (1 - t * 0.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.pourAnim.fromX, this.pourAnim.fromY);
      ctx.quadraticCurveTo(mx, my, this.pourAnim.toX, this.pourAnim.toY);
      ctx.stroke();
      ctx.restore();
    }

    // Bottom Utility Bar (inside thumb hot-zone, >= 46px tall)
    const barY = hy + ZONES.HOT_H - 72;
    this.btnUndo = { x: 24, y: barY, w: 108, h: 48 };
    this.btnExtraVial = { x: 141, y: barY, w: 122, h: 48 };
    this.btnRestart = this.btnRestart || { x: 0, y: 0, w: 0, h: 0 };
    const btnResetBottom = { x: 272, y: barY, w: 94, h: 48 };
    // Allow bottom reset too
    this._btnResetBottom = btnResetBottom;

    drawButton(ctx, this.btnUndo, `↩ 回溯 (${this.undoCharges})`, {
      disabled: this.history.length === 0 || this.undoCharges <= 0,
      fontSize: 13,
      radius: 12,
    });
    const highlightExtra = !this.extraVialAdded && ((this.level?.level || 1) >= 3 || this.heat >= 65);
    drawButton(
      ctx,
      this.btnExtraVial,
      this.extraVialAdded ? '炉位已开 ✓' : '📺 备用炉 +1',
      {
        variant: highlightExtra ? 'gold' : 'default',
        disabled: this.extraVialAdded,
        fontSize: 13,
        radius: 12,
      }
    );
    drawButton(ctx, btnResetBottom, '↻ 重淬', {
      fontSize: 13,
      radius: 12,
    });

    // Lv1 0.4s Zero-Text Animated Hand-Pointer
    if (
      this.state === 'playing' &&
      this.level?.level === 1 &&
      !this.firstMoveDone &&
      this.idleHintTimer >= 0.4 &&
      this.level.firstMoveHint
    ) {
      const hint = this.level.firstMoveHint;
      const fromR = this.vialRects[hint.from];
      const toR = this.vialRects[hint.to];
      if (fromR && toR) {
        if (this.selectedVial === hint.from) {
          drawHandPointer(ctx, this.time, { x: toR.x + toR.w / 2, y: toR.y + toR.h * 0.45 }, null, '点此倾倒');
        } else {
          drawHandPointer(
            ctx,
            this.time,
            { x: fromR.x + fromR.w / 2, y: fromR.y + fromR.h * 0.45 },
            { x: toR.x + toR.w / 2, y: toR.y + toR.h * 0.45 },
            '轻点分液'
          );
        }
      }
    }
  }

  _drawSingleVial(ctx, idx, rect) {
    const vial = this.vials[idx];
    const isSelected = this.selectedVial === idx;
    const isSealed = this.sealedVials.has(idx);
    const isValidTarget = this.selectedVial !== -1 && this._canPour(this.selectedVial, idx);

    ctx.save();
    // Vial glass container
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fillStyle = isSelected ? 'rgba(16, 185, 129, 0.14)' : 'rgba(11, 16, 27, 0.72)';
    ctx.fill();
    ctx.lineWidth = isSelected || isValidTarget || isSealed ? 2 : 1.2;
    ctx.strokeStyle = isSealed
      ? COLORS.amberCore
      : isSelected
        ? COLORS.jadeSpirit
        : isValidTarget
          ? COLORS.jadeBright
          : 'rgba(148, 163, 184, 0.35)';
    ctx.stroke();

    // Liquid layers (bottom-to-top)
    const padX = 4;
    const padBottom = 5;
    const innerH = rect.h - 14;
    const slotH = innerH / this.capacity;

    for (let s = 0; s < vial.length; s++) {
      const ess = this._getEssence(vial[s]);
      const lx = rect.x + padX;
      const lw = rect.w - padX * 2;
      const ly = rect.y + rect.h - padBottom - (s + 1) * slotH + 1;
      const lh = slotH - 2;

      roundRectPath(ctx, lx, ly, lw, lh, s === 0 ? 8 : 4);
      ctx.fillStyle = ess.hex;
      ctx.fill();

      // Top sheen
      ctx.fillStyle = ess.light;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(lx + 2, ly + 1, lw - 4, 3);
      ctx.globalAlpha = 1;

      // Colorblind-safe glyph
      ctx.fillStyle = '#061014';
      ctx.font = `800 12px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ess.glyph, lx + lw / 2, ly + lh / 2 + 0.5);
    }

    // Golden cork seal when pure 4/4
    if (isSealed) {
      roundRectPath(ctx, rect.x + 8, rect.y - 6, rect.w - 16, 10, 4);
      ctx.fillStyle = COLORS.amberCore;
      ctx.fill();
      drawMicroBadge(ctx, rect.x + rect.w / 2, rect.y + rect.h + 11, '成丹', COLORS.amberCore);
    }
    ctx.restore();
  }

  _drawPainPointSheet(ctx) {
    const sy = 500;
    drawPanel(ctx, 20, sy, LOGICAL_WIDTH - 40, 312, {
      radius: 18,
      fill: 'rgba(18, 26, 43, 0.98)',
      stroke: COLORS.crimsonTribulation,
      lineWidth: 2,
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.crimsonTribulation;
    ctx.font = `800 20px ${FONT_FAMILY}`;
    const headline = this.heat >= 100 ? '灵压将爆' : '丹脉阻塞';
    ctx.fillText(headline, LOGICAL_WIDTH / 2, sy + 42);

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 13px ${FONT_FAMILY}`;
    ctx.fillText(
      this.extraVialAdded
        ? '备用丹炉已用尽，重调灵液流向即可破局'
        : (this.level?.adHookReason || '开辟额外空丹炉 +1，立即镇压灵压破境！'),
      LOGICAL_WIDTH / 2,
      sy + 76,
      LOGICAL_WIDTH - 76
    );
    ctx.restore();

    if (!this.extraVialAdded) {
      this.btnSheetPrimary = { x: 40, y: sy + 118, w: LOGICAL_WIDTH - 80, h: 62 };
      drawButton(ctx, this.btnSheetPrimary, '📺 备用丹炉 +1', {
        variant: 'gold',
        subLabel: '2s试炼立即激活',
        fontSize: 16,
        pulse: true,
        time: this.time,
      });

      this.btnSheetSecondary = { x: 60, y: sy + 202, w: LOGICAL_WIDTH - 120, h: 46 };
      drawButton(ctx, this.btnSheetSecondary, '重新开炉', { fontSize: 14 });
    } else {
      this.btnSheetPrimary = { x: 40, y: sy + 132, w: LOGICAL_WIDTH - 80, h: 56 };
      drawButton(ctx, this.btnSheetPrimary, '重新开炉', { variant: 'jade', fontSize: 16 });
      this.btnSheetSecondary = null;
    }
  }

  _drawWinSheet(ctx) {
    const sy = 508;
    drawPanel(ctx, 20, sy, LOGICAL_WIDTH - 40, 300, {
      radius: 18,
      fill: 'rgba(18, 26, 43, 0.98)',
      stroke: COLORS.amberCore,
      lineWidth: 2,
    });

    const reward = 15 + Math.min(25, this.level.level * 5);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.amberPale;
    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillText('丹成破境!', LOGICAL_WIDTH / 2, sy + 44);

    ctx.fillStyle = COLORS.jadeBright;
    ctx.font = `700 14px ${FONT_FAMILY}`;
    ctx.fillText(`${this.level?.realm || '炼气期'} · 步数 ${this.moves} · +${reward} 灵石`, LOGICAL_WIDTH / 2, sy + 80);
    ctx.restore();

    this.btnSheetPrimary = { x: 40, y: sy + 124, w: LOGICAL_WIDTH - 80, h: 56 };
    drawButton(ctx, this.btnSheetPrimary, '下一关', {
      variant: 'jade',
      fontSize: 17,
      pulse: true,
      time: this.time,
    });

    this.btnSheetSecondary = { x: 70, y: sy + 198, w: LOGICAL_WIDTH - 140, h: 44 };
    drawButton(ctx, this.btnSheetSecondary, '再炼一次', { fontSize: 14 });
  }
}
