---
name: StudyForge (Trululu)
designSystem: Analog Tactical 3D Notebook (Field Press) on Web · Doodle Sketch Practical Notebook on Android
version: 3.1.0
platforms:
  - web (React + TypeScript + Recharts + Tailwind v4 CSS + tactile.css + focus-studio.css)
  - android (Flutter + Material 3 + CustomPainter)
timezone: Asia/Colombo (+05:30)
defaultTheme:
  webPilot: light
  webStandard: dark
  android: system
colors:
  webLight:
    bg: "#F8F9FF"
    sidebar: "#F0F3FE"
    panel: "#FFFFFF"
    soft: "#E9EEFA"
    softDeep: "#E3E8F5"
    highest: "#DCE3F2"
    field: "#F0F3FE"
    border: "#D3DAE9"
    edge: "#ABB2C0"
    outline: "#747B88"
    text: "#2B333E"
    muted: "#585F6C"
    dim: "#667085"
    accent: "#525D8C"
    accentDeep: "#343F6D"
    accentInk: "#FAF8FF"
    accentSoft: "#E9EEFA"
    secondary: "#984900"
    tertiary: "#006B63"
    violet: "#525D8C"
    violetSoft: "#E9EEFA"
    success: "#006B63"
    successBright: "#4CA888"
    warning: "#984900"
    warningBright: "#F2B05E"
    danger: "#C00815"
    highlighter: "#F6DF78"
    nowLine: "#DC2626"
  webDark:
    bg: "#0B0E14"
    sidebar: "#0F141B"
    panel: "#141A22"
    soft: "#1A2029"
    softDeep: "#1F2631"
    highest: "#252D38"
    field: "#0F141B"
    border: "#2A3342"
    edge: "#414854"
    outline: "#6E7683"
    text: "#DEE6F5"
    muted: "#A4ABB9"
    dim: "#7F899C"
    accent: "#BDC4EE"
    accentDeep: "#495174"
    accentInk: "#141926"
    accentSoft: "#1F2634"
    secondary: "#FFB689"
    tertiary: "#A4FBF0"
    violet: "#BDC4EE"
    violetSoft: "#202536"
    success: "#4CA888"
    successBright: "#6BD0AC"
    warning: "#FFB689"
    warningBright: "#F2B05E"
    danger: "#FF7165"
    highlighter: "#F6DF785C"
    nowLine: "#F87171"
  webSubjects:
    mathematics: "#F2B05E"
    physics: "#6898F8"
    chemistry: "#D186C5"
    other: "#4CA888"
  androidLight:
    bg: "#F9F6ED"
    sidebar: "#F3EFE5"
    panel: "#FFFDF6"
    soft: "#F0EADD"
    border: "#DEDBD2"
    text: "#2D416B"
    muted: "#566276"
    accent: "#344C83"
    accentInk: "#FFFFFF"
    plannerPaper: "#FCF9F5"
    plannerLavender: "#E9EAFA"
    plannerNote: "#FFF6DF"
    success: "#72A984"
    warning: "#D8A15D"
    danger: "#A72D2D"
    highlighter: "#E8D34F"
  androidDark:
    bg: "#181F2B"
    sidebar: "#1C2431"
    panel: "#222B39"
    soft: "#293343"
    border: "#394354"
    text: "#E7E1D6"
    muted: "#B8C5DA"
    accent: "#B8C5DA"
    accentInk: "#181F2B"
    plannerPaper: "#1D2533"
    plannerLavender: "#2C3148"
    plannerNote: "#332F22"
    success: "#72A984"
    warning: "#D8A15D"
    danger: "#E06C6C"
    highlighter: "#E8D34F99"
  androidSubjects:
    mathematics: "#E99C49"
    physics: "#E8D34F"
    chemistry: "#C68DBB"
    other: "#91AB91"
  charts:
    paceActualWeb: "var(--accent)"
    paceBest: "#D97706"
    paceAverage: "#0EA5E9"
    paceProjected: "#7C3AED"
    paceNeeded: "var(--nb-green)"
typography:
  web:
    display: "Fraunces Variable"
    body: "Bricolage Grotesque Variable"
    bodyFallback: "Noto Sans Sinhala"
    mono: "Space Mono"
    handwriting: "Caveat Variable"
  android:
    display: "Lora Variable"
    body: "DM Sans Variable"
    mono: "IBM Plex Mono"
  tabularFigures: true
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pageMarginAndroid: "16px"
  gridStepWebMinor: "20px"
  gridStepWebMajor: "100px"
  gridStepAndroid: "18px"
rounded:
  squareMicro: "2px"
  tile: "6px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "22px"
  pill: "999px"
motion:
  springPress: "cubic-bezier(0.2, 0.8, 0.2, 1)"
  springSettle: "cubic-bezier(0.16, 1, 0.3, 1)"
  easeLiquid: "cubic-bezier(0.22, 1, 0.36, 1)"
  dialogRevealMs: 200
  popoverRevealMs: 160
  pageEnterMs: 260
  progressFillMs: 420
  respectReducedMotion: true
---

# DESIGN.md — StudyForge (Trululu)

This document follows the open-source `DESIGN.md` standard (Google Labs / Stitch specification) and describes the exact, currently implemented look, feel, tokens, components, screens, dialogs, and charts of **StudyForge** (branded **Trululu** in the personal notebook experience) across **Web** (`src/`) and **Android** (`apps/android/`).

Reference archives in this repo:
- Stitch v1 (9 core screens + doodle assets): [`design/stitch/README.md`](design/stitch/README.md)
- Stitch v2 / v3 (Studies icon-first mockups): [`design/stitch-v2/`](design/stitch-v2/)
- Summary design doc: [`docs/reference/design-system.md`](docs/reference/design-system.md)

---

## Overview

**StudyForge (Trululu)** is a personal academic operating system for Sri Lankan GCE A/L 2028 Physical Science (`Pure Mathematics`, `Applied Mathematics`, `Physics`, `Chemistry`), where `Combined Mathematics` is a reporting group over Pure and Applied rather than a fifth subject.

### Visual Identity & Mood
- **Web ("Analog Tactical 3D Notebook / Field Press"):** Built in `src/tactile.css` and `src/focus-studio.css` (using **Focus Studio** as the tactile base reference). Cool slate-indigo engineering stationery (`#F8F9FF` light / `#0B0E14` dark) on a crisp `20px` minor / `100px` major graph-paper canvas, paired with sculpted 3D keycap lips (`--lip-key`, `--lip-card`, `--lip-primary`), specular highlights, recessed tray wells (`--well-inset`), red-margin ruled study notes, and liquid-animated progress bars.
- **Emotional tone:** Calm, tactile, encouraging, unhurried, and evidence-first — intentionally rejecting cold SaaS chrome, neon gradients, and guilt-driven gamification.
- **Two Web profiles, one shared Field Press design system:**
  - **`nadula` (Trululu pilot profile, `[data-workspace="nadula"]`):** Defaults to **light** theme (`#F8F9FF`), uses the sticky `222px` graph-paper `Binding` sidebar (or floating 5-tab mobile dock), `Planner`, `NotebookIntelligence` at `/progress`, and personal routine defaults.
  - **`hesara` (standard StudyForge profile):** Defaults to **dark** slate theme (`#0B0E14`), uses the collapsible `.sidebar` + `.topbar` breadcrumb shell, and the streamlined `Analytics` / `Records` progress views — sharing the exact same Field Press palette, sculpted keycaps, and Focus Studio chronometer.
- **Android companion (`trululu_studyforge`):** Implements the Stitch **"Doodle Sketch Practical Notebook"** warm cream/slate system (`#F9F6ED` light / `#181F2B` dark) in Material 3 with a fixed 5-tab frosted bottom bar, 18px graph-paper canvas, layered paper-depth cards, flat custom-painted charts, and a 3D-styled focal Focus Timer dial.

---

## Colors

All colors support light and dark mode. Web declares `<meta name="color-scheme" content="light dark">`, `color-scheme` on `:root` (`:root[data-theme="dark"]` for dark), `accent-color: var(--accent)`, `scrollbar-color`, `@media (forced-colors: active)`, and `color-mix(in oklab, ...)` / `color-mix(in srgb, ...)`. Browser chrome uses `<meta name="theme-color" content="#F8F9FF">` (light) and `#0B0E14` (dark).

### 1. Subject Reporting Palettes (Web Field Press + Android Stitch)

Defined in `src/pilot.ts` (`palette`) and `src/tactile.css` (`--subj-*`) for Web, and `apps/android/lib/theme/trululu_theme.dart` (`TrululuColors`) for Android. `Pure Mathematics` and `Applied Mathematics` always share one reporting color and combined total in journals & square ledgers.

| Group | Web (`src/pilot.ts` / `tactile.css`) | Android (`TrululuColors`) | Usage |
| --- | --- | --- | --- |
| Mathematics (`Pure` + `Applied` / `Combined Maths`) | `#F2B05E` (`--subj-maths`, lip `#C18332`) | `#E99C49` | Warm ochre/amber |
| Physics | `#6898F8` (`--subj-physics`, lip `#3668CC`) | `#E8D34F` | Blueprint cobalt on Web; butter-yellow on Android |
| Chemistry | `#D186C5` (`--subj-chemistry`, lip `#9D5491`) | `#C68DBB` | Dusty mauve/orchid |
| Other / Temporary (`AI Olympiad` when shown) | `#4CA888` (`--subj-other`, lip `#2B7B60`) | `#91AB91` | Jade/sage green |

### 2. Core Surface, Ink & Semantic Tokens — Web (`src/tactile.css` + `src/styles.css`)

