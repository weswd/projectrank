#!/usr/bin/env node
/**
 * 100x AI Level Factory for Prototype B: 《废灵根淬丹录》 (alchemy-sort)
 * Pure Node.js 24 ESM — ZERO external dependencies.
 *
 * Generates: minigame/levels/alchemy-levels.json (Levels 1-100)
 * - Levels 1-10: Hand-crafted / curated progression with exact BFS verification
 * - Levels 11-100: Deterministically seeded procedural puzzles verified by canonical BFS
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '../levels/alchemy-levels.json');

export const ESSENCE_CATALOG = [
  { id: 'azure_herb',   name: '青露草液', color: '#10B981', glow: '#34D399', element: '木' },
  { id: 'crimson_core', name: '赤炎丹砂', color: '#EF4444', glow: '#F87171', element: '火' },
  { id: 'amber_marrow', name: '玄金玉髓', color: '#F59E0B', glow: '#FBBF24', element: '金' },
  { id: 'indigo_dew',   name: '幽冥寒露', color: '#3B82F6', glow: '#60A5FA', element: '水' },
  { id: 'violet_lotus', name: '紫霄莲汁', color: '#A855F7', glow: '#C084FC', element: '雷' },
  { id: 'jade_spirit',  name: '碧落灵浆', color: '#14B8A6', glow: '#2DD4BF', element: '风' },
  { id: 'frost_crystal',name: '玄冰真水', color: '#38BDF8', glow: '#7DD3FC', element: '冰' },
  { id: 'blood_ginseng',name: '龙血参液', color: '#F43F5E', glow: '#FB7185', element: '血' },
  { id: 'gold_qi',      name: '太乙庚金', color: '#EAB308', glow: '#FACC15', element: '庚' },
  { id: 'void_ink',     name: '太虚墨液', color: '#64748B', glow: '#94A3B8', element: '暗' }
];

// Deterministic Mulberry32 PRNG
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isUniform(vial) {
  if (vial.length === 0) return true;
  const first = vial[0];
  for (let i = 1; i < vial.length; i++) {
    if (vial[i] !== first) return false;
  }
  return true;
}

export function isSolved(vials, capacity) {
  for (const v of vials) {
    if (v.length === 0) continue;
    if (v.length !== capacity || !isUniform(v)) return false;
  }
  return true;
}

function canonicalKey(vials) {
  const parts = new Array(vials.length);
  for (let i = 0; i < vials.length; i++) {
    parts[i] = vials[i].join(',');
  }
  parts.sort();
  return parts.join('|');
}

function countContiguousTop(vial) {
  if (vial.length === 0) return 0;
  const top = vial[vial.length - 1];
  let count = 1;
  for (let i = vial.length - 2; i >= 0; i--) {
    if (vial[i] === top) count++;
    else break;
  }
  return count;
}

/**
 * Exact canonical BFS solver for alchemy-sort.
 * Returns { solvable, optimalMoves, firstMoves, statesExplored }
 */
export function solveAlchemyBFS(initialVials, capacity = 4, maxStates = 60000) {
  const start = initialVials.map(v => v.slice());
  if (isSolved(start, capacity)) {
    return { solvable: true, optimalMoves: 0, firstMoves: [], statesExplored: 1 };
  }

  const visited = new Set();
  visited.add(canonicalKey(start));

  const queue = [{ vials: start, moves: 0, path: [] }];
  let head = 0;

  while (head < queue.length) {
    const { vials, moves, path } = queue[head++];
    if (visited.size > maxStates) {
      return { solvable: false, optimalMoves: -1, firstMoves: [], statesExplored: visited.size, reason: 'state_budget_exceeded' };
    }

    let usedEmptyTarget = false;

    for (let i = 0; i < vials.length; i++) {
      const from = vials[i];
      if (from.length === 0) continue;
      // Do not break apart an already-completed vial
      if (from.length === capacity && isUniform(from)) continue;

      const fromUniform = isUniform(from);
      const topColor = from[from.length - 1];
      const topCount = countContiguousTop(from);

      for (let j = 0; j < vials.length; j++) {
        if (i === j) continue;
        const to = vials[j];
        if (to.length >= capacity) continue;

        if (to.length === 0) {
          // Moving an entire uniform vial into an empty vial is a no-op
          if (fromUniform) continue;
          // Only try one empty vial per source to avoid symmetry blowup
          if (usedEmptyTarget) continue;
        } else {
          if (to[to.length - 1] !== topColor) continue;
        }

        const space = capacity - to.length;
        const pourCount = topCount < space ? topCount : space;

        const nextVials = vials.map(v => v.slice());
        for (let k = 0; k < pourCount; k++) {
          nextVials[j].push(nextVials[i].pop());
        }

        const nextPath = path.length < 4 ? [...path, { from: i, to: j, essence: topColor, count: pourCount }] : path;

        if (isSolved(nextVials, capacity)) {
          return {
            solvable: true,
            optimalMoves: moves + 1,
            firstMoves: nextPath,
            statesExplored: visited.size
          };
        }

        const key = canonicalKey(nextVials);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ vials: nextVials, moves: moves + 1, path: nextPath });
        }

        if (to.length === 0) {
          usedEmptyTarget = true;
        }
      }
      usedEmptyTarget = false;
    }
  }

  return { solvable: false, optimalMoves: -1, firstMoves: [], statesExplored: visited.size, reason: 'exhausted' };
}

