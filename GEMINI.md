# GEMINI.md — Mortal Cultivation Mini-Game Studio Charter & Guardrails

> **Scope**: Authoritative engineering, product, and operational charter for the WeChat / Douyin 9:16 portrait Mortal Cultivation (凡人流修仙) whitebox horse-race studio (`minigame/`, `studio-server/`, `deploy/`, `scripts/`, `docs/`).

---

## 1. The 5 Survival Iron Rules (五大生存铁律)

1. **Channel-First Reverse Design (渠道倒推设计)**
   - Design backwards from **WeChat Mini-Game (微信小游戏)** and **Douyin Mini-Game (抖音小游戏)** feed reality: **9:16 portrait**, strict one-handed bottom-45% thumb ergonomics, **<=30s zero-text onboarding**, and native rewarded-ad hooks.
   - Do not build PC/landscape systems and shrink them onto mobile later.

2. **80% Proven Framework + 20% Mortal Cultivation Twist (80%成熟玩法 + 20%凡人流微创新)**
   - Core loop MUST stand on an already-validated casual/hybrid-casual framework (e.g., bag-grid auto-battler or liquid/elixir-sort puzzle).
   - Inject a crisp **20% Mortal Cultivation (凡人流修仙) twist**: adjacent sword-pill bag resonance, cauldron purity breakthrough, realm tribulation tension.

3. **2-Week Whitebox Prototype + Ruthless Kill Threshold (两周白盒验证 + 铁血止损线)**
   - Ship playable whitebox prototypes to `test.projectrank.top` within 2 weeks.
   - Measure cold traffic behavior via `data-ops` telemetry (`studio-server`).
   - **Ruthless Kill Threshold**: Any prototype failing to reach **25–30% D1 retention** (or failing Level 1–3 onboarding funnel benchmarks) MUST be killed immediately—never sunk-cost polished.

4. **System-Driven, Not Content-Heavy (系统驱动，拒绝堆内容)**
   - Build for a 1–3 person lean studio. Rely on algorithmic level factories (100+ BFS-verified solvable puzzles, Monte Carlo simulated waves) and systemic synergies instead of heavy hand-crafted art/cutscene/dialogue pipelines.

5. **5-Second Silent GIF Visual Hook on Page 1 (首屏5秒无声动图视觉钩子)**
   - Within the first 5 seconds—even muted in a social feed—the screen must deliver an unmistakable visual hook (e.g., flying sword storm clearing a wave, golden core tribulation lightning, full-cauldron elixir resonance burst).

---

## 2. The 3 Fatal Traps (三大致命陷阱)

1. **Trap 1: Scope Creep (范围蔓延)**
   - Reject open-world narratives, sprawling skill trees, heavy 3D engines (Cocos/Unity bloat), or guild/social meta before core D1 retention is validated.
2. **Trap 2: Disconnected Monetization (商业化与痛点脱节)**
   - Never spam forced interstitials. Bind rewarded ads (`wx.createRewardedVideoAd` / H5 test preview) exclusively to genuine player tension points (e.g., *"经脉受损：看广告激活护脉血盾逆转渡劫"* or unlocking an emergency cauldron slot when 1 move from clearing).
3. **Trap 3: Polite Praise Over Cold Data (轻信礼貌夸奖，无视冰冷留存数据)**
   - Ignore subjective compliments from peers. Trust only cold behavioral telemetry from `/api/ops/digest` (`level_start`, `level_complete`, `level_fail`, `ad_watched`, session duration, D1 retention).

---

## 3. Anthropic Verify → Decide → Kill Horse-Race Workflow

We run competing whitebox prototypes side by side in a unified 9:16 H5 Test Arena (`test.projectrank.top`):
- **Prototype A**: 《苟道储物袋》 (`storage-rogue` — Bag-grid packing + flying-sword/pill synergy auto-battler)
- **Prototype B**: 《废灵根淬丹录》 (`alchemy-sort` — Spirit elixir sorting + cauldron purity & tribulation refine)

### Horse-Race Loop
1. **Verify (Automated + Critic Gates)**
   - **Level Math Gate**: `node minigame/tools/verify-levels.mjs` enforces 100% BFS solvability on `alchemy-levels.json` (Lv1–100) and 10,000-run Monte Carlo curve validation on `storage-waves.json` (Lv1–10).
   - **Data Ops Gate**: `node --test studio-server/tests/ops-server.test.mjs` verifies telemetry ingestion and token-protected `/api/ops/digest`.
   - **Dual-Build Gate**: `node minigame/scripts/build.mjs` compiles zero-bloat `minigame/dist/web/` and `minigame/dist/wechat/`.
   - **Player-Critic Gate**: `player-critic` scores both prototypes on Lv1–10 across 7 dimensions (0–100, passing bar **>= 85/100**) with **strict Veto Power on Levels 1, 2, and 3**.
   - **QA & Security Gate**: `qa-tester` + `node deploy/verify-migration-safety.mjs` confirm zero legacy regressions, zero IP violations, and strict staging isolation.
