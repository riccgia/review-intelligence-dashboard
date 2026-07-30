---
name: Review Intelligence
description: A Swiss-editorial management report where structure comes from hairline rules and every figure carries its denominator.
colors:
  client-accent: "#1f5e5b"
  client-accent-soft: "#e8f3f1"
  warm-marker: "#b57c22"
  warm-marker-soft: "#f6eedb"
  paper: "#fafaf8"
  surface: "#ffffff"
  ink: "#1f2937"
  ink-2: "#4b5563"
  ink-3: "#6b7280"
  rule: "#e5e7eb"
  rule-strong: "#c7cdd4"
  control-border: "#868d96"
  value-positive: "#2e7d5a"
  value-positive-soft: "#e7f4ee"
  value-negative: "#a5483b"
  value-negative-soft: "#f8e8e5"
  value-neutral: "#687385"
  value-neutral-soft: "#eef1f4"
  value-caution: "#8a6a1f"
  value-caution-soft: "#f6efd9"
typography:
  display:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: "2.75rem"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  diagnosis:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "clamp(1.75rem, 1.1rem + 2.6vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.011em"
  lead:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  secondary:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0.08em"
  figure:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: "0.95em"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
rounded:
  none: "0"
  control: "2px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "6": "1.5rem"
  "8": "2rem"
  "12": "3rem"
  "16": "4rem"
components:
  button-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
    height: "44px"
  button-default-disabled:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
    height: "44px"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0.5rem"
    height: "44px"
  input-search:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0.5rem"
    height: "44px"
    width: "22rem"
  nav-contents-link:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-2}"
    typography: "{typography.secondary}"
    rounded: "{rounded.none}"
    padding: "0.5rem 0"
    height: "44px"
  nav-contents-link-hover:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.client-accent}"
  disclosure-summary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.client-accent}"
    typography: "{typography.secondary}"
    rounded: "{rounded.none}"
    padding: "0.5rem 0"
    height: "44px"
  table-header-cell:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-3}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0.5rem 0.75rem"
  table-cell:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.secondary}"
    rounded: "{rounded.none}"
    padding: "0.5rem 0.75rem"
---

# Design System: Review Intelligence

## Overview

**Creative North Star: "The Auditor's Ledger"**

Every figure on this page is a posted entry, and every entry can be traced back to the
record that produced it. That is not a metaphor applied to the surface — it is the reason
the surface looks the way it does. Shares carry their denominators underneath them.
Numerals are tabular so digits hold their columns when a filter changes. Rows are separated
by a ruled line rather than a card boundary, because a ledger line is a division within one
document and a card is a separate object. Nothing is styled to look more certain than the
data behind it is.

The voice is plain-spoken and direct. The reader is a venue owner, not an analyst, and the
report talks to them the way a careful colleague would: clear before formal, specific
before impressive. Warmth comes from plain language and generous reading measure, not from
decoration. Where the system is restrained, the restraint is functional — a hairline
instead of a shadow costs nothing to print, survives a low-contrast screen, and never
implies a hierarchy the content does not have.

Colour is rationed to the point of doctrine. There are two colour systems here that must
never touch: chrome (the client accent and one warm marker, used for links, section
markers, active states and the executive opening) and data encoding (four muted hues that
mean positive, negative, neutral and caution). They share no token and no primitive,
because the moment a section marker and a negative figure are the same hue, colour stops
carrying meaning. This system is a deliberate rejection of SaaS dashboard chrome, data-viz
maximalism, consultancy deck gloss, and the brand-forward marketing look — all four make
the artifact about its maker; this one is about the records.

**Key Characteristics:**

- Structure from hairline rules and whitespace; no cards, no shadows, no rounded containers
- Two sealed colour systems — chrome and data encoding never share a token or a primitive
- Tabular numerals everywhere a number appears, in a distinct monospace face
- Every share travels with its denominator; every colour travels with a word
- Print is a first-class target: tints drop to white, sections avoid breaking
- Light mode only for version 1, declared via `color-scheme: light` — no dark values exist
- System font stack; no webfont request, nothing blocking first paint, no third-party host

## Colors

Two sealed systems over a warm off-white paper: a chrome pair that identifies the client
and marks the document's own furniture, and four muted data hues dark enough to be legible
as text rather than merely usable as fills.

### Primary

The primary is a **slot, not a fixed colour**. `--client-accent` and `--accent-soft` are the
only two values that change per client; nothing else in the palette moves. Currently
occupied by:

