---
name: StudyForge (Trululu)
designSystem: Doodle Sketch Practical Notebook
version: 3.0.0
platforms:
  - web (React + TypeScript + Recharts + Tailwind v4 CSS)
  - android (Flutter + Material 3 + CustomPainter)
timezone: Asia/Colombo (+05:30)
defaultTheme:
  webPilot: light
  webStandard: dark
  android: system
colors:
  light:
    bg: "#F9F6ED"
    sidebar: "#F3EFE5"
    panel: "#FFFDF6"
    soft: "#F0EADD"
    field: "#FCF9F5"
    border: "#DEDBD2"
    outlineVariant: "#E6E2D8"
    text: "#2D416B"
    muted: "#566276"
    dim: "#667085"
    accent: "#344C83"
    accentInk: "#FFFFFF"
    accentSoft: "#E4EAF1"
    violet: "#6646AA"
    violetSoft: "#EEE6FA"
    plannerPaper: "#FCF9F5"
    plannerLavender: "#E9EAFA"
    plannerNote: "#FFF6DF"
    successWeb: "#2E7D52"
    successAndroid: "#72A984"
    warningWeb: "#B06F24"
    warningAndroid: "#D8A15D"
    danger: "#A72D2D"
    highlighter: "#E8D34F"
    nowLine: "#DC2626"
    pending: "#875010"
    covered: "#28632C"
    flag: "#924702"
    errorInk: "#A32B2B"
  dark:
    bg: "#181F2B"
    sidebar: "#1C2431"
    panel: "#222B39"
    soft: "#293343"
    field: "#1C2431"
    border: "#394354"
    outlineVariant: "#2E3746"
    text: "#E7E1D6"
    muted: "#B8C5DA"
    dim: "#9AAAC4"
    accent: "#B8C5DA"
    accentInk: "#181F2B"
    accentSoft: "#344052"
    violet: "#C6B4F5"
    violetSoft: "#302D45"
    plannerPaper: "#1D2533"
    plannerLavender: "#2C3148"
    plannerNote: "#332F22"
    success: "#72A984"
    warning: "#D8A15D"
    dangerWeb: "#F08A8A"
    dangerAndroid: "#E06C6C"
    highlighter: "#E8D34F99"
    nowLine: "#DC2626"
    pending: "#FFC075"
    covered: "#A2DDA3"
    flag: "#FFB350"
    errorInk: "#FFAAAA"
  subjects:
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
    notebookGreen: "#72A984"
    notebookPurple: "#A18AC2"
    notebookAmber: "#D8A15D"
    outcomeForgotBg: "#EB6050"
    outcomeStruggledBg: "#F3AE26"
    outcomeConfidentBg: "#59B46D"
typography:
  display: "Lora Variable"
  displayStyle: "italic"
  displayWeight: 600
  body: "DM Sans Variable"
  bodyFallback: "Noto Sans Sinhala"
  structuralHeading: "Space Grotesk Variable"
  mono: "IBM Plex Mono"
  handwriting: "Caveat Variable"
  tabularFigures: true
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pageMarginAndroid: "16px"
  gridStepWeb: "15px"
  gridStepAndroid: "18px"
  gridStepBinding: "19px"
  gridStepSheet: "20px"
rounded:
  squareMicro: "2px"
  squareDefault: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  pill: "999px"
motion:
  inkRevealMs: 130
  weekCircleMs: 180
  crosshairBarMs: 180
  progressFillMs: 350
  androidProgressBarMs: 520
  stackedAreaRevealMs: 580
  multiLineRevealMs: 620
  livePulseMs: 1600
  focusAmbientMs: 4200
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
- **Metaphor:** A warm, practical, ruled-and-gridded **cream paper study notebook** written in fountain-pen blue-slate ink, accented with yellow highlighter strokes, masking tape strips, subtle fractal paper grain, and ballpoint-pen Flork doodle illustrations.
- **Emotional tone:** Calm, tactile, encouraging, unhurried, and evidence-first — intentionally rejecting cold SaaS chrome, neon gradients, and guilt-driven gamification.
- **Two Web profiles, one shared palette:**
  - **`nadula` (Trululu pilot profile, `[data-workspace="nadula"]`):** Defaults to **light** theme, uses the sticky graph-paper `Binding` sidebar, Lora italic serif & Caveat handwritten accents, `Planner`, `NotebookIntelligence` at `/progress`, and personal routine defaults.
  - **`hesara` (standard StudyForge profile):** Defaults to **dark** slate theme (`#181F2B`), uses the collapsible `.sidebar` + `.topbar` breadcrumb shell, Space Grotesk headings, and the streamlined `Analytics` / `Records` progress views — sharing the exact same warm cream/slate token palette.
- **Android companion (`trululu_studyforge`):** Implements the Stitch **"Doodle Sketch Practical Notebook"** system in Material 3 with a fixed 5-tab frosted bottom bar, graph-paper canvas, layered paper-depth cards, flat custom-painted charts, and a 3D-styled focal Focus Timer dial.

---

## Colors

All colors support light and dark mode. Web declares `<meta name="color-scheme" content="light dark">`, `color-scheme` on `:root`, `accent-color: var(--accent)`, `scrollbar-color`, `@media (forced-colors: active)`, and `color-mix(in oklab, ...)` / `color-mix(in srgb, ...)`. Browser chrome uses `<meta name="theme-color" content="#f9f6ed">` (light) and `#181f2b` (dark).

### 1. Shared Subject Reporting Palette (Web + Android Identical)

Defined in `src/pilot.ts` (`palette`) and `apps/android/lib/theme/trululu_theme.dart` (`TrululuColors`).

