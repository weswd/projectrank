import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TelemetryStore } from './store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..');

const GAME_LABELS = Object.freeze({
  'storage-rogue': '原型A ·《苟道储物袋》(storage-rogue)',
  'alchemy-sort': '原型B ·《废灵根淬丹录》(alchemy-sort)'
});

function pct(rate) {
  return `${(rate * 100).toFixed(1)}%`;
}

function formatDuration(ms) {
  if (!ms || ms <= 0) return '0s';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m${rem}s`;
}

function formatKvMap(map) {
  const entries = Object.entries(map || {});
  if (entries.length === 0) return '暂无';
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${v}`)
    .join(' | ');
}

function formatMilestoneLine(label, m) {
  if (!m) return `  - ${label}: 暂无数据`;
  return `  - ${label}: 启动 ${m.starts} | 通关 ${m.completes} (${pct(m.clearRate)}) | 失败 ${m.fails} | 流失 ${m.dropOffCount} (${pct(m.dropOffRate)})`;
}

/**
 * Formats an `/api/ops/digest` JSON payload into a clean Chinese founder briefing.
 */
export function formatChineseBriefing(digest) {
  const { summary, clicks, games, ads, latestFeedback } = digest;
  const lines = [];

  lines.push(`=== 修仙小游戏测试场 · 创始人运营简报 (${digest.date}) ===`);
  lines.push(`生成时间: ${digest.generatedAt}`);
  lines.push('');
  lines.push('【一、核心大盘】');
  lines.push(
    `累计注册: ${summary.totalRegistrations} | 今日新增: ${summary.registrationsToday} | 今日活跃会话: ${summary.activeSessionsToday} | 累计会话: ${summary.totalSessions}`
  );
  lines.push(
    `累计埋点事件: ${summary.totalEvents} | 累计玩家反馈: ${summary.totalFeedback} | 平均单次时长: ${formatDuration(summary.avgSessionDurationMs)}`
  );
  lines.push(`渠道分布: ${formatKvMap(summary.registrationsByChannel)}`);
  lines.push(`角色分布: ${formatKvMap(summary.registrationsByRole)}`);

  lines.push('');
  lines.push('【二、双原型赛马与核心漏斗】');
  for (const gameKey of ['storage-rogue', 'alchemy-sort']) {
    const g = games?.[gameKey];
    if (!g) continue;
    const label = GAME_LABELS[gameKey] ?? gameKey;
    const ratingStr = g.avgRating !== null ? `${g.avgRating}/5.0 (${g.feedbackCount}条)` : '暂无评分';
    lines.push(`▶ ${label}`);
    lines.push(
      `  启动: ${g.launches} | 独立玩家: ${g.uniquePlayers} | 玩家评分: ${ratingStr} | 广告转化: ${g.adsWatched}/${g.adPromptsShown} (${pct(g.adWatchConversionRate)})`
    );
    const km = g.funnel?.keyMilestones;
    lines.push(formatMilestoneLine('Lv1 新手破冰 (0-30s)', km?.lv1));
    lines.push(formatMilestoneLine('Lv2 微创新体验', km?.lv2));
    lines.push(formatMilestoneLine('Lv3 高潮与痛点卡点', km?.lv3));
    lines.push(formatMilestoneLine('Lv4-10 成长留存段', km?.lv4To10));
  }

  lines.push('');
  lines.push('【三、广告变现与交互热点】');
  lines.push(
    `全局激励广告: 触发 ${ads.totalPromptsShown} 次 | 看完 ${ads.totalAdsWatched} 次 | 总转化率 ${pct(ads.overallConversionRate)}`
  );
  const topButtons = Object.entries(clicks?.byButton || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([btn, cnt]) => `${btn}(${cnt})`)
    .join(', ');
  lines.push(`总点击: ${clicks?.totalClicks ?? 0} | 热门按钮 Top5: ${topButtons || '暂无'}`);

  lines.push('');
  lines.push('【四、最新玩家反馈 (Top 5)】');
  const feedbackItems = (latestFeedback || []).slice(0, 5);
  if (feedbackItems.length === 0) {
    lines.push('  暂无玩家反馈');
  } else {
    for (const fb of feedbackItems) {
      const lvlTag = fb.level ? `Lv${fb.level}` : '大厅';
      const comment = fb.comment ? fb.comment : '(仅打分无文字)';
      lines.push(`  - [${fb.prototype} · ${lvlTag} · ${fb.rating}★] ${comment}`);
    }
  }

  lines.push('');
  lines.push('【五、自动运营诊断】');
  const alerts = [];
  for (const gameKey of ['storage-rogue', 'alchemy-sort']) {
    const g = games?.[gameKey];
    if (!g) continue;
    const lv1 = g.funnel?.keyMilestones?.lv1;
    if (lv1 && lv1.starts >= 3 && lv1.clearRate < 0.9) {
      alerts.push(`[红灯] ${gameKey} Lv1 通关率仅 ${pct(lv1.clearRate)} (<90%)，需立即简化首关引导！`);
    }
    const lv3 = g.funnel?.keyMilestones?.lv3;
    if (lv3 && lv3.starts >= 3 && g.adPromptsShown > 0 && g.adWatchConversionRate >= 0.4) {
      alerts.push(`[绿灯] ${gameKey} Lv3 痛点自然激发广告转化达 ${pct(g.adWatchConversionRate)}，变现节点有效。`);
    }
  }
  const aRating = games?.['storage-rogue']?.avgRating;
  const bRating = games?.['alchemy-sort']?.avgRating;
  if (aRating !== null && bRating !== null && aRating !== bRating) {
    const winner = aRating > bRating ? 'storage-rogue (原型A)' : 'alchemy-sort (原型B)';
    alerts.push(`[赛马领先] 当前玩家口碑领先者: ${winner} (${Math.max(aRating, bRating)}★ vs ${Math.min(aRating, bRating)}★)。`);
  }
  if (alerts.length === 0) {
    alerts.push('[观察中] 当前样本量较小或各项指标正常，继续收集 Lv1-10 数据。');
  }
  for (const item of alerts) {
    lines.push(`  • ${item}`);
  }

  return lines.join('\n');
}