function getRealmForLevel(level) {
  if (level <= 1) return '炼气一层';
  if (level === 2) return '炼气三层';
  if (level === 3) return '筑基凝丹劫';
  if (level <= 5) return `炼气${['四','五','六','七','八','九','圆满'][Math.min(6, level - 1)]}`;
  if (level <= 10) return ['筑基初期', '筑基中期', '筑基后期', '筑基圆满', '半步结丹'][level - 6];
  if (level <= 25) return `结丹${level <= 15 ? '初期' : level <= 20 ? '中期' : '后期'}`;
  if (level <= 45) return `元婴${level <= 32 ? '初期' : level <= 38 ? '中期' : '后期'}`;
  if (level <= 65) return `化神${level <= 52 ? '初期' : level <= 58 ? '中期' : '后期'}`;
  if (level <= 80) return `炼虚${level <= 70 ? '初期' : level <= 75 ? '中期' : '后期'}`;
  if (level <= 95) return `合体${level <= 85 ? '初期' : level <= 90 ? '中期' : '后期'}`;
  return level < 100 ? '大乘巅峰' : '九天飞升劫';
}

function generateRandomCandidate(essenceIds, emptyVials, capacity, rng) {
  const pool = [];
  for (const id of essenceIds) {
    for (let c = 0; c < capacity; c++) pool.push(id);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const vials = [];
  for (let v = 0; v < essenceIds.length; v++) {
    const slice = pool.slice(v * capacity, (v + 1) * capacity);
    if (isUniform(slice)) return null;
    vials.push(slice);
  }
  for (let e = 0; e < emptyVials; e++) {
    vials.push([]);
  }
  return vials;
}

function findSolvableLevel({ level, essenceCount, emptyVials, capacity = 4, minMoves, maxMoves, seedOffset = 0 }) {
  const essenceIds = ESSENCE_CATALOG.slice(0, essenceCount).map(e => e.id);
  const rng = createRng(20261206 + level * 7919 + seedOffset * 101);

  for (let attempt = 0; attempt < 500; attempt++) {
    const vials = generateRandomCandidate(essenceIds, emptyVials, capacity, rng);
    if (!vials) continue;
    const res = solveAlchemyBFS(vials, capacity, 45000);
    if (res.solvable && res.optimalMoves >= minMoves && res.optimalMoves <= maxMoves) {
      return { vials, solver: res };
    }
  }
  throw new Error(`Failed to generate solvable level ${level} (essences=${essenceCount}, empty=${emptyVials}, moves=${minMoves}-${maxMoves})`);
}

function buildHandcraftedLevels1To10() {
  const capacity = 4;
  const specs = [
    {
      level: 1,
      title: '初入丹房·聚气洗髓',
      realm: '炼气一层',
      vials: [
        ['azure_herb', 'azure_herb', 'azure_herb', 'crimson_core'],
        ['crimson_core', 'crimson_core', 'crimson_core', 'azure_herb'],
        []
      ],
      twist: 'zero_text_onboarding',
      twistDesc: '0-15秒无字引导：点击任意药瓶即可倾倒同色灵液',
      adHookReason: null,
      adExtraVials: 0
    },
    {
      level: 2,
      title: '灵脉淬纯·一气共鸣',
      realm: '炼气三层',
      vials: [
        ['azure_herb', 'azure_herb', 'crimson_core', 'amber_marrow'],
        ['crimson_core', 'crimson_core', 'amber_marrow', 'azure_herb'],
        ['amber_marrow', 'amber_marrow', 'azure_herb', 'crimson_core'],
        []
      ],
      twist: 'purity_resonance',
      twistDesc: '淬纯共鸣：每注满一瓶纯灵液即引发丹炉灵气震荡，自动提升灵根纯度',
      adHookReason: null,
      adExtraVials: 0
    },
    {
      level: 3,
      title: '金丹雷劫·九死凝丹',
      realm: '筑基凝丹劫',
      vials: [
        ['azure_herb', 'crimson_core', 'amber_marrow', 'indigo_dew'],
        ['indigo_dew', 'azure_herb', 'crimson_core', 'amber_marrow'],
        ['amber_marrow', 'indigo_dew', 'azure_herb', 'crimson_core'],
        ['crimson_core', 'amber_marrow', 'indigo_dew', 'azure_herb'],
        []
      ],
      twist: 'core_tribulation',
      twistDesc: '凝丹天劫高潮：单空炉高压博弈，每成一丹劈落渡劫金雷',
      adHookReason: '炉温失控险些炸炉！激活【太乙备用丹炉】额外+1空瓶稳渡凝丹劫',
      adExtraVials: 1
    },
    {
      level: 4,
      title: '双炉并济·培元固本',
      realm: '炼气七层',
      essenceCount: 4,
      emptyVials: 2,
      minMoves: 9,
      maxMoves: 13,
      twist: 'dual_cauldron_flow',
      twistDesc: '双空炉调息节奏，巩固四象灵液分馏',
      adHookReason: null,
      adExtraVials: 0
    },
    {
      level: 5,
      title: '五行缺一·筑基试炼',
      realm: '炼气圆满',
      essenceCount: 5,
      emptyVials: 1,
      minMoves: 12,
      maxMoves: 16,
      twist: 'five_elements_pressure',
      twistDesc: '五行灵液首聚一炉，紫霄雷液加入淬炼',
      adHookReason: '五行逆冲！看广告开启【护炉灵犀】解锁额外1个空丹瓶',
      adExtraVials: 1
    },
    {
      level: 6,
      title: '青莲初绽·灵液分流',
      realm: '筑基初期',
      essenceCount: 5,
      emptyVials: 1,
      minMoves: 13,
      maxMoves: 17,
      twist: 'purity_resonance',
      twistDesc: '淬纯连击触发双倍丹元回复',
      adHookReason: null,
      adExtraVials: 0
    },
    {
      level: 7,
      title: '七星连炉·碧落归元',
      realm: '筑基中期',
      essenceCount: 5,
      emptyVials: 2,
      minMoves: 14,
      maxMoves: 18,
      twist: 'seven_star_array',
      twistDesc: '七瓶连阵布局，步数与空间统筹',
      adHookReason: null,
      adExtraVials: 0
    },
    {
      level: 8,
      title: '玄冥侵蚀·清浊辨微',
      realm: '筑基后期',
      essenceCount: 5,
      emptyVials: 2,
      minMoves: 15,
      maxMoves: 19,
      twist: 'purity_resonance',
      twistDesc: '多色深层交叉，考验预判两步后的空位',
      adHookReason: '丹毒淤积卡壳？召唤【净世青莲瓶】多1空位破局',
      adExtraVials: 1
    },
    {
      level: 9,
      title: '六脉汇流·半步结丹',
      realm: '筑基圆满',
      essenceCount: 6,
      emptyVials: 1,
      minMoves: 16,
      maxMoves: 21,
      twist: 'core_tribulation',
      twistDesc: '六灵液极窄空间淬炼，每一倾倒决定生死',
      adHookReason: null,
      adExtraVials: 0
    },
    {
      level: 10,
      title: '伪丹破障·大道初成',
      realm: '半步结丹',
      essenceCount: 6,
      emptyVials: 1,
      minMoves: 17,
      maxMoves: 23,
      twist: 'stage_boss_tribulation',
      twistDesc: '前十关终章大劫：六系淬丹登顶筑基圆满',
      adHookReason: '突破在即！启用【聚灵备鼎】+1空瓶完成筑基圆满大成',
      adExtraVials: 1
    }
  ];

  const results = [];
  for (const spec of specs) {
    let vials = spec.vials;
    let solver;
    if (vials) {
      solver = solveAlchemyBFS(vials, capacity, 60000);
      if (!solver.solvable) {
        throw new Error(`Hand-crafted Level ${spec.level} failed BFS verification!`);
      }
    } else {
      const gen = findSolvableLevel({
        level: spec.level,
        essenceCount: spec.essenceCount,
        emptyVials: spec.emptyVials,
        capacity,
        minMoves: spec.minMoves,
        maxMoves: spec.maxMoves
      });
      vials = gen.vials;
      solver = gen.solver;
    }

    const essenceSet = new Set(vials.flat());
    results.push({
      level: spec.level,
      title: spec.title,
      realm: spec.realm,
      vialCount: vials.length,
      essenceCount: essenceSet.size,
      emptyVials: vials.filter(v => v.length === 0).length,
      capacity,
      vials,
      optimalMoves: solver.optimalMoves,
      parMoves: Math.ceil(solver.optimalMoves * 1.45),
      firstMoveHint: solver.firstMoves[0] || null,
      twist: spec.twist,
      twistDesc: spec.twistDesc,
      purityReward: spec.level >= 2 ? { heatCool: 25, undoBonus: 1, spiritStones: 5 + spec.level } : null,
      adHookReason: spec.adHookReason,
      adCtaShort: spec.adExtraVials > 0 ? '备用丹炉 +1' : null,
      adExtraVials: spec.adExtraVials
    });
  }
  return results;
}

function buildProceduralLevels11To100() {
  const capacity = 4;
  const levels = [];
  const titlePrefixes = ['青云试丹', '幽谷炼髓', '灵脉淬元', '雷劫锻炉', '玄冰封灵', '赤炎凝真', '太虚化气', '星辰洗丹', '九转归元'];

  for (let level = 11; level <= 100; level++) {
    let essenceCount;
    let emptyVials;
    let minMoves;
    let maxMoves;

    if (level <= 20) {
      essenceCount = 5;
      emptyVials = 2;
      minMoves = 14;
      maxMoves = 21;
    } else if (level <= 40) {
      essenceCount = 6;
      emptyVials = 2;
      minMoves = 18;
      maxMoves = 26;
    } else if (level <= 65) {
      essenceCount = 7;
      emptyVials = 2;
      minMoves = 22;
      maxMoves = 31;
    } else if (level <= 85) {
      essenceCount = 8;
      emptyVials = 2;
      minMoves = 25;
      maxMoves = 36;
    } else {
      essenceCount = level >= 95 ? 9 : 8;
      emptyVials = 2;
      minMoves = 26;
      maxMoves = 40;
    }

    const { vials, solver } = findSolvableLevel({
      level,
      essenceCount,
      emptyVials,
      capacity,
      minMoves,
      maxMoves
    });

    const isMilestone = level % 5 === 0;
    const isMajorTribulation = level % 10 === 0;
    const prefix = titlePrefixes[(level - 11) % titlePrefixes.length];

    levels.push({
      level,
      title: `${prefix}·第${level}重`,
      realm: getRealmForLevel(level),
      vialCount: vials.length,
      essenceCount,
      emptyVials,
      capacity,
      vials,
      optimalMoves: solver.optimalMoves,
      parMoves: Math.ceil(solver.optimalMoves * 1.5),
      firstMoveHint: solver.firstMoves[0] || null,
      twist: isMajorTribulation ? 'core_tribulation' : isMilestone ? 'purity_resonance' : 'standard_refine',
      twistDesc: isMajorTribulation
        ? '境界突破天劫关：多系灵液交织淬炼'
        : isMilestone
          ? '淬纯共鸣关：满瓶即赠额外灵石'
          : '常规淬丹修炼，稳固当前境界',
      purityReward: { heatCool: 20, undoBonus: isMilestone ? 1 : 0, spiritStones: 5 + Math.floor(level / 2) },
      adHookReason: isMilestone ? '灵炉压力骤增：观看激励可临时扩容+1备用丹瓶' : null,
      adCtaShort: isMilestone ? '备用丹炉 +1' : null,
      adExtraVials: isMilestone ? 1 : 0
    });
  }
  return levels;
}

export function generateAllAlchemyLevels() {
  const startMs = Date.now();
  const handCrafted = buildHandcraftedLevels1To10();
  const procedural = buildProceduralLevels11To100();
  const levels = [...handCrafted, ...procedural];

  const payload = {
    gameId: 'alchemy-sort',
    gameTitle: '废灵根淬丹录',
    version: '1.0.0',
    vialOrder: 'bottom-to-top',
    totalLevels: levels.length,
    essencesMeta: ESSENCE_CATALOG,
    levels
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  const elapsed = Date.now() - startMs;
  console.log(`[alchemy-factory] Generated ${levels.length} BFS-verified levels -> ${OUT_PATH} (${elapsed}ms)`);
  for (let i = 0; i < 10; i++) {
    const l = levels[i];
    console.log(`  Lv${l.level}: vials=${l.vialCount} essences=${l.essenceCount} empty=${l.emptyVials} optimalMoves=${l.optimalMoves} (${l.realm})`);
  }
  return payload;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateAllAlchemyLevels();
}
