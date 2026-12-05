import { createReadStream, existsSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { ALLOWED_PROTOTYPES } from './validation.mjs';

function roundRate(value, decimals = 4) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function createLevelBucket(level) {
  return {
    level,
    starts: 0,
    completes: 0,
    fails: 0,
    clearRate: 0,
    failRate: 0,
    dropOffCount: 0,
    dropOffRate: 0
  };
}

function finalizeLevelBucket(bucket) {
  const { starts, completes, fails } = bucket;
  const dropOffCount = Math.max(0, starts - completes);
  return {
    level: bucket.level,
    starts,
    completes,
    fails,
    clearRate: starts > 0 ? roundRate(completes / starts) : 0,
    failRate: starts > 0 ? roundRate(fails / starts) : 0,
    dropOffCount,
    dropOffRate: starts > 0 ? roundRate(dropOffCount / starts) : 0
  };
}

function aggregateLevelRange(levelsMap, minLevel, maxLevel) {
  let starts = 0;
  let completes = 0;
  let fails = 0;
  for (let lvl = minLevel; lvl <= maxLevel; lvl += 1) {
    const bucket = levelsMap[String(lvl)];
    if (!bucket) continue;
    starts += bucket.starts;
    completes += bucket.completes;
    fails += bucket.fails;
  }
  const dropOffCount = Math.max(0, starts - completes);
  return {
    starts,
    completes,
    fails,
    clearRate: starts > 0 ? roundRate(completes / starts) : 0,
    failRate: starts > 0 ? roundRate(fails / starts) : 0,
    dropOffCount,
    dropOffRate: starts > 0 ? roundRate(dropOffCount / starts) : 0
  };
}

function createGameStats() {
  const levels = {};
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    levels[String(lvl)] = createLevelBucket(lvl);
  }
  return {
    launches: 0,
    uniqueSessions: new Set(),
    adPromptsShown: 0,
    adsWatched: 0,
    ratingSum: 0,
    feedbackCount: 0,
    levels
  };
}

