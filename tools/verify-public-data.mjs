#!/usr/bin/env node
/**
 * Phase 2 — privacy and integrity checks for the public build.
 *
 * Matching here is deliberately INDEPENDENT of the builder's matching. The builder
 * expands names into Unicode-confusable character classes; this verifier instead
 * strips the published text to NFKD, removes diacritics and case-folds, then looks
 * for plain ASCII names. A blind spot in one method therefore cannot hide a leak
 * from the other. Only the token-boundary technique is shared, via lib/name-boundary.mjs
 * — see that file for why ASCII `\b` is wrong for a corpus containing Sinhala and Tamil.
 *
 * Every name and token match is whole-token. Substring matching was removed because a
 * short name matches inside ordinary English words, and a privacy gate that fails on
 * ordinary English is a gate that gets ignored. Genuine standalone names still fail
 * loudly. See test-name-boundary.mjs, which demonstrates both halves with placeholders.
 *
 * Exit code 0 = every check passed. Non-zero = at least one failure.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { flattenForMatch, nameMatcher, tokenMatcher } from './lib/name-boundary.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...parts) => resolve(ROOT, ...parts);

let failures = 0;
let passes = 0;

function check(label, ok, detail = '') {
  if (ok) {
    passes += 1;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const section = (name) => console.log(`\n${name}`);

/**
 * Aggressive normalisation: NFKD, strip combining marks, casefold, collapse space, and
 * treat underscores as separators. Shared with the matchers so haystack and needle are
 * normalised identically. See lib/name-boundary.mjs.
 */
const flatten = flattenForMatch;

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------

const publicFiles = listFiles(p('public'));
const publicBlobs = publicFiles.map((f) => ({
  path: relative(ROOT, f),
  raw: readFileSync(f, 'utf8'),
}));
const publicFlat = publicBlobs.map((b) => ({ path: b.path, flat: flatten(b.raw) }));

const dashboard = JSON.parse(readFileSync(p('public/data/dashboard.json'), 'utf8'));
const publicReviews = JSON.parse(readFileSync(p('public/data/reviews.public.json'), 'utf8'));
const build = JSON.parse(readFileSync(p('public/data/BUILD.json'), 'utf8'));

const canonicalReviews = JSON.parse(readFileSync(p('data/reviews.enriched.json'), 'utf8'));
const analysis = JSON.parse(readFileSync(p('data/analysis.json'), 'utf8'));
const redactionConfig = JSON.parse(readFileSync(p('private/redaction-names.json'), 'utf8'));

console.log(`Verifying ${publicFiles.length} file(s) under public/\n${'='.repeat(64)}`);

// ---------------------------------------------------------------------------
section('1. Canonical integrity (build may only read canonical files)');
// ---------------------------------------------------------------------------

for (const [key, record] of Object.entries(build.canonicalInputs)) {
  const buf = readFileSync(p(record.path));
  const actual = createHash('sha256').update(buf).digest('hex');
  check(
    `${record.path} unchanged since build`,
    actual === record.sha256 && buf.length === record.bytes,
    `${buf.length} B`,
  );
}
check('build recorded canonical integrity as verified', build.canonicalIntegrity?.verified === true);

// ---------------------------------------------------------------------------
section('2. Identified staff and owner names absent from public assets');
// ---------------------------------------------------------------------------

const allNames = redactionConfig.individuals.flatMap((i) => i.names);
// Compiled once and reused by both this check and the whole-repo sweep in section 12.
const nameMatchers = allNames
  .map((name) => ({ name, re: nameMatcher(name) }))
  .filter((m) => m.re !== null);
const nameLeaks = [];
for (const { name, re } of nameMatchers) {
  for (const { path, flat } of publicFlat) {
    if (re.test(flat)) nameLeaks.push(`${name} in ${path}`);
  }
}
check(
  `all ${allNames.length} identified name forms absent`,
  nameLeaks.length === 0,
  nameLeaks.length ? nameLeaks.slice(0, 8).join('; ') : `${allNames.length} forms checked across ${publicFlat.length} file(s)`,
);

// ---------------------------------------------------------------------------
section('3. Reviewer names absent from public assets');
// ---------------------------------------------------------------------------

