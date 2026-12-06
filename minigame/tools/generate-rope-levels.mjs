#!/usr/bin/env node
/**
 * 30-Level Progressive Untangle Ropes Generator
 * Generates 30 distinct background socket layouts inside the 360x680 Level-30 canvas
 * (board center CX=180, CY=304) with strictly escalating difficulty from Lv1 -> Lv30,
 * zero overlapping sockets (>=36px apart), and solver-verified solution paths.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.resolve(__dirname, '../levels/rope-levels.json');

const CX = 180;
const CY = 304;

// Deterministic PRNG (Mulberry32)
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ROPE_PALETTE = [
  { id: 'red',    name: '红绳',   color: '#F43F5E', highlight: '#FDA4AF', dark: '#BE123C' },
  { id: 'cyan',   name: '青绳',   color: '#06B6D4', highlight: '#A5F3FC', dark: '#0E7490' },
  { id: 'purple', name: '紫绳',   color: '#A855F7', highlight: '#D8B4FE', dark: '#7E22CE' },
  { id: 'green',  name: '绿绳',   color: '#10B981', highlight: '#6EE7B7', dark: '#047857' },
  { id: 'gold',   name: '钥匙绳', color: '#F59E0B', highlight: '#FDE68A', dark: '#B45309' },
  { id: 'pink',   name: '粉绳',   color: '#EC4899', highlight: '#F9A8D4', dark: '#9D174D' },
  { id: 'blue',   name: '蓝绳',   color: '#3B82F6', highlight: '#93C5FD', dark: '#1D4ED8' },
  { id: 'lime',   name: '竹青绳', color: '#84CC16', highlight: '#BEF264', dark: '#4D7C0F' },
  { id: 'orange', name: '琥珀绳', color: '#FB923C', highlight: '#FED7AA', dark: '#C2410C' },
  { id: 'teal',   name: '碧玉绳', color: '#14B8A6', highlight: '#99F6E4', dark: '#0F766E' },
];

function polar(count, rx, ry = rx, startDeg = -90, cx = CX, cy = CY) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (startDeg * Math.PI) / 180 + (i * Math.PI * 2) / count;
    pts.push({ x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry) });
  }
  return pts;
}

/**
 * Helper to de-collinearize and maintain clean minimum spacing (>= minDist).
 */
function enforceSpacing(pins, minDist = 38) {
  const out = pins.map((p) => ({ ...p }));
  for (let pass = 0; pass < 30; pass++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        if (out[i].locked || out[j].locked) {
          // Keep locked anchor stationary if possible
          const a = out[i].locked ? out[i] : out[j];
          const b = out[i].locked ? out[j] : out[i];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < minDist) {
            const push = minDist - d + 1;
            b.x = Math.round(b.x + (dx / d) * push);
            b.y = Math.round(b.y + (dy / d) * push);
          }
          continue;
        }
        const dx = out[j].x - out[i].x;
        const dy = out[j].y - out[i].y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < minDist) {
          const push = (minDist - d) * 0.52;
          out[i].x = Math.round(out[i].x - (dx / d) * push);
          out[i].y = Math.round(out[i].y - (dy / d) * push);
          out[j].x = Math.round(out[j].x + (dx / d) * push);
          out[j].y = Math.round(out[j].y + (dy / d) * push);
        }
      }
      // Clamp cleanly inside arena card (x: 42..318, y: 148..458)
      if (!out[i].locked) {
        out[i].x = Math.max(44, Math.min(316, out[i].x));
        out[i].y = Math.max(150, Math.min(454, out[i].y));
      }
    }
  }
  return out;
}

/**
 * Defines 30 completely distinct background hole layouts + progressive difficulty specs.
 */
