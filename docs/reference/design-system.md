# Design System

StudyForge uses a warm, personal study-notebook identity — readable content first, calm controls, subtle paper texture, and subject colors shared across charts. Web and Android intentionally share the **subject reporting palette**, **font mood**, and **paper metaphor** while keeping platform-appropriate surface tokens.

## Shared Subject Reporting Palette

Used identically across Web (`src/pilot.ts`) and Android (`TrululuColors` in `trululu_theme.dart`):

| Group | Hex | Notes |
| --- | --- | --- |
| Mathematics (Pure + Applied) | `#E99C49` | Combined Mathematics shares one color and total |
| Physics | `#E8D34F` | Also used as highlighter accent on Android |
| Chemistry | `#C68DBB` | |
| Other | `#91AB91` | |

## Web Tokens (`src/styles.css`)

Web now uses the **same warm practical notebook palette as Android** globally across **Sign-In, loading gate, Today, Studies, Focus, Planner, Notebook, and Settings** (default light `#F9F6ED` cream paper + `#344C83` ink; dark `#181F2B` slate + `#E7E1D6` paper text). Route-specific CSS (`notebook.css`, `planner.css`, `studies.css`, `journey.css`, `notebook-intelligence.css`) builds on these shared tokens instead of overriding them with separate palettes.

| Token | Light | Dark |
| --- | --- | --- |
| `--bg` | `#f9f6ed` | `#181f2b` |
| `--sidebar` | `#f3efe5` | `#1c2431` |
| `--panel` | `#fffdf6` | `#222b39` |
| `--soft` | `#f0eadd` | `#293343` |
| `--field` | `#fcf9f5` | `#1c2431` |
| `--border` | `#dedbd2` | `#394354` |
| `--text` | `#2d416b` | `#e7e1d6` |
| `--muted` | `#566276` | `#b8c5da` |
| `--dim` | `#667085` | `#9aaac4` |
| `--accent` | `#344c83` | `#b8c5da` |
| `--accent-ink` | `#ffffff` | `#181f2b` |
| `--accent-soft` | `#e4eaf1` | `#344052` |
| `--violet` | `#6646aa` | `#c6b4f5` |
| `--violet-soft` | `#eee6fa` | `#302d45` |
| `--success` | `#2e7d52` | `#72a984` |
| `--warning` | `#b06f24` | `#d8a15d` |
| `--danger` | `#a72d2d` | `#f08a8a` |

Modern platform styling: `<meta name="color-scheme" content="light dark">`, `color-scheme` on `:root`, `accent-color`, `scrollbar-color` (with `@supports not` WebKit fallback), `@media (forced-colors: active)`, `color-mix(in oklab, ...)`, `text-wrap: balance`/`pretty`, `font-variant-numeric: tabular-nums`, and `dvh` viewport sizing.

**Typography (self-hosted `@fontsource*` in `src/main.tsx`):** Lora Variable (italic serif display headings across Notebook & cards), DM Sans Variable (UI/body), IBM Plex Mono (tabular numeric/meta), Space Grotesk Variable (structural accents), Caveat Variable (sparing handwritten highlights).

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