const reviewerTokens = new Set();
for (const review of canonicalReviews) {
  const name = review.reviewer?.displayName;
  if (!name) continue;
  for (const token of name.split(/[\s._\-]+/)) {
    const clean = token.replace(/[^\p{L}]/gu, '');
    if (clean.length >= 5) reviewerTokens.add(flatten(clean));
  }
}
// Words that legitimately occur in review prose are excluded so the check stays
// meaningful rather than flagging ordinary English.
const PROSE = new Set(
  ['great', 'place', 'water', 'hotel', 'staff', 'lanka', 'clean', 'happy', 'sunny', 'sunshine', 'small',
   'travel', 'traveler', 'family', 'friend', 'photo', 'world', 'green', 'river', 'beach', 'daily',
   'night', 'lucky', 'super', 'thing', 'movie', 'music', 'nature', 'random', 'silent', 'sound',
   'story', 'style', 'sweet', 'young', 'crazy', 'dream', 'peace', 'prince', 'queen', 'smile',
   'spice', 'sugar', 'tiger', 'first', 'jungle', 'leisure', 'island', 'kitchen', 'guide', 'local',
   // Ordinary words and place names that also occur as reviewer display-name tokens.
   'anything', 'black', 'choice', 'construction', 'design', 'future', 'galle', 'garage',
   'major', 'power', 'seeing', 'sight'].map(flatten),
);
const reviewerLeaks = [];
for (const token of reviewerTokens) {
  if (PROSE.has(token)) continue;
  // Whole-token only: substring matching would flag "makin" inside "making" and
  // "harin" inside "sharing", drowning real leaks in false positives. The boundary is
  // Unicode-aware rather than `\b`, so a token sitting against Sinhala or Tamil script
  // is not treated as standing alone.
  const re = tokenMatcher(token);
  if (!re) continue;
  for (const { path, flat } of publicFlat) {
    if (re.test(flat)) reviewerLeaks.push(`${token} in ${path}`);
  }
}
check(
  'no reviewer display-name token appears in public assets',
  reviewerLeaks.length === 0,
  reviewerLeaks.length ? `${reviewerLeaks.length} leak(s): ${reviewerLeaks.slice(0, 10).join('; ')}` : `${reviewerTokens.size} tokens checked`,
);

// ---------------------------------------------------------------------------
section('3b. Residual personal-name candidates in published text');
// ---------------------------------------------------------------------------

// A hand-curated name list is never provably complete: each manual sweep of this
// corpus surfaced more names. This check re-runs the discovery heuristics against
// the PUBLISHED text so a missed name fails the build instead of shipping quietly.
// Any hit must be triaged into private/redaction-names.json or into the allowlist below.

const HONORIFICS_AFTER = /(?:maama|mama|anna|ayya|aiya|malli|akka|uncle|aunty|nangi|nona)/i;
const ROLE_CUE = /(?:life\s?g(?:ua|au|a)rds?|manager|receptionist|front\s+desk|security\s+officer|chef|cook|host|house\s?keeping|pool\s+atten(?:der|dant))/i;

const NOT_A_NAME = new Set(
  ['team', 'staff', 'were', 'was', 'very', 'also', 'and', 'the', 'they', 'are', 'member', 'members',
   'service', 'guard', 'guards', 'people', 'person', 'good', 'great', 'nice', 'best', 'always',
   'there', 'here', 'with', 'from', 'this', 'that', 'these', 'those', 'name', 'guys', 'girls',
   'boys', 'man', 'men', 'woman', 'women', 'crew', 'himself', 'herself', 'helped', 'provided',
   'provide', 'stationed', 'stood', 'support', 'even', 'just', 'made', 'near', 'then', 'will',
   'having', 'handled', 'asked', 'cooked', 'decided', 'deserve', 'ensures', 'maintains',
   'intervened', 'appeared', 'actually', 'overall', 'really', 'reduce', 'trip', 'food', 'dinner',
   'presentation', 'concentrates', 'friendly', 'leisure', 'neither', 'outing', 'working', 'lady',
   'gentleman', 'boy', 'girl', 'kids', 'child', 'children', 'everyone', 'someone', 'anybody',
   'attentive', 'kind', 'helpful', 'available', 'present', 'again', 'while', 'when', 'whole',
   'water', 'pool', 'room', 'rooms', 'place', 'hotel', 'villa', 'resort', 'entrance', 'special',
   'amazing', 'excellent', 'wonderful', 'perfect', 'lovely', 'super', 'thanks', 'thank',
   // Ordinary words that follow a role cue or precede an honorific in this corpus.
   'because', 'gave', 'deserves', 'several', 'general', 'brother', 'sister', 'went',
   'everywhere', 'always', 'never', 'himself', 'somebody'].map((w) => w),
);