async function streamJsonl(filePath, onRecord) {
  if (!existsSync(filePath)) return;
  const stream = createReadStream(filePath, { encoding: 'utf8' });
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        onRecord(JSON.parse(trimmed));
      } catch {
        // Ignore malformed trailing/corrupted line rather than crashing ops digest
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

/**
 * Lightweight append-only JSONL telemetry store with serialized writes
 * and streaming digest aggregation to keep memory usage flat.
 */
export class TelemetryStore {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.registrationsPath = path.join(this.dataDir, 'registrations.jsonl');
    this.eventsPath = path.join(this.dataDir, 'events.jsonl');
    this.feedbackPath = path.join(this.dataDir, 'feedback.jsonl');
    this.writeQueues = new Map();
    this.dirReady = false;
  }

  async ensureDir() {
    if (this.dirReady) return;
    await mkdir(this.dataDir, { recursive: true });
    this.dirReady = true;
  }

  enqueueAppend(filePath, record) {
    const line = `${JSON.stringify(record)}\n`;
    const prev = this.writeQueues.get(filePath) ?? Promise.resolve();
    const next = prev.then(async () => {
      await this.ensureDir();
      await appendFile(filePath, line, 'utf8');
    });
    this.writeQueues.set(
      filePath,
      next.catch(() => {})
    );
    return next;
  }

  appendRegistration(record) {
    return this.enqueueAppend(this.registrationsPath, record);
  }

  appendEvent(record) {
    return this.enqueueAppend(this.eventsPath, record);
  }

  appendFeedback(record) {
    return this.enqueueAppend(this.feedbackPath, record);
  }

  async buildOpsDigest({ today = new Date().toISOString().slice(0, 10), feedbackLimit = 20 } = {}) {
    await this.ensureDir();

    const allSessions = new Set();
    const todaySessions = new Set();
    const registrationsByChannel = {};
    const registrationsByRole = {};
    let totalRegistrations = 0;
    let registrationsToday = 0;

    await streamJsonl(this.registrationsPath, (rec) => {
      totalRegistrations += 1;
      const dateStr = typeof rec.createdAt === 'string' ? rec.createdAt.slice(0, 10) : '';
      if (dateStr === today) {
        registrationsToday += 1;
        if (rec.sessionId) todaySessions.add(rec.sessionId);
      }
      if (rec.sessionId) allSessions.add(rec.sessionId);
      const channel = rec.channel || 'unknown';
      const role = rec.role || 'player';
      registrationsByChannel[channel] = (registrationsByChannel[channel] ?? 0) + 1;
      registrationsByRole[role] = (registrationsByRole[role] ?? 0) + 1;
    });

    const gameStats = {};
    for (const proto of ALLOWED_PROTOTYPES) {
      gameStats[proto] = createGameStats();
    }

    const clicksByGame = {};
    const clicksByButton = {};
    const clicksByGameAndButton = {};
    const adByPlacement = {};
    const adByGame = {};
    const sessionMaxDuration = new Map();
    let totalEvents = 0;
    let totalClicks = 0;
    let totalAdPrompts = 0;
    let totalAdsWatched = 0;

    await streamJsonl(this.eventsPath, (ev) => {
      totalEvents += 1;
      const dateStr = typeof ev.createdAt === 'string' ? ev.createdAt.slice(0, 10) : '';
      if (ev.sessionId) {
        allSessions.add(ev.sessionId);
        if (dateStr === today) todaySessions.add(ev.sessionId);
      }

      if (typeof ev.sessionDurationMs === 'number' && Number.isFinite(ev.sessionDurationMs) && ev.sessionId) {
        const prevMax = sessionMaxDuration.get(ev.sessionId) ?? 0;
        if (ev.sessionDurationMs > prevMax) {
          sessionMaxDuration.set(ev.sessionId, ev.sessionDurationMs);
        }
      }

      const game = ev.game || 'arena';
      const stats = gameStats[game];
      if (stats && ev.sessionId && (ev.eventType === 'game_launch' || ev.eventType.startsWith('level_'))) {
        stats.uniqueSessions.add(ev.sessionId);
      }

      switch (ev.eventType) {
        case 'click': {
          totalClicks += 1;
          clicksByGame[game] = (clicksByGame[game] ?? 0) + 1;
          const btn = ev.button || 'unknown';
          clicksByButton[btn] = (clicksByButton[btn] ?? 0) + 1;
          if (!clicksByGameAndButton[game]) clicksByGameAndButton[game] = {};
          clicksByGameAndButton[game][btn] = (clicksByGameAndButton[game][btn] ?? 0) + 1;
          break;
        }
        case 'game_launch': {
          if (stats) stats.launches += 1;
          break;
        }
        case 'level_start':
        case 'level_complete':
        case 'level_fail': {
          if (stats && typeof ev.level === 'number') {
            const key = String(ev.level);
            if (!stats.levels[key]) {
              stats.levels[key] = createLevelBucket(ev.level);
            }
            if (ev.eventType === 'level_start') stats.levels[key].starts += 1;
            if (ev.eventType === 'level_complete') stats.levels[key].completes += 1;
            if (ev.eventType === 'level_fail') stats.levels[key].fails += 1;
          }
          break;
        }
        case 'ad_prompt_shown': {
          totalAdPrompts += 1;
          if (stats) stats.adPromptsShown += 1;
          if (!adByGame[game]) adByGame[game] = { promptsShown: 0, watched: 0 };
          adByGame[game].promptsShown += 1;
          const placement = ev.adPlacement || 'default';
          if (!adByPlacement[placement]) adByPlacement[placement] = { promptsShown: 0, watched: 0 };
          adByPlacement[placement].promptsShown += 1;
          break;
        }
        case 'ad_watched': {
          totalAdsWatched += 1;
          if (stats) stats.adsWatched += 1;
          if (!adByGame[game]) adByGame[game] = { promptsShown: 0, watched: 0 };
          adByGame[game].watched += 1;
          const placement = ev.adPlacement || 'default';
          if (!adByPlacement[placement]) adByPlacement[placement] = { promptsShown: 0, watched: 0 };
          adByPlacement[placement].watched += 1;
          break;
        }
        default:
          break;
      }
    });

    const recentRing = [];
    let totalFeedback = 0;

    await streamJsonl(this.feedbackPath, (fb) => {
      totalFeedback += 1;
      const dateStr = typeof fb.createdAt === 'string' ? fb.createdAt.slice(0, 10) : '';
      if (fb.sessionId) {
        allSessions.add(fb.sessionId);
        if (dateStr === today) todaySessions.add(fb.sessionId);
      }
      const stats = gameStats[fb.prototype];
      if (stats && typeof fb.rating === 'number') {
        stats.ratingSum += fb.rating;
        stats.feedbackCount += 1;
      }
      // Keep only a bounded window in memory
      recentRing.push({
        id: fb.id,
        prototype: fb.prototype,
        rating: fb.rating,
        level: fb.level ?? null,
        comment: fb.comment ?? '',
        tags: Array.isArray(fb.tags) ? fb.tags : [],
        ...(fb.channel ? { channel: fb.channel } : {}),
        createdAt: fb.createdAt
      });
      if (recentRing.length > feedbackLimit) {
        recentRing.shift();
      }
    });

    let durationTotal = 0;
    for (const ms of sessionMaxDuration.values()) {
      durationTotal += ms;
    }
    const avgSessionDurationMs = sessionMaxDuration.size > 0
      ? Math.round(durationTotal / sessionMaxDuration.size)
      : 0;

    const games = {};
    for (const proto of ALLOWED_PROTOTYPES) {
      const raw = gameStats[proto];
      const finalizedLevels = {};
      for (const [lvlKey, bucket] of Object.entries(raw.levels)) {
        finalizedLevels[lvlKey] = finalizeLevelBucket(bucket);
      }
      games[proto] = {
        launches: raw.launches,
        uniquePlayers: raw.uniqueSessions.size,
        adPromptsShown: raw.adPromptsShown,
        adsWatched: raw.adsWatched,
        adWatchConversionRate: raw.adPromptsShown > 0
          ? roundRate(raw.adsWatched / raw.adPromptsShown)
          : 0,
        avgRating: raw.feedbackCount > 0 ? roundRate(raw.ratingSum / raw.feedbackCount, 2) : null,
        feedbackCount: raw.feedbackCount,
        funnel: {
          levels: finalizedLevels,
          keyMilestones: {
            lv1: finalizedLevels['1'],
            lv2: finalizedLevels['2'],
            lv3: finalizedLevels['3'],
            lv4To10: aggregateLevelRange(finalizedLevels, 4, 10)
          }
        }
      };
    }

    const formattedAdByGame = {};
    for (const [g, counts] of Object.entries(adByGame)) {
      formattedAdByGame[g] = {
        promptsShown: counts.promptsShown,
        watched: counts.watched,
        conversionRate: counts.promptsShown > 0 ? roundRate(counts.watched / counts.promptsShown) : 0
      };
    }

    const formattedAdByPlacement = {};
    for (const [p, counts] of Object.entries(adByPlacement)) {
      formattedAdByPlacement[p] = {
        promptsShown: counts.promptsShown,
        watched: counts.watched,
        conversionRate: counts.promptsShown > 0 ? roundRate(counts.watched / counts.promptsShown) : 0
      };
    }

    return {
      generatedAt: new Date().toISOString(),
      date: today,
      summary: {
        totalRegistrations,
        registrationsToday,
        activeSessionsToday: todaySessions.size,
        totalSessions: allSessions.size,
        totalEvents,
        totalFeedback,
        avgSessionDurationMs,
        registrationsByChannel,
        registrationsByRole
      },
      clicks: {
        totalClicks,
        byGame: clicksByGame,
        byButton: clicksByButton,
        byGameAndButton: clicksByGameAndButton
      },
      games,
      ads: {
        totalPromptsShown: totalAdPrompts,
        totalAdsWatched,
        overallConversionRate: totalAdPrompts > 0 ? roundRate(totalAdsWatched / totalAdPrompts) : 0,
        byGame: formattedAdByGame,
        byPlacement: formattedAdByPlacement
      },
      latestFeedback: recentRing.reverse()
    };
  }
}
