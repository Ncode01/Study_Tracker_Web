# Design System

StudyForge uses a tactile, personal study-notebook identity — readable content first, calm controls, graph-paper substrates, and subject colors shared across charts. Web implements the **Analog Tactical 3D Notebook / Field Press** theme (`src/tactile.css` + `src/focus-studio.css`, using Focus Studio as the tactile base reference), while Android implements the Stitch **"Doodle Sketch Practical Notebook"** theme (`apps/android/lib/theme/trululu_theme.dart`).

## Subject Reporting Palettes

`Combined Mathematics` (`Pure` + `Applied`) always shares one color and total across journals and square ledgers:

| Group | Web (`src/pilot.ts` / `tactile.css`) | Android (`TrululuColors`) | Notes |
| --- | --- | --- | --- |
| Mathematics (Pure + Applied) | `#F2B05E` | `#E99C49` | Combined Mathematics shares one color and total |
| Physics | `#6898F8` | `#E8D34F` | Also used as highlighter accent on Android |
| Chemistry | `#D186C5` | `#C68DBB` | |
| Other | `#4CA888` | `#91AB91` | |

## Web Tokens (`src/tactile.css` & `src/styles.css`)

Web uses the **Field Press / Analog Tactical 3D Notebook** palette globally across **Sign-In, loading gate, Today, Studies, Focus Studio, Planner, Notebook, and Settings** (`#F8F9FF` cool slate-indigo stationery light / `#0B0E14` deep night slate dark, `#525D8C` / `#BDC4EE` slate-indigo ink, `20px` minor / `100px` major graph-paper grid, and 3D keycap lips `--lip-card` / `--lip-key` / `--lip-primary` with recessed `--well-inset` trays).

**CSS Cascade Order (`src/main.tsx`):** `styles.css` → `notebook.css` → `planner.css` → `studies.css` → `journey.css` → `notebook-intelligence.css` → **`tactile.css`** → **`focus-studio.css`**. Importing all route stylesheets before `tactile.css` ensures lazy-loaded routes (`NotebookIntelligence`, `AcademicJourney`) never overwrite Field Press tokens or typography.

| Token | Light | Dark |
| --- | --- | --- |
| `--bg` | `#f8f9ff` | `#0b0e14` |
| `--sidebar` | `#f0f3fe` | `#0f141b` |
| `--panel` | `#ffffff` | `#141a22` |
| `--soft` / `--soft-deep` | `#e9eefa` / `#e3e8f5` | `#1a2029` / `#1f2631` |
| `--field` | `#f0f3fe` | `#0f141b` |
| `--border` / `--edge` | `#d3dae9` / `#abb2c0` | `#2a3342` / `#414854` |
| `--text` | `#2b333e` | `#dee6f5` |
| `--muted` | `#585f6c` | `#a4abb9` |
| `--dim` | `#667085` | `#7f899c` |
| `--accent` / `--accent-deep` | `#525d8c` / `#343f6d` | `#bdc4ee` / `#495174` |
| `--accent-ink` | `#faf8ff` | `#141926` |
| `--accent-soft` | `#e9eefa` | `#1f2634` |
| `--violet` / `--violet-soft` | `#525d8c` / `#e9eefa` | `#bdc4ee` / `#202536` |
| `--success` / `--success-bright` | `#006b63` / `#4ca888` | `#4ca888` / `#6bd0ac` |
| `--warning` / `--warning-bright` | `#984900` / `#f2b05e` | `#ffb689` / `#f2b05e` |
| `--danger` | `#c00815` | `#ff7165` |
| `--highlighter` | `#f6df78` | `rgba(246, 223, 120, 0.36)` |