const publishedStrings = [];
for (const r of publicReviews) {
  if (r.text) publishedStrings.push(r.text);
  if (r.ownerResponse?.text) publishedStrings.push(r.ownerResponse.text);
  for (const value of Object.values(r.context ?? {})) if (typeof value === 'string') publishedStrings.push(value);
  for (const t of r.classification.themes) if (t.evidence) publishedStrings.push(t.evidence);
}
for (const theme of Object.values(dashboard.themes)) {
  for (const list of Object.values(theme.examples ?? {})) {
    for (const ex of list) if (ex.evidence) publishedStrings.push(ex.evidence);
  }
}

const candidates = new Map();
const noteCandidate = (token, context) => {
  const key = token.toLowerCase();
  if (NOT_A_NAME.has(key) || key.length < 4) return;
  if (!candidates.has(key)) candidates.set(key, { token, context });
};

for (const s of publishedStrings) {
  // token immediately before a Sinhala honorific
  for (const m of s.matchAll(new RegExp(`\\b([A-Za-z]{4,})\\s+${HONORIFICS_AFTER.source}\\b`, 'gi'))) {
    noteCandidate(m[1], m[0]);
  }
  // token immediately after a role cue
  for (const m of s.matchAll(new RegExp(`${ROLE_CUE.source}\\s+(?:team[,\\s]+)?([A-Za-z]{4,})\\b`, 'gi'))) {
    noteCandidate(m[1], m[0]);
  }
  // An all-caps heuristic was tried here and removed: this corpus shouts for emphasis
  // ("COCKROACHES", "NO WORDS TO SAY", "DO NOT RECOMMEND"), so it produced only noise
  // and no true positives. Names in this corpus consistently appear beside an honorific
  // or a role word, which the two checks above cover. Residual risk is documented in
  // docs/DATA_PIPELINE.md rather than hidden behind a check that cries wolf.
}

// Styled Unicode (mathematical alphanumerics) previously slipped a name
// past the matcher. Asserting every published string is already NFKC-normalised
// closes that bypass permanently rather than relying on the name list catching each variant.
const unnormalised = publishedStrings.filter((s) => s !== s.normalize('NFKC'));
check(
  'every published string is NFKC-normalised (no styled-Unicode bypass)',
  unnormalised.length === 0,
  unnormalised.length ? `${unnormalised.length} string(s) not normalised` : `${publishedStrings.length} strings`,
);

check(
  'no residual personal-name candidate in published text',
  candidates.size === 0,
  candidates.size
    ? `${candidates.size} to triage: ${[...candidates.values()].map((c) => c.token).slice(0, 12).join(', ')}`
    : `${publishedStrings.length} published strings swept`,
);

// ---------------------------------------------------------------------------
section('4. Withheld fields and identifiers');
// ---------------------------------------------------------------------------

// Withheld fields must be checked STRUCTURALLY, as keys and values. A raw substring
// scan would also flag dashboard.json's own excludedFromPublicBuild list, which
// names each withheld field on purpose — the transparency record is not a leak.

function collect(value, keys = new Set(), flagValues = new Set(), themeIds = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, keys, flagValues, themeIds);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      keys.add(key);
      if (key === 'flags' && Array.isArray(child)) for (const f of child) flagValues.add(f);
      if (key === 'id' && typeof child === 'string') themeIds.add(child);
      collect(child, keys, flagValues, themeIds);
    }
  }
  return { keys, flagValues, themeIds };
}

const structures = {
  'dashboard.json': collect(dashboard),
  'reviews.public.json': collect(publicReviews),
  'BUILD.json': collect(build),
};

const FORBIDDEN_KEYS = [
  'displayName', 'reviewer', 'reviewerId', 'reviewerUrl', 'reviewerPhotoUrl', 'profileUrl',
  'photoUrl', 'isLocalGuide', 'sourceUrl', 'originalText', 'matchedTerms', 'incidentClusterId',
  'priorityScore', 'keywords', 'imageUrl',
];
for (const [file, { keys }] of Object.entries(structures)) {
  const hits = FORBIDDEN_KEYS.filter((k) => keys.has(k));
  check(`${file}: no withheld field appears as a key`, hits.length === 0, hits.join(', '));
}

