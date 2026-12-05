# CLAUDE.md — Mortal Cultivation Mini-Game Studio Rules & Architecture

> Shared engineering constitution for Claude Code / AI agents working in `/Users/boxi/Desktop/projectrank`. Mirrored with [GEMINI.md](./GEMINI.md) and [docs/MULTI_AGENT_PLAYBOOK.md](./docs/MULTI_AGENT_PLAYBOOK.md).

---

## 1. Core Mandate: The 5 Survival Iron Rules

1. **Channel-First Reverse Design**: Build backwards from WeChat/Douyin **9:16 portrait** mobile feeds—one-handed bottom-45% thumb hot-zone, **<=30s zero-text onboarding**, and native rewarded-ad tension hooks.
2. **80% Proven Framework + 20% Mortal Cultivation Twist**: Stand on proven casual frameworks (bag-grid auto-battler / liquid-sort puzzle) enhanced by a crisp 20% Mortal Cultivation (凡人流修仙) twist (adjacent sword-pill resonance, cauldron purity, tribulation climax).
3. **2-Week Whitebox Prototype + Ruthless Kill Threshold**: Deploy playable whitebox prototypes to `test.projectrank.top` fast; **KILL** any prototype below **25–30% D1 retention** or failing Lv1–3 funnel benchmarks.
4. **System-Driven, Not Content-Heavy**: Use pure Node.js algorithmic level factories (100+ BFS-verified levels + 10k-run Monte Carlo simulations) instead of expensive handcrafted content/story bloat.
5. **5-Second Silent GIF Visual Hook on Page 1**: Deliver an unmistakable high-contrast silent visual hook within 5 seconds (flying sword storm, golden core tribulation lightning, full-vial resonance burst).

---

## 2. The 3 Fatal Traps to Refuse

1. **No Scope Creep**: No heavy engines, open-world quests, or multi-system RPG bloat before D1 retention is proven.
2. **Monetization Tied to Pain Points**: Rewarded ads must rescue real gameplay tension (Lv3 Meridian Cracked shield / extra cauldron slot), never spam banners.
3. **Cold Retention Data > Polite Praise**: Judge prototypes solely on telemetry (`/api/ops/digest`, `ops-report.mjs`), never subjective opinions.

---

## 3. Anthropic Verify → Decide → Kill Horse-Race Workflow

We compete two whitebox prototypes in parallel:
- **Prototype A**: 《苟道储物袋》 (`storage-rogue`)
- **Prototype B**: 《废灵根淬丹录》 (`alchemy-sort`)

Workflow:
- **Verify**:
  - `node minigame/tools/verify-levels.mjs` (100% BFS solvability Lv1–100 + 10k-run Monte Carlo curve)
  - `node --test studio-server/tests/ops-server.test.mjs` (telemetry + `/api/ops/digest` RBAC)
  - `node minigame/scripts/build.mjs` (Web + WeChat Mini-Game dual output)
  - `node deploy/verify-migration-safety.mjs` (legacy isolation, deploy safety, IP & secret audit)
  - `player-critic` 7-dimension Lv1–10 evaluation (>=85/100) with **Lv1, Lv2, and Lv3 Veto Power**
- **Decide**: Compare Lv1 <=30s clear rate, Lv2 twist clarity, Lv3 climax & ad-watch conversion, and D1 retention via `data-ops`.
- **Kill**: Cut the losing prototype ruthlessly (or kill both if D1 < 25–30%).

---

## 4. Multi-Agent Roster

- `coordinator`: Swarm orchestrator, merges, final git commits.
- `architect`: Root charter (`GEMINI.md`, `CLAUDE.md`, `docs/MULTI_AGENT_PLAYBOOK.md`), `.env.example`, `scripts/upload-wechat.mjs`, `deploy/*`, `.github/workflows/deploy.yml`.
- `ui-designer`: `docs/DESIGN_SYSTEM.md` (9:16 thumb ergonomics, ink-jade palette, Lv1–10 onboarding & juice specs).
- `level-math`: `minigame/levels/`, `minigame/tools/` (100x BFS level factory + 10k-run simulator + `verify-levels.mjs`).
- `data-ops`: `studio-server/` (zero-dep Node 24 ESM telemetry server <35MB RAM, token-guarded `/api/ops/digest`, `ops-report.mjs`).
- `game-dev`: `minigame/src/`, `minigame/scripts/build.mjs`, `minigame/wechat-shell/` (dual Web/WeChat `PlatformAdapter` + both playable prototypes).
- `player-critic`: Read-only target casual player scoring Lv1–10 on 7 dimensions (0–100, >=85 bar) with **veto power on Lv1/Lv2/Lv3**.
- `qa-tester`: Read-only/test engineering QA auditing legacy isolation, IP compliance, secrets, deploy targets, and running all automated checks.
- `monitor`: Swarm stall monitor.

---

## 5. Strict IP Safety & Legacy Isolation

- **IP Safety**: NEVER use copyrighted novel titles, character names, or trademarked artifact names from existing commercial Mortal Cultivation works. Use strictly original Mortal Cultivation (凡人流修仙) terms (e.g., 苟道散修、青霜飞剑、蕴灵丹、玄纹储物袋、废灵根淬丹、淬灵玉瓶).
- **Legacy Isolation**: NEVER modify `backend/` or `public/`. Verify `git diff main -- backend/ public/` is empty.
- **Deploy Safety**: `.github/workflows/deploy.yml` triggers ONLY on `staging` (and `workflow_dispatch`), deploys ONLY to `/www/wwwroot/test.projectrank.top` (PM2 `studio-staging`, port `3001`, env symlink `/www/wwwroot/shared/studio-staging.env`), and NEVER touches `/www/wwwroot/projectrank`, `KeyboardBackend`, `youpin8.top`, or `.sql` files.
- **Key Hygiene**: WeChat upload key on the whitelisted server is written temporarily only when `WECHAT_APPID` & `WECHAT_UPLOAD_KEY` exist, executed with `node scripts/upload-wechat.mjs`, and immediately deleted with `rm -f`. Never log secrets.
