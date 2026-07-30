# Review Intelligence

A static management report over 1,100 customer reviews for a single client, built to be
read by that client rather than by an analyst. It turns a scraped review corpus into an
evidence-backed document: what the ratings say, what people write about, what is going
unanswered, and what to do about it — with every figure traceable to the records behind it.

The whole site is HTML, CSS and vanilla ES modules. No framework, no build step for the
site itself, no package manager, no runtime dependency on any third party.

---

## Local preview

```bash
node tools/serve.mjs 8080
# then open http://127.0.0.1:8080/
```

**Use this server, not a generic one.** `tools/serve.mjs` serves only files that
`git ls-files` reports, which is exactly what GitHub Pages would publish. A generic static
server (`python3 -m http.server`) serves the filesystem instead and will happily hand out
the gitignored canonical data — verified: it returns `200` for
`data/reviews.enriched.json`, which contains 1,100 reviewer names.

Requires Node 18+. Nothing to install.

---

## Folder structure

```
index.html               the report shell: executive opening, 11 sections, contents rail, filter band
robots.txt               crawler guidance only (see Privacy boundary)
css/
  tokens.css             design tokens: primitive -> semantic -> component
  base.css               reset, typography, focus, motion, print
  report.css             layout and components
js/
  main.js                the only module that fetches; owns filter state
  derive.js              pure aggregation over preclassified records
  filters.js             filter defaults, application, URL round-trip
  format.js              number and date formatting
  charts.js              Chart.js lifecycle, tokens, no animation
  sections/*.js          one render function per report section
vendor/
  chart.umd.min.js       Chart.js 4.4.1, pinned and hashed
  PROVENANCE.md          version, source, SHA-256, licence
data/                    CANONICAL inputs (mostly private — see below)
public/data/             GENERATED public assets, the only data the site loads
tools/                   build, preview and check scripts
docs/                    data model, classification method, data pipeline
```

---

## Canonical versus public data

Two distinct sets of files, and the distinction is the privacy model.

**Canonical** files under `data/` are the source of truth. They contain reviewer names,
staff names and scraper metadata. They are **never** loaded by the site and, with one
exception, never committed:

| File | Committed | Why |
|---|---|---|
`data/client.json` | yes | verified free of reviewer and staff names |
`data/analysis.json` | **no** | one theme evidence quote names a staff member |
`data/taxonomy.json` | **no** | staff names appear as classifier keywords |
`data/reviews.enriched.json` | **no** | 1,100 reviewer display names |
`source-data/` | **no** | raw scraper export: reviewer IDs, profile and photo URLs |
`private/redaction-names.json` | **no** | the list of identified individuals |
`build-reports/` | **no** | pre-redaction text, kept for audit |

**Public** files under `public/data/` are generated, sanitised and allowlisted. They are
the only data the browser ever sees:

- `dashboard.json` — aggregates, authored narrative, method (~116 KB)
- `reviews.public.json` — 1,100 records, field-allowlisted and redacted (~1.7 MB)
- `BUILD.json` — input hashes, thresholds, transformation list

Because three of four canonical inputs are private, **the build is not reproducible from
the public repository alone.** Provenance is preserved instead: `BUILD.json` records the
SHA-256 of every input, so any published figure traces to the exact file that produced it.

### Build the public data

```bash
node tools/build-public-data.mjs
node tools/verify-public-data.mjs   # must pass before publishing
```

The build reads canonical files and never writes to them. It hashes all four before and
after and aborts if a single byte changed.

---

## Privacy boundary

What the build removes, and why, is documented in full in
[docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md). In short:

- Reviewer names, IDs, profile URLs and photo URLs are **not published**. Neither are
  direct source-review URLs, which would re-identify a reviewer via the public review page.
- Staff and owner names are redacted from review text and replaced with a neutral role
  ("a staff member", "the lifeguard"). 21 individuals across 33 name forms; 198 strings
  changed across 297 substitutions.
- A reviewer's own name is removed from the owner reply that greets them — dropping the
  reviewer field alone would have left names in the replies.
- Contact details are removed. Taxonomy keywords, matched terms and internal cluster ids
  are never published.
- Excerpts are labelled "lightly redacted for privacy", and the report does **not** claim
  they are independently verifiable, because source URLs are withheld.

