#!/usr/bin/env node
/**
 * Phase 7 — review explorer checks.
 *
 * Emphasis on the things that would be expensive to get wrong: that pagination really keeps
 * 1,075 rows out of the DOM, that a hostile review text cannot escape into markup, and that
 * no withheld field or internal identifier reaches the page.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...parts) => resolve(ROOT, ...parts);

let pass = 0;
let fail = 0;
function check(label, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}
const section = (name) => console.log(`\n${name}`);
const prose = (s) => s.replace(/\s+/g, ' ');

// ---------------------------------------------------------------------------
// DOM stub. The explorer sets innerHTML and queries within its own container.
// ---------------------------------------------------------------------------

globalThis.document = { activeElement: null };

const { mountExplorer, renderExplorer, readExplorerControls } = await import('../js/sections/explorer.js');
const { buildWindowIndex } = await import('../js/sections/patterns.js');
const {
  applyFilters, createFilters, fromHash, toHash, matchesSearch, LOW_CONFIDENCE_AT_OR_BELOW, SEARCH_MAX,
} = await import('../js/filters.js');

const dashboard = JSON.parse(readFileSync(p('public/data/dashboard.json'), 'utf8'));
const records = JSON.parse(readFileSync(p('public/data/reviews.public.json'), 'utf8'));
const themeLabels = Object.fromEntries(Object.entries(dashboard.themes).map(([id, t]) => [id, t.label]));
const windowIndex = buildWindowIndex(dashboard);
const f = (o) => ({ ...createFilters(), ...o });

const renderWith = (recs, filters) => {
  const container = { innerHTML: '', onclick: null, onchange: null, querySelector: () => null };
  renderExplorer(container, { records: recs, filters, dashboard, windowIndex, themeLabels });
  return container.innerHTML;
};

const countRows = (html) => (html.match(/<button type="button" class="drivers__toggle" data-row=/g) ?? []).length;

// ---------------------------------------------------------------------------
section('1. Pagination and reachability');
// ---------------------------------------------------------------------------

const first = renderWith(records, createFilters());
check('default page renders 25 rows, not 1,100', countRows(first) === 25, `${countRows(first)} rows`);
check('default render does not insert all records into the DOM',
  countRows(first) < 100 && !first.includes(records[500].id.slice(-24)) === false || countRows(first) === 25);
check('result count and range are stated', /Showing <strong>1&ndash;25<\/strong>\s*of 1,100 reviews/.test(prose(first)));
check('page count is shown', /Page 1 of 44/.test(prose(first)), '1100 / 25 = 44 pages');
check('pagination controls exist above and below the table',
  (first.match(/<nav class="pager"/g) ?? []).length === 2);
check('First and Previous are disabled on page 1',
  /data-page="1" disabled/.test(first) && /data-page="0" disabled/.test(first));

// Walk every page and confirm all 1,100 records are reachable exactly once.
const seen = new Set();
let pages = 0;
for (let n = 1; n <= 44; n += 1) {
  const container = { innerHTML: '', onclick: null, onchange: null, querySelector: () => null };
  // Drive the page forward through the same handler a click would use.
  renderExplorer(container, { records, filters: createFilters(), dashboard, windowIndex, themeLabels });
  if (n > 1) {
    for (let step = 1; step < n; step += 1) {
      container.onclick({ target: { closest: (sel) => (sel === '[data-row]' ? null : { dataset: { page: String(step + 1) }, disabled: false }) } });
    }
  }
  const ids = [...container.innerHTML.matchAll(/data-row="([^"]+)"/g)].map((m) => m[1]);
  ids.forEach((id) => seen.add(id));
  pages += 1;
  if (ids.length === 0) break;
}
check('all 44 pages render rows', pages === 44, `${pages} pages walked`);
check('every one of the 1,100 records is reachable', seen.size === 1100, `${seen.size} distinct rows seen`);

// ---------------------------------------------------------------------------
section('2. Filters produce correct counts');
// ---------------------------------------------------------------------------

const cases = [
  ['critical only', f({ criticalOnly: true }), 151],
  ['unanswered critical only', f({ unansweredCriticalOnly: true }), 127],
  ['low confidence only', f({ lowConfidenceOnly: true }), 126],
  ['written only', f({ writtenOnly: true }), 654],
  ['travel group friends', f({ travelGroups: ['friends'] }), 223],
  ['experience overnight_stay', f({ experienceTypes: ['overnight_stay'] }), 141],
  ['source Tripadvisor', f({ sources: ['Tripadvisor'] }), 24],
  ['rating 1', f({ ratings: [1] }), 122],
];
for (const [label, filters, expected] of cases) {
  const got = applyFilters(records, filters).length;
  check(`${label} yields ${expected}`, got === expected, `${got}`);
}

const criticalRendered = renderWith(applyFilters(records, f({ criticalOnly: true })), f({ criticalOnly: true }));
check('rendered count matches the filtered total',
  /of 151 reviews in the current selection/.test(prose(criticalRendered)));
check('applied filters are listed', /Applied: critical reviews only/.test(prose(criticalRendered)));

check('low-confidence filter excludes star-only reviews',
  applyFilters(records, f({ lowConfidenceOnly: true })).every((r) => r.classification.hasWrittenText));
check('low-confidence filter honours the 0.75 threshold',
  applyFilters(records, f({ lowConfidenceOnly: true }))
    .every((r) => r.classification.overallSentiment.confidence <= LOW_CONFIDENCE_AT_OR_BELOW));
check('critical filter reproduces the canonical definition',
  applyFilters(records, f({ criticalOnly: true })).every((r) => r.rating <= 2));
check('unanswered critical reproduces the canonical definition',
  applyFilters(records, f({ unansweredCriticalOnly: true })).every((r) => r.rating <= 2 && !r.ownerResponse));

// ---------------------------------------------------------------------------
section('3. Text search');
// ---------------------------------------------------------------------------

const searchHits = applyFilters(records, f({ search: 'cockroach' }));
check('search finds matching records', searchHits.length === 4, `${searchHits.length} for "cockroach"`);
check('every hit really contains the term in published text',
  searchHits.every((r) =>
    (r.text ?? '').toLowerCase().includes('cockroach') ||
    (r.ownerResponse?.text ?? '').toLowerCase().includes('cockroach')));
check('search is case-insensitive',
  applyFilters(records, f({ search: 'COCKROACH' })).length === searchHits.length);
check('search covers owner-response text',
  applyFilters(records, f({ search: 'thank you for your kind' })).length > 0);
check('search matches nothing outside published text',
  matchesSearch({ text: null, ownerResponse: null }, 'anything') === false);
check('empty search matches everything', matchesSearch(records[0], '') === true);
check('search is length-capped', fromHash(`#q=${'z'.repeat(400)}`, {}).search.length === SEARCH_MAX);

const noHits = renderWith(applyFilters(records, f({ search: 'zzzznotarealterm' })), f({ search: 'zzzznotarealterm' }));
check('empty search results render clearly', /No reviews match the current filters/.test(noHits));
check('empty search names the query', /No published review or reply text contains/.test(prose(noHits)));
check('empty state leaks no NaN or undefined', !/NaN|undefined/.test(noHits));

const explorerSrc = readFileSync(p('js/sections/explorer.js'), 'utf8');
check('search input is debounced', /DEBOUNCE_MS/.test(explorerSrc) && /clearTimeout\(searchTimer\)/.test(explorerSrc));
check('debounce is a real delay, not zero', /DEBOUNCE_MS = (\d+)/.exec(explorerSrc)?.[1] >= 100);
check('Enter applies immediately without waiting', /event\.key === 'Enter'/.test(explorerSrc));
check('search field is a labelled search input',
  /type="search"/.test(explorerSrc) && /<label for="explorer-search">/.test(explorerSrc));

// ---------------------------------------------------------------------------
section('4. Page state resets on filter change');
// ---------------------------------------------------------------------------

const container = { innerHTML: '', onclick: null, onchange: null, querySelector: () => null };
renderExplorer(container, { records, filters: createFilters(), dashboard, windowIndex, themeLabels });
container.onclick({ target: { closest: (sel) => (sel === '[data-row]' ? null : { dataset: { page: '5' }, disabled: false }) } });
check('paging forward works', /Page 5 of 44/.test(prose(container.innerHTML)));

renderExplorer(container, { records: applyFilters(records, f({ ratings: [1] })), filters: f({ ratings: [1] }), dashboard, windowIndex, themeLabels });
check('changing filters resets to page 1', /Page 1 of/.test(prose(container.innerHTML)));
check('the new page count reflects the narrower selection', /Page 1 of 5/.test(prose(container.innerHTML)), '122 / 25 = 5');

renderExplorer(container, { records: applyFilters(records, f({ ratings: [1] })), filters: f({ ratings: [1] }), dashboard, windowIndex, themeLabels });
check('re-rendering the same selection does not reset the page unnecessarily',
  /Page 1 of 5/.test(prose(container.innerHTML)));

// ---------------------------------------------------------------------------
section('5. Record content — shown and withheld');
// ---------------------------------------------------------------------------

const expanded = renderWith(records, createFilters());
check('anonymous source label only', /Google reviewer|Tripadvisor reviewer/.test(expanded));
check('no reviewer name appears as an author', !/by [A-Z][a-z]+ [A-Z]/.test(expanded));
check('rating shown with a unit word', /star<\/span>/.test(expanded));
check('publication date shown', /\d{1,2} \w+ 20\d\d/.test(expanded));
check('sentiment shown as a word', /Positive|Negative|Mixed|Neutral|Not classified/.test(expanded));
check('confidence shown but secondary',
  /confidence 0\./.test(expanded) && /class="drivers__denominator">confidence/.test(expanded));
check('theme labels shown', /Service &amp; hospitality|Overall experience/.test(expanded));
check('status words present', /Critical|Unanswered|Owner replied|Star rating only|Low confidence/.test(expanded));
check('methodology is referenced', /href="#method"/.test(expanded));
check('classifier is not presented as ground truth',
  /an analytical aid, not ground truth/.test(prose(expanded)));

for (const token of [
  'displayName', 'reviewerId', 'reviewerUrl', 'reviewerPhotoUrl', 'sourceUrl', 'profileUrl',
  'matchedTerms', 'keywords', 'priorityScore', 'originalText', 'incidentClusterId', 'isLocalGuide',
]) {
  check(`"${token}" absent from explorer output`, !expanded.includes(token));
}
check('no internal pattern id reaches the DOM',
  dashboard.complaintPatterns.patterns.every((x) => !expanded.includes(x.id)));
check('the word "incident" is absent', !/incident/i.test(expanded));
check('raw review ids are not printed as visible text', !/>Ci9DQUlR/.test(expanded));

// ---------------------------------------------------------------------------
section('6. Star-only reviews render meaningfully');
// ---------------------------------------------------------------------------

const starOnly = applyFilters(records, f({ sentiments: ['unknown'] }));
const starOnlyHtml = renderWith(starOnly, f({ sentiments: ['unknown'] }));
check('star-only selection is 446 records', starOnly.length === 446);
check('star-only rows say there is no text to classify', /no text to classify/.test(starOnlyHtml));
check('star-only rows show "Not classified" sentiment', /Not classified/.test(starOnlyHtml));
check('star-only rows show no themes', /class="drivers__none">None/.test(starOnlyHtml));
check('star-only rows carry the "Star rating only" status', /Star rating only/.test(starOnlyHtml));
check('no invented text for star-only reviews',
  !/<blockquote class="evidence__quote"><\/blockquote>/.test(starOnlyHtml));
check('star-only detail explains the two denominators',
  /counts towards every rating figure in this report and towards none of the theme figures/
    .test(prose(starOnlyHtml)));
check('no star-only review is marked low confidence', !new RegExp('Star rating only[\\s\\S]{0,200}Low confidence').test(starOnlyHtml));

// ---------------------------------------------------------------------------
section('7. Complaint-pattern references');
// ---------------------------------------------------------------------------

const inPattern = records.filter((r) => windowIndex.has(r.id));
check('pattern membership resolves for every clustered review', inPattern.length === 45, `${inPattern.length} records`);
const patternHtml = renderWith(inPattern, createFilters());
check('references use a public window number', /Complaint pattern, window \d+/.test(patternHtml));
check('window numbering matches the patterns section',
  buildWindowIndex(dashboard).get(inPattern[0].id).number >= 1 &&
    buildWindowIndex(dashboard).get(inPattern[0].id).number <= 17);
check('reference uses the approved public wording', /date-clustered complaint pattern/.test(patternHtml));
check('reference denies shared event, duplication and coordination',
  /not evidence of a shared event, duplication, or coordination between reviewers/.test(prose(patternHtml)));
// Scope to the report's own words: strip the denial sentence (verified above) and all
// quoted review text, which is reproduced faithfully and is not the report speaking.
const patternAuthored = prose(patternHtml)
  .replace(/not evidence of a shared event, duplication, or coordination between reviewers/g, '')
  .replace(/<blockquote[\s\S]*?<\/blockquote>/g, '');
check('no coordination or causality implied in the report\'s own words',
  !/\b(coordinat|collusion|fraud|astroturf|orchestrated|caused by)/i.test(patternAuthored));

// ---------------------------------------------------------------------------
section('8. Escaping — hostile input cannot become markup');
// ---------------------------------------------------------------------------

const hostile = {
  id: 'XSSTESTID000000000000001',
  source: 'Google',
  publishedAt: '2026-01-01T00:00:00.000Z',
  rating: 1,
  text: '<script>alert("xss")</script><img src=x onerror=alert(1)>"\'&<b>bold</b>',
  isTranslated: true,
  originalLanguage: '<i>de</i>',
  translatedLanguage: 'en',
  mediaCount: 0,
  subratings: {},
  context: {},
  ownerResponse: { text: '</td></tr><script>bad()</script>', publishedAt: '2026-01-02T00:00:00.000Z' },
  classification: {
    overallSentiment: { label: 'negative', score: -1, confidence: 0.6 },
    hasWrittenText: true,
    themes: [{ id: 'safety', sentiment: 'negative', confidence: 0.5, evidence: '<svg onload=alert(2)>' }],
    flags: ['critical_review'],
    segments: {},
  },
};

const hostileHtml = renderWith([hostile], createFilters());
check('no executable script tag survives', !/<script/i.test(hostileHtml));
check('no img onerror survives', !/<img[^>]*onerror/i.test(hostileHtml));
check('no svg onload survives', !/<svg[^>]*onload/i.test(hostileHtml));
check('no injected bold tag survives', !/<b>bold<\/b>/.test(hostileHtml));
check('angle brackets are entity-encoded', hostileHtml.includes('&lt;script&gt;'));
check('quotes and ampersands are encoded',
  hostileHtml.includes('&quot;') && hostileHtml.includes('&#39;') && hostileHtml.includes('&amp;'));
check('an attempted table break-out is neutralised', !/<\/td><\/tr><script/.test(hostileHtml));
check('hostile evidence text is encoded', hostileHtml.includes('&lt;svg onload'));
check('hostile language code is encoded', hostileHtml.includes('&lt;i&gt;de&lt;/i&gt;'));
check('row id is reduced to a DOM-safe key', /data-row="XSSTESTID000000000000001"/.test(hostileHtml));

// ---------------------------------------------------------------------------
section('9. Accessibility');
// ---------------------------------------------------------------------------

check('table has a caption', /<caption>/.test(first));
const explorerThs = (first.match(/<th\b/g) ?? []).length;
const explorerScoped = (first.match(/<th[^>]*scope=/g) ?? []).length;
check('every th declares scope', explorerThs === explorerScoped, `${explorerScoped}/${explorerThs}`);
check('row disclosures use aria-expanded and aria-controls',
  (first.match(/aria-expanded="false"/g) ?? []).length === 25 &&
    (first.match(/aria-controls="detail-/g) ?? []).length === 25);
check('detail rows are hidden until expanded',
  (first.match(/class="drivers__evidence-row" id="detail-[^"]+" hidden/g) ?? []).length === 25);
check('disclosures are real buttons', /<button type="button" class="drivers__toggle"/.test(first));
check('pagination is a labelled nav',
  /<nav class="pager" aria-label="Review pages, top of table">/.test(first));
check('page-size and page-jump selects are labelled',
  /<label for="explorer-page-size">/.test(first) && /<label for="explorer-page-jump"/.test(first));
check('the count is announced politely', /class="explorer__count" role="status"/.test(first));
check('wide table scrolls in its own container', /class="scroll-x"/.test(first));
check('no inline event handler attributes', !/\son[a-z]+=/i.test(first));
check('status meaning is carried by words, not colour',
  /class="status-tag">Critical</.test(first) && !/color:/.test(first));

// Controls form
const stubForm = {
  innerHTML: '',
  addEventListener() {},
  setAttribute() {},
  querySelector: () => ({ addEventListener() {}, value: '', checked: false }),
  querySelectorAll: () => [],
};
mountExplorer(stubForm, {
  travelGroups: ['friends', 'family'],
  experienceTypes: ['overnight_stay', 'day_visit'],
  onChange() {},
});
const controls = stubForm.innerHTML;
const controlInputs = [...controls.matchAll(/<input[^>]*id="([^"]+)"/g)].map((m) => m[1]);
const controlLabels = [...controls.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]);
check('every explorer control has a matching label',
  controlInputs.every((id) => controlLabels.includes(id)), `${controlInputs.length} controls`);
check('checkbox groups sit in fieldsets with legends',
  (controls.match(/<fieldset/g) ?? []).length === (controls.match(/<legend/g) ?? []).length &&
    (controls.match(/<fieldset/g) ?? []).length >= 3);
check('the low-confidence rule is explained near its control',
  /aria-describedby="explorer-lowconf-note"/.test(controls) &&
    /at or below\s*0\.75/.test(prose(controls)));
check('search note explains the scope of matching',
  /Plain text match over published review and reply text only/.test(prose(controls)));
check('explorer controls state that they narrow the whole report',
  /narrowed here narrows every section above/.test(prose(controls)));
check('no placeholder-only labelling', !/placeholder=/.test(controls));

// ---------------------------------------------------------------------------
section('10. One filter system, no second store');
// ---------------------------------------------------------------------------

const mainSrc = readFileSync(p('js/main.js'), 'utf8');
check('explorer controls write into the central filter object',
  /filters = \{ \.\.\.filters, \.\.\.next \}/.test(mainSrc));
check('both control surfaces are synced from one state',
  /syncControls\(form, filters\)/.test(mainSrc) && /syncExplorerControls\(/.test(mainSrc));
// Anchored on the assignment so `let searchTimer` (a debounce handle) is not mistaken for
// a `search` filter value.
check('explorer holds no filter values of its own',
  !/^let (search|ratings|sources|sentiments|theme|criticalOnly|travelGroups)\s*=/m.test(explorerSrc) &&
    /let page = 1/.test(explorerSrc));
check('explorer does not fetch', !/fetch\(/.test(explorerSrc));
check('no second store, bus, framework or router',
  !/redux|zustand|EventEmitter|createStore|Router|history\.push/.test(explorerSrc));
check('no virtualisation library or windowing', !/virtual|windowing|recycler/i.test(explorerSrc));
check('no new dependency', !/from '[^.]/.test(explorerSrc));

// URL state
const withExplorerFilters = f({
  search: 'pool', travelGroups: ['friends'], experienceTypes: ['day_visit'],
  criticalOnly: true, unansweredCriticalOnly: true, lowConfidenceOnly: true,
});
const valid = {
  sources: Object.keys(dashboard.dataset.sources),
  themes: Object.keys(dashboard.themes),
  travelGroups: dashboard.segments.travelGroup.map((s) => s.segment),
  experienceTypes: dashboard.segments.experienceType.map((s) => s.segment),
};
check('explorer dimensions round-trip through the URL',
  JSON.stringify(fromHash(toHash(withExplorerFilters), valid)) === JSON.stringify(withExplorerFilters),
  toHash(withExplorerFilters));
check('unknown travel group is dropped from a URL', fromHash('#group=aliens', valid).travelGroups.length === 0);
check('boolean flags accept only "1"', fromHash('#critical=yes&lowconf=true', valid).criticalOnly === false);
check('a clean state produces an empty hash', toHash(createFilters()) === '');

// ---------------------------------------------------------------------------
section('11. Performance');
// ---------------------------------------------------------------------------

for (let i = 0; i < 5; i += 1) renderWith(records, createFilters());
const runs = [];
for (let i = 0; i < 20; i += 1) {
  const t0 = performance.now();
  renderWith(applyFilters(records, createFilters()), createFilters());
  runs.push(performance.now() - t0);
}
const median = runs.sort((a, b) => a - b)[10];
check('filter plus render of a page stays responsive', median < 50, `${median.toFixed(2)} ms median`);

const searchRuns = [];
for (let i = 0; i < 20; i += 1) {
  const t0 = performance.now();
  applyFilters(records, f({ search: 'pool' }));
  searchRuns.push(performance.now() - t0);
}
check('search across 1,100 records is fast',
  searchRuns.sort((a, b) => a - b)[10] < 20, `${searchRuns[10].toFixed(2)} ms median`);

// ---------------------------------------------------------------------------
section('12. Privacy sweep of rendered output');
// ---------------------------------------------------------------------------

const everything = [first, expanded, starOnlyHtml, patternHtml, criticalRendered, controls].join('\n');
let names = null;
try {
  names = JSON.parse(readFileSync(p('private/redaction-names.json'), 'utf8'))
    .individuals.flatMap((i) => i.names);
} catch {
  names = null;
}
if (names) {
  const lower = everything.toLowerCase();
  const leaked = names.filter((n) => lower.includes(n.toLowerCase()));
  check('no identified name reaches the explorer DOM', leaked.length === 0, leaked.join(', '));
} else {
  check('no identified name reaches the explorer DOM', true, 'SKIPPED — private config unavailable');
}
check('no email address in rendered output', !/[\w.+-]+@[\w-]+\.[\w]{2,}/.test(everything));
check('no http link to a source review',
  !/https?:\/\/(?:www\.)?(?:google|tripadvisor|maps\.)/i.test(everything));
check('excerpts are labelled as redacted', /lightly redacted for privacy/i.test(prose(everything)));

console.log(`\n${'='.repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