const FORBIDDEN_FLAGS = ['rating_text_mismatch', 'possible_shared_incident'];
const allFlags = new Set([...structures['reviews.public.json'].flagValues]);
check(
  'no withheld or renamed flag value is emitted',
  FORBIDDEN_FLAGS.every((f) => !allFlags.has(f)),
  `emitted: ${[...allFlags].sort().join(', ')}`,
);
check('suppressed theme id never appears as a theme id',
  !structures['reviews.public.json'].themeIds.has('staff_recognition') &&
  !Object.keys(dashboard.themes).includes('staff_recognition'));

// Strings that must never appear anywhere, in prose or data.
for (const token of ['googleusercontent', 'source-data', 'raw-apify', 'lh3.google']) {
  const hits = publicBlobs.filter((b) => b.raw.includes(token)).map((b) => b.path);
  check(`"${token}" absent from every public file`, hits.length === 0, hits.join(', '));
}

// Inverse check: the withheld fields must be DOCUMENTED, not silently dropped.
const excluded = (dashboard.method.excludedFromPublicBuild ?? []).join(' | ');
check(
  'withheld fields are documented in the published method block',
  ['displayName', 'sourceUrl', 'matchedTerms', 'priorityScore', 'staff_recognition', 'keyword'].every((t) =>
    excluded.includes(t),
  ),
  `${dashboard.method.excludedFromPublicBuild?.length} entries`,
);

const emailHits = publicBlobs.filter((b) => /[\w.+-]+@[\w-]+\.[\w]{2,}/.test(b.raw)).map((b) => b.path);
check('no email addresses', emailHits.length === 0, emailHits.join(', '));

const phoneHits = publicBlobs.filter((b) => /(?:\+94|\b0)\d[\d\s-]{7,}\d/.test(b.raw)).map((b) => b.path);
check('no phone-like numbers', phoneHits.length === 0, phoneHits.join(', '));

check(
  'no review record carries a reviewer object',
  publicReviews.every((r) => r.reviewer === undefined),
);

// ---------------------------------------------------------------------------
section('5. Complaint-pattern wording');
// ---------------------------------------------------------------------------

const patterns = dashboard.complaintPatterns;
check('label is "date-clustered complaint patterns"', patterns?.label === 'date-clustered complaint patterns');
check('uncertainty statement present', typeof patterns?.uncertaintyStatement === 'string' && patterns.uncertaintyStatement.length > 80);
check(
  'uncertainty statement denies shared incident, duplication and coordination',
  ['shared', 'duplicat', 'coordinat'].every((w) => patterns.uncertaintyStatement.toLowerCase().includes(w)),
);
check('no pattern exposes a confidence score', (patterns?.patterns ?? []).every((x) => x.confidence === undefined));
check('patterns carried over', (patterns?.patterns ?? []).length === (analysis.incidentClusters ?? []).length,
  `${patterns?.patterns?.length} of ${analysis.incidentClusters?.length}`);
// "incident" is barred from OUR authored labels and flags. It legitimately occurs in
// reviewer and owner prose ("didn't seem to notice the incident"), which is quoted
// content, not a claim the build is making.
const authored = [
  patterns?.label,
  ...Object.keys(patterns ?? {}),
  ...(patterns?.patterns ?? []).flatMap((x) => Object.keys(x)),
  ...[...allFlags],
  ...Object.keys(dashboard.themes),
].filter((s) => typeof s === 'string');
check(
  'no authored label, key or flag uses the word "incident"',
  authored.every((s) => !/incident/i.test(s)),
  authored.filter((s) => /incident/i.test(s)).join(', '),
);
check(
  'the uncertainty statement itself avoids asserting an incident occurred',
  /not evidence of a single shared/i.test(patterns?.uncertaintyStatement ?? ''),
);

// ---------------------------------------------------------------------------
section('6. Ratings, distribution and record integrity');
// ---------------------------------------------------------------------------

check('record count is 1100', publicReviews.length === 1100, String(publicReviews.length));
check('every rating is an integer 1-5', publicReviews.every((r) => Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5));