**CSS Cascade Order (`src/main.tsx`):** `styles.css` → `notebook.css` → `planner.css` → `studies.css` → `journey.css` → `notebook-intelligence.css` → **`tactile.css`** → **`focus-studio.css`**. Importing all route stylesheets before `tactile.css` guarantees lazy-loaded routes (`NotebookIntelligence`, `AcademicJourney`) never overwrite Field Press typography, palette, or tactile controls.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--bg` | `#f8f9ff` | `#0b0e14` | Engineering graph-paper canvas |
| `--sidebar` | `#f0f3fe` | `#0f141b` | Desktop sidebar, topbar & chronometer housing |
| `--panel` | `#ffffff` | `#141a22` | Elevated cards, dialogs, popovers, mobile dock |
| `--soft` | `#e9eefa` | `#1a2029` | Hover wells, KPI boxes, secondary surfaces |
| `--soft-deep` | `#e3e8f5` | `#1f2631` | Recessed segmented trays & switchbanks |
| `--field` | `#f0f3fe` | `#0f141b` | Recessed inputs, selects, textareas |
| `--border` | `#d3dae9` | `#2a3342` | Hairlines, dividers, card outlines |
| `--edge` | `#abb2c0` | `#414854` | Hover outlines & control edges |
| `--text` | `#2b333e` | `#dee6f5` | Primary ink / paper text |
| `--muted` | `#585f6c` | `#a4abb9` | Secondary labels, axis ticks, helper text |
| `--dim` | `#667085` | `#7f899c` | Tertiary metadata, placeholders |
| `--accent` | `#525d8c` | `#bdc4ee` | Primary CTA fills, active tabs, focus rings, key chart curves |
| `--accent-deep` | `#343f6d` | `#495174` | Primary keycap lip / depth |
| `--accent-ink` | `#faf8ff` | `#141926` | Text/icons rendered on `--accent` |
| `--accent-soft` | `#e9eefa` | `#1f2634` | Active nav wash, pressed segments |
| `--secondary` | `#984900` | `#ffb689` | Warm sienna warning/highlight accent |
| `--tertiary` | `#006b63` | `#a4fbf0` | Teal-jade completion accent |
| `--success` / `--success-bright` | `#006b63` / `#4ca888` | `#4ca888` / `#6bd0ac` | Target hit, on-pace, running timer dot |
| `--warning` / `--warning-bright` | `#984900` / `#f2b05e` | `#ffb689` / `#f2b05e` | Caution, paused timer dot, behind-target |
| `--danger` | `#c00815` | `#ff7165` | Errors, missed classes, behind pace |
| `--highlighter` | `#f6df78` | `rgba(246, 223, 120, 0.36)` | Underlines, marker highlights |
| `--now-red` | `#dc2626` | `#f87171` | Live Planner current-time indicator |
| `--lip-card` / `--lip-key` / `--lip-primary` | `#d3dae9` / `#b6bfd3` / `#343f6d` | `#06080c` / `#05070a` / `#636fa8` | Sculpted 3D keycap bottom lips |
| `--specular` / `--well-inset` | `rgba(255,255,255,0.96)` / `rgba(43,51,62,0.10)` | `rgba(255,255,255,0.09)` / `rgba(0,0,0,0.48)` | Top inner rim & recessed tray shadow |

**NotebookIntelligence chart aliases (`src/tactile.css`):**
- `--nb-green`: `var(--subj-other)` (`#4CA888`)
- `--nb-purple`: `var(--subj-chemistry)` (`#D186C5`)
- `--nb-blue`: `var(--subj-physics)` (`#6898F8`)
- `--nb-amber`: `var(--subj-maths)` (`#F2B05E`)
- `--nb-red`: `var(--danger)` (`#C00815` light / `#FF7165` dark)

**Non-pilot `.hero` banner (`src/tactile.css`):**
- Uses Field Press slate-indigo stationery tokens (`--panel`, `--border`, `--lip-card`, `--text`, `--accent`) rather than separate forest-green overrides.

**Print palette (`@media print` in `src/tactile.css` & `src/notebook.css`):**
- Forces `color-scheme: light`, `#ffffff` background, `--text: #1a2941`, `--muted: #24395b`, zero box-shadows, `print-color-adjust: exact`.

### 3. Android Tokens (`apps/android/lib/theme/trululu_theme.dart`)

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `surface` | `#F9F6ED` | `#181F2B` | Scaffold & graph-paper base |
| `onSurface` | `#2D416B` | `#E7E1D6` | Primary text & ink borders |
| `surfaceContainerLow` | `#FFFDF6` | `#222B39` | Paper cards & chart containers |
| `surfaceContainer` | `#F3EFE5` | `#1C2431` | Frosted top bar & bottom nav |
| `surfaceContainerHigh` | `#F0EADD` | `#293343` | Unselected pills, bar tracks |
| `onSurfaceVariant` | `#566276` | `#B8C5DA` | Secondary labels & subtitles |
| `primary` | `#344C83` | `#B8C5DA` | Primary buttons, active tab, main chart curve |
| `onPrimary` | `#FFFFFF` | `#181F2B` | Text/icons on primary |
| `primaryContainer` | `#E4EAF1` | `#344052` | Today circle tint, soft containers |
| `onPrimaryContainer` | `#2D416B` | `#E7E1D6` | Text on primaryContainer |
| `outline` | `#DEDBD2` | `#394354` | Card borders, input borders, dashed placeholders |
| `outlineVariant` | `#E6E2D8` | `#2E3746` | Dividers, chart gridlines |
| `plannerPaper` | `#FCF9F5` | `#1D2533` | Study square ledger inner paper |
| `plannerLavender` | `#E9EAFA` | `#2C3148` | Crosshair inspection banner, active items |
| `plannerNote` | `#FFF6DF` | `#332F22` | Selected day highlight, what-if slider card, pending badge |
| `gridLine` | `#0F2D416B` (~6%) | `#14B8C5DA` (~8%) | 18px background graph-paper grid |
| `shadowColor` | `#142D416B` | `#40000000` | Paper card drop shadow base |
| `highlighter` | `#E8D34F` | `#99E8D34F` | Highlighter bar beneath `HighlighterTitle` |
| `success` / `onSuccess` | `#72A984` / `#181F2B` | `#72A984` / `#181F2B` | Target hit, running dot, on-track |
| `warning` / `onWarning` | `#D8A15D` / `#181F2B` | `#D8A15D` / `#181F2B` | Paused timer dot, caution |
| `error` / `onError` | `#A72D2D` / `#FFFFFF` | `#E06C6C` / `#181F2B` | Errors, debt, deadline markers |

### 4. Shared Pace & Chart Accent Palette (Web + Android)

| Series | Hex / Token | Stroke |
| --- | --- | --- |
| Actual study | `var(--accent)` / `c.primary` | Solid (2.8–3px) with vertical gradient fill below |
| Best day | `#D97706` (amber) | Dashed (`6 4`) |
| Average active day | `#0EA5E9` (sky blue) | Dotted (`2 4`) |
| Current pace projection | `#7C3AED` (violet) | Dotted (`2 4`) |
| Needed pace / Daily goal | `var(--nb-green)` / `c.success` | Dashed (`7 4` / `6 4`) |
| Formal class (Android breakdown) | `#0EA5E9` | Stacked solid |
| Supervised papers (Android breakdown) | `#D97706` | Stacked solid |
| Current time red indicator | `#DC2626` | 2px horizontal line + 8px dot |

---

## Typography

All Web fonts are **self-hosted** via `@fontsource*` in `src/main.tsx` (zero external font CDN requests; fully offline-safe). Web uses the **Field Press** pairing (`Fraunces Variable`, `Bricolage Grotesque Variable`, `Space Mono`, `Caveat Variable`); Android loads matching warm notebook families via `google_fonts`. Sinhala Unicode characters fall back seamlessly via `"Noto Sans Sinhala"`.

| Role | Web Font (`Field Press`) | Web Usage | Android (`TrululuTypography`) |
| --- | --- | --- | --- |
| **Display** | `Fraunces Variable` (`"SOFT" 55–70, "WONK" 1`) | Pressed-ink `h1`, `h2`, dialog titles, `.scriptBrand`, `.nb-panel h2`, `.plannerHeading`, `.ft-heading-block h1` (italic with highlighter underline). | `Lora` italic `600`, `28px` (or `36px`), tracking `-0.035 * size`. |
| **Handwriting Accent** | `Caveat Variable` | Used sparingly for warmth: `.binding em` (`20px`, rotated `-3deg`), `.mast em` (`19px`), `.scriptBrand small` (`16px`), `.tape` (`22px`, rotated `-4deg`), `.monthTitle`. Planner dense task titles and dates stay in `--sans` / `--mono` for scannability. | Not bundled; Lora italic carries display warmth on mobile. |
| **UI & Body** | `Bricolage Grotesque Variable` | Global UI, body copy (`15px`, `line-height: 1.5`), buttons, navigation, form inputs, Planner task titles. Fallback: `"Noto Sans Sinhala", system-ui, sans-serif`. | `DM Sans`: `headlineLg` (24/30), `headlineMd` (18/24), `titleMd` (15/21), `bodyMd` (14/21), `labelLg` (14/18), `labelSm` (12/16). |
| **Numeric / Meta** | `Space Mono` | `font-variant-numeric: tabular-nums` enforced on `.mono`, `time`, `[data-tabular]`, `.ft-clock`, `.timer-display`, `.nb-pace-kpi strong`, `.nb-live-chip`, Planner date labels, chart ticks (`11px`), eyebrows (`10.5px` uppercase). | `IBM Plex Mono`: `monoLg` (24/30 or 36/42), `monoSm` (12/16), `tabularFigures`. |

**Typographic micro-rules:**
- `h1, h2, h3 { text-wrap: balance; }` and `p { text-wrap: pretty; }`.
- Uppercase eyebrows: `DM Sans 700 11px` with `0.22em` letter-spacing on pilot mastheads; `IBM Plex Mono 500 10px` with `0.1em` on standard pages.
- No negative letter-spacing below `-0.08em` (reserved for giant `.timer-display`).

---

## Layout

### 1. Spacing Scale

| Token | Value | Notes |
| --- | --- | --- |
| `xs` | `4px` | Square gaps, micro padding |
| `sm` | `8px` | Control row gaps, chip gaps |
| `md` | `12px` | Card internal gaps, form field gaps |
| `lg` | `16px` | Default `PaperCard` padding, Android page margin |
| `xl` | `24px` | Section gaps, Sign-In card padding, Web column gap |

### 2. Navigation Shells

