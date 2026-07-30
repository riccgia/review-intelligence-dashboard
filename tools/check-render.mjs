#!/usr/bin/env node
/**
 * Phase 3 — render smoke test.
 *
 * The section renderers are pure functions that write to `container.innerHTML`, so they
 * can be exercised in Node against a stub container with no DOM. This catches template
 * errors, missing data paths and placeholder leakage without a browser.
 *
 * It does NOT verify layout or visual result.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderCoverage } from '../js/sections/coverage.js';
import { renderMethod } from '../js/sections/method.js';
import { renderExec } from '../js/sections/exec.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dashboard = JSON.parse(readFileSync(resolve(ROOT, 'public/data/dashboard.json'), 'utf8'));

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

const render = (fn) => {
  const container = { innerHTML: '' };
  fn(container, dashboard);
  return container.innerHTML;
};

console.log('Render smoke test\n' + '='.repeat(70));

// ---------------------------------------------------------------------------
console.log('\nCoverage section');
// ---------------------------------------------------------------------------

const coverage = render(renderCoverage);
check('produces markup', coverage.length > 500, `${coverage.length} chars`);
check('states the total review count', coverage.includes('1,100'));
check('states the written-review count', coverage.includes('654'));
check('states the star-only count', coverage.includes('446'));
check('shows the published Google rating and count', coverage.includes('4.2') && coverage.includes('1,089'));
check('shows Google reviews captured', coverage.includes('1,076'));
check('discloses the coverage gap', coverage.includes('13') && coverage.includes('not captured'));
check('keeps the Google note distinct from the blended note',
  coverage.includes('Covers Google reviews only') && coverage.includes('Google 1,076'));
check('states the theme/rating denominator rule',
  /Theme figures[\s\S]*written text[\s\S]*Rating figures/.test(coverage));
check('table is wrapped in a scroll container', coverage.includes('class="scroll-x"'));
check('table has a caption and row headers',
  coverage.includes('<caption>') && (coverage.match(/scope="row"/g) ?? []).length === 4);

// ---------------------------------------------------------------------------
console.log('\nMethod section');
// ---------------------------------------------------------------------------

const method = render(renderMethod);
check('produces markup', method.length > 1500, `${method.length} chars`);
check('states the classifier version', method.includes('1.0.0'));
check('lists all five limitations', (method.match(/<li>/g) ?? []).length >= 5);
check('includes the validation status', /Validation status/.test(method));
check('documents the low-confidence threshold', method.includes('0.75') && method.includes('126'));
check('states that low confidence excludes star-only reviews',
  /star-only/i.test(method) && /excluded|only because/i.test(method));
check('states low confidence is not used in rankings',
  /never used in executive metrics|management priority/i.test(method));
check('documents the omitted rating_text_mismatch feature', /Not measured/.test(method) && /prior on sentiment/.test(method));
check('carries the redaction statement', /lightly redacted/i.test(method));
check('does not claim independent verifiability', /cannot be independently verified/i.test(method));
check('lists the withheld fields', (method.match(/reviewer\.displayName|sourceUrl/g) ?? []).length >= 1);
check('semantic coverage note present', /654|59\.5/.test(method));

// ---------------------------------------------------------------------------
console.log('\nExecutive opening');
// ---------------------------------------------------------------------------

const exec = render(renderExec);
const execProse = exec.replace(/\s+/g, ' ');

check('produces markup', exec.length > 800, `${exec.length} chars`);
check('the authored headline is rendered verbatim and unabridged',
  exec.includes(dashboard.narrative.headline));
check('the headline is the dominant statement, not the segment contrast',
  exec.indexOf(dashboard.narrative.headline) < exec.indexOf('Day visits average') &&
    /class="exec__diagnosis"/.test(exec));

// The day/overnight contrast is the thinnest evidence in the opening. Its coverage has to
// travel with it, in the same block — not in a caption further down the page.
const contrastAt = execProse.indexOf('Day visits average');
const coverageAt = execProse.indexOf('236 of 1,100 reviews');
check('the segment contrast states its coverage beside it',
  contrastAt > -1 && coverageAt > contrastAt && coverageAt - contrastAt < 400,
  `${coverageAt - contrastAt} characters apart`);
check('the unspecified remainder is named', /864 are unspecified/.test(execProse));
check('day and overnight figures match the published segments', (() => {
  const rows = dashboard.segments.experienceType;
  const day = rows.find((r) => r.segment === 'day_visit');
  const night = rows.find((r) => r.segment === 'overnight_stay');
  return exec.includes(String(day.averageRating)) && exec.includes(String(night.averageRating));
})());

// One dominant figure and three secondary ones — not four equal boxes. The count is the
// constraint: a fifth figure, or a second figure at lead scale, is a KPI grid re-forming.
check('four executive figures, no more', (exec.match(/class="exec__figure[ "]/g) ?? []).length === 4);
check('exactly one figure is dominant',
  (exec.match(/exec__figure--lead/g) ?? []).length === 1);
check('the three secondary figures sit outside the dominant block',
  (exec.match(/class="exec__figures exec__figures--secondary"/g) ?? []).length === 1);

// Two decimals at the top of the report. The dataset carries three and the detailed tables
// still publish three; a third decimal in the opening implies a precision the reader
// should not act on. The qualification travels with the number, not in a footnote.
check('the average rating is labelled as this dataset, not Google',
  /not the Google score/.test(exec) && exec.includes('4.18'));
check('the dominant figure is not shown to three decimals',
  !/4\.183/.test(exec), 'shown as 4.18');
check('theme figures carry the written-review denominator',
  exec.includes('654') && /59\.5%/.test(exec));
check('unanswered critical is shown against its own denominator',
  /127[\s\S]{0,120}151/.test(exec));

check('three findings, each labelled', (exec.match(/class="exec__finding-label"/g) ?? []).length === 3);
check('the risk finding names a single measure, not a combined one',
  /highest negative share of the 15 themes/i.test(execProse));
check('no composite score, index or combined ranking is claimed',
  !/priorityScore|composite|overall score|index of|weighted|ranked \d/i.test(execProse));

check('the first authored action is quoted verbatim',
  exec.includes(dashboard.recommendedActions[0].recommendedAction) &&
    exec.includes(dashboard.recommendedActions[0].suggestedOwner));
check('the opening states it is full-dataset and filter-independent',
  /authored against all 1,100 reviews and do not change with the filters/i.test(execProse));

// It renders once at boot and is absent from update(), which is what keeps the scope
// caption above true. A regression here would be silent in the browser.
const mainSource = readFileSync(resolve(ROOT, 'js/main.js'), 'utf8');
const updateBody = mainSource.slice(mainSource.indexOf('function update()')).split('\n}')[0];
check('the opening is rendered once at boot, never inside update()',
  /renderExec\(/.test(mainSource) && !/renderExec/.test(updateBody),
  `${(updateBody.match(/render[A-Z]\w+\(/g) ?? []).length} renderers inside update()`);

// No excerpt in the opening: quotes belong beside the findings they evidence, further
// down, where the redaction label and the classifier caveat travel with them.
check('no review excerpt appears in the opening',
  !/blockquote|pullquote/.test(exec));

// ---------------------------------------------------------------------------
console.log('\nOutput hygiene (all three sections)');
// ---------------------------------------------------------------------------

const both = `${coverage}\n${method}\n${exec}`;
check('no "undefined" leaked into markup', !/undefined/.test(both));
check('no "NaN" leaked into markup', !/NaN/.test(both));
check('no "null" leaked into markup', !/>\s*null\s*</.test(both));
check('no unresolved em-dash placeholders', !both.includes('>—<'), 'every field resolved to real data');
check('no unclosed template expression', !/\$\{/.test(both));
check('tags are balanced',
  (both.match(/<(?!\/)(?!br|img|input|meta|hr)[a-z]/g) ?? []).length ===
    (both.match(/<\/[a-z]/g) ?? []).length,
  `${(both.match(/<(?!\/)(?!br|img|input|meta|hr)[a-z]/g) ?? []).length} open, ${(both.match(/<\/[a-z]/g) ?? []).length} close`);

// A staff name reaching the rendered output would be a Phase 2 regression. The names are
// read from the private config rather than hardcoded — this file is committed, so it must
// not contain them. (An earlier revision of this check did, and the whole-repo sweep in
// verify-public-data.mjs caught it.)
let identifiedNames = null;
try {
  identifiedNames = JSON.parse(
    readFileSync(resolve(ROOT, 'private/redaction-names.json'), 'utf8'),
  ).individuals.flatMap((i) => i.names);
} catch {
  identifiedNames = null;
}

if (identifiedNames) {
  const lower = both.toLowerCase();
  const leaked = identifiedNames.filter((n) => lower.includes(n.toLowerCase()));
  check('no identified name appears in rendered output', leaked.length === 0,
    leaked.length ? leaked.join(', ') : `${identifiedNames.length} name forms checked`);
} else {
  check('no identified name appears in rendered output', true,
    'SKIPPED — private/redaction-names.json not available');
}

console.log(`\n${'='.repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
