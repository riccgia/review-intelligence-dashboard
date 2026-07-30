# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary reader: the venue owner or general manager of the reviewed business.** For the
current instance that is the owner/GM of Leisure Land, a hotel and water park in Kalahe
Wanchawala, Sri Lanka. They are not an analyst. They open the report to find out what
guests are actually saying and what to do about it, most likely on a desktop screen, in
one sitting, without anyone present to interpret it for them. The report must be
self-explanatory: no analytical vocabulary is assumed, and no figure may require a
follow-up conversation to be understood correctly.

**Secondary audience: prospective clients of the report's author.** The same artifact is
shown as proof of capability. This audience judges rigour and craft rather than acting on
the findings.

These two audiences pull in different directions — the owner needs plainness and
priorities, the prospect reads the report as evidence of method. Plainness wins on the
surface; rigour is carried by the Method section and by the discipline of every stated
figure, not by making the main report harder to read.

## Product Purpose

A static management report over a client's customer review corpus — currently 1,100
reviews for Leisure Land, spanning 2018-01-02 to 2026-07-27 across Google (1,076) and
Tripadvisor (24). It converts a scraped review corpus into an evidence-backed document:
what the ratings say, what people write about, what is going unanswered, and what to do
about it, with every figure traceable to the records behind it.

Success is threefold and all three hold at once:

1. **The client acts on it.** The owner finishes the report knowing what to fix first.
2. **It generalises.** It is the first instance of a repeatable offering; the next client
   is a swap of canonical input files, not a rewrite.
3. **It wins work.** It functions both as a pitch to earn this engagement and as a
   portfolio piece shown to future prospects.

## Positioning

Traceability and stated uncertainty are the mechanism, not a disclaimer. Every published
figure traces to a hashed input file recorded in `public/data/BUILD.json`, and the report
states its own limits inside itself — 59.5% semantic coverage, a first-pass keyword
classifier, 126 low-confidence sentiment flags, 45 of 103 months below ten reviews,
response latency withheld because five owner replies predate the review they answer, and a
recommended manual validation that has not been performed.

A competing review dashboard would report the same numbers with more confidence than the
data supports. This one declines to, and the declining is the product. A figure the data
cannot support is omitted or labelled, never smoothed.

Second mechanism: the privacy boundary is enforced by the build, not by policy. Canonical
data containing reviewer and staff names is never loaded by the site and, with one
exception, never committed. Public data is field-allowlisted, redacted, and gated by a
whole-repo name sweep that must report zero before publication.

## Operating Context

- Delivered as a static site on GitHub Pages under a project subpath; all asset paths are
  relative. The repository must be public for free Pages hosting, so everything committed
  becomes a fetchable URL.
- `robots.txt` and the `noindex` meta tag are crawler guidance only, not access control.
  Anything served is public to anyone holding the URL. The privacy model rests entirely on
  what the build declines to publish.
- Local preview runs through `tools/serve.mjs`, which serves only files `git ls-files`
  reports — matching what Pages would publish. A generic static server would expose the
  gitignored canonical data and must not be used.
- Data pipeline: canonical inputs in `data/` → `tools/build-public-data.mjs` →
  `public/data/`, then `tools/verify-public-data.mjs` must pass before publishing. The
  build only reads canonical files and aborts if any input byte changed.
- Onboarding a new client requires rebuilding `private/redaction-names.json` for that
  client's staff. This is the step most likely to be skipped and the most damaging to skip.
- Documentation of record lives in `docs/DATA_MODEL.md`, `docs/DATA_PIPELINE.md`,
  `docs/CLASSIFICATION_METHOD.md`, and `README.md`.

## Capabilities and Constraints

**Surface.** A single-page report: masthead, contents rail, filter band, and eleven
sections — coverage, summary, ratings, trend, drivers, segments, responses, patterns,
actions (90-day agenda), explorer, method.