- **Web — Pilot (`nadula`, `[data-workspace]`):**
  - **Desktop (`>760px`):** CSS Grid `222px minmax(0, 1fr)` with sticky left `Binding` sidebar (`height: 100dvh`, `20px` grid background, right border + `--lip-card` shadow). Contains: `Trululu ♡` wordmark + hand-drawn underline SVG, 5 `NavLink` items (`Today`, `Studies`, `Focus`, `Planner`, `Notebook`) with live pulsing `.navTimerDot` on `Focus`, full-width `Start studying` / live ticking `Resume · HH:MM:SS` `.inkButton` (hidden when already on `/timer`), bottom `Settings` signature card (`N` circular amber keycap badge), `MarkFeedback` queue badge, and tilted handwritten motto *"One square at a time. ♡"*.
  - **Mobile (`<=760px`):** `Binding` collapses to a thin wrapped top strip (`Trululu ♡`, compact action, `Settings` icon) while `nav` becomes a **fixed floating 5-tab bottom dock** (`z-index: 40` on `.binding`, frosted `--panel`, `--lip-card` shadow, bottom safe-area inset padding `env(safe-area-inset-bottom)`). Main content gets `padding-bottom: calc(108px + env(safe-area-inset-bottom))`.
  - **Content max-width:** `1200px` (`1480px` base), compact padding `10px clamp(14px, 2vw, 24px) 22px`.
- **Web — Standard (`hesara`):**
  - Fixed collapsible left `.sidebar` (`238px` expanded / `72px` collapsed / `205px` at `<=1050px` / off-canvas drawer `232px` at `<=760px`) with matching `20px` graph-paper grid and tactile active link keycaps.
  - Sticky frosted `.topbar` (`59px` high) with hamburger (mobile), expand toggle (collapsed), breadcrumbs (`Workspace / Page`), and pill `.connection` sync status link.
  - Content max-width: `1200px` (`1480px` base), footer with `Activity` icon and *"Asia/Colombo · 24-hour time"*.
- **Android (`app_shell.dart`):**
  - `IndexedStack` preserving scroll/state across **5 tabs**: `Today`, `Studies`, `Focus` (label dynamically flips to `Running` or `Paused` with green/amber dot when active), `Planner`, `Notebook`.
  - Bottom bar: `62px` height + bottom safe-area inset, frosted glass (`ImageFilter.blur(sigmaX: 12, sigmaY: 12)`), `surfaceContainer` at `94%` alpha, `1px` top `outline` border. `extendBody: true`; every scrollable screen reserves bottom padding (`96px`).
  - Top bar (`FrostedTopBar`): `BackdropFilter` blur `12px`, `surfaceContainer` at `90%` alpha, `1px` bottom `outline`.

### 3. Grid Systems & Key Breakpoints

| Breakpoint | Where | Change |
| --- | --- | --- |
| `@container studies (min-width: 1180px)` | Studies | 3-column layout: `atlas` (`224–250px`) · table (`1fr`) · sticky `sideDetail` (`278–300px`). |
| `@container studies (min-width: 850px)` | Studies | Inline detail splits into 2 columns (controls left, lined notes right). |
| `@container studies (max-width: 900px)` | Studies | Counts strip hides icons, stacks number under label. |
| `@container studies (max-width: 759px)` | Studies | Single column; `atlas` collapses behind full-width `atlasToggle` button. |
| `@container studies (max-width: 565px)` | Studies | Subject `pencilTabs` become 2×2 grid; `inkTable` rows turn into 5-col card grids with icon captions visible. |
| `<=1100px` | Web Pilot | Content padding tightens to `18px`. |
| `<=1080px` | Planner | `plannerDayLayout` stacks overview above day columns; `plannerWeekList` becomes 7-col horizontal strip. |
| `<=1050px` | Today / Ledger / Plan | Two-column splits (`1.23fr : 1fr` and `1.8fr : 1fr`) collapse to single column; side borders convert to top `--rule`. Today uses `display: contents` to reorder: mast → nextSheet → todayStats → `#plan` → queue → `#deadlines`. |
| `<=920px` | Results (Papers) | Assessment rows collapse from 4-col to 3-col with title spanning full top row. |
| `<=780px` | NotebookIntelligence | `.nb-grid` collapses from 2 columns to 1; `.nb-nav` tabs wrap to ~3 per row. |
| `<=760px` | Global Web | Pilot switches to 5-tab fixed bottom nav; Standard sidebar becomes slide-over drawer. `plannerWeekView` stacks 7 days vertically; `inkSelection` docks above bottom nav (`calc(86px + env(safe-area-inset-bottom))`, `z-index: 45`). `sf-clock` shrinks to `30px` (`clamp(32px, 10vw, 52px)`). |
| `<=720px` | Journey | `journeyNotebook` stacks into 1 column; context panel moves to top (`order: -1`); viewport height locks to `355px`. |
| `<=640px` | Catch-up slider | `.nb-slider-row` wraps label above range + numeric input. |
| `<=600px` | Pilot Study Desk | Dialogs widen to `calc(100% - 12px)`; mast SVG hides. |
| `<=500px` | Study Calendar | `.nb-heatmap` reflows from `14` columns to `7` columns (weekly rows). |
| `<=430px` | Standard Web | `three-grid` and `subject-grid` collapse to 1 column; breadcrumbs hide root segment. |
| `<=420px / <=350px` | Notebook tabs | Icons shrink to `14px` at `<=420px` and hide at `<=350px`. |
| `<=390px` | Notebook / Planner | `nb-tracks` tightens track label column to `5.5rem`; Planner date nav wraps picker. |
| `@media print` | Notebook Journal | `@page { size: A4 landscape; margin: 10mm; }`, hides sidebar/nav/filters/charts/footer, keeps 2:1 ledger + summary side-by-side. |

---

## Elevation & Depth

StudyForge uses **tactile paper layering**, never dramatic SaaS drop shadows or neon glows:

1. **Graph-paper substrates:**
   - Sign-In, Pilot Workspace & Standard Shell (Web): `20px × 20px` minor (`--grid-minor`) + `100px × 100px` major (`--grid-major`) engineering graph-paper grid (`src/tactile.css`).
   - Binding sidebar & `.sidebar`: `20px × 20px` `--grid-minor` grid.
   - Planner canvas (Web): `20px × 20px` minor + `100px × 100px` major graph-paper grid (`--grid-minor` / `--grid-major`) on `--bg` (`background-image: none` on nested `.plannerPaper`, `.plannerAttention`, `.plannerWeekView > article` cards).
   - Academic Journey canvas (Web): `20px × 20px` minor + `100px × 100px` major graph-paper grid.
   - Android screens: `NotebookGridBackground` (`CustomPaint` `18px` grid using `c.gridLine`).
   - Chalk/pencil grain texture (`src/pencil.svg`, `110×65` SVG turbulence + diagonal white strokes at `22%` alpha): applied at `12%` opacity over `.pencilTabs` and `25%` opacity over `.tape` and `Confident` `.learningSquares`.
2. **Tactile 3D lips & paper shadows:**
   - **Web `.panel`, `.nb-panel`, `.nextSheet`, `.atlas`, `.inkDetail`, `.inkTable`, `.plannerPaper`, `.journeyCanvas`:** Sculpted bottom lip + ambient shadow + top specular rim (`0 4–5px 0 var(--lip-card)`, `0 12–16px 24–32px -10px var(--shadow-ambient)`, `inset 0 1.5px 0 var(--specular)`).
   - **Web `.hero`, `.plannerExperience`, `.dialog`, `.sf-dialog`, `.gate-card`, `.signin-card`:** Deeper `0 6–8px 0 var(--lip-card)`, `0 20–28px 40–60px -12px var(--shadow-ambient-strong)`, `inset 0 1.5–2px 0 var(--specular)`.
   - **Web `.inkPopup` & `.inkSelection` docked bar:** Frosted `--panel` (`95%` + `12px` blur on `.inkSelection`) with `0 6px 0 var(--lip-card)` and `0 18–20px 34–44px -8px var(--shadow-ambient-strong)`.
   - **Web keycaps (`.secondary`, `.icon-button`, `select`, `.inkSelect > button`, `.inkMenu > button`, `.inkPopover > button`, `.inkSelection > button`):** `0 3px 0 var(--lip-key)` bottom lip + `inset 0 1.5px 0 var(--specular)`; `.primary` uses `0 4px 0 var(--lip-primary)` + `--specular-btn`.
   - **Android `PaperCard`:** Dual soft shadow — `(0, 5) blur 14` (`8%` light / `24%` dark) + `(0, 1) blur 1` (`4%`).
   - **Android chart containers:** Dual soft shadow — `(0, 6) blur 18` + `(0, 1) blur 2` on `surfaceContainerLow` with `20px` radius.
3. **Evidence vs. Intention encoding (critical cross-platform rule):**
   - **Solid border / solid stroke** = recorded actual evidence (completed sessions, attended classes, logged study).
   - **Dashed border / dashed stroke** = planned, tentative, remaining, or target state (`DashedPaperCard`, `DashedSquare`, `.plannerAvailability`, `.plannerPlanned`, target chart lines).
   - **Dotted stroke** = projected/modeled trajectory (`Current pace`, `Avg`, scenario ETA).
   - **Diagonal hatch (`--planner-hatch`)** = scheduled/planned blocks on `.plannerTimeTrack .planned`.
4. **Exception — Android Focus Timer focal dial:** Deliberate **3D extruded dashed dial ring** with perspective breathing and orbiting bead (`focus_timer_screen.dart`), contrasting with the calm flat notebook surfaces around it. All **analytics charts remain strictly flat** (zero 3D perspective distortion).
5. **Glassmorphism:** Reserved strictly for Android's sticky `FrostedTopBar` and bottom navigation bar (`blur 12px`).

---

## Shapes

| Element | Radius / Geometry |
| --- | --- |
| Study squares (`StudySquare`, `DashedSquare`, ledger cells) | `2px` (dense/mobile) or `4px` (default); `6px` (`--radius-tile`) in Web `.todayStats .squares` |
| Legacy heatmap cells / small chips | `3px`–`4px` (`6px` for `.nb-heatmap button`) |
| Standard inputs, buttons, `select`, `inkSelect`, `.inkSelection > button` | `10px` (`--radius-sm`) on Web; `8px` on Android |
| `.nb-pace-kpi`, `.nb-stat`, `.pencilTabs a`, `.switcher`, `.inkPopup`, `.journeyNode` | `14px` (`--radius-md`) on Web |
| `.panel`, `.nb-panel`, `.nextSheet`, `.atlas`, `.inkDetail`, `.inkTable`, `.plannerPaper`, `.journeyCanvas`, `.inkSelection`, `PaperCard` | `18px` (`--radius-lg`) on Web; `12px`–`16px` on Android |
| `.hero`, `.plannerExperience`, `.dialog`, `.sf-dialog`, `.gate-card`, `.signin-card` | `22px` (`--radius-xl`) on Web |
| Android chart containers / Planner week strip highlights | `20px` (`radiusXl`) |
| Pills, live badges, status chips, progress tracks, `nb-load-bar`, `.todayJourneyLink` | `999px` (full stadium/pill) |
| Date badges (`PlannerWeekStrip`), `nb-live-dot`, `navTimerDot`, `SubjectDot`, Web `sf-clock` | `50%` circle |
| **Hand-drawn organic asymmetric radii (overridden to `--radius-lg`/`--radius-md` by `tactile.css` on Web):** | |
| — Planner `.highlight` agenda block | `12px 14px 11px 14px` (base `planner.css`; `14px` `--radius-md` on `.agendaLine .highlight`) |
| **Masking tape strip (`.tape`):** | `polygon(0 0, 100% 1%, 98% 15%, 100% 26%, 98% 46%, 100% 64%, 99% 75%, 100% 99%, 1% 100%, 2% 84%, 0 64%, 2% 50%, 0 30%, 2% 18%)`, rotated `-4deg` (`-3deg` in atlas) |

