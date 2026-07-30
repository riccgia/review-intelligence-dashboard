# Data Pipeline

How canonical review data becomes the sanitised assets published to GitHub Pages.

## Publication boundary

```
PRIVATE — never committed, never published
  source-data/                     raw scraper exports (reviewer IDs, profile and photo URLs)
  data/reviews.enriched.json       canonical records, includes 1100 reviewer names
  data/taxonomy.json               canonical taxonomy, includes staff names as keywords
  data/analysis.json               canonical aggregates; one evidence quote names a staff member
  private/redaction-names.json     list of identified individuals
  build-reports/redaction-log.json pre-redaction text, for audit

COMMITTED, name-free — verified
  data/client.json

GENERATED AND PUBLISHED
  public/data/dashboard.json
  public/data/reviews.public.json
  public/data/BUILD.json
```

Three of the four canonical inputs are therefore private. `analysis.json` was initially
treated as safe — it holds no `displayName` key and none of the six names listed in
`taxonomy.json` — but a whole-repo sweep found another staff name inside a theme
evidence quote. Since canonical files must stay byte-for-byte intact, the file is withheld rather
than scrubbed; the redacted `dashboard.json` built from it carries the same content.

The build is consequently **not reproducible from the public repository alone**. That was
already true via `reviews.enriched.json`. Provenance is preserved by the SHA-256 of every
input recorded in `BUILD.json`.

The repository and the Pages site are public. Everything in the first group is
excluded by `.gitignore`; `tools/verify-public-data.mjs` fails the build if any of
them becomes tracked.

**Pages serves the repository root**, because `index.html`, `css/` and `js/` live there.
Every committed file is therefore fetchable as a URL — including `data/client.json`,
`docs/` and `tools/`. That is acceptable because all of them are verified name-free by
the whole-repo sweep, but it means the publication boundary is "what is committed", not
"what is under `public/`". `public/data/` is only where generated data is written.

`noindex` (added in a later phase) is crawler guidance only. It is not access
control and not a privacy measure. Privacy here rests entirely on what the build
declines to publish.

## Canonical inputs are read-only

```
data/client.json            ─┐
data/analysis.json           │                        ┌─ public/data/dashboard.json
data/taxonomy.json           ├─ build-public-data ───►├─ public/data/reviews.public.json
data/reviews.enriched.json  ─┘        (read-only)     └─ public/data/BUILD.json
private/redaction-names.json ┘
```

The build never writes to `data/`. It hashes all four canonical files before and
after the run and aborts without emitting `BUILD.json` if any byte changed.
`BUILD.json` records each input's path, size and SHA-256 so any published figure
traces back to the exact file that produced it.

## Commands

```bash
node tools/build-public-data.mjs     # emit public/data/*
node tools/verify-public-data.mjs    # 72 privacy and integrity checks; non-zero exit on failure
node tools/test-redaction.mjs        # 31 unit tests for the redaction rules
node tools/check-a11y.mjs            # 118 accessibility, responsive, token, contrast and art-direction checks
node tools/check-render.mjs          # 47 render smoke tests for the section templates and executive opening
node tools/check-derive.mjs          # 77 derivation, filter, URL-state and performance checks
node tools/check-sections.mjs        # 137 section, experience-map, chart, lifecycle and privacy-in-DOM checks
node tools/check-phase6.mjs          # 118 response, complaint-pattern and 90-day agenda checks
node tools/check-phase7.mjs          # 123 review-explorer, pagination, search and escaping checks
node tools/serve.mjs 8080            # local preview — serves ONLY git-tracked files
```

Run the first three before publishing. `verify` must be run after `build`, since it
checks the emitted files against the canonical ones.

**Use `tools/serve.mjs` for local preview, not a generic static server.** A generic
server (`python3 -m http.server`) serves the filesystem, so it exposes the gitignored
private canonical data — verified: it returns 200 for `data/reviews.enriched.json`.
`tools/serve.mjs` serves only what `git ls-files` reports, so private files return 404
exactly as they would on Pages. The same hazard applies to any deploy that copies the
working tree (rsync, scp, FTP); only git-based publication is safe.

## Transformations

### Structural

