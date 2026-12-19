---
name: ramzor
description: A calm weekly class dashboard that tells a homeroom teacher who needs attention this week.
colors:
  page: "#f3f4f6"
  surface: "#ffffff"
  sunk: "#f1f3f5"
  ink: "#111827"
  ink-2: "#4b5563"
  ink-3: "#5f6875"
  line: "#e5e7eb"
  shell: "#ffffff"
  shell-ink: "#111827"
  shell-ink-2: "#4b5563"
  action: "#2563eb"
  action-hover: "#1d4ed8"
  action-ink: "#ffffff"
  focus: "#2563eb"
  housing: "#1f2937"
  red-lamp: "#dc2626"
  red-on-lamp: "#ffffff"
  red-tint: "#fee2e2"
  red-text: "#b91c1c"
  yellow-lamp: "#f5b301"
  yellow-on-lamp: "#2a2000"
  yellow-tint: "#fef3c7"
  yellow-text: "#92400e"
  green-lamp: "#15803d"
  green-on-lamp: "#ffffff"
  green-tint: "#dcfce7"
  green-text: "#166534"
  page-dark: "#111827"
  surface-dark: "#1f2937"
  sunk-dark: "#273244"
  ink-dark: "#f9fafb"
  ink-2-dark: "#d1d5db"
  ink-3-dark: "#a4abb6"
  line-dark: "#374151"
  shell-dark: "#1f2937"
  shell-ink-dark: "#f9fafb"
  shell-ink-2-dark: "#d1d5db"
  action-dark: "#60a5fa"
  action-hover-dark: "#93c5fd"
  action-ink-dark: "#0b1220"
  focus-dark: "#60a5fa"
  housing-dark: "#030712"
  red-lamp-dark: "#ef4444"
  red-on-lamp-dark: "#1d0503"
  red-tint-dark: "#3b1518"
  red-text-dark: "#fca5a5"
  yellow-lamp-dark: "#fbbf24"
  yellow-on-lamp-dark: "#241b00"
  yellow-tint-dark: "#3a2c08"
  yellow-text-dark: "#fcd34d"
  green-lamp-dark: "#22c55e"
  green-on-lamp-dark: "#04190b"
  green-tint-dark: "#0f2f1c"
  green-text-dark: "#86efac"
typography:
  display:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.25
    fontFeature: "tnum"
  headline:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.33
  title:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  body-strong:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.55
  body:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.6
  caption:
    fontFamily: "Rubik Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  tight: "8px"
  gap: "12px"
  gutter: "16px"
  stack: "20px"
  card: "16px"
  card-wide: "24px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.action-hover}"
  button-primary-large:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.lg}"
    padding: "0 24px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.sunk}"
  button-ghost:
    textColor: "{colors.action}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.sunk}"
  button-danger:
    backgroundColor: "{colors.red-lamp}"
    textColor: "{colors.red-on-lamp}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "{spacing.card}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "48px"
  tab:
    textColor: "{colors.shell-ink-2}"
    typography: "{typography.label}"
    padding: "0 16px"
    height: "48px"
  tab-active:
    textColor: "{colors.action}"
    typography: "{typography.label}"
    padding: "0 16px"
    height: "48px"
  status-pill-red:
    backgroundColor: "{colors.red-tint}"
    textColor: "{colors.red-text}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  status-pill-yellow:
    backgroundColor: "{colors.yellow-tint}"
    textColor: "{colors.yellow-text}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  status-pill-green:
    backgroundColor: "{colors.green-tint}"
    textColor: "{colors.green-text}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  kpi-card-red:
    backgroundColor: "{colors.red-tint}"
    textColor: "{colors.red-text}"
    rounded: "{rounded.xl}"
    padding: "12px"
    height: "112px"
  kpi-card-yellow:
    backgroundColor: "{colors.yellow-tint}"
    textColor: "{colors.yellow-text}"
    rounded: "{rounded.xl}"
    padding: "12px"
    height: "112px"
  kpi-card-green:
    backgroundColor: "{colors.green-tint}"
    textColor: "{colors.green-text}"
    rounded: "{rounded.xl}"
    padding: "12px"
    height: "112px"
  week-arrow:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "44px"
  toast:
    backgroundColor: "{colors.housing}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
---

# Design System: ramzor

Recorded from the shipped app. `web/src/index.css` is the source of every token below; the frontmatter is normative. Keys ending in `-dark` are the same tokens under dark mode (OS preference, or `data-theme="dark"` on the root).