---

## Motion & Micro-interaction

Respects `@media (prefers-reduced-motion: reduce)` globally on Web (`scroll-behavior: auto`, `animation: none`, `transition: none` in `styles.css`, `planner.css`, and `notebook-intelligence.css`).

| Interaction | Duration / Easing | Details |
| --- | --- | --- |
| Popover, inline detail, feedback toast (`inkReveal`) | `130ms ease-out` | Opacity `0.45 → 1` (Web `studies.css`, `prefers-reduced-motion: no-preference`). |
| Learning squares & table row highlight | `130ms ease` | `background-color` transition. |
| `PlannerWeekStrip` active day circle | `180ms` | `AnimatedContainer` fill/border transition. |
| Android chart crosshair inspection bar | `180ms easeOutCubic` | `AnimatedSize` expand/collapse on tap or horizontal drag. |
| Web `nb-pace-progress` bar fill | `420ms var(--ease-liquid)` | Width interpolation + `4s` linear liquid gradient shimmer (`tf-liquid-bar`). |
| Android Catch-up progress bar | `520ms easeOutCubic` | `TweenAnimationBuilder<double>` fill on load. |
| Android `StackedAreaAnalyticsChart` reveal | `580ms easeOutCubic` | Horizontal clip reveal; replays when timeframe length changes. |
| Android `MultiLineAnalyticsChart` reveal | `620ms easeOutCubic` | Stroke reveal; replays when timeframe length or chart title changes. |
| Live pulsing badge (`nbPulse` / `_LivePulseBadge`) | `1600ms ease-in-out ∞` | Web: opacity `1 → 0.35 → 1`. Android: expanding radial ring (`6px → 12px`, alpha fading) when an active timer is running (`STUDYING`), static dot when idle (`LIVE`). |
| Android Focus Timer ambient breathing & overtime | `4200ms ∞` | Gentle perspective breathing, orbiting bead, and **bonus overtime animation**: crossing the planned focus goal blooms a shimmering gold-emerald bonus ring with gently rising sparkles while continuing to record real elapsed seconds. |
| Web `<dialog>` & `[popover]` reveal | `180ms var(--spring-settle)` | `@starting-style` + `transition-behavior: allow-discrete` opacity/translate/scale + blurred backdrop (`90ms` under `prefers-reduced-motion`). |
| Button press feedback (Web Field Press) | `95ms var(--spring-press)` | Tactile keycaps press down (`translateY(2px–3px)`) with compressed `--lip-key`/`--lip-primary` shadow. |
| **Web Recharts charts** | **0ms (`isAnimationActive={false}`)** | Intentionally disabled for instant, crisp, jitter-free rendering on low-power devices and live ticks. |
| **Background polling ticks** | `250ms` / `1s` / `30s` / `60s` | Web timer driver checks transitions every `250ms` (UI clock `200ms`, sidebar link `1s`); Android Planner `now` line updates every `30s`; Notebook Journal live pace tick runs every `60s` and pauses automatically when off-tab or backgrounded (`WidgetsBindingObserver`). |

---

## Voice & Content Strategy

- **Tone:** Warm, encouraging, concise, practical notebook partner — never robotic, never scolding.
- **Signature phrases:**
  - Brand header: `Trululu ♡` · `A/L 2028 study notebook`
  - Sidebar motto: *"One square at a time. ♡"*
  - Today greeting: *"Good morning / afternoon / evening, Nadu."* · *"Another little page in your story."*
  - Notebook masthead: *"My Notebook"* · *"Study, progress and the road ahead."*
  - Focus timer caption (setup): *"plan · study · practice · revise"* (via `StudySketch` SVG)
- **Evidence-only terminology:**
  - Never blur planned intentions with recorded evidence. Say *"Placed study"* vs *"Recorded study"*, *"Estimated minutes"* vs *"Credited independent hours"*, *"Marks pending"* (never `0%`), *"Unknown"* (never fabricate attendance or pre-baseline progress).
  - School absences **never** trigger recovery/catch-up nagging — catch-up focuses gently on self-study gaps.
  - Neutral status pills: `Target hit`, `On pace`, `Behind pace`, `Window ended`, `LIVE`, `STUDYING`, `Synced`, `Cached`, `Offline`, `Saving`, `Local only`, `Error`.
- **Time & date formatting:**
  - Strict `Asia/Colombo` (`+05:30`) day boundaries everywhere.
  - Web uses 24-hour time / `en-GB` (`14:30`, `14 May`); Android uses `ColomboTime` (`formatDayMonth`, `formatShortDate`, `formatMonthYear`, `formatDuration`) and 12-hour AM/PM in quick check-in pickers (`8:00 PM`).
  - Friendly durations: `0m`, `45m`, `2h`, `2h 15m` (whole minutes, or seconds when `<1m`).

---

## Components

### 1. Mastheads & Hand-Drawn Doodle Artwork

- **Web `Masthead` (`src/notebook-ui.tsx`):** Left column (`Space Mono 10.5px` uppercase kicker, `Fraunces` `h1`, `Caveat` `em` note); right inline SVG (`viewBox="0 0 270 106"`, stroke `1.65`, round caps/joins, `currentColor`) with 5 variants:
  - `books` (default — Notebook, stacked books & pen)
  - `cake` (Today)
  - `laptop` (Focus / Planner)
  - `pen`
  - `study-together` (two characters at a desk with heart & sparkle)
- **Web Studies Sketches (`src/study-sketch.tsx`):**
  - `StudySketch`: character with checklist *"plan / study / practice / revise"* (`505×136` SVG)
  - `Hills`: calm hills & trees divider inside the syllabus atlas (`280×88` SVG)
  - `Spark`: 3-stroke sparkle accent pinned at `(-10px, -10px)` on active subject tabs
- **Android Flork Ballpoint Doodles (`apps/android/assets/images/`):**
  - `sketch_flork_wave.jpg` — Sign In header (`64×64`)
  - `sketch_flork_study.jpg` — Today hero suggestion card
  - `sketch_flork_focus.jpg` — Focus Timer progress ring
  - Rendered via `FlorkSketch`: uses `BlendMode.multiply` directly on light cream paper so white melts into `#F9F6ED`, and wraps inside a soft cream badge (`#F6F2E8`) in dark mode.

### 2. Core Primitives

- **Paper Cards:**
  - Web: `.panel`, `.nb-panel` (`background-image: none`, `18px` `--radius-lg`, `--lip-card` shadow), `.nextSheet` (`18px` `--radius-lg`, `6px` left `--marker` accent, `--lip-card` shadow).
  - Android: `PaperCard` (solid outline + soft dual shadow), `DashedPaperCard` (`_DashedRoundedRectPainter`, dash `5`, gap `4`, stroke `1.2`).
- **Study Squares & Dots:**
  - Android: `StudySquare` (`1px` ink border, optional tooltip), `DashedSquare` (remaining daily target slot, dash `3`, gap `2.5`), `SubjectDot` (circle, optional outline).
  - Web: `.squares` flexbox strip with CSS linear-gradient `--cell` dividers; `.todayStats .squares` uses a `36px`-tall recessed enamel tray (`--soft-deep` with `--well-inset`, `5px` padding/gap, `6px` `--radius-tile` enamel blocks).
- **Highlighter Title (Android):** `HighlighterTitle` draws a `7px` rounded `c.highlighter` bar behind the baseline of a Lora italic title.
- **Sync Status Badge:**
  - Android: `SyncBadge` stadium pill (`surfaceContainerLow`, `outline`, `8px` status dot + `labelSm`: `Synced`, `Offline cache`, `Local only`, `Syncing`).
  - Web: `.connection` pill (standard topbar) and inline status messages (pilot).
- **Custom Select, Menu & Popover (Web Studies `src/studies.css`):**
  - `inkSelect` — full-width keycap trigger button with trailing chevron; opens native `popover`-backed `.inkPopup` (`position: fixed`, `14px` `--radius-md`, `0 6px 0 var(--lip-card), 0 20px 44px -12px var(--shadow-ambient-strong)`).
  - `inkPopup` — keyboard-navigable `[role="option"]` (check column + label) and `[role="menuitem"]` rows; active item highlighted with `--wash`.
  - `inkPair` — split table cell grid (`minmax(0, 1fr) 24px`, `28px` on coarse pointers): left click performs primary quick-toggle, right chevron opens contextual `inkMenu` with `.inkMenuTitle` header and full status options.
- **Docked Bulk Selection Bar (`.inkSelection`):** Fixed bottom glass-frosted pill bar (`left: calc(50% + 111px)` desktop, centered at `bottom: calc(86px + env(safe-area-inset-bottom))` `z-index: 45` on mobile) holding multi-topic actions (`.inkPopover > button`, `.inkMenu > button`, and `.inkSelection > button` all share Field Press `--lip-key` keycap borders/shadows); adds `padding-bottom: 112px` (`204px` mobile) to `.studies` so rows are never obscured.
- **Badges & Pills:**
  - `.nb-live-chip`: pill with `7px` `.nb-live-dot` — red when idle (`LIVE`), green when timer running (`STUDYING`).
  - `.nb-status-pill`: `[data-tone="good" | "warn"]` tinted pill.
  - `.nb-pace-pill`: interactive legend toggle pill (`aria-pressed="false"` dims to `0.45` with line-through).
  - `.tape`: rotated masking-tape unit/term label with `pencil.svg` grain and jagged polygon `clip-path`.
