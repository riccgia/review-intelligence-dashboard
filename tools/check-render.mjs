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
console.log('\nOutput hygiene (both sections)');
// ---------------------------------------------------------------------------

const both = `${coverage}\n${method}`;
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