## Overview

**Creative North Star: "The Staff Room Dashboard"**

ramzor is the category standard played straight: a clean class dashboard in the manner of Google Classroom, which is the craft bar. A cool gray ground, white cards with a hairline border and a soft shadow, near-black ink and one blue accent. It answers "who needs my attention this week" before anything else, so the only saturated color on a screen belongs to the students' status, and that status always arrives as a color, a word and a road-sign shape together.

The density is phone-first and generous: 17px body text, 44px minimum targets, one column under a 768px container, cards stacked 20px apart. A teacher reads it standing in a corridor between lessons; nothing on the screen asks to be decoded. Light is the default (a staff room in daylight); dark mirrors the same dashboard on gray-900 for evenings at home.

This is a replacement world. The earlier navy "school notebook" shell, the tinted paper ground and the dark traffic-light housing that held the week's counts were rejected by the user in favor of the canon. The traffic light survives only as the small app mark and as the three status shapes.

**Key Characteristics:**
- Cool gray page, white cards (12px radius, 1px line, soft shadow), one blue accent for actions, selection and the active tab.
- Status = tinted surface + dark status text + shape (octagon, triangle, circle) + Hebrew word. Never color alone.
- White app bar with Classroom-style tabs underlined in blue.
- Rubik Variable for Hebrew and Latin; numbers and dates are tabular, left-to-right and isolated.
- Hebrew, RTL, logical CSS only; copy is gender-neutral plural.
- Almost no motion: one toast entrance, gated by reduced-motion.

## Colors

A neutral Tailwind-gray chassis with a single blue voice; the red, yellow and green family appears only where it carries a student's status.

### Primary
- **Classroom Blue** (`action`): primary buttons, links, the active tab's text and underline, the selected KPI card's ring, the current week tile, the drop-zone outline and upload icon. Darkens to `action-hover` on hover. In dark mode it lightens to a sky blue with near-black text on it (`action-ink-dark`).
- **Focus Blue** (`focus`): the same value as the action color, reserved for the 3px focus outline, the input focus border and ring, and text selection.

### Neutral
- **Corridor Gray** (`page`): the page ground behind every card.
- **Card White** (`surface`): cards, the list container, inputs, secondary buttons, week arrows.
- **Sunken Gray** (`sunk`): hover fill for rows, tabs and quiet buttons; the table header band; empty cells in the week grid.
- **Classroom Ink** (`ink`): headings and body text.
- **Slate Ink** (`ink-2`): subtitles, hints, secondary row lines, table headers.
- **Quiet Ink** (`ink-3`): placeholders, zero dashes, "none this week" text, the search icon, scrollbar thumbs.
- **Hairline** (`line`): card borders, row dividers, the app bar's bottom border, the divider between wordmark and class name.
- **App Bar White** (`shell`, `shell-ink`, `shell-ink-2`): the header surface and its text. Same values as surface and ink today; kept as their own tokens so the bar can diverge without touching cards.
- **Signal Housing** (`housing`): the body of the traffic-light mark and the toast's background. A dark gray in light mode and near-black in dark mode, so the toast always reads as a dark chip.

### Status (the traffic light)
Each status has four tokens: `*-lamp` (the solid lens), `*-on-lamp` (text on the lens), `*-tint` (calm surface) and `*-text` (dark text for that surface and for status-colored words and numbers).
- **Stop Red** (`red-lamp`, `red-tint`, `red-text`): red status, worsened trends, error borders and error text, the armed confirm button.
- **Caution Amber** (`yellow-lamp`, `yellow-tint`, `yellow-text`): yellow status and the "this week was already uploaded" warning. Text on the amber lamp is dark (`yellow-on-lamp`), never white.
- **Go Green** (`green-lamp`, `green-tint`, `green-text`): green status, improved trends, the file-selected check.

### Named Rules
**The One Voice Rule.** Blue is the only non-status hue. It marks what can be done or what is selected; it never marks a student.

**The Tint, Not Lamp Rule.** Status surfaces (pills, KPI cards, filter toggles, week-grid cells, notes) use the tint with its dark status text. The solid lamp color fills only small things: the status shapes, the app mark's lenses, and the armed danger button.

**The Never Color Alone Rule.** Every status shown carries its shape and its word (אדום, צהוב, ירוק). Where a number stands in for a word (table count columns), the word is present for screen readers.

## Typography

**Display Font:** Rubik Variable (with system-ui, -apple-system, Segoe UI, sans-serif)
**Body Font:** Rubik Variable, the same family throughout

