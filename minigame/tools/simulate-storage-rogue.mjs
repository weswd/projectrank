#!/usr/bin/env node
/**
 * Prototype A: 《苟道储物袋》 (storage-rogue)
 * Level Definition + 10,000-Run Headless Monte Carlo Simulator
 * Pure Node.js 24 ESM — ZERO external dependencies.
 *
 * Outputs: minigame/levels/storage-waves.json
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '../levels/storage-waves.json');

export const ITEM_CATALOG = {
  light_sword: {
    id: 'light_sword',
    name: '青锋飞剑',
    tag: 'sword',
    w: 1,
    h: 1,
    damage: 14,
    cooldown: 0.9,
    aoe: 1,
    color: '#10B981',
    desc: '轻灵飞剑，单格即插即战'
  },
  heavy_sword: {
    id: 'heavy_sword',
    name: '玄铁重剑',
    tag: 'sword',
    w: 1,
    h: 2,
    damage: 32,
    cooldown: 1.25,
    aoe: 1,
    color: '#34D399',
    desc: '重剑无锋，高伤穿甲'
  },
  spirit_pill: {
    id: 'spirit_pill',
    name: '回春灵丹',
    tag: 'pill',
    w: 1,
    h: 1,
    heal: 5,
    cooldown: 2.2,
    synergyBonusToSword: 0.35,
    color: '#F59E0B',
    desc: '剑丹共鸣：相邻飞剑伤害+35%，定时回血'
  },
  jade_talisman: {
    id: 'jade_talisman',
    name: '护脉玉符',
    tag: 'talisman',
    w: 1,
    h: 1,
    maxShield: 16,
    shieldRegen: 3,
    cooldown: 2.5,
    synergyBonusToPill: 0.3,
    color: '#38BDF8',
    desc: '开局护盾+定时补盾，强化相邻灵丹'
  },
  array_pearl: {
    id: 'array_pearl',
    name: '聚灵阵珠',
    tag: 'array',
    w: 1,
    h: 1,
    synergySpeedToAttack: 0.25,
    color: '#A855F7',
    desc: '阵法共振：相邻飞剑/雷印攻速+25%'
  },
  thunder_seal: {
    id: 'thunder_seal',
    name: '镇岳雷印',
    tag: 'seal',
    w: 2,
    h: 1,
    damage: 22,
    cooldown: 2.0,
    aoe: 3,
    color: '#EF4444',
    desc: '引动九霄雷法，同时轰击最多3名妖魔'
  }
};

export const AD_BLOODLINE_SHIELD = {
  id: 'bloodline_shield',
  name: '护脉血盾',
  ctaShort: '护脉血盾·反杀',
  healPct: 0.60,
  shieldGrant: 65,
  burstAoEDamage: 140,
  swordSpeedMultiplier: 1.65,
  durationSec: 6.0
};

export const STORAGE_LEVELS_CONFIG = [
  {
    level: 1,
    title: '初试灵袋·斩妖开脉',
    realm: '炼气一层',
    bagCols: 3,
    bagRows: 3,
    playerHp: 120,
    starterItems: ['light_sword', 'light_sword'],
    targetClearSec: 15,
    twist: 'zero_text_onboarding',
    twistDesc: '0-15秒无字引导：1x1飞剑拖入3x3储物袋即可自动御剑清场',
    adHookReason: null,
    adCtaShort: null,
    waves: [
      { delay: 0.5, enemy: '腐林妖狼', count: 3, hp: 38, dps: 1.4, isBoss: false },
      { delay: 6.0, enemy: '腐林妖狼', count: 4, hp: 42, dps: 1.6, isBoss: false }
    ]
  },
  {
    level: 2,
    title: '剑丹共鸣·灵脉觉醒',
    realm: '炼气三层',
    bagCols: 4,
    bagRows: 3,
    playerHp: 135,
    starterItems: ['light_sword', 'light_sword', 'spirit_pill', 'jade_talisman'],
    targetClearSec: 18,
    twist: 'sword_pill_resonance',
    twistDesc: '20%微创新：灵丹紧邻飞剑触发【剑丹共鸣】(+35%剑伤与续航)',
    adHookReason: null,
    adCtaShort: null,
    waves: [
      { delay: 0.5, enemy: '幽沼毒蝎', count: 4, hp: 52, dps: 2.9, isBoss: false },
      { delay: 7.5, enemy: '噬灵邪蝠', count: 5, hp: 56, dps: 3.1, isBoss: false }
    ]
  },
  {
    level: 3,
    title: '雷傀压境·护脉血劫',
    realm: '筑基凝丹劫',
    bagCols: 4,
    bagRows: 4,
    playerHp: 140,
    starterItems: ['light_sword', 'light_sword', 'heavy_sword', 'spirit_pill', 'jade_talisman'],
    targetClearSec: 26,
    twist: 'core_tribulation_boss',
    twistDesc: '5秒吸睛高潮：渡劫雷傀狂暴压境，绝境触发【护脉血盾】万剑反杀',
    adHookReason: '经脉受创濒危！激活【护脉血盾】抗下天雷并触发6秒万剑狂暴反杀',
    adCtaShort: '护脉血盾·反杀',
    waves: [
      { delay: 0.5, enemy: '噬灵邪蝠', count: 4, hp: 60, dps: 3.1, isBoss: false },
      { delay: 7.5, enemy: '傀儡石卫', count: 4, hp: 86, dps: 3.6, isBoss: false },
      { delay: 14.5, enemy: '渡劫雷傀', count: 1, hp: 545, dps: 19.0, isBoss: true }
    ]
  },
  {
    level: 4,
    title: '聚灵阵眼·剑阵加速',
    realm: '炼气七层',
    bagCols: 4,
    bagRows: 4,
    playerHp: 160,
    starterItems: ['light_sword', 'light_sword', 'heavy_sword', 'spirit_pill', 'array_pearl', 'jade_talisman'],
    targetClearSec: 24,
    twist: 'array_pearl_haste',
    twistDesc: '聚灵阵珠上线：邻格飞剑攻速+25%，体验高频御剑倾泻',
    adHookReason: null,
    adCtaShort: null,
    waves: [
      { delay: 0.5, enemy: '傀儡石卫', count: 5, hp: 88, dps: 3.4, isBoss: false },
      { delay: 9.0, enemy: '血煞巡山使', count: 3, hp: 195, dps: 6.8, isBoss: false }
    ]
  },
  {
    level: 5,
    title: '血煞围山·五气归宗',
    realm: '炼气圆满',
    bagCols: 5,
    bagRows: 4,
    playerHp: 165,
    starterItems: ['light_sword', 'heavy_sword', 'heavy_sword', 'spirit_pill', 'array_pearl', 'jade_talisman'],
    targetClearSec: 28,
    twist: 'elite_ambush',
    twistDesc: '双路血煞精英夹击，灵袋排阵决定清场效率',
    adHookReason: '血煞围阵！看广告开启【护脉血盾】逆转生死',
    adCtaShort: '护脉血盾·反杀',
    waves: [
      { delay: 0.5, enemy: '幽沼毒蝎', count: 5, hp: 82, dps: 3.2, isBoss: false },
      { delay: 8.0, enemy: '血煞巡山使', count: 3, hp: 175, dps: 5.8, isBoss: false },
      { delay: 16.5, enemy: '血煞统领', count: 1, hp: 640, dps: 21.0, isBoss: true }
    ]
  },
  {
    level: 6,
    title: '镇岳雷印·群妖震慑',
    realm: '筑基初期',
    bagCols: 5,
    bagRows: 4,
    playerHp: 180,
    starterItems: ['light_sword', 'heavy_sword', 'thunder_seal', 'spirit_pill', 'array_pearl', 'jade_talisman'],
    targetClearSec: 29,
    twist: 'thunder_aoe_unlock',
    twistDesc: '2x1镇岳雷印登场，横扫多目标兽潮',
    adHookReason: null,
    adCtaShort: null,
    waves: [
      { delay: 0.5, enemy: '噬灵邪蝠', count: 6, hp: 70, dps: 2.6, isBoss: false },
      { delay: 8.5, enemy: '阴冥剑奴', count: 4, hp: 135, dps: 4.5, isBoss: false },
      { delay: 17.0, enemy: '赤焰妖蟒', count: 1, hp: 545, dps: 17.0, isBoss: true }
    ]
  },
  {
    level: 7,
    title: '双丹护脉·妖蟒盘渊',
    realm: '筑基中期',
    bagCols: 5,
    bagRows: 4,
    playerHp: 190,
    starterItems: ['light_sword', 'heavy_sword', 'thunder_seal', 'spirit_pill', 'spirit_pill', 'array_pearl', 'jade_talisman'],
    targetClearSec: 31,
    twist: 'dual_pill_sustain',
    twistDesc: '双丹共鸣阵型，面对高频妖蟒持久拉锯',
    adHookReason: null,
    adCtaShort: null,
    waves: [
      { delay: 0.5, enemy: '阴冥剑奴', count: 5, hp: 125, dps: 4.0, isBoss: false },
      { delay: 9.0, enemy: '赤焰妖蟒', count: 2, hp: 280, dps: 8.6, isBoss: false },
      { delay: 18.0, enemy: '金甲尸将', count: 1, hp: 690, dps: 20.5, isBoss: true }
    ]
  },
  {
    level: 8,
    title: '玄冥剑阵·死斗尸将',
    realm: '筑基后期',
    bagCols: 5,
    bagRows: 5,
    playerHp: 205,
    starterItems: ['light_sword', 'light_sword', 'heavy_sword', 'thunder_seal', 'spirit_pill', 'array_pearl', 'jade_talisman', 'jade_talisman'],
    targetClearSec: 33,
    twist: 'five_by_five_bag_expansion',
    twistDesc: '5x5大储物袋扩容完成，多核心阵眼联动',
    adHookReason: '尸将破甲重击！启动【护脉血盾】保住道基并反杀',
    adCtaShort: '护脉血盾·反杀',
    waves: [
      { delay: 0.5, enemy: '傀儡石卫', count: 5, hp: 115, dps: 3.8, isBoss: false },
      { delay: 9.0, enemy: '阴冥剑奴', count: 4, hp: 165, dps: 5.5, isBoss: false },
      { delay: 18.0, enemy: '金甲尸将', count: 2, hp: 480, dps: 13.0, isBoss: true }
    ]
  },
  {
    level: 9,
    title: '九霄逼近·妖潮压顶',
    realm: '筑基圆满',
    bagCols: 5,
    bagRows: 5,
    playerHp: 215,
    starterItems: ['light_sword', 'heavy_sword', 'heavy_sword', 'thunder_seal', 'spirit_pill', 'spirit_pill', 'array_pearl', 'jade_talisman'],
    targetClearSec: 35,
    twist: 'high_pressure_swarm',
    twistDesc: '双重剑+雷印火力压制，检验阵珠与丹药站位优化',
    adHookReason: null,
    adCtaShort: null,
    waves: [
      { delay: 0.5, enemy: '赤焰妖蟒', count: 4, hp: 175, dps: 5.2, isBoss: false },
      { delay: 9.5, enemy: '血煞巡山使', count: 4, hp: 205, dps: 6.2, isBoss: false },
      { delay: 19.0, enemy: '渡劫雷傀·改', count: 1, hp: 900, dps: 24.5, isBoss: true }
    ]
  },
  {
    level: 10,
    title: '天魔叩关·筑基成道',
    realm: '半步结丹',
    bagCols: 5,
    bagRows: 5,
    playerHp: 230,
    starterItems: ['light_sword', 'light_sword', 'heavy_sword', 'heavy_sword', 'thunder_seal', 'spirit_pill', 'spirit_pill', 'array_pearl', 'jade_talisman'],
    targetClearSec: 38,
    twist: 'stage_boss_finale',
    twistDesc: '十关终极试炼：满袋万剑合阵硬撼化形天魔尊',
    adHookReason: '天魔蚀脉！激活【护脉血盾】迎战化形天魔尊终极狂暴',
    adCtaShort: '护脉血盾·反杀',
    waves: [
      { delay: 0.5, enemy: '阴冥剑奴', count: 6, hp: 148, dps: 4.2, isBoss: false },
      { delay: 10.0, enemy: '金甲尸将', count: 2, hp: 375, dps: 10.2, isBoss: false },
      { delay: 20.0, enemy: '化形天魔尊', count: 1, hp: 1110, dps: 26.5, isBoss: true }
    ]
  }
];

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canPlace(grid, cols, rows, x, y, w, h) {
  if (x + w > cols || y + h > rows) return false;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (grid[(y + dy) * cols + (x + dx)] !== -1) return false;
    }
  }
  return true;
}

function placeItem(grid, cols, x, y, w, h, idx) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      grid[(y + dy) * cols + (x + dx)] = idx;
    }
  }
}

function buildPlacements(levelCfg, strategy, rng) {
  const { bagCols: cols, bagRows: rows, starterItems } = levelCfg;
  const grid = new Array(cols * rows).fill(-1);
  const placed = [];

  // Sort larger items first so they fit reliably
  const items = starterItems
    .map((id, idx) => ({ id, idx, def: ITEM_CATALOG[id] }))
    .sort((a, b) => (b.def.w * b.def.h) - (a.def.w * a.def.h));

  for (const entry of items) {
    const { w, h } = entry.def;
    const candidates = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (canPlace(grid, cols, rows, x, y, w, h)) {
          candidates.push({ x, y, w, h });
        }
        if (w !== h && canPlace(grid, cols, rows, x, y, h, w)) {
          candidates.push({ x, y, w: h, h: w });
        }
      }
    }
    if (candidates.length === 0) continue;

    let chosen;
    if (strategy === 'random') {
      chosen = candidates[Math.floor(rng() * candidates.length)];
    } else {
      // Score candidates by orthogonal adjacency to already-placed items
      let bestScore = -1;
      let topList = [];
      for (const c of candidates) {
        let adjScore = 0;
        for (const p of placed) {
          const isAdj = areRectsOrthogonallyAdjacent(c, p);
          if (!isAdj) continue;
          const t1 = entry.def.tag;
          const t2 = p.def.tag;
          if ((t1 === 'sword' && (t2 === 'pill' || t2 === 'array')) ||
              ((t1 === 'pill' || t1 === 'array') && t2 === 'sword') ||
              (t1 === 'seal' && t2 === 'array') ||
              (t1 === 'array' && t2 === 'seal') ||
              (t1 === 'talisman' && t2 === 'pill') ||
              (t1 === 'pill' && t2 === 'talisman')) {
            adjScore += 3;
          } else {
            adjScore += 0.5;
          }
        }
        // Average players sometimes pick suboptimal slots; smart players pick top
        const jitter = strategy === 'average' ? rng() * 2.5 : rng() * 0.25;
        const score = adjScore + jitter;
        if (score > bestScore) {
          bestScore = score;
          topList = [c];
        }
      }
      chosen = topList[0];
    }

    placeItem(grid, cols, chosen.x, chosen.y, chosen.w, chosen.h, placed.length);
    placed.push({ ...chosen, def: entry.def });
  }

  return placed;
}

function areRectsOrthogonallyAdjacent(a, b) {
  const horizAdj = (a.x + a.w === b.x || b.x + b.w === a.x) && (a.y < b.y + b.h && b.y < a.y + a.h);
  const vertAdj = (a.y + a.h === b.y || b.y + b.h === a.y) && (a.x < b.x + b.w && b.x < a.x + a.w);
  return horizAdj || vertAdj;
}

function computeSynergyStats(placed) {
  let startShield = 0;
  const activeItems = placed.map((item, idx) => {
    let dmgMult = 1.0;
    let speedMult = 1.0;
    let healMult = 1.0;

    for (let j = 0; j < placed.length; j++) {
      if (idx === j) continue;
      if (!areRectsOrthogonallyAdjacent(item, placed[j])) continue;
      const other = placed[j].def;
      if (item.def.tag === 'sword' && other.tag === 'pill') {
        dmgMult += other.synergyBonusToSword || 0.35;
      }
      if ((item.def.tag === 'sword' || item.def.tag === 'seal') && other.tag === 'array') {
        speedMult += other.synergySpeedToAttack || 0.25;
      }
      if (item.def.tag === 'pill' && other.tag === 'talisman') {
        healMult += other.synergyBonusToPill || 0.30;
      }
    }

    if (item.def.maxShield) startShield += item.def.maxShield;

    return {
      def: item.def,
      dmgMult,
      speedMult,
      healMult,
      timer: (item.def.cooldown || 2.0) * 0.35 // fast initial cast
    };
  });

  return { activeItems, startShield };
}

/**
 * Simulates a single combat run for a level configuration.
 */
