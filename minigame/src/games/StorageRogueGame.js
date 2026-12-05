import { COLORS, FONT_FAMILY, LOGICAL_WIDTH, ZONES } from '../core/Tokens.js';
import { drawButton, drawHandPointer, drawMicroBadge, drawPanel, hitTest, roundRectPath } from '../core/CanvasUI.js';

export class StorageRogueGame {
  constructor({ adapter, juice, onProgressUpdate, onSuggestFeedback }) {
    this.id = 'storage-rogue';
    this.title = '苟道储物袋';
    this.adapter = adapter;
    this.juice = juice;
    this.onProgressUpdate = onProgressUpdate || (() => {});
    this.onSuggestFeedback = onSuggestFeedback || (() => {});

    this.wavesData = null;
    this.catalog = {};
    this.adShieldSpec = null;
    this.currentLevelIndex = 0;
    this.spiritStones = this.adapter.getStorage('mc_storage_stones', 20);

    // Level state
    this.level = null;
    this.bagCols = 3;
    this.bagRows = 3;
    this.placedItems = []; // { uid, itemId, col, row, w, h, cooldownTimer, dmgMult, speedMult, healMult, pulse }
    this.trayItems = [];   // { uid, itemId, w, h }
    this.nextUid = 1;

    // Selection / Drag
    this.selectedTrayUid = null;
    this.dragging = null; // { uid, itemId, w, h, fromBag, origCol, origRow, x, y, startX, startY, moved }

    // Combat state
    this.phase = 'prep'; // 'prep' | 'combat' | 'pain_point' | 'won' | 'lost'
    this.playerHp = 100;
    this.playerMaxHp = 100;
    this.playerShield = 0;
    this.combatTime = 0;
    this.waveIndex = 0;
    this.spawnedWaves = new Set();
    this.enemies = []; // { id, name, hp, maxHp, dps, isBoss, x, y, attackTimer, hitFlash, enraged }
    this.projectiles = []; // { x, y, tx, ty, targetId, color, dmg, isCrit, speed, angle }
    this.orbitBlades = []; // Lv3 sword-storm visual blades
    this.swordStormTriggered = false;
    this.furyTimer = 0;
    this.bloodlineUsed = false;
    this.adBusy = false;

    this.time = 0;
    this.idleHintTimer = 0;
    this.levelStartMs = Date.now();

    // Hitboxes
    this.gridRect = null;
    this.cellSize = 52;
    this.cellGap = 5;
    this.trayRects = [];
    this.btnBattle = null;
    this.btnRotate = null;
    this.btnRefresh = null;
    this.btnRestart = null;
    this.btnLevelPrev = null;
    this.btnLevelNext = null;
    this.btnSheetPrimary = null;
    this.btnSheetSecondary = null;
  }

  async init() {
    this.wavesData = await this.adapter.loadJson('levels/storage-waves.json');
    this.catalog = this.wavesData?.itemsCatalog || {};
    this.adShieldSpec = this.wavesData?.adBloodlineShield || {
      healPct: 0.45,
      shieldGrant: 45,
      burstAoEDamage: 85,
      swordSpeedMultiplier: 1.5,
      durationSec: 5,
    };
    const savedLv = this.adapter.getStorage('mc_storage_level', 1);
    const idx = Math.max(0, Math.min((this.wavesData?.levels?.length || 1) - 1, savedLv - 1));
    this.loadLevel(idx);
  }