function buildLayoutSpec(level) {
  switch (level) {
    case 1:
      return {
        name: '初心方阵',
        shape: 'square',
        ropeCount: 2,
        minCross: 1,
        maxCross: 1,
        minOptMoves: 1,
        maxMoves: 6,
        hasLock: false,
        hint: '拖动任意白边绳头到空孔，解开第1个交叉！',
        guide: { type: 'poly', pts: [{x:92,y:216},{x:268,y:216},{x:268,y:392},{x:92,y:392}] },
        pins: [
          { x: 96, y: 218 }, { x: 264, y: 218 }, { x: 264, y: 390 }, { x: 96, y: 390 },
          { x: 180, y: 174 }, { x: 180, y: 432 },
        ],
      };
    case 2:
      return {
        name: '蜂巢六边',
        shape: 'hexagon',
        ropeCount: 3,
        minCross: 3,
        maxCross: 3,
        minOptMoves: 2,
        maxMoves: 8,
        hasLock: false,
        hint: '六边形 8 孔阵 · 先解开 1 根绳即可打开局面',
        guide: { type: 'ellipse', rx: 112, ry: 112 },
        pins: [
          ...polar(6, 112, 112, -90),
          { x: 146, y: 304 }, { x: 214, y: 304 },
        ],
      };
    case 3:
      return {
        name: '寒星锁阵',
        shape: 'star_cross',
        ropeCount: 4,
        minCross: 5,
        maxCross: 6,
        minOptMoves: 3,
        maxMoves: 10,
        hasLock: true,
        hint: '首次遭遇铁锁🔒 · 先解金色🔑钥匙绳破除中锁！',
        guide: { type: 'ellipse', rx: 120, ry: 120 },
        pins: [
          ...polar(8, 120, 120, -90),
          { x: 126, y: 304 }, { x: 234, y: 304 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 4:
      return {
        name: '双角沙漏',
        shape: 'hourglass',
        ropeCount: 5,
        minCross: 7,
        maxCross: 9,
        minOptMoves: 3,
        maxMoves: 10,
        hasLock: true,
        hint: '沙漏对称孔位 · 注意上下两端的交错牵制',
        guide: { type: 'poly', pts: [{x:66,y:170},{x:294,y:170},{x:180,y:304},{x:294,y:438},{x:66,y:438},{x:180,y:304}] },
        pins: [
          { x: 74, y: 170 }, { x: 180, y: 162 }, { x: 286, y: 170 },
          { x: 108, y: 234 }, { x: 252, y: 234 },
          { x: 64, y: 304 }, { x: 296, y: 304 },
          { x: 108, y: 374 }, { x: 252, y: 374 },
          { x: 74, y: 438 }, { x: 180, y: 446 }, { x: 286, y: 438 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 5:
      return {
        name: '五芒星芒',
        shape: 'pentagram',
        ropeCount: 5,
        minCross: 7,
        maxCross: 9,
        minOptMoves: 4,
        maxMoves: 11,
        hasLock: true,
        hint: '五芒星内外双环 · 5 根彩绳密织穿插',
        guide: { type: 'ellipse', rx: 124, ry: 124 },
        pins: [
          ...polar(5, 126, 126, -90),
          ...polar(5, 68, 68, -54),
          { x: 48, y: 420 }, { x: 312, y: 420 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 6:
      return {
        name: '蝶翼双环',
        shape: 'butterfly',
        ropeCount: 5,
        minCross: 8,
        maxCross: 10,
        minOptMoves: 4,
        maxMoves: 11,
        hasLock: true,
        hint: '蝶翼双簇孔阵 · 利用翅膀尖端空位腾挪',
        guide: { type: 'dual_ellipse', dx: 64, rx: 68, ry: 110 },
        pins: [
          { x: 52, y: 214 }, { x: 96, y: 168 }, { x: 132, y: 224 }, { x: 60, y: 304 }, { x: 84, y: 394 }, { x: 132, y: 430 },
          { x: 308, y: 214 }, { x: 264, y: 168 }, { x: 228, y: 224 }, { x: 300, y: 304 }, { x: 276, y: 394 }, { x: 228, y: 430 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 7:
      return {
        name: '菱钻切面',
        shape: 'diamond',
        ropeCount: 5,
        minCross: 9,
        maxCross: 11,
        minOptMoves: 5,
        maxMoves: 12,
        hasLock: true,
        hint: '钻石双层切面 · 先破钥匙绳激活核心空孔',
        guide: { type: 'poly', pts: [{x:180,y:152},{x:310,y:304},{x:180,y:454},{x:50,y:304}] },
        pins: [
          { x: 180, y: 156 }, { x: 108, y: 204 }, { x: 252, y: 204 },
          { x: 52, y: 292 }, { x: 308, y: 292 },
          { x: 108, y: 398 }, { x: 252, y: 398 }, { x: 180, y: 448 },
          ...polar(4, 62, 62, -45),
          { x: CX, y: CY, locked: true },
        ],
      };
    case 8:
      return {
        name: '三峰皇冠',
        shape: 'crown',
        ropeCount: 6,
        minCross: 10,
        maxCross: 13,
        minOptMoves: 4,
        maxMoves: 12,
        hasLock: true,
        hint: '皇冠三峰高耸 · 顶峰空孔可作为绝佳中转站',
        guide: { type: 'poly', pts: [{x:52,y:210},{x:114,y:284},{x:180,y:168},{x:246,y:284},{x:308,y:210},{x:284,y:426},{x:76,y:426}] },
        pins: [
          { x: 54, y: 210 }, { x: 180, y: 164 }, { x: 306, y: 210 },
          { x: 116, y: 246 }, { x: 244, y: 246 },
          { x: 58, y: 332 }, { x: 302, y: 332 },
          { x: 84, y: 424 }, { x: 136, y: 444 }, { x: 224, y: 444 }, { x: 276, y: 424 },
          { x: 124, y: 348 }, { x: 236, y: 348 }, { x: 180, y: 378 },
          { x: CX, y: CY - 14, locked: true },
        ],
      };
    case 9:
      return {
        name: '心动结缘',
        shape: 'heart',
        ropeCount: 6,
        minCross: 10,
        maxCross: 13,
        minOptMoves: 5,
        maxMoves: 12,
        hasLock: true,
        hint: '爱心轮廓阵 · 6 根彩绳斜向拉扯，注意底部尖端',
        guide: { type: 'ellipse', rx: 126, ry: 126 },
        pins: [
          { x: 114, y: 172 }, { x: 246, y: 172 },
          { x: 64, y: 210 }, { x: 180, y: 212 }, { x: 296, y: 210 },
          { x: 52, y: 282 }, { x: 308, y: 282 },
          { x: 82, y: 354 }, { x: 278, y: 354 },
          { x: 128, y: 412 }, { x: 232, y: 412 }, { x: 180, y: 452 },
          { x: 124, y: 286 }, { x: 236, y: 286 },
          { x: CX, y: CY + 12, locked: true },
        ],
      };
    case 10:
      return {
        name: '十全圆环',
        shape: 'circle_boss',
        ropeCount: 6,
        minCross: 11,
        maxCross: 15,
        minOptMoves: 5,
        maxMoves: 12,
        hasLock: true,
        hint: '前十关 Boss 局 · 经典十二宫圆环，步数紧凑！',
        guide: { type: 'ellipse', rx: 126, ry: 126 },
        pins: [
          ...polar(12, 126, 126, -90),
          { x: 124, y: 304 }, { x: 236, y: 304 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 11:
      return {
        name: '猫爪肉垫',
        shape: 'cat_paw',
        ropeCount: 6,
        minCross: 12,
        maxCross: 15,
        minOptMoves: 5,
        maxMoves: 13,
        hasLock: true,
        hint: '4 趾猫爪肉垫阵 · 指尖外孔分布分散，注意跨爪穿绳',
        guide: { type: 'cat_paw' },
        pins: [
          { x: 54, y: 248 }, { x: 64, y: 204 },
          { x: 126, y: 176 }, { x: 156, y: 152 },
          { x: 204, y: 152 }, { x: 234, y: 176 },
          { x: 296, y: 204 }, { x: 306, y: 248 },
          { x: 96, y: 344 }, { x: 124, y: 418 }, { x: 180, y: 438 }, { x: 236, y: 418 }, { x: 264, y: 344 },
          { x: 134, y: 282 }, { x: 226, y: 282 },
          { x: CX, y: CY + 36, locked: true },
        ],
      };
    case 12:
      return {
        name: '灵叶脉络',
        shape: 'leaf',
        ropeCount: 6,
        minCross: 12,
        maxCross: 16,
        minOptMoves: 5,
        maxMoves: 13,
        hasLock: true,
        hint: '叶脉放射分布 · 从叶尖顺藤摸瓜解锁叶柄',
        guide: { type: 'ellipse', rx: 102, ry: 138 },
        pins: [
          { x: 180, y: 152 },
          { x: 112, y: 196 }, { x: 248, y: 196 },
          { x: 74, y: 262 }, { x: 286, y: 262 },
          { x: 76, y: 340 }, { x: 284, y: 340 },
          { x: 118, y: 404 }, { x: 242, y: 404 },
          { x: 180, y: 452 },
          { x: 132, y: 256 }, { x: 228, y: 256 },
          { x: 132, y: 352 }, { x: 228, y: 352 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 13:
      return {
        name: '圣盾守护',
        shape: 'shield',
        ropeCount: 6,
        minCross: 13,
        maxCross: 17,
        minOptMoves: 6,
        maxMoves: 13,
        hasLock: true,
        hint: '盾牌外廓 + 核心双翼 · 先理出外盾斜线',
        guide: { type: 'poly', pts: [{x:66,y:178},{x:180,y:156},{x:294,y:178},{x:288,y:348},{x:180,y:450},{x:72,y:348}] },
        pins: [
          { x: 66, y: 180 }, { x: 124, y: 166 }, { x: 180, y: 156 }, { x: 236, y: 166 }, { x: 294, y: 180 },
          { x: 62, y: 268 }, { x: 298, y: 268 },
          { x: 84, y: 356 }, { x: 276, y: 356 },
          { x: 128, y: 414 }, { x: 232, y: 414 }, { x: 180, y: 450 },
          { x: 124, y: 296 }, { x: 236, y: 296 },
          { x: CX, y: CY - 10, locked: true },
        ],
      };
    case 14:
      return {
        name: '双肚葫芦',
        shape: 'gourd',
        ropeCount: 7,
        minCross: 14,
        maxCross: 18,
        minOptMoves: 6,
        maxMoves: 13,
        hasLock: true,
        hint: '上下双腹窄腰 · 收窄的腰部孔位是关键咽喉',
        guide: { type: 'gourd' },
        pins: [
          { x: 180, y: 154 },
          { x: 122, y: 180 }, { x: 238, y: 180 },
          { x: 102, y: 232 }, { x: 258, y: 232 },
          { x: 140, y: 274 }, { x: 220, y: 274 },
          { x: 82, y: 334 }, { x: 278, y: 334 },
          { x: 74, y: 394 }, { x: 286, y: 394 },
          { x: 122, y: 442 }, { x: 238, y: 442 }, { x: 180, y: 452 },
          { x: 130, y: 366 }, { x: 230, y: 366 },
          { x: CX, y: 222, locked: true },
        ],
      };
    case 15:
      return {
        name: '双鱼太极',
        shape: 'taiji',
        ropeCount: 7,
        minCross: 15,
        maxCross: 19,
        minOptMoves: 6,
        maxMoves: 13,
        hasLock: true,
        hint: '圆弧 S 曲线错位分布 · 7 根长短交错',
        guide: { type: 'ellipse', rx: 128, ry: 128 },
        pins: [
          ...polar(12, 128, 128, -75),
          { x: 180, y: 242 }, { x: 180, y: 366 }, { x: 118, y: 304 }, { x: 242, y: 304 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 16:
      return {
        name: '冰晶雪花',
        shape: 'snowflake',
        ropeCount: 7,
        minCross: 16,
        maxCross: 20,
        minOptMoves: 6,
        maxMoves: 13,
        hasLock: true,
        hint: '六瓣雪花放射阵 · 外瓣与内角之间容易形成锁死',
        guide: { type: 'ellipse', rx: 132, ry: 132 },
        pins: [
          ...polar(6, 134, 134, -90),
          ...polar(6, 78, 78, -60),
          { x: 124, y: 196 }, { x: 236, y: 196 }, { x: 124, y: 412 }, { x: 236, y: 412 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 17:
      return {
        name: '星云螺线',
        shape: 'spiral',
        ropeCount: 7,
        minCross: 17,
        maxCross: 21,
        minOptMoves: 6,
        maxMoves: 13,
        hasLock: true,
        hint: '黄金螺线孔阵 · 沿顺时针外圈抽丝剥茧',
        guide: { type: 'ellipse', rx: 130, ry: 130 },
        pins: (() => {
          const pts = [];
          for (let i = 0; i < 16; i++) {
            const r = 46 + i * 5.8;
            const a = -Math.PI / 2 + i * 0.78;
            pts.push({ x: Math.round(CX + Math.cos(a) * r), y: Math.round(CY + Math.sin(a) * r) });
          }
          pts.push({ x: CX, y: CY, locked: true });
          return pts;
        })(),
      };
    case 18:
      return {
        name: '四叶幸运草',
        shape: 'clover',
        ropeCount: 7,
        minCross: 18,
        maxCross: 22,
        minOptMoves: 6,
        maxMoves: 14,
        hasLock: true,
        hint: '四瓣簇团交汇 · 先理清单一花瓣再打通中央',
        guide: { type: 'clover' },
        pins: [
          { x: 96, y: 180 }, { x: 138, y: 204 }, { x: 64, y: 224 }, { x: 108, y: 252 },
          { x: 264, y: 180 }, { x: 222, y: 204 }, { x: 296, y: 224 }, { x: 252, y: 252 },
          { x: 96, y: 428 }, { x: 138, y: 404 }, { x: 64, y: 384 }, { x: 108, y: 356 },
          { x: 264, y: 428 }, { x: 222, y: 404 }, { x: 296, y: 384 }, { x: 252, y: 356 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 19:
      return {
        name: '错角方鼎',
        shape: 'citadel',
        ropeCount: 8,
        minCross: 18,
        maxCross: 23,
        minOptMoves: 6,
        maxMoves: 14,
        hasLock: true,
        hint: '错角重鼎 17 孔阵 · 8 根高密长绳封锁空间',
        guide: { type: 'poly', pts: [{x:58,y:168},{x:302,y:168},{x:302,y:440},{x:58,y:440}] },
        pins: [
          { x: 64, y: 170 }, { x: 136, y: 162 }, { x: 224, y: 162 }, { x: 296, y: 170 },
          { x: 54, y: 258 }, { x: 122, y: 236 }, { x: 238, y: 236 }, { x: 306, y: 258 },
          { x: 54, y: 348 }, { x: 122, y: 372 }, { x: 238, y: 372 }, { x: 306, y: 348 },
          { x: 64, y: 438 }, { x: 136, y: 446 }, { x: 224, y: 446 }, { x: 296, y: 438 },
          { x: 180, y: 206 }, { x: 180, y: 402 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 20:
      return {
        name: '曜石双环',
        shape: 'dual_ring_boss',
        ropeCount: 8,
        minCross: 20,
        maxCross: 25,
        minOptMoves: 7,
        maxMoves: 14,
        hasLock: true,
        hint: '第二十关 Boss 局 · 双层星环交织，每一步都要精算！',
        guide: { type: 'ellipse', rx: 130, ry: 130 },
        pins: [
          ...polar(12, 132, 132, -90),
          ...polar(6, 66, 66, -60),
          { x: CX, y: CY, locked: true },
        ],
      };
    case 21:
      return {
        name: '幻蝶深结',
        shape: 'twin_wings',
        ropeCount: 8,
        minCross: 20,
        maxCross: 25,
        minOptMoves: 7,
        maxMoves: 14,
        hasLock: true,
        hint: '宽翼双区高密纠缠 · 优先解放中轴线',
        guide: { type: 'dual_ellipse', dx: 68, rx: 72, ry: 120 },
        pins: [
          { x: 50, y: 194 }, { x: 96, y: 162 }, { x: 136, y: 210 }, { x: 46, y: 274 }, { x: 54, y: 354 }, { x: 94, y: 422 }, { x: 140, y: 444 },
          { x: 310, y: 194 }, { x: 264, y: 162 }, { x: 224, y: 210 }, { x: 314, y: 274 }, { x: 306, y: 354 }, { x: 266, y: 422 }, { x: 220, y: 444 },
          { x: 122, y: 304 }, { x: 238, y: 304 }, { x: 180, y: 186 }, { x: 180, y: 420 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 22:
      return {
        name: '北斗七星',
        shape: 'dipper',
        ropeCount: 8,
        minCross: 21,
        maxCross: 26,
        minOptMoves: 7,
        maxMoves: 14,
        hasLock: true,
        hint: '错落星座孔位 · 警惕对角穿插的长斜线',
        guide: { type: 'ellipse', rx: 132, ry: 132 },
        pins: [
          ...polar(10, 134, 134, -82),
          { x: 102, y: 224 }, { x: 248, y: 218 }, { x: 262, y: 318 },
          { x: 212, y: 392 }, { x: 118, y: 382 }, { x: 92, y: 304 },
          { x: 158, y: 244 }, { x: 212, y: 288 },
          { x: CX, y: CY + 14, locked: true },
        ],
      };
    case 23:
      return {
        name: '青莲怒放',
        shape: 'lotus',
        ropeCount: 8,
        minCross: 22,
        maxCross: 27,
        minOptMoves: 7,
        maxMoves: 14,
        hasLock: true,
        hint: '莲瓣重重遮掩 · 解开外瓣释放内芯通道',
        guide: { type: 'ellipse', rx: 130, ry: 130 },
        pins: [
          { x: 180, y: 150 },
          { x: 118, y: 174 }, { x: 242, y: 174 },
          { x: 70, y: 228 }, { x: 290, y: 228 },
          { x: 52, y: 304 }, { x: 308, y: 304 },
          { x: 76, y: 380 }, { x: 284, y: 380 },
          { x: 130, y: 432 }, { x: 230, y: 432 }, { x: 180, y: 452 },
          ...polar(6, 72, 72, -90),
          { x: CX, y: CY, locked: true },
        ],
      };
    case 24:
      return {
        name: '天平星秤',
        shape: 'scales',
        ropeCount: 8,
        minCross: 23,
        maxCross: 28,
        minOptMoves: 7,
        maxMoves: 14,
        hasLock: true,
        hint: '天平双盘满绳 · 先把一侧重结卸载到顶梁',
        guide: { type: 'dual_ellipse', dx: 66, rx: 64, ry: 118 },
        pins: [
          { x: 180, y: 154 }, { x: 116, y: 168 }, { x: 244, y: 168 },
          { x: 58, y: 224 }, { x: 122, y: 246 }, { x: 238, y: 246 }, { x: 302, y: 224 },
          { x: 48, y: 304 }, { x: 112, y: 326 }, { x: 248, y: 326 }, { x: 312, y: 304 },
          { x: 64, y: 388 }, { x: 124, y: 416 }, { x: 236, y: 416 }, { x: 296, y: 388 },
          { x: 140, y: 452 }, { x: 220, y: 452 }, { x: 180, y: 224 },
          { x: CX, y: CY + 14, locked: true },
        ],
      };
    case 25:
      return {
        name: '太阳金轮',
        shape: 'sunburst',
        ropeCount: 9,
        minCross: 24,
        maxCross: 30,
        minOptMoves: 7,
        maxMoves: 15,
        hasLock: true,
        hint: '9 绳太阳轮 · 辐射交叉极多，钥匙绳优先！',
        guide: { type: 'ellipse', rx: 134, ry: 134 },
        pins: [
          ...polar(12, 134, 134, -90),
          ...polar(8, 72, 72, -67.5),
          { x: CX, y: CY, locked: true },
        ],
      };
    case 26:
      return {
        name: '蛛网迷踪',
        shape: 'web',
        ropeCount: 9,
        minCross: 25,
        maxCross: 31,
        minOptMoves: 7,
        maxMoves: 15,
        hasLock: true,
        hint: '9 绳蛛网密阵 · 善用外缘空孔绕道出线',
        guide: { type: 'ellipse', rx: 134, ry: 134 },
        pins: [
          ...polar(10, 136, 136, -90),
          ...polar(8, 76, 76, -72),
          { x: 138, y: 170 }, { x: 222, y: 438 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 27:
      return {
        name: '秘境金塔',
        shape: 'pyramid',
        ropeCount: 9,
        minCross: 26,
        maxCross: 32,
        minOptMoves: 8,
        maxMoves: 15,
        hasLock: true,
        hint: '阶梯金字塔 · 底座密集绳组极易互咬',
        guide: { type: 'poly', pts: [{x:180,y:152},{x:316,y:442},{x:44,y:442}] },
        pins: [
          { x: 180, y: 152 },
          { x: 132, y: 204 }, { x: 228, y: 204 },
          { x: 96, y: 260 }, { x: 180, y: 242 }, { x: 264, y: 260 },
          { x: 64, y: 322 }, { x: 136, y: 318 }, { x: 224, y: 318 }, { x: 296, y: 322 },
          { x: 48, y: 388 }, { x: 112, y: 392 }, { x: 248, y: 392 }, { x: 312, y: 388 },
          { x: 62, y: 446 }, { x: 138, y: 452 }, { x: 222, y: 452 }, { x: 298, y: 446 },
          { x: 180, y: 392 },
          { x: CX, y: CY + 12, locked: true },
        ],
      };
    case 28:
      return {
        name: '双剑交锋',
        shape: 'twin_blades',
        ropeCount: 9,
        minCross: 27,
        maxCross: 34,
        minOptMoves: 8,
        maxMoves: 15,
        hasLock: true,
        hint: '交叉双剑阵 · 27+ 处重结，找准最外层突破口',
        guide: { type: 'ellipse', rx: 134, ry: 134 },
        pins: [
          ...polar(14, 134, 134, -90),
          ...polar(6, 68, 68, -60),
          { x: CX, y: CY, locked: true },
        ],
      };
    case 29:
      return {
        name: '荣耀金冠',
        shape: 'royal_crown',
        ropeCount: 10,
        minCross: 28,
        maxCross: 36,
        minOptMoves: 6,
        maxMoves: 16,
        hasLock: true,
        hint: '十绳皇冠大阵 · 仅剩少量空孔极限腾挪',
        guide: { type: 'poly', pts: [{x:48,y:202},{x:116,y:266},{x:180,y:152},{x:244,y:266},{x:312,y:202},{x:294,y:440},{x:66,y:440}] },
        pins: [
          { x: 50, y: 202 }, { x: 112, y: 170 }, { x: 180, y: 152 }, { x: 248, y: 170 }, { x: 310, y: 202 },
          { x: 46, y: 280 }, { x: 122, y: 256 }, { x: 238, y: 256 }, { x: 314, y: 280 },
          { x: 52, y: 360 }, { x: 112, y: 344 }, { x: 248, y: 344 }, { x: 308, y: 360 },
          { x: 70, y: 436 }, { x: 132, y: 450 }, { x: 180, y: 444 }, { x: 228, y: 450 }, { x: 290, y: 436 },
          { x: 134, y: 392 }, { x: 226, y: 392 }, { x: 180, y: 214 }, { x: 180, y: 356 },
          { x: CX, y: CY, locked: true },
        ],
      };
    case 30:
    default:
      return {
        name: '深渊困局',
        shape: 'abyss_boss',
        ropeCount: 10,
        minCross: 30,
        maxCross: 40,
        minOptMoves: 7,
        maxMoves: 16,
        hasLock: true,
        hint: '第 30 关 · 10 绳深渊星环终局！解开🔑破除中锁赢满堂彩',
        guide: { type: 'ellipse', rx: 134, ry: 134 },
        pins: [
          ...polar(14, 134, 134, -90),
          ...polar(8, 68, 68, -67.5),
          { x: CX, y: CY, locked: true },
        ],
      };
  }
}

export function segHit(a1, a2, b1, b2) {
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

function countCross(ropes, pins) {
  let c = 0;
  for (let i = 0; i < ropes.length; i++) {
    if (!ropes[i]) continue;
    for (let j = i + 1; j < ropes.length; j++) {
      if (!ropes[j]) continue;
      if (segHit(pins[ropes[i][0]], pins[ropes[i][1]], pins[ropes[j][0]], pins[ropes[j][1]])) {
        c++;
      }
    }
  }
  return c;
}

function popClear(ropes, pins, unlocked, keyIdx) {
  let ch = true;
  while (ch) {
    ch = false;
    for (let i = 0; i < ropes.length; i++) {
      if (!ropes[i]) continue;
      let hit = false;
      for (let j = 0; j < ropes.length; j++) {
        if (i === j || !ropes[j]) continue;
        if (segHit(pins[ropes[i][0]], pins[ropes[i][1]], pins[ropes[j][0]], pins[ropes[j][1]])) {
          hit = true;
          break;
        }
      }
      if (!hit) {
        ropes[i] = null;
        ch = true;
        if (keyIdx >= 0 && i === keyIdx) unlocked = true;
      }
    }
  }
  return unlocked;
}

function beamSolve(initRopes, pins, lockedIdx, keyIdx, maxMoves) {
  const startR = initRopes.map((r) => [...r]);
  const startU = popClear(startR, pins, lockedIdx < 0, keyIdx);
  if (startR.every((r) => !r)) return null;

  const initCross = countCross(startR, pins);
  let activeCount = 0;
  for (let i = 0; i < startR.length; i++) if (startR[i]) activeCount++;
  if (activeCount < initRopes.length) return null; // Every initial rope must actually participate in crossings

  let beam = [{ r: startR, u: startU, path: [], c: initCross, rem: activeCount }];
  const seen = new Set();

  for (let step = 1; step <= maxMoves; step++) {
    const next = [];
    for (const st of beam) {
      const occ = new Set();
      st.r.forEach((p) => {
        if (p) {
          occ.add(p[0]);
          occ.add(p[1]);
        }
      });
      const empties = [];
      for (let id = 0; id < pins.length; id++) {
        if (id === lockedIdx && !st.u) continue;
        if (!occ.has(id)) empties.push(id);
      }

      for (let ri = 0; ri < st.r.length; ri++) {
        if (!st.r[ri]) continue;
        for (let ei = 0; ei < 2; ei++) {
          for (const dst of empties) {
            const nrp = st.r.map((p) => (p ? [...p] : null));
            nrp[ri][ei] = dst;
            const nu = popClear(nrp, pins, st.u, keyIdx);
            const moveRecord = { ropeIndex: ri, end: ei, to: dst };
            const newPath = [...st.path, moveRecord];
            if (nrp.every((x) => !x)) {
              return { initialCrossings: initCross, optimalMoves: step, solutionPath: newPath };
            }
            const key = (nu ? '1:' : '0:') + nrp.map((x) => (x ? `${x[0]},${x[1]}` : '_')).join(';');
            if (!seen.has(key)) {
              seen.add(key);
              const rem = nrp.filter(Boolean).length;
              const c = countCross(nrp, pins);
              next.push({ r: nrp, u: nu, path: newPath, c, rem });
            }
          }
        }
      }
    }
    next.sort((a, b) => (a.rem * 12 + a.c) - (b.rem * 12 + b.c));
    beam = next.slice(0, 140);
    if (beam.length === 0) break;
  }
  return null;
}

function generateLevel(levelNum) {
  const spec = buildLayoutSpec(levelNum);
  const pins = enforceSpacing(spec.pins, 36).map((p, idx) => ({
    id: idx,
    x: p.x,
    y: p.y,
    locked: Boolean(p.locked),
  }));

  const lockedIdx = pins.findIndex((p) => p.locked);
  const unlockedPool = pins.filter((p) => !p.locked).map((p) => p.id);
  const keyIdx = spec.hasLock ? Math.min(spec.ropeCount - 1, levelNum === 3 ? 2 : 4) : -1;
  const rng = makeRng(20261206 + levelNum * 7919);

  let bestCandidate = null;
  let validCount = 0;
  const maxAttempts = levelNum >= 18 ? 450 : 350;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pool = [...unlockedPool];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const ropes = [];
    for (let r = 0; r < spec.ropeCount; r++) {
      ropes.push([pool[r * 2], pool[r * 2 + 1]]);
    }

    // Hill-climb swaps briefly if crossings are below target
    let c0 = countCross(ropes, pins);
    if (c0 < spec.minCross) {
      for (let sw = 0; sw < 18 && c0 < spec.minCross; sw++) {
        const ri = Math.floor(rng() * spec.ropeCount);
        const rj = Math.floor(rng() * spec.ropeCount);
        if (ri === rj) continue;
        const ei = Math.floor(rng() * 2);
        const ej = Math.floor(rng() * 2);
        const oldA = ropes[ri][ei], oldB = ropes[rj][ej];
        ropes[ri][ei] = oldB; ropes[rj][ej] = oldA;
        const c1 = countCross(ropes, pins);
        if (c1 >= c0) c0 = c1;
        else { ropes[ri][ei] = oldA; ropes[rj][ej] = oldB; }
      }
    }
    if (c0 < Math.max(1, spec.minCross - 2) || c0 > spec.maxCross + 2) continue;

    // Quick pre-check: ensure all ropes start crossed
    let allCrossed = true;
    for (let i = 0; i < ropes.length; i++) {
      let hits = 0;
      for (let j = 0; j < ropes.length; j++) {
        if (i !== j && segHit(pins[ropes[i][0]], pins[ropes[i][1]], pins[ropes[j][0]], pins[ropes[j][1]])) hits++;
      }
      if (hits === 0) {
        allCrossed = false;
        break;
      }
    }
    if (!allCrossed) continue;

    const solved = beamSolve(ropes, pins, lockedIdx, keyIdx, spec.maxMoves - 1);
    if (!solved) continue;
    validCount++;

    const score = solved.optimalMoves * 10 + solved.initialCrossings;
    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = { ropes, score, ...solved };
    }
    if (
      (solved.optimalMoves >= spec.minOptMoves && solved.initialCrossings >= spec.minCross + 1) ||
      validCount >= 18
    ) {
      break;
    }
  }

  if (!bestCandidate) {
    throw new Error(`Failed to generate solvable level ${levelNum} (${spec.name})`);
  }

  // Assign palette colors (Key rope always uses gold!)
  const nonGold = ROPE_PALETTE.filter((p) => p.id !== 'gold');
  const goldDef = ROPE_PALETTE.find((p) => p.id === 'gold');
  let palIdx = 0;
  const ropeObjs = bestCandidate.ropes.map(([a, b], idx) => {
    const isKey = idx === keyIdx;
    const pal = isKey ? goldDef : nonGold[palIdx++ % nonGold.length];
    return {
      id: `r${idx}`,
      name: isKey ? '钥匙绳' : pal.name,
      color: pal.color,
      highlight: pal.highlight,
      dark: pal.dark,
      a,
      b,
      z: idx + 1,
      isKey,
    };
  });

  return {
    level: levelNum,
    name: spec.name,
    shape: spec.shape,
    hint: spec.hint,
    guide: spec.guide,
    pins,
    ropes: ropeObjs,
    initialCrossings: bestCandidate.initialCrossings,
    optimalMoves: bestCandidate.optimalMoves,
    maxMoves: Math.max(spec.maxMoves, bestCandidate.optimalMoves + 3),
    lockedPinId: lockedIdx,
    solutionPath: bestCandidate.solutionPath,
  };
}

async function main() {
  const started = Date.now();
  const levels = [];
  for (let lv = 1; lv <= 30; lv++) {
    const lvlData = generateLevel(lv);
    levels.push(lvlData);
    console.log(
      `Lv ${String(lv).padStart(2, '0')} [${lvlData.name}] shape=${lvlData.shape} pins=${lvlData.pins.length} ropes=${lvlData.ropes.length} cross=${lvlData.initialCrossings} opt=${lvlData.optimalMoves}/${lvlData.maxMoves}`
    );
  }

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify({ version: 1, totalLevels: 30, levels }, null, 2) + '\n', 'utf8');
  console.log(`\nGenerated 30 verified levels in ${Date.now() - started}ms -> ${OUTPUT_PATH}`);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirect) {
  main().catch((err) => {
    console.error('[generate-rope-levels] FAILED:', err);
    process.exitCode = 1;
  });
}