| Group | Hex | Usage |
| --- | --- | --- |
| Mathematics (`Pure` + `Applied` / `Combined Maths`) | `#E99C49` | Warm ochre/amber. Pure and Applied share one reporting color and combined total in journals & square ledgers. |
| Physics | `#E8D34F` | Warm butter-yellow. Doubles as the Trululu **highlighter** underline accent. |
| Chemistry | `#C68DBB` | Dusty mauve/lavender. |
| Other / Temporary (`AI Olympiad` when shown) | `#91AB91` | Muted sage green. |

### 2. Core Surface, Ink & Semantic Tokens — Web (`src/styles.css`, `src/notebook.css`)

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--bg` | `#f9f6ed` | `#181f2b` | Primary cream paper / night slate canvas |
| `--sidebar` | `#f3efe5` | `#1c2431` | Desktop sidebar & topbar background |
| `--panel` | `#fffdf6` | `#222b39` | Cards, dialogs, popovers, mobile bottom nav |
| `--soft` | `#f0eadd` | `#293343` | Hover wells, progress tracks, muted badges |
| `--field` | `#fcf9f5` | `#1c2431` | Form inputs, selects, textareas |
| `--border` | `#dedbd2` | `#394354` | Hairlines, dividers, card outlines |
| `--text` | `#2d416b` | `#e7e1d6` | Primary fountain-pen ink / warm paper text |
| `--muted` | `#566276` | `#b8c5da` | Secondary labels, axis ticks, helper text |
| `--dim` | `#667085` | `#9aaac4` | Tertiary metadata, placeholders, footers |
| `--accent` | `#344c83` | `#b8c5da` | Primary CTA fills, active tabs, focus rings, key chart curves |
| `--accent-ink` | `#ffffff` | `#181f2b` | Text/icons rendered on `--accent` |
| `--accent-soft` | `#e4eaf1` | `#344052` | Active nav wash, icon tiles, pressed segments |
| `--violet` | `#6646aa` | `#c6b4f5` | Active NotebookIntelligence tab text, chart links |
| `--violet-soft` | `#eee6fa` | `#302d45` | Active NotebookIntelligence tab fill, alternating KPI cards |
| `--success` | `#2e7d52` | `#72a984` | Target hit, on-pace, running timer dot |
| `--warning` | `#b06f24` | `#d8a15d` | Caution, paused timer dot, behind-target |
| `--danger` | `#a72d2d` | `#f08a8a` | Errors, missed classes, behind pace, deadline marker |
| `--highlighter` | `#e8d34f` | `#e8d34f99` | Underlines, marker highlights |

**Pilot workspace derived tokens (`:root:has([data-workspace])` in `src/notebook.css`):**

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--sheet` | `color-mix(in srgb, var(--panel) 58%, transparent)` | same | Translucent paper sheets (`atlas`, `inkTable`, `binding`) |
| `--wash` | `var(--accent-soft)` | same | Hover/active row wash |
| `--edge` | `color-mix(in srgb, var(--text) 58%, var(--panel))` | same | Crisp ink borders on inputs/controls |
| `--faint` | `1px solid color-mix(in srgb, var(--text) 16%, transparent)` | same | Table row separators |
| `--rule` | `1px solid color-mix(in srgb, var(--text) 27%, transparent)` | same | Section dividers, masthead rules |
| `--thin-grid` | `#a6926a0e` | `#919bb60b` | 15px background graph-paper lines |
| `--pending` | `#875010` | `#ffc075` | Sync-pending dot on Academic Ink marks |
| `--covered` | `#28632c` | `#a2dda3` | Covered / caught-up / confident checkmarks |
| `--flag` | `#924702` | `#ffb350` | Practicing / flagged status icons |
| `--error` | `#a32b2b` | `#ffaaaa` | Missed lesson icons |

**A/L context colors (`.app` in `src/styles.css`):**
- Light: `--sf-school-color: #134b7d`, `--sf-class-color: #5d3380`, `--sf-personal-color: #17583d`, `--sf-exam-color: #75510d`, `--sf-overdue-color: #9b2833`
- Dark: `--sf-school-color: #9dcaff`, `--sf-class-color: #d6b9ff`, `--sf-personal-color: #91ecc0`, `--sf-exam-color: #ffd48c`, `--sf-overdue-color: #ffabab`

**Planner derived tokens (`.plannerExperience` in `src/planner.css`):**
- `--planner-lavender`: `color-mix(in oklab, var(--accent-soft) 72%, var(--panel))`
- `--planner-note`: `color-mix(in oklab, #fff6df 90%, var(--panel))` (light) / `color-mix(in oklab, #332f22 88%, var(--panel))` (dark)
- `--planner-grid-line`: `color-mix(in oklab, var(--text) 7%, transparent)`
- `.plannerNowLine`: `#dc2626` (2px horizontal line + 8px left circle dot)
- Active switcher pill border: `#283876` with `--planner-blue` fill & `#fff` ink

**Academic Ink Outcomes tint (`.outcomes` in `src/studies.css`):**
- Forgot button: `color-mix(in srgb, #eb6050 14%, var(--sheet))`
- Struggled button: `color-mix(in srgb, #f3ae26 18%, var(--sheet))`
- Confident button: `color-mix(in srgb, #59b46d 18%, var(--sheet))`

**NotebookIntelligence chart aliases (`src/notebook-intelligence.css`):**
- `--nb-green`: `var(--success, #72a984)`
- `--nb-purple`: `#a18ac2`
- `--nb-blue`: `var(--accent, #344c83)`
- `--nb-amber`: `#d8a15d`
- `--nb-red`: `var(--danger, #a72d2d)`

