# Design system

This guide records the visual and interaction conventions present in the current source. It is intended to preserve StudyForge's personal study-journal identity as the product grows, not to imply that every screen has received a completed design or accessibility review. See [ACADEMIC_SYSTEM.md](ACADEMIC_SYSTEM.md) for academic behavior and [ARCHITECTURE.md](ARCHITECTURE.md) for application structure.

## Implemented foundations

`src/styles.css` defines the shared root tokens. The default palette is dark; `:root[data-theme="light"]` supplies the light values. Components should use the semantic tokens so text, surfaces, borders, fields and actions move together when the selected theme changes.

| Token | Dark | Light |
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

The bundled families imported by `src/main.tsx` are DM Sans Variable (body and controls), Space Grotesk Variable (headings and emphasis), IBM Plex Mono (selected numeric/utility text), Lora Variable (serif notebook details), and Caveat Variable (handwritten accents and the Planner title). Use the latter two as accents where the route already does, not as a replacement for readable body text.

The reporting palette in `src/pilot.ts` is Maths `#E99C49`, Chemistry `#C68DBB`, Physics `#E8D34F`, and Other `#91AB91`. These colors identify subject groups in charts and summaries; Combined Mathematics is a reporting group, not another subject identity.

## Route character

- **Notebook:** `notebook.css` gives the workspace a book-and-paper treatment: a binding/sidebar, paper-like surfaces, serif and handwritten display details, a compact signature area, and a monthly calendar with a separate daily breakdown. Workspace-specific light and dark values refine the global tokens.
- **Planner:** `planner.css` scopes a paper, fine grid, and grain texture to `.plannerExperience`. A handwritten heading and restrained blue/lavender annotations distinguish scheduling while keeping the existing task and timeline structure. The Planner has its own dark token overrides.
- **Journey:** `journey.css` stays within the shared ink/panel/accent system. Route colors distinguish subject navigation, while search, breadcrumbs, map/history tabs, details, and the selected-topic panel reveal curriculum context progressively.

## Controls and layout

Prefer existing native buttons, links, labels, inputs, selects, and disclosure elements. Keep selection state exposed with `aria-current` or `aria-pressed`; give icon-only controls an accessible name. Shared controls have visible `:focus-visible` outlines. Route styles also cover selected/focused map nodes, forced-colors cases, and reduced-motion preferences. Use progressive disclosure (`details`/`summary`) for secondary explanation or controls instead of crowding the primary view.

Responsive CSS is present: shared navigation and content adapt around 1050px and 760px, Journey changes layout at 720px, and Planner has 1080px, 760px, and 390px adjustments. Notebook has several route-specific breakpoints. These rules describe implementation, not verified device coverage; mobile layout and interaction still need dedicated review.

## Direction to preserve

Keep the product warm, authored, and recognizably a learner's notebook. Paper texture, modest handwriting, clear subject color, and useful personal details should support study without turning the interface into a generic SaaS dashboard. Keep the academic content itself calm and scannable: readable text first, decoration second; one clear primary action; secondary controls available when needed; and visible keyboard focus. This is a design direction, not a claim that all screens currently satisfy it in both themes or at every viewport.

## Verification limits

Dark and light theme values and responsive/accessibility rules are present in CSS, but broad dark-mode, screen-reader, forced-colors, and mobile release validation has not been completed. See [EXECUTION_LEDGER.md](EXECUTION_LEDGER.md) for current candidate verification status and remaining risks.

## Notebook Intelligence views

Notebook uses compact internal navigation, URL-backed filters, shared paper tokens and a handwriting accent for analytical panels. Related charts form two columns on desktop and stack at narrower widths. Recharts animations are disabled. Legends toggle series and disclosure tables expose exact chart values to keyboard and touch users. Overlapping coverage uses separate tracks or grouped bars. Stacks represent disjoint time or work categories. The Journal retains the established study-square print layout.