2. **Decide (Cold Funnel Comparison)**
   - Compare Lv1 <=30s clear rate, Lv2 twist comprehension, Lv3 climax & rewarded-ad conversion rate, and D1 retention via `studio-server/src/ops-report.mjs`.
3. **Kill (Ruthless Pruning)**
   - Kill the losing prototype (or kill both and pivot if D1 < 25–30%). Only the validated winner graduates to production WeChat/Douyin scale-up.

---

## 4. Multi-Agent Roster & Ownership Boundaries

| Agent | Role | Owned Paths | Hard Gate / Authority |
|---|---|---|---|
| `coordinator` | Swarm Orchestrator | Integration & git commits | Final merge, branch hygiene, horse-race adjudication |
| `architect` | Root, Ops & CI/CD | `GEMINI.md`, `CLAUDE.md`, `docs/MULTI_AGENT_PLAYBOOK.md`, `.env.example`, `scripts/upload-wechat.mjs`, `deploy/*`, `.github/workflows/deploy.yml` | Staging-only deploy safety & survival guardrails |
| `ui-designer` | 9:16 UI/UX & Juice | `docs/DESIGN_SYSTEM.md` | Bottom 45% thumb zone, zero-text Lv1, 5s GIF hook tokens |
| `level-math` | 100x AI Level Factory | `minigame/levels/`, `minigame/tools/` | 100% BFS solvability Lv1–100 + 10k-run Monte Carlo check |
| `data-ops` | Lean Telemetry & Digest | `studio-server/` | Zero-dep Node 24 ESM (<35MB RAM), `/api/ops/digest` RBAC + `ops-report.mjs` |
| `game-dev` | Dual-Target Client | `minigame/src/`, `minigame/index.html`, `minigame/package.json`, `minigame/scripts/build.mjs`, `minigame/wechat-shell/` | Pure Web + WeChat dual build (`PlatformAdapter`) |
| `player-critic` | Ruthless Casual Critic | Read-only (no code edits) | **Lv1–10 7-Dim Scorecard (>=85/100) + Lv1/Lv2/Lv3 Veto Power** |
| `qa-tester` | Engineering QA & Security | `tests/` / verification only | Zero legacy diff (`backend/`, `public/`), IP audit, full test/build gate |
| `monitor` | Stall Monitor | Swarm board monitoring | Breaks stalls via `swarm_monitor` |

---

## 5. Strict IP Safety Policy (原创凡人流合规规范)

- **ZERO Copyrighted IP**: NEVER reference copyrighted Mortal Cultivation novel titles, copyrighted protagonist/companion names, or trademarked artifact names from existing commercial works anywhere in code, level JSONs, UI copy, or documentation.
- **Approved Original Terminology (凡人流原创术语)**:
  - Roles/Realms: 苟道散修、杂役弟子、废灵根、炼气期、筑基期、结丹期、元婴劫
  - Prototype A: 《苟道储物袋》、玄纹储物袋、青霜飞剑、蕴灵丹、聚气阵、护脉血盾、渡劫妖兽
  - Prototype B: 《废灵根淬丹录》、淬灵玉瓶、赤炎药液、青木灵露、玄水精华、紫霄丹炉、丹劫雷云

---

## 6. Legacy Isolation & Deployment Boundaries

1. **Read-Only Legacy Directories**: `backend/` and `public/` belong to the live production `projectrank` service. NEVER edit, delete, or reformat them (`git diff main -- backend/ public/` MUST remain empty).
2. **Production Server Off-Limits**: CI/CD and scripts MUST NEVER touch `/www/wwwroot/projectrank`, `KeyboardBackend`, `youpin8.top`, or any `.sql` database/migration files.
3. **Staging Target Only**:
   - Branch: `staging` (plus manual `workflow_dispatch`)
   - Path: `/www/wwwroot/test.projectrank.top`
   - Env symlink: `/www/wwwroot/shared/studio-staging.env` -> `/www/wwwroot/test.projectrank.top/.env`
   - PM2 process: `studio-staging` on `127.0.0.1:3001`
   - WeChat CI upload: runs via `scripts/upload-wechat.mjs` only when `WECHAT_APPID` and `WECHAT_UPLOAD_KEY` secrets exist, using a temp key on the whitelisted server that is immediately `rm -f` deleted.

---

## 7. Standard Verification Commands

```bash
node deploy/verify-migration-safety.mjs
node minigame/tools/verify-levels.mjs
node --test studio-server/tests/ops-server.test.mjs
node minigame/scripts/build.mjs
```