`robots.txt` and the `noindex` meta tag are **crawler guidance only**. They are not access
control and not a privacy measure: anything served is public to anyone with the URL. Note
that on a GitHub Pages *project* site, `robots.txt` is served under `/repository-name/` and
is therefore **not read by crawlers** — only a domain-root `robots.txt` is. The per-page
`noindex` meta tag is the control that actually applies.

---

## GitHub Pages deployment

The repository must be public for free GitHub Pages. Everything committed becomes a
fetchable URL — including `docs/` and `tools/` — which is acceptable only because the
whole-repo name sweep verifies no tracked file contains an identified name.

1. Confirm the working tree is clean and the checks pass (see the checklist below).
2. Create the repository on GitHub and add it as a remote.
3. Commit and push to `main`.
4. In **Settings → Pages**, set *Source* to **Deploy from a branch**, branch `main`,
   folder **`/ (root)`**.
5. Wait for the first deployment, then open
   `https://<user>.github.io/<repository-name>/`.

All asset paths are relative, so the site works under a project subpath. This was verified
by serving the tracked files under `/review-intelligence-dashboard/` and loading the page
in Chrome: every asset returned 200, the data loaded, and all sections rendered.

---

## Replacing the data for a future client

The report is client-agnostic; only the canonical inputs change.

1. Put the new client's four canonical files in `data/`, matching the shapes in
   [docs/DATA_MODEL.md](docs/DATA_MODEL.md) and
   [docs/CLASSIFICATION_METHOD.md](docs/CLASSIFICATION_METHOD.md).
2. **Rebuild the redaction list.** `private/redaction-names.json` is specific to this
   client's staff. Sweep the new corpus for staff and owner names before publishing
   anything — see "Name discovery and its limits" in
   [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md). This is the step most likely to be
   skipped and the most damaging to skip.
3. Confirm `.gitignore` still excludes every name-bearing canonical file for the new data.
4. `node tools/build-public-data.mjs`
5. `node tools/verify-public-data.mjs` — the whole-repo name sweep must report zero.
6. Re-run the remaining check suites, then preview locally before pushing.

Client name, categories, location and source counts are read from `client.json`; the
report title and masthead follow automatically. The single client accent colour is one
token, `--client-accent` in `css/tokens.css`.

---

## Classification limitations

The theme and sentiment labels come from an offline, deterministic classifier documented
in [docs/CLASSIFICATION_METHOD.md](docs/CLASSIFICATION_METHOD.md). Nothing is classified in
the browser. The report states these limits in its own Method section, and they are real:

- **Semantic coverage is 59.5%.** Only 654 of 1,100 reviews contain text. Theme figures use
  the 654 as their denominator; rating figures use all 1,100. The two are never mixed.
- **The classifier is a first pass, not ground truth.** It uses keyword and phrase rules
  with the star rating as a sentiment prior. Sarcasm, implicit meaning and unusual phrasing
  are misread.
- **126 written reviews carry low-confidence sentiment** (≤ 0.75). The flag appears in the
  explorer and methodology only, and never in executive metrics or priorities.
- **`rating_text_mismatch` is not published.** Because the rating is a prior on sentiment,
  sentiment cannot contradict the rating — there are zero polarity conflicts by
  construction. Subrating and theme-sentiment disagreement exist but measure different
  things and were not merged under a misleading label.
- **Response latency is not reported.** Five of 141 owner replies are dated *before* the
  review they answer, one by 194 days. The timestamps cannot support a median.
- **Monthly figures are thin.** 45 of 103 months hold fewer than 10 reviews; those are
  marked, and the trend line breaks at the six months with no reviews at all.
- **Date-clustered complaint patterns are not evidence of anything shared.** They record
  only that several complaints were posted close together and share a theme.

### Manual validation is recommended before external use

`docs/CLASSIFICATION_METHOD.md` recommends hand-checking a stratified sample of at least
100 written reviews (20 one-star, 15 two-star, 15 three-star, 20 four-star, 20 five-star,
10 translated or mixed-sentiment) and recording corrections before any precise theme rate
is quoted externally. **This has not been done.** Every theme percentage in the report
should be treated as a first-pass estimate until it has.

---

## Testing

### Automated checks

