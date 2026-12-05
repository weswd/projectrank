import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { formatChineseBriefing } from '../src/ops-report.mjs';
import { startStudioServer } from '../src/server.mjs';

const execFileAsync = promisify(execFile);
const OPS_TOKEN = 'test-readonly-ops-secret-token-2026';

async function setupFixture({ opsToken = OPS_TOKEN } = {}) {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'studio-ops-test-'));
  const staticDir = path.join(tmpRoot, 'dist-web');
  const dataDir = path.join(tmpRoot, 'data');
  await mkdir(staticDir, { recursive: true });
  await mkdir(path.join(staticDir, 'assets'), { recursive: true });
  await writeFile(path.join(staticDir, 'index.html'), '<!doctype html><html><body>Studio Arena</body></html>', 'utf8');
  await writeFile(path.join(staticDir, 'assets', 'app.js'), 'console.log("ok");', 'utf8');

  const fixedNow = new Date('2026-12-05T12:00:00.000Z');
  const { server, config } = await startStudioServer({
    port: 0,
    host: '127.0.0.1',
    staticDir,
    dataDir,
    opsToken,
    now: () => fixedNow
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const cleanup = async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(tmpRoot, { recursive: true, force: true });
  };

  return { baseUrl, dataDir, staticDir, config, cleanup };
}

test('serves static H5 assets, SPA fallback, health check, and blocks traversal', async () => {
  const fx = await setupFixture();
  try {
    const indexRes = await fetch(`${fx.baseUrl}/`);
    assert.equal(indexRes.status, 200);
    assert.match(indexRes.headers.get('content-type') || '', /text\/html/);
    assert.match(await indexRes.text(), /Studio Arena/);

    const jsRes = await fetch(`${fx.baseUrl}/assets/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /javascript/);

    // SPA fallback for extensionless client route
    const spaRes = await fetch(`${fx.baseUrl}/prototype-a/play`);
    assert.equal(spaRes.status, 200);
    assert.match(await spaRes.text(), /Studio Arena/);

    // Missing static asset with extension returns 404
    const missingAssetRes = await fetch(`${fx.baseUrl}/assets/missing.js`);
    assert.equal(missingAssetRes.status, 404);

    // Path traversal blocked
    const traversalRes = await fetch(`${fx.baseUrl}/..%2f..%2fetc/passwd`);
    assert.equal(traversalRes.status, 403);

    // Health endpoint
    const healthRes = await fetch(`${fx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.status, 'healthy');
    assert.equal(typeof health.memoryMb, 'number');
  } finally {
    await fx.cleanup();
  }
});

test('enforces strict schema validation across register, event, and feedback endpoints', async () => {
  const fx = await setupFixture();
  try {
    // Invalid registration role
    const badRoleRes = await fetch(`${fx.baseUrl}/api/telemetry/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', role: 'superadmin' })
    });
    assert.equal(badRoleRes.status, 400);

    // Unknown extra field rejected
    const extraFieldRes = await fetch(`${fx.baseUrl}/api/telemetry/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', role: 'player', ip: '1.2.3.4' })
    });
    assert.equal(extraFieldRes.status, 400);

    // Event: level_start missing level
    const missingLevelRes = await fetch(`${fx.baseUrl}/api/telemetry/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventType: 'level_start', sessionId: 's1', game: 'storage-rogue' })
    });
    assert.equal(missingLevelRes.status, 400);

    // Event: click missing button
    const missingBtnRes = await fetch(`${fx.baseUrl}/api/telemetry/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventType: 'click', sessionId: 's1', game: 'arena' })
    });
    assert.equal(missingBtnRes.status, 400);

    // Event: out-of-range level & unknown eventType
    const badLevelRes = await fetch(`${fx.baseUrl}/api/telemetry/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventType: 'level_complete', sessionId: 's1', game: 'alchemy-sort', level: 101 })
    });
    assert.equal(badLevelRes.status, 400);

    const badTypeRes = await fetch(`${fx.baseUrl}/api/telemetry/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventType: 'hack_attempt', sessionId: 's1', game: 'alchemy-sort' })
    });
    assert.equal(badTypeRes.status, 400);

    // Feedback: invalid rating & invalid prototype
    const badRatingRes = await fetch(`${fx.baseUrl}/api/telemetry/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', prototype: 'alchemy-sort', rating: 6 })
    });
    assert.equal(badRatingRes.status, 400);

    const badProtoRes = await fetch(`${fx.baseUrl}/api/telemetry/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', prototype: 'unknown-game', rating: 5 })
    });
    assert.equal(badProtoRes.status, 400);
  } finally {
    await fx.cleanup();
  }
});