**Character:** One rounded, friendly sans for everything, Hebrew and Latin alike. Self-hosted from the `@fontsource-variable/rubik` package, loading only the Hebrew and Latin subsets (weight axis 300-900, `font-display: swap`). Hierarchy comes from size and three weights (400 body, 500 labels and names, 600 headings and counts), never from a second family.

### Hierarchy
- **Display** (600, 2.25rem, 1.25): the count inside each KPI card. Tabular figures.
- **Headline** (600, 1.5rem, 1.75rem from 640px; 1.33): the page title ("שבוע 22/11–28/11") and the login title. A student's name as page title grows to 1.875rem from 640px.
- **Title** (600, 1.25rem, 1.4): section card headings and the wordmark; the class name in the app bar uses this size at regular weight in `shell-ink-2`.
- **Body Strong** (500, 1.125rem): student names in the list; threshold sentences and upload previews use this size at regular weight.
- **Body** (400, 1.0625rem, 1.6): all running text. The root size is 17px, a step above the browser default, for reading on a phone at arm's length.
- **Label** (500, 1.0625rem): buttons, tabs, field labels, status pills, KPI card labels.
- **Caption** (400, 0.95rem): field hints and errors, the phone's quiet counts line under a name, the demo banner. Table headers sit at 0.9rem (500); the KPI change line and week-tile dates at 0.85rem.

### Named Rules
**The Number Island Rule.** Every number and date sits in a `num` span: tabular figures, left-to-right, bidi-isolated and unbroken. Hebrew text flows around it; the number never reverses or wraps.

**The Balanced Heading Rule.** Headings balance their lines and paragraphs avoid orphans (`text-wrap: balance` / `pretty`).

## Layout

One centered column, at most 768px wide, with a 16px side gutter at every width. The app bar spans the full width; its content aligns to the same column. Pages are a vertical stack with 20px between blocks; inside a block, 12px is the common gap and 8px the tight one. The main area leaves 96px at the bottom so the toast never covers the last row. The login page narrows to a 448px column, centered vertically.

The one breakpoint is 640px (`sm`). Below it the student list is stacked: name, then one quiet line of counts and trend, with the status pill at the row's end. From 640px the same rows become a table: a sunken header band (תלמיד, אדום, צהוב, ירוק, מגמה, סטטוס), fixed-width count columns with the number in its status color, a trend column and the pill. Section cards widen their padding from 16px to 24px and KPI cards from 12px to 16px at the same breakpoint. The three KPI cards stay three equal columns at every width.

Direction is RTL. Spacing and positioning use logical properties only (start/end, `ms-`, `pe-`), and the week arrows follow reading order: older to the right, newer to the left. Safe-area insets pad the top of the app bar and the bottom of the toast.

## Elevation & Depth

Lightly lifted. Surfaces sit on the gray page with a hairline border and a barely-there shadow; depth comes mostly from the white-on-gray contrast. Shadows are tinted gray-blue (`rgb(16 24 40)`) and never hard-edged.

### Shadow Vocabulary
- **Card rest** (`box-shadow: 0 1px 2px rgb(16 24 40 / 0.05)`): section cards, the student list container, the first-run card, KPI cards at rest.
- **KPI hover** (`box-shadow: 0 2px 8px rgb(16 24 40 / 0.1)`): a KPI card under the pointer, signaling it is a filter.
- **Primary button** (`box-shadow: 0 1px 2px rgb(16 24 40 / 0.1)`): the only button with a shadow.
- **Login card** (`box-shadow: 0 1px 3px rgb(16 24 40 / 0.08)`): the single card on the sign-in page.
- **Toast** (`box-shadow: 0 6px 24px rgb(0 0 0 / 0.25)`): the one floating element.

### Named Rules
**The Soft Card Rule.** A card is white, 1px `line`, 12px radius and the card-rest shadow. Nothing nests a card inside a card.

## Shapes

Gently rounded throughout, on a four-step scale. Cards, KPI cards, notes, week tiles, stepper buttons and the toast take 12px. Buttons, form fields (the class search field included) and small icon buttons take 8px. Week-grid cells and the focus outline take 6px. Status pills, the week grid's filter toggles, the week arrows and the first-run icon disc are fully round. The active tab's 3px underline has rounded top ends.

The status shapes are the system's one geometric vocabulary: a road-sign octagon for red, a warning triangle for yellow (with a faint dark stroke so it holds its edge on light tints), and a circle for green. They are drawn as inline SVG from the lamp tokens, at 13-20px.