| Change | Reason |
|---|---|
Field allowlist projection | New scraper fields cannot leak by default |
Ratings cast to integers | 24 canonical records carried float ratings (`5.0`) |
`ratingDistribution` coalesced to five integer buckets | Canonical had split keys (`"1"`: 119 and `"1.0"`: 3), which would render ten bars. Published: 1★ 122, 2★ 29, 3★ 68, 4★ 188, 5★ 693 |
`clientId` reconciled | `client.json` said `leisure-land-sri-lanka`, `analysis.json` said `leisure-land-lk`. The identity file wins; both spellings recorded in `BUILD.json` |
All published strings NFKC-normalised | The corpus contains a name written in styled Unicode (mathematical alphanumerics). NFKC folds these to ASCII so name matching cannot be bypassed by decorative text |

### Flags — recomputed, not copied

One definition of "critical" holds everywhere: **rating ≤ 2, all sources, written
and star-only reviews both counted**.

| Published flag | Rule | Count |
|---|---|---|
`critical_review` | rating ≤ 2 | 151 |
`critical_review_with_text` | rating ≤ 2 and has written text | 113 |
`unanswered_critical_review` | rating ≤ 2 and no owner response | 127 |
`star_only_review` | no written text | 446 |
`operational_risk` | carried over from canonical | 17 |
`date_clustered_complaint` | canonical `possible_shared_incident`, renamed | 45 |
`low_confidence` | written review with overall sentiment confidence ≤ 0.75 | 126 |

The canonical `critical_review` flag counted only 113 while
`unanswered_critical_review` counted 127, leaving 37 reviews marked unanswered-critical
without being marked critical. Recomputing removes that contradiction.

`low_confidence` excludes star-only reviews. All 446 of them carry confidence `1.0`,
which encodes certainty that there is no text rather than certainty about sentiment;
including them would rank the least informative records as the most certain. The flag
is available in the review explorer and methodology only. It is never used in
executive metrics or management priority.

`rating_text_mismatch` is **not published**. The classifier uses the star rating as a
prior on sentiment, so sentiment cannot contradict the rating — across 1100 records
there are zero polarity conflicts. Subrating disagreement (41 reviews) and
theme-sentiment disagreement (34 reviews) exist in the data but measure different
concepts and are deliberately not merged under this label. Any future version requires
manual validation first.

### Withheld entirely

| Withheld | Reason |
|---|---|
`reviewer.displayName`, `reviewer.reviewCount`, `reviewer.isLocalGuide` | Reviewer names and profile metadata |
`sourceUrl` | Direct source review links re-identify the reviewer via the public review page |
`originalText` | Untranslated wording, not needed by any view |
`classification.themes[].matchedTerms` | Exposes taxonomy internals |
`classification.incidentClusterId` | Superseded by the complaint-pattern model |
Taxonomy keyword lists | Only `id → label` pairs are published, which makes browser-side classification structurally impossible rather than merely discouraged |
`staff_recognition` theme | Named-person analysis. Removed from records, theme map, narrative and actions (15 themes published, not 16) |
`actionBoard.priorityScore` | No composite ranking is published |
`incidentClusters[].confidence` | A value of 0.95 beside a cluster reads as proof |
`client.imageUrl` | Hotlinked `googleusercontent` asset |

Each of these is listed in the published `method.excludedFromPublicBuild`, so the
omissions are disclosed rather than silent. The verifier asserts both that the fields
are absent **and** that they remain documented.

## Redaction

Applied to every published string: review text, owner responses, free-text context
values, and theme evidence quotes. Order matters — contact details are removed
**first**, because an email local-part often contains a name, and
redacting names first would fragment the address past recognition.

| Rule | Behaviour | Substitutions |
|---|---|---|
Role adjacent to the name | Name removed, role kept: *"The life guard NAME was good"* → *"The life guard was good"* | 35 |
Role known elsewhere in the text | *"NAME helped us"* → *"The lifeguard helped us"* | 66 |
Otherwise | *"welcomed by NAME"* → *"welcomed by a staff member"* | 162 |
Reviewer name in the owner response | *"Dear NAME,"* → *"Dear guest,"* | 33 |
Contact details | Email → `[contact detail removed]` | 1 |

198 strings changed, 297 substitutions total.