**Stack.** HTML, CSS and vanilla ES modules. No framework, no build step for the site
itself, no package manager, no runtime dependency on any third party. Chart.js 4.4.1 is
vendored, pinned and hashed in `vendor/`. Node 18+ is required only for the build, preview
and check tooling. This is a hard constraint, not a current state.

**Data separation.** Rating metrics use all 1,100 reviews; theme and sentiment metrics use
only the 654 written ones. The two denominators are never mixed. Classification happens
offline and deterministically; nothing is classified in the browser.

**Deliberately not reported.** Response latency (timestamps cannot support a median).
`rating_text_mismatch` (the rating is a prior on sentiment, so polarity conflict is zero by
construction and the label would mislead). Direct source-review URLs (they would
re-identify reviewers). Taxonomy keywords, matched terms and internal cluster ids.

**Open / undecided.** Manual classifier validation against a stratified sample of at least
100 written reviews has not been performed; every theme percentage is a first-pass estimate
until it has. A fresh axe-core run and a repeat of the four-width layout measurement are
outstanding since the visual art-direction pass. Whether the report becomes a recurring
refresh for a client or stays a point-in-time deliverable is not decided.

## Brand Commitments

- Report title "Review Intelligence"; the client name, masthead, categories, location and
  source counts are read from `data/client.json` and follow automatically.
- A single client accent colour, `--client-accent` in `css/tokens.css`, currently mapped to
  `--teal-700`. One token is the whole client-specific colour surface.
- Design tokens follow a primitive → semantic → component layering in `css/tokens.css`.
- Voice: plain, factual, and unhedged about limits. Claims are stated at exactly the
  strength the data supports. Excerpts are labelled "lightly redacted for privacy" and are
  never described as independently verifiable, because source URLs are withheld.

## Evidence on Hand

**Real.** 1,100 normalised reviews with ratings, dates, sources, subratings, owner replies
and offline theme/sentiment classification (`data/reviews.enriched.json`, private). Authored
narrative, themes, trends, segments, response management, complaint patterns and
recommended actions (`data/analysis.json`, private). Client facts including Google's
published 4.2 score over 1,089 reviews (`data/client.json`, committed). Input hashes and
the transformation list (`public/data/BUILD.json`, committed).

**Absent — must never be fabricated.** No testimonials, case studies, press, customer
logos, pricing, benchmarks or competitor data exist for the report's author. No
independent verification of any review. No classifier ground truth. No screen-reader
session, no manual keyboard walkthrough, no Firefox/Safari testing, and no real mobile
device testing have been performed; the README states this plainly and future work must
not imply otherwise.

## Product Principles

1. **State the limit next to the number.** Any figure whose denominator, confidence or
   coverage differs from the reader's likely assumption carries that difference where it is
   read, not only in the Method section.
2. **The build enforces privacy; nothing else does.** No name-bearing data reaches
   `public/`. Redaction, field allowlisting and the whole-repo name sweep are preconditions
   of publishing, never post-hoc checks.
3. **Written for the owner, not the analyst.** Plain language and clear priorities on the
   surface; rigour carried underneath and in Method.
4. **Zero runtime dependencies.** Vanilla HTML, CSS and ES modules, with anything
   third-party vendored, pinned and hashed. No framework or build step may be introduced
   into the site.
5. **The next client is a file swap.** Client-specific truth lives in data and in one
   accent token. Nothing client-specific is hard-coded into markup, styles or logic.

## Accessibility & Inclusion

The reader is a non-analyst on an unknown device, so comprehension is an accessibility
requirement as much as contrast is. The project holds itself to zero axe-core violations at
375, 768, 1024 and 1440 px, no horizontal body scroll at any width (wide tables scroll
inside their own containers), computed contrast of at least 4.5:1 for every text token pair,
and honoured reduced-motion. Charts never carry information by colour alone. The
outstanding re-verification noted above applies.