function parseCliArgs(argv) {
  const args = { json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      args.json = true;
    } else if (arg === '--url' && argv[i + 1]) {
      args.url = argv[++i];
    } else if (arg === '--data-dir' && argv[i + 1]) {
      args.dataDir = argv[++i];
    } else if (arg === '--date' && argv[i + 1]) {
      args.date = argv[++i];
    }
  }
  return args;
}

async function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  const targetUrl = args.url ?? process.env.STUDIO_OPS_URL;
  let digest;

  if (targetUrl) {
    const token = process.env.OPS_READONLY_TOKEN;
    if (!token) {
      console.error('OPS_READONLY_TOKEN is required when querying --url');
      process.exit(1);
    }
    const endpoint = new URL('/api/ops/digest', targetUrl);
    if (args.date) endpoint.searchParams.set('date', args.date);
    const res = await fetch(endpoint, {
      headers: { 'x-ops-token': token }
    });
    if (!res.ok) {
      console.error(`Failed to fetch ops digest: HTTP ${res.status}`);
      process.exit(1);
    }
    digest = await res.json();
  } else {
    const dataDirInput = args.dataDir ?? process.env.STUDIO_DATA_DIR;
    const dataDir = dataDirInput
      ? path.resolve(process.cwd(), dataDirInput)
      : path.resolve(STUDIO_ROOT, 'data');
    const store = new TelemetryStore(dataDir);
    digest = await store.buildOpsDigest(args.date ? { today: args.date } : {});
  }

  if (args.json) {
    console.log(JSON.stringify(digest, null, 2));
  } else {
    console.log(formatChineseBriefing(digest));
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  runCli().catch((err) => {
    console.error('[ops-report] error:', err.message);
    process.exit(1);
  });
}