export function simulateSingleRun(levelCfg, { useAdShield = false, rng }) {
  // Realistic player skill mix: 15% random, 55% average, 30% synergy-aware
  const r = rng();
  const strategy = r < 0.15 ? 'random' : r < 0.70 ? 'average' : 'smart';
  const placed = buildPlacements(levelCfg, strategy, rng);
  const { activeItems, startShield } = computeSynergyStats(placed);

  // Per-run variance (player reaction / enemy crit / attack jitter)
  const enemyDpsVariance = 0.85 + rng() * 0.32; // [0.85, 1.17]
  const playerCritLuck = 0.90 + rng() * 0.22;   // [0.90, 1.12]

  let hp = levelCfg.playerHp;
  const maxHp = levelCfg.playerHp;
  let shield = startShield;
  let adTriggered = false;
  let adBuffTimer = 0;

  const waveQueue = levelCfg.waves.map(w => ({ ...w, spawned: false }));
  const enemies = [];

  const dt = 0.25;
  let t = 0;
  const maxTime = 90;

  while (t < maxTime) {
    t += dt;

    // Spawn due waves
    for (const w of waveQueue) {
      if (!w.spawned && t >= w.delay) {
        w.spawned = true;
        for (let k = 0; k < w.count; k++) {
          enemies.push({
            hp: w.hp,
            dps: w.dps * enemyDpsVariance,
            isBoss: w.isBoss
          });
        }
      }
    }

    const allSpawned = waveQueue.every(w => w.spawned);
    if (allSpawned && enemies.length === 0) {
      return {
        win: true,
        timeSec: t,
        hpRemainingPct: Math.max(0, hp / maxHp),
        adTriggered,
        strategy
      };
    }

    if (adBuffTimer > 0) {
      adBuffTimer = Math.max(0, adBuffTimer - dt);
    }

    // Player items tick
    for (const item of activeItems) {
      const rate = (adBuffTimer > 0 && (item.def.tag === 'sword' || item.def.tag === 'seal'))
        ? item.speedMult * AD_BLOODLINE_SHIELD.swordSpeedMultiplier
        : item.speedMult;

      item.timer -= dt * rate;
      if (item.timer <= 0) {
        item.timer += item.def.cooldown;

        if (item.def.damage && enemies.length > 0) {
          const isCrit = rng() < 0.16;
          const dmg = item.def.damage * item.dmgMult * playerCritLuck * (isCrit ? 1.5 : 1.0);
          const targets = Math.min(item.def.aoe || 1, enemies.length);
          for (let ti = 0; ti < targets; ti++) {
            enemies[ti].hp -= dmg;
          }
          // Remove defeated enemies
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            if (enemies[ei].hp <= 0) enemies.splice(ei, 1);
          }
        }

        if (item.def.heal) {
          hp = Math.min(maxHp, hp + item.def.heal * item.healMult);
        }

        if (item.def.shieldRegen) {
          shield = Math.min(60, shield + item.def.shieldRegen);
        }
      }
    }

    // Check early clear right after attack
    if (allSpawned && enemies.length === 0) {
      return {
        win: true,
        timeSec: t,
        hpRemainingPct: Math.max(0, hp / maxHp),
        adTriggered,
        strategy
      };
    }

    // Enemies attack
    let incoming = 0;
    for (const e of enemies) {
      incoming += e.dps * dt;
    }

    if (incoming > 0) {
      if (shield >= incoming) {
        shield -= incoming;
      } else {
        const bleed = incoming - shield;
        shield = 0;
        hp -= bleed;
      }
    }

    // Check lethal / Ad Bloodline Shield trigger
    if (hp <= 0) {
      if (useAdShield && !adTriggered) {
        adTriggered = true;
        hp = Math.round(maxHp * AD_BLOODLINE_SHIELD.healPct);
        shield += AD_BLOODLINE_SHIELD.shieldGrant;
        adBuffTimer = AD_BLOODLINE_SHIELD.durationSec;
        // Counter-storm AoE burst
        for (let ei = enemies.length - 1; ei >= 0; ei--) {
          enemies[ei].hp -= AD_BLOODLINE_SHIELD.burstAoEDamage;
          if (enemies[ei].hp <= 0) enemies.splice(ei, 1);
        }
      } else {
        return {
          win: false,
          timeSec: t,
          hpRemainingPct: 0,
          adTriggered,
          strategy
        };
      }
    }
  }

  return {
    win: false,
    timeSec: maxTime,
    hpRemainingPct: 0,
    adTriggered,
    strategy
  };
}

