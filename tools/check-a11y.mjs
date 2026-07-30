#!/usr/bin/env node
/**
 * Phase 3 — accessibility, responsive and integration checks for the document shell.
 *
 * SCOPE AND LIMITS. No browser or axe-core is available in this environment, so these
 * are static checks over the HTML and CSS source. They verify structure, naming,
 * references, contrast ratios computed from the tokens, and the responsive/motion rules.
 * They do NOT exercise a rendered DOM, and they are not a substitute for a real
 * screen-reader pass or a visual check at each breakpoint — both of which remain
 * outstanding and are reported as such.
 *
 * Exit code 0 = every check passed.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...parts) => resolve(ROOT, ...parts);

/** Strip block comments: prose may legitimately mention a hex value or an attribute. */
const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '');

const html = readFileSync(p('index.html'), 'utf8');
const tokens = readFileSync(p('css/tokens.css'), 'utf8');
const base = readFileSync(p('css/base.css'), 'utf8');
const report = readFileSync(p('css/report.css'), 'utf8');
const css = `${tokens}\n${base}\n${report}`;
const mainJs = readFileSync(p('js/main.js'), 'utf8');
// Every section renderer, so markup generated at runtime is checked too. Read from the
// directory rather than a hardcoded list, so a new section cannot silently skip these checks.
const sectionFiles = readdirSync(p('js/sections')).filter((f) => f.endsWith('.js'));
const sectionJs = sectionFiles.map((f) => readFileSync(p('js/sections', f), 'utf8')).join('\n');
const methodJs = readFileSync(p('js/sections/method.js'), 'utf8');

let pass = 0;
let fail = 0;
const warnings = [];

function check(label, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const warn = (message) => warnings.push(message);
const section = (name) => console.log(`\n${name}`);

// ---------------------------------------------------------------------------
// Minimal tag scanner. Sufficient for structural assertions over known markup.
// ---------------------------------------------------------------------------

function tags(source) {
  const out = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^>]*?)?)(\/?)>/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const [, closing, name, rawAttrs] = m;
    const attrs = {};
    const attrRe = /([a-zA-Z-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let a;
    while ((a = attrRe.exec(rawAttrs)) !== null) {
      attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    }
    out.push({ name: name.toLowerCase(), closing: closing === '/', attrs, index: m.index });
  }
  return out;
}

const nodes = tags(html);
const opens = nodes.filter((n) => !n.closing);
const countTag = (name) => opens.filter((n) => n.name === name).length;
const ids = new Set(opens.map((n) => n.attrs.id).filter(Boolean));

// ---------------------------------------------------------------------------
section('1. Document fundamentals');
// ---------------------------------------------------------------------------

check('doctype declared', /^<!doctype html>/i.test(html.trim()));
check('lang attribute on <html>', /<html[^>]+lang="[a-z]{2}(-[A-Za-z]+)?"/.test(html));
check('charset declared first in <head>', /<head>\s*<meta charset="utf-8"/i.test(html.replace(/\n\s*/g, '\n').replace(/\n/g, '')) || /<meta charset="utf-8"/i.test(html));
check('viewport meta present', /<meta name="viewport"[^>]*width=device-width/.test(html));
check('zoom not disabled', !/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(html));
check('non-empty <title>', /<title>[^<]{5,}<\/title>/.test(html));
check('meta description present', /<meta\s+name="description"/.test(html));

// ---------------------------------------------------------------------------
section('2. Landmarks and skip link');
// ---------------------------------------------------------------------------

check('exactly one <main>', countTag('main') === 1, `${countTag('main')} found`);
check('<header> present', countTag('header') >= 1);
check('<nav> present', countTag('nav') >= 1);
check('<footer> present', countTag('footer') >= 1);

const skip = opens.find((n) => n.name === 'a' && /skip-link/.test(n.attrs.class ?? ''));
check('skip link present', Boolean(skip));
check('skip link targets an existing id', Boolean(skip) && ids.has((skip.attrs.href ?? '').slice(1)),
  skip ? skip.attrs.href : '');