## Components

### Buttons
Plain and confident, Classroom-like.
- **Shape:** gently curved (8px), label weight 500, icon and label 8px apart.
- **Primary:** Classroom Blue with white text, 44px tall with 16px side padding; the large size is 48px tall, 24px padding, 1.125rem text. One primary per screen.
- **Hover / Focus:** background darkens to `action-hover`; focus is the global 3px blue outline offset 2px.
- **Secondary:** white with a hairline border, sunken gray on hover.
- **Ghost:** blue text, no fill, sunken gray on hover (for "show the whole class" and similar).
- **Danger:** solid red lamp with its on-lamp text. It appears only as the armed state of a two-tap confirm button: the first tap arms it and swaps the label to "לאשר?", a second tap within 3 seconds confirms.
- **Disabled:** 55% opacity, not-allowed cursor.

### Status Pill
The calm, list-friendly status. Fully round, tint background with the status text color, the shape (16px) and the word, weight 500, a minimum width so pills align down a list. The week grid's filter toggles use the same pill form: tinted with a check when on, white with a faded shape when off.

### KPI Cards (signature)
Three equal cards, one per status, that are also the list's filter. Each is tinted with its status (tint plus dark text), 12px radius, at least 112px tall, holding the label with its shape, the count in display type, and the change against last week (an arrow plus "N more / fewer", green when the change is good news and red when it is bad; "no change" with a dash). Tapping one sets it pressed: a 2px blue ring and blue border on the chosen card; the other two keep their full color, so their text stays AA. Tapping it again clears the filter.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** `surface` on `page`.
- **Shadow Strategy:** card rest (see Elevation & Depth).
- **Border:** 1px `line`.
- **Internal Padding:** 16px, 24px from 640px. A section card holds one heading (title type), an optional slate description, and its content 16px below.
- **Notes:** errors are a red-tint, red-text block at 12px radius; a warning is the same form in amber. Empty states use a dashed hairline border on white.

### Inputs / Fields
- **Style:** white, 1px hairline border, 8px radius, 48px tall, 16px padding; label above at weight 500, hint below in caption type. The class search field is the same field with a leading search icon.
- **Focus:** border turns blue with a 2px blue ring at 25% opacity.
- **Error:** red-lamp border and the hint replaced by a one-sentence error in `red-text`.

### Navigation
- **App bar:** white with a hairline bottom border; the traffic-light mark, the wordmark "רמזור" (title type), a hairline divider and the class name in slate. With more than one class, the name is a select (hairline border, chevron at its end). A manager gets "משתמשים" at the bar's far end, icon only on a phone, blue tint when open.
- **Tabs:** four tabs (הכיתה, סימון, דוחות, ניהול כיתה), 48px tall, 12px side padding on a phone and 16px from sm up, weight 500. Inactive tabs are slate and gain a sunken-gray fill on hover. The active tab is blue with a 3px blue underline sitting on the bar's bottom border, in the manner of Google Classroom. A student's page counts as part of הכיתה.
- **Week switcher:** the page title with two 44px round arrow buttons (white, hairline border) at its end; an unavailable direction fades to 35%. On a phone the title steps down to 1.375rem so it stays on one line.
- **View switch:** "שבועי / יומי" as a two-part segmented control on a sunken-gray track; the chosen part is a white chip with a soft shadow. Full width on a phone, 256px from sm up.
- **Day tabs:** the week's seven days in one row of equal buttons (letter over date), at least 56px tall; the chosen day takes the blue tint with a blue ring, a day with marks carries a small slate dot, and days still ahead are disabled where marking is involved.

### Week Strip and Week Grid
On a student's page, recent weeks sit in a horizontally scrolling row of 12px tiles, each with the week's status shape, word and date; the current week has the blue ring. The week grid is a lessons-across table with 6px cells in sunken gray. Every color comes by day, so each square is one lesson on one day and takes the tint and shape of the mark given there (a lesson carries one mark). Older green or yellow exports with lesson numbers only (no day) put their marks in a single "all week" row under the same columns, labelled as such and shown only when such marks exist. Three filter toggles above the grid (red, yellow, green, each with its count) choose which colors show; all are on by default, and with none on the grid asks the user to pick one.

