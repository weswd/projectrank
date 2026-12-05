export const LOGICAL_WIDTH = 390;
export const LOGICAL_HEIGHT = 844;

// Vertical Zone Partitioning (390x844 9:16)
export const ZONES = {
  TOP_Y: 0,
  TOP_H: 126,       // Top 15%: Switcher + Realm/HP/Spirit-Stone HUD
  STAGE_Y: 126,
  STAGE_H: 338,     // Middle 40%: Live Canvas Visual Stage & Climax FX
  HOT_Y: 464,
  HOT_H: 380,       // Bottom 45%: One-Handed Thumb Hot-Zone
};

export const COLORS = {
  bgVoid: '#060911',
  bgObsidian: '#0B101B',
  bgInkPanel: '#121A2B',
  bgInkElevated: '#1A253C',
  borderJade: 'rgba(16, 185, 129, 0.28)',
  borderJadeStrong: 'rgba(16, 185, 129, 0.72)',
  borderGold: 'rgba(245, 158, 11, 0.55)',
  borderCrimson: 'rgba(239, 68, 68, 0.75)',
  jadeSpirit: '#10B981',
  jadeBright: '#34D399',
  amberCore: '#F59E0B',
  amberPale: '#FDE68A',
  crimsonTribulation: '#EF4444',
  indigoEssence: '#6366F1',
  textPrimary: '#F1F5F9',
  textMuted: '#94A3B8',
};

export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';

// Prototype B Essence Palette (Colorblind-Safe + Daoist Glyph)
export const ESSENCES = {
  wood:    { id: 'wood',    name: '青木灵露', hex: '#10B981', light: '#6EE7B7', dark: '#047857', glyph: '木' },
  fire:    { id: 'fire',    name: '赤火丹煞', hex: '#EF4444', light: '#FCA5A5', dark: '#B91C1C', glyph: '火' },
  water:   { id: 'water',   name: '玄水真液', hex: '#0EA5E9', light: '#7DD3FC', dark: '#0369A1', glyph: '水' },
  metal:   { id: 'metal',   name: '庚金剑髓', hex: '#F59E0B', light: '#FDE68A', dark: '#B45309', glyph: '金' },
  thunder: { id: 'thunder', name: '紫霄雷精', hex: '#8B5CF6', light: '#C4B5FD', dark: '#6D28D9', glyph: '雷' },
  earth:   { id: 'earth',   name: '戊土灵浆', hex: '#D97706', light: '#FCD34D', dark: '#92400E', glyph: '土' },
};

const ESSENCE_ALIAS = {
  1: 'wood', '1': 'wood', wood: 'wood', qingmu: 'wood', 青木: 'wood', 木: 'wood', green: 'wood',
  2: 'fire', '2': 'fire', fire: 'fire', chihuo: 'fire', 赤火: 'fire', 火: 'fire', red: 'fire',
  3: 'water', '3': 'water', water: 'water', xuanshui: 'water', 玄水: 'water', 水: 'water', blue: 'water',
  4: 'metal', '4': 'metal', metal: 'metal', gengjin: 'metal', 庚金: 'metal', 金: 'metal', gold: 'metal', amber: 'metal',
  5: 'thunder', '5': 'thunder', thunder: 'thunder', zixiao: 'thunder', 紫霄: 'thunder', 雷: 'thunder', purple: 'thunder',
  6: 'earth', '6': 'earth', earth: 'earth', wutu: 'earth', 戊土: 'earth', 土: 'earth', brown: 'earth',
};

export function resolveEssence(key) {
  const normalized = ESSENCE_ALIAS[String(key).toLowerCase()] || ESSENCE_ALIAS[key];
  if (normalized && ESSENCES[normalized]) return ESSENCES[normalized];
  const list = Object.values(ESSENCES);
  let hash = 0;
  const s = String(key);
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0;
  return list[Math.abs(hash) % list.length];
}

export const REALM_NAMES = [
  '凡胎境',
  '炼气一层', '炼气二层', '炼气三层', '炼气四层', '炼气五层',
  '炼气六层', '炼气七层', '炼气八层', '炼气九层', '筑基初期',
];

export function getRealmForLevel(level) {
  if (level <= 0) return REALM_NAMES[0];
  if (level <= 10) return REALM_NAMES[level];
  if (level <= 30) return '筑基中期';
  if (level <= 60) return '结丹初期';
  if (level <= 90) return '结丹圆满';
  return '元婴初成';
}

export function prefersReducedMotion() {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}