- **Safe Dialogs, Selects, Sliders & Popovers:**
  - **Web `<dialog class="dialog sf-dialog">`:** `max-width: 540px` / `720px` academic, `max-height: 90dvh`, blurred `::backdrop`, light-dismiss via Baseline `closedby` + backdrop hit-test fallback when not busy, `@starting-style` + `transition-behavior: allow-discrete` entry/exit under `prefers-reduced-motion: no-preference`. All dialog forms include explicit `"Cancel"` footer actions.
  - **Web `.inkPopup` / `[popover]`:** Native `popover`-backed floating panels with matching `@starting-style` + `allow-discrete` transitions and smart initial focus placement.
  - **Web `<select>` & `input[type="range"]`:** Native `<select>` controls keep full Playwright/accessibility `combobox` semantics while rendering Field Press sculpted keycap surfaces (`appearance: none` + light/dark `--select-chevron` SVG tokens + `@supports (appearance: base-select)` picker enhancement). Native range sliders render recessed groove tracks and 3D keycap thumbs.
  - **Android:** `showManagedDialog` (`ManagedDialogScope` disposes `TextEditingController`s strictly *after* exit transition finishes) + `safePop` guard against double-pop red screens. Modal bottom sheets use `showDragHandle: true`, `useSafeArea: true`.

---

## Screen-by-Screen Specification

### 1. Loading Gate & Error Boundary
- **Web Loading Gate (`.gate`):** Centered `100dvh` `20px`/`100px` graph-paper canvas displaying `Fraunces` status text.
- **Web `AppErrorBoundary`:** Clean `520px`-max recovery card (`Something went wrong`, error message, reassurance that cloud records remain intact, `Reload StudyForge` button).

### 2. Sign In
- **Web (`src/workspace.tsx` + `src/styles.css` + `src/tactile.css`):** `20px`/`100px` graph-paper full-height canvas (`.signin-shell`), centered `.signin-card` (`22px` `--radius-xl`, `--lip-card` sculpted shadow), username/password form (`.sign-in-form` with `.sf-field` wrapper for password + show/hide toggle), inline `[role="alert"]` error in `--danger`.
- **Android (`apps/android/lib/screens/sign_in_screen.dart`):** `NotebookGridBackground`, centered `PaperCard` (`maxWidth: 384`, `24px` padding). Header row with `Trululu ♡` + `A/L 2028 study notebook` + waving Flork (`64×64`). Conditional error banner (`error` border), Username field (`nadula or hesara`), Password field with show/hide eye icon, `48px` primary `FilledButton` (cloud sign-in) and local-only offline workspace entry button (initializes 4 canonical subjects with zero fabricated records).

### 3. Today (Home)
- **Web Pilot (`src/pilot-today.tsx` + `src/today.tsx`):**
  - Masthead: `Good morning/afternoon/evening, Nadu.` + Colombo full date kicker + `cake` doodle + *"Another little page in your story."*.
  - `Open Academic Journey` underlined shortcut link.
  - Left column:
    - `nextSheet` hero card (subject color `--marker` stripe, eyebrow `Next step` or `Rest day · optional study`, active timer recovery/finish/running state or top recommendation/planned task, duration estimate, `Start studying` CTA).
    - `todayStats`: 3-column `.metrics` strip (`Today`, `This week`, `Goal` with `12px` `--sans` labels & `Space Mono` bold numerals) + inline `36px`-tall recessed enamel `.squares` tray + `Legend`.
    - `.queue`: prioritized study items with checkboxes, subject marker chips, and inline action dropdowns.
    - `.priorities` collapsible `<details>` (`Fraunces` `19px` summary).
  - Right column (left `--rule` border on desktop): `#plan` agenda timeline (`.agendaLine` vertical rail with `11px` circular marker nodes and `.highlight` tinted blocks) + `#deadlines` upcoming exams & milestones.
- **Web Standard (`src/today.tsx`):** `.page-header`, `.hero` banner (when shown), 4-col `.stat-grid`, 2-col `.dashboard-grid`.
- **Android (`apps/android/lib/screens/today_screen.dart`):** `NotebookGridBackground` + `FrostedTopBar` (greeting + sync pill + Settings gear), active Focus card (if timer running), daily study squares & target summary, top suggested next step card with `sketch_flork_study.jpg`, collapsible `Pending` and `Attention` sections, review filter tabs (`due` / `overdue` / `today` / `upcoming`), inline `Enter marks` `ManagedDialog` for unmarked papers.