const dist = dashboard.dataset.ratingDistribution;
const distKeys = Object.keys(dist);
check('ratingDistribution has exactly 5 keys', distKeys.length === 5, distKeys.join(','));
check('ratingDistribution keys are integers 1-5', distKeys.every((k) => /^[1-5]$/.test(k)));
const distSum = Object.values(dist).reduce((a, b) => a + b, 0);
check('ratingDistribution sums to 1100', distSum === 1100, String(distSum));

const expectedDist = { 1: 122, 2: 29, 3: 68, 4: 188, 5: 693 };
check(
  'coalesced distribution matches the canonical int+float totals',
  distKeys.every((k) => dist[k] === expectedDist[k]),
  JSON.stringify(dist),
);

// ---------------------------------------------------------------------------
section('7. Reproduces canonical figures (arithmetic integrity)');
// ---------------------------------------------------------------------------

const avg = publicReviews.reduce((s, r) => s + r.rating, 0) / publicReviews.length;
check('blended average matches analysis.json to 3 dp', Math.abs(avg - analysis.dataset.averageRating) < 0.0005,
  `${avg.toFixed(3)} vs ${analysis.dataset.averageRating}`);

const responded = publicReviews.filter((r) => r.ownerResponse).length;
check('owner-response count matches', responded === analysis.reputationManagement.ownerResponses,
  `${responded} vs ${analysis.reputationManagement.ownerResponses}`);

const critical = publicReviews.filter((r) => r.rating <= 2);
check('critical count is 151 (rating <= 2, all sources)', critical.length === 151 &&
  critical.length === analysis.reputationManagement.criticalReviews, String(critical.length));

const unanswered = critical.filter((r) => !r.ownerResponse).length;
check('unanswered critical count is 127', unanswered === 127 &&
  unanswered === analysis.reputationManagement.unansweredCriticalReviews, String(unanswered));

const written = publicReviews.filter((r) => r.classification.hasWrittenText).length;
check('written-review count is 654', written === 654, String(written));

check('every flagged critical_review has rating <= 2',
  publicReviews.filter((r) => r.classification.flags.includes('critical_review')).every((r) => r.rating <= 2));
check('critical_review flag count is 151',
  publicReviews.filter((r) => r.classification.flags.includes('critical_review')).length === 151);
check('critical_review_with_text flag count is 113',
  publicReviews.filter((r) => r.classification.flags.includes('critical_review_with_text')).length === 113);

// ---------------------------------------------------------------------------
section('8. Derived low_confidence flag');
// ---------------------------------------------------------------------------

const lowConf = publicReviews.filter((r) => r.classification.flags.includes('low_confidence'));
check('threshold recorded as 0.75', dashboard.method.derivedFlags.low_confidence.threshold === 0.75);
check('threshold recorded in BUILD.json', build.thresholds.lowConfidence === 0.75);
check('count is 126', lowConf.length === 126, String(lowConf.length));
check('no star-only review is flagged low_confidence',
  lowConf.every((r) => r.classification.hasWrittenText));
check('all flagged records are at or below the threshold',
  lowConf.every((r) => r.classification.overallSentiment.confidence <= 0.75));
check('count agrees with dashboard method block',
  dashboard.method.derivedFlags.low_confidence.count === lowConf.length);

// ---------------------------------------------------------------------------
section('9. Themes, priority and narrative');
// ---------------------------------------------------------------------------

check('15 themes published (staff_recognition suppressed)', Object.keys(dashboard.themes).length === 15,
  String(Object.keys(dashboard.themes).length));
check('no record references a suppressed theme',
  publicReviews.every((r) => r.classification.themes.every((t) => t.id !== 'staff_recognition')));
check('every theme exposes frequency and negativeSignal separately',
  Object.values(dashboard.themes).every((t) => t.frequency?.mentions !== undefined && t.negativeSignal?.negativeShare !== undefined));
check('no theme or action exposes a composite score',
  Object.values(dashboard.themes).every((t) => t.priorityScore === undefined) &&
  dashboard.recommendedActions.every((a) => a.priorityScore === undefined));
check('management priority preserved as authored',
  dashboard.recommendedActions.filter((a) => a.managementPriority === 'High').length === 5 &&
  dashboard.recommendedActions.filter((a) => a.managementPriority === 'Medium').length === 4);