**Legacy non-pilot hero banner (`src/styles.css` `.hero`):**
- Forest slate card `#10231b`, border `#294538`, text `#eef9f0`, muted `#b8cebf`, eyebrow `#a5e9bf`, primary CTA `#85e6b1` with `#10261a` text, overlaid on `/forge.webp` with horizontal gradient fade from `#11251c`.

**Print palette (`@media print` in `src/notebook.css`):**
- Forces `color-scheme: light`, `--text: #1a2941`, `--muted: #24395b`, `--bg: white`, `--border: #888`, `print-color-adjust: exact`.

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

All Web fonts are **self-hosted** via `@fontsource*` in `src/main.tsx` (zero external font CDN requests; fully offline-safe). Android loads matching families via `google_fonts`. Sinhala Unicode characters fall back seamlessly via `"Noto Sans Sinhala"`.

| Role | Font Family | Web Usage | Android (`TrululuTypography`) |
| --- | --- | --- | --- |
| **Display** | `Lora Variable` | Italic `600`, `-0.035em` tracking, `line-height: 1.18`. Masthead `h1` (`clamp(26px, 3vw, 36px)` pilot / `clamp(32px, 3.5vw, 50px)` base), `scriptBrand` (`31px`), `dialog h2` (`22–24px`), `sf-clock` (`clamp(32px, 6.3vw, 74px)`), `studies` tabs (`16–17px`), `journeyNode` (`0.9rem`), loading gate (`1.5rem italic`). | `display()`: Lora italic `600`, `28px` (or `36px` variant), tracking `-0.035 * size`, line-height `34/28` (`42/36` for ≥32). |
| **Handwriting Accent** | `Caveat Variable` | Used sparingly for warmth: `nb-panel h2` (`680` weight inside `[data-workspace]`), `plannerHeading` (`clamp(38px, 4vw, 54px)` underlined `#e8d34f`), `plannerDateNav > b` (`20px`), `highlight p` (`20px`), `monthTitle` (`25px`, rotated `-3deg`), `tape` (`22px`, rotated `-4deg`), `binding em` (`21px`, rotated `-4deg`), `mast em` (`18–23px`). | Not bundled; Lora italic carries display warmth on mobile. |
| **Structural Headings (non-pilot Web)** | `Space Grotesk Variable` | Standard `h1`, `h2`, `strong` outside `[data-workspace]`. Page headers `clamp(28px, 3.1vw, 43px)`, tracking `-0.045em`, weight `700`. | Uses `DM Sans` (`headlineLg`, `headlineMd`, `titleMd`). |
| **UI & Body** | `DM Sans Variable` | Base `15px` (`0.9375rem`), `line-height: 1.5`, antialiased; `14px` in compact `.content` and mobile (`<=760px`). Fallback: `"Noto Sans Sinhala", sans-serif`. | `headlineLg` (24/30, w600, -0.6), `headlineMd` (18/24, w600, -0.27), `titleMd` (15/21, w600), `bodyMd` (14/21, w400), `labelLg` (14/18, w500, +0.14), `labelSm` (12/16, w500, +0.24). |
| **Numeric / Meta** | `IBM Plex Mono` | Latin `500` weight. `font-variant-numeric: tabular-nums` enforced globally on `.mono`, `time`, `[data-tabular]`, `[data-workspace]`, KPI values, timers, chart ticks (`11px`), eyebrows (`10px`, uppercase, `0.1em` tracking), live badges (`0.7rem`, `0.06em` tracking). | `monoLg` (24/30 or 36/42, w500, -0.48/-0.8, `tabularFigures`), `monoSm` (12/16, w500, `tabularFigures`). |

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
  - **Desktop (`>760px`):** CSS Grid `196px minmax(0, 1fr)` with sticky left `Binding` sidebar (`height: 100dvh`, `19px` grid background, right `--rule`). Contains: `Trululu ♡` wordmark + hand-drawn underline SVG, 5 `NavLink` items (`Today`, `Studies`, `Focus`, `Planner`, `Notebook`) with live green `.navTimerDot` on `Focus`, full-width `Start studying` / live ticking `Resume · HH:MM:SS` `.inkButton` (hidden when already on `/timer`), bottom `Settings` signature card (`N` circular amber-tinted badge `#e99c4945`), `MarkFeedback` queue badge, and tilted handwritten motto *"One square at a time. ♡"*.
  - **Mobile (`<=760px`):** `Binding` collapses to a thin wrapped top strip (`Trululu ♡`, compact action, `Settings` icon) while `nav` becomes a **fixed 5-tab bottom bar** (`z-index: 30`, `var(--panel)`, `border-top: var(--rule)`, bottom safe-area inset padding `env(safe-area-inset-bottom)`). Main content gets `padding-bottom: calc(92px + env(safe-area-inset-bottom))`.
  - **Content max-width:** `1440px`, horizontal padding `clamp(18px, 2.2vw, 32px)`.
