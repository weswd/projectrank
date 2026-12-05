# Mortal Cultivation Mini-Game Arena — UI/UX & Onboarding Design System

> **Scope**: Production UI/UX, 9:16 portrait ergonomics, Lv1–Lv10 onboarding & climax pacing, visual/juice tokens, and H5 Test Arena HUD (`test.projectrank.top`) for **Prototype A: 《苟道储物袋》 (`storage-rogue`)** and **Prototype B: 《废灵根淬丹录》 (`alchemy-sort`)**.
> **Target Channels**: WeChat Mini-Game (`wx`), Douyin Mini-Game, and Mobile H5 Preview (`test.projectrank.top`).

---

## 1. Channel-First 9:16 Portrait Ergonomics & Safe Zones

All layouts target a **9:16 logical viewport (`390 × 844`)** that scales fluidly across `375 × 667` (SE) to `430 × 932` and desktop H5 preview (centered `max-width: 430px` portrait frame over `#060911` outer void).

### 1.1 Vertical Zone Partitioning (Strict Budget)

```
┌─────────────────────────────────────────┐ 0%
│ TOP 15% (0–126px): Switcher + Core HUD  │  <- Hidden switcher inside wx (top-right 96px capsule)
│ [A 储物袋 | B 淬丹录]    [★ 评分] [🔊] │
│ [炼气二层] [HP ████ 120] [💎35] [Lv.2]   │
├─────────────────────────────────────────┤ 15%
│                                         │
│ MIDDLE 40% (126–464px):                 │
│ Live Visual Stage & Silent GIF Hook     │  <- Sword-Array Combat / Cauldron & Tribulation FX
│ (Non-blocking floating numbers & bursts)│     Zero interactive buttons required here!
│                                         │
├─────────────────────────────────────────┤ 55%
│                                         │
│ BOTTOM 45% (464–844px):                 │
│ ONE-HANDED THUMB HOT-ZONE               │  <- 100% of taps & drags occur in this zone
│ - Bag Grid + Item Tray + Battle CTA (A) │     Min tap target: 44×44px (preferred 56×56px)
│ - Elixir Vials + Undo/Extra-Slot (B)    │
│                                         │
└─────────────────────────────────────────┘ 100%
```

### 1.2 Hard Ergonomic & Anti-Friction Rules
1. **Bottom 45% Thumb Lock**: Every primary control (bag cells, item tray, vial taps, `开战`, `重来`, ad-revive CTA, next-level button) MUST sit inside `y: 55%–98%` (`464px–826px` on `390×844`), respecting `env(safe-area-inset-bottom)`.
2. **Top 15% Compact HUD**: Maximum 2 slim rows, guaranteed zero wrap/clip at **`375px` width** (`375×667` SE). On H5, keep top switcher labels ultra-compact (`A 储物袋 | B 淬丹录` + `★ 反馈` + `🔊`, `12px`, `white-space: nowrap`). When running inside WeChat (`wx`), **hide the multi-prototype switcher** and reserve `padding-right: 98px` for the native top-right capsule.
3. **Zero Blocking Tutorial Walls**:
   - **FORBIDDEN**: Full-screen dimmed modals with multi-sentence rules, "Click Next (1/4)" dialogs, lore paragraphs, or mandatory confirmation popups at game start.
   - **MAXIMUM COPY BUDGET**: In-game floating micro-badges are capped at **<= 6 Chinese characters** (e.g., `拖入剑阵`, `共鸣 +35%`, `淬纯成丹`, `护脉防破`).
4. **Instant Restart**: Restart icon (`↻`) in HUD and on failure sheet resets the level in **< 150ms** with zero ad-wall punishment for normal retries.

---

## 2. Visual Tokens, Typography & Juice Specification

### 2.1 Ink-Jade Dark Cultivating Palette (`CSS Variables` & `Canvas Constants`)

