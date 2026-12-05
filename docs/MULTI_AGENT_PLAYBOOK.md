# MULTI_AGENT_PLAYBOOK.md — Verify → Decide → Kill Playbook

This playbook operationalizes our **5 Survival Iron Rules**, **3 Fatal Traps**, **Anthropic Verify → Decide → Kill Horse-Race Workflow**, and **9-Agent Swarm Roster** for shipping WeChat/Douyin 9:16 Mortal Cultivation (凡人流修仙) micro-games.

---

## 1. Strategic Doctrine

### The 5 Survival Iron Rules
1. **Channel-First Reverse Design**: Start from WeChat/Douyin 9:16 portrait constraints—bottom 45% one-handed thumb hot-zone, top 15% compact HUD, <=30s zero-text onboarding, and native rewarded-ad tension hooks.
2. **80% Proven Framework + 20% Mortal Cultivation Twist**: Pair battle-tested casual mechanics (bag-grid auto-battler / liquid-sort puzzle) with a distinct 20% Mortal Cultivation twist (sword-pill resonance, cauldron purity breakthrough, realm tribulation).
3. **2-Week Whitebox Prototype + Ruthless Kill Threshold**: Ship whitebox builds to `test.projectrank.top` in <=2 weeks; **kill** any prototype with **<25–30% D1 retention** or broken Lv1–3 onboarding.
4. **System-Driven, Not Content-Heavy**: Algorithmic 100-level factories + Monte Carlo wave balancing replace expensive manual art/story bloat.
5. **5-Second Silent GIF Visual Hook on Page 1**: Immediate silent visual climax in <=5s (flying sword storm, golden core lightning, full-vial resonance burst).

### The 3 Fatal Traps
- **Scope Creep**: Blocking feature creep (open worlds, heavy engines, lore walls) before D1 retention passes.
- **Disconnected Monetization**: Never use spam ads; reward ads only solve real tension pain points (Lv3 shield/slot rescue).
- **Polite Praise Over Cold Data**: Ignore polite compliments; decide exclusively via `/api/ops/digest` funnel & retention metrics.

---

## 2. Full Multi-Agent Roster & Handoff Protocol

| Agent | Responsibility | Strict File Ownership |
|---|---|---|
| `coordinator` | Swarm lead, conflict resolution, final integration & `git commit` | Branch merges & final commits |
| `architect` | Charter docs, `.env.example`, WeChat CI uploader, PM2/Nginx/CI safety | `GEMINI.md`, `CLAUDE.md`, `docs/MULTI_AGENT_PLAYBOOK.md`, `.env.example`, `scripts/upload-wechat.mjs`, `deploy/*`, `.github/workflows/deploy.yml` |
| `ui-designer` | 9:16 design tokens, Lv1–10 onboarding & 5s GIF hook spec | `docs/DESIGN_SYSTEM.md` |
| `level-math` | 100x BFS level factory (`alchemy-levels.json`), 10k-run Monte Carlo waves (`storage-waves.json`), gatekeeper `verify-levels.mjs` | `minigame/levels/`, `minigame/tools/` |
| `data-ops` | Zero-dep Node 24 ESM server (<35MB RAM), telemetry ingestion, token-protected `/api/ops/digest`, `ops-report.mjs` | `studio-server/` |
| `game-dev` | Dual-target `PlatformAdapter` (`WebPreviewAdapter` + `WeChatAdapter`), both prototypes, `minigame/scripts/build.mjs` | `minigame/src/`, `minigame/index.html`, `minigame/package.json`, `minigame/scripts/build.mjs`, `minigame/wechat-shell/` |
| `player-critic` | Target casual player reviewing `DESIGN_SYSTEM.md` and scoring Lv1–10 on both prototypes (7 dimensions, 0–100) | Read-only (no code edits) |
| `qa-tester` | Legacy isolation audit, IP/secret audit, deploy safety check, all automated tests & builds | `tests/` / read-only verification |
| `monitor` | Checks swarm progress and breaks stalls | Swarm board only |