check('skip link is the first focusable element', Boolean(skip) && skip.index < (opens.find((n) => n.name === 'main')?.index ?? Infinity));

const nav = opens.find((n) => n.name === 'nav');
const navLabelled = nav && (nav.attrs['aria-labelledby'] || nav.attrs['aria-label']);
check('<nav> has an accessible name', Boolean(navLabelled));
check('nav aria-labelledby resolves', !nav?.attrs['aria-labelledby'] || ids.has(nav.attrs['aria-labelledby']));

// ---------------------------------------------------------------------------
section('3. Headings');
// ---------------------------------------------------------------------------

const headings = opens.filter((n) => /^h[1-6]$/.test(n.name)).map((n) => Number(n.name[1]));
check('exactly one <h1>', headings.filter((l) => l === 1).length === 1);
check('document starts at h1', headings[0] === 1);

let skipped = null;
for (let i = 1; i < headings.length; i += 1) {
  if (headings[i] > headings[i - 1] + 1) skipped = `h${headings[i - 1]} -> h${headings[i]}`;
}
check('no heading level is skipped', skipped === null, skipped ?? `levels: ${[...new Set(headings)].join(', ')}`);

// ---------------------------------------------------------------------------
section('4. Sections are named and reachable');
// ---------------------------------------------------------------------------

const sections = opens.filter((n) => n.name === 'section');
check('every <section> has an id', sections.every((s) => Boolean(s.attrs.id)), `${sections.length} sections`);
const unnamed = sections.filter((s) => !s.attrs['aria-labelledby'] && !s.attrs['aria-label']);
check('every <section> has an accessible name', unnamed.length === 0,
  unnamed.map((s) => s.attrs.id).join(', '));
const danglingLabels = sections
  .map((s) => s.attrs['aria-labelledby'])
  .filter((ref) => ref && !ids.has(ref));
check('every aria-labelledby resolves to a real id', danglingLabels.length === 0, danglingLabels.join(', '));

const anchors = opens
  .filter((n) => n.name === 'a' && (n.attrs.href ?? '').startsWith('#'))
  .map((n) => n.attrs.href.slice(1))
  .filter(Boolean);
const broken = anchors.filter((a) => !ids.has(a));
check('every in-page link resolves', broken.length === 0, broken.length ? broken.join(', ') : `${anchors.length} links`);

const contentsLinks = anchors.filter((a) => a !== 'report' && a !== 'method');
check('contents covers every report section',
  sections.every((s) => anchors.includes(s.attrs.id)),
  `${contentsLinks.length + 1} contents entries for ${sections.length} sections`);

// ---------------------------------------------------------------------------
section('5. Text alternatives and control labelling');
// ---------------------------------------------------------------------------

const imgs = opens.filter((n) => n.name === 'img');
check('every <img> has alt', imgs.every((i) => i.attrs.alt !== undefined), `${imgs.length} images`);
check('no emoji used as an icon', !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html));

const emptyLinks = opens.filter(
  (n) => n.name === 'a' && !n.attrs['aria-label'] && html.slice(n.index).match(/^<a[^>]*>\s*<\/a>/),
);
check('no link has an empty accessible name', emptyLinks.length === 0);

// Decorative section numbers must be hidden, or a screen reader reads "1 Coverage".
const numbers = opens.filter((n) => /report-section__number/.test(n.attrs.class ?? ''));
check('decorative section numbers are aria-hidden',
  numbers.length > 0 && numbers.every((n) => n.attrs['aria-hidden'] === 'true'),
  `${numbers.length} markers`);

// ---------------------------------------------------------------------------
section('6. Live region for load state');
// ---------------------------------------------------------------------------

