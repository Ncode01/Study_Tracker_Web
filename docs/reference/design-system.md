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

Web defaults to **dark**; `:root[data-theme="light"]` supplies the light theme. Route-specific CSS refines paper treatments: `notebook.css`, `planner.css` (`.plannerExperience`), `studies.css`, `journey.css`, and `notebook-intelligence.css`.

| Token | Dark (Default) | Light |
| --- | --- | --- |
| `--bg` | `#101311` | `#f3f6f2` |
| `--sidebar` | `#121614` | `#eaf0e9` |
| `--panel` | `#171b19` | `#fff` |
| `--soft` | `#212824` | `#e7eee8` |
| `--field` | `#121613` | `#f8fbf8` |
| `--border` | `#29332d` | `#d5e1d7` |
| `--text` | `#edf3ee` | `#17291e` |
| `--muted` | `#9baaa0` | `#52675a` |
| `--dim` | `#829287` | `#5c7164` |
| `--accent` | `#85e6b1` | `#227749` |
| `--accent-ink` | `#10261a` | `#fff` |
| `--accent-soft` | `#20382b` | `#d9efe0` |
| `--violet` | `#c2adfa` | `#6646aa` |
| `--violet-soft` | `#302842` | `#eee6fa` |
| `--danger` | `#ffaaaa` | `#a72d2d` |

**Typography (self-hosted `@fontsource*` in `src/main.tsx`):** DM Sans Variable (body/controls), Space Grotesk Variable (headings/emphasis), IBM Plex Mono (tabular numeric/meta), Lora Variable (serif notebook details), Caveat Variable (sparing handwritten accents and Planner title).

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