| Token Name | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--bg-void` | `#060911` | Desktop outer backdrop around 9:16 frame |
| `--bg-obsidian` | `#0B101B` | Primary canvas & night sky background |
| `--bg-ink-panel` | `#121A2B` | Storage bag grid / cauldron tray / bottom sheets |
| `--bg-ink-elevated` | `#1A253C` | Bag cells, unlit vial glass, secondary buttons |
| `--border-jade` | `rgba(16, 185, 129, 0.28)` | Standard 1px hairline border for panels & cells |
| `--border-gold` | `rgba(245, 158, 11, 0.55)` | Resonance highlight, Lv3 climax, reward cards |
| `--jade-spirit` | `#10B981` | Primary action glow, spirit HP, valid placement, Lv1 pointer |
| `--jade-bright` | `#34D399` | Flying sword trails, healing sparks, clear badge |
| `--amber-core` | `#F59E0B` | Golden core amber, adjacency resonance, crits, spirit stones |
| `--amber-pale` | `#FDE68A` | Lightning core flash, Lv3 sword-storm highlights |
| `--crimson-tribulation` | `#EF4444` | Tribulation lightning, boss danger vignette, invalid cell, low HP |
| `--indigo-essence` | `#6366F1` | Mystic essence / spirit rune secondary accent |
| `--text-primary` | `#F1F5F9` | Primary labels, numbers, realm titles |
| `--text-muted` | `#94A3B8` | Secondary counters, level sub-labels |

### 2.2 Prototype B Elixir Essence Color Tokens (Colorblind-Safe + Distinct Shapes/Glyphs)
Each elixir layer uses **both** a high-contrast fill color and a subtle **1-character Daoist glyph / pattern stripe** (`木`, `火`, `水`, `金`, `雷`, `土`) so layers remain distinguishable under color vision deficiency and bright mobile sunlight:

| Essence ID | Name | Primary Hex | Highlight Hex | Glyph |
| :--- | :--- | :--- | :--- | :--- |
| `wood` | 青木灵露 | `#10B981` | `#6EE7B7` | `木` |
| `fire` | 赤火丹煞 | `#EF4444` | `#FCA5A5` | `火` |
| `water` | 玄水真液 | `#0EA5E9` | `#7DD3FC` | `水` |
| `metal` | 庚金剑髓 | `#F59E0B` | `#FDE68A` | `金` |
| `thunder` | 紫霄雷精 | `#8B5CF6` | `#C4B5FD` | `雷` |
| `earth` | 戊土灵浆 | `#D97706` | `#FCD34D` | `土` |

### 2.3 Typography & Numeric Formatting
- **Font Stack**: `-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`
- **Numeric Rule**: All counters (HP, Spirit Stones, Wave Timer, Moves) MUST use `font-variant-numeric: tabular-nums` to prevent HUD jitter during fast combat/pouring.
- **Scale (`390px` base)**:
  - HUD Realm / Level Pill: `12px` bold (`600`)
  - HUD Stat Numbers: `14px` bold (`700`)
  - Primary Thumb CTA (`开战` / `护脉看广告`): `16px` bold (`700`)
  - Floating Combat / Purity Numbers: `15px–22px` heavy (`800`) with `1.5px #0B101B` dark outline for legibility.

### 2.4 Particle Burst, Screen-Shake & Floating Feedback Spec

| Event Trigger | Particle Spec | Screen-Shake | Floating Text / Flash |
| :--- | :--- | :--- | :--- |
| **Bag Place / Elixir Pour** | `10` radial sparks (`2–3px`, `240ms`, ease-out, `#10B981` or essence hex) | None (subtle `scale(0.96 -> 1.0)` `100ms` spring) | None (keep clean) |
| **Sword Hit (Normal)** | `6` slash sparks (`2×6px` streaks, `180ms`, `#34D399`) | None | `-24` (`#F1F5F9`, drift `20px` up, `420ms`) |
| **Lv2 Synergy / Vial Seal** | `24` radial particles (`3–5px`, `420ms`, `#F59E0B` + `#10B981`) + expanding ring (`r: 12->64px`) | **Micro**: `2px` amplitude, `80ms` | `共鸣 +35%!` or `淬纯成丹!` (`#F59E0B`, `18px`) |
| **Lv3 Climax (Sword Storm / Tribulation)** | `52` glowing streaks/sparks (`3–6px`, `600ms`, `#FDE68A` + `#EF4444`) + radial shockwave | **Heavy**: `8px` damped decay over `240ms` | Screen flash `#F59E0B` `opacity 0.22 -> 0` (`180ms`) + `万剑归宗!` / `金丹劫成!` |
| **Meridian Crack / Low HP** | `14` crimson shards (`#EF4444`, `320ms`) | **Medium**: `5px` horizontal, `160ms` | Edge vignette pulse `#EF4444` (`opacity 0.35`, `600ms` loop) |
| **Victory / Realm Up** | `36` golden embers rising from bottom (`480ms`, `#F59E0B`) | None | `突破成功` + Spirit Stone counter tick-up |