- **Deep Green-Teal** (`#1f5e5b`): links, the 2px masthead rule, section numbers, the
  executive eyebrow and figure values, contents hover, disclosure summaries, focus rings,
  checkbox accent, and the left rule on any figure recomputed for the current selection.
  Chrome only — it is never applied to data.
- **Pale Teal Tint** (`#e8f3f1`): currently unapplied. It carried the executive figure
  band until that band was removed. The token stays because it is half the client-swap pair
  a future client overrides; if a later surface uses it, the print reset already drops it to
  white.

Any future occupant of the slot must clear 4.5:1 as text on `--paper`, must keep its soft
tint at 4.5:1 or better beneath `--ink`, and must not read as any of the four data hues.

### Secondary

- **Muted Ochre** (`#b57c22`): the warm marker, and the system's only note of urgency. It
  appears on the first management action above the fold, on the 90-day agenda's top rule,
  on the immediate band's headings and action rules. It is 3.42:1 on paper — enough for a
  rule, a marker or a stroke, and explicitly **not** enough for text. No darker text
  companion is authored, because it is never set as a text colour.
- **Pale Ochre Tint** (`#f6eedb`): the executive action block and the agenda lead. Drops to
  white in print.

### Tertiary

The data-encoding hues. Muted rather than saturated, and dark enough that each is legible
as text on paper, not only usable as a fill. Each is paired with a soft tint used for chart
fills and swatches.

- **Muted Green** (`#2e7d5a`) / tint `#e7f4ee`: positive values, strengths, the Protect
  band's rule.
- **Muted Brick Red** (`#a5483b`) / tint `#f8e8e5`: negative values, risks, error status.
- **Muted Slate** (`#687385`) / tint `#eef1f4`: neutral values, and the experience map's
  plot ground.
- **Muted Gold** (`#8a6a1f`) / tint `#f6efd9`: caution, low confidence, high-priority
  markers on the experience map.

### Neutral

- **Off-White Paper** (`#fafaf8`): the page. Off-white rather than pure white because
  near-black ink on `#ffffff` causes halation in long-form reading. In print it becomes
  true white — on paper, use the real thing.
- **True White** (`#ffffff`): inset surfaces only — form controls, the expanded evidence
  row, the full-dataset notice, the skip link.
- **Near-Black Ink** (`#1f2937`): primary text and headings. 12.70:1 on paper.
- **Mid Grey Ink** (`#4b5563`): secondary prose, leads, table headers. 6.54:1.
- **Light Grey Ink** (`#6b7280`): captions, labels, metadata, suppressed and low-sample
  text.
- **Pale Rule** (`#e5e7eb`): the hairline. Row divisions, section divisions, chart frames.
  Decorative; carries no contrast obligation.
- **Strong Rule** (`#c7cdd4`): structural divisions and the default 2px left rule — section
  breaks and the classification device when no semantic hue applies. Also decorative.
- **Control Border** (`#868d96`): the resting border of every operable control — inputs,
  selects, date fields, search fields and buttons. Separate from Strong Rule because it is
  a UI component boundary rather than a divider: 3.35:1 against the control's own fill and
  3.21:1 against paper, clearing WCAG 1.4.11. Disabled controls drop to Pale Rule, which
  the standard exempts.

### Named Rules

**The Two Palettes Rule.** Chrome colour and data-encoding colour never share a token *or*
a primitive. A section marker and a negative figure must not be the same hue, or colour
stops carrying meaning. `--client-accent` is never applied to data; `--value-*` is never
applied to chrome.

**The Never-On-Its-Own-Tint Rule.** A semantic colour is never set as text on its own soft
tint. Those pairs land between 4.2:1 and 4.9:1 and several fall under 4.5:1. Text on any
tint is `--ink` or `--ink-2`; the semantic hue is carried by a rule, a stroke or a marker
beside it. Ratios are computed from the tokens by `tools/check-a11y.mjs`, which fails the
build rather than warning.

**The Divider-Is-Not-A-Boundary Rule.** A hairline between rows is decoration and may be
faint. The border that tells a reader an input is an input is a UI component boundary and
must clear 3:1. They are different jobs, so they take different tokens: `--rule` and
`--rule-strong` divide, `--control-border` outlines. Never reach for a divider token to
outline a control, and never darken the dividers to fix a control's contrast.

**The Colour-Is-Never-Alone Rule.** Every use of a data hue is paired with a word, a sign,
or a column position. A low-sample month is a hollow rotated square *and* the words "low
sample". A high-priority theme is a rotated swatch with a heavier outline *and* a label.
Remove all colour from this report and nothing becomes unreadable.