### Marking
Marking a lesson uses three buttons per student or lesson (red, yellow, green; each with its shape and word), white with a hairline border when off, and the status tint with a lamp-colored border and ring when on. At most one is on; pressing it again clears the lesson. On a phone the student's name sits above the three buttons; from sm up they share a row. The lesson picker is a grid of numbered buttons (four across on a phone, eight from sm up) styled like the day tabs. In the daily class list, a student's marks are tinted chips with the shape and the lesson number.

### Day Color
A day's color is a status pill (tint, shape, word); when the teacher set it by hand a small hand icon follows the word ("נקבע ידנית" for screen readers). In the student's week grid it is the column right after the day's letter, so a phone never scrolls to find it: the tinted cell with a 2px lamp-colored border and the shape; a day without a color is a dashed hairline cell. On a phone the grid drops the dates beside the day letters and tightens its cell spacing to 2px so lessons 1 to 8 fit without scrolling. On the student's daily view the color sits in a sunken block above the lessons, with three buttons to override it. Under a lesson, when the event detail gave them, its subject, teacher and note in slate caption type ("אנגלית · ענבר נדיר · נכח אבל לא עבד").

### Upload: lesson plan
For a per-subject file, after the day field: "שיבוץ שיעורים" on the sunken gray, one white card per subject in order: its name, and in blue "שיעורים 1–2"; under it a − n + stepper (down to 0), a "מתחיל ב" select ("אחרי הקודם" by default), a "במקביל ל" select (from the second subject on), and trash (restore once deleted) and up/down buttons, all 44px. A deleted subject reads "לא יישמר" in red. When two subjects share a name (two groups), each card shows its teachers in a gray line under the name, and a parallel group's start select reads "עם <subject>" by default. Subjects with no marks today and no lessons sit in one closed `<details>` under the cards ("N מקצועות בלי סימונים היום"), each with a + to give it a lesson. A problem with the plan is one red note under the cards; what saving will delete is a yellow list. The intro says the plan is saved as that weekday's timetable.

### Sharing a day
A 44px share icon (slate, blue on hover) at the end of each row of the daily class list, outside the row's link; a secondary "שיתוף היום" button on the student's day. The image is a white 560px card in the light colors: class line, name, date, the lesson chips as in the app (absences dashed), a hairline, the summary line and the day-color pill, and a small note that the numbers are lessons. When the phone asks for another tap, the button becomes primary: "התמונה מוכנה, לחצו לשליחה".

### Day Report
A table card: the student column is sticky at the start edge, the lessons scroll inside the card on a phone, each marked lesson is a tinted cell with its shape, and the day color column holds pills. Totals per color sit in a footer, each row headed by its tinted label. Downloads are secondary buttons above the table. The PDF uses the light tokens on white whatever the theme.

### Weekly Report
The reports tab ("דוחות") opens with the same יומי/שבועי switch as the class view. The weekly table is the day report's card: the student column sticky, then a column per day (the day letter over its date) holding the day color as a tinted cell with its shape (a small hand when set by hand), the three count columns headed by their shapes and words, absences, the week's status pill, the change ("השתפר" in green-text with an up arrow, "ירד" in red-text with a down arrow, a quiet dash otherwise), and a 44px share icon. The footer: a tinted row per color (students with that day color per day, then the marks and the students in that status) and a sunken absences row. Downloads are secondary buttons above it.

A student's week (image and PDF) is drawn like the shared day: class line, name with the week's status pill, the week, the summary line; then a row per day with something in it (day letter and date, the lesson chips, the day color pill at the end), a "כל השבוע" row for no-day marks, the notes, and a small key. Date ranges in drawn text are isolated left to right (U+2066…U+2069).

### Student Statistics
Range presets (2×2 on a phone, one row from sm up) and the color choice sit above everything they scope. The share is the one hero figure (3rem, semibold), with the counts and the other two colors' shares in caption text beside their shapes. The line chart is one series: a 2px line in the chosen color (yellow uses its own amber line token so the line keeps 3:1 on white), a 10% wash under it, hairline grid at 0, 50 and 100%, the newest value labelled at its end dot. Time runs right to left like the week strip. A period with no marked lesson breaks the line. Hover or arrow keys move a crosshair with a tooltip (value first, then the period and counts); a "הצגה כטבלה" disclosure holds the same numbers.