> **Accessibility & Low-End Device Guard**: If `prefers-reduced-motion` is active or frame delta > `40ms`, clamp screen-shake to `0px` and halve particle count while preserving ring flashes and floating numbers.

---

## 3. Strict Level 1 / Level 2 / Level 3 Onboarding & Lv4–10 Curve

This specification is the **highest-priority conversion contract** for `@game-dev` and `@level-math`, audited directly by `@player-critic`.

### 3.1 Level 1 (0–15s Hook, Guaranteed Clear <= 30s)
**Goal**: Prove core fantasy and tactile satisfaction in under 15 seconds with **zero reading required**.

- **Prototype A (`storage-rogue` — 《苟道储物袋》)**:
  - **Setup**: `3×3` Storage Bag, Tray offers **`1×1` items only on Lv1** (`青竹飞剑` + `聚灵丹`, zero rotation needed). Middle 40% stage is **alive on frame 1** (cultivator idle bobbing + rotating jade aura ring + incoming `黑风妖鼠` silhouette).
  - **0.4s Two-Step Hand-Pointer (`👆`)**:
    1. Appears at `t = 0.4s` over Tray Item #1 (`青竹飞剑`) -> highlighted Bag Cell `(1,1)` (`#10B981` pulse ring). **One-tap fallback**: tapping the highlighted item auto-places it into `(1,1)` smoothly.
    2. **Immediate Transition**: The instant Item #1 snaps in, the hand pointer immediately shifts onto the pulsing `#10B981` **`开战`** button so the player never stalls wondering what to do next!
  - **Immediate Payoff**: Placing sword triggers crisp `#10B981` snap + spark burst. Hitting `开战` unleashes rapid flying swords that melt the wave in `8–12s`.
  - **Reward**: Instant `炼气一层 -> 炼气二层` badge + `+20 灵石` + direct `下一关` button (`<= 30s` total session time).
- **Prototype B (`alchemy-sort` — 《废灵根淬丹录》)**:
  - **Setup**: `3` vials (`2` active essences `青木灵露` / `赤火丹煞`, `1` empty vial), solvable in `<= 4` moves.
  - **Multi-Unit Consecutive Pour Rule (Mandatory)**: Tapping source -> target **automatically pours ALL contiguous matching top-layer units** that fit into the target vial in one smooth curved stream (`220ms`), so Lv1 clears in `<= 4` moves (`< 15s`) instead of tedious unit-by-unit tapping.
  - **0.4s Animated Hand-Pointer (`👆`)**: Bounces directly over Source Vial #1 (`青木灵露`), then shifts to Target Vial #3 on selection.
  - **Immediate Payoff**: Liquid arc triggers `#10B981` surface ripple and chime. Completing a 4-unit vial fires a golden `成丹` cork seal + particle burst.
  - **Reward**: Instant `初入丹道 · 凝气丹成` + `+20 灵石` + direct `下一关` button (`<= 25s` total clear).

### 3.2 Level 2 (15–60s — The 20% Mortal Cultivation Micro-Innovation)
**Goal**: Player *feels* why this isn't a generic reskin—no tutorial paragraphs allowed.