  loadLevel(index) {
    const levels = this.wavesData?.levels || [];
    const safeIdx = Math.max(0, Math.min(levels.length - 1, index));
    this.currentLevelIndex = safeIdx;
    this.level = levels[safeIdx];

    this.bagCols = this.level.bagCols || 3;
    this.bagRows = this.level.bagRows || 3;
    this.playerMaxHp = this.level.playerHp || 100;
    this.playerHp = this.playerMaxHp;
    this.playerShield = 0;
    this.placedItems = [];
    this.trayItems = [];
    this.nextUid = 1;

    for (const itemId of this.level.starterItems || []) {
      const def = this.catalog[itemId];
      if (!def) continue;
      this.trayItems.push({
        uid: this.nextUid++,
        itemId,
        w: def.w || 1,
        h: def.h || 1,
      });
    }

    this.selectedTrayUid = this.trayItems[0]?.uid ?? null;
    this.dragging = null;
    this.phase = 'prep';
    this.combatTime = 0;
    this.spawnedWaves = new Set();
    this.enemies = [];
    this.projectiles = [];
    this.orbitBlades = [];
    this.swordStormTriggered = false;
    this.furyTimer = 0;
    this.bloodlineUsed = false;
    this.adBusy = false;
    this.idleHintTimer = 0;
    this.levelStartMs = Date.now();
    this.juice.clear();

    this.adapter.setStorage('mc_storage_level', this.level.level);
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

  _canPlaceAt(col, row, w, h, ignoreUid = null) {
    if (col < 0 || row < 0 || col + w > this.bagCols || row + h > this.bagRows) return false;
    for (const p of this.placedItems) {
      if (p.uid === ignoreUid) continue;
      const overlapX = col < p.col + p.w && col + w > p.col;
      const overlapY = row < p.row + p.h && row + h > p.row;
      if (overlapX && overlapY) return false;
    }
    return true;
  }

  _itemsAreAdjacent(a, b) {
    // Orthogonal adjacency between any cell of A and any cell of B
    for (let ax = a.col; ax < a.col + a.w; ax++) {
      for (let ay = a.row; ay < a.row + a.h; ay++) {
        for (let bx = b.col; bx < b.col + b.w; bx++) {
          for (let by = b.row; by < b.row + b.h; by++) {
            if (Math.abs(ax - bx) + Math.abs(ay - by) === 1) return true;
          }
        }
      }
    }
    return false;
  }

  _recomputeSynergies() {
    const links = [];
    for (const p of this.placedItems) {
      p.dmgMult = 1;
      p.speedMult = 1;
      p.healMult = 1;
      p.hasSynergy = false;
    }
    for (let i = 0; i < this.placedItems.length; i++) {
      for (let j = i + 1; j < this.placedItems.length; j++) {
        const a = this.placedItems[i];
        const b = this.placedItems[j];
        if (!this._itemsAreAdjacent(a, b)) continue;
        const defA = this.catalog[a.itemId];
        const defB = this.catalog[b.itemId];
        if (!defA || !defB) continue;

        let linked = false;
        if (defA.synergyBonusToSword && (defB.tag === 'sword' || defB.tag === 'seal')) {
          b.dmgMult += defA.synergyBonusToSword;
          linked = true;
        }
        if (defB.synergyBonusToSword && (defA.tag === 'sword' || defA.tag === 'seal')) {
          a.dmgMult += defB.synergyBonusToSword;
          linked = true;
        }
        if (defA.synergySpeedToAttack && (defB.tag === 'sword' || defB.tag === 'seal')) {
          b.speedMult += defA.synergySpeedToAttack;
          linked = true;
        }
        if (defB.synergySpeedToAttack && (defA.tag === 'sword' || defA.tag === 'seal')) {
          a.speedMult += defB.synergySpeedToAttack;
          linked = true;
        }
        if (defA.synergyBonusToPill && defB.tag === 'pill') {
          b.healMult += defA.synergyBonusToPill;
          linked = true;
        }
        if (defB.synergyBonusToPill && defA.tag === 'pill') {
          a.healMult += defB.synergyBonusToPill;
          linked = true;
        }
        if (linked) {
          a.hasSynergy = true;
          b.hasSynergy = true;
          links.push([a, b]);
        }
      }
    }
    return links;
  }

  _placeItemFromTray(trayUid, col, row, wOverride = null, hOverride = null) {
    const idx = this.trayItems.findIndex((t) => t.uid === trayUid);
    if (idx === -1) return false;
    const item = this.trayItems[idx];
    const w = wOverride ?? item.w;
    const h = hOverride ?? item.h;
    if (!this._canPlaceAt(col, row, w, h)) return false;

    this.trayItems.splice(idx, 1);
    const placed = {
      uid: item.uid,
      itemId: item.itemId,
      col,
      row,
      w,
      h,
      cooldownTimer: 0.15,
      dmgMult: 1,
      speedMult: 1,
      healMult: 1,
      hasSynergy: false,
      pulse: 1,
    };
    this.placedItems.push(placed);
    this.selectedTrayUid = this.trayItems[0]?.uid ?? null;

    const links = this._recomputeSynergies();
    const cellCenter = this._getItemCenter(placed);
    this.adapter.playSfx(placed.hasSynergy ? 'resonance' : 'place');
    this.adapter.vibrate('light');
    this.juice.spawnBurst(cellCenter.x, cellCenter.y, placed.hasSynergy ? 18 : 10,
      placed.hasSynergy ? COLORS.amberCore : COLORS.jadeSpirit, {
        minSpeed: 30,
        maxSpeed: 120,
        life: 0.28,
      });

    if (placed.hasSynergy && links.length > 0) {
      const def = this.catalog[placed.itemId];
      let label = '共鸣 +35%伤';
      if (def?.tag === 'array' || (placed.speedMult > 1 && placed.dmgMult <= 1)) {
        label = '共鸣 +25%速';
      } else if (def?.tag === 'talisman' || (placed.healMult > 1 && placed.dmgMult <= 1)) {
        label = '共鸣 +30%疗';
      }
      this.juice.spawnFloater(cellCenter.x, cellCenter.y - 22, label, COLORS.amberCore, 15);
      this.juice.triggerShake(2, 0.08);
    }
    return true;
  }

  _getCellRect(col, row) {
    if (!this.gridRect) return { x: 0, y: 0, w: this.cellSize, h: this.cellSize };
    return {
      x: this.gridRect.x + col * (this.cellSize + this.cellGap),
      y: this.gridRect.y + row * (this.cellSize + this.cellGap),
      w: this.cellSize,
      h: this.cellSize,
    };
  }

  _getItemCenter(item) {
    const r = this._getCellRect(item.col, item.row);
    const wPx = item.w * this.cellSize + (item.w - 1) * this.cellGap;
    const hPx = item.h * this.cellSize + (item.h - 1) * this.cellGap;
    return { x: r.x + wPx / 2, y: r.y + hPx / 2 };
  }

  _pointToCell(pt, itemW = 1, itemH = 1, clampToFit = false) {
    if (!this.gridRect) return null;
    if (
      pt.x < this.gridRect.x ||
      pt.y < this.gridRect.y ||
      pt.x > this.gridRect.x + this.gridRect.w ||
      pt.y > this.gridRect.y + this.gridRect.h
    ) {
      if (clampToFit) return null;
    }
    const step = this.cellSize + this.cellGap;
    const relX = pt.x - this.gridRect.x - ((itemW - 1) * step) / 2;
    const relY = pt.y - this.gridRect.y - ((itemH - 1) * step) / 2;
    let col = Math.floor(relX / step);
    let row = Math.floor(relY / step);
    if (clampToFit) {
      col = Math.max(0, Math.min(this.bagCols - itemW, col));
      row = Math.max(0, Math.min(this.bagRows - itemH, row));
      return { col, row };
    }
    if (col < 0 || row < 0 || col >= this.bagCols || row >= this.bagRows) return null;
    return { col, row };
  }

  _startBattle() {
    if (this.phase !== 'prep') return;
    if (this.placedItems.length === 0) {
      // Auto-place first item if player hit battle directly with empty bag
      if (this.trayItems.length > 0) {
        this._placeItemFromTray(this.trayItems[0].uid, 0, 0);
      } else {
        return;
      }
    }
    this.phase = 'combat';
    this.combatTime = 0;
    this.spawnedWaves = new Set();
    this.enemies = [];
    this.projectiles = [];
    this.playerHp = this.playerMaxHp;
    this.playerShield = 0;

    // Opening shields from jade_talisman
    for (const p of this.placedItems) {
      const def = this.catalog[p.itemId];
      if (def?.maxShield) {
        this.playerShield += def.maxShield;
      }
      p.cooldownTimer = 0.25;
    }

    this.adapter.playSfx('sword');
    this.adapter.trackEvent({
      eventType: 'click',
      game: this.id,
      level: this.level.level,
      button: 'storage_start_battle',
    });
    this._spawnDueWaves();
  }

  _spawnDueWaves() {
    const waves = this.level?.waves || [];
    for (let wIdx = 0; wIdx < waves.length; wIdx++) {
      if (this.spawnedWaves.has(wIdx)) continue;
      const wave = waves[wIdx];
      if (this.combatTime >= (wave.delay ?? 0)) {
        this.spawnedWaves.add(wIdx);
        const count = wave.count || 1;
        for (let i = 0; i < count; i++) {
          const spreadY = ((i % 3) - 1) * 42 + (Math.random() - 0.5) * 14;
          const spreadX = Math.floor(i / 3) * 34 + i * 8;
          this.enemies.push({
            id: `${wIdx}_${i}_${Math.random()}`,
            name: wave.enemy || '妖兽',
            hp: wave.hp,
            maxHp: wave.hp,
            dps: wave.dps || 4,
            isBoss: !!wave.isBoss,
            x: 342 + spreadX,
            y: ZONES.STAGE_Y + 178 + spreadY,
            targetX: wave.isBoss ? 242 : 210 + (i % 3) * 28,
            attackTimer: 0.6 + i * 0.12,
            hitFlash: 0,
          });
        }
        if (wave.isBoss) {
          this.juice.spawnFloater(270, ZONES.STAGE_Y + 95, `${wave.enemy}来袭!`, COLORS.crimsonTribulation, 18);
          this.juice.triggerShake(5, 0.18);
          this.adapter.playSfx('thunder');
        }
      }
    }
  }

  _triggerSwordStorm(centerX, centerY, burstDamage = 65) {
    this.swordStormTriggered = true;
    this.adapter.playSfx('thunder');
    this.adapter.vibrate('heavy');
    this.juice.triggerShake(8, 0.24);
    this.juice.triggerFlash(COLORS.amberCore, 0.22);
    this.juice.spawnBurst(centerX, centerY, 52, COLORS.amberPale, {
      minSpeed: 90,
      maxSpeed: 280,
      life: 0.6,
      size: 4,
      streak: true,
    });
    this.juice.spawnRing(centerX, centerY, COLORS.amberCore, 125, 0.5);
    this.juice.spawnFloater(LOGICAL_WIDTH / 2, ZONES.STAGE_Y + 90, '万剑归宗!', COLORS.amberPale, 22, 0.9);

    for (let i = 0; i < 14; i++) {
      this.orbitBlades.push({
        angle: (Math.PI * 2 * i) / 14,
        radius: 24 + (i % 3) * 18,
        life: 1.2,
      });
    }

    for (const enemy of this.enemies) {
      enemy.hp -= burstDamage;
      enemy.hitFlash = 0.22;
      this.juice.spawnFloater(enemy.x, enemy.y - 24, `-${burstDamage}!`, COLORS.amberCore, 17);
    }
    this._pruneDeadEnemies();
  }

  _pruneDeadEnemies() {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].hp <= 0) {
        const e = this.enemies[i];
        this.juice.spawnBurst(e.x, e.y, 16, e.isBoss ? COLORS.amberCore : COLORS.jadeBright, {
          minSpeed: 40,
          maxSpeed: 160,
          life: 0.35,
        });
        this.enemies.splice(i, 1);
      }
    }
  }

  async _activateBloodlineShieldAd() {
    if (this.adBusy || this.bloodlineUsed) return;
    this.adBusy = true;
    const adPlacement = this.level.adHookReason || 'bloodline_shield';
    this.adapter.trackEvent({
      eventType: 'ad_prompt_shown',
      game: this.id,
      level: this.level.level,
      adPlacement,
    });

    const res = await this.adapter.showRewardedAd({
      title: '护脉血盾 · 绝境反杀',
      reason: '恢复气血并触发 5 秒万剑狂暴（2秒试炼）',
    });
    this.adBusy = false;

    if (res?.rewarded) {
      this.bloodlineUsed = true;
      this.phase = 'combat';
      this.juice.dangerPulse = 0;
      const healAmt = Math.round(this.playerMaxHp * (this.adShieldSpec.healPct || 0.45));
      this.playerHp = Math.min(this.playerMaxHp, Math.max(this.playerHp, 1) + healAmt);
      this.playerShield += this.adShieldSpec.shieldGrant || 45;
      this.furyTimer = this.adShieldSpec.durationSec || 5;

      this._triggerSwordStorm(240, ZONES.STAGE_Y + 185, this.adShieldSpec.burstAoEDamage || 85);
      this.adapter.trackEvent({
        eventType: 'ad_watched',
        game: this.id,
        level: this.level.level,
        adPlacement,
      });
    }
  }

  _handleWin() {
    this.phase = 'won';
    this.juice.dangerPulse = 0;
    const reward = 20 + Math.min(30, this.level.level * 5);
    this.spiritStones += reward;
    this.adapter.setStorage('mc_storage_stones', this.spiritStones);
    this._notifyHud();

    this.adapter.playSfx('win');
    this.adapter.vibrate('heavy');
    this.juice.spawnBurst(LOGICAL_WIDTH / 2, ZONES.STAGE_Y + 160, 36, COLORS.amberCore, {
      minSpeed: 50,
      maxSpeed: 210,
      life: 0.55,
      gravity: -75,
    });
    this.juice.spawnFloater(LOGICAL_WIDTH / 2, ZONES.STAGE_Y + 110, '斩妖破境!', COLORS.amberPale, 22, 0.9);

    this.adapter.trackEvent({
      eventType: 'level_complete',
      game: this.id,
      level: this.level.level,
      durationMs: Date.now() - this.levelStartMs,
      won: true,
      assistedByAd: this.bloodlineUsed,
    });

    if (this.level.level === 3 || this.level.level === 10) {
      this.onSuggestFeedback(this.level.level);
    }
  }

  _handleFail(reason) {
    this.phase = 'lost';
    this.juice.dangerPulse = 1;
    this.adapter.playSfx('fail');
    this.adapter.trackEvent({
      eventType: 'level_fail',
      game: this.id,
      level: this.level.level,
      durationMs: Date.now() - this.levelStartMs,
      won: false,
      assistedByAd: this.bloodlineUsed,
    });
    this.failReason = reason;
  }

  onPointerDown(pt) {
    if (this.adBusy) return;

    // Level selector & restart
    if (hitTest(this.btnLevelPrev, pt) && this.currentLevelIndex > 0) {
      this.adapter.playSfx('tap');
      this.loadLevel(this.currentLevelIndex - 1);
      return;
    }
    if (hitTest(this.btnLevelNext, pt) && this.currentLevelIndex < (this.wavesData?.levels?.length || 1) - 1) {
      this.adapter.playSfx('tap');
      this.loadLevel(this.currentLevelIndex + 1);
      return;
    }
    if (hitTest(this.btnRestart, pt)) {
      this.adapter.playSfx('tap');
      this.adapter.trackEvent({
        eventType: 'click',
        game: this.id,
        level: this.level.level,
        button: 'storage_restart',
      });
      this.loadLevel(this.currentLevelIndex);
      return;
    }

    if (this.phase === 'won') {
      if (hitTest(this.btnSheetPrimary, pt)) {
        this.adapter.playSfx('tap');
        const nextIdx = (this.currentLevelIndex + 1) % this.wavesData.levels.length;
        this.loadLevel(nextIdx);
      } else if (hitTest(this.btnSheetSecondary, pt)) {
        this.adapter.playSfx('tap');
        this.loadLevel(this.currentLevelIndex);
      }
      return;
    }

    if (this.phase === 'pain_point') {
      if (hitTest(this.btnSheetPrimary, pt)) {
        this._activateBloodlineShieldAd();
      } else if (hitTest(this.btnSheetSecondary, pt)) {
        this.adapter.trackEvent({
          eventType: 'level_fail',
          game: this.id,
          level: this.level.level,
          won: false,
        });
        this.loadLevel(this.currentLevelIndex);
      }
      return;
    }

    if (this.phase === 'lost') {
      if (hitTest(this.btnSheetPrimary, pt)) {
        this.loadLevel(this.currentLevelIndex);
      }
      return;
    }

    if (this.phase !== 'prep') return;

    if (hitTest(this.btnBattle, pt)) {
      this._startBattle();
      return;
    }

    if (hitTest(this.btnRotate, pt) && this.selectedTrayUid !== null) {
      const item = this.trayItems.find((t) => t.uid === this.selectedTrayUid);
      if (item && item.w !== item.h) {
        const tmp = item.w;
        item.w = item.h;
        item.h = tmp;
        this.adapter.playSfx('tap');
      }
      return;
    }

    if (hitTest(this.btnRefresh, pt)) {
      if (this.spiritStones >= 10 && this.trayItems.length < 5) {
        this.spiritStones -= 10;
        this.adapter.setStorage('mc_storage_stones', this.spiritStones);
        this._notifyHud();
        const pool = ['light_sword', 'spirit_pill', 'jade_talisman', 'array_pearl'];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const def = this.catalog[pick];
        this.trayItems.push({ uid: this.nextUid++, itemId: pick, w: def.w || 1, h: def.h || 1 });
        this.selectedTrayUid = this.trayItems[this.trayItems.length - 1].uid;
        this.adapter.playSfx('place');
        this.adapter.trackEvent({
          eventType: 'click',
          game: this.id,
          level: this.level.level,
          button: 'storage_refresh_item',
        });
      }
      return;
    }

    // Check tray items (start drag OR select / Lv1 1-tap auto-place)
    for (let i = 0; i < this.trayRects.length; i++) {
      const tr = this.trayRects[i];
      if (hitTest(tr.rect, pt)) {
        const item = this.trayItems.find((t) => t.uid === tr.uid);
        if (!item) return;
        this.selectedTrayUid = item.uid;
        this.dragging = {
          uid: item.uid,
          itemId: item.itemId,
          w: item.w,
          h: item.h,
          fromBag: false,
          x: pt.x,
          y: pt.y,
          startX: pt.x,
          startY: pt.y,
          moved: false,
        };
        this.adapter.playSfx('tap');
        return;
      }
    }

    // Check clicking an existing bag item (drag to move or tap to unequip)
    for (let i = this.placedItems.length - 1; i >= 0; i--) {
      const p = this.placedItems[i];
      const r0 = this._getCellRect(p.col, p.row);
      const itemRect = {
        x: r0.x,
        y: r0.y,
        w: p.w * this.cellSize + (p.w - 1) * this.cellGap,
        h: p.h * this.cellSize + (p.h - 1) * this.cellGap,
      };
      if (hitTest(itemRect, pt)) {
        this.dragging = {
          uid: p.uid,
          itemId: p.itemId,
          w: p.w,
          h: p.h,
          fromBag: true,
          origCol: p.col,
          origRow: p.row,
          x: pt.x,
          y: pt.y,
          startX: pt.x,
          startY: pt.y,
          moved: false,
        };
        return;
      }
    }

    // Tap empty cell to place selected tray item (respecting multi-cell w x h)
    if (this.selectedTrayUid !== null) {
      const sel = this.trayItems.find((t) => t.uid === this.selectedTrayUid);
      if (sel) {
        const cell = this._pointToCell(pt, sel.w, sel.h, true);
        if (cell) {
          this._placeItemFromTray(sel.uid, cell.col, cell.row, sel.w, sel.h);
        }
      }
    }
  }

  onPointerMove(pt) {
    if (!this.dragging || this.phase !== 'prep') return;
    this.dragging.x = pt.x;
    this.dragging.y = pt.y;
    if (Math.hypot(pt.x - this.dragging.startX, pt.y - this.dragging.startY) > 8) {
      this.dragging.moved = true;
    }
  }

  onPointerUp(pt) {
    if (!this.dragging) return;
    const drag = this.dragging;
    this.dragging = null;
    if (this.phase !== 'prep') return;

    // +28px upward offset during drag so thumb never occludes the target cell
    const dropPt = drag.moved ? { x: pt.x, y: pt.y - 28 } : pt;
    const targetCell = this._pointToCell(dropPt, drag.w, drag.h);

    if (drag.fromBag) {
      const idx = this.placedItems.findIndex((p) => p.uid === drag.uid);
      if (idx === -1) return;
      if (!drag.moved) {
        // Quick tap on placed item returns it to tray
        const [removed] = this.placedItems.splice(idx, 1);
        this.trayItems.push({ uid: removed.uid, itemId: removed.itemId, w: removed.w, h: removed.h });
        this.selectedTrayUid = removed.uid;
        this._recomputeSynergies();
        this.adapter.playSfx('tap');
        return;
      }
      if (targetCell && this._canPlaceAt(targetCell.col, targetCell.row, drag.w, drag.h, drag.uid)) {
        this.placedItems[idx].col = targetCell.col;
        this.placedItems[idx].row = targetCell.row;
        this._recomputeSynergies();
        this.adapter.playSfx(this.placedItems[idx].hasSynergy ? 'resonance' : 'place');
      }
      return;
    }

    // From tray
    if (drag.moved && targetCell) {
      this._placeItemFromTray(drag.uid, targetCell.col, targetCell.row, drag.w, drag.h);
      return;
    }

    // Clumsy-thumb 1-tap auto-place fallback on Lv1 (or if tapped directly)
    if (!drag.moved && this.level?.level === 1 && this.placedItems.length === 0) {
      const centerCol = Math.floor(this.bagCols / 2);
      const centerRow = Math.floor(this.bagRows / 2);
      this._placeItemFromTray(drag.uid, centerCol, centerRow, drag.w, drag.h);
    }
  }

  update(dt) {
    this.time += dt;
    this.idleHintTimer += dt;

    for (const p of this.placedItems) {
      if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 2.4);
    }

    for (let i = this.orbitBlades.length - 1; i >= 0; i--) {
      this.orbitBlades[i].angle += dt * 9;
      this.orbitBlades[i].life -= dt;
      if (this.orbitBlades[i].life <= 0) this.orbitBlades.splice(i, 1);
    }

    if (this.phase !== 'combat') return;

    this.combatTime += dt;
    if (this.furyTimer > 0) this.furyTimer = Math.max(0, this.furyTimer - dt);

    this._spawnDueWaves();

    // Update items cooldowns (weapons & healing/shield pills)
    const speedBoost = this.furyTimer > 0 ? (this.adShieldSpec.swordSpeedMultiplier || 1.5) : 1;
    for (const p of this.placedItems) {
      const def = this.catalog[p.itemId];
      if (!def) continue;
      p.cooldownTimer -= dt * p.speedMult * speedBoost;
      if (p.cooldownTimer > 0) continue;

      if (def.damage && this.enemies.length > 0) {
        p.cooldownTimer = def.cooldown || 1.0;
        const aoe = def.aoe || 1;
        const sorted = [...this.enemies].sort((a, b) => a.x - b.x);
        const targets = sorted.slice(0, aoe);
        const dmg = Math.round(def.damage * p.dmgMult);
        for (const target of targets) {
          this.projectiles.push({
            x: 82 + Math.random() * 14,
            y: ZONES.STAGE_Y + 170 + (Math.random() - 0.5) * 32,
            targetId: target.id,
            tx: target.x,
            ty: target.y,
            color: p.hasSynergy ? COLORS.amberCore : (def.color || COLORS.jadeBright),
            dmg,
            isCrit: p.hasSynergy || this.furyTimer > 0,
            speed: 520,
          });
        }
        this.adapter.playSfx('sword');
      } else if (def.heal) {
        p.cooldownTimer = def.cooldown || 2.2;
        const healAmt = Math.round(def.heal * p.healMult);
        if (this.playerHp < this.playerMaxHp) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + healAmt);
          this.juice.spawnFloater(80, ZONES.STAGE_Y + 135, `+${healAmt}`, COLORS.jadeBright, 14);
        }
      } else if (def.shieldRegen) {
        p.cooldownTimer = def.cooldown || 2.5;
        this.playerShield = Math.min(60, this.playerShield + def.shieldRegen);
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      const target = this.enemies.find((e) => e.id === proj.targetId) || this.enemies[0];
      if (target) {
        proj.tx = target.x;
        proj.ty = target.y;
      }
      const dx = proj.tx - proj.x;
      const dy = proj.ty - proj.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 16 || !target) {
        if (target) {
          target.hp -= proj.dmg;
          target.hitFlash = 0.14;
          this.adapter.playSfx('hit');
          this.juice.spawnBurst(target.x, target.y, 6, proj.color, {
            minSpeed: 40,
            maxSpeed: 130,
            life: 0.18,
            size: 2.5,
            streak: true,
          });
          this.juice.spawnFloater(
            target.x,
            target.y - 18,
            `-${proj.dmg}${proj.isCrit ? '!' : ''}`,
            proj.isCrit ? COLORS.amberCore : COLORS.textPrimary,
            proj.isCrit ? 17 : 14
          );
          if (target.isBoss && !this.swordStormTriggered && target.hp <= target.maxHp * 0.55) {
            this._triggerSwordStorm(target.x, target.y, 45);
          }
          this._pruneDeadEnemies();
        }
        this.projectiles.splice(i, 1);
      } else {
        proj.x += (dx / dist) * proj.speed * dt;
        proj.y += (dy / dist) * proj.speed * dt;
      }
    }

    // Update enemies movement & melee attacks
    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.x > e.targetX) {
        e.x = Math.max(e.targetX, e.x - (e.isBoss ? 36 : 52) * dt);
      } else {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 0.75;
          let incoming = e.dps * 0.75;
          if (this.playerShield > 0) {
            const absorbed = Math.min(this.playerShield, incoming);
            this.playerShield -= absorbed;
            incoming -= absorbed;
          }
          if (incoming > 0) {
            this.playerHp -= incoming;
            this.juice.spawnBurst(76, ZONES.STAGE_Y + 185, 8, COLORS.crimsonTribulation, {
              minSpeed: 30,
              maxSpeed: 110,
              life: 0.24,
            });
          }

          // Check Pain Point trigger (Lv3+ or adHookReason present when HP <= 25%)
          const canTriggerAd = !this.bloodlineUsed && (this.level?.level >= 3 || !!this.level?.adHookReason);
          if (canTriggerAd && this.playerHp <= this.playerMaxHp * 0.26) {
            this.playerHp = Math.max(1, Math.round(this.playerHp));
            this.phase = 'pain_point';
            this.juice.dangerPulse = 1;
            this.juice.triggerShake(5, 0.18);
            this.adapter.playSfx('fail');
            this.adapter.trackEvent({
              eventType: 'ad_prompt_shown',
              game: this.id,
              level: this.level.level,
              adPlacement: this.level.adHookReason || 'bloodline_shield',
            });
            return;
          }

          if (this.playerHp <= 0) {
            this.playerHp = 0;
            this._handleFail('hp_depleted');
            return;
          }
        }
      }
    }

    this.juice.dangerPulse = this.playerHp <= this.playerMaxHp * 0.35
      ? 0.45 + 0.35 * Math.sin(this.time * 7)
      : 0;

    // Check win
    const allWavesSpawned = this.spawnedWaves.size >= (this.level?.waves?.length || 0);
    if (allWavesSpawned && this.enemies.length === 0 && this.projectiles.length === 0) {
      this._handleWin();
    }
  }

  draw(ctx) {
    this._drawSubHud(ctx);
    this._drawCombatStage(ctx);
    this._drawBagHotZone(ctx);
    if (this.dragging && this.dragging.moved) {
      this._drawDragGhost(ctx);
    }
    if (this.phase === 'pain_point' || this.phase === 'won' || this.phase === 'lost') {
      this._drawBottomSheet(ctx);
    }
  }

  _drawSubHud(ctx) {
    const y = 56;
    drawPanel(ctx, 12, y, LOGICAL_WIDTH - 24, 56, { radius: 12, fill: 'rgba(18, 26, 43, 0.9)' });

    // Realm badge
    ctx.save();
    roundRectPath(ctx, 20, y + 10, 90, 36, 9);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.strokeStyle = COLORS.borderJade;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.jadeBright;
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.level?.realm || '炼气一层', 65, y + 28);
    ctx.restore();

    // Level switcher [< 第1关 >]
    this.btnLevelPrev = { x: 118, y: y + 10, w: 30, h: 36 };
    this.btnLevelNext = { x: 228, y: y + 10, w: 30, h: 36 };
    drawButton(ctx, this.btnLevelPrev, '‹', { fontSize: 18, radius: 8 });
    drawButton(ctx, this.btnLevelNext, '›', { fontSize: 18, radius: 8 });

    ctx.save();
    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`第${this.level?.level || 1}关`, 188, y + 21);
    ctx.fillStyle = COLORS.amberCore;
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.fillText(`💎 ${this.spiritStones}`, 188, y + 38);
    ctx.restore();

    // Instant restart
    this.btnRestart = { x: LOGICAL_WIDTH - 64, y: y + 10, w: 44, h: 36 };
    drawButton(ctx, this.btnRestart, '↻', { fontSize: 18, radius: 9 });
  }

  _drawCombatStage(ctx) {
    const sy = ZONES.STAGE_Y;
    const sh = ZONES.STAGE_H;

    drawPanel(ctx, 12, sy, LOGICAL_WIDTH - 24, sh - 8, {
      radius: 16,
      fill: 'rgba(11, 16, 27, 0.88)',
      stroke: this.furyTimer > 0 ? COLORS.borderGold : COLORS.borderJade,
    });

    // Stage header: Level Title + Wave indicator
    const totalWaves = this.level?.waves?.length || 1;
    const curWave = Math.min(totalWaves, Math.max(1, this.spawnedWaves.size));
    ctx.save();
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillText(this.level?.title || '苟道御剑', 24, sy + 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.jadeBright;
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.fillText(`波次 ${curWave}/${totalWaves}`, LOGICAL_WIDTH - 24, sy + 24);
    ctx.restore();

    // Ground / Spirit Arena Lane
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(28, sy + 244);
    ctx.lineTo(LOGICAL_WIDTH - 28, sy + 244);
    ctx.stroke();
    ctx.restore();

    // Mortal Cultivator Silhouette (Left, alive idle bobbing + rotating aura ring on Frame 1!)
    const px = 76;
    const py = sy + 188 + Math.sin(this.time * 2.6) * 3;
    ctx.save();
    // Aura ring
    ctx.translate(px, py + 12);
    ctx.rotate(this.time * (this.furyTimer > 0 ? 2.4 : 0.7));
    ctx.strokeStyle = this.furyTimer > 0 ? COLORS.amberCore : 'rgba(16, 185, 129, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Cultivator robe & head
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px - 18, py + 36);
    ctx.lineTo(px + 18, py + 36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = this.furyTimer > 0 ? COLORS.amberCore : COLORS.jadeSpirit;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py - 18, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();
    ctx.stroke();

    // Shield bubble
    if (this.playerShield > 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py + 8, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Cultivator HP & Shield Bar
    const hpW = 92;
    const hpX = px - hpW / 2;
    const hpY = sy + 256;
    ctx.save();
    roundRectPath(ctx, hpX, hpY, hpW, 10, 5);
    ctx.fillStyle = '#1A253C';
    ctx.fill();
    const hpFill = Math.max(0, (hpW * this.playerHp) / this.playerMaxHp);
    roundRectPath(ctx, hpX, hpY, hpFill, 10, 5);
    ctx.fillStyle = this.playerHp <= this.playerMaxHp * 0.3 ? COLORS.crimsonTribulation : COLORS.jadeSpirit;
    ctx.fill();
    if (this.playerShield > 0) {
      const shFill = Math.min(hpW, (hpW * this.playerShield) / 60);
      roundRectPath(ctx, hpX, hpY - 4, shFill, 3, 1.5);
      ctx.fillStyle = '#38BDF8';
      ctx.fill();
    }
    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(`气血 ${Math.ceil(this.playerHp)}${this.playerShield > 0 ? ` +盾${Math.ceil(this.playerShield)}` : ''}`, px, hpY + 24);
    ctx.restore();

    // Idle preview enemies in prep mode so Middle stage is alive immediately
    if (this.phase === 'prep') {
      const previewWave = this.level?.waves?.[0];
      if (previewWave) {
        const previewCount = Math.min(3, previewWave.count || 1);
        for (let i = 0; i < previewCount; i++) {
          const ex = 278 + (i % 2) * 38;
          const ey = sy + 148 + i * 38 + Math.sin(this.time * 3 + i) * 3;
          this._drawEnemySprite(ctx, {
            name: previewWave.enemy,
            hp: previewWave.hp,
            maxHp: previewWave.hp,
            isBoss: previewWave.isBoss,
            x: ex,
            y: ey,
            hitFlash: 0,
          });
        }
      }
    } else {
      for (const e of this.enemies) {
        this._drawEnemySprite(ctx, e);
      }
    }

    // Orbiting Sword Storm blades (Lv3 climax)
    for (const b of this.orbitBlades) {
      const bx = 240 + Math.cos(b.angle) * b.radius * 2.2;
      const by = sy + 178 + Math.sin(b.angle) * b.radius * 1.4;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(b.angle + Math.PI / 2);
      ctx.fillStyle = COLORS.amberPale;
      ctx.fillRect(-10, -2, 20, 4);
      ctx.restore();
    }

    // Flying Sword Projectiles
    for (const proj of this.projectiles) {
      const angle = Math.atan2(proj.ty - proj.y, proj.tx - proj.x);
      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.rotate(angle);
      ctx.shadowColor = proj.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -3.5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Resonance status micro-pill at bottom-right of stage
    const activeLinks = this._recomputeSynergies().length;
    if (activeLinks > 0) {
      drawMicroBadge(ctx, LOGICAL_WIDTH - 80, sy + 296, `剑丹共鸣 ×${activeLinks}`, COLORS.amberCore);
    }
  }

  _drawEnemySprite(ctx, e) {
    const r = e.isBoss ? 26 : 16;
    ctx.save();
    ctx.translate(e.x, e.y);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, r + 4, r * 0.9, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : (e.isBoss ? '#7F1D1D' : '#1E293B');
    ctx.fill();
    ctx.lineWidth = e.isBoss ? 2.5 : 1.5;
    ctx.strokeStyle = e.isBoss ? COLORS.amberCore : COLORS.crimsonTribulation;
    ctx.stroke();

    // Eyes
    ctx.fillStyle = e.isBoss ? COLORS.amberPale : '#FCA5A5';
    ctx.fillRect(-6, -4, 4, 4);
    ctx.fillRect(2, -4, 4, 4);

    // HP bar
    const bw = e.isBoss ? 58 : 34;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-bw / 2, -r - 12, bw, 5);
    ctx.fillStyle = e.isBoss ? COLORS.amberCore : COLORS.crimsonTribulation;
    ctx.fillRect(-bw / 2, -r - 12, Math.max(0, (bw * e.hp) / e.maxHp), 5);

    if (e.isBoss) {
      ctx.fillStyle = COLORS.amberPale;
      ctx.font = `700 10px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText(e.name, 0, -r - 19);
    }
    ctx.restore();
  }

  _drawBagHotZone(ctx) {
    const hy = ZONES.HOT_Y;
    drawPanel(ctx, 12, hy, LOGICAL_WIDTH - 24, ZONES.HOT_H - 12, {
      radius: 16,
      fill: 'rgba(18, 26, 43, 0.94)',
    });

    // Compute Bag Grid geometry centered in upper half of bottom hot-zone (fits up to 5x5 without tray/CTA collision)
    this.cellSize = this.bagRows >= 5 ? 38 : (this.bagRows === 4 ? 44 : 54);
    this.cellGap = this.bagRows >= 5 ? 4 : 5;
    const gridW = this.bagCols * this.cellSize + (this.bagCols - 1) * this.cellGap;
    const gridH = this.bagRows * this.cellSize + (this.bagRows - 1) * this.cellGap;
    const gx = Math.round((LOGICAL_WIDTH - gridW) / 2);
    const gy = hy + 10;
    this.gridRect = { x: gx, y: gy, w: gridW, h: gridH };

    // Hover cell for drag preview
    let hoverCell = null;
    let hoverValid = false;
    if (this.dragging && this.dragging.moved) {
      hoverCell = this._pointToCell({ x: this.dragging.x, y: this.dragging.y - 28 }, this.dragging.w, this.dragging.h);
      if (hoverCell) {
        hoverValid = this._canPlaceAt(
          hoverCell.col,
          hoverCell.row,
          this.dragging.w,
          this.dragging.h,
          this.dragging.fromBag ? this.dragging.uid : null
        );
      }
    }

    // Draw cells
    for (let r = 0; r < this.bagRows; r++) {
      for (let c = 0; c < this.bagCols; c++) {
        const cr = this._getCellRect(c, r);
        let fill = COLORS.bgInkElevated;
        let stroke = COLORS.borderJade;
        if (hoverCell && c >= hoverCell.col && c < hoverCell.col + this.dragging.w && r >= hoverCell.row && r < hoverCell.row + this.dragging.h) {
          fill = hoverValid ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)';
          stroke = hoverValid ? COLORS.jadeSpirit : COLORS.crimsonTribulation;
        }
        roundRectPath(ctx, cr.x, cr.y, cr.w, cr.h, 8);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    }

    // Draw placed items
    const links = this._recomputeSynergies();
    for (const p of this.placedItems) {
      if (this.dragging?.fromBag && this.dragging.uid === p.uid && this.dragging.moved) continue;
      const def = this.catalog[p.itemId];
      const r0 = this._getCellRect(p.col, p.row);
      const wPx = p.w * this.cellSize + (p.w - 1) * this.cellGap;
      const hPx = p.h * this.cellSize + (p.h - 1) * this.cellGap;
      this._drawItemTile(ctx, r0.x + 2, r0.y + 2, wPx - 4, hPx - 4, def, p.hasSynergy);
    }

    // Draw golden tether lines between resonating items!
    for (const [a, b] of links) {
      const ca = this._getItemCenter(a);
      const cb = this._getItemCenter(b);
      ctx.save();
      ctx.strokeStyle = COLORS.amberCore;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = COLORS.amberCore;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(ca.x, ca.y);
      ctx.lineTo(cb.x, cb.y);
      ctx.stroke();
      ctx.restore();
    }

    // Tray items row (below bag grid, safely above ctaY=772)
    const trayY = gy + gridH + 10;
    const trayItemW = 68;
    const trayItemH = 48;
    const gap = 8;
    const showCount = Math.min(4, this.trayItems.length);
    const totalW = showCount * trayItemW + Math.max(0, showCount - 1) * gap;
    const startX = Math.round((LOGICAL_WIDTH - totalW) / 2);
    this.trayRects = [];

    for (let i = 0; i < showCount; i++) {
      const item = this.trayItems[i];
      const def = this.catalog[item.itemId];
      const rect = {
        x: startX + i * (trayItemW + gap),
        y: trayY,
        w: trayItemW,
        h: trayItemH,
      };
      this.trayRects.push({ uid: item.uid, rect });
      const selected = this.selectedTrayUid === item.uid;
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fillStyle = selected ? 'rgba(16, 185, 129, 0.2)' : COLORS.bgObsidian;
      ctx.fill();
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeStyle = selected ? COLORS.jadeSpirit : COLORS.borderJade;
      ctx.stroke();

      ctx.fillStyle = def?.color || COLORS.jadeBright;
      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def?.name || item.itemId, rect.x + rect.w / 2, rect.y + 21);
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = `600 10px ${FONT_FAMILY}`;
      ctx.fillText(`${item.w}×${item.h}`, rect.x + rect.w / 2, rect.y + 40);
    }

    if (this.trayItems.length === 0 && this.phase === 'prep') {
      ctx.save();
      ctx.fillStyle = COLORS.jadeBright;
      ctx.font = `700 12px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText('灵物已入袋 · 点击下方【开战】御剑诛妖', LOGICAL_WIDTH / 2, trayY + 26);
      ctx.restore();
    }

    // Bottom CTA Row (y: 774..824)
    const ctaY = hy + ZONES.HOT_H - 72;
    this.btnRotate = { x: 24, y: ctaY, w: 86, h: 48 };
    this.btnRefresh = { x: 118, y: ctaY, w: 96, h: 48 };
    this.btnBattle = { x: 222, y: ctaY, w: 144, h: 48 };

    const selectedItem = this.trayItems.find((t) => t.uid === this.selectedTrayUid);
    drawButton(ctx, this.btnRotate, '⟳ 旋转', {
      disabled: this.phase !== 'prep' || !selectedItem || selectedItem.w === selectedItem.h,
      fontSize: 13,
      radius: 12,
    });
    drawButton(ctx, this.btnRefresh, '灵物 10💎', {
      disabled: this.phase !== 'prep' || this.spiritStones < 10,
      fontSize: 12,
      radius: 12,
    });
    drawButton(ctx, this.btnBattle, this.phase === 'combat' ? '激战中...' : '⚔ 开战', {
      variant: 'jade',
      disabled: this.phase !== 'prep',
      fontSize: 16,
      radius: 12,
      pulse: this.phase === 'prep' && this.placedItems.length > 0,
      time: this.time,
    });

    // Lv1 0.4s Zero-Text Animated Hand-Pointer
    if (this.phase === 'prep' && this.level?.level === 1 && this.idleHintTimer >= 0.4) {
      if (this.placedItems.length === 0 && this.trayRects[0]) {
        const fromR = this.trayRects[0].rect;
        const centerCell = this._getCellRect(1, 1);
        drawHandPointer(
          ctx,
          this.time,
          { x: fromR.x + fromR.w / 2, y: fromR.y + fromR.h / 2 },
          { x: centerCell.x + centerCell.w / 2, y: centerCell.y + centerCell.h / 2 },
          '拖入剑阵'
        );
      } else if (this.placedItems.length > 0) {
        drawHandPointer(
          ctx,
          this.time,
          { x: this.btnBattle.x + this.btnBattle.w / 2, y: this.btnBattle.y + this.btnBattle.h / 2 },
          null,
          '点此开战'
        );
      }
    }
  }

  _drawItemTile(ctx, x, y, w, h, def, hasSynergy) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fillStyle = hasSynergy ? 'rgba(245, 158, 11, 0.22)' : 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.lineWidth = hasSynergy ? 2 : 1.4;
    ctx.strokeStyle = hasSynergy ? COLORS.amberCore : (def?.color || COLORS.jadeSpirit);
    ctx.stroke();

    ctx.fillStyle = hasSynergy ? COLORS.amberPale : (def?.color || COLORS.jadeBright);
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = def?.name || '灵物';
    ctx.fillText(label.slice(0, 4), x + w / 2, y + h / 2);
    ctx.restore();
  }

  _drawDragGhost(ctx) {
    const def = this.catalog[this.dragging.itemId];
    const wPx = this.dragging.w * this.cellSize;
    const hPx = this.dragging.h * this.cellSize;
    const gx = this.dragging.x - wPx / 2;
    const gy = this.dragging.y - 28 - hPx / 2;
    ctx.save();
    ctx.globalAlpha = 0.88;
    this._drawItemTile(ctx, gx, gy, wPx, hPx, def, false);
    ctx.restore();
  }

  _drawBottomSheet(ctx) {
    const sy = 500;
    const isWin = this.phase === 'won';
    const isPain = this.phase === 'pain_point';

    drawPanel(ctx, 20, sy, LOGICAL_WIDTH - 40, 312, {
      radius: 18,
      fill: 'rgba(18, 26, 43, 0.98)',
      stroke: isWin ? COLORS.amberCore : COLORS.crimsonTribulation,
      lineWidth: 2,
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = isWin ? COLORS.amberPale : COLORS.crimsonTribulation;
    ctx.font = `800 21px ${FONT_FAMILY}`;
    ctx.fillText(isWin ? '斩妖破境!' : isPain ? '经脉震裂' : '气血耗尽', LOGICAL_WIDTH / 2, sy + 44);

    ctx.fillStyle = isWin ? COLORS.jadeBright : COLORS.textMuted;
    ctx.font = `600 13px ${FONT_FAMILY}`;
    const reward = 20 + Math.min(30, this.level.level * 5);
    const sub = isWin
      ? `${this.level?.realm || '炼气期'} · 耗时 ${((Date.now() - this.levelStartMs) / 1000).toFixed(1)}s · +${reward} 灵石`
      : isPain
        ? (this.level?.adHookReason || '激活护脉血盾，立刻回血并触发万剑反杀！')
        : '调整剑丹相邻摆位触发【剑丹共鸣】再试一次';
    ctx.fillText(sub, LOGICAL_WIDTH / 2, sy + 78, LOGICAL_WIDTH - 76);
    ctx.restore();

    if (isPain) {
      this.btnSheetPrimary = { x: 40, y: sy + 118, w: LOGICAL_WIDTH - 80, h: 62 };
      drawButton(ctx, this.btnSheetPrimary, '📺 护脉血盾·反杀', {
        variant: 'gold',
        subLabel: '2s试炼立即激活',
        fontSize: 16,
        pulse: true,
        time: this.time,
      });

      this.btnSheetSecondary = { x: 60, y: sy + 202, w: LOGICAL_WIDTH - 120, h: 46 };
      drawButton(ctx, this.btnSheetSecondary, '重整储物袋', { fontSize: 14 });
    } else if (isWin) {
      this.btnSheetPrimary = { x: 40, y: sy + 124, w: LOGICAL_WIDTH - 80, h: 56 };
      drawButton(ctx, this.btnSheetPrimary, '下一关', {
        variant: 'jade',
        fontSize: 17,
        pulse: true,
        time: this.time,
      });

      this.btnSheetSecondary = { x: 70, y: sy + 198, w: LOGICAL_WIDTH - 140, h: 44 };
      drawButton(ctx, this.btnSheetSecondary, '再战本关', { fontSize: 14 });
    } else {
      this.btnSheetPrimary = { x: 40, y: sy + 132, w: LOGICAL_WIDTH - 80, h: 56 };
      drawButton(ctx, this.btnSheetPrimary, '重整储物袋', { variant: 'jade', fontSize: 16 });
      this.btnSheetSecondary = null;
    }
  }
}