- **Web — Standard (`hesara`):**
  - Fixed collapsible left `.sidebar` (`238px` expanded / `72px` collapsed / `205px` at `<=1050px` / off-canvas drawer `232px` at `<=760px`).
  - Sticky `.topbar` (`59px` high) with hamburger (mobile), expand toggle (collapsed), breadcrumbs (`Workspace / Page`), and pill `.connection` sync status link.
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
| `<=760px` | Global Web | Pilot switches to 5-tab fixed bottom nav; Standard sidebar becomes slide-over drawer. `plannerWeekView` stacks 7 days vertically; `inkSelection` docks above bottom nav (`calc(74px + env(safe-area-inset-bottom))`). `sf-clock` shrinks to `30px` (`clamp(32px, 10vw, 52px)`). |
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
   - Sign-In (Web): `20px × 20px` grid (`6%` ink alpha).
   - Pilot Workspace (Web): `grain.svg` (`165px` fractal noise at `0.085` alpha) + `15px × 15px` `--thin-grid`.
   - Binding sidebar: `19px × 19px` subtle rule grid.
   - Planner canvas (Web): `grain.svg` (`165px`) + `19px × 19px` grid (`18px` inside nested `.plannerPaper` cards).
   - Academic Journey canvas (Web): `15px × 15px` grid.
   - Android screens: `NotebookGridBackground` (`CustomPaint` `18px` grid using `c.gridLine`).
   - Chalk/pencil grain texture (`src/pencil.svg`, `110×65` SVG turbulence + diagonal white strokes at `22%` alpha): applied at `25%` opacity over `.pencilTabs`, `.tape`, and `Confident` `.learningSquares`.
2. **Flat-to-subtle paper shadows:**
   - **Web `signin-card`:** `0 2px 0 border/60%, 0 14px 36px text/7%`.
   - **Web `nb-panel`:** `grain.svg` overlay + crisp `0 2px 0 border/46%` bottom paper edge.
   - **Web `nextSheet`:** `3px 4px 0 #88755818` offset sketch shadow.
   - **Web `plannerPaper`:** `1px 3px 8px #16264b12`.
   - **Web `inkPopup`:** `0 8px 24px #101d3830`.
   - **Web `inkSelection` docked bar:** `0 3px 18px #172b4a26`.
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
| Study squares (`StudySquare`, `DashedSquare`, ledger cells) | `2px` (dense/mobile) or `4px` (default) |
| Legacy heatmap cells / small chips | `3px`–`4px` |
| Standard inputs, buttons, select popups, `inkSelect` | `8px` (`radiusSm`) |
| `PaperCard` / `DashedPaperCard` / `nb-pace-kpi` / `nb-stat` / `nb-panel` | `12px`–`16px` (`radiusMd`–`radiusLg`) |
| `signin-card` / `plannerExperience` / `nb-nav` | `16px`–`18px` |
| Android chart containers / Planner week strip highlights | `20px` (`radiusXl`) |
| Pills, live badges, status chips, progress tracks, `nb-load-bar`, switcher | `999px` (full stadium/pill) |
| Date badges (`PlannerWeekStrip`), `nb-live-dot`, `navTimerDot`, `SubjectDot`, Web `sf-clock` | `50%` circle |
| **Hand-drawn organic asymmetric radii:** | |
| — `nextSheet` (base notebook) | `8px 14px 7px 11px` |
| — `plannerPaper`, `plannerAttention`, `plannerWeekView > article` | `13px 15px 12px 15px` |
| — Planner `.highlight` agenda block | `12px 14px 11px 14px` |
| — `journeyNode` concept cards | `16px 13px 18px 14px` |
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
| Web `nb-pace-progress` bar fill | `350ms ease` | Width interpolation. |
| Android Catch-up progress bar | `520ms easeOutCubic` | `TweenAnimationBuilder<double>` fill on load. |
| Android `StackedAreaAnalyticsChart` reveal | `580ms easeOutCubic` | Horizontal clip reveal; replays when timeframe length changes. |
| Android `MultiLineAnalyticsChart` reveal | `620ms easeOutCubic` | Stroke reveal; replays when timeframe length or chart title changes. |
| Live pulsing badge (`nbPulse` / `_LivePulseBadge`) | `1600ms ease-in-out ∞` | Web: opacity `1 → 0.35 → 1`. Android: expanding radial ring (`6px → 12px`, alpha fading) when an active timer is running (`STUDYING`), static dot when idle (`LIVE`). |
| Android Focus Timer ambient breathing & overtime | `4200ms ∞` | Gentle perspective breathing, orbiting bead, and **bonus overtime animation**: crossing the planned focus goal blooms a shimmering gold-emerald bonus ring with gently rising sparkles while continuing to record real elapsed seconds. |
| Button press feedback (Web pilot) | Immediate | `:active { opacity: 0.78 }`. |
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

- **Web `Masthead` (`src/notebook-ui.tsx`):** Left column (`kicker` uppercase, Lora italic `h1`, Caveat `em` note); right inline SVG (`viewBox="0 0 270 106"`, stroke `1.65`, round caps/joins, `currentColor`) with 5 variants:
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
  - Web: `.panel`, `.nb-panel` (`grain.svg`, `16px` radius), `.nextSheet` (grid background, organic radius, marker bar + tape accent on base notebook, streamlined clean version inside `[data-workspace="nadula"]`).
  - Android: `PaperCard` (solid outline + soft dual shadow), `DashedPaperCard` (`_DashedRoundedRectPainter`, dash `5`, gap `4`, stroke `1.2`).
- **Study Squares & Dots:**
  - Android: `StudySquare` (`1px` ink border, optional tooltip), `DashedSquare` (remaining daily target slot, dash `3`, gap `2.5`), `SubjectDot` (circle, optional outline).
  - Web: `.squares` flexbox strip with CSS linear-gradient `--cell` dividers; `.todayStats .squares` uses `29px` height with crisp `var(--bg)` 2px separators.
- **Highlighter Title (Android):** `HighlighterTitle` draws a `7px` rounded `c.highlighter` bar behind the baseline of a Lora italic title.
- **Sync Status Badge:**
  - Android: `SyncBadge` stadium pill (`surfaceContainerLow`, `outline`, `8px` status dot + `labelSm`: `Synced`, `Offline cache`, `Local only`, `Syncing`).
  - Web: `.connection` pill (standard topbar) and inline status messages (pilot).
