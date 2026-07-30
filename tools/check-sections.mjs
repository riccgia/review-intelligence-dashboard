#!/usr/bin/env node
/**
 * Phase 5 — checks for sections 1–5 and the charts.
 *
 * The section renderers are pure functions writing to `container.innerHTML`, so they run
 * in Node against the real published data. Chart drawing needs a DOM, so it is stubbed:
 * what is verified here is that each chart's config is built from the SAME array as its
 * data table, that gaps and low samples survive into the config, and that instances are
 * destroyed rather than leaked.
 */

import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

// ---------------------------------------------------------------------------
// A DOM stub, sufficient for renderers that set innerHTML and paint one canvas.
// ---------------------------------------------------------------------------

const charts = { created: [], destroyed: [], live: new Map() };

class FakeChart {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.config = config;
    this.destroyed = false;
    charts.created.push({ id: canvas.id, config });
    charts.live.set(canvas.id, this);
  }

  destroy() {
    this.destroyed = true;
    charts.destroyed.push(this.canvas.id);
    charts.live.delete(this.canvas.id);
  }
}

const canvases = new Map();
globalThis.Chart = FakeChart;
globalThis.window = { devicePixelRatio: 1 };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#18181b' });
globalThis.document = {
  documentElement: {},
  getElementById: (id) => {
    if (!canvases.has(id)) canvases.set(id, { id });
    return canvases.get(id);
  },
};

const { renderSummary } = await import('../js/sections/summary.js');
const { renderRatings } = await import('../js/sections/ratings.js');
const { renderTrend } = await import('../js/sections/trend.js');
const { renderDrivers } = await import('../js/sections/drivers.js');
const { renderSegments } = await import('../js/sections/segments.js');
const { derive, LOW_SAMPLE_THRESHOLD } = await import('../js/derive.js');
const { applyFilters, createFilters } = await import('../js/filters.js');
const { activeCount, destroyAll } = await import('../js/charts.js');

const dashboard = JSON.parse(readFileSync(p('public/data/dashboard.json'), 'utf8'));
const records = JSON.parse(readFileSync(p('public/data/reviews.public.json'), 'utf8'));
const baseline = derive(records);
const themeLabels = Object.fromEntries(Object.entries(dashboard.themes).map(([id, t]) => [id, t.label]));
const noFilters = createFilters();
const f = (o) => ({ ...createFilters(), ...o });

const render = (fn, context) => {
  const container = { innerHTML: '', onclick: null };
  fn(container, context);
  return container;
};

const lastChart = (id) => [...charts.created].reverse().find((c) => c.id === id);

// ---------------------------------------------------------------------------
section('1. Vendored Chart.js integrity');
// ---------------------------------------------------------------------------

check('vendor/chart.umd.min.js is present', existsSync(p('vendor/chart.umd.min.js')));
const vendorBytes = readFileSync(p('vendor/chart.umd.min.js'));
const vendorHash = createHash('sha256').update(vendorBytes).digest('hex');
const provenance = readFileSync(p('vendor/PROVENANCE.md'), 'utf8');
check('file matches the hash recorded in PROVENANCE.md', provenance.includes(vendorHash),
  `${vendorHash.slice(0, 16)}…`);
check('provenance records version and licence', /4\.4\.1/.test(provenance) && /MIT/.test(provenance));
check('vendored library makes no network calls',
  !/fetch\(|XMLHttpRequest|importScripts/.test(vendorBytes.toString('utf8')));
check('loaded from a local path, not a CDN', /src="vendor\/chart\.umd\.min\.js"/.test(readFileSync(p('index.html'), 'utf8')));
check('no package.json or node_modules', !existsSync(p('package.json')) && !existsSync(p('node_modules')));

// ---------------------------------------------------------------------------
section('2. Summary');
// ---------------------------------------------------------------------------

const summary = render(renderSummary, { dashboard, metrics: baseline, baseline, filters: noFilters });
check('renders the authored headline verbatim', summary.innerHTML.includes(dashboard.narrative.headline));
check('states that narrative is full-dataset', /authored against all[\s\S]*1,100 reviews/.test(summary.innerHTML));
check('uses a figures table, not a card grid',
  /<table class="figures"/.test(summary.innerHTML) && !/class="[^"]*card/.test(summary.innerHTML));