test('protects /api/ops/digest with 401/403 token guard and never leaks secrets or raw IPs', async () => {
  const fx = await setupFixture();
  try {
    // Missing header -> 401
    const noAuth = await fetch(`${fx.baseUrl}/api/ops/digest`);
    assert.equal(noAuth.status, 401);

    // Wrong x-ops-token -> 403
    const badXToken = await fetch(`${fx.baseUrl}/api/ops/digest`, {
      headers: { 'x-ops-token': 'wrong-token' }
    });
    assert.equal(badXToken.status, 403);

    // Wrong Bearer token -> 403
    const badBearer = await fetch(`${fx.baseUrl}/api/ops/digest`, {
      headers: { authorization: 'Bearer wrong-token' }
    });
    assert.equal(badBearer.status, 403);

    // Non-Bearer auth header -> 403
    const basicAuth = await fetch(`${fx.baseUrl}/api/ops/digest`, {
      headers: { authorization: 'Basic dXNlcjpwYXNz' }
    });
    assert.equal(basicAuth.status, 403);

    // Authorized via Authorization: Bearer
    const okBearer = await fetch(`${fx.baseUrl}/api/ops/digest`, {
      headers: {
        authorization: `Bearer ${OPS_TOKEN}`,
        'x-forwarded-for': '203.0.113.88'
      }
    });
    assert.equal(okBearer.status, 200);
    const bodyText = await okBearer.text();
    assert.equal(bodyText.includes(OPS_TOKEN), false);
    assert.equal(bodyText.includes('203.0.113.88'), false);
    assert.equal(bodyText.includes(fx.dataDir), false);
  } finally {
    await fx.cleanup();
  }

  // Disabled when OPS_READONLY_TOKEN is not configured -> fail closed 403
  const fxDisabled = await setupFixture({ opsToken: '' });
  try {
    const res = await fetch(`${fxDisabled.baseUrl}/api/ops/digest`, {
      headers: { 'x-ops-token': 'anything' }
    });
    assert.equal(res.status, 403);
  } finally {
    await fxDisabled.cleanup();
  }
});