- **Custom Select, Menu & Popover (Web Studies `src/studies.css`):**
  - `inkSelect` — full-width bordered trigger button with trailing chevron; opens native `popover`-backed `.inkPopup` (`position: fixed`, `shadow 0 8px 24px #101d3830`).
  - `inkPopup` — keyboard-navigable `[role="option"]` (check column + label) and `[role="menuitem"]` rows; active item highlighted with `--wash`.
  - `inkPair` — split table cell grid (`minmax(0, 1fr) 24px`, `28px` on coarse pointers): left click performs primary quick-toggle, right chevron opens contextual `inkMenu` with `.inkMenuTitle` header and full status options.
- **Docked Bulk Selection Bar (`.inkSelection`):** Fixed bottom pill bar (`left: calc(50% + 98px)` desktop, centered above bottom nav on mobile) holding multi-topic actions; adds `padding-bottom: 112px` (`204px` mobile) to `.studies` so rows are never obscured.
- **Badges & Pills:**
  - `.nb-live-chip`: pill with `7px` `.nb-live-dot` — red when idle (`LIVE`), green when timer running (`STUDYING`).
  - `.nb-status-pill`: `[data-tone="good" | "warn"]` tinted pill.
  - `.nb-pace-pill`: interactive legend toggle pill (`aria-pressed="false"` dims to `0.45` with line-through).
  - `.tape`: rotated masking-tape unit/term label with `pencil.svg` grain and jagged polygon `clip-path`.
- **Safe Dialogs & Bottom Sheets:**
  - Web: Native `<dialog class="dialog sf-dialog">` (`max-width: 540px` / `720px` academic, `max-height: 90dvh`, `::backdrop { background: #000a }`, sticky header). Lesson popover sheet (`.inkLessonSheet`): `340px` wide with soft `#172b4a22` backdrop.
  - Android: `showManagedDialog` (`ManagedDialogScope` disposes `TextEditingController`s strictly *after* exit transition finishes) + `safePop` guard against double-pop red screens. Modal bottom sheets use `showDragHandle: true`, `useSafeArea: true`.

---

## Screen-by-Screen Specification

### 1. Loading Gate & Error Boundary
- **Web Loading Gate (`.gate`):** Centered `100dvh` cream/slate canvas displaying Lora italic `600 1.5rem` status text.
- **Web `AppErrorBoundary`:** Clean `520px`-max recovery card (`Something went wrong`, error message, reassurance that cloud records remain intact, `Reload StudyForge` button).

### 2. Sign In
- **Web (`src/workspace.tsx` + `src/styles.css`):** `20px` graph-paper full-height canvas (`.signin-shell`), centered `.signin-card` (`16px` radius, dual paper shadow), username/password form (`.sign-in-form`), inline error alert.
- **Android (`apps/android/lib/screens/sign_in_screen.dart`):** `NotebookGridBackground`, centered `PaperCard` (`maxWidth: 384`, `24px` padding). Header row with `Trululu ♡` + `A/L 2028 study notebook` + waving Flork (`64×64`). Conditional error banner (`error` border), Username field (`nadula or hesara`), Password field with show/hide eye icon, `48px` primary `FilledButton` (cloud sign-in) and local-only offline workspace entry button (initializes 4 canonical subjects with zero fabricated records).

### 3. Today (Home)
- **Web Pilot (`src/pilot-today.tsx` + `src/today.tsx`):**
  - Masthead: `Good morning/afternoon/evening, Nadu.` + Colombo full date kicker + `cake` doodle + *"Another little page in your story."*.
  - `Open Academic Journey` underlined shortcut link.
  - Left column:
    - `nextSheet` hero card (subject color `--marker` stripe, eyebrow `Next step` or `Rest day · optional study`, active timer recovery/finish/running state or top recommendation/planned task, duration estimate, `Start studying` CTA).
    - `todayStats`: 3-column `.metrics` strip (`Today`, `This week`, `Goal` with Lora italic labels & large serif numerals) + inline `29px`-tall `.squares` strip + `Legend`.
    - `.queue`: prioritized study items with checkboxes, subject marker chips, and inline action dropdowns.
    - `.priorities` collapsible `<details>` (Lora italic `19px` summary).
  - Right column (left `--rule` border on desktop): `#plan` agenda timeline (`.agendaLine` vertical rail with `11px` circular marker nodes and `.highlight` tinted blocks) + `#deadlines` upcoming exams & milestones.
- **Web Standard (`src/today.tsx`):** `.page-header`, `.hero` banner (when shown), 4-col `.stat-grid`, 2-col `.dashboard-grid`.
- **Android (`apps/android/lib/screens/today_screen.dart`):** `NotebookGridBackground` + `FrostedTopBar` (greeting + sync pill + Settings gear), active Focus card (if timer running), daily study squares & target summary, top suggested next step card with `sketch_flork_study.jpg`, collapsible `Pending` and `Attention` sections, review filter tabs (`due` / `overdue` / `today` / `upcoming`), inline `Enter marks` `ManagedDialog` for unmarked papers.

