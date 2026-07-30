#!/usr/bin/env node
/**
 * Phase 6 — checks for response management, complaint patterns and recommended actions.
 *
 * The renderers are pure, so they run in Node against the real published data. Emphasis is
 * on the claims the report must NOT make: that a reply resolved something, that a cluster
 * shows coordination, or that priority is a computed rank.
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
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const { renderResponses } = await import('../js/sections/responses.js');
const { renderPatterns, UNCERTAINTY_STATEMENT } = await import('../js/sections/patterns.js');
const { renderActions } = await import('../js/sections/actions.js');
const { derive } = await import('../js/derive.js');
const { applyFilters, createFilters } = await import('../js/filters.js');

const dashboard = JSON.parse(readFileSync(p('public/data/dashboard.json'), 'utf8'));
const records = JSON.parse(readFileSync(p('public/data/reviews.public.json'), 'utf8'));
const baseline = derive(records);
const noFilters = createFilters();
const f = (o) => ({ ...createFilters(), ...o });

const render = (fn, context) => {
  const container = { innerHTML: '', onclick: null };
  fn(container, context);
  return container;
};

const responses = render(renderResponses, {
  dashboard, metrics: baseline, baseline, records, filters: noFilters,
});
const patterns = render(renderPatterns, { dashboard, records, filters: noFilters });
const actions = render(renderActions, { dashboard, metrics: baseline, records, filters: noFilters });

// ---------------------------------------------------------------------------
section('1. Response management — canonical figures');
// ---------------------------------------------------------------------------

const rm = dashboard.reputationManagement;
check('derived total responses is 141', baseline.response.ownerResponses === 141 &&
  baseline.response.ownerResponses === rm.ownerResponses);
check('derived critical reviews is 151', baseline.response.criticalReviews === 151);
check('derived answered critical is 24', baseline.response.criticalReviewResponses === 24);
check('derived unanswered critical is 127', baseline.response.unansweredCriticalReviews === 127);
check('all four figures appear in the rendered output',
  ['141', '151', '24', '127'].every((n) => responses.innerHTML.includes(n)));
check('overall response rate rendered as 12.8%', responses.innerHTML.includes('12.8%'));
check('critical response rate rendered as 15.9%', responses.innerHTML.includes('15.9%'));
// The canonical and derived wordings differ slightly ("star-only reviews included" vs
// "star-only included"), so the substance is checked rather than one exact string.
check('critical definition is stated',
  /Rating of 2 or below/i.test(prose(responses.innerHTML)) &&
    /all sources/i.test(prose(responses.innerHTML)) &&
    /star-only/i.test(prose(responses.innerHTML)));

// ---------------------------------------------------------------------------
section('2. All critical vs written critical is explicit');
// ---------------------------------------------------------------------------

check('derived split is 113 written / 38 star-only',
  baseline.response.criticalWithText === 113 && baseline.response.criticalStarOnly === 38);
check('both populations are rendered',
  responses.innerHTML.includes('113') && responses.innerHTML.includes('38'));
check('sub-rows name written evidence and star-only',
  /with written evidence/i.test(responses.innerHTML) && /star rating only/i.test(responses.innerHTML));
check('the distinction is explained in prose',
  /All critical reviews versus written critical reviews/i.test(prose(responses.innerHTML)));
check('states the two populations are never summed',
  /the two are never summed/i.test(prose(responses.innerHTML)));
check('written-and-unanswered backlog is surfaced',
  baseline.response.unansweredCriticalWithText === 90 &&
    responses.innerHTML.includes(String(baseline.response.unansweredCriticalWithText)),
  `${baseline.response.unansweredCriticalWithText} written and unanswered`);

// ---------------------------------------------------------------------------
section('3. No resolution claims, no latency');
// ---------------------------------------------------------------------------

const responsesProse = prose(responses.innerHTML);
check('states plainly that a reply is not a resolution',
  /A reply is not a resolution/i.test(responsesProse));
// "resolved" and "fixed" appear only inside denials here, so a bare keyword search would
// flag the very sentence that does the work. Every occurrence must sit close after a
// negation.
const resolutionWords = [...responsesProse.matchAll(/\b(resolved|fixed|remedied|solved)\b/gi)];
const unnegated = resolutionWords.filter((m) => {
  const before = responsesProse.slice(Math.max(0, m.index - 70), m.index);
  return !/\b(not|nothing|no|whether|never|without)\b/i.test(before);
});
check('no unnegated claim that an issue was resolved or fixed', unnegated.length === 0,
  `${resolutionWords.length} mentions, all negated`);
check('no word implying a successful outcome',
  !/\bsuccessful(ly)? resol|\bremedied\b|\bmade good\b/i.test(responsesProse));
check('latency is explicitly withheld', /Response latency is not reported/i.test(responsesProse));
check('the reason for withholding latency is given',
  /dated earlier than the review/i.test(responsesProse) && /194 days/.test(responsesProse));
check('no latency figure is rendered',
  !/\b(median|average)\s+(response\s+)?(time|latency)\b/i.test(responsesProse) &&
    !/\bdays to respond\b/i.test(responsesProse));

// Confirm the stated reason is true of the data, not just asserted in prose.
const withReplies = records.filter((r) => r.ownerResponse?.publishedAt);
const impossible = withReplies.filter(
  (r) => new Date(r.ownerResponse.publishedAt) < new Date(r.publishedAt),
);
check('the claim about impossible reply dates is true of the data',
  impossible.length === 5, `${impossible.length} replies predate their review`);

// ---------------------------------------------------------------------------
section('4. Complaint patterns — label and mandatory statement');
// ---------------------------------------------------------------------------

const REQUIRED =
  'Clustering reflects when complaints were posted, not evidence of a shared event, ' +
  'duplication, or coordination between reviewers.';

check('the mandatory statement matches the required wording exactly',
  UNCERTAINTY_STATEMENT === REQUIRED, JSON.stringify(UNCERTAINTY_STATEMENT.slice(0, 48) + '…'));
check('the statement is rendered verbatim', patterns.innerHTML.includes(esc(REQUIRED)));
check('the statement appears before any window',
  patterns.innerHTML.indexOf(esc(REQUIRED)) < patterns.innerHTML.indexOf('Window 1'));
check('the statement is marked as prominent, not a footnote',
  /class="statement"/.test(patterns.innerHTML));
check('the section heading uses the approved label',
  /Date-clustered complaint patterns/.test(readFileSync(p('index.html'), 'utf8')));

// ---------------------------------------------------------------------------
section('5. All 17 patterns render, with no confidence and no causality');
// ---------------------------------------------------------------------------

const patternCount = dashboard.complaintPatterns.patterns.length;
check('17 patterns exist in the data', patternCount === 17);
const windowLabels = (patterns.innerHTML.match(/Window \d+/g) ?? []).length;
check('all 17 windows render', windowLabels === 17, `${windowLabels} windows`);
check('every window shows its review count',
  dashboard.complaintPatterns.patterns.every((x) => patterns.innerHTML.includes(String(x.complaintCount))));
check('every window shows its date window',
  patterns.innerHTML.includes('27 July 2026') && (patterns.innerHTML.match(/\d{1,2} \w+ 20\d\d/g) ?? []).length >= 17);
check('shared themes are listed', /patterns__themes/.test(patterns.innerHTML) &&
  /Rules &amp; restrictions/.test(patterns.innerHTML));

check('no confidence score is present in the data',
  dashboard.complaintPatterns.patterns.every((x) => x.confidence === undefined));
check('no confidence score is rendered', !/confidence/i.test(patterns.innerHTML));
check('pattern ids are never rendered',
  dashboard.complaintPatterns.patterns.every((x) => !patterns.innerHTML.includes(x.id)));
check('the word "incident" does not reach the DOM', !/incident/i.test(patterns.innerHTML));

// Scope this to the report's own words. Two things are excluded first:
//   - the mandatory statement, which must contain "duplication" and "coordination" in order
//     to deny them, and which is verified verbatim above;
//   - quoted review text, which is reproduced faithfully and is not the report speaking. A
//     reviewer in this dataset writes "complete fake advertising" about the business's
//     marketing, which says nothing about whether reviews are genuine.
const patternsProse = prose(patterns.innerHTML);
const authoredOnly = patternsProse
  .replace(esc(REQUIRED), '')
  .replace(/<blockquote[\s\S]*?<\/blockquote>/g, '');
check('no coordination, fraud or duplication is implied in the report\'s own words',
  !/\b(coordinat|collusion|fraud|fake|astroturf|orchestrated|brigad|duplicat)/i.test(authoredOnly));
check('quoted review text is reproduced rather than sanitised of opinion',
  /<blockquote/.test(patternsProse), 'excerpts present and quoted verbatim');
check('no causal language about a shared event',
  !/\b(caused by|because of a single|the same incident|one event led)/i.test(patternsProse));
check('explicitly offers innocent explanations',
  /busy weekend|unrelated visits|ordinary variation/i.test(patternsProse));
check('excerpt note denies connecting reviewers',
  /does not connect these reviewers to one another/i.test(patternsProse));
check('windows are ordered chronologically, not by size',
  /most recent window first/i.test(patternsProse) && /No window is ranked above another/i.test(patternsProse));

// ---------------------------------------------------------------------------
section('6. Patterns under filters keep the authored definition');
// ---------------------------------------------------------------------------

const narrowed = applyFilters(records, f({ ratings: [1] }));
const patternsFiltered = render(renderPatterns, { dashboard, records: narrowed, filters: f({ ratings: [1] }) });
check('all 17 windows still render when filters narrow the records',
  (patternsFiltered.innerHTML.match(/Window \d+/g) ?? []).length === 17);
check('authored review counts are unchanged by filters',
  dashboard.complaintPatterns.patterns.every((x) => patternsFiltered.innerHTML.includes(String(x.complaintCount))));
check('an "in selection" column is added when filtered',
  /In selection/.test(patternsFiltered.innerHTML));
check('it is stated that windows do not change with the filters',
  /authored against the full dataset and do not change with the filters/i.test(prose(patternsFiltered.innerHTML)));
check('the mandatory statement survives filtering', patternsFiltered.innerHTML.includes(esc(REQUIRED)));

// ---------------------------------------------------------------------------
section('7. Recommended actions');
// ---------------------------------------------------------------------------

const list = dashboard.recommendedActions;
check('nine authored recommendations exist', list.length === 9);
const actionBlocks = (actions.innerHTML.match(/<li class="action">/g) ?? []).length;
check('all nine render', actionBlocks === 9, `${actionBlocks} blocks`);
check('each shows its authored priority',
  list.every((a) => actions.innerHTML.includes(a.managementPriority)) &&
    (actions.innerHTML.match(/class="action__priority"/g) ?? []).length === 9);
check('each shows theme, action, owner and success measure',
  list.every((a) =>
    actions.innerHTML.includes(esc(a.theme)) &&
    actions.innerHTML.includes(esc(a.recommendedAction)) &&
    actions.innerHTML.includes(esc(a.suggestedOwner)) &&
    actions.innerHTML.includes(esc(a.successMeasure.metric))));
check('each shows the target', list.every((a) => actions.innerHTML.includes(esc(a.successMeasure.target))));
// The agenda is read in a management meeting, so each action states the same seven things
// in the same order: the issue (the theme heading), why it matters, the evidence, the
// recommended action, the owner, the success measure and the target. Every value is
// published; the labels group them, they do not add a claim.
const AGENDA_FIELDS = ['Why it matters', 'Evidence', 'Recommended action', 'Suggested owner',
  'Success measure', 'Target'];
check('each action states the same seven fields',
  AGENDA_FIELDS.every((f) => new RegExp(`<dt>${f}</dt>`).test(actions.innerHTML)) &&
    /Management priority:/.test(actions.innerHTML),
  `${AGENDA_FIELDS.length} labelled fields plus the theme heading`);
check('the seven fields appear in the same order in every action',
  [...actions.innerHTML.matchAll(/<dt>([^<]+)<\/dt>/g)]
    .map((m) => m[1].trim())
    .every((label, i, all) => label === AGENDA_FIELDS[i % AGENDA_FIELDS.length] || !AGENDA_FIELDS.includes(all[0])));
check('target is its own field, not nested inside the success measure',
  /<dt>Target<\/dt>/.test(actions.innerHTML) && !/Target: /.test(actions.innerHTML));
check('no priorityScore in the data', list.every((a) => a.priorityScore === undefined));
check('no priorityScore or composite rank in the DOM',
  !/priorityScore/.test(actions.innerHTML) &&
    !/composite|overall rank|ranked \d|score of/i.test(prose(actions.innerHTML)));
check('states that priority is authored, not calculated',
  /an authored judgement, not a calculation/i.test(prose(actions.innerHTML)));
check('states the list is not ranked', /the list is not ranked/i.test(prose(actions.innerHTML)));
check('uses an editorial list, not cards',
  /<ol class="actions">/.test(actions.innerHTML) && !/class="[^"]*card/.test(actions.innerHTML));
check('no bullet chart or canvas', !/canvas|bullet/i.test(actions.innerHTML));

// Safety: High priority on low negative share, annotated.
const safety = list.find((a) => a.themeId === 'safety');
check('Safety is authored High on a low negative share',
  safety.managementPriority === 'High' && safety.negativeSignal.negativeShare < 0.1,
  `${percentish(safety.negativeSignal.negativeShare)} negative, ${safety.frequency.mentions} mentions`);
check('Safety retains High priority in the rendered output',
  new RegExp(`High[\\s\\S]{0,200}${safety.theme}`).test(actions.innerHTML));
check('the low-frequency/high-priority case is annotated',
  /priority is still High. That is an authored judgement about consequence/i.test(prose(actions.innerHTML)));
// ---------------------------------------------------------------------------
// The agenda bands. Actions are grouped by the AUTHORED management priority and by
// nothing else. Three properties have to hold, and together they are what keeps a band
// from becoming a ranking:
//   1. every action lands in the band its authored priority names,
//   2. authored order survives inside each band,
//   3. no composite score or combined ordering appears anywhere.
// ---------------------------------------------------------------------------

const BAND_OF = { High: 'Immediate', Medium: 'Next' };

const bandHtml = {};
for (const [priority, name] of Object.entries(BAND_OF)) {
  const start = actions.innerHTML.indexOf(`>${name}</h3>`);
  // Each band runs to the start of the next band heading, whichever comes first.
  const nextStarts = ['Immediate', 'Next', 'Protect']
    .map((other) => actions.innerHTML.indexOf(`>${other}</h3>`))
    .filter((index) => index > start);
  const end = nextStarts.length ? Math.min(...nextStarts) : actions.innerHTML.length;
  bandHtml[priority] = start === -1 ? '' : actions.innerHTML.slice(start, end);
}

check('both authored bands are rendered with their approved names',
  bandHtml.High.length > 0 && bandHtml.Medium.length > 0, 'Immediate, Next');

const misbanded = list.filter((a) => !bandHtml[a.managementPriority]?.includes(esc(a.theme)));
check('every action appears in the band its authored priority names', misbanded.length === 0,
  misbanded.length ? misbanded.map((a) => `${a.theme} (${a.managementPriority})`).join(', ')
    : `${list.filter((a) => a.managementPriority === 'High').length} Immediate, ${
        list.filter((a) => a.managementPriority === 'Medium').length} Next`);

check('no action appears in a band it does not belong to',
  list.every((a) =>
    Object.entries(bandHtml).every(([priority, band]) =>
      priority === a.managementPriority || !band.includes(esc(a.theme)))));

for (const [priority, name] of Object.entries(BAND_OF)) {
  const inBand = list.filter((a) => a.managementPriority === priority).map((a) => a.theme);
  check(`authored order is preserved within ${name}`,
    inBand.every((theme, i) =>
      bandHtml[priority].indexOf(esc(theme)) <
      (i + 1 < inBand.length ? bandHtml[priority].indexOf(esc(inBand[i + 1])) : Infinity)),
    inBand.join(' → '));
}

check('each band states that its items are not ranked',
  (actions.innerHTML.match(/are not ranked within the band/g) ?? []).length === 2);

// Protect is authored strengths, and must not read as a third action band.
const strengths = dashboard.narrative.strengths.slice(0, 3);
check('Protect is rendered from the authored strengths',
  strengths.every((s) => actions.innerHTML.includes(esc(s.theme))) &&
    />Protect<\/h3>/.test(actions.innerHTML));
// Protect is the band most likely to be misread as "low priority", so it states what it
// is three separate ways. The wording is pinned because the misreading is the risk.
check('Protect leads by saying these are strengths to retain, not problems to fix',
  /Strengths to retain, not problems to fix/i.test(prose(actions.innerHTML)));
check('Protect states that no corrective action is recommended',
  /No corrective action is recommended for any of them/i.test(prose(actions.innerHTML)));
check('Protect denies being a priority tier',
  /they carry no priority value/i.test(prose(actions.innerHTML)) &&
    /not a third tier below Next/i.test(prose(actions.innerHTML)));
check('Protect items are not action blocks',
  !/<ul class="protect">[\s\S]*?<li class="action">/.test(actions.innerHTML));
// Deliberately not a bare search for "score": the section's own disclaimer says "no score
// combines these measures", and a check that fails on the denial as well as the claim
// would push the disclaimer out of the report.
check('no band is derived from a figure rather than the authored field',
  !/priorityScore|weighted|composite|score of|band \d|scored [\d.]/i.test(prose(actions.innerHTML)));

// ---------------------------------------------------------------------------
section('8. Filtered evidence is distinguished from authored recommendations');
// ---------------------------------------------------------------------------

const actionsFiltered = render(renderActions, {
  dashboard,
  metrics: derive(narrowed),
  records: narrowed,
  filters: f({ ratings: [1] }),
});
check('a notice states recommendations describe the full dataset',
  /do not change with the filters/i.test(prose(actionsFiltered.innerHTML)) &&
    /class="notice"/.test(actionsFiltered.innerHTML));
check('filtered figures are labelled "In selection"',
  (actionsFiltered.innerHTML.match(/In selection:/g) ?? []).length >= 2);
check('authored figures remain present alongside',
  list.every((a) => actionsFiltered.innerHTML.includes(String(a.frequency.mentions))));
check('no "In selection" labels appear when unfiltered', !/In selection:/.test(actions.innerHTML));
check('authored priority is unchanged by filtering',
  list.every((a) => actionsFiltered.innerHTML.includes(a.managementPriority)));

// ---------------------------------------------------------------------------
section('9. Accessibility of the new disclosure controls');
// ---------------------------------------------------------------------------

for (const [name, html] of [['patterns', patterns.innerHTML], ['actions', actions.innerHTML],
  ['responses', responses.innerHTML]]) {
  const toggles = (html.match(/aria-expanded="(true|false)"/g) ?? []).length;
  const controls = (html.match(/aria-controls="/g) ?? []).length;
  if (name === 'responses') {
    check(`${name} uses a native details/summary disclosure`, /<details class="chart__data">/.test(html));
  } else {
    check(`${name} toggles expose aria-expanded and aria-controls`,
      toggles > 0 && toggles === controls, `${toggles} toggles, ${controls} controls`);
    check(`${name} panels are hidden until expanded`, /hidden/.test(html));
    check(`${name} toggles are real buttons`, /<button type="button"/.test(html));
  }
}
check('every new table has a caption',
  (patterns.innerHTML.match(/<caption>/g) ?? []).length >= 1 &&
    (responses.innerHTML.match(/<caption>/g) ?? []).length >= 1);
check('every th declares scope in the new sections',
  ['th scope="col"', 'th scope="row"'].every((s) => patterns.innerHTML.includes(s)) &&
    (responses.innerHTML.match(/<th\b/g) ?? []).length ===
      (responses.innerHTML.match(/<th[^>]*scope=/g) ?? []).length);
check('wide tables scroll inside their own container',
  /class="scroll-x"/.test(patterns.innerHTML) && /class="scroll-x"/.test(responses.innerHTML));
check('priority is not conveyed by colour alone',
  /<span class="visually-hidden">Management priority:<\/span>/.test(actions.innerHTML));

// ---------------------------------------------------------------------------
section('10. Empty and filtered states');
// ---------------------------------------------------------------------------

const emptyFilters = f({ ratings: [5], sentiments: ['negative'] });
const empty = applyFilters(records, emptyFilters);
const emptyMetrics = derive(empty);

for (const [name, fn, context] of [
  ['responses', renderResponses, { dashboard, metrics: emptyMetrics, baseline, records: empty, filters: emptyFilters }],
  ['patterns', renderPatterns, { dashboard, records: empty, filters: emptyFilters }],
  ['actions', renderActions, { dashboard, metrics: emptyMetrics, records: empty, filters: emptyFilters }],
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

const emptyResponses = render(renderResponses, {
  dashboard, metrics: emptyMetrics, baseline, records: empty, filters: emptyFilters,
});
check('responses states when no reply exists in the selection',
  /No review in the current selection has both written text and a published reply/i.test(prose(emptyResponses.innerHTML)));
check('full-dataset response figures survive an empty selection',
  emptyResponses.innerHTML.includes('141') && emptyResponses.innerHTML.includes('151'));

const emptyPatterns = render(renderPatterns, { dashboard, records: empty, filters: emptyFilters });
check('all 17 windows still render with no matching records',
  (emptyPatterns.innerHTML.match(/Window \d+/g) ?? []).length === 17);
check('mandatory statement survives an empty selection', emptyPatterns.innerHTML.includes(esc(REQUIRED)));

// ---------------------------------------------------------------------------
section('11. Privacy and no browser-side classification');
// ---------------------------------------------------------------------------

const everything = [responses, patterns, actions, actionsFiltered, patternsFiltered]
  .map((c) => c.innerHTML)
  .join('\n');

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
  check('no identified name reaches the rendered DOM', leaked.length === 0, leaked.join(', '));
} else {
  check('no identified name reaches the rendered DOM', true, 'SKIPPED — private config unavailable');
}

for (const token of ['sourceUrl', 'displayName', 'matchedTerms', 'keywords', 'priorityScore', 'reviewerId']) {
  check(`"${token}" absent from rendered output`, !everything.includes(token));
}
check('review ids are not printed as visible text', !/Ci9DQUlR/.test(everything));

// One excerpt in the agenda, under the first Immediate item, and it comes from the
// authored theme examples — so it does not move when a filter is applied.
const agendaQuotes = (actions.innerHTML.match(/class="pullquote /g) ?? []).length;
check('the agenda carries exactly one pull quote', agendaQuotes === 1, `${agendaQuotes} found`);
check('the agenda pull quote is authored, not selection-dependent',
  (actionsFiltered.innerHTML.match(/class="pullquote /g) ?? []).length === agendaQuotes &&
    [...actions.innerHTML.matchAll(/<blockquote class="pullquote__text">([\s\S]*?)</g)].every(
      ([, text]) => actionsFiltered.innerHTML.includes(text),
    ));
check('the agenda pull quote is labelled redacted',
  /lightly redacted for privacy/.test(actions.innerHTML));
check('excerpts are labelled as redacted',
  (everything.match(/lightly redacted/gi) ?? []).length >= 3);

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
for (const name of ['responses', 'patterns', 'actions']) {
  const code = stripComments(readFileSync(p(`js/sections/${name}.js`), 'utf8'));
  check(`${name}.js escapes review-derived text`, /escapeHtml/.test(code));
  check(`${name}.js does no keyword matching or scoring`,
    !/\.includes\(\s*['"][a-z]{4,}['"]\)/i.test(code) &&
      !/lexicon|polarity|sentimentScore/.test(code));
}
check('actions reads precomputed sentiment labels only',
  /theme\.sentiment !== 'negative'/.test(readFileSync(p('js/sections/actions.js'), 'utf8')));

function percentish(v) {
  return `${(v * 100).toFixed(1)}%`;
}

console.log(`\n${'='.repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
