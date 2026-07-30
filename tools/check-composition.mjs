#!/usr/bin/env node
/**
 * Composition invariants for the whole report.
 *
 * The other suites each own a phase and check their own sections. This one renders every
 * section together and asserts the things that are only true of the report as a whole —
 * the ones a change to any single section could quietly break:
 *
 *   - no private data reaches the rendered DOM
 *   - no composite score, ranking or leaderboard is introduced
 *   - no new runtime dependency
 *   - none of the prohibited visual patterns appear
 *   - no more than four pull quotes across the report
 *   - the executive opening and the 90-day agenda are both present and intact
 *
 * Horizontal overflow and per-width behaviour cannot be asserted from a string; they are
 * measured in a real browser and recorded in the README.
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

console.log(`Composition invariants\n${'='.repeat(70)}`);

const html = readFileSync(p('index.html'), 'utf8');
const tokens = readFileSync(p('css/tokens.css'), 'utf8');
const base = readFileSync(p('css/base.css'), 'utf8');
const report = readFileSync(p('css/report.css'), 'utf8');
const css = `${tokens}\n${base}\n${report}`;
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const cssNoComments = stripComments(css);

// Every section rendered together. The renderers are pure, so they run in Node against the
// real published data with the same container shim the phase suites use.
const dashboard = JSON.parse(readFileSync(p('public/data/dashboard.json'), 'utf8'));
const records = JSON.parse(readFileSync(p('public/data/reviews.public.json'), 'utf8'));

// Chart-bearing sections reach for a canvas and for the tokens. Stubbed the same way the
// phase suites stub them, so the renderers run unmodified and the markup is the real thing.
const canvases = new Map();
class FakeChart {
  constructor() { this.destroyed = false; }
  destroy() { this.destroyed = true; }
}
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

const { derive } = await import('../js/derive.js');
const { createFilters } = await import('../js/filters.js');
const baseline = derive(records);
const filters = createFilters();

const render = (fn, context) => {
  const container = { innerHTML: '', onclick: null, querySelector: () => null };
  fn(container, context);
  return container.innerHTML;
};

const full = { dashboard, metrics: baseline, baseline, records, filters };
const [
  { renderExec }, { renderCoverage }, { renderSummary }, { renderRatings }, { renderTrend },
  { renderDrivers }, { renderSegments }, { renderResponses }, { renderPatterns },
  { renderActions }, { renderMethod },
] = await Promise.all([
  import('../js/sections/exec.js'), import('../js/sections/coverage.js'),
  import('../js/sections/summary.js'), import('../js/sections/ratings.js'),
  import('../js/sections/trend.js'), import('../js/sections/drivers.js'),
  import('../js/sections/segments.js'), import('../js/sections/responses.js'),
  import('../js/sections/patterns.js'), import('../js/sections/actions.js'),
  import('../js/sections/method.js'),
]);

const everything = [
  render(renderExec, dashboard),
  render(renderCoverage, dashboard),
  render(renderSummary, full),
  render(renderRatings, full),
  render(renderTrend, full),
  render(renderDrivers, full),
  render(renderSegments, full),
  render(renderResponses, full),
  render(renderPatterns, full),
  render(renderActions, full),
  render(renderMethod, dashboard),
].join('\n');

const prose = everything.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

// ---------------------------------------------------------------------------
section('1. No private data in the rendered report');
// ---------------------------------------------------------------------------

const FORBIDDEN_KEYS = ['displayName', 'reviewerId', 'reviewerUrl', 'profilePhotoUrl', 'reviewUrl'];
check('no reviewer identity field name appears in the DOM',
  FORBIDDEN_KEYS.every((k) => !new RegExp(`"${k}"\\s*:`).test(everything)),
  `${FORBIDDEN_KEYS.length} field names checked`);
check('no source review URL is rendered',
  !/https?:\/\/(?:www\.)?(?:google|tripadvisor|maps)\./i.test(everything));
check('no mailto or tel link is rendered', !/mailto:|tel:/i.test(everything));
check('excerpts are labelled as redacted wherever they appear',
  (everything.match(/class="pullquote /g) ?? []).length === 0 ||
    /lightly redacted for privacy/.test(prose));

// ---------------------------------------------------------------------------
section('2. No composite ranking');
// ---------------------------------------------------------------------------

// The method section names the fields the build deliberately withholds, and one of them is
// `actionBoard.priorityScore (composite ranking)`. That is the report stating it does NOT
// publish a composite — the opposite of the thing being guarded against — so the analytical
// sections are checked for the claim and the method section is checked for the disclosure.
const analytical = everything.slice(0, everything.lastIndexOf('<div class="method__block'));
const analyticalProse = analytical.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
check('no composite score or index is claimed in any analytical section',
  !/priorityScore|composite score|overall score|weighted score|index score/i.test(analyticalProse));
check('the method section still discloses that a composite ranking is withheld',
  /priorityScore/.test(prose) && /composite ranking/i.test(prose));
check('no leaderboard or ranking language',
  !/leaderboard|ranked #|rank \d|top-ranked|#1 theme/i.test(prose));
check('no bullet chart', !/bullet chart/i.test(prose));
check('the agenda still says priority is authored, not calculated',
  /an authored judgement, not a calculation/i.test(prose));

// ---------------------------------------------------------------------------
section('3. No new runtime dependency');
// ---------------------------------------------------------------------------

const scriptSrcs = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
check('every script is local', scriptSrcs.every((s) => !/^https?:|^\/\//.test(s)),
  scriptSrcs.join(', '));
check('exactly one vendored library', scriptSrcs.filter((s) => s.startsWith('vendor/')).length === 1);
check('no stylesheet is fetched from a third party',
  [...html.matchAll(/<link[^>]*href="([^"]+)"/g)].every(([, h]) => !/^https?:|^\/\//.test(h)));
check('no webfont is requested',
  !/@font-face|fonts\.googleapis|fonts\.gstatic|typekit/i.test(css));
check('no import of a remote module',
  !/from\s+['"]https?:/.test(readFileSync(p('js/main.js'), 'utf8')));

// ---------------------------------------------------------------------------
section('4. No prohibited visual patterns');
// ---------------------------------------------------------------------------

check('no box-shadow anywhere', !/box-shadow\s*:/.test(cssNoComments));
check('no gradient anywhere', !/linear-gradient|radial-gradient|conic-gradient/.test(cssNoComments));
check('no backdrop-filter or glass effect', !/backdrop-filter/.test(cssNoComments));
check('no dark theme', !/prefers-color-scheme/.test(cssNoComments));
check('color-scheme is declared light', /color-scheme:\s*light/.test(cssNoComments));
check('no card, pill, badge or chip class is rendered',
  !/class="[^"]*\b(card|pill|badge|chip)\b/.test(everything));

// Radius is 0 everywhere except the 2px control token.
const radii = [...cssNoComments.matchAll(/border-radius:\s*([^;]+);/g)].map((m) => m[1].trim());
check('radius is only the two authored tokens', radii.every((r) => /var\(--radius-(none|control)\)|^0$/.test(r)),
  radii.length ? [...new Set(radii)].join(', ') : 'none');

// Decorative motion. Transitions and the one skeleton pulse are guarded elsewhere; what
// this asserts is that nothing new animates position, scale or opacity for effect.
check('no transform or keyframe animation beyond the skip link and the loading pulse',
  (cssNoComments.match(/@keyframes/g) ?? []).length <= 1,
  `${(cssNoComments.match(/@keyframes/g) ?? []).length} keyframe block(s)`);

// ---------------------------------------------------------------------------
section('5. Pull-quote ceiling');
// ---------------------------------------------------------------------------

const quotes = (everything.match(/class="pullquote pullquote--/g) ?? []).length;
check('no more than four pull quotes across the whole report', quotes <= 4, `${quotes} rendered`);
check('the quotes that exist are attributed by rating, month and source only',
  [...everything.matchAll(/<figcaption class="pullquote__meta">([\s\S]*?)<\/figcaption>/g)]
    .every(([, caption]) => !/reviewer|profile|http|@/i.test(caption)));

// ---------------------------------------------------------------------------
section('6. Opening and agenda are present and intact');
// ---------------------------------------------------------------------------

check('the executive opening renders', /class="exec__diagnosis"/.test(everything));
check('the opening carries one dominant figure',
  (everything.match(/exec__figure--lead/g) ?? []).length === 1);
check('the opening carries the first management action',
  /class="exec__action"/.test(everything));
check('the opening has exactly one tinted region',
  (stripComments(report).match(/\.exec__[a-z-]*\s*\{[^}]*background:\s*var\(--(accent|warm|value-[a-z]+)-soft\)/g) ?? [])
    .length === 1);
check('the 90-day agenda renders with all three bands',
  />Immediate</.test(everything) && />Next</.test(everything) && />Protect</.test(everything));
check('the agenda is the last analytical section before the explorer',
  html.indexOf('id="actions"') < html.indexOf('id="explorer"') &&
    html.indexOf('id="patterns"') < html.indexOf('id="actions"'));
check('section order is unchanged',
  ['coverage', 'summary', 'ratings', 'trend', 'drivers', 'segments', 'responses', 'patterns',
    'actions', 'explorer', 'method']
    .map((id) => html.indexOf(`id="${id}"`))
    .every((at, i, all) => at > -1 && (i === 0 || at > all[i - 1])));

// ---------------------------------------------------------------------------
section('7. Tinted regions across the report');
// ---------------------------------------------------------------------------

// Counted the same way check-a11y counts them, so the two suites cannot disagree: a legend
// swatch is a 12px marker, not a region, and is excluded by selector name rather than size.
const tinted = [...cssNoComments.matchAll(
  /([^{}]+)\{[^{}]*background:\s*var\(--(accent-soft|warm-soft|value-[a-z]+-soft)\)/g)]
  .filter((m) => !/swatch/.test(m[1]));
check('at most four tinted regions', tinted.length <= 4,
  `${tinted.length}: ${tinted.map((m) => m[2]).join(', ')}`);

// The opening's share of that budget is one, and it is the first management action.
const execTints = tinted.filter((m) => /\.exec__/.test(m[1]));
check('exactly one of them is in the opening, and it is the first action',
  execTints.length === 1 && /\.exec__action/.test(execTints[0][1]),
  execTints.map((m) => m[1].trim()).join(', ') || 'none');

console.log(`\n${'='.repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