### 4. Studies / Syllabus & Results
- **Web Academic Ink (`src/academic.tsx`, `src/study-row.tsx`, `src/studies.css`):**
  - Header `.studyTitle`: Lora italic title + highlighted Caveat subtitle + `StudySketch` SVG.
  - 4 subject `.pencilTabs` (`Pure`, `Applied`, `Physics`, `Chemistry`) tinted with `--pencil` subject color + `pencil.svg` grain + active `Spark` SVG.
  - Sub-views bar (`.studiesViews`): `Syllabus` vs `Academic Journey` vs `Papers / Results`.
  - **Syllabus 3-col layout (`.studyPages`):**
    1. **Sticky `.atlas` sidebar:** `atlasToggle` on mobile, sticky `.atlasSearch` bar with live `[role="option"]` dropdown, `.atlasScopes` filter tabs (`All` / scope counts), collapsible `.chapters` `<details>` with mini `54×5px` progress bar & rotated `.tape` Term label, `Hills` SVG footer.
    2. **Main topic table:** `.chapterTitle` (Lora italic `h2` + overflow `inkMenu`), `.chapterMeta` (`.learningSquares` row with `Confident` chalk-grain fill / `Practicing` 48% wash / `Learning` dashed outline + 4-column `.counts` summary + sync-pending dot), `.examLine` scope selector (`inkSelect` + edit button), `.chapterActions` shortcut buttons, `.inkTable` (checkbox, topic title, `School`, `Tuition`, `Exam`, `Learning`, `Revision` columns — each cell uses `inkPair` quick toggle + contextual `inkMenu`), `.inkKey` icon legend, floating `.inkSelection` docked bar.
    3. **Sticky `.sideDetail` panel (≥1180px) or `.inlineDetail` expansion row:** Renders Topic Detail (see #5 below).
  - **Papers / Results view (`.results`):** Header + `.resultFilters` + border-left-colored `<article>` rows (title, subject chip, date, tabular score `%` / `Pending`, edit button) + `.paperForm` dialog (`output` pill preview).
- **Android Studies (`apps/android/lib/screens/studies_screen.dart`):**
  - Deliberately lean **2-tab mobile workspace**: **`Syllabus`** and **`Classes`** (no `Overview` or `Recovery` nagging tabs).
  - Subject selector pills with icons (`Pure`, `Applied`, `Physics`, `Chemistry`).
  - `Syllabus` tab: Progress summary + `Continue` shortcut at top, search + filter pills (`All`, `Exam`, `To revise`), expand/collapse all, exam scope editing mode, continuous **vertical hierarchy timeline** of units/topics with inline status cycling, undo coverage, multi-select bulk actions.
  - `Classes` tab: Filter (`All` / `school` / `tuition`), weekly timetable cards with `Asia/Colombo` notification check-in triggers, attendance history (school absences never trigger recovery nagging).

### 5. Topic Detail
- **Web (`.inkDetail` in `src/topic-detail.tsx`, `src/studies.css`):** Tilted masking-tape corner strip (`48×16px`, `19deg`), `border-left: 4px solid var(--pencil)` Lora italic `h2`, 3-column `.topicSnapshot` (`dl` grid for School / Tuition / Learning), `.inkStatus` `inkSelect`, `.nextReview` button, `.startAction` split primary CTA, `.outcomes` 3-up recall rating buttons (`Forgot` coral tint, `Struggled` amber tint, `Confident` green tint), `.presets` review schedule buttons, **lined notebook textarea** (`repeating-linear-gradient` `26px` ruling lines inside `.studyNotes`), autosave `.noteState`, collapsible `.linkedRecords` (sessions, reviews, mistakes, retests, assessments).
- **Android (`apps/android/lib/screens/topic_detail_screen.dart`):** Full pushed screen with learning status selector, school/tuition coverage history, inline notes editor + Markdown Add Note dialog, practice ref field, mistake logger (10 categories: `Conceptual`, `Calculation`, `Careless`, `Wrong method`, `Time management`, `Incomplete solution`, `Forgotten theory`, `Programming logic`, `Syntax`, `Other`), spaced review enrollment/outcome recording, Start Focus button.

### 6. Academic Journey (NIE A/L 2017 Curriculum Atlas)
- **Web (`src/academic-journey.tsx`, `src/journey-canvas.tsx`, `src/journey-detail.tsx`, `src/journey.css`):**
  - Header with subject route buttons (bordered in `--route` color), search box (`.journeySearch` with `320px` max dropdown `.journeySearchResults`), layer toggles (`Direct`, `Helpful`, `Cross-subject`, terrain).
  - **Interactive canvas (`.journeyCanvas`):** Toolbar (zoom/fit/reset), pannable/zoomable `clamp(330px, 52vh, 590px)` grid `.journeyViewport` (`cursor: grab/grabbing`), SVG `.journeyRoutes` layer (faint terrain contours, solid direct `.journeyEdge`, dashed `5 4` helpful edges, bold `3px` accent cross-subject edges), lane headers (`.journeyLane`), organic pill `.journeyNode` cards (`16px 13px 18px 14px`, tinted `12%` route color; `27%` + `2px` outline when pressed), compact label hiding at low zoom, footer with interactive **`120×38px` `.journeyMini` minimap SVG** (`90px` on mobile).
  - **Notebook panel (`.journeyNotebook`):** 2-col split (`0.43fr : 1fr`) — left `.journeyPositions` (prerequisites, dependents, source links), right `.journeyDetail` (readiness summary box, serif `.journeyFormula` box, tabbed context, inline `.journeyPlan` task drafter with date/minutes/checkboxes).
- **Android (`apps/android/lib/screens/journey_screen.dart`):** `NotebookGridBackground`, subject pills, search bar, zoom controls, filter toggles (`Direct`, `Helpful`, `Cross-subject`, `Missing only`), interactive concept graph canvas slice (5 nodes + prerequisite arrows), unit/history view toggle, detail card backed by the bundled off-isolate `JourneyCatalog` (exact mirror of `src/journey-*.txt`).

### 7. Focus Timer
- **Web (`src/focus.tsx`, `src/notebook.css`, `src/styles.css`):**
  - Setup mode (`[data-setup]`): Hides clock circle; shows 2×2 `.focusSubjects` grid (min-height `48px` buttons), single topic picker, mode segmented control (`Stopwatch`, `Countdown`, `Pomodoro`), purpose selector.
  - Active mode: Pilot renders `.sf-clock` circular dial (`1px` dashed inner outline at `-10px`, `aspect-ratio: 1`, `clamp(32px, 6.3vw, 74px)` serif tabular numerals). Standard renders giant `IBM Plex Mono` `.timer-display` (`clamp(36px, 9vw, 88px)`). Fullscreen-capable (`.timer-card:fullscreen`).
  - Recovery banner (`.recovery`): Offers reload/crash recovery and multi-tab Web Locks ownership prompt.
  - Frozen Finish Draft form: Preserves exact elapsed seconds while logging notes, topic completion, review outcome, or partial review.
- **Android (`apps/android/lib/screens/focus_timer_screen.dart`):**
  - Single unified screen for Ready, Running, Paused, Overtime, and Finish Draft.
  - Top context pills (`Subject ▾`, `Unit/Lesson ▾`, `Purpose ▾`) + tappable serif topic headline.
  - **3D extruded dashed focal dial** with `sketch_flork_focus.jpg`, gentle perspective breathing (`4.2s` cycle), orbiting bead.
  - **Overtime appreciation animation:** Passing the planned focus duration blooms a shimmering gold-emerald bonus ring with gently rising sparkles and bonus badge while saving every real extra second.
  - Modal bottom sheets for Subject (flags temporary subjects like `AI Olympiad`) and searchable Topic selection.
  - Finish Draft form: notes, `Mark caught up`, `Complete plan`, `Mark learned`, review outcome, learning status update, star rating.

### 8. Planner & Commitments
- **Web (`src/planner.tsx`, `src/planner.css`):**
  - Rounded paper shell (`.plannerExperience`, `18px` radius, `grain.svg` + `19px` grid).
  - Underlined Caveat heading (`.plannerHeading`, `38–54px`, `#e8d34f` `5px` underline).
  - `.plannerToolbar`: pill view switcher (`Day`, `Week`, `Month`, `Long-term`) + `.plannerDateNav` (prev/next rounded pills, Caveat date title, compact calendar picker) + `.plannerAddMenu` dropdown (`+` rounded pill).
  - **Day view (`.plannerDayLayout`):** Left `.plannerOverview` (`.plannerPaper` 7-day `.plannerWeekList` with mini `5px` progress bars + `.plannerAttention` card) · Right `.plannerMain` (`.plannerSummary` dashed lavender strip, `.plannerTimeRail` micro-bar, vertical `.agendaLine` feed with `.plannerActual` solid fill / `.plannerPlanned` translucent / `.plannerLive` `2px` dashed lavender / `.plannerResolved` `0.72` opacity + `#dc2626` **live red now line**, `.plannerWork` warm cream `#fff6df` card, `.pendingMarks` section, collapsible dashed `.plannerAvailability` panel).
  - **Week view (`.plannerWeekView`):** 7 equal vertical day cards (`outline: 2px solid` on selected day) with toggleable **Ribbon mode** (`.plannerRibbon` horizontal timeline bars + `.plannerRemaining` dashed window).
  - **Month & Long-term views:** 7-col `.dates.month` calendar grid + collapsible `.plannerMilestones` + explicit Replan preview dialog (transactional apply, up to 100 changes).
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
  - Each tab renders a 2-column `.nb-grid` of `grain.svg`-textured `.nb-panel` cards (full-width `.nb-wide` hero charts) — detailed chart-by-chart below.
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
- **Web (`src/notebook.tsx` — `Notebook`):** Horizontal graph-paper ledger rows (one row per day of month, `16px` tall). X-axis scale every `2h` (`(i * unit) % 120 === 0`). Colored segments for `Combined Maths` (`#E99C49`), `Chemistry` (`#C68DBB`), `Physics` (`#E8D34F`), `Other` (`#91AB91`). Controls: `Month` picker, `15 / 30 / 60 min` switcher, `Print month` (A4 landscape). Today row outlined `2px solid --accent`; future rows tinted `#8995a912`. Clicking any day link updates `?date=` and populates `.dayEvidence` breakdown (sessions, occurrence credits, reviews, assessments).
- **Android (`notebook_screen.dart`):** Vertical stacked columns of `StudySquare`s (`14px` when `≤7` high, `11px` when `≤12`, `9px` otherwise; `radius: 2px`) on `plannerPaper` `18px` grid inside a rounded border box. Horizontal scroll when `>7` days. Unit dropdown (`15m`, `30m`, `60m`). Tapping a day column tints it `plannerNote` with a `primary` border and refreshes the Evidence card below.

#### 2. Personal Stats KPI Strip
- **Web (`.nb-kpi-strip`, auto-fit `minmax(135px, 1fr)`) & Android (`PaperCard` `Wrap`):**
  1. **Streak:** Current all-time days (`Xd`) · detail `Best Yd`
  2. **Target hit:** `hit / eligible` non-rest days
  3. **Focus purity:** `%` timed focus (`seconds / (seconds + paused)`, excluding `Manual`)
  4. **Plan adherence:** `%` (`actual / planned` hours)

#### 3. Today's Pace & Projection (Hero Chart)
- **Web (`src/today-pace-chart.tsx` — Recharts `ComposedChart`, `height: 300px`):**
  - Header badges: pulsing `.nb-live-chip` (`STUDYING` green / `LIVE` red) + `.nb-status-pill` (`Target hit`, `On pace`, `Behind pace`, `Window ended`).
  - 4-card `.nb-pace-kpis` strip above chart: `So far` (with `5px` progress bar), `Projected finish` / `Daily target`, `Needed pace` (`Xm/h`), `Best (date)` + `Avg (Nd)`.
  - Series:
    - `Actual` — solid `3px` `--accent` `Area` with vertical linearGradient (`0.26 → 0.02` alpha) + `ReferenceDot` (`r=5.5`) at `Now`.
    - `Best X.Xh` — dashed (`6 4`) `2px` `#d97706` (invariant peak day `<= today`, latest breaks ties).
    - `Avg X.Xh` — dotted (`2 4`) `2px` `#0ea5e9` (completed active days only; excludes incomplete `today`).
    - `Current pace` — dotted (`2 4`) `2.5px` `#7c3aed` (linear projection to end of Colombo window).
    - `Needed pace` — dashed (`7 4`) `2.3px` `var(--nb-green)` (linear path to daily goal).
  - Reference lines: horizontal `Goal` (`var(--nb-green)`, dashed `6 4`, top-right label) + vertical `Now` (`var(--muted)`, dashed `3 3`, top label).
  - Interactive pill legend (`.nb-pace-pill`) toggles every series individually; custom `.nb-pace-tooltip` shows `HH:MM Colombo` + line swatches + `Xh Ym (X.XXh)`; collapsible `Exact values by time` table below.
  - Empty hint box (`.nb-pace-hint`) when `today` has `0h` logged and no live timer.
- **Android (`MultiLineAnalyticsChart`):** Same 5 series, colors, stroke styles (`solid`/`dashed`/`dotted`), `LIVE`/`STUDYING` pulsing badge, `Goal` horizontal reference line, vertical `Now` marker, tap/drag crosshair banner, followed by a compact `PaperCard` status pill + KPI wrap strip.

#### 4. Daily Study by Subject (Web)
- **Type:** Recharts stacked `BarChart` (`mode="stack"`, `maxBarSize: 28`, top radius `[3, 3, 0, 0]`).
- **Y-axis:** Credited independent hours.
- **Series:** `Pure Maths` (`--nb-amber`), `Applied Maths` (`--nb-blue`), `Physics` (`--nb-green`), `Chemistry` (`--nb-purple`) + conditional `AI Olympiad` (`#91AB91` only when hours > 0) + conditional `Unassigned / combined` (`--muted`). Clicking a bar selects that day in the Journal ledger.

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
| `.plannerRibbon` | Web Planner Week (Ribbon) | `82px`-tall horizontal bars; actual at `top: 15px` (blue wash), planned at `top: 47px` (sage `#91ab91` wash), dashed `.plannerRemaining` box. |
| `.journeyMini` | Web Journey footer | `120×38px` (`90px` mobile) SVG minimap showing nodes & active viewport frame. |
| `.todayStats .squares` | Web Today | `29px`-tall stacked color bar sliced with `2px` `--bg` gaps into `30m` square units. |
| `.progress` / `<progress>` | Global / Legacy | `4px` (`12px` pilot sage `#86a397`) rounded bar over `--soft` / `--border`. |

---

## Do's and Don'ts

### Do
- **Do** preserve the warm cream paper (`#F9F6ED`) & fountain-pen ink (`#2D416B` / `#344C83`) identity in light mode and calm slate (`#181F2B`) & warm paper text (`#E7E1D6`) in dark mode.
- **Do** use the exact Shared Subject Reporting Palette (`#E99C49` Maths, `#E8D34F` Physics, `#C68DBB` Chemistry, `#91AB91` Other) identically on Web and Android.
- **Do** distinguish **evidence** (solid borders/strokes) from **intentions/targets** (dashed borders/strokes) and **projections** (dotted strokes) everywhere.
- **Do** pair every color status cue with text labels, icons, or stroke patterns — never rely on color alone.
- **Do** keep `font-variant-numeric: tabular-nums` / `FontFeature.tabularFigures()` on every timer, KPI, axis tick, table number, and mark.
- **Do** expose keyboard/touch-accessible disclosure tables (`Chart data` / `Exact values by time`) beneath every Web chart, and crosshair inspection banners on every Android chart.
- **Do** wrap Web & Android charts strictly flat (no perspective 3D distortion); keep 3D styling exclusively on Android's Focus Timer focal ring.
- **Do** honor `prefers-reduced-motion`, `@media (forced-colors: active)`, and Sinhala Unicode fallback fonts (`Noto Sans Sinhala`).
- **Do** keep `src/journey-*.txt` and `apps/android/assets/curriculum/journey-*.txt` byte-for-byte identical, and keep all fonts self-hosted/offline-safe.
- **Do** use `showManagedDialog` + `safePop` on Android dialogs so text controllers outlive exit transitions.

### Don't
- **Don't** introduce generic SaaS neon purples, pure `#FFFFFF` or `#000000` page canvases, harsh drop shadows, or heavy glassmorphism outside Android's top/bottom bars.
- **Don't** fabricate study records, attendance, marks, mastery, or baseline history to populate empty charts — render calm empty states instead.
- **Don't** nag learners about **school absences** (keep school coverage visible, never trigger recovery guilt).
- **Don't** split `Pure Mathematics` and `Applied Mathematics` into separate subject colors on reporting charts (`Combined Mathematics` shares `#E99C49`).
- **Don't** re-enable Recharts animations (`isAnimationActive={false}` stays off for instant rendering).
- **Don't** add `Overview` or `Recovery` tabs back onto Android Studies — keep mobile Studies lean (`Syllabus`, `Classes`).
- **Don't** put arbitrary border radii, un-tokenized colors, or external font CDNs into new screens.
- **Don't** stack floating pills on top of Studies' docked `.inkSelection` bulk action bar — keep the fixed 5-tab bottom nav clean.
- **Don't** treat `UTC` or device local time as day boundaries — always use `Asia/Colombo` (`+05:30`).