- **Prototype A — Adjacency Resonance (`邻格灵脉共鸣`)**:
  - **Board**: `4×3` Storage Bag with 1 `蕴剑灵符` or `聚灵丹` + 2 `飞剑`.
  - **Visual Teaching**: When dragging or hovering a sword next to `聚灵丹` / `灵符`, a **live pulsing `#F59E0B` golden tether line** connects the adjacent cells and displays a 5-char pill: `共鸣 +35%`.
  - **Combat Feedback**: Resonating swords glow golden-jade (`#F59E0B`) and fire visibly larger sword beams with amber hit numbers (`-48!` vs `-32`).
- **Prototype B — Cauldron Purity Resonance (`丹炉淬纯破封`)**:
  - **Board**: `4` vials, `3` essences (`木/火/水`), introducing the **Cauldron Heat / Purity Gauge (`丹炉灵压`)** directly under the central cauldron in the Middle 40% stage.
  - **Mechanical Twist (Not Just Score!)**: Sealing any pure 4-layer vial shoots an upward `#10B981` spirit beam into the cauldron (`淬纯成丹!`), triggering real gameplay rewards:
    1. **Cools Cauldron Heat by `-30%`** (preventing heat-overflow failure on Lv2/Lv3/Lv5+),
    2. **Grants `+1 灵气回溯` (free undo charge)** immediately, AND
    3. **Unlocks 1 sealed/frozen vial** in Lv6+ (`破封`).
    Consecutive pure seals also trigger `灵气连击 ×1.5` bonus spirit stones.

### 3.3 Level 3 (60–120s — Engineered Climax: "5-Second Silent GIF Hook" + Ad Pain Point)
**Goal**: Deliver a shareable, mute-friendly 5-second visual climax AND bind the first Rewarded Ad offer to genuine gameplay tension.

- **5-Second Silent GIF Hook (Unmistakable with Audio Off)**:
  - **Prototype A (`万剑归宗 · 妖傀压境`)**:
    - `4×4` bag + `玄甲妖傀` Elite Boss advancing in the Middle 40% stage.
    - At Boss Enrage / Sword-Array Overload (`t ~ 50%` of Lv3 combat), all resonating blades erupt simultaneously into a **360° Orbiting Sword Storm** (`12+` cyan/amber sword projectiles converging on the boss with radial shockwaves, `#F59E0B` flash, and crisp `8px` damped shake).
  - **Prototype B (`九霄雷淬 · 金丹初劫`)**:
    - `5` vials, `4` essences, dark storm clouds swirling behind the cauldron in Middle 40%.
    - Completing the 3rd pure vial triggers a **vertical `#F59E0B / #EF4444` Sky Tribulation Lightning Strike** splitting the cauldron aura, shattering dark impurity embers into 36 radial golden sparks (`金丹劫过!`).
- **First Natural Ad-Pain-Point Hook (Zero Spam, Real Utility)**:
  - **Trigger Condition**: Appears **ONLY** when the player actually hits the tension threshold on Lv3 (never interrupts a winning run):
    - **Prototype A**: Player HP drops `<= 25%` (or lethal hit intercepted at `1 HP` grace) -> **Crimson border pulse + Bottom Sheet**:
      - Headline (4 chars): `经脉震裂`
      - Primary CTA (`#F59E0B` gradient, `54px`, **<= 8 chars** to prevent wrapping on `375px`): `📺 护脉血盾·反杀` + `11px` muted sub-label `2s试炼立即激活` — grants `100%` Shield + full heal + `+25%` Sword Fury to finish the wave!
      - Secondary Exit (`#1A253C`, `44px`, always visible): `重整储物袋` (instant restart).
    - **Prototype B**: Remaining valid moves hit `0` (deadlock) or Cauldron Heat hits `100%` overflow -> **Bottom Sheet**:
      - Headline (4 chars): `灵压将爆`
      - Primary CTA (`#F59E0B` gradient, `54px`, **<= 8 chars**): `📺 备用丹炉 +1` + `11px` muted sub-label `2s试炼立即激活` — immediately spawns a 6th empty cauldron vial and vents `-40%` Cauldron Heat so the player finishes their near-complete solve!
      - Secondary Exit (`#1A253C`, `44px`, always visible): `重新开炉` (instant restart).
  - **H5 Preview Simulation (`WebPreviewAdapter`)**: Clicking the Ad CTA on `test.projectrank.top` plays a clean `2.0s` in-panel progress ring (`试炼护盾激活中 2s...`) and immediately grants the reward while logging `ad_prompt_shown` and `ad_watched` to `data-ops`.