```bash
node tools/test-redaction.mjs        #  31  redaction rules
node tools/verify-public-data.mjs    #  72  privacy and build integrity
node tools/check-a11y.mjs            # 118  accessibility, responsive, tokens, contrast, art direction
node tools/check-render.mjs          #  47  section render smoke tests, executive opening
node tools/check-derive.mjs          #  77  derivation, filters, URL state, performance
node tools/check-sections.mjs        # 137  sections 1-5, experience map, charts, chart lifecycle
node tools/check-phase6.mjs          # 118  responses, complaint patterns, 90-day agenda
node tools/check-phase7.mjs          # 123  review explorer, pagination, search, escaping
```

### Browser testing actually performed

**Scope note.** The axe-core, layout and screenshot results below were produced against the
build *before* the visual art-direction pass (executive opening, experience map, 90-day
agenda, pull quotes). They have **not** been re-run since. What was re-verified after that
pass, in real Chrome: the rendered markup of the executive opening, the experience map, the
agenda and the pull quotes, screenshotted at 1200 and 1440 px and reviewed by eye. Contrast
for every new token pair is computed from the tokens by `tools/check-a11y.mjs`, including
text on each tinted region; the lowest text pair is 4.63:1 and the lowest graphical pair
3.42:1. **A fresh axe-core run and a repeat of the four-width layout measurement are
outstanding.**

Real Chrome (Windows Chrome via WSL interop), headless, against the local preview server:

- **axe-core 4.10.2 against the rendered DOM** at 375, 768, 1024 and 1440 px —
  **0 violations** at every width. One `incomplete` result remains: axe could not
  automatically determine colour contrast for some nodes. Contrast was therefore computed
  independently from the tokens (see `tools/check-a11y.mjs`); every text pair clears
  4.5:1, the lowest being 4.56:1.
- **Layout measurement at all four widths** — `documentElement.scrollWidth` equals
  `clientWidth` at every width, so there is no horizontal body scroll. Wide tables scroll
  inside their own containers, as intended.
- **Runtime errors** — zero uncaught errors captured while loading and rendering.
- **Subpath loading** — the tracked files were served under
  `/review-intelligence-dashboard/` and rendered correctly in Chrome.
- **Screenshots** at 375, 768, 1024 and 1440 px, reviewed by eye.

### Testing NOT performed

Stated plainly rather than assumed:

- **No screen-reader test.** No JAWS, NVDA or VoiceOver session was run. ARIA attributes,
  landmarks, heading order and disclosure state were verified structurally and by axe,
  which is not the same thing.
- **No manual keyboard walkthrough in a live browser.** Focus order, focus visibility and
  disclosure behaviour were verified in source and by axe rules, not by tabbing through the
  page by hand.
- **No testing in Firefox or Safari**, and none on a real mobile device or touch screen.
- **No classifier validation** — see above.

---

## Deployment checklist

Run through this before pushing. Every item is verifiable, not a judgement call.

```bash
# 1. Rebuild and verify the public data
node tools/build-public-data.mjs
node tools/verify-public-data.mjs

# 2. Run every check suite (all must report 0 failed)
for t in test-redaction check-a11y check-render check-derive \
         check-sections check-phase6 check-phase7; do node tools/$t.mjs | tail -1; done

# 3. Confirm no private file is tracked
git ls-files | grep -E 'reviews\.enriched|taxonomy\.json|analysis\.json|source-data/|private/|build-reports/' \
  && echo "STOP: private file tracked" || echo "OK: no private files tracked"

# 4. Confirm private paths 404 through the preview server, then look at the site
node tools/serve.mjs 8080
```

- [ ] `verify-public-data.mjs` passes, including the whole-repo name sweep
- [ ] All check suites report `0 failed`
- [ ] No private or name-bearing file is tracked, staged, or present in git history
- [ ] `data/analysis.json`, `data/taxonomy.json`, `data/reviews.enriched.json`,
      `source-data/`, `private/`, `build-reports/` are all gitignored
- [ ] `public/data/*.json` all parse
- [ ] Local preview loads with no console errors
- [ ] Private paths return 404 through `tools/serve.mjs`
- [ ] `noindex` meta present in `index.html`
- [ ] Chart.js still matches the hash in `vendor/PROVENANCE.md`
- [ ] Repository visibility and Pages source confirmed
- [ ] For a new client: redaction list rebuilt for that client's staff