export function runMonteCarloForLevel(levelCfg, runsPerMode = 10000, seedBase = 9001) {
  const rngBase = createRng(seedBase + levelCfg.level * 1009);
  const rngAd = createRng(seedBase + 55555 + levelCfg.level * 1009);

  let baseWins = 0;
  let baseClearTimeSum = 0;
  let baseHpSum = 0;

  let adWins = 0;
  let adClearTimeSum = 0;
  let adTriggeredCount = 0;

  for (let i = 0; i < runsPerMode; i++) {
    const resBase = simulateSingleRun(levelCfg, { useAdShield: false, rng: rngBase });
    if (resBase.win) {
      baseWins++;
      baseClearTimeSum += resBase.timeSec;
      baseHpSum += resBase.hpRemainingPct;
    }

    const resAd = simulateSingleRun(levelCfg, { useAdShield: true, rng: rngAd });
    if (resAd.win) {
      adWins++;
      adClearTimeSum += resAd.timeSec;
    }
    if (resAd.adTriggered) adTriggeredCount++;
  }

  return {
    runs: runsPerMode,
    baseWinRate: Number(((baseWins / runsPerMode) * 100).toFixed(2)),
    adWinRate: Number(((adWins / runsPerMode) * 100).toFixed(2)),
    adTriggerRate: Number(((adTriggeredCount / runsPerMode) * 100).toFixed(2)),
    avgClearTimeSec: baseWins > 0 ? Number((baseClearTimeSum / baseWins).toFixed(2)) : null,
    avgAdClearTimeSec: adWins > 0 ? Number((adClearTimeSum / adWins).toFixed(2)) : null,
    avgHpRemainingPct: baseWins > 0 ? Number(((baseHpSum / baseWins) * 100).toFixed(1)) : 0
  };
}