## Typography

**Display Font:** none — there is no display face.
**Body Font:** the system UI stack (`-apple-system`, `BlinkMacSystemFont`, `Segoe UI`,
`Roboto`, `Helvetica Neue`, `Arial`, `Noto Sans`, sans-serif)
**Numeral Font:** the system monospace stack (`ui-monospace`, `SFMono-Regular`, `SF Mono`,
`Menlo`, `Consolas`, `Liberation Mono`, monospace)

**Character:** Neutral by construction and deliberately so. No webfont is requested, so
nothing blocks first paint and no third-party font host receives a request from a published
page carrying client data. The personality is not in the letterforms; it is in the scale,
the tracking on labels, and the discipline of the numerals. The monospace face is not a
stylistic choice — it is the mechanism by which a column of figures stays a column.

### Hierarchy

Type scale: a 1.25 ratio from a 16px base, rounded to whole pixels — 12 / 14 / 16 / 18 / 22
/ 28 / 36 / 44.

- **Display** (monospace, 400, 2.75rem, 1.05, -0.03em): the four executive figures. Set in
  the client accent. This size exists for exactly this purpose.
- **Headline** (600, 2.25rem, 1.2, -0.02em): the masthead `h1`, once per page.
- **Diagnosis** (400, fluid 1.75–2.5rem, 1.15, -0.02em): the executive opening's
  one-sentence position, and the only use of `--size-diagnosis`. Capped at **24ch** rather
  than the body measure — a diagnosis read in four short lines lands harder than the same
  sentence read in two long ones. Fluid rather than fixed: 28px on a phone, where the
  sentence already wraps and a larger size would only add lines, rising to 40px on a wide
  screen where it out-scales everything around it. A second use of this size is a design
  error.
- **Title** (600, 1.375rem, 1.2, -0.011em): section headings, band headings, the experience
  map heading.
- **Lead** (400, 1.125rem, 1.55): section leads, the executive support text, the uncertainty
  statement, pull quotes, action themes.
- **Body** (400, 1rem, 1.55): report prose, capped at **68ch**.
- **Secondary** (400, 0.875rem, 1.55): tables, notes, evidence quotes, controls, captions
  under a heading.
- **Label** (400, 0.75rem, 1.55, tracked): the uppercase register. Tracking varies by
  altitude — 0.14em for page-level labels (eyebrows, contents heading, filter heading),
  0.12em for priority and action labels, 0.08em for field labels and table headers, 0.06em
  for sort controls.
- **Figure** (monospace, 0.95em): any number in running text or a table cell.

### Named Rules

**The Tabular Rule.** `font-variant-numeric: tabular-nums` is set on `.num`, `td`, `th`,
`time` and `dd` — every place a number can appear. Digits must hold their columns when a
filter changes the value, and must not jitter between renders.

**The Denominator Rule.** No share is ever set alone. Every percentage carries its
denominator beneath it in Light Grey Ink at label size, with `font-variant-numeric` reset to
normal so the sub-line reads as prose rather than as a second figure.

**The One Display Moment Rule.** The 2.75rem size appears exactly four times, once, in the
executive figure band at the top of the report. Nothing further down the page is permitted
to compete with it.

## Layout

**The page.** A single centred column, `max-width: 78rem`, padded `2rem` top, `1rem` sides,
`4rem` bottom. Below 64rem the contents rail sits above the report in normal flow; at 64rem
and up the grid becomes `14rem / minmax(0, 1fr)` with a `4rem` gutter and the rail becomes
sticky at `2rem` from the top.

**The `minmax(0, 1fr)` requirement.** Every grid track in this system is declared
`minmax(0, 1fr)`, never the default `auto`. A grid track's automatic minimum is its
content's min-content width, so a wide table inside a scroll container will stretch its
track and push the whole page wider than the viewport. This is the exact cause of the
horizontal body overflow previously observed at 375px and 768px. `.layout > *` also carries
`min-width: 0` as a second guard.

**Breakpoints,** all in rem so they respond to the user's font size: `40rem` (filter grid
goes to two columns), `48rem` (summary splits, action definition lists become two-column,
the explorer gains its three hidden columns, the experience map grows), `64rem` (contents
rail becomes a sticky sidebar, wide charts grow), `75rem` (filter grid goes to three
columns).

**Spacing** is a 4px-base modular scale — 0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 3 / 4rem. The
report's vertical rhythm is built almost entirely from three steps: `1.5rem` within a block,
`2rem` between sections and around section rules, `3rem` between agenda bands and major
sub-blocks.