const safety = dashboard.recommendedActions.find((a) => a.themeId === 'safety');
check('Safety remains High priority despite low frequency',
  safety?.managementPriority === 'High',
  `mentions ${safety?.frequency?.mentions}, negShare ${safety?.negativeSignal?.negativeShare}`);
check('narrative carries the full-dataset notice',
  typeof dashboard.narrative.filterNotice === 'string' && dashboard.narrative.filterNotice.length > 20);

// ---------------------------------------------------------------------------
section('10. Rating presentation separation');
// ---------------------------------------------------------------------------

const ds = dashboard.dataset;
check('googlePublished block present and Google-scoped', ds.googlePublished?.score === 4.2 && ds.googlePublished?.reviewCount === 1089);
check('googleCaptured records the coverage gap', ds.googleCaptured?.reviewCount === 1076 && ds.googleCaptured?.notCaptured === 13);
check('blended block is separate and labelled', ds.blended?.reviewCount === 1100 && /not the Google rating/i.test(ds.blended?.note ?? ''));
check('blended average is not presented as the Google score', ds.blended.averageRating !== ds.googlePublished.score);

// ---------------------------------------------------------------------------
section('11. Redaction disclosure');
// ---------------------------------------------------------------------------

check('redaction statement present', /lightly redacted/i.test(dashboard.method.redaction?.statement ?? ''));
check('does not claim independent verifiability',
  /cannot be independently verified/i.test(dashboard.method.redaction?.verificationNote ?? ''));
check('rating_text_mismatch documented as omitted', typeof dashboard.method.omittedFeatures?.rating_text_mismatch === 'string');
check('redaction actually occurred', build.counts.redactedStrings > 0, `${build.counts.redactedStrings} strings, ${build.counts.redactionEvents} substitutions`);
const neutralHits = publicBlobs.filter((b) => /a staff member|the lifeguard|the manager|several staff members|our guest/.test(b.raw)).length;
check('neutral role replacements present in published text', neutralHits > 0, `${neutralHits} file(s)`);

// ---------------------------------------------------------------------------
section('12. Publication boundary (git)');
// ---------------------------------------------------------------------------

let tracked = '';
try {
  tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' });
} catch {
  tracked = '';
}
const trackedList = tracked.split('\n').filter(Boolean);
const leakedTracked = trackedList.filter((f) =>
  /^source-data\//.test(f) || /^private\//.test(f) || /^build-reports\//.test(f) ||
  f === 'data/reviews.enriched.json' || f === 'data/taxonomy.json' || f === 'data/analysis.json');
check('no private or name-bearing file is tracked by git', leakedTracked.length === 0, leakedTracked.join(', '));

// The strongest available gate: scan every file git would publish — not just public/ —
// for any identified name. data/analysis.json was staged for a public repo and carried
// a staff name inside a theme evidence quote; only a whole-repo sweep catches that.
const trackedLeaks = [];
for (const file of trackedList) {
  let raw;
  try {
    raw = readFileSync(p(file), 'utf8');
  } catch {
    continue; // unreadable or binary
  }
  const flatRaw = flatten(raw);
  for (const { name, re } of nameMatchers) {
    if (re.test(flatRaw)) trackedLeaks.push(`${name} in ${file}`);
  }
  // Must match the JSON key form, not any mention. docs/DATA_MODEL.md documents
  // "displayName" as a schema field, and dashboard.json names it in
  // method.excludedFromPublicBuild — which section 4 requires to be present. Neither
  // is a leak; an actual `"displayName":` key would be.
  if (file.endsWith('.json') && /"displayName"\s*:/.test(raw)) {
    trackedLeaks.push(`displayName key in ${file}`);
  }
}
check(
  'no git-tracked file contains an identified name',
  trackedLeaks.length === 0,
  trackedLeaks.length ? trackedLeaks.slice(0, 6).join('; ') : `${trackedList.length} tracked files swept`,
);

for (const path of ['data/reviews.enriched.json', 'data/taxonomy.json', 'data/analysis.json', 'private/redaction-names.json', 'build-reports/redaction-log.json']) {
  let ignored = false;
  try {
    execSync(`git check-ignore -q "${path}"`, { cwd: ROOT });
    ignored = true;
  } catch {
    ignored = false;
  }
  check(`${path} is gitignored`, ignored);
}

// ---------------------------------------------------------------------------
console.log(`\n${'='.repeat(64)}`);
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