### 4. Studies / Syllabus & Results
- **Web Academic Ink (`src/academic.tsx`, `src/study-row.tsx`, `src/studies.css`):**
  - Header `.studyTitle`: `Fraunces` title + highlighted `Caveat` subtitle + `StudySketch` SVG.
  - 4 subject `.pencilTabs` (`Pure`, `Applied`, `Physics`, `Chemistry`) tinted with `--pencil` subject color + `pencil.svg` grain + active `Spark` SVG.
  - Sub-views bar (`.studiesViews`): `Syllabus` vs `Academic Journey` vs `Papers / Results`.
  - **Syllabus 3-col layout (`.studyPages`):**
    1. **Sticky `.atlas` sidebar:** `atlasToggle` on mobile, sticky `.atlasSearch` bar with live `[role="option"]` dropdown, `.atlasScopes` filter tabs (`All` / scope counts), collapsible `.chapters` `<details>` with mini `54×5px` progress bar & rotated `.tape` Term label, `Hills` SVG footer.
    2. **Main topic table:** `.chapterTitle` (`Fraunces` `h2` + overflow `inkMenu`), `.chapterMeta` (`.learningSquares` row with `Confident` chalk-grain fill / `Practicing` 48% wash / `Learning` dashed outline + 4-column `.counts` summary + sync-pending dot), `.examLine` scope selector (`inkSelect` + edit button), `.chapterActions` shortcut buttons, `.inkTable` (checkbox, topic title, `School`, `Tuition`, `Exam`, `Learning`, `Revision` columns — each cell uses `inkPair` quick toggle + contextual `inkMenu`), `.inkKey` icon legend, floating `.inkSelection` docked bar.
    3. **Sticky `.sideDetail` panel (≥1180px) or `.inlineDetail` expansion row:** Renders Topic Detail (see #5 below).
  - **Papers / Results view (`.results`):** Header + `.resultFilters` + border-left-colored `<article>` rows (title, subject chip, date, tabular score `%` / `Pending`, edit button) + `.paperForm` dialog (`output` pill preview).
- **Android Studies (`apps/android/lib/screens/studies_screen.dart`):**
  - Deliberately lean **2-tab mobile workspace**: **`Syllabus`** and **`Classes`** (no `Overview` or `Recovery` nagging tabs).
  - Subject selector pills with icons (`Pure`, `Applied`, `Physics`, `Chemistry`).
  - `Syllabus` tab: Progress summary + `Continue` shortcut at top, search + filter pills (`All`, `Exam`, `To revise`), expand/collapse all, exam scope editing mode, continuous **vertical hierarchy timeline** of units/topics with inline status cycling, undo coverage, multi-select bulk actions.
  - `Classes` tab: Filter (`All` / `school` / `tuition`), weekly timetable cards with `Asia/Colombo` notification check-in triggers, attendance history (school absences never trigger recovery nagging).

### 5. Topic Detail
- **Web (`.inkDetail` in `src/topic-detail.tsx`, `src/studies.css`, `src/tactile.css`):** Tilted masking-tape corner strip (`48×16px`, `19deg`), `border-left: 4px solid var(--pencil)` `Fraunces` `h2`, 3-column `.topicSnapshot` (`dl` grid for School / Tuition / Learning), `.inkStatus` `inkSelect`, `.nextReview` button, `.startAction` split primary CTA, `.outcomes` 3-up recall rating buttons (`Forgot` coral tint, `Struggled` amber tint, `Confident` green tint), `.presets` review schedule buttons, **red-margin lined notebook textarea** (`--margin-red` at `30px` + `repeating-linear-gradient` `26px` `--ruled-blue` lines inside `.studyNotes`), autosave `.noteState`, collapsible `.linkedRecords` (sessions, reviews, mistakes, retests, assessments).
- **Android (`apps/android/lib/screens/topic_detail_screen.dart`):** Full pushed screen with learning status selector, school/tuition coverage history, inline notes editor + Markdown Add Note dialog, practice ref field, mistake logger (10 categories: `Conceptual`, `Calculation`, `Careless`, `Wrong method`, `Time management`, `Incomplete solution`, `Forgotten theory`, `Programming logic`, `Syntax`, `Other`), spaced review enrollment/outcome recording, Start Focus button.

### 6. Academic Journey (NIE A/L 2017 Curriculum Atlas)
- **Web (`src/academic-journey.tsx`, `src/journey-canvas.tsx`, `src/journey-detail.tsx`, `src/journey.css`):**
  - Header with subject route buttons (bordered in `--route` color), search box (`.journeySearch` with `320px` max dropdown `.journeySearchResults`), layer toggles (`Direct`, `Helpful`, `Cross-subject`, terrain).
  - **Interactive canvas (`.journeyCanvas`):** Toolbar (zoom/fit/reset), pannable/zoomable `clamp(330px, 52vh, 590px)` `20px`/`100px` grid `.journeyViewport` (`cursor: grab/grabbing`), SVG `.journeyRoutes` layer (faint terrain contours, solid direct `.journeyEdge`, dashed `5 4` helpful edges, bold `3px` accent cross-subject edges), lane headers (`.journeyLane`), sculpted `.journeyNode` cards (`14px` `--radius-md`, tinted `12%` route color; `27%` + `2px` outline when pressed), compact label hiding at low zoom, footer with interactive **`120×38px` `.journeyMini` minimap SVG** (`90px` on mobile).
  - **Notebook panel (`.journeyNotebook`):** 2-col split (`0.43fr : 1fr`) — left `.journeyPositions` (prerequisites, dependents, source links), right `.journeyDetail` (readiness summary box, serif `.journeyFormula` box, tabbed context, inline `.journeyPlan` task drafter with date/minutes/checkboxes).
- **Android (`apps/android/lib/screens/journey_screen.dart`):** `NotebookGridBackground`, subject pills, search bar, zoom controls, filter toggles (`Direct`, `Helpful`, `Cross-subject`, `Missing only`), interactive concept graph canvas slice (5 nodes + prerequisite arrows), unit/history view toggle, detail card backed by the bundled off-isolate `JourneyCatalog` (exact mirror of `src/journey-*.txt`).

### 7. Focus Studio (`/timer` on Web; `Focus` tab on Android)
- **Web (`src/focus.tsx` + `src/focus-studio.css` — Base Tactile Reference):**
  - Centered `520px` tactical stack (`.ft-hero-stack`) with liquid-morphing mode switcher (`Stopwatch`, `Countdown`, `Pomodoro`) using a spring-eased `.ft-mode-slider` pill.
  - Segmented 3-column `.ft-context-bar` (`Subject`, `Topic`, `Purpose`) expanding `.ft-context-drawer` (with `Escape` / outside-click / `Done` dismiss and live `updateContext` for unlocked sessions; locked indicator when linked to a plan/work).
  - **Tactical Mechanical 3D Chronometer (`.ft-chrono-card`):** Corner HUD brackets, 60-tick dual-orbit dial bezel (`.ft-dial-bezel`), conic progress ring, ceramic dial face with 3-layer liquid wave animation, micro-bubbles, `Space Mono` `.ft-clock`, and overtime shimmer (`data-overtime="true"`).
  - Idle & Pomodoro duration bank (`.ft-duration-bank`): mechanical `-`/`+` stepper, 4-key preset switchbank, and **Pomodoro break duration stepper** (`-` / `5m break` / `+`) plus `"Take break"` / `"Skip break"` controls during active Pomodoro sessions.
  - Transport deck (`.ft-transport`), telemetry card (`.ft-telemetry-card`), collapsible red-margin Field Notes drawer, reload/multi-tab recovery banner, and **Frozen Finish Draft** (`.ft-finish-panel`) supporting `"Resume studying"`, editable notes (even when offline before saving), and tactile `.ft-outcome-grid` rating buttons (`Forgot`, `Struggled`, `Confident`) for both Pilot and Standard workspaces.
- **Android (`apps/android/lib/screens/focus_timer_screen.dart`):**
  - Single unified screen for Ready, Running, Paused, Overtime, and Finish Draft.
  - Top context pills (`Subject ▾`, `Unit/Lesson ▾`, `Purpose ▾`) + tappable serif topic headline.
  - **3D extruded dashed focal dial** with `sketch_flork_focus.jpg`, gentle perspective breathing (`4.2s` cycle), orbiting bead.
  - **Overtime appreciation animation:** Passing the planned focus duration blooms a shimmering gold-emerald bonus ring with gently rising sparkles and bonus badge while saving every real extra second.
  - Modal bottom sheets for Subject (flags temporary subjects like `AI Olympiad`) and searchable Topic selection.
  - Finish Draft form: notes, `Mark caught up`, `Complete plan`, `Mark learned`, review outcome, learning status update, star rating.

### 8. Planner & Commitments
- **Web (`src/planner.tsx`, `src/planner.css`):**
  - Graph-paper shell (`.plannerExperience`, `22px` radius, `20px`/`100px` grid, `--lip-card` elevation).
  - Underlined Fraunces heading (`.plannerHeading`, `30–42px`, `--highlighter` `6px` underline).
  - `.plannerToolbar`: recessed `.switcher` tray exposing all **5 views** (`Day`, `Week`, `Ribbon`, `Month`, `Milestones`) + `.plannerDateNav` (rounded keycap prev/next, `Space Mono` date readout, calendar picker) + dismissible `.plannerAddMenu` dropdown (`+` button, closes on item select, `Escape`, or outside click).
  - **Day view (`.plannerDayLayout`):** Left `.plannerOverview` (`.plannerPaper` 7-day `.plannerWeekList` with mini `5px` progress bars + `.plannerAttention` card) · Right `.plannerMain` (`.plannerSummary` dashed lavender strip, horizontal `.plannerTimeTrack` rail with vertical red `.plannerNowLine`, vertical `.agendaLine` feed with `.plannerActual` solid fill / `.plannerPlanned` translucent / `.plannerLive` `2px` dashed lavender / `.plannerResolved` `0.72` opacity + `#dc2626` **live red now line**, `.plannerWork` warm cream card, `.pendingMarks` section, collapsible dashed `.plannerAvailability` panel).
  - **Week & Ribbon views (`.plannerWeekView`):** 7 equal vertical day cards (`outline: 2px solid` on selected day) with toggleable **Ribbon mode** (`.plannerRibbon` horizontal timeline bars + `.plannerRemaining` dashed window).
  - **Month & Milestones views:** 7-col `.dates.month` calendar grid + collapsible `.plannerMilestones` + explicit Replan preview dialog (transactional apply, up to 100 changes).
- **Android (`apps/android/lib/screens/planner_screen.dart` + `planner_timeline.dart`):**
  - `PlannerWeekStrip`: 7 circular `36×36` day badges (`M T W T F S S`), filled `onSurface` circle for selected day, `primaryContainer` + `primary` ring for today, `4px` status dot underneath for days with items.
  - `PlannerSummaryRow`: 4 rounded mini KPI tiles (`Planned` amber dot, `Logged` green dot, `Free` primary dot, `Budget` dot).
  - Unified deduplicated **Day/Week hour-grid timeline** (`TimelineBlockData`): solid vs dashed blocks, drag-and-drop rescheduling with haptic feedback, live red current-time line (ticks every `30s`), conflict indicator badges, locked class blocks, inline quick-start & done toggles, free-gap quick slotting, smart multi-task auto-plan, and Planner options bottom sheet.

### 9. Class Check-In Bottom Sheet (Android Only)
- **File:** `apps/android/lib/screens/class_checkin_sheet.dart`
- Triggered by weekly `Asia/Colombo` local notifications (`30m` before school 6:30 AM or tuition start).
- **3-step flow:**
  1. `askAttendance`: *"Are you attending school today?"* or *"Will you attend `<Class>`?"*
  2. `pickLessons`: Searchable chip/list picker prioritizing uncovered tuition topics (when attended).
  3. `scheduleRecording`: Date + time slot picker (default `8:00 PM`) to drop a recording-watch task straight onto Planner (when missed).

### 10. Notebook / Progress & Papers
- **Web Pilot (`src/notebook-intelligence.tsx`, `src/notebook.tsx`, `src/notebook-catch-up.tsx`):**
  - `Masthead`: *"My Notebook"* · *"Study, progress and the road ahead."* (`books` doodle).
  - `.nb-nav` rounded pill bar with **6 URL-backed tabs** (`?tab=`): `Journal` (default), `Coverage`, `Catch-up`, `Performance`, `Revision`, `Papers` (active uses `--violet-soft` + `--violet`).
  - `.nb-filter` bar: `Subject` (`All`, 4 subjects, `Combined Mathematics`), `Curriculum` scope, `Unit or lesson`, `Tuition` class series, `History` (`7`, `14`, `30`, `week`, `month`, `custom` capped at 366 days).
  - Each tab renders a 2-column `.nb-grid` of `--radius-lg` (`18px`) `--lip-card`-elevated `.nb-panel` cards (full-width `.nb-wide` hero charts) — detailed chart-by-chart below.
  - `?tab=history` and `?tab=assessments` drop into `Records` (CSV exports).
  - `Notebook` monthly square ledger sits beneath Journal with printable A4 landscape `@media print` layout and clickable day rows opening `.dayEvidence` drawer.
- **Web Standard (`src/dashboard.tsx`):** `Overview` (`Analytics` with 6-stat `.sf-summary` bar + `FocusChart` + `Study consistency` + `Topic learning` + `AssessmentChart`), `Study history`, and `Assessments`.
- **Android (`apps/android/lib/screens/notebook_screen.dart`):**
  - `FrostedTopBar` (`My Notebook` + Settings gear), horizontal scrollable underline **6-tab bar** (`Journal`, `Coverage`, `Catch-up`, `Performance`, `Revision`, `Papers`).
  - Rounded pill subject selector (`All`, `Combined Maths`, `Physics`, `Chemistry` with `SubjectDot`s).
  - Range dropdown (`7d`, `14d`, `30d`, `Current week`, `Current month`).
  - Detailed flat custom-painted charts (see Catalog below) + `Papers Log` with CSV share via `share_plus` + `Add paper` `ManagedDialog`.

### 11. Settings & Legacy Archive
- **Web (`src/settings.tsx`):** 2-col `.sf-layout` — Account & sync status/logout, Theme (`Dark` / `Light` / `System`), Study Preferences (daily target, review budget, review estimates, strictly increasing spaced intervals max 365d), Class tracking & timetable commitment editor (`SeriesEditor`), Personal Routine defaults (`#routine`, Nadula only), **Backup v3 JSON** export/import/merge preview (also reads v1/v2) + population package loader, and collapsible `#legacy` read-only archive (`All records`, `AI Olympiads`, `Flashcards`, `Goals`, `Other records`).
- **Android (`apps/android/lib/screens/settings_screen.dart`):** Theme selector, Sync/Account status, Catch-up Target configuration (title, deadline, assumptions — intentionally placed in Settings rather than cluttering Catch-up), Study Preferences, Routine & notification scheduling, Backup v3 JSON export (`share_plus`) & import/merge (`file_picker` + mode dialog), and read-only legacy archive filter.

### 12. Legacy Web Route Redirects (`src/main.tsx`)

| Legacy Path | Destination |
| --- | --- |
| `/track/al-2028/:subject?` | `/syllabus/:subject?` |
| `/tasks` | `/planner` (pilot) · `/#plan` (standard) |
| `/events` | `/#deadlines` |
| `/history` | `/progress?tab=history` |
| `/analytics` | `/progress?tab=insights` (pilot → `performance`) · `/progress` (standard) |
| `/assessments` | `/progress?tab=assessments` (pilot → `papers`) |
| `/mistakes` | `/syllabus?context=mistakes` |
| `/notes` | `/syllabus?context=notes` |
| `/goals` | `/planner?view=goals` (pilot) · `/settings` (standard) |
| `/track/ai-olympiads/*`, `/problems`, `/flashcards/*` | `/settings#legacy` |

---

## Charts & Data Visualization Catalog

**Universal Chart Conventions:**
- **Web:** Recharts (`ResponsiveContainer`, `isAnimationActive={false}` everywhere). Shared `Chart` wrapper (`src/notebook-charts.tsx`) supplies interactive legend series toggles (`aria-pressed`, strike-through when hidden), custom theme-matched tooltips (`--panel` bg, `--border`, `10px` radius), dashed gridlines (`3 4`), and mandatory `<details class="nb-details"><summary>Chart data</summary>` accessible HTML tables exposing exact values. Empty states use dashed `.nb-empty` boxes (`No evidence in this range.`).
- **Android:** Strictly **flat** `CustomPainter` charts (`apps/android/lib/theme/analytics_charts.dart`) with rounded `20px` containers, smooth `580–620ms` reveal animations, tap/horizontal-drag crosshair inspection revealing a `plannerLavender` tooltip banner above the plot, and crisp line-swatch legends.
- **Disjoint categories** use **stacks**; **overlapping dimensions** use **grouped bars or separate tracks**. Zero fabricated points or saved chart totals.

### A. Journal Tab Charts

#### 1. Monthly / Range Study Square Ledger
- **Web (`src/notebook.tsx` — `Notebook`):** Horizontal graph-paper ledger rows (one row per day of month, `16px` tall). X-axis scale every `2h` (`(i * unit) % 120 === 0`). Colored segments for `Combined Maths` (`#F2B05E`), `Chemistry` (`#D186C5`), `Physics` (`#6898F8`), `Other` (`#4CA888`). Controls: `Month` picker, `15 / 30 / 60 min` switcher, `Print month` (A4 landscape). Today row outlined `2px solid --accent`; future rows tinted `#8995a912`. Clicking any day link updates `?date=` and populates `.dayEvidence` breakdown (sessions, occurrence credits, reviews, assessments).
- **Android (`notebook_screen.dart`):** Vertical stacked columns of `StudySquare`s (`14px` when `≤7` high, `11px` when `≤12`, `9px` otherwise; `radius: 2px`) on `plannerPaper` `18px` grid inside a rounded border box. Horizontal scroll when `>7` days. Unit dropdown (`15m`, `30m`, `60m`). Tapping a day column tints it `plannerNote` with a `primary` border and refreshes the Evidence card below.

#### 2. Personal Stats KPI Strip
- **Web (`.nb-kpi-strip`, auto-fit `minmax(135px, 1fr)`) & Android (`PaperCard` `Wrap`):**
  1. **Streak:** Current all-time days (`Xd`) · detail `Best Yd`
  2. **Target hit:** `hit / eligible` non-rest days
  3. **Focus purity:** `%` timed focus (`seconds / (seconds + paused)`, excluding `Manual`)
  4. **Plan adherence:** `%` (`actual / planned` hours)

#### 3. Today's Pace & Projection (Hero Chart)
- **Web (`src/today-pace-chart.tsx` — Recharts `ComposedChart`, `height: 240px`):**
  - Header badges: pulsing `.nb-live-chip` (`STUDYING` green / `LIVE` red) + `.nb-status-pill` (`Target hit`, `On pace`, `Behind pace`, `Window ended`).
  - 4-card `.nb-pace-kpis` strip above chart: `So far` (with `5px` liquid progress bar), `Projected finish` / `Daily target`, `Needed pace` (`Xm/h`), `Best (date)` + `Avg (Nd)`.
  - Series:
    - `Actual` — solid `3px` `--accent` `Area` with vertical linearGradient (`0.26 → 0.02` alpha) + `ReferenceDot` (`r=5.5`) at `Now`.
    - `Best X.Xh` — dashed (`6 4`) `2px` `#d97706` (invariant peak day `<= today`, latest breaks ties).
    - `Avg X.Xh` — dotted (`2 4`) `2px` `#0ea5e9` (completed active days only; excludes incomplete `today`).
    - `Current pace` — dotted (`2 4`) `2.5px` `#7c3aed` (linear projection to end of Colombo window).
    - `Needed pace` — dashed (`7 4`) `2.3px` `var(--nb-green)` (linear path to daily goal).
  - Reference lines: horizontal `Goal` (`var(--nb-green)`, dashed `6 4`, top-right `var(--mono)` label) + vertical `Now` (`var(--muted)`, dashed `3 3`, top `var(--mono)` label).
  - Interactive pill legend (`.nb-pace-pill`) toggles every series individually; custom `.nb-pace-tooltip` shows `HH:MM Colombo` + line swatches + `Xh Ym (X.XXh)`; collapsible `Exact values by time` table below.
  - Empty hint box (`.nb-pace-hint`) when `today` has `0h` logged and no live timer.
- **Android (`MultiLineAnalyticsChart`):** Same 5 series, colors, stroke styles (`solid`/`dashed`/`dotted`), `LIVE`/`STUDYING` pulsing badge, `Goal` horizontal reference line, vertical `Now` marker, tap/drag crosshair banner, followed by a compact `PaperCard` status pill + KPI wrap strip.

#### 4. Daily Study by Subject (Web)
- **Type:** Recharts stacked `BarChart` (`mode="stack"`, `maxBarSize: 28`, top radius `[3, 3, 0, 0]`, `cursor="pointer"` on selectable bars).
- **Y-axis:** Credited independent hours.
- **Series:** `Pure Maths` (`--nb-amber`), `Applied Maths` (`--nb-blue`), `Physics` (`--nb-green`), `Chemistry` (`--nb-purple`) + conditional `AI Olympiad` (`#4CA888` only when hours > 0) + conditional `Unassigned / combined` (`--muted`). Clicking a bar selects that day in the Journal ledger.

#### 5. Weekly Study Trend (Web)
- **Type:** Recharts `LineChart` (`mode="line"`, `2.5px` stroke, dots when `<32` weeks).
- **Series:** `Independent study` (`--nb-green`), credited hours per ISO week.

#### 6. Planned vs Reality
- **Web:** Grouped `BarChart` — `Placed study` (`--nb-purple`) vs `Recorded study` (`--nb-green`). Subtitle shows adherence `%` when planned > 0. Clicking a bar selects that day.
- **Android (`MultiLineAnalyticsChart`):** `Reality` (solid `c.primary`, filled below) vs `Planned` (dashed `#D97706`), vertical `Today` marker, adherence `%` subtitle.

#### 7. Academic Time Breakdown
- **Web:** Rounded `12px` `.nb-load-bar` horizontal split bar + dot legend above a stacked `BarChart` — `Independent` (`--nb-blue`), `Formal class` (`--nb-amber`), `Supervised paper` (`--nb-purple`).
- **Android:** `StackedAreaAnalyticsChart` (`height: 190`, `580ms` reveal, crosshair tooltip) stacking `Independent` (`c.primary`), `Formal class` (`#0EA5E9`), and `Papers` (`#D97706`) — paired with a `10px`-tall `StackedSegmentBar` summary card (`Total academic load split`).

#### 8. Study Calendar Heatmap (Web)
- **Type:** Interactive CSS Grid of day buttons (`14` cols desktop / `7` cols `<=500px`), capped at the most recent `98` days.
- **Color scale (`data-study="0..4"`):** `0` = `--field`; `1` = `22%` `--nb-green`; `2` = `38%`; `3` = `57%`; `4` = `100%` `--nb-green` with `#122618` ink. Clicking a day selects it in Journal evidence.

### B. Coverage Tab Charts

#### 9. Weighted Coverage Track Bars
- **Web:** 4 horizontal `<progress>` rows (`.nb-tracks`, `0.9rem` tall) for `Independent` (`--nb-green`), `Revision round 1` (`--nb-purple`), `School` (`--nb-blue`), `Tuition` (`--nb-amber`) with `%` right-aligned. Summary notes catch-up debt periods & lesson count.
- **Android:** `_CoverageBar` (`10px` rounded `LinearProgressIndicator`) for each of the 4 subjects using the Shared Subject Reporting Palette (`#E99C49`, `#E8D34F`, `#C68DBB`), with `Gaps only` `FilterChip` and `Record baseline` card when unset.

#### 10. Subject Comparison (Web)
- **Type:** Grouped `BarChart` (`0–100%` domain).
- **Series:** `Independent` (`--nb-green`), `Revision round 1` (`--nb-purple`), `School` (`--nb-blue`), `Tuition` (`--nb-amber`) per subject.

#### 11. Coverage Timeline (Web)
- **Type:** Chronological time-scale `LineChart` (`0–100%` domain, weekly closing totals).
- **Series:** Same 4 disjoint coverage dimensions (`Independent`, `Revision round 1`, `School`, `Tuition`). Paired with `BaselineAction` bar (`Record baseline`).

### C. Catch-up Tab Charts

#### 12. Target Trajectory (Web)
- **Type:** Chronological `LineChart` (`nb-wide`, `height: 245px`) with red dashed vertical `ReferenceLine` at `target.deadline`. Toggle checkbox switches metric between independently ready periods and successful revision round `R`.
- **Series:** `Recorded progress` (solid `--nb-green`), `Saved/Revised target path` (dashed `5 4` `--nb-amber`), `Original target path` (conditional solid `--nb-red` when scope matches), `Observed pace` (solid `--nb-purple`), `Time scenario` (dashed `5 4` `--nb-blue`).

#### 13. Catch-up Burndown & Projections (Android)
- **Type:** `MultiLineAnalyticsChart` (unit: `p`, `Today` + `Target` vertical markers).
- **Series:** `Debt left` (solid `c.primary`, filled below — deducts caught-up via `caughtUpDates`, dismissed, and attended immediately), `Target path` (dashed `c.error`), `Your pace` (dotted `c.success`), conditional `+Xm/day` (dotted `#D97706` when slider `> 0`).
- **Paired control:** Warm `plannerNote` What-if slider card (`0–180m/day`, `12` divisions of `15m`) displaying live ETA date (`→ 14 May`) and current-pace ETA.

#### 14. Period Coverage Growth % (Android)
- **Type:** `MultiLineAnalyticsChart` (unit: `%`, auto-scaled, `Today` + `Target` markers).
- **Series:** `Caught up` (solid `c.primary`, filled below), `School` (dashed `c.success`), `Class` (dotted `#D97706`), `Projected` / `Projected (+Xm)` (dotted `c.primary`).

#### 15. Study Hours vs Target Pace (Android)
- **Type:** `MultiLineAnalyticsChart` (unit: `h`, `Today` + `Target` markers).
- **Series:** `Cumulative` (solid `c.primary`, filled below), `Target pace` (dashed `c.success`), `Daily hrs` (dotted `#D97706`).

#### 16. Capacity and Workload (Web)
- **Type:** Horizontal grouped `BarChart` (hours through deadline).
- **Categories:** `Potential capacity`, `Usable capacity` (`--nb-green`) vs `Learning`, `Revision`, `Other work`, `Total + buffer` (`--nb-purple`).

#### 17. Remaining Work by Subject (Web)
- **Type:** Horizontal stacked `BarChart` (estimated independent hours).
- **Series:** `Initial learning` (`--nb-green`) + `Revision` (`--nb-purple`).

#### 18. NIE Period Breakdown by Subject (Android)
- **Type:** Per-subject `StackedSegmentBar` (`10px` tall) — `Ready` (`c.primary`), `Debt` (`c.error`), `Unlearned` (`outlineVariant` 55% alpha), followed by collapsible unit-wise vertical catch-up timeline with direct `Send to Planner` action buttons.

#### 19. Required and Observed Learning Pace (Web)
- **Type:** Horizontal grouped `BarChart` (weighted periods/week).
- **Series:** `Required pace` (`--nb-amber`) vs `Observed pace` (`--nb-green`).

#### 20. Subject Gaps Against the Saved Plan (Web)
- **Type:** Horizontal grouped `BarChart` (weighted periods ready by today).
- **Series:** `Expected by today` (`--nb-amber`) vs `Recorded readiness` (`--nb-green`).

#### 21. Completion Scenarios (Web)
- **Type:** Horizontal `BarChart` (days from today) with dashed vertical `ReferenceLine` at deadline day offset.
- **Categories:** `Observed pace`, `Confirmed budget`, `+30 min/day`, `+60 min/day`, `Custom time` (`--nb-purple`).
- **Paired control:** `.nb-slider-row` with range slider (`0–180m`, step `15`) synced to numeric input (`0–240m`, step `5`) plus dated `caughtUpDates` tally.

### D. Performance Tab Charts (Web)

*(Android renders a concise `Performance Summary` KPI card: Scored papers, Pending marks, Average %.)*

#### 22. Study-to-Progress Ratio
- **Type:** Chronological `LineChart` (`nb-wide`, `--nb-purple`).
- **Controls:** `Hours per period` (inverse toggle) and `Daily buckets` toggle. Discloses attributed session credits & unmatched hours below.

#### 23. Study Effort and Progress
- **Type:** `ScatterChart` (`--nb-purple` dots, one point per bucket ≥5 min). X-axis: `Independent hours`; Y-axis: `Linked periods`.

#### 24. Learning Velocity
- **Type:** Grouped `BarChart` (weighted periods/week or day) with optional dashed horizontal target pace `ReferenceLine`.
- **Series:** `First completion` (`--nb-green`) vs `Net readiness change` (`--nb-purple`).

#### 25. Moving Backlog
- **Type:** Signed diverging `BarChart` (`stackOffset="sign"`, solid zero `ReferenceLine`).
- **Series:** `Newly taught and unready` (`--nb-amber`), `Previously taught and recovered` (`--nb-green`), `Readiness regressions` (`--nb-red`), `Net backlog change` (`--nb-purple`).

#### 26. Taught-Material Debt
- **Type:** Stacked `AreaChart` (`fillOpacity: 0.38`, `stackId="debt"`) across subjects (`#d8a15d`, `#344c83`, `#72a984`, `#a18ac2`). Toggle switches Y-axis between weighted periods and estimated independent hours (`target.learningHours ?? 0.75`).

#### 27. Estimate Accuracy
- **Type:** Grouped `BarChart` (`nb-wide`, mean minutes per linked task by subject) with `Work type` select (`Learning`, `Practicing`, `Revising`).
- **Series:** `Current estimate` (`--nb-purple`) vs `Actual duration` (`--nb-green`).

### E. Revision Tab Charts (Web)

*(Android renders a `Revision Outcomes` KPI card — Forgot / Struggled / Confident — plus interactive `Due now` list.)*

#### 28. Revision Rounds
- **Type:** Horizontal grouped `BarChart` (`nb-wide`, `0–100%`) with checkbox toggle `Use independently ready scope as denominator`.
- **Series:** `Independent` (`--nb-green`), `Revision round 1` (`--nb-purple`), `Round 2` (`--nb-blue`), `Round 3` (`--nb-amber`).

#### 29. Classroom Readiness
- **Type:** Horizontal grouped `BarChart` per subject (`-2` to `+10` day class window) + Journey jump links.
- **Series:** `Ready` (`--nb-green`), `Missing readiness` (`--nb-amber`), `Unverified or open research` (`--nb-purple`).

#### 30. Recall Outcome History
- **Type:** Stacked `BarChart` (attempts/week) — `Confident` (`--nb-green`), `Struggled` (`--nb-amber`), `Forgot` (`--nb-red`).

#### 31. Upcoming Revision Work
- **Type:** `BarChart` (next `21` days, estimated review minutes) — `Review workload` (`--nb-purple`).

#### 32. Revision Velocity
- **Type:** `BarChart` (weighted successful rounds/week) — `Confident review weight` (`--nb-green`).

### F. Papers Tab Charts (Web)

#### 33. Recorded Paper Scores
- **Type:** `BarChart` (`0–100%` of maximum marks), one colored bar series per subject (`amber`, `blue`, `green`, `purple`). Paired with `Marks pending` & `Corrections complete` KPIs, `Correction history`, and `Retest outcomes`.

### G. Standard / Non-Pilot Progress Charts (`src/charts.tsx`)

#### 34. `FocusChart`
- Recharts `BarChart` (`height: 157px`, `maxBarSize: 32`, top radius `[4, 4, 0, 0]`, fill `--accent`, `minY = 0`, `maxY >= 60m`) for `7` or `30` days.

#### 35. `AssessmentChart`
- Recharts `LineChart` (`height: 157px`, `0–100%`, stroke `2px --accent`) plotted by `MM-DD`.

#### 36. Legacy Heatmap (`.heatmap` in `src/styles.css`)
- `12 × 7` CSS Grid (`aspect-ratio: 1.5`, `gap: 4px`, `radius: 3px`, base `--soft`).

### H. Inline Micro-Visualizations

| Micro-viz | Where | Visual Spec |
| --- | --- | --- |
| `.learningSquares` | Web Studies `.chapterMeta` | Inline grid of rounded `4px` rectangles (`20px` tall desktop, `13px` mobile); `Confident` filled `--pencil` + `pencil.svg`, `Practicing` `48%` tint, `Learning` dashed border. |
| `.plannerTimeTrack` | Web Planner Day | `23px`-tall horizontal strip with `25%` ticks; top `6px` row shows commitments (muted `50%`) & hatched planned blocks; bottom row shows solid actual & `0.55` opacity estimated blocks. |
| `.plannerRibbon` | Web Planner Week (Ribbon) | `82px`-tall horizontal bars; actual at `top: 15px` (`--planner-blue` wash), planned at `top: 47px` (`--subj-other` wash), dashed `.plannerRemaining` box. |
| `.journeyMini` | Web Journey footer | `120×38px` (`90px` mobile) SVG minimap showing nodes & active viewport frame. |
| `.todayStats .squares` | Web Today | `36px`-tall recessed enamel study-block tray (`--soft-deep` with `--well-inset`) containing `6px`-radius subject blocks. |
| `.progress` / `<progress>` | Global / Legacy | `4px` (`12px` pilot sage `#86a397`) rounded bar over `--soft` / `--border`. |

---

## Do's and Don'ts

### Do
- **Do** preserve the Field Press slate-indigo stationery (`#F8F9FF` light / `#0B0E14` dark) on Web and the warm cream paper (`#F9F6ED`) & fountain-pen ink (`#2D416B` / `#344C83`) identity on Android.
- **Do** use the platform-matched Subject Reporting Palette (`#F2B05E` / `#6898F8` / `#D186C5` / `#4CA888` on Web; `#E99C49` / `#E8D34F` / `#C68DBB` / `#91AB91` on Android) consistently across ledgers, dials, and charts.
- **Do** keep `tactile.css` and `focus-studio.css` loaded **after** all route CSS files in `src/main.tsx` (no lazy CSS imports inside route components).
- **Do** distinguish **evidence** (solid borders/strokes) from **intentions/targets** (dashed borders/strokes) and **projections** (dotted strokes) everywhere.
- **Do** pair every color status cue with text labels, icons, or stroke patterns — never rely on color alone.
- **Do** keep `font-variant-numeric: tabular-nums` / `FontFeature.tabularFigures()` on every timer, KPI, axis tick, table number, and mark.
- **Do** expose keyboard/touch-accessible disclosure tables (`Chart data` / `Exact values by time`) beneath every Web chart, and crosshair inspection banners on every Android chart.
- **Do** wrap Web & Android charts strictly flat (no perspective 3D distortion); keep 3D dial styling exclusively on Focus Studio (`focus-studio.css`) and Android's Focus Timer focal ring.
- **Do** honor `prefers-reduced-motion`, `@media (forced-colors: active)`, and Sinhala Unicode fallback fonts (`Noto Sans Sinhala`).
- **Do** keep `src/journey-*.txt` and `apps/android/assets/curriculum/journey-*.txt` byte-for-byte identical, and keep all fonts self-hosted/offline-safe.
- **Do** use `showManagedDialog` + `safePop` on Android dialogs so text controllers outlive exit transitions.

### Don't
- **Don't** introduce generic SaaS neon purples, pure `#000000` page canvases, harsh drop shadows, or heavy glassmorphism outside mobile docks and Android's top/bottom bars.
- **Don't** fabricate study records, attendance, marks, mastery, or baseline history to populate empty charts — render calm empty states instead.
- **Don't** nag learners about **school absences** (keep school coverage visible, never trigger recovery guilt).
- **Don't** split `Pure Mathematics` and `Applied Mathematics` into separate subject colors on reporting charts (`Combined Mathematics` shares one reporting color).
- **Don't** re-enable Recharts animations (`isAnimationActive={false}` stays off for instant rendering).
- **Don't** add `Overview` or `Recovery` tabs back onto Android Studies — keep mobile Studies lean (`Syllabus`, `Classes`).
- **Don't** put arbitrary border radii, un-tokenized colors, or external font CDNs into new screens.
- **Don't** stack floating pills on top of Studies' docked `.inkSelection` bulk action bar — keep the fixed 5-tab bottom dock clean (`bottom: calc(86px + env(safe-area-inset-bottom))` on mobile).
- **Don't** treat `UTC` or device local time as day boundaries — always use `Asia/Colombo` (`+05:30`).