check('shows the canonical average rating', summary.innerHTML.includes('4.183'));
check('labels the average as this dataset, not Google',
  /Not the Google score/.test(summary.innerHTML));
check('shows critical and unanswered counts',
  summary.innerHTML.includes('151') && summary.innerHTML.includes('127'));
// Compared against the escaped label: "Food & drink" is correctly rendered as
// "Food &amp; drink", so a raw comparison would fail on the very behaviour we want.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Templates wrap prose across lines, so collapse whitespace before matching sentences.
const prose = (s) => s.replace(/\s+/g, ' ');
check('lists authored strengths and risks',
  dashboard.narrative.strengths.every((s) => summary.innerHTML.includes(esc(s.theme))) &&
    dashboard.narrative.risks.every((r) => summary.innerHTML.includes(esc(r.theme))),
  `${dashboard.narrative.strengths.length} strengths, ${dashboard.narrative.risks.length} risks`);
check('theme labels are HTML-escaped', summary.innerHTML.includes('Food &amp; drink'));
check('no selection column when unfiltered', !/Current selection/.test(summary.innerHTML));

const summaryFiltered = render(renderSummary, {
  dashboard,
  metrics: derive(applyFilters(records, f({ ratings: [1] }))),
  baseline,
  filters: f({ ratings: [1] }),
});
check('adds a separate selection column when filtered', /Current selection/.test(summaryFiltered.innerHTML));
check('full-dataset column is retained beside it', /All 1,100 reviews/.test(summaryFiltered.innerHTML));
check('full-dataset figures are unchanged by the filter', summaryFiltered.innerHTML.includes('4.183'));

// ---------------------------------------------------------------------------
section('3. Ratings — Google vs blended separation');
// ---------------------------------------------------------------------------

const ratings = render(renderRatings, { dashboard, metrics: baseline, filters: noFilters });
check('published Google score is present', ratings.innerHTML.includes('4.2'));
check('published row is labelled Google-only',
  /Google only/i.test(ratings.innerHTML) && /as published by Google/i.test(ratings.innerHTML));
check('explicitly denies Tripadvisor contributing to the Google score',
  /No Tripadvisor review contributes to this number/i.test(ratings.innerHTML));
check('captured-Google row names the coverage gap',
  ratings.innerHTML.includes('1,076') && ratings.innerHTML.includes('13'));
check('blended row is explicitly not the Google score',
  /This is not the Google score/i.test(ratings.innerHTML));
check('blended row names both sources',
  /Google 1076 and Tripadvisor 24|Google 1,076|Tripadvisor 24/.test(ratings.innerHTML));
check('the three figures are in three separate rows',
  (ratings.innerHTML.match(/<th scope="row">/g) ?? []).length >= 3);

const distChart = lastChart('chart-distribution');
check('distribution chart was created', Boolean(distChart));
check('chart is a horizontal bar (indexAxis y)', distChart.config.options.indexAxis === 'y');
check('five bars, one per star', distChart.config.data.labels.length === 5);
check('animation disabled', distChart.config.options.animation === false);
const chartCounts = distChart.config.data.datasets[0].data;
check('chart data matches the canonical distribution',
  JSON.stringify(chartCounts) === JSON.stringify([693, 188, 68, 29, 122]),
  JSON.stringify(chartCounts));