Supporting behaviour: honorifics are consumed with the name (`Mr.`, `Miss`, and
Sinhala `anna`/`ayya`/`maama`); praise lists collapse (four names in one sentence → *"several staff members"*); a determiner already in the source is not
duplicated (*"the NAME"* → *"the staff member"*, not *"the a staff member"*);
appositive commas left by a deletion are removed; and a word left at a sentence start
by a deletion is capitalised — but only there, since this corpus is full of naturally
lowercase sentence starts that must not be rewritten.

Reviewer-name redaction is driven by that record's own canonical `displayName`, not by
guesswork. This matters: owner responses greet reviewers by name, so dropping the
`reviewer` field alone would still have published reviewer names inside the replies.

Public excerpts are labelled **"lightly redacted for privacy."** Because direct source
URLs are withheld, the published build does not allow excerpts to be independently
verified against their source, and it does not claim otherwise.

## Name discovery and its limits

`private/redaction-names.json` lists 21 individuals across 33 name forms. `data/taxonomy.json`
supplied only 6 of them; the rest came from sweeping review text and owner responses,
including one surname that appears in two different spellings and one truncated form of
a full name.

**A hand-curated list is not provably complete.** Every sweep of this corpus surfaced
more names, and names also reach unexpected places: one leaked into a committed
`.claude/settings.json` because a stored shell-permission entry quoted a debugging
command containing a staff name. Three mitigations are in place:

1. The verifier re-runs the discovery heuristics against the **published** text, so a
   missed name adjacent to an honorific or a role word fails the build rather than
   shipping quietly.
2. The verifier asserts every published string is already NFKC-normalised, closing the
   styled-Unicode bypass permanently instead of relying on the name list catching each
   variant.
3. The verifier sweeps **every git-tracked file**, not just `public/`, for identified
   names. This is what caught the `analysis.json` evidence quote, a stale shell-permission entry
   in `.claude/settings.json`, and real names used as examples in this project's own
   documentation and unit tests — none of which a check scoped to `public/` would see.

Residual risk: a name that appears with no honorific, no adjacent role word, and no
other cue would not be detected by either the sweep or the heuristics. Names are also
matched case- and diacritic-insensitively via confusable character classes, but an
adversarially misspelled name would still pass. An all-caps heuristic was tried and
removed — this corpus shouts for emphasis (`COCKROACHES`, `NO WORDS TO SAY`), so it
produced only false positives and no true ones.

## Verification

`tools/verify-public-data.mjs` runs 72 checks in 12 groups: canonical integrity,
staff-name absence, reviewer-name absence, residual-name discovery and Unicode
normalisation, withheld fields, complaint-pattern wording, rating and record
integrity, reproduction of canonical figures, the derived flag, themes and priority,
rating-presentation separation, redaction disclosure, and the git publication boundary.

Name matching in the verifier is **deliberately independent** of the builder's. The
builder expands names into Unicode-confusable character classes; the verifier strips
published text to NFKD, removes combining marks and case-folds, then looks for plain
ASCII names. A blind spot in one method cannot hide a leak from the other — this is
how the styled-Unicode leak was caught after the builder had already reported success.

Arithmetic integrity is checked by reproducing canonical figures from the published
records: blended average 4.183, 141 owner responses, 151 critical, 127 unanswered,
654 written.

## Rating presentation

Three separate objects under `dataset`, so no view can present one as another:

- `googlePublished` — score 4.2 from 1089 reviews, as published by Google. Google only.
- `googleCaptured` — 1076 Google reviews in this dataset; 13 (1.2%) not captured.
- `blended` — 4.183 across all 1100 records (Google 1076 + Tripadvisor 24). This
  dataset's own figure. It is not the Google rating and does not appear on Google.

## Complaint patterns

Canonical `incidentClusters` are published as **date-clustered complaint patterns**,
carrying window, complaint count, shared themes and review IDs. Confidence scores are
dropped. A mandatory uncertainty statement travels with the data, and the verifier
fails if it is missing, too short, or fails to deny a shared incident, duplication and
coordination. No authored label, key or flag uses the word "incident"; where it appears
in published text it is a reviewer's or the owner's own wording.

## Narrative and filters

Authored content — headline, strengths, risks, recommended actions, owners, success
measures, limitations — is published verbatim from `analysis.json` and always describes
the full dataset. It carries `appliesTo: "full dataset"` and a `filterNotice` that the
interface must show whenever a filter is active. Quantitative aggregates are recomputed
in the browser from the preclassified public records; no classification happens client-side.