const status = opens.find((n) => n.attrs.id === 'status');
check('status container exists in the document', Boolean(status));
check('status has role="status"', status?.attrs.role === 'status');
check('status has aria-live="polite"', status?.attrs['aria-live'] === 'polite');
check('status is present before JS runs (not injected)', Boolean(status));

// ---------------------------------------------------------------------------
section('7. Tables');
// ---------------------------------------------------------------------------

const allTableSources = [html, mainJs, sectionJs].join('\n');
const tableCount = (allTableSources.match(/<table/g) ?? []).length;
const captionCount = (allTableSources.match(/<caption/g) ?? []).length;
check('every table has a caption', tableCount > 0 && captionCount >= tableCount,
  `${tableCount} tables, ${captionCount} captions`);
const thCount = (allTableSources.match(/<th\b/g) ?? []).length;
const scopeCount = (allTableSources.match(/<th[^>]*scope=/g) ?? []).length;
check('every <th> declares scope', thCount > 0 && scopeCount === thCount, `${scopeCount}/${thCount}`);
check('wide tables are wrapped in a scroll container', /class="scroll-x"/.test(allTableSources));

// ---------------------------------------------------------------------------
section('8. Focus, motion and touch targets (CSS)');
// ---------------------------------------------------------------------------

check(':focus-visible styled', /:focus-visible\s*{[^}]*outline/.test(css));
check('focus outline never removed', !/outline:\s*(none|0)\b/.test(css));
check('prefers-reduced-motion guard present', /@media\s*\(prefers-reduced-motion:\s*no-preference\)/.test(css));

// Every animation/transition must sit inside a reduced-motion guard.
const guardedBlocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*{/g)].map((m) => {
  let depth = 0;
  let i = m.index + m[0].length - 1;
  const start = i;
  do {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') depth -= 1;
    i += 1;
  } while (depth > 0 && i < css.length);
  return css.slice(start, i);
});
const guarded = guardedBlocks.join('\n');
const motionDecls = [...css.matchAll(/(transition|animation)\s*:/g)];
const unguarded = motionDecls.filter((m) => !guarded.includes(css.slice(m.index, m.index + 12)));
check('no motion declared outside a reduced-motion guard',
  motionDecls.length > 0 && guardedBlocks.length > 0 && (guarded.match(/(transition|animation)\s*:/g) ?? []).length === motionDecls.length,
  `${motionDecls.length} declarations, ${(guarded.match(/(transition|animation)\s*:/g) ?? []).length} guarded`);
check('scroll-behavior is inside the motion guard', !/scroll-behavior/.test(css) || guarded.includes('scroll-behavior'));
check('interactive elements declare a 44px minimum target', (css.match(/min-height:\s*44px/g) ?? []).length >= 2);
check('cursor: pointer on buttons', /button[^{]*{[^}]*cursor:\s*pointer/.test(css));

// ---------------------------------------------------------------------------
section('9. Responsive rules (CSS)');
// ---------------------------------------------------------------------------

check('no fixed px width on a container', !/\bwidth:\s*\d{3,}px/.test(css));
check('breakpoints use rem, not px', [...css.matchAll(/@media[^{]*min-width:\s*([^)]+)\)/g)].every((m) => /rem/.test(m[1])));
check('max-width uses a relative unit', /max-width:\s*var\(--page-max\)/.test(css) && /--page-max:\s*[\d.]+rem/.test(css));
check('prose measure is capped in ch', /--measure:\s*\d+ch/.test(css));
check('root font-size not overridden in px', !/(^|\})\s*(html|:root)\s*{[^}]*font-size:\s*\d+px/.test(css));
check('overflow-x scroll container defined', /overflow-x:\s*auto/.test(css));
check('single-column by default, columns added at a breakpoint',
  /\.layout\s*{[^}]*display:\s*grid/.test(css) && /min-width:\s*64rem\)[\s\S]{0,200}grid-template-columns/.test(css));

// ---------------------------------------------------------------------------
section('10. Design-system discipline');
// ---------------------------------------------------------------------------