export function generateAndSimulateStorageWaves(runsPerLevel = 10000) {
  const startMs = Date.now();
  const levels = [];

  console.log(`[storage-sim] Running ${runsPerLevel.toLocaleString()} Monte Carlo simulations per level (Lv1-10)...`);

  for (const cfg of STORAGE_LEVELS_CONFIG) {
    const stats = runMonteCarloForLevel(cfg, runsPerLevel);
    levels.push({
      ...cfg,
      simStats: stats
    });
    console.log(
      `  Lv${cfg.level} (${cfg.bagCols}x${cfg.bagRows}, ${cfg.realm}): ` +
      `baseWin=${stats.baseWinRate}% | adWin=${stats.adWinRate}% | ` +
      `avgClear=${stats.avgClearTimeSec}s | avgHP=${stats.avgHpRemainingPct}%`
    );
  }

  const payload = {
    gameId: 'storage-rogue',
    gameTitle: '苟道储物袋',
    version: '1.0.0',
    totalLevels: levels.length,
    simulationRunsPerLevel: runsPerLevel,
    itemsCatalog: ITEM_CATALOG,
    adBloodlineShield: AD_BLOODLINE_SHIELD,
    levels
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`[storage-sim] Saved ${OUT_PATH} (${Date.now() - startMs}ms)`);

  return payload;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateAndSimulateStorageWaves(10000);
}