**Density** is comfortable rather than compact. Table cells are `0.5rem 0.75rem` and drop to
`0.5rem 0.25rem` only in the explorer below 48rem, where the trade is explicitly made: the
explorer sheds to three columns (source, rating, date) and moves sentiment, themes and
status into the row disclosure that already exists. Six narrow columns dragged sideways is
not a usable evidence register on a phone.

### Named Rules

**The No-Body-Scroll Rule.** `documentElement.scrollWidth` must equal `clientWidth` at every
width. Wide content scrolls inside its own `.scroll-x` container, which carries
`padding-bottom: 0.25rem` so a focused cell's ring stays visible rather than being clipped
by the scroll edge. The page body never scrolls horizontally.

**The Measure Rule.** Prose is capped at 68ch and the cap is set on the element defaults
(`p`, `ul`, `ol`), not applied per component. Lists that are structural rather than prose
opt out with `max-width: none`. Tables may exceed the measure, but only inside their own
scroll container.

## Elevation & Depth

**There are no shadows in this system.** No shadow token is authored, and none should be.
Depth is conveyed by three devices instead, in this order of preference:

1. **Hairline rules.** A 1px `--rule` division separates rows and sections; a 1px
   `--rule-strong` marks a structural break; a 2px rule marks a boundary that matters (the
   masthead's accent rule, the agenda's warm rule, the colophon's ink rule, the uncertainty
   statement's top rule).
2. **Whitespace.** The `2rem`/`3rem` steps do the work that a card's padding and margin
   would do, without introducing an object boundary.
3. **Tonal layering, rationed.** A soft tint marks a region as belonging to the document's
   most important moments — and only there.

### Named Rules

**The Flat Rule.** No `box-shadow`, anywhere, for any state. A surface that needs to read as
lifted is wrong; give it a rule or give it space.

**The Three Tints Rule.** Tinted regions exist in exactly three places on the page: the
executive first action and the agenda lead (`--warm-soft`), and the experience map's plot
ground (`--value-neutral-soft`). All three drop to white in print — a tint that survives to
paper prints as a grey slab on most office printers, and the rules and markers beside it
already carry the same distinction. Four is the ceiling and three is the current count; a
fourth needs a reason, a fifth is a design error.

**The One Tint In The Opening Rule.** Exactly one of those three sits above the filter
band, and it is the first management action. The executive figures were once a four-up
tinted band; that was a KPI grid competing with the diagnosis for the eye, and removing its
fill is what let the diagnosis become the dominant statement.

## Shapes

The form language is **rectilinear and unbroken**. Radius is `0` by default. The single
exception is `2px` on form controls, where a hard corner reads as broken rather than
deliberate. There are no pills, no circles, no capsules, no clipped or angled shapes.

The system's one recurring silhouette is the **2px left rule** — a vertical bar set against
the leading edge of a block, with the block indented past it. It is the universal
classification device and appears on findings, pull quotes, caveats, the executive action,
the agenda lead, protect items, the full-dataset notice, evidence quotes, status blocks,
pending blocks, filtered figures, and low-sample table rows. Its colour states the class:
`--rule-strong` for unclassified, a `--value-*` hue for a data judgement, `--warm` for
urgency, `--client-accent` for "recomputed for your current selection".

The experience map's markers are the one place a shape carries data: a rotated square with a
3px outline for high priority, a plain square for medium, uniform radius throughout. Bubble
area is deliberately *not* an encoding — putting mentions on both the x-position and the
area would add drama without adding information, and would exaggerate the frequent themes.

### Named Rules

**The Zero-Radius Rule.** `border-radius` is `0` everywhere except form controls at `2px`.
There is no third value.

**The Left-Rule Rule.** Classification is expressed as a 2px left border plus indentation,
never as a background fill, a badge, or an icon. When a new class of block needs marking,
it takes a left rule in the colour its meaning already implies.

## Components

Controls in this system are **legible and unmistakable** — but they earn that through size,
wording and position rather than through fills and badges. Every interactive element clears
a 44×44px target, every state is stated in words as well as in styling, and nothing that
looks clickable isn't.

### Buttons

- **Shape:** square corners softened to `2px` (`--radius-control`) — the only radius in the
  system.
- **Default:** True White fill, 1px Control Border, `0.5rem 0.75rem` padding,
  `min-height: 44px`, inherited body type and Near-Black Ink.
- **Hover / Focus:** a 150ms `ease-out` transition on colour, background and border only —
  no transform, no shadow. Focus shows a 2px Deep Green-Teal outline at 2px offset, applied
  through `:focus-visible` so a mouse click paints no ring while a keyboard user always gets
  one.
- **Disabled:** Light Grey Ink text, Pale Rule border, `cursor: not-allowed`. The disabled
  state is never conveyed by opacity alone.
- **Bare control buttons** (sort headers, evidence toggles) drop the border and background
  entirely but keep the 44px minimum height and the real `<button>` element, so they stay
  reachable and operable by keyboard. Sort buttons in numeric columns reverse their flex
  direction so the arrow sits toward the figures.

### Chips

**This system has no chips, tags, pills or badges.** The pattern is deliberately absent. A
status is a word on its own line — no background, no radius, no border box — in Mid Grey
Ink at label size. Priority is small-caps text with a 2px underline in the band's colour,
not a coloured badge.

### Cards / Containers

**This system has no cards.** Grouping is expressed by a section rule and a heading. The
closest thing to a container is the ruled band: `1px` rules top and bottom, `1rem` vertical
padding, transparent background — used for the filter band and the explorer's control band,
so the controls adopt the report's language rather than the report accommodating the
controls. The only inset surface is True White on the expanded evidence row.

### Inputs / Fields

- **Style:** True White fill, 1px Control Border, `2px` radius, `0.5rem` padding,
  `min-height: 44px`. Selects carry `min-width: 12rem`; the explorer's search input is full
  width to `max-width: 22rem`.
- **Focus:** the global 2px Deep Green-Teal `:focus-visible` outline at 2px offset. No glow,
  no border colour shift.
- **Checkboxes:** `1rem` square with `accent-color: var(--client-accent)`; the whole label
  row is the hit area and carries the 44px minimum, achieved with padding rather than a
  fixed height so the label text stays clickable.
- **Fieldsets** carry the group name for assistive technology with their border removed, so
  the band stays typographic rather than boxed.
- **Disabled:** Light Grey Ink, `cursor: not-allowed`. The whole filter band takes
  `opacity: 0.55` while `aria-busy="true"`.

### Navigation

The contents rail: an uppercase, 0.14em-tracked heading over a hairline; then a
counter-numbered list where the number is generated by CSS `counter()` in the monospace face
so the list reads as a report contents page while remaining an ordered list for assistive
technology. Links are Mid Grey Ink at secondary size, `44px` minimum height, with a
transparent bottom border that takes the accent colour on hover as the number does. A
disabled entry is Light Grey Ink with `cursor: default`. At 64rem and up the rail is sticky;
below that it sits in normal flow above the report.

The skip link is absolutely positioned at `1rem`/`1rem`, translated `-200%` on Y, and
returns to `0` on focus — a real inline-flex element with a 44px minimum, because it
measured 43px when sized by padding alone.

### Signature: The Executive Spread

Prose left, numerals right, asymmetric on purpose: `minmax(0, 1.45fr) / minmax(0, 1fr)`
from 75rem, stacked below it. The diagnosis needs a readable measure and the figures do
not, so the rail is the narrower track. The split waits for 75rem because at 64rem the
contents rail has already taken 14rem and the prose track would be narrower than the
diagnosis's own 24ch measure.

The rail carries **one dominant figure** at Display scale in the client accent, closed by a
2px accent rule — the device that replaced the tint — then **three secondary figures** as
ruled label-and-value rows at Lead size. That ratio, one number at 44px over three at 18px,
is the scale contrast the opening runs on. The `<dl>` puts the label before the value in
the DOM and `flex-direction: column-reverse` puts the value above the label on screen, so
the pair reads correctly either way; `justify-content: flex-end` is required, because
column-reverse runs bottom-to-top and without it a figure floats on the height of its own
note.

Beneath the spread, three ruled findings whose labels become stub heads in their own
column from 48rem, and then the one tinted block in the opening: the first management
action.

**Never restore the four-up tinted figure band.** Four equal numbers in equal boxes on a
fill is the KPI grid this report exists to avoid, and it competed with the diagnosis for
the eye.

### Signature: The Ruled Finding

A block with `2px` left rule, hairline top rule, `0.75rem` vertical padding and `1rem` left
padding. An uppercase Light Grey Ink label states the class in words; the body is Mid Grey
Ink with `<strong>` promoted to Near-Black. The left rule takes `--value-positive`,
`--value-negative` or `--value-caution`. The colour is reinforcement; the label is the
signal.

### Signature: The Pull Quote

A `2px` left rule with `1.5rem` indent, quote text at Lead size and a tighter 1.45
line-height, meta beneath in Light Grey Ink at label size with the source in the monospace
face. No fill, no quotation glyph, no attribution beyond rating, month and source — the
excerpts carry no reviewer identity and none is implied. `overflow-wrap: anywhere` because
review text contains unbroken strings.

### Signature: The Chart Pairing

Every chart is a `15rem` (or `20rem`/`24rem` wide) canvas framed by hairlines top and bottom
with reserved height, so nothing shifts on load. Animation is off, both because this is a
printed-report aesthetic and because it removes any need to special-case reduced motion
inside the library. Colours are read from the CSS custom properties at runtime, so no hex is
duplicated in JavaScript and the chart cannot drift from the palette. Beneath every canvas
sits a closed-by-default `<details>` containing the same data as a real table — the canvas
is the convenience, the table is the accessible representation.

### Named Rules

**The No-Pill Rule.** Status, priority, sentiment and confidence are set as words. No chip,
badge, pill, tag or coloured dot exists in this system, and none may be added.

**The 44px Rule.** Every interactive target clears 44×44px, achieved with padding so the
label text remains the hit area. Where padding alone falls short — as the skip link did at
43px — the element gets an explicit `min-height` and `display: inline-flex`.

**The Table-Behind-Every-Chart Rule.** No canvas ships without a `<details>` data table
built from the same array. If Chart.js is unavailable, `paint()` returns null and the
section degrades to its table rather than to a broken frame.

## Do's and Don'ts

### Do:

- **Do** keep every raw hex in `css/tokens.css`. No hex appears anywhere else — not in
  another stylesheet, not in JavaScript. `js/charts.js` reads tokens through
  `getComputedStyle` at runtime for exactly this reason.
- **Do** express structure with a hairline (`1px --rule`), a heavier rule (`1px
  --rule-strong`), or a `2px` rule for a boundary that matters — in that order.
- **Do** put a denominator under every share, and a word beside every colour.
- **Do** declare grid tracks as `minmax(0, 1fr)` and give flex/grid children `min-width: 0`.
  `auto` tracks are how horizontal body overflow gets reintroduced.
- **Do** set `font-variant-numeric: tabular-nums` on anything that renders a number.
- **Do** give every interactive element a real semantic element and a 44px minimum target.
- **Do** wrap every transition and animation in `@media (prefers-reduced-motion:
  no-preference)`. The skeleton shimmer is opt-in for this reason.
- **Do** check what a new region does in print. If it introduces a tint, decide explicitly
  whether it drops to white in the `@media print` block.
- **Do** cap prose at `--measure` (68ch) and let structural lists opt out with `max-width:
  none`.
- **Do** state a not-yet-built or empty section in words. An empty frame reads as a loading
  failure.

### Don't:

- **Don't** add a card, a shadow, a rounded container, a pill, a badge, a status dot, or a
  KPI tile. All six are the SaaS dashboard vocabulary this system rejects.
- **Don't** use `--client-accent` on data, or a `--value-*` colour on chrome. They share no
  primitive, and merging them destroys the encoding.
- **Don't** set a semantic colour as text on its own soft tint. Text on any tint is `--ink`
  or `--ink-2`.
- **Don't** set `--warm` (`#b57c22`) as a text colour. It is 3.42:1 — a rule, a marker or a
  stroke only.
- **Don't** let colour be the sole carrier of any meaning. If removing colour loses
  information, the encoding is wrong.
- **Don't** introduce a fifth tinted region, a third radius value, or a shadow token.
- **Don't** load a webfont. The system stack is a privacy and performance decision, not a
  placeholder awaiting a "real" typeface.
- **Don't** animate a chart, add a gradient fill, use a rainbow categorical palette, or
  encode a measure as bubble area. Uniform marker size on the experience map is deliberate.
- **Don't** outline an operable control with `--rule` or `--rule-strong`. Those are
  dividers at roughly 1.5:1; a control boundary takes `--control-border` and must hold
  3:1. `tools/check-a11y.mjs` fails the build on this.
- **Don't** author dark-mode values. Version 1 is light mode only, declares
  `color-scheme: light` so the browser paints native controls to match, and does not claim
  otherwise; adding a partial dark theme would break the contrast guarantees
  `tools/check-a11y.mjs` computes.
- **Don't** style a figure to look more certain than it is. Low sample, low confidence and
  suppressed values keep their markers and their words.