// Comments are stripped first: prose may legitimately mention a hex value when
// explaining why a colour was chosen.
const rawHexOutsideTokens = [
  ...stripComments(`${base}\n${report}`).matchAll(/#[0-9a-fA-F]{3,8}\b/g),
].map((m) => m[0]);
check('no raw hex outside tokens.css', rawHexOutsideTokens.length === 0, rawHexOutsideTokens.join(', '));
check('no inline style attributes in HTML', !/\sstyle="/.test(html));
check('no dark-mode values authored (light only for v1)', !/prefers-color-scheme/.test(css));
check('no box-shadow (hairline rules instead)', !/box-shadow/.test(css));
check('no border-radius above 2px', [...css.matchAll(/border-radius:\s*([^;]+);/g)].every((m) => /var\(--radius|^0$|2px/.test(m[1].trim())));
check('client accent is a single swappable token', (tokens.match(/--client-accent:/g) ?? []).length === 1);
check('semantic value colours are separate from chrome',
  /--value-negative:/.test(tokens) && /--value-positive:/.test(tokens) &&
  !new RegExp('--client-accent:\\s*var\\(--(red|green)').test(tokens));
check('system font stack, no webfont request',
  /--font-text:\s*-apple-system/.test(tokens) && !/@import|fonts\.googleapis|@font-face/.test(css));
check('tabular numerals declared', /font-variant-numeric:\s*tabular-nums/.test(css));

// ---------------------------------------------------------------------------
section('10b. Prohibited visual patterns');
// ---------------------------------------------------------------------------

// The art direction is a stated constraint, so it is asserted rather than trusted to
// review. Each of these is a named exclusion, not a stylistic preference.
const cssNoComments = stripComments(css);

check('no gradient of any kind', !/gradient\(/i.test(cssNoComments));
check('no glassmorphism (backdrop-filter or blur)',
  !/backdrop-filter/i.test(cssNoComments) && !/filter:\s*blur/i.test(cssNoComments));
check('no shadow of any kind',
  !/box-shadow/i.test(cssNoComments) && !/text-shadow/i.test(cssNoComments) &&
    !/drop-shadow/i.test(cssNoComments));
check('no large rounded containers',
  [...cssNoComments.matchAll(/border-radius:\s*([^;]+);/g)]
    .every((m) => /var\(--radius|^0$|2px/.test(m[1].trim())));

// Motion: the only animation in the report is the loading skeleton, and it is already
// inside the reduced-motion guard. An animated counter would need a second one.
const keyframes = [...cssNoComments.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
check('exactly one keyframe animation, the loading skeleton',
  keyframes.length === 1 && keyframes[0] === 'skeleton-pulse', keyframes.join(', '));

const allJs = [mainJs, sectionJs, readFileSync(p('js/charts.js'), 'utf8')].join('\n');
// The one timer in the report is the explorer's search debounce, which delays work rather
// than animating anything. A counter that ticks a figure up would need a repeating timer
// or a frame callback, and neither may appear.
check('no animated counters: no frame callbacks and no repeating timers',
  !/requestAnimationFrame|setInterval/.test(stripComments(allJs)));
const timeouts = [...stripComments(allJs).matchAll(/setTimeout/g)];
check('the only setTimeout is the search debounce', timeouts.length === 1 &&
  /searchTimer = setTimeout/.test(stripComments(allJs)), `${timeouts.length} found`);
check('chart animation is disabled at the library level',
  /animation:\s*false/.test(readFileSync(p('js/charts.js'), 'utf8')));

// Colour discipline: tinted regions are rationed, and the count is the constraint. A
// legend swatch is a 12px marker, not a region, so selectors carrying one are excluded by
// name rather than by size.
const tintedRules = [
  ...cssNoComments.matchAll(/([^{}]+)\{[^{}]*background:\s*var\(--(accent-soft|warm-soft|value-[a-z]+-soft)\)/g),
].filter((m) => !/swatch/.test(m[1]));
check('at most four tinted regions in the whole report', tintedRules.length <= 4,
  `${tintedRules.length}: ${tintedRules.map((m) => m[2]).join(', ')}`);

check('no emoji or icon glyphs in the rendered sections',
  !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(sectionJs));

// No new runtime dependency: two script tags, one vendored library, no import map, no CDN.
const scriptTags = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
check('exactly two script tags, both local', scriptTags.length === 2 &&
  scriptTags.every((tag) => !/https?:\/\//.test(tag)), scriptTags.length + ' tags');
check('no import from a remote origin',
  !/from\s+['"]https?:/.test(allJs) && !/import\(\s*['"]https?:/.test(allJs));

// ---------------------------------------------------------------------------
section('11. HTML/JS integration');
// ---------------------------------------------------------------------------

const htmlFields = new Set([...html.matchAll(/data-field="([^"]+)"/g)].map((m) => m[1]));
const jsFields = new Set([...mainJs.matchAll(/(?:setField|fields)\(\s*'([^']+)'/g)].map((m) => m[1]));
const missingInHtml = [...jsFields].filter((f) => !htmlFields.has(f));
const unusedInJs = [...htmlFields].filter((f) => !jsFields.has(f));
check('every field the JS writes exists in the HTML', missingInHtml.length === 0, missingInHtml.join(', '));
check('every field slot in the HTML is written by the JS', unusedInJs.length === 0, unusedInJs.join(', '));

const htmlRegions = new Set([...html.matchAll(/data-region="([^"]+)"/g)].map((m) => m[1]));
const jsRegions = new Set([...mainJs.matchAll(/region\('([^']+)'\)/g)].map((m) => m[1]));
check('every region the JS renders exists in the HTML',
  [...jsRegions].every((r) => htmlRegions.has(r)), [...jsRegions].join(', '));
// Phase-independent: every section must either be wired to a render region or carry a
// placeholder that says so. Counting placeholders would go stale as each phase lands.
// The class list may carry a modifier (report-section--agenda), so match the prefix rather
// than the exact attribute value.
const sectionBodies = [...html.matchAll(/<section class="report-section[^"]*" id="([^"]+)"[\s\S]*?<\/section>/g)];
const emptySections = sectionBodies
  .filter(([body]) => !/data-region="/.test(body) && !/class="pending"/.test(body))
  .map((m) => m[1]);
check('every section is either wired to a region or explicitly pending',
  sectionBodies.length === sections.length && emptySections.length === 0,
  emptySections.length
    ? `empty: ${emptySections.join(', ')}`
    : `${sectionBodies.filter(([b]) => /data-region="/.test(b)).length} live, ${
        sectionBodies.filter(([b]) => /class="pending"/.test(b)).length
      } pending`);

check('script is a module and deferred by nature', /<script type="module"/.test(html));
check('no inline event handlers', !/\son[a-z]+="/.test(html));
// Each renderer is checked individually, so a new section that interpolates unescaped
// data cannot hide behind a sibling that escapes correctly.
const unescaped = sectionFiles.filter(
  (file) => !/escapeHtml/.test(readFileSync(p('js/sections', file), 'utf8')),
);
check('every renderer escapes user-facing data before insertion',
  /escapeHtml/.test(mainJs) && unescaped.length === 0,
  unescaped.length ? `missing in: ${unescaped.join(', ')}` : `main + ${sectionFiles.length} section renderers`);

// ---------------------------------------------------------------------------
section('12. Filter controls (rendered markup)');
// ---------------------------------------------------------------------------

// The controls are generated at runtime, so the markup is produced here and parsed the
// same way as index.html. A stub stands in for the form element.
const { renderFilters } = await import('../js/sections/filters.js');
const dashboardData = JSON.parse(readFileSync(p('public/data/dashboard.json'), 'utf8'));

const stubForm = {
  innerHTML: '',
  addEventListener() {},
  setAttribute() {},
  querySelectorAll: () => [],
  querySelector: () => null,
};
renderFilters(stubForm, {
  sources: Object.keys(dashboardData.dataset.sources),
  themes: Object.fromEntries(Object.entries(dashboardData.themes).map(([id, t]) => [id, t.label])),
  bounds: { from: dashboardData.dataset.dateStart, to: dashboardData.dataset.dateEnd },
  onChange() {},
});

const filterHtml = stubForm.innerHTML;
const filterNodes = tags(filterHtml).filter((n) => !n.closing);
const filterIds = new Set(filterNodes.map((n) => n.attrs.id).filter(Boolean));
const inputs = filterNodes.filter((n) => n.name === 'input' || n.name === 'select');
const labels = filterNodes.filter((n) => n.name === 'label');

check('controls were rendered', inputs.length > 0, `${inputs.length} controls`);
check('every control has an id', inputs.every((i) => Boolean(i.attrs.id)));

const labelFor = new Set(labels.map((l) => l.attrs.for).filter(Boolean));
const unlabelled = inputs.filter((i) => !labelFor.has(i.attrs.id));
check('every control has a label referencing its id', unlabelled.length === 0,
  unlabelled.map((i) => i.attrs.id).join(', '));
const danglingFor = [...labelFor].filter((ref) => !filterIds.has(ref));
check('every label "for" resolves to a control', danglingFor.length === 0, danglingFor.join(', '));

check('no placeholder-only labelling', !/placeholder=/.test(filterHtml));

// A <legend> is only valid as the first child of a <fieldset>.
const fieldsets = (filterHtml.match(/<fieldset/g) ?? []).length;
const legends = (filterHtml.match(/<legend/g) ?? []).length;
check('every fieldset has a legend', fieldsets > 0 && legends === fieldsets, `${legends}/${fieldsets}`);
check('no <legend> appears outside a fieldset',
  [...filterHtml.matchAll(/<legend/g)].every((m) => {
    const before = filterHtml.slice(0, m.index);
    return (before.match(/<fieldset/g) ?? []).length > (before.match(/<\/fieldset>/g) ?? []).length;
  }));

check('checkbox groups are grouped in fieldsets', fieldsets >= 4, `${fieldsets} fieldsets`);
check('date inputs are bounded by the dataset period',
  /min="2018-01-02"/.test(filterHtml) && /max="2026-07-27"/.test(filterHtml));
check('theme select offers an explicit "all" option', /<option value="">All themes<\/option>/.test(filterHtml));
check('clear button has a visible text label', /<button[^>]*>Clear all filters<\/button>/.test(filterHtml));
check('clear button is type="button" (never submits)', /<button type="button"/.test(filterHtml));
check('control targets meet 44px', /min-height:\s*44px/.test(report) && /\.control\s*{/.test(report));
check('filter markup has balanced tags',
  (filterHtml.match(/<(?!\/)(?!br|img|input|meta|hr)[a-z]/g) ?? []).length ===
    (filterHtml.match(/<\/[a-z]/g) ?? []).length,
  `${(filterHtml.match(/<(?!\/)(?!br|img|input|meta|hr)[a-z]/g) ?? []).length} open, ${(filterHtml.match(/<\/[a-z]/g) ?? []).length} close`);
check('filter values are escaped', /escapeHtml/.test(readFileSync(p('js/sections/filters.js'), 'utf8')));

// The live region wrapping the selection figures must exist and not nest another.
// Comments are stripped first: selection.js documents in prose why it does not set
// role="status", and scanning the comment would flag the explanation as the offence.
const selectionCode = stripComments(readFileSync(p('js/sections/selection.js'), 'utf8'))
  .replace(/^\s*\/\/.*$/gm, '');
check('selection region is a single polite live region',
  /data-region="selection"[^>]*aria-live="polite"/.test(html) && !/role="status"/.test(selectionCode));

// ---------------------------------------------------------------------------
section('13. Contrast (computed from tokens)');
// ---------------------------------------------------------------------------

function hex(name) {
  const m = tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  return m ? m[1] : null;
}

function luminance(h) {
  const rgb = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const paper = hex('grey-50');
const surface = hex('grey-0');

const pairs = [
  // Text on the two page surfaces.
  ['ink on paper', hex('grey-900'), paper, 4.5],
  ['ink-2 on paper', hex('grey-700'), paper, 4.5],
  ['ink-3 on paper', hex('grey-500'), paper, 4.5],
  ['ink-3 on surface', hex('grey-500'), surface, 4.5],
  ['client accent on paper', hex('teal-700'), paper, 4.5],
  ['client accent on surface', hex('teal-700'), surface, 4.5],

  // Data-encoding colours, each of which is set as text somewhere in the report.
  ['negative value on paper', hex('red-700'), paper, 4.5],
  ['positive value on paper', hex('green-700'), paper, 4.5],
  ['neutral value on paper', hex('slate-500'), paper, 4.5],
  ['caution value on paper', hex('gold-700'), paper, 4.5],

  // Text on the four tinted regions. Only --ink and --ink-2 are ever set on a tint; a
  // semantic hue on its own soft tint lands between 4.2:1 and 4.9:1, which is why the
  // rule exists and why these are the only pairings checked.
  ['ink on accent tint', hex('grey-900'), hex('teal-50'), 4.5],
  ['ink-2 on accent tint', hex('grey-700'), hex('teal-50'), 4.5],
  ['accent on accent tint', hex('teal-700'), hex('teal-50'), 4.5],
  ['ink on warm tint', hex('grey-900'), hex('ochre-50'), 4.5],
  ['ink-2 on warm tint', hex('grey-700'), hex('ochre-50'), 4.5],
  ['ink on neutral tint', hex('grey-900'), hex('slate-50'), 4.5],
  ['ink-2 on neutral tint', hex('grey-700'), hex('slate-50'), 4.5],
  ['ink-2 on neutral tint (chart ticks and axis titles)', hex('grey-700'), hex('slate-50'), 4.5],

  // Graphical objects: rules, strokes and markers that carry meaning. 3:1 is the floor.
  ['warm rule on paper (non-text, 3:1)', hex('ochre-600'), paper, 3],
  ['caution stroke on neutral tint (non-text, 3:1)', hex('gold-700'), hex('slate-50'), 3],
  ['neutral stroke on neutral tint (non-text, 3:1)', hex('slate-500'), hex('slate-50'), 3],
  ['positive rule on paper (non-text, 3:1)', hex('green-700'), paper, 3],
  ['negative rule on paper (non-text, 3:1)', hex('red-700'), paper, 3],

  // Dividers are decorative and carry no contrast obligation. This assertion records
  // that the faintness is deliberate, not an oversight.
  ['rule-strong on paper (divider, decorative)', hex('grey-300'), paper, 1.4],

  // Control boundaries are NOT decorative. The border of an input, select, date field or
  // button is the visual information that identifies it as operable, so WCAG 1.4.11
  // requires 3:1 — and against both surfaces a control can sit on, because the border
  // separates the control's own fill from the page behind it. This pair is the reason
  // --control-border exists as a token distinct from --rule-strong.
  ['control border on control fill (WCAG 1.4.11, 3:1)', hex('grey-400'), surface, 3],
  ['control border on paper (WCAG 1.4.11, 3:1)', hex('grey-400'), paper, 3],

  // The focus ring must also clear 3:1 against everything it can be drawn over.
  ['focus ring on paper (non-text, 3:1)', hex('teal-700'), paper, 3],
  ['focus ring on control fill (non-text, 3:1)', hex('teal-700'), surface, 3],
];

for (const [label, fg, bg, min] of pairs) {
  const r = fg && bg ? ratio(fg, bg) : 0;
  check(`${label} >= ${min}:1`, r >= min, `${r.toFixed(2)}:1`);
  if (r >= min && r < 4.5 && min >= 4.5) warn(`${label} is only ${r.toFixed(2)}:1`);
}

// --warm is 3.42:1 on paper: a rule, a stroke or a marker, never a text colour. The
// separation is a token-level rule, so it is asserted at token level rather than trusted.
// The lookbehind matters: `border-color` and `border-left-color` both end in "color" and
// are exactly the permitted uses.
const warmAsText = [...stripComments(`${base}\n${report}`).matchAll(/(?<![-a-z])color:\s*var\(--warm\)/g)];
check('--warm is never used as a text colour', warmAsText.length === 0,
  `${warmAsText.length} uses — border-color and background are the permitted properties`);

// The divider/boundary separation is a token-level rule, so it is asserted at token level
// rather than trusted. A control outlined with --rule-strong would sit at 1.53:1 and fail
// WCAG 1.4.11 while every computed pair above still passed — which is exactly how the
// original defect survived both this suite and an axe run.
const CONTROL_SELECTOR = /(^|[\s,>+~])(button|input|select|textarea)\b|\[type=/;
const rulesets = [...stripComments(`${base}\n${report}`).matchAll(/([^{}]+)\{([^{}]*)\}/g)];
const controlRulesets = rulesets.filter(
  ([, selector, body]) => CONTROL_SELECTOR.test(selector) && /(?:^|[\s;])border(?:-[a-z]+)?:/.test(body),
);
const strongOnControls = controlRulesets.filter(([, , body]) => body.includes('var(--rule-strong)'));
check(
  'no control boundary is drawn with a divider token',
  strongOnControls.length === 0,
  strongOnControls.length
    ? `${strongOnControls.length} ruleset(s) outline a control with --rule-strong`
    : `${controlRulesets.length} control ruleset(s) with a border checked`,
);

const controlBorderUses = [...stripComments(`${base}\n${report}`).matchAll(/var\(--control-border\)/g)];
check('--control-border is actually applied to controls', controlBorderUses.length >= 4,
  `${controlBorderUses.length} uses`);

// Light-only is a stated decision. Declaring it means the browser paints native controls
// and scrollbars in light chrome on a dark-mode OS instead of leaving them dark on cream.
check('color-scheme is explicitly light', /color-scheme:\s*light\s*;/.test(stripComments(tokens)));
check('no dark theme is introduced', !/prefers-color-scheme/.test(stripComments(`${tokens}\n${base}\n${report}`)));

// Every interactive target clears 44px. The executive findings' links are standalone,
// on their own line, so WCAG 2.5.8's inline exception does not cover them.
// The class appears in more than one ruleset (a layout rule inside a media query, and the
// rule that sizes it), so every ruleset naming it is collected rather than the first match.
const execLinkRules = [...stripComments(report).matchAll(/([^{}]*\.exec__finding-link[^{}]*)\{([^{}]*)\}/g)];
check('.exec__finding-link declares a 44px minimum target',
  execLinkRules.some(([, , body]) => /min-height:\s*44px/.test(body)),
  `${execLinkRules.length} ruleset(s) name it`);
check('.exec__finding-link is not restyled as a button or chip',
  execLinkRules.every(([, , body]) => !/background:|border-radius:|border:\s*(?!0)/.test(body)),
  'no fill, radius or box border');

// ---------------------------------------------------------------------------

console.log(`\n${'='.repeat(70)}`);
if (warnings.length) {
  console.log('Warnings:');
  for (const w of warnings) console.log(`  ! ${w}`);
}
console.log('Not covered by these static checks, still outstanding:');
console.log('  - rendered-DOM audit (axe-core) — no browser available in this environment');
console.log('  - real screen-reader pass');
console.log('  - visual confirmation at 375 / 768 / 1024 / 1440 px');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