### 3.4 Levels 4–10 Smooth Escalation & Monetization Curve
- **No Sudden Cliffs**: Difficulty scales via 1 new variable at a time (grid/vial count or 1 new essence/enemy type), backed by `@level-math`'s BFS solvability & 10k-run Monte Carlo validation.
- **Natural Monetization Touchpoints (Optional Pain-Point Only)**:
  - **Lv4**: Pure gameplay breathing room (introduces `4th essence` or `玄铁重剑` 2×2 shape), zero new ad push.
  - **Lv5 (`炼气后期` Gate)**: Optional `储物袋扩格 (+2格)` / `借用灵泉炉 (+1空瓶)` hook when failing or wanting faster clear.
  - **Lv6–7**: Introduces locked/sealed slot mechanic (unlocks automatically when 1 adjacent resonance / 1 pure vial is completed).
  - **Lv8 (`半步筑基` Tribulation)**: `天劫护体金光` (Survive lethal strike / `天机回溯` 3-step rewind).
  - **Lv9**: High-flow mastery level before finale.
  - **Lv10 (`筑基大关 / 结丹破境`)**: Boss / Grand Cauldron finale with optional `本命法宝借力` (2× Sword Speed / Twin Backup Vials) leading to `筑基成功` celebration & seamless endless/Lv11–100 loop (Prototype B).

---

## 4. Prototype-Specific UI & Interaction Contracts

### 4.1 Prototype A: 《苟道储物袋》 (`storage-rogue`)
- **Middle 40% Canvas Stage**:
  - Left/Bottom-Center: Mortal cultivator sprite (minimalist ink-jade vector/canvas silhouette with rotating aura ring based on Realm).
  - Right/Top-Right: Enemy wave lane with clear HP bars above monsters and subtle wave progress pill (`波次 1/2`).
  - Sword-Array Render: Each sword in the bag fires visible projectiles whose color & trail thickness reflect adjacency resonance (`#34D399` base -> `#F59E0B` resonated).