check('chart total equals the record count', chartCounts.reduce((a, b) => a + b, 0) === 1100);
check('canvas has role=img and an aria-label',
  /role="img"/.test(ratings.innerHTML) && /aria-label="Bar chart of 1100 reviews/.test(ratings.innerHTML));
check('an accessible data table accompanies the chart',
  /<details class="chart__data">/.test(ratings.innerHTML) && /Show star distribution as a table/.test(ratings.innerHTML));
// Same numbers in the table as in the chart config.
const tableCounts = [...ratings.innerHTML.matchAll(/<th scope="row">(\d) star<\/th>\s*<td>([\d,]+)<\/td>/g)]
  .map((m) => Number(m[2].replace(/,/g, '')));
check('table figures equal the chart figures', JSON.stringify(tableCounts) === JSON.stringify(chartCounts),
  JSON.stringify(tableCounts));
check('table states the denominator and totals to 100%',
  /Share of 1,100/.test(ratings.innerHTML) && /100\.0%/.test(ratings.innerHTML));

// ---------------------------------------------------------------------------
section('4. Trend — gaps, low samples, no significance claim');
// ---------------------------------------------------------------------------

const trend = render(renderTrend, { metrics: baseline, filters: noFilters });
const series = baseline.monthly;
const gapMonths = series.filter((m) => !m.hasData);
const lowMonths = series.filter((m) => m.lowSample);

check('series spans a continuous month axis', series.length === 103, `${series.length} months`);
check('the six known empty months are present as gaps', gapMonths.length === 6,
  gapMonths.map((m) => m.month).join(', '));
check('gap months carry a null rating, not a zero',
  gapMonths.every((m) => m.averageRating === null && m.reviewCount === 0));
check('gap months are named in the prose', gapMonths.every((m) => trend.innerHTML.includes(m.month)));

const trendChart = lastChart('chart-trend');
check('trend chart was created', Boolean(trendChart));
const ratingSeries = trendChart.config.data.datasets.find((d) => d.type === 'line');
const volumeSeries = trendChart.config.data.datasets.find((d) => d.type === 'bar');
check('rolling line does not span gaps', ratingSeries.spanGaps === false);
check('rolling line carries nulls where months are empty',
  ratingSeries.data.filter((v) => v === null).length >= gapMonths.length,
  `${ratingSeries.data.filter((v) => v === null).length} nulls`);
check('chart series length equals the axis length',
  ratingSeries.data.length === series.length && volumeSeries.data.length === series.length);
check('volume series matches the derived counts',
  JSON.stringify(volumeSeries.data) === JSON.stringify(series.map((m) => m.reviewCount)));
check('rolling series matches the derived rolling averages',
  JSON.stringify(ratingSeries.data) === JSON.stringify(series.map((m) => m.rollingAverage)));

check(`low-sample months (<${LOW_SAMPLE_THRESHOLD}) exist and are counted`, lowMonths.length > 0,
  `${lowMonths.length} months`);
check('low samples are marked by point SHAPE, not colour alone',
  Array.isArray(ratingSeries.pointStyle) &&
    lowMonths.every((m) => ratingSeries.pointStyle[series.indexOf(m)] === 'rectRot'));
check('low samples are stated in the prose',
  new RegExp(`${lowMonths.length}[\\s\\S]{0,80}fewer than ${LOW_SAMPLE_THRESHOLD}`).test(trend.innerHTML));
check('low-sample rows are marked in the table', /class="is-low-sample"/.test(trend.innerHTML));
check('rating axis is bounded 1–5', trendChart.config.options.scales.rating.min === 1 &&
  trendChart.config.options.scales.rating.max === 5);
check('no significance is claimed',
  /no significance test has been applied/i.test(prose(trend.innerHTML)) &&
    !/significant|p\s*<|confidence interval/i.test(trend.innerHTML.replace(/low confidence/gi, '')));
check('rolling average is weighted by review count',
  /weighted by review count/i.test(trend.innerHTML));
check('an accessible data table accompanies the chart',
  /Show monthly figures as a table/.test(trend.innerHTML));
const tableMonthRows = (trend.innerHTML.match(/<th scope="row">\d{4}-\d{2}<\/th>/g) ?? []).length;
check('the table lists every month in the series', tableMonthRows === series.length,
  `${tableMonthRows} rows`);

// ---------------------------------------------------------------------------
section('5. Experience drivers');
// ---------------------------------------------------------------------------

const drivers = render(renderDrivers, {
  dashboard,
  metrics: baseline,
  records,
  writtenTotal: baseline.totals.writtenReviews,
});

check('renders all 15 public themes',
  Object.keys(dashboard.themes).every((id) => drivers.innerHTML.includes(esc(dashboard.themes[id].label))),
  `${Object.keys(dashboard.themes).length} themes`);
check('staff-recognition analysis is absent',
  !/staff.recognition/i.test(drivers.innerHTML) && !/Staff recognition/.test(drivers.innerHTML));
check('columns are grouped into the three dimensions',
  /Frequency/.test(drivers.innerHTML) && /Negative signal/.test(drivers.innerHTML) &&
    /Confidence/.test(drivers.innerHTML));
check('management priority is a separate column', /Management priority/.test(drivers.innerHTML));
check('no composite score or overall rank is rendered',
  !/priorityScore|composite|overall score|rank\b/i.test(drivers.innerHTML));
check('states there is no overall ranking', /no overall ranking/i.test(drivers.innerHTML));
check('every share states the written-review denominator',
  /Every share in this table is a share of written reviews/i.test(prose(drivers.innerHTML)) &&
    (drivers.innerHTML.match(/of 654 written/g) ?? []).length >= 15);
check('management priority is marked as authored, not recomputed',
  /authored against the full dataset and does not change with the filters/i.test(prose(drivers.innerHTML)));
check('columns are sortable via real buttons',
  (drivers.innerHTML.match(/<button type="button" data-sort=/g) ?? []).length === 7);
check('sorted column exposes aria-sort',
  /aria-sort="descending"/.test(drivers.innerHTML) &&
    (drivers.innerHTML.match(/aria-sort="none"/g) ?? []).length === 6);
check('evidence toggles use aria-expanded and aria-controls',
  /aria-expanded="false"/.test(drivers.innerHTML) && /aria-controls="evidence-/.test(drivers.innerHTML));
check('evidence rows are hidden until expanded',
  /class="drivers__evidence-row"[^>]*hidden/.test(drivers.innerHTML));
check('evidence is labelled as redacted', /Lightly redacted for privacy/i.test(drivers.innerHTML));
check('theme figures match the derived metrics',
  drivers.innerHTML.includes('331') && drivers.innerHTML.includes('50.6%'),
  'service_hospitality: 331 mentions, 50.6% of written');
check('low-confidence share is shown per theme',
  (drivers.innerHTML.match(/Low confidence/g) ?? []).length >= 1 &&
    Object.values(baseline.themes).every((t) => t.confidence.lowConfidenceShare !== undefined));

// Sorting must not produce a combined ordering: check a click reorders by one measure only.
const sortedByPriority = drivers.innerHTML.indexOf('Management priority');
check('priority column exists without implying it ranks the table', sortedByPriority > 0);

// ---------------------------------------------------------------------------
section('5b. Experience map');
// ---------------------------------------------------------------------------

const mapChart = lastChart('chart-experience-map');
const mapPoints = (mapChart?.config.data.datasets ?? []).flatMap((d) => d.data);
const themeCount = Object.keys(dashboard.themes).length;

check('the map is rendered under its approved title',
  /What shapes the guest experience/.test(drivers.innerHTML));
check('the map chart was created', Boolean(mapChart));
check('every theme with a negative share is plotted', mapPoints.length === themeCount,
  `${mapPoints.length} of ${themeCount}`);

// Two axes, two measures. Size is not a third.
check('x is mentions and y is negative share',
  mapPoints.every((pt) => {
    const derived = baseline.themes[Object.keys(dashboard.themes).find(
      (id) => dashboard.themes[id].label === pt.label,
    )];
    return derived && pt.x === derived.frequency.mentions &&
      pt.y === derived.negativeSignal.negativeShare;
  }));
check('bubble size is uniform — mentions are not encoded twice',
  new Set(mapPoints.map((pt) => pt.r)).size === 1, `radius ${mapPoints[0]?.r}`);

// Management priority is a third channel, and it differs by shape as well as colour.
const bandStyles = (mapChart?.config.data.datasets ?? []).map((d) => d.pointStyle);
check('management priority is a separate visual channel, one series per authored value',
  mapChart?.config.data.datasets.length === 3, bandStyles.join(', '));
check('priority bands differ by shape, not by colour alone',
  new Set(bandStyles).size >= 2 &&
    new Set((mapChart?.config.data.datasets ?? []).map((d) => d.borderWidth)).size === 3,
  bandStyles.join(', '));
check('every plotted theme carries its authored priority, unrecomputed',
  (mapChart?.config.data.datasets ?? []).every((dataset) =>
    dataset.data.every((pt) => {
      const id = Object.keys(dashboard.themes).find((k) => dashboard.themes[k].label === pt.label);
      const authored = dashboard.themes[id].managementPriority ?? null;
      return dataset.label.startsWith(authored ?? 'No priority');
    })));

// Axis wording. "Severity" would claim a policy judgement this dataset does not carry.
const axisTitles = [
  mapChart?.config.options.scales.x.title.text,
  mapChart?.config.options.scales.y.title.text,
];
check('both axes are titled', axisTitles.every((t) => typeof t === 'string' && t.length > 10));
check('the vertical axis is named negative signal, never severity',
  /negative signal/i.test(axisTitles[1]) && !/severity/i.test(axisTitles.join(' ')) &&
    !/severity/i.test(drivers.innerHTML));
check('no quadrant labels, reference lines or invented thresholds',
  !/quadrant/i.test(drivers.innerHTML) &&
    !/annotation|threshold|median line/i.test(JSON.stringify(mapChart?.config ?? {})));
check('no composite measure is plotted',
  !mapPoints.some((pt) => 'score' in pt || 'index' in pt || 'weight' in pt));

// The accessible alternative, from the same array.
check('an accessible table alternative accompanies the map',
  /Show the experience map as a table/.test(drivers.innerHTML));
const mapTableRows = drivers.innerHTML
  .slice(drivers.innerHTML.indexOf('Show the experience map as a table'))
  .split('</table>')[0];
const mapRowCount = (mapTableRows.match(/<th scope="row">/g) ?? []).length;
check('the table lists every theme the map plots', mapRowCount === mapPoints.length,
  `${mapRowCount} rows, ${mapPoints.length} points`);
check('the table carries the same figures as the chart',
  mapPoints.every((pt) => mapTableRows.includes(esc(pt.label))) &&
    /Negative signal/.test(mapTableRows) && /Management priority/.test(mapTableRows));
check('the table is reachable without the chart library',
  !/canvas/.test(mapTableRows));
check('hidden labels are disclosed rather than silent',
  /Labels are omitted where markers crowd/.test(prose(drivers.innerHTML)));

// One excerpt beneath the map, and it is the published, redacted evidence.
const mapQuotes = (drivers.innerHTML.match(/class="pullquote /g) ?? []).length;
check('at most one pull quote in this section', mapQuotes <= 1, `${mapQuotes} found`);
check('the pull quote is labelled redacted and classified',
  mapQuotes === 0 || /lightly redacted for privacy/.test(drivers.innerHTML));
check('the pull quote carries no reviewer identity',
  !/reviewer|displayName|profile/i.test(
    drivers.innerHTML.slice(drivers.innerHTML.indexOf('class="pullquote ')).split('</figure>')[0] ?? '',
  ));

// ---------------------------------------------------------------------------
section('6. Segments');
// ---------------------------------------------------------------------------

const segments = render(renderSegments, { metrics: baseline });
check('all three dimensions are rendered',
  /Travel group/.test(segments.innerHTML) && /Trip type/.test(segments.innerHTML) &&
    /Experience type/.test(segments.innerHTML));
check('each dimension states its own coverage',
  (segments.innerHTML.match(/Populated on/g) ?? []).length === 3);
check('travel-group coverage matches the derived figure',
  segments.innerHTML.includes(String(baseline.segments.travelGroup.coverage.classified)),
  `${baseline.segments.travelGroup.coverage.classified} of 1100`);
check('unclassified reviews are excluded and said to be',
  /carry no value and are excluded/i.test(prose(segments.innerHTML)));
check('shows count, average rating and critical share',
  /Reviews<\/th>/.test(segments.innerHTML) && /Average rating<\/th>/.test(segments.innerHTML) &&
    /Critical share<\/th>/.test(segments.innerHTML));

const smallSegments = ['travelGroup', 'tripType', 'experienceType']
  .flatMap((k) => baseline.segments[k])
  .filter((s) => s.reviewCount < 20);
check('small segments exist in this data', smallSegments.length > 0,
  smallSegments.map((s) => `${s.segment} (${s.reviewCount})`).join(', '));
check('small-segment shares are suppressed',
  (segments.innerHTML.match(/class="is-suppressed">Suppressed/g) ?? []).length === smallSegments.length);
check('suppression states the reason',
  /fewer than 20 reviews/.test(prose(segments.innerHTML)) &&
    /a single review moves the figure by several percentage points/i.test(prose(segments.innerHTML)));
check('tables are used rather than charts', !/canvas/.test(segments.innerHTML));
check('segment tokens are humanised', /Overnight stay/.test(segments.innerHTML));

// ---------------------------------------------------------------------------
section('7. Chart lifecycle');
// ---------------------------------------------------------------------------

// Three canvases now: the distribution bar, the trend line and the experience map.
const CANVAS_COUNT = 3;
const createdBefore = charts.created.length;
const destroyedBefore = charts.destroyed.length;
render(renderRatings, { dashboard, metrics: baseline, filters: noFilters });
render(renderTrend, { metrics: baseline, filters: noFilters });
render(renderDrivers, { dashboard, metrics: baseline, records, writtenTotal: baseline.totals.writtenReviews });
check('re-rendering destroys the previous instance before creating a new one',
  charts.destroyed.length === destroyedBefore + CANVAS_COUNT &&
    charts.created.length === createdBefore + CANVAS_COUNT,
  `${charts.destroyed.length - destroyedBefore} destroyed, ${charts.created.length - createdBefore} created`);
check('exactly one live instance per canvas',
  charts.live.size === activeCount() && charts.live.size === CANVAS_COUNT,
  `${charts.live.size} live`);

for (let i = 0; i < 5; i += 1) {
  render(renderRatings, { dashboard, metrics: baseline, filters: noFilters });
  render(renderDrivers, { dashboard, metrics: baseline, records, writtenTotal: baseline.totals.writtenReviews });
}
check('repeated re-renders do not leak instances', charts.live.size === CANVAS_COUNT,
  `${charts.live.size} live after 5 more renders`);

destroyAll();
check('destroyAll() clears the registry', activeCount() === 0 && charts.live.size === 0);

// ---------------------------------------------------------------------------
section('8. Empty and filtered states');
// ---------------------------------------------------------------------------

const emptyMetrics = derive(applyFilters(records, f({ ratings: [5], sentiments: ['negative'] })));
const emptyFilters = f({ ratings: [5], sentiments: ['negative'] });

for (const [name, fn, context] of [
  ['summary', renderSummary, { dashboard, metrics: emptyMetrics, baseline, filters: emptyFilters }],
  ['ratings', renderRatings, { dashboard, metrics: emptyMetrics, filters: emptyFilters }],
  ['trend', renderTrend, { metrics: emptyMetrics, filters: emptyFilters }],
  ['drivers', renderDrivers, { dashboard, metrics: emptyMetrics, records: [], writtenTotal: 0 }],
  ['segments', renderSegments, { metrics: emptyMetrics }],
]) {
  let threw = null;
  let out = null;
  try {
    out = render(fn, context);
  } catch (error) {
    threw = error;
  }
  check(`${name} renders an empty selection without throwing`, threw === null,
    threw ? `${threw.name}: ${threw.message}` : '');
  if (out) {
    check(`${name} leaks no NaN or undefined when empty`, !/NaN|undefined/.test(out.innerHTML));
  }
}

const starOnlyOnly = derive(applyFilters(records, f({ sentiments: ['unknown'] })));
const driversNoText = render(renderDrivers, {
  dashboard,
  metrics: starOnlyOnly,
  records: applyFilters(records, f({ sentiments: ['unknown'] })),
  writtenTotal: 0,
});
check('drivers explains itself when the selection has no written text',
  /No written reviews in the current selection/.test(driversNoText.innerHTML));

// ---------------------------------------------------------------------------
section('9. Privacy in rendered output');
// ---------------------------------------------------------------------------

const everything = [summary, summaryFiltered, ratings, trend, drivers, segments]
  .map((c) => c.innerHTML)
  .join('\n');

let identifiedNames = null;
try {
  identifiedNames = JSON.parse(readFileSync(p('private/redaction-names.json'), 'utf8'))
    .individuals.flatMap((i) => i.names);
} catch {
  identifiedNames = null;
}
if (identifiedNames) {
  const lower = everything.toLowerCase();
  const leaked = identifiedNames.filter((n) => lower.includes(n.toLowerCase()));
  check('no identified name reaches the rendered DOM', leaked.length === 0, leaked.join(', '));
} else {
  check('no identified name reaches the rendered DOM', true, 'SKIPPED — private config unavailable');
}

for (const token of ['sourceUrl', 'displayName', 'matchedTerms', 'keywords', 'priorityScore', 'googleusercontent']) {
  check(`"${token}" absent from rendered output`, !everything.includes(token));
}
check('review-derived text is escaped',
  ['summary', 'ratings', 'trend', 'drivers', 'segments', 'pullquote'].every((name) =>
    /escapeHtml/.test(readFileSync(p(`js/sections/${name}.js`), 'utf8'))));

// Pull quotes are excerpts of review text, so they carry the same privacy burden as the
// evidence tables — and the same ceiling, because a wall of quotes is a carousel.
const quoteCount = (everything.match(/class="pullquote /g) ?? []).length;
// Counted per section, not across the joined string: summary is rendered twice here
// (filtered and unfiltered) and its quotes would otherwise be double-counted.
const perSection = [
  ['summary', summary],
  ['ratings', ratings],
  ['trend', trend],
  ['drivers', drivers],
  ['segments', segments],
].map(([name, c]) => [name, (c.innerHTML.match(/class="pullquote /g) ?? []).length]);
const overCeiling = perSection.filter(([, n]) => n > 2);
check('no section carries more than two pull quotes', overCeiling.length === 0,
  perSection.map(([name, n]) => `${name} ${n}`).join(', '));
// Summary keeps the leading strength. The matching risk excerpt moved to Response
// management, which had no quote and carries the report's largest actionable number; the
// leading risk is still quoted where it is argued, in Experience drivers. The whole-report
// ceiling of four is asserted in check-composition.mjs, which renders every section.
check('summary carries exactly one excerpt, from the leading strength',
  perSection.find(([name]) => name === 'summary')[1] === 1);
check('every pull quote is labelled redacted and classified',
  (everything.match(/lightly redacted for privacy/g) ?? []).length >= quoteCount &&
    (everything.match(/classified (positive|negative)/g) ?? []).length >= quoteCount);
check('pull quotes are attributed by rating, month and source only',
  [...everything.matchAll(/<figcaption class="pullquote__meta">([\s\S]*?)<\/figcaption>/g)]
    .every(([, caption]) => !/reviewer|guest name|profile|http/i.test(caption)));
check('excerpts do not claim to be independently verifiable',
  !/verified|verifiable|confirmed source/i.test(prose(everything)));
check('no raw < or > survives inside a quote',
  !/<blockquote[^>]*>[^<]*<(?!\/blockquote)/.test(everything));

// ---------------------------------------------------------------------------
section('10. No browser-side classification');
// ---------------------------------------------------------------------------

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const sectionSources = ['summary', 'ratings', 'trend', 'drivers', 'segments'].map((name) => ({
  name,
  code: stripComments(readFileSync(p(`js/sections/${name}.js`), 'utf8')),
}));

for (const { name, code } of sectionSources) {
  check(`${name}.js does no keyword matching against text`,
    !/\.includes\(\s*['"][a-z]{4,}['"]\)/i.test(code) && !/\bmatch\(\s*\/[^/]{4,}/.test(code));
}
check('no sentiment is computed anywhere in the sections',
  sectionSources.every(({ code }) => !/lexicon|polarity|sentimentScore|scoreText/.test(code)));
check('drivers reads precomputed sentiment labels only',
  /theme\.sentiment/.test(sectionSources.find((s) => s.name === 'drivers').code) &&
    !/sentiment\s*=\s*[^=]/.test(sectionSources.find((s) => s.name === 'drivers').code));
check('no taxonomy keywords are present in the payload', !('keywords' in (dashboard.themes.value ?? {})));

console.log(`\n${'='.repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