---

## 3. Player-Critic 7-Dimension Scorecard & Lv1/2/3 Veto Power

`player-critic` evaluates **Prototype A** and **Prototype B** independently on Levels 1–10. Any veto or total score **< 85/100** forces immediate targeted fixes by `game-dev` or `level-math` before release:

| Dim | Max Pts | Evaluation Criteria | Veto Trigger |
|---|---|---|---|
| 1 | 20 | **0–15s/30s Zero-Text Onboarding (Lv1)** | **HARD VETO** if blocking tutorial text appears or Lv1 takes >30s |
| 2 | 15 | **Lv2 20%-Micro-Innovation Clarity** | **HARD VETO** if Mortal Cultivation twist is invisible or confusing on Lv2 |
| 3 | 20 | **Lv3 Climax & 5-Second Silent GIF Hook** | **HARD VETO** if Lv3 lacks a dramatic near-death/screen-clear climax frame |
| 4 | 15 | **Lv4–10 Smooth Curve & Zero-Deadlock Guarantee** | Fails if sudden difficulty cliff or unsolvable state exists |
| 5 | 10 | **9:16 One-Handed Thumb Ergonomics & Juice** | Fails if controls sit outside bottom 45% thumb zone or lack feedback |
| 6 | 10 | **Rewarded Ad Pain-Point Naturalness** | Fails if ads feel spammy instead of solving genuine Lv3/Lv5/Lv8/Lv10 tension |
| 7 | 10 | **Mortal Cultivation Flavor & IP Compliance** | **HARD VETO** if any copyrighted IP name appears |

---

## 4. Data-Ops Reporting & Horse-Race Decision Loop

1. **Telemetry Contract (`studio-server`)**:
   - `POST /api/telemetry/register`: registers anonymous session (`role`, `channel`).
   - `POST /api/telemetry/event`: records `click`, `game_launch`, `level_start`, `level_complete`, `level_fail`, `ad_prompt_shown`, `ad_watched`, `session_duration_ms`.
   - `POST /api/telemetry/feedback`: records 1-tap player rating, level, prototype choice, and comment.
   - `GET /api/ops/digest`: zero-login read-only digest protected by `OPS_READONLY_TOKEN` (`x-ops-token` or `Authorization: Bearer ...`), never exposing raw IPs or secrets.
2. **Founder Briefing**:
   - Run `node studio-server/src/ops-report.mjs` to print a Chinese founder digest summarizing Lv1/Lv2/Lv3 & Lv4–10 funnel completion rates, ad conversion rate, and latest comments.
3. **Verify → Decide → Kill**:
   - **Verify**: Pass all 4 automated gates + `player-critic` >= 85/100 + `qa-tester` sign-off.
   - **Decide**: Compare Prototype A vs Prototype B on staging `test.projectrank.top` cold traffic.
   - **Kill**: Cut the weaker prototype (or kill both if D1 retention < 25–30%).

---

## 5. Strict IP Compliance & Staging-Only Ops Rules

- **IP Compliance**: Strictly original Mortal Cultivation (凡人流修仙) naming only. Zero copyrighted novel titles, protagonist/companion names, or trademarked artifacts.
- **Legacy Isolation**: `backend/` and `public/` are immutable legacy production assets (`git diff main -- backend/ public/` must be empty).
- **Staging Deploy Boundary**:
  - `.github/workflows/deploy.yml` runs ONLY on `staging` push (or `workflow_dispatch`).
  - Deploys ONLY to `/www/wwwroot/test.projectrank.top` (PM2 `studio-staging`, port `3001`, env symlink `/www/wwwroot/shared/studio-staging.env`).
  - NEVER touches `/www/wwwroot/projectrank`, `KeyboardBackend`, `youpin8.top`, or `.sql` files.
  - Temp WeChat upload keys written on the whitelisted server are immediately removed via `rm -f`.