### Absence
An absence is no traffic-light color: a dashed slate outline, never a tint. In the daily class list a chip with a crossed-out person and the lesson number (one chip, "חיסור כל היום", for a whole day), ordered by lesson among the mark chips; in the week grid a dashed cell with "ח" and a legend line under the grid; on the daily lessons a small "חיסור" under the lesson name; in the day report a dashed cell reading "חיסור" and a "סה״כ חיסורים" row on the sunken gray; in the statistics a fourth choice, drawn in the secondary ink.
### Upload review
Under the upload preview: one line of what is new ("58 סימונים חדשים · 01/12", with a "מה חדש בכל יום" disclosure for several days). With questions, a sunken-gray block: the counts as its heading ("3 התנגשויות · 2 סימונים שאינם בקובץ"), a line that every question starts on what is saved, two secondary bulk buttons, then one white block per student (name with a person icon) holding each question: where (day, lesson, subject, note) and two or more full-width choices, 48px, a radio dot at the start. A chosen color takes its tint, lamp border and ring (shape and word inside); a chosen plain choice (למחוק, a name) takes the blue ring. A sticky bar at the bottom of the card holds "שמירה", "ביטול" and the counts ("שום דבר שמור לא ישתנה").

### Deleting a day
A quiet slate "מחיקת היום" (trash icon) at the end of the daily view's action row, red text on hover. It opens a native dialog: a bottom sheet on a phone (top corners 12px), a centered card from sm up, over a 40% black backdrop. Title "מחיקת יום שלישי, 01/12", the exact count in slate, a bordered checkbox row, then the danger button (disabled until ticked) above a secondary "ביטול" that has focus.

### Read only
On a class the user doesn't teach (a school role), a sunken-gray "צפייה בלבד" pill with an eye icon follows the class name in the app bar ("צפייה" on a phone); the סימון and ניהול כיתה tabs are gone, and so are "סימון שיעור" and "מחיקת היום". The student's day shows each lesson's mark as a status pill ("אין סימון" in quiet ink) and the day color without the override buttons.

### Users (managers)
Three sections: a new-user form (three fields in a row from sm up, then a "תפקיד" select: מורה, הנהלה, ייעוץ, with a hint under it), "מי משתמש בכל כיתה" (a sunken line naming who sees every class, then one line per class: name, then its users), and the user list. Each user: name, a "הרשאת ניהול" pill for managers and a sunken role pill (הנהלה, ייעוץ), the last sign-in in slate; a "תפקיד" select that saves on change; their classes as round chips with a 36px remove button; then "הוספת כיתה" and "סיסמה חדשה" (two columns on a phone), each opening a small inline form, and a two-tap "מחיקת המשתמש". Class fields suggest existing classes and accept a new name.

### Toast
A dark housing-colored chip at the bottom center, 12px radius, white text with a green check, announced politely to screen readers. After a save or a delete it carries "ביטול" (light blue text, 44px) and stays 10 seconds. It slides up 8px and fades in over 260ms (`cubic-bezier(0.16, 1, 0.3, 1)`) only when the user has not asked for reduced motion, and leaves after 4 seconds.

### Press Feedback
Touchscreens never show hover, so every link, enabled button and summary gets a press veil on `:active`: a 9% `ink` overlay layered over whatever background it already has, in light and dark alike. The browser's tap highlight is turned off.

## Do's and Don'ts

### Do:
- **Do** keep blue (`action`) as the only accent outside status: actions, the active tab, selection rings and focus.
- **Do** show every status as tint plus dark status text, its shape (octagon, triangle, circle) and its word.
- **Do** put every number and date in a `num` span.
- **Do** give every control at least a 44px target (fields, large buttons and tabs are 48px).
- **Do** build surfaces as white 12px cards with a 1px `line` border and the card-rest shadow on the `page` gray.
- **Do** use logical CSS (`ms-`, `pe-`, `start-`, `end-`) so the layout stays correct in RTL.
- **Do** write copy in Hebrew, gender-neutral plural ("העלו", "בחרו", "נסו"), with every error as one plain sentence.
- **Do** check every new color in both light and dark tokens; dark mode is a mirror, not an afterthought.

### Don't:
- **Don't** let color alone carry a status, a trend or an error.
- **Don't** fill large areas with a lamp color; lamps are for shapes, the mark and the armed danger button.
- **Don't** bring back a themed world: no navy notebook shell, no dark traffic-light housing around the counts, no paper-tinted ground.
- **Don't** add motion beyond the toast entrance and plain color or shadow state changes, and never without respecting reduced motion.
- **Don't** rely on hover for feedback; the press veil and focus outline must carry it on touch and keyboard.
- **Don't** introduce a second typeface or weights beyond 400, 500 and 600.
- **Don't** use physical left/right properties.