Modern platform styling & tactile controls:
- `<meta name="color-scheme" content="light dark">`, `color-scheme` on `:root` (`:root[data-theme="dark"]` for dark), `accent-color`, `scrollbar-color` (with `@supports not` WebKit fallback), `@media (forced-colors: active)`, `color-mix(in oklab, ...)`, `text-wrap: balance`/`pretty`, `font-variant-numeric: tabular-nums`, and `dvh` viewport sizing.
- **Tactile `<select>` & `input[type="range"]`:** Native `<select>` controls preserve full accessibility and Playwright `.selectOption()` / `combobox` semantics while adopting Field Press keycap elevation (`appearance: none`, theme-aware `--select-chevron` SVG tokens, and `@supports (appearance: base-select)` picker theming). Range sliders use recessed groove tracks and 3D keycap thumbs.
- **Top-layer `<dialog>` & `[popover]` transitions:** Native `<dialog>` (`closedby` + pointer backdrop fallback when not busy) and `.inkPopup` `[popover]` elements animate cleanly via `@starting-style` and `transition-behavior: allow-discrete` wrapped in `@media (prefers-reduced-motion: no-preference)`.
- **Focus Studio base reference (`src/focus.tsx` + `src/focus-studio.css`):** Centered `520px` tactical stack with liquid-morphing mode switcher, 3-column context bar, dual-orbit 60-tick 3D chronometer dial with 3-layer liquid wave animations, Pomodoro break duration stepper, and frozen finish draft panel.

**Typography (self-hosted `@fontsource*` in `src/main.tsx`):** `Fraunces Variable` (`--serif`, pressed-ink display headings), `Bricolage Grotesque Variable` (`--sans`, UI/body with `Noto Sans Sinhala` fallback), `Space Mono` (`--mono`, tabular numeric/meta/labels), and `Caveat Variable` (`--hand`, sparing handwritten accents).

## Android Tokens (`apps/android/lib/theme/trululu_theme.dart`)

Extracted from the Stitch **"Doodle Sketch Practical Notebook"** design system:

| Token | Light | Dark |
| --- | --- | --- |
| `surface` | `#F9F6ED` | `#181F2B` |
| `onSurface` | `#2D416B` | `#E7E1D6` |
| `surfaceContainerLow` | `#FFFDF6` | `#222B39` |
| `surfaceContainer` | `#F3EFE5` | `#1C2431` |
| `surfaceContainerHigh` | `#F0EADD` | `#293343` |
| `onSurfaceVariant` | `#566276` | `#B8C5DA` |
| `primary` | `#344C83` | `#B8C5DA` |
| `outline` | `#DEDBD2` | `#394354` |
| `plannerPaper` | `#FCF9F5` | `#1D2533` |
| `plannerLavender` | `#E9EAFA` | `#2C3148` |
| `plannerNote` | `#FFF6DF` | `#332F22` |
| `success` | `#72A984` | `#72A984` |
| `warning` | `#D8A15D` | `#D8A15D` |
| `error` | `#A72D2D` | `#E06C6C` |

**Typography (`google_fonts`):** Lora (italic 600 display), DM Sans (UI/body), IBM Plex Mono (tabular numbers & meta).

**Chart & Surface Conventions:**
- **Layered paper depth:** `apps/android/lib/theme/paper_widgets.dart` gives cards subtle paper elevation without clutter.
- **Charts:** Clean **flat** styling in `apps/android/lib/theme/analytics_charts.dart` (no perspective 3D distortion) with tap/drag crosshair inspection. Web uses Recharts with animations disabled and accessible disclosure tables.
- **Focus Timer:** 3D-styled focal ring on Android (`focus_timer_screen.dart`).

## Accessibility & Layout Principles

- Use semantic controls (`button`, `label`, `details`/`summary`), visible `:focus-visible` outlines, and explicit `aria-current` / `aria-pressed` states on Web.
- Support reduced motion (`prefers-reduced-motion`) and Sinhala Unicode fallback fonts.
- Never rely on color alone for status (pair with labels/icons).
- Progressive disclosure keeps primary daily actions clear while tucking secondary settings behind collapsibles.

## Stitch Design References

- **v1 (9 core screens + doodle assets):** [`design/stitch/README.md`](../../design/stitch/README.md)
- **v2 / v3 (Studies icon-first mockups):** [`design/stitch-v2/`](../../design/stitch-v2/)