test('aggregates registrations, clicks, Lv1-10 funnel, ads, feedback, and Chinese founder briefing accurately', async () => {
  const fx = await setupFixture();
  try {
    const post = (endpoint, payload) =>
      fetch(`${fx.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '198.51.100.42'
        },
        body: JSON.stringify(payload)
      });

    // 1. Register 3 sessions across channels & roles
    for (const reg of [
      { sessionId: 'sess-1', role: 'player', channel: 'wechat', platform: 'wechat' },
      { sessionId: 'sess-2', role: 'tester', channel: 'h5', platform: 'mobile' },
      { sessionId: 'sess-3', role: 'critic', channel: 'douyin', platform: 'mobile' }
    ]) {
      const r = await post('/api/telemetry/register', reg);
      assert.equal(r.status, 201);
    }

    // 2. Concurrent event burst covering clicks, launches, Lv1-Lv10 funnel, ads, session_duration_ms
    const events = [
      { eventType: 'click', sessionId: 'sess-1', game: 'arena', button: 'switch_proto_a' },
      { eventType: 'click', sessionId: 'sess-1', game: 'storage-rogue', button: 'start_level' },
      { eventType: 'click', sessionId: 'sess-2', game: 'alchemy-sort', button: 'pour_vial' },
      { eventType: 'game_launch', sessionId: 'sess-1', game: 'storage-rogue' },
      { eventType: 'game_launch', sessionId: 'sess-2', game: 'storage-rogue' },
      { eventType: 'game_launch', sessionId: 'sess-3', game: 'alchemy-sort' },

      // storage-rogue Lv1: 2 starts, 2 completes (100% clear)
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 1 },
      { eventType: 'level_complete', sessionId: 'sess-1', game: 'storage-rogue', level: 1, durationMs: 12000 },
      { eventType: 'level_start', sessionId: 'sess-2', game: 'storage-rogue', level: 1 },
      { eventType: 'level_complete', sessionId: 'sess-2', game: 'storage-rogue', level: 1, durationMs: 18000 },

      // storage-rogue Lv2: 2 starts, 1 complete, 1 fail (50% clear, 50% drop-off)
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 2 },
      { eventType: 'level_complete', sessionId: 'sess-1', game: 'storage-rogue', level: 2 },
      { eventType: 'level_start', sessionId: 'sess-2', game: 'storage-rogue', level: 2 },
      { eventType: 'level_fail', sessionId: 'sess-2', game: 'storage-rogue', level: 2 },

      // storage-rogue Lv3: 2 starts, 1 fail -> ad_prompt_shown x2, ad_watched x1 -> 1 complete
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 3 },
      { eventType: 'level_fail', sessionId: 'sess-1', game: 'storage-rogue', level: 3 },
      { eventType: 'ad_prompt_shown', sessionId: 'sess-1', game: 'storage-rogue', level: 3, adPlacement: 'bloodline_shield' },
      { eventType: 'ad_watched', sessionId: 'sess-1', game: 'storage-rogue', level: 3, adPlacement: 'bloodline_shield' },
      { eventType: 'level_complete', sessionId: 'sess-1', game: 'storage-rogue', level: 3, assistedByAd: true },
      { eventType: 'level_start', sessionId: 'sess-2', game: 'storage-rogue', level: 3 },
      { eventType: 'ad_prompt_shown', sessionId: 'sess-2', game: 'storage-rogue', level: 3, adPlacement: 'bloodline_shield' },

      // storage-rogue Lv4-10 funnel coverage
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 4 },
      { eventType: 'level_complete', sessionId: 'sess-1', game: 'storage-rogue', level: 4 },
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 5 },
      { eventType: 'level_complete', sessionId: 'sess-1', game: 'storage-rogue', level: 5 },
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 8 },
      { eventType: 'level_fail', sessionId: 'sess-1', game: 'storage-rogue', level: 8 },
      { eventType: 'level_start', sessionId: 'sess-1', game: 'storage-rogue', level: 10 },

      // alchemy-sort Lv1-3
      { eventType: 'level_start', sessionId: 'sess-3', game: 'alchemy-sort', level: 1 },
      { eventType: 'level_complete', sessionId: 'sess-3', game: 'alchemy-sort', level: 1, moves: 3 },
      { eventType: 'level_start', sessionId: 'sess-3', game: 'alchemy-sort', level: 3 },
      { eventType: 'ad_prompt_shown', sessionId: 'sess-3', game: 'alchemy-sort', level: 3, adPlacement: 'extra_cauldron' },
      { eventType: 'ad_watched', sessionId: 'sess-3', game: 'alchemy-sort', level: 3, adPlacement: 'extra_cauldron' },
      { eventType: 'level_complete', sessionId: 'sess-3', game: 'alchemy-sort', level: 3, assistedByAd: true },

      // session durations (snake_case & camelCase)
      { eventType: 'session_duration', sessionId: 'sess-1', game: 'storage-rogue', session_duration_ms: 90000 },
      { eventType: 'session_end', sessionId: 'sess-3', game: 'alchemy-sort', sessionDurationMs: 60000 }
    ];

    const eventResponses = await Promise.all(events.map((ev) => post('/api/telemetry/event', ev)));
    for (const res of eventResponses) {
      assert.equal(res.status, 201);
    }

    // 3. Feedback submissions
    const fb1 = await post('/api/telemetry/feedback', {
      sessionId: 'sess-1',
      prototype: 'storage-rogue',
      rating: 5,
      level: 3,
      comment: '飞剑共鸣太爽了，第3关护脉血盾救命！',
      tags: ['爽感足', 'Lv3高潮'],
      channel: 'wechat'
    });
    assert.equal(fb1.status, 201);

    const fb2 = await post('/api/telemetry/feedback', {
      sessionId: 'sess-3',
      prototype: 'alchemy-sort',
      rating: 4,
      level: 3,
      comment: '倒丹药配色顺眼，第3关加鼎槽刚需'
    });
    assert.equal(fb2.status, 201);

    // 4. Query digest with x-ops-token
    const digestRes = await fetch(`${fx.baseUrl}/api/ops/digest`, {
      headers: { 'x-ops-token': OPS_TOKEN }
    });
    assert.equal(digestRes.status, 200);
    const digest = await digestRes.json();

    assert.equal(digest.date, '2026-12-05');
    assert.equal(digest.summary.totalRegistrations, 3);
    assert.equal(digest.summary.registrationsToday, 3);
    assert.equal(digest.summary.activeSessionsToday, 3);
    assert.equal(digest.summary.totalSessions, 3);
    assert.equal(digest.summary.totalEvents, events.length);
    assert.equal(digest.summary.totalFeedback, 2);
    assert.equal(digest.summary.avgSessionDurationMs, 75000);
    assert.deepEqual(digest.summary.registrationsByChannel, { wechat: 1, h5: 1, douyin: 1 });

    // Clicks
    assert.equal(digest.clicks.totalClicks, 3);
    assert.equal(digest.clicks.byButton.switch_proto_a, 1);
    assert.equal(digest.clicks.byGame['storage-rogue'], 1);

    // Storage-rogue funnel & ads
    const gameA = digest.games['storage-rogue'];
    assert.equal(gameA.launches, 2);
    assert.equal(gameA.uniquePlayers, 2);
    assert.equal(gameA.avgRating, 5);
    assert.equal(gameA.adPromptsShown, 2);
    assert.equal(gameA.adsWatched, 1);
    assert.equal(gameA.adWatchConversionRate, 0.5);

    assert.equal(gameA.funnel.keyMilestones.lv1.starts, 2);
    assert.equal(gameA.funnel.keyMilestones.lv1.completes, 2);
    assert.equal(gameA.funnel.keyMilestones.lv1.clearRate, 1);
    assert.equal(gameA.funnel.keyMilestones.lv2.clearRate, 0.5);
    assert.equal(gameA.funnel.keyMilestones.lv2.dropOffRate, 0.5);
    assert.equal(gameA.funnel.keyMilestones.lv3.starts, 2);
    assert.equal(gameA.funnel.keyMilestones.lv3.completes, 1);
    assert.equal(gameA.funnel.keyMilestones.lv3.fails, 1);
    assert.equal(gameA.funnel.keyMilestones.lv4To10.starts, 4);
    assert.equal(gameA.funnel.keyMilestones.lv4To10.completes, 2);
    assert.equal(gameA.funnel.keyMilestones.lv4To10.fails, 1);
    assert.equal(gameA.funnel.keyMilestones.lv4To10.clearRate, 0.5);
    assert.equal(gameA.funnel.keyMilestones.lv4To10.dropOffCount, 2);

    // Overall ads
    assert.equal(digest.ads.totalPromptsShown, 3);
    assert.equal(digest.ads.totalAdsWatched, 2);
    assert.equal(digest.ads.overallConversionRate, 0.6667);

    // Latest feedback (newest first)
    assert.equal(digest.latestFeedback.length, 2);
    assert.equal(digest.latestFeedback[0].prototype, 'alchemy-sort');
    assert.equal(digest.latestFeedback[1].prototype, 'storage-rogue');
    assert.equal('sessionId' in digest.latestFeedback[0], false);

    // 5. Chinese founder briefing formatter & CLI check
    const briefing = formatChineseBriefing(digest);
    assert.match(briefing, /创始人运营简报/);
    assert.match(briefing, /累计注册: 3/);
    assert.match(briefing, /苟道储物袋/);
    assert.match(briefing, /废灵根淬丹录/);
    assert.match(briefing, /Lv1 新手破冰/);
    assert.match(briefing, /Lv4-10 成长留存段/);
    assert.match(briefing, /飞剑共鸣太爽了/);

    const reportPath = path.resolve('studio-server/src/ops-report.mjs');
    const cliResult = await execFileAsync(process.execPath, [
      reportPath,
      '--data-dir',
      fx.dataDir,
      '--date',
      '2026-12-05'
    ]);
    assert.match(cliResult.stdout, /创始人运营简报/);
    assert.match(cliResult.stdout, /总转化率 66\.7%/);
  } finally {
    await fx.cleanup();
  }
});
