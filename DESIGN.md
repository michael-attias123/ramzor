# Design

The visual system of ramzor, recorded from the built app (`web/src/index.css` holds the tokens).

## Direction

- **Mode:** Operate. A teacher checks the week between lessons on a phone, and uploads files at home on a laptop. Standard web controls and navigation; the world lends only type, palette, density and one signature move.
- **Scene → theme:** a school corridor or staff room in daylight, so light is the default. Dark follows the OS for evenings at home.
- **World:** the school notebook. The shell is the deep blue of a notebook cover (`--shell`), the ground is cool paper tinted from that blue (`--page`), and the traffic light is the subject's own sign.
- **Signature move:** the week as a horizontal traffic light (`SignalTiles`). A dark housing (`--housing`) holds three lit lenses, each with the number of students in that status. Tapping a lens filters the list; the other lenses dim, as if only that light were on.

## Status language

Color is never the only signal: every status is a color, a word and a road-sign shape.

| Status | Shape | Word | Lens (solid) | Badge (calm) |
|---|---|---|---|---|
| red | octagon (stop sign) | אדום | `--red-lamp` / `--red-on-lamp` | `--red-tint` / `--red-text` |
| yellow | triangle (warning sign) | צהוב | `--yellow-lamp` / `--yellow-on-lamp` (dark text) | `--yellow-tint` / `--yellow-text` |
| green | circle | ירוק | `--green-lamp` / `--green-on-lamp` | `--green-tint` / `--green-text` |

The solid lens is used only in the housing, the red grid and status shapes. Lists use the calm badge, so a long list does not shout.

## Color tokens

Light / dark. Every text pair passes WCAG AA (body ≥ 4.5:1): the lowest is `--ink-3` on `--page` (light) and red text on its lamp in dark (4.96).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--page` | #f3f5f9 | #0e1522 | ground |
| `--surface` | #ffffff | #162032 | sections, list |
| `--sunk` | #e9edf4 | #1d293d | hover, empty grid cells |
| `--ink` / `--ink-2` / `--ink-3` | #142033 / #44516a / #5c687e | #eef2f8 / #b9c4d6 / #8a97ad | text levels |
| `--line` | #d9dfea | #2a3850 | borders, dividers |
| `--shell` | #173a66 | #10294a | header |
| `--action` | #1d4f8f | #8fb8f2 | primary buttons, links |
| `--focus` | #2b6cd4 | #8fb8f2 | focus ring (3px, offset 2px) |
| `--housing` | #1b2433 | #070b12 | traffic-light housing, toast |
| `--red-lamp` | #c5221f | #e5483f | |
| `--yellow-lamp` | #f2b705 | #f5c22b | |
| `--green-lamp` | #18803a | #3cb265 | |

## Type

- Rubik Variable (Hebrew and Latin subsets, self-hosted from `@fontsource-variable/rubik`): a workhorse Hebrew UI face.
- Base 17px (`--text-base: 1.0625rem`), line height 1.6. Headings 20–30px, semibold, `text-wrap: balance`; paragraphs `text-wrap: pretty`.
- Numbers and dates sit in `<span class="num">`: tabular, LTR, isolated, no wrap. The class name ("יא2") is Hebrew text and is not wrapped in `.num`.

## Layout and components

- One column, max width 48rem (`max-w-3xl`), 16px side gutter. The header holds the class name and two tabs, הכיתה / ניהול כיתה; the active tab is a notch in the page color.
- Tap targets are at least 44px (`min-h-11`); primary actions are 56px (`size="lg"`).
- Logical CSS only (`ms-`, `pe-`, `start-`, `end-`), so RTL needs no overrides.
- `Section`: a surface with one heading, 16px radius, 1px line. Never nested; sub-areas inside a section are separated by a top divider.
- `Button`: primary / secondary / ghost / danger; 12px radius. `ConfirmButton` asks for a second tap ("למחוק?") instead of a browser dialog.
- `StatusBadge`: shape + word on the tint. `StatusShape` is an inline SVG.
- Student rows: badge, name (truncated with a title), non-zero counts in each color's text tone, a trend word with an arrow (השתפר / החמיר), chevron.
- Red grid: a days × lessons table with equal columns; a mark is a red octagon on the red tint, labeled for screen readers.

## Motion

One authored moment: lenses dim and the chosen lens gains a ring (220ms, exponential ease-out). Toasts rise in 260ms. Both are off under `prefers-reduced-motion`.

## Copy

Hebrew, gender-neutral and plural ("העלו", "בחרו"). Controls name their action ("בחירת קבצים", "שמירה"). Every error is one sentence that names the problem and the way out.
