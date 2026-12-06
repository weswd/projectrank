#!/usr/bin/env node
/**
 * CI Gatekeeper 4: Verify all 30 progressive levels in minigame/levels/rope-levels.json:
 * - Non-overlapping sockets (>= 35px spacing)
 * - Strictly valid solutionPath that unlocks keys & clears all ropes within maxMoves
 * - Progressive difficulty from Lv1 (easy) -> Lv2 -> Lv3 -> Lv30
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { segHit } from './generate-rope-levels.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LEVELS_FILE = path.resolve(__dirname, '../levels/rope-levels.json');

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

async function main() {
  const raw = JSON.parse(await fs.readFile(LEVELS_FILE, 'utf8'));
  const levels = raw.levels;
  if (!Array.isArray(levels) || levels.length !== 30) {
    throw new Error(`Expected exactly 30 levels, got ${levels?.length}`);
  }

  for (let i = 0; i < levels.length; i++) {
    const lv = levels[i];
    if (lv.level !== i + 1) throw new Error(`Level ordering mismatch at index ${i}`);

    // 1. Check pin separation
    for (let a = 0; a < lv.pins.length; a++) {
      for (let b = a + 1; b < lv.pins.length; b++) {
        const d = Math.hypot(lv.pins[a].x - lv.pins[b].x, lv.pins[a].y - lv.pins[b].y);
        if (d < 34) {
          throw new Error(`Level ${lv.level} pins ${a} and ${b} too close (${d.toFixed(1)}px)`);
        }
      }
    }

    // 2. Replay stored solutionPath cleanly
    const ropes = lv.ropes.map((r) => [r.a, r.b]);
    const keyIdx = lv.ropes.findIndex((r) => r.isKey);
    const lockedIdx = lv.lockedPinId;
    let unlocked = lockedIdx < 0;

    unlocked = popClear(ropes, lv.pins, unlocked, keyIdx);
    if (ropes.every((r) => !r)) {
      throw new Error(`Level ${lv.level} auto-solves on start!`);
    }

    if (!Array.isArray(lv.solutionPath) || lv.solutionPath.length === 0) {
      throw new Error(`Level ${lv.level} missing solutionPath`);
    }
    if (lv.solutionPath.length > lv.maxMoves) {
      throw new Error(`Level ${lv.level} solution exceeds maxMoves`);
    }

    for (const mv of lv.solutionPath) {
      if (!ropes[mv.ropeIndex]) {
        throw new Error(`Level ${lv.level} solution moves already-cleared rope ${mv.ropeIndex}`);
      }
      if (mv.to === lockedIdx && !unlocked) {
        throw new Error(`Level ${lv.level} solution uses locked pin ${lockedIdx} before unlocking`);
      }
      // Check destination is unoccupied
      for (let ri = 0; ri < ropes.length; ri++) {
        const rp = ropes[ri];
        if (!rp) continue;
        if (rp[0] === mv.to || rp[1] === mv.to) {
          throw new Error(`Level ${lv.level} destination pin ${mv.to} already occupied`);
        }
      }
      ropes[mv.ropeIndex][mv.end] = mv.to;
      unlocked = popClear(ropes, lv.pins, unlocked, keyIdx);
    }

    if (!ropes.every((r) => !r)) {
      throw new Error(`Level ${lv.level} failed to clear after replaying solutionPath`);
    }
  }

  // Verify difficulty progression across Lv1 -> Lv2 -> Lv3 -> Lv30
  const lv1 = levels[0];
  const lv2 = levels[1];
  const lv3 = levels[2];
  const lv30 = levels[29];
  if (!(lv1.initialCrossings < lv2.initialCrossings && lv2.initialCrossings < lv3.initialCrossings && lv3.initialCrossings < lv30.initialCrossings)) {
    throw new Error(
      `Expected strict crossing progression Lv1(${lv1.initialCrossings}) < Lv2(${lv2.initialCrossings}) < Lv3(${lv3.initialCrossings}) < Lv30(${lv30.initialCrossings})`
    );
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        totalLevels: levels.length,
        lv1: { name: lv1.name, ropes: lv1.ropes.length, crossings: lv1.initialCrossings, optimal: lv1.optimalMoves },
        lv2: { name: lv2.name, ropes: lv2.ropes.length, crossings: lv2.initialCrossings, optimal: lv2.optimalMoves },
        lv3: { name: lv3.name, ropes: lv3.ropes.length, crossings: lv3.initialCrossings, optimal: lv3.optimalMoves },
        lv30: { name: lv30.name, ropes: lv30.ropes.length, crossings: lv30.initialCrossings, optimal: lv30.optimalMoves },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('[verify-levels] FAILED:', err);
  process.exitCode = 1;
});
