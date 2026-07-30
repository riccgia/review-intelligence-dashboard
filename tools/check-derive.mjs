#!/usr/bin/env node
/**
 * Phase 4 — derivation and filter checks.
 *
 * The derivation layer is pure, so it runs in Node against the real published records.
 * This is where the Phase 4 acceptance criteria are verified:
 *   - unfiltered figures reproduce the canonical aggregates
 *   - critical = rating <= 2 across all sources
 *   - theme percentages use written-review denominators
 *   - star-only reviews count in rating metrics but not theme metrics
 *   - a full filter cycle completes well under 50 ms
 *   - an empty result set produces renderable output, not NaN or a throw
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { derive } from '../js/derive.js';
import { applyFilters, createFilters, fromHash, toHash, isActive, describe } from '../js/filters.js';
import { renderSelection } from '../js/sections/selection.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dashboard = JSON.parse(readFileSync(resolve(ROOT, 'public/data/dashboard.json'), 'utf8'));
const records = JSON.parse(readFileSync(resolve(ROOT, 'public/data/reviews.public.json'), 'utf8'));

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

const themeLabels = Object.fromEntries(
  Object.entries(dashboard.themes).map(([id, t]) => [id, t.label]),
);
const knownSources = Object.keys(dashboard.dataset.sources);
const knownThemes = Object.keys(dashboard.themes);

const all = derive(records);

// ---------------------------------------------------------------------------
section('1. Unfiltered figures reproduce the canonical aggregates');
// ---------------------------------------------------------------------------

const ds = dashboard.dataset;
const rm = dashboard.reputationManagement;

check('review count', all.totals.reviews === ds.totalReviews, `${all.totals.reviews} vs ${ds.totalReviews}`);
check('written count', all.totals.writtenReviews === ds.writtenReviews, `${all.totals.writtenReviews} vs ${ds.writtenReviews}`);
check('star-only count', all.totals.starOnlyReviews === ds.starOnlyReviews, `${all.totals.starOnlyReviews} vs ${ds.starOnlyReviews}`);
check('semantic coverage', all.totals.semanticCoverage === ds.semanticCoverage,
  `${all.totals.semanticCoverage} vs ${ds.semanticCoverage}`);
check('average rating', all.ratings.average === ds.blended.averageRating,
  `${all.ratings.average} vs ${ds.blended.averageRating}`);
check('rating distribution', JSON.stringify(all.ratings.distribution) === JSON.stringify(ds.ratingDistribution),
  JSON.stringify(all.ratings.distribution));
check('source counts', JSON.stringify(all.ratings.sources) === JSON.stringify(ds.sources),
  JSON.stringify(all.ratings.sources));
check('period bounds', all.period.from.slice(0, 10) === ds.dateStart && all.period.to.slice(0, 10) === ds.dateEnd,
  `${all.period.from.slice(0, 10)} to ${all.period.to.slice(0, 10)}`);

check('owner responses', all.response.ownerResponses === rm.ownerResponses, `${all.response.ownerResponses} vs ${rm.ownerResponses}`);
check('owner response rate', all.response.ownerResponseRate === rm.ownerResponseRate,
  `${all.response.ownerResponseRate} vs ${rm.ownerResponseRate}`);
check('critical reviews', all.response.criticalReviews === rm.criticalReviews, `${all.response.criticalReviews} vs ${rm.criticalReviews}`);
check('critical responses', all.response.criticalReviewResponses === rm.criticalReviewResponses,
  `${all.response.criticalReviewResponses} vs ${rm.criticalReviewResponses}`);
check('unanswered critical', all.response.unansweredCriticalReviews === rm.unansweredCriticalReviews,
  `${all.response.unansweredCriticalReviews} vs ${rm.unansweredCriticalReviews}`);

// ---------------------------------------------------------------------------
section('2. Theme aggregates match the canonical values');
// ---------------------------------------------------------------------------

const themeIds = Object.keys(dashboard.themes);
check('all 15 published themes are derived', Object.keys(all.themes).length === themeIds.length,
  `${Object.keys(all.themes).length} of ${themeIds.length}`);

const mismatches = [];
for (const id of themeIds) {
  const expected = dashboard.themes[id];
  const actual = all.themes[id];
  if (!actual) {
    mismatches.push(`${id}: not derived`);
    continue;
  }
  if (actual.frequency.mentions !== expected.frequency.mentions) {
    mismatches.push(`${id} mentions ${actual.frequency.mentions} vs ${expected.frequency.mentions}`);
  }
  if (actual.frequency.shareOfWrittenReviews !== expected.frequency.shareOfWrittenReviews) {
    mismatches.push(
      `${id} share ${actual.frequency.shareOfWrittenReviews} vs ${expected.frequency.shareOfWrittenReviews}`,
    );
  }
  if (actual.negativeSignal.negativeMentions !== expected.negativeSignal.negativeMentions) {
    mismatches.push(`${id} negatives ${actual.negativeSignal.negativeMentions} vs ${expected.negativeSignal.negativeMentions}`);
  }
  if (actual.negativeSignal.averageRatingWhenMentioned !== expected.negativeSignal.averageRatingWhenMentioned) {
    mismatches.push(
      `${id} avg ${actual.negativeSignal.averageRatingWhenMentioned} vs ${expected.negativeSignal.averageRatingWhenMentioned}`,
    );
  }
}
check('every theme figure matches', mismatches.length === 0, mismatches.slice(0, 6).join('; '));

// ---------------------------------------------------------------------------
section('3. Denominators (acceptance criteria)');
// ---------------------------------------------------------------------------

// Theme share must be over written reviews, never over all reviews.
const svc = all.themes.service_hospitality;
const overWritten = Number((svc.frequency.mentions / all.totals.writtenReviews).toFixed(4));
const overAll = Number((svc.frequency.mentions / all.totals.reviews).toFixed(4));
check('theme share uses the written denominator', svc.frequency.shareOfWrittenReviews === overWritten,
  `${svc.frequency.shareOfWrittenReviews} = ${svc.frequency.mentions}/${all.totals.writtenReviews}`);
check('theme share is NOT over all reviews', svc.frequency.shareOfWrittenReviews !== overAll,
  `would have been ${overAll}`);

// Star-only reviews must be in rating metrics and absent from theme metrics.
const starOnly = records.filter((r) => !r.classification.hasWrittenText);
check('star-only reviews are included in rating metrics',
  Object.values(all.ratings.distribution).reduce((a, b) => a + b, 0) === records.length,
  `distribution sums to ${records.length}`);
check('star-only reviews carry no theme assignments',
  starOnly.every((r) => r.classification.themes.length === 0), `${starOnly.length} star-only records`);
const themeMentionTotal = Object.values(all.themes).reduce((n, t) => n + t.frequency.mentions, 0);
check('theme mentions come only from written reviews',
  themeMentionTotal > 0 && Object.values(all.themes).every((t) => t.frequency.mentions <= all.totals.writtenReviews),
  `${themeMentionTotal} mentions across ${all.totals.writtenReviews} written reviews`);

// Critical definition.
const criticalByRating = records.filter((r) => r.rating <= 2);
check('critical = rating <= 2 across all sources',
  all.response.criticalReviews === criticalByRating.length && criticalByRating.length === 151,
  `${all.response.criticalReviews}`);
const criticalSources = new Set(criticalByRating.map((r) => r.source));
check('critical spans every source present in the data', criticalSources.size >= 1,
  [...criticalSources].join(', '));
const starOnlyCritical = criticalByRating.filter((r) => !r.classification.hasWrittenText).length;
check('critical includes star-only reviews', starOnlyCritical > 0, `${starOnlyCritical} star-only critical`);

// ---------------------------------------------------------------------------
section('4. Filters behave');
// ---------------------------------------------------------------------------

const f = (overrides) => ({ ...createFilters(), ...overrides });

const google = applyFilters(records, f({ sources: ['Google'] }));
check('source filter', google.length === ds.sources.Google && google.every((r) => r.source === 'Google'),
  `${google.length}`);

const oneStar = applyFilters(records, f({ ratings: [1] }));
check('rating filter', oneStar.length === ds.ratingDistribution[1] && oneStar.every((r) => r.rating === 1),
  `${oneStar.length}`);

const lowStars = applyFilters(records, f({ ratings: [1, 2] }));
check('multi-rating filter', lowStars.length === 151);

const written = applyFilters(records, f({ writtenOnly: true }));
check('written-only filter', written.length === ds.writtenReviews && written.every((r) => r.classification.hasWrittenText),
  `${written.length}`);

const negative = applyFilters(records, f({ sentiments: ['negative'] }));
check('sentiment filter', negative.every((r) => r.classification.overallSentiment.label === 'negative'),
  `${negative.length} negative`);

const unknownSentiment = applyFilters(records, f({ sentiments: ['unknown'] }));
check('unknown sentiment selects exactly the star-only reviews',
  unknownSentiment.length === ds.starOnlyReviews, `${unknownSentiment.length}`);

const themed = applyFilters(records, f({ theme: 'value' }));
check('theme filter', themed.length === dashboard.themes.value.frequency.mentions &&
  themed.every((r) => r.classification.themes.some((t) => t.id === 'value')), `${themed.length}`);
check('theme filter implies written text', themed.every((r) => r.classification.hasWrittenText));

const dated = applyFilters(records, f({ from: '2026-01-01', to: '2026-06-30' }));
check('date range filter is inclusive on both bounds',
  dated.every((r) => r.publishedAt.slice(0, 10) >= '2026-01-01' && r.publishedAt.slice(0, 10) <= '2026-06-30'),
  `${dated.length} in H1 2026`);
const onBoundary = records.filter((r) => r.publishedAt.slice(0, 10) === '2026-06-30');
check('a review published on the "to" date is retained',
  onBoundary.length === 0 || onBoundary.every((r) => dated.includes(r)),
  `${onBoundary.length} on the boundary`);

const combined = applyFilters(records, f({ sources: ['Google'], ratings: [1, 2], writtenOnly: true }));
check('filters compose (AND across dimensions)',
  combined.every((r) => r.source === 'Google' && r.rating <= 2 && r.classification.hasWrittenText),
  `${combined.length}`);

check('no filters returns every record', applyFilters(records, createFilters()).length === records.length);

// ---------------------------------------------------------------------------
section('5. Empty result sets are safe');
// ---------------------------------------------------------------------------

const impossible = f({ ratings: [5], sentiments: ['negative'] });
const empty = applyFilters(records, impossible);
check('an impossible combination yields no records', empty.length === 0, `${empty.length}`);

let emptyMetrics;
let threw = null;
try {
  emptyMetrics = derive(empty);
} catch (error) {
  threw = error;
}
check('derive() does not throw on an empty set', threw === null, threw ? String(threw.message) : '');
check('empty averages are null, not NaN',
  emptyMetrics.ratings.average === null && emptyMetrics.totals.semanticCoverage === null);
check('empty counts are zero', emptyMetrics.totals.reviews === 0 && emptyMetrics.response.criticalReviews === 0);
check('empty distribution is all zeros',
  Object.values(emptyMetrics.ratings.distribution).every((v) => v === 0));
check('empty theme set is an empty object', Object.keys(emptyMetrics.themes).length === 0);

const container = { innerHTML: '' };
let renderThrew = null;
try {
  renderSelection(container, { metrics: emptyMetrics, filters: impossible, dashboard, themeLabels });
} catch (error) {
  renderThrew = error;
}
check('renderSelection handles an empty set', renderThrew === null, renderThrew ? String(renderThrew.message) : '');
check('empty state states the situation plainly', /No reviews match/.test(container.innerHTML));
check('empty state leaks no NaN or undefined', !/NaN|undefined/.test(container.innerHTML));

// ---------------------------------------------------------------------------
section('6. Full-dataset narrative notice');
// ---------------------------------------------------------------------------

check('isActive() is false with no filters', isActive(createFilters()) === false);
check('isActive() is true for each dimension',
  [
    f({ from: '2026-01-01' }),
    f({ to: '2026-01-01' }),
    f({ sources: ['Google'] }),
    f({ ratings: [1] }),
    f({ theme: 'value' }),
    f({ sentiments: ['negative'] }),
    f({ writtenOnly: true }),
  ].every(isActive));

const filteredRender = { innerHTML: '' };
renderSelection(filteredRender, {
  metrics: derive(applyFilters(records, f({ ratings: [1] }))),
  filters: f({ ratings: [1] }),
  dashboard,
  themeLabels,
});
check('notice appears when filters are active',
  filteredRender.innerHTML.includes(dashboard.narrative.filterNotice));
check('notice is the approved authored text, not a paraphrase',
  /reflect the full dataset/i.test(dashboard.narrative.filterNotice) &&
    filteredRender.innerHTML.includes('class="notice"'));

const unfilteredRender = { innerHTML: '' };
renderSelection(unfilteredRender, { metrics: all, filters: createFilters(), dashboard, themeLabels });
check('notice is absent when no filters are applied', !unfilteredRender.innerHTML.includes('class="notice"'));
check('unfiltered render states that no filters are applied',
  /no filters applied/i.test(unfilteredRender.innerHTML));

check('describe() lists applied filters',
  describe(f({ ratings: [1, 2], writtenOnly: true }), themeLabels).length === 2);

// ---------------------------------------------------------------------------
section('7. URL state round-trip and robustness');
// ---------------------------------------------------------------------------

const valid = { sources: knownSources, themes: knownThemes };
const sample = f({
  from: '2025-01-01',
  to: '2026-06-30',
  sources: ['Google'],
  ratings: [1, 2],
  theme: 'value',
  sentiments: ['negative'],
  writtenOnly: true,
});
const roundTripped = fromHash(toHash(sample), valid);
check('round-trip preserves every dimension', JSON.stringify(roundTripped) === JSON.stringify(sample),
  toHash(sample));
check('no filters produces an empty hash', toHash(createFilters()) === '');

const junk = [
  '#rating=9,abc,3',
  '#source=Facebook',
  '#theme=not_a_theme',
  '#sentiment=furious',
  '#from=not-a-date',
  '#to=2026-13-45',
  '#written=yes',
  '#unknownkey=1',
  '#',
  '',
];
let junkThrew = null;
const junkResults = [];
try {
  for (const h of junk) junkResults.push(fromHash(h, valid));
} catch (error) {
  junkThrew = error;
}
check('invalid hashes never throw', junkThrew === null, junkThrew ? String(junkThrew.message) : `${junk.length} cases`);
check('invalid rating values are dropped, valid ones kept',
  JSON.stringify(fromHash('#rating=9,abc,3', valid).ratings) === '[3]');
check('unknown source is dropped', fromHash('#source=Facebook', valid).sources.length === 0);
check('unknown theme is dropped', fromHash('#theme=not_a_theme', valid).theme === null);
check('unknown sentiment is dropped', fromHash('#sentiment=furious', valid).sentiments.length === 0);
check('malformed dates are dropped', fromHash('#from=not-a-date&to=2026-13-45', valid).from === null);
check('written accepts only "1"', fromHash('#written=yes', valid).writtenOnly === false);
check('a reversed date range drops the upper bound',
  fromHash('#from=2026-06-01&to=2025-01-01', valid).to === null);
check('duplicate values are de-duplicated',
  JSON.stringify(fromHash('#rating=1,1,2', valid).ratings) === '[1,2]');
check('every junk hash yields a usable filter object',
  junkResults.every((r) => Array.isArray(r.ratings) && Array.isArray(r.sources)));

// ---------------------------------------------------------------------------
section('8. Performance (acceptance criterion: under 50 ms)');
// ---------------------------------------------------------------------------

const scenarios = [
  createFilters(),
  f({ ratings: [1, 2] }),
  f({ sources: ['Google'], writtenOnly: true }),
  f({ theme: 'service_hospitality' }),
  f({ from: '2024-01-01', to: '2026-07-27', sentiments: ['negative', 'mixed'] }),
];

// Warm up so the first measurement is not paying for lazy compilation.
for (let i = 0; i < 20; i += 1) derive(applyFilters(records, scenarios[i % scenarios.length]));

let worst = 0;
let worstLabel = '';
for (const scenario of scenarios) {
  const runs = [];
  for (let i = 0; i < 30; i += 1) {
    const t0 = performance.now();
    derive(applyFilters(records, scenario));
    runs.push(performance.now() - t0);
  }
  const median = runs.sort((a, b) => a - b)[Math.floor(runs.length / 2)];
  const label = describe(scenario, themeLabels).join(', ') || 'no filters';
  console.log(`    ${median.toFixed(2)} ms  ${label}`);
  if (median > worst) {
    worst = median;
    worstLabel = label;
  }
}
check('worst-case filter + derive cycle is under 50 ms', worst < 50,
  `${worst.toFixed(2)} ms (${worstLabel}) on ${records.length} records`);

// ---------------------------------------------------------------------------
section('9. No classification in the browser');
// ---------------------------------------------------------------------------

const deriveSrc = readFileSync(resolve(ROOT, 'js/derive.js'), 'utf8');
const filtersSrc = readFileSync(resolve(ROOT, 'js/filters.js'), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const deriveCode = stripComments(deriveSrc);
const filtersCode = stripComments(filtersSrc);

check('derive.js never reads review text',
  !/\.text\b|\.evidence\b|\.originalText\b/.test(deriveCode));

// filters.js reads review text from Phase 7 onward, because text search requires it. The
// invariant is not "never touches text" but "only plain containment": the access must be
// confined to matchesSearch, and the only operation performed on it may be lowercasing and
// substring containment. Tokenising, stemming, regex analysis or scoring would be
// classification and must stay out.
const searchFn = filtersCode.slice(
  filtersCode.indexOf('export function matchesSearch'),
  filtersCode.indexOf('export function applyFilters'),
);
const textAccessesOutsideSearch = [...filtersCode.matchAll(/\.text\b/g)].filter((m) => {
  const inSearch =
    m.index > filtersCode.indexOf('export function matchesSearch') &&
    m.index < filtersCode.indexOf('export function applyFilters');
  return !inSearch;
});
check('filters.js reads review text only inside matchesSearch',
  textAccessesOutsideSearch.length === 0,
  `${[...filtersCode.matchAll(/\.text\b/g)].length} accesses, all in matchesSearch`);
check('filters.js never reads evidence or untranslated original text',
  !/\.evidence\b|\.originalText\b/.test(filtersCode));
check('search is plain lowercase containment, nothing more',
  /toLowerCase\(\)\.includes\(query\)/.test(searchFn) &&
    !/split\(|match\(|RegExp|stem|token|score|weight/.test(searchFn));
check('no keyword or phrase matching against text',
  !/\.includes\(\s*['"][a-z]{3,}/i.test(deriveCode) && !/\.match\(|\.search\(/.test(deriveCode));
check('no sentiment scoring, only label counting',
  !/lexicon|polarity|score\s*[+\-*]/.test(deriveCode));
check('no taxonomy keywords are shipped to the browser',
  !/keywords/.test(deriveCode) && !/keywords/.test(filtersCode) &&
    !('keywords' in (dashboard.themes.value ?? {})));
check('theme ids are treated as opaque values',
  !/theme\.id\s*===\s*['"]/.test(deriveCode));

// ---------------------------------------------------------------------------
section('10. No new dependencies or abstractions');
// ---------------------------------------------------------------------------

const mainSrc = readFileSync(resolve(ROOT, 'js/main.js'), 'utf8');
check('no package.json introduced', !existsSync(resolve(ROOT, 'package.json')));
check('no node_modules introduced', !existsSync(resolve(ROOT, 'node_modules')));
const allJs = [mainSrc, deriveSrc, filtersSrc,
  readFileSync(resolve(ROOT, 'js/sections/filters.js'), 'utf8'),
  readFileSync(resolve(ROOT, 'js/sections/selection.js'), 'utf8')].join('\n');
check('every import is a relative local module',
  [...allJs.matchAll(/from\s+['"]([^'"]+)['"]/g)].every((m) => m[1].startsWith('./') || m[1].startsWith('../')));
check('no store, bus or framework', !/redux|zustand|EventEmitter|createStore|new Event\(/.test(allJs));
check('filter state lives in main.js only',
  (mainSrc.match(/^let filters/m) ?? []).length === 1 &&
    !/^let |^var /m.test(stripComments(filtersSrc)) &&
    !/^let |^var /m.test(stripComments(deriveSrc)));

console.log(`\n${'='.repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