- **Bottom 45% Storage Bag & Tray**:
  - Centered grid (`52px–60px` cells, `4px` gap). Valid hover cells highlight `#10B981`; resonance-adjacent cells pulse `#F59E0B` with `+35%` preview badge; overlapping/out-of-bounds highlight `#EF4444`.
  - **Dual Input Ergonomics**: Support **both** Drag-and-Drop (`pointerdown/move/up` with `+28px` vertical finger-offset so thumb doesn't occlude the piece!) **and** Tap-Item -> Tap-Cell (plus Double-Tap / Rotate pill for `1×2` vs `2×1` items).
  - Tray holds up to 3 items + `刷新灵物 (10灵石)` + prominent `#10B981` `开战` CTA (`52px` tall).

### 4.2 Prototype B: 《废灵根淬丹录》 (`alchemy-sort`)
- **Middle 40% Cauldron Stage**:
  - Central ink-jade **Spirit Cauldron** with live glowing core (shifts `#10B981` -> `#F59E0B` as vials are purified), **Cauldron Heat Gauge (`丹炉灵压`)** (cools `-30%`, grants `+1` undo, and unlocks sealed vials on pure 4-layer seal), Purity Combo counter (`淬纯连击 ×N`), and overhead Tribulation cloud/lightning layer on Lv3/Lv5/Lv8/Lv10.
  - Top-right of stage: compact Move Counter (`步数 3/8`) + Remaining Vials badge.
- **Bottom 45% Vial Rack**:
  - Vials (`54×132px`, rounded bottom glass outline, `4` segment slots each) arranged in `1` row (`<=4` vials) or `2` balanced rows (`5–7` vials, e.g. `3+2`, `3+3`, `4+3`).
  - **Selected State**: Lifts upward `12px` with `#10B981` outer glow; valid target vials subtly pulse their top rim so one-handed tapping feels effortless.
  - **Bottom Utility Bar** (`48px` height):
    - `[↩ 回溯]` (free 1-step undo in Lv1–2; 3 charges)
    - `[+1 备用丹炉]` (locked behind ad/test-shield when stuck or at pain point)
    - `[↻ 重淬]` (instant zero-penalty reset)

---

## 5. Multi-Prototype Launcher, Player Scorecard HUD & Telemetry Contract

### 5.1 H5 Test Arena Switcher (`test.projectrank.top`)
- **Top Row 1 (`40px` height, zero wrap on `375px`)**:
  - Left Segmented Switch (H5 only; hidden in `wx`): `[A 储物袋]` | `[B 淬丹录]`
  - Right Utility: `[★ 反馈]` pill (`#F59E0B` subtle border) + `[🔊]` audio toggle.
- Switching prototypes immediately swaps the active Canvas/DOM stage, resets thumb zone cleanly, and emits `game_launch`.

### 5.2 Compact 1-Tap Player Scorecard Drawer
Accessible at any time via `[★ 反馈]` in Top HUD, and auto-suggested as a non-blocking bottom pill (`[觉得好玩吗？1秒打分 ★]`) after clearing **Lv3** or **Lv10**:
- **Fields (1-Tap Friendly)**:
  1. **Star Rating**: `1★  2★  3★  4★  5★` (44×44px tap targets)
  2. **Quick Tag Chips (multi-select)**: `开局秒懂`, `微创新上头`, `第3关燃爆`, `有点卡手/没看懂`
  3. **Optional 1-Line Comment**: `<input placeholder="一句话吐槽或建议（选填）" maxlength="140" />`
  4. **Submit CTA**: `提交体验评分` -> `POST /api/telemetry/feedback` -> 1s `#10B981` `已记录，感谢道友!` toast -> auto-closes.

### 5.3 Mandatory Telemetry Events (Aligned with `data-ops`)
`@game-dev` must emit these exact event names via `PlatformAdapter` to `/api/telemetry/*`:
- `POST /api/telemetry/register`: `{ playerId, channel: "h5"|"wechat", prototypeId }` on boot.
- `POST /api/telemetry/event`:
  - `game_launch` (`prototypeId`, `level`)
  - `level_start` (`prototypeId`, `level`)
  - `level_complete` (`prototypeId`, `level`, `durationMs`, `movesOrWaves`)
  - `level_fail` (`prototypeId`, `level`, `reason`)
  - `ad_prompt_shown` (`prototypeId`, `level`, `adHookReason`)
  - `ad_watched` (`prototypeId`, `level`, `adHookReason`)
  - `button_click` (`prototypeId`, `target`)
- `POST /api/telemetry/feedback`: `{ playerId, prototypeId, level, rating, tags, comment, sessionDurationMs }`.

---

## 6. IP Compliance & Original Lexicon

- **Strict Rule**: All text, code identifiers, level titles, items, realms, and enemy names MUST use **original Mortal Cultivation (凡人流修仙) terminology**. Zero third-party copyrighted novel titles, protagonists, or signature artifacts may appear anywhere in UI, JSON, or code.
- **Approved Original Naming Pool**:
  - **Realms**: `凡胎境`, `炼气一层`–`炼气九层`, `筑基初期`–`筑基圆满`, `结丹初期`–`结丹大成`, `元婴初成`
  - **Prototype A Weapons & Pills**: `青竹飞剑`, `玄铁重剑`, `赤炎飞刃`, `流光短剑`, `聚灵丹`, `护脉玉佩`, `蕴剑灵符`, `八卦盾阵`
  - **Prototype A Enemies**: `黑风妖鼠`, `荒林毒蛛`, `血煞散修`, `玄甲妖傀`, `裂空妖将`
  - **Prototype B Essences & Titles**: `青木灵露`, `赤火丹煞`, `玄水真液`, `庚金剑髓`, `紫霄雷精`, `戊土灵浆`; Titles like `初试灵泉`, `五行初融`, `九霄雷淬`, `丹成九转`
