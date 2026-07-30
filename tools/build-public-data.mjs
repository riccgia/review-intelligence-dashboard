#!/usr/bin/env node
/**
 * Phase 2 — public data build.
 *
 * Reads canonical inputs READ-ONLY and emits sanitised assets:
 *
 *   data/client.json            ─┐
 *   data/analysis.json           │  read-only          ┌─ public/data/dashboard.json
 *   data/taxonomy.json           ├───────────────────► ├─ public/data/reviews.public.json
 *   data/reviews.enriched.json  ─┘                     └─ public/data/BUILD.json
 *   private/redaction-names.json ─┘ (private)
 *                                                      build-reports/redaction-log.json (private)
 *
 * Canonical files are hashed before and after the run and the build fails if any
 * byte changed. See docs/DATA_PIPELINE.md.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...parts) => resolve(ROOT, ...parts);

const BUILDER_VERSION = '2.0.0';
const LOW_CONFIDENCE_THRESHOLD = 0.75;
const SUPPRESSED_THEME_IDS = ['staff_recognition'];

const UNCERTAINTY_STATEMENT =
  'These groupings show only that several complaints were published within a short ' +
  'window and share one or more themes. They are not evidence of a single shared ' +
  'incident, of duplicated reviews, or of any coordination between reviewers. ' +
  'Windows may also reflect ordinary busy periods or unrelated visits.';

const CANONICAL = {
  client: 'data/client.json',
  analysis: 'data/analysis.json',
  taxonomy: 'data/taxonomy.json',
  reviews: 'data/reviews.enriched.json',
};

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const round = (n, dp = 4) => (Number.isFinite(n) ? Number(n.toFixed(dp)) : null);

function hashCanonical() {
  const out = {};
  for (const [key, rel] of Object.entries(CANONICAL)) {
    const buf = readFileSync(p(rel));
    out[key] = { path: rel, bytes: buf.length, sha256: sha256(buf) };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------

const before = hashCanonical();

const client = JSON.parse(readFileSync(p(CANONICAL.client), 'utf8'));
const analysis = JSON.parse(readFileSync(p(CANONICAL.analysis), 'utf8'));
const taxonomy = JSON.parse(readFileSync(p(CANONICAL.taxonomy), 'utf8'));
const reviews = JSON.parse(readFileSync(p(CANONICAL.reviews), 'utf8'));
const redactionConfig = JSON.parse(readFileSync(p('private/redaction-names.json'), 'utf8'));

const { createRedactor, redactString } = await import('./lib/redact.mjs');
const redactor = createRedactor(redactionConfig);

const redactionLog = [];
let redactedStringCount = 0;
let normalisedStringCount = 0;

/**
 * Redact one published string and record the audit trail privately.
 *
 * Every string is NFKC-normalised FIRST. This corpus contains names written in
 * styled Unicode (mathematical alphanumerics), which no amount of
 * case- or diacritic-tolerance in the name patterns would match. NFKC folds those
 * to plain ASCII so the name matcher sees them. Normalisation is a formatting
 * change applied to all published text and is accounted for separately from redaction.
 */
function clean(input, { reviewId, field, displayName = null }) {
  if (typeof input !== 'string' || input.length === 0) return input;
  const normalised = input.normalize('NFKC');
  if (normalised !== input) normalisedStringCount += 1;

  const { text, events } = redactString(normalised, { redactor, displayName });
  if (events.length > 0) {
    redactedStringCount += 1;
    redactionLog.push({ reviewId, field, events, before: input, after: text });
  }
  return text;
}

// ---------------------------------------------------------------------------
// Theme label map — labels only. Keyword arrays are never published, which makes
// browser-side classification structurally impossible rather than merely discouraged.
// ---------------------------------------------------------------------------

const themeLabels = {};
for (const theme of taxonomy.coreThemes) themeLabels[theme.id] = theme.label;
for (const list of Object.values(taxonomy.industryExtensions ?? {})) {
  for (const theme of list) themeLabels[theme.id] = theme.label;
}
for (const id of SUPPRESSED_THEME_IDS) delete themeLabels[id];

const isPublishedTheme = (id) => !SUPPRESSED_THEME_IDS.includes(id);

// ---------------------------------------------------------------------------
// reviews.public.json — field allowlist projection
// ---------------------------------------------------------------------------

const publicReviews = reviews.map((review) => {
  const displayName = review.reviewer?.displayName ?? null;
  const rating = Math.round(Number(review.rating)); // 24 records carry float ratings
  const hasWrittenText = Boolean(review.classification?.hasWrittenText);
  const sentiment = review.classification?.overallSentiment ?? {};
  const canonicalFlags = review.classification?.flags ?? [];

  // Flags are RECOMPUTED, not copied, so one definition holds everywhere:
  // critical = rating <= 2 across all sources, star-only included.
  const flags = [];
  if (!hasWrittenText) flags.push('star_only_review');
  if (rating <= 2) {
    flags.push('critical_review');
    if (hasWrittenText) flags.push('critical_review_with_text');
    if (!review.ownerResponse) flags.push('unanswered_critical_review');
  }
  if (canonicalFlags.includes('operational_risk')) flags.push('operational_risk');
  // Renamed: the canonical label implies a proven shared event.
  if (canonicalFlags.includes('possible_shared_incident')) flags.push('date_clustered_complaint');
  // Derived. Star-only records carry confidence 1.0 as an artifact of having no
  // text, so they are excluded rather than counted as maximally certain.
  if (hasWrittenText && Number(sentiment.confidence) <= LOW_CONFIDENCE_THRESHOLD) {
    flags.push('low_confidence');
  }

  const context = {};
  for (const [key, value] of Object.entries(review.context ?? {})) {
    context[key] = typeof value === 'string' ? clean(value, { reviewId: review.id, field: `context.${key}` }) : value;
  }

  const themes = (review.classification?.themes ?? [])
    .filter((theme) => isPublishedTheme(theme.id))
    .map((theme) => ({
      id: theme.id,
      sentiment: theme.sentiment,
      confidence: theme.confidence,
      evidence: clean(theme.evidence, { reviewId: review.id, field: 'evidence' }),
    }));

  const text = clean(review.text, { reviewId: review.id, field: 'text' });

  let ownerResponse = null;
  if (review.ownerResponse) {
    ownerResponse = {
      // displayName is passed so the reviewer's own name is removed from the
      // reply that greets them. Dropping the reviewer field alone is not enough.
      text: clean(review.ownerResponse.text, { reviewId: review.id, field: 'ownerResponse', displayName }),
      publishedAt: review.ownerResponse.publishedAt,
    };
  }

  return {
    id: review.id,
    source: review.source,
    publishedAt: review.publishedAt,
    rating,
    text,
    isTranslated: Boolean(review.translatedLanguage),
    originalLanguage: review.originalLanguage,
    translatedLanguage: review.translatedLanguage,
    mediaCount: review.mediaCount ?? 0,
    subratings: review.subratings ?? {},
    context,
    ownerResponse,
    classification: {
      overallSentiment: {
        label: sentiment.label,
        score: sentiment.score,
        confidence: sentiment.confidence,
      },
      hasWrittenText,
      themes,
      flags,
      segments: review.classification?.segments ?? {},
    },
  };
  // Deliberately absent: reviewer.*, sourceUrl, originalText, matchedTerms,
  // incidentClusterId, and every scraper-only field.
});

// ---------------------------------------------------------------------------
// Recomputed dataset figures
// ---------------------------------------------------------------------------

const writtenReviews = publicReviews.filter((r) => r.classification.hasWrittenText).length;
const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
for (const r of publicReviews) ratingDistribution[r.rating] += 1;

const sources = {};
for (const r of publicReviews) sources[r.source] = (sources[r.source] ?? 0) + 1;

const blendedAverage = publicReviews.reduce((sum, r) => sum + r.rating, 0) / publicReviews.length;
const withResponse = publicReviews.filter((r) => r.ownerResponse).length;
const criticalReviews = publicReviews.filter((r) => r.rating <= 2);
const criticalAnswered = criticalReviews.filter((r) => r.ownerResponse).length;
const lowConfidenceCount = publicReviews.filter((r) => r.classification.flags.includes('low_confidence')).length;

const googleCaptured = sources.Google ?? 0;
const googleNotCaptured = Math.max(0, (client.dataset?.reportedGoogleReviewCount ?? 0) - googleCaptured);

// ---------------------------------------------------------------------------
// Themes — three separate concepts. No composite score, no single ranking.
// ---------------------------------------------------------------------------

const priorityByTheme = {};
for (const item of analysis.actionBoard ?? []) priorityByTheme[item.themeId] = item.priority;

const publicThemes = {};
for (const [id, theme] of Object.entries(analysis.themes ?? {})) {
  if (!isPublishedTheme(id)) continue;
  const counts = theme.sentimentCounts ?? {};
  publicThemes[id] = {
    label: themeLabels[id] ?? theme.label,
    frequency: {
      mentions: theme.mentions,
      shareOfWrittenReviews: theme.coverageOfWrittenReviews,
    },
    negativeSignal: {
      negativeMentions: counts.negative ?? 0,
      negativeShare: theme.negativeShare,
      averageRatingWhenMentioned: theme.averageRatingWhenMentioned,
    },
    managementPriority: priorityByTheme[id] ?? null,
    sentimentCounts: counts,
    examples: Object.fromEntries(
      Object.entries(theme.examples ?? {}).map(([label, list]) => [
        label,
        list.map((ex) => ({
          reviewId: ex.reviewId,
          rating: Math.round(Number(ex.rating)),
          publishedAt: ex.publishedAt,
          evidence: clean(ex.evidence, { reviewId: ex.reviewId, field: 'analysis.example' }),
          confidence: ex.confidence,
        })),
      ]),
    ),
  };
}

const filterSuppressed = (list) => (list ?? []).filter((item) => isPublishedTheme(item.themeId));

// ---------------------------------------------------------------------------
// dashboard.json
// ---------------------------------------------------------------------------

const dashboard = {
  schemaVersion: '1.0.0',
  buildVersion: BUILDER_VERSION,
  client: {
    // clientId reconciled to the identity file's value; both spellings recorded in BUILD.json.
    id: client.client.id,
    name: client.client.name,
    industry: client.client.industry,
    categories: client.client.categories,
    location: client.client.location,
    publicProfileUrl: client.client.publicProfileUrl,
    // client.imageUrl deliberately dropped: hotlinked googleusercontent asset.
  },
  dashboard: client.dashboard,
  dataset: {
    generatedAt: client.dataset.generatedAt,
    totalReviews: publicReviews.length,
    writtenReviews,
    starOnlyReviews: publicReviews.length - writtenReviews,
    semanticCoverage: round(writtenReviews / publicReviews.length),
    dateStart: analysis.dataset.dateStart,
    dateEnd: analysis.dataset.dateEnd,
    sources,
    ratingDistribution,
    methodologyNote: analysis.dataset.methodologyNote,
    // Google-specific and blended figures are separate objects so no view can
    // present one as the other.
    googlePublished: {
      score: client.dataset.reportedGoogleScore,
      reviewCount: client.dataset.reportedGoogleReviewCount,
      note: 'Published by Google for this business. Covers Google reviews only.',
    },
    googleCaptured: {
      reviewCount: googleCaptured,
      notCaptured: googleNotCaptured,
      notCapturedShare: round(googleNotCaptured / (client.dataset.reportedGoogleReviewCount || 1)),
      note: 'Google reviews present in this dataset.',
    },
    blended: {
      averageRating: round(blendedAverage, 3),
      reviewCount: publicReviews.length,
      sources,
      note: "This dataset's own cross-source average. It is not the Google rating and does not appear on Google.",
    },
  },
  narrative: {
    headline: analysis.executiveSummary?.headline ?? null,
    strengths: filterSuppressed(analysis.executiveSummary?.strengths),
    risks: filterSuppressed(analysis.executiveSummary?.risks),
    appliesTo: 'full dataset',
    filterNotice:
      'Narrative and recommendations reflect the full dataset. Figures elsewhere reflect the active selection.',
  },
  themes: publicThemes,
  trends: { monthly: analysis.trends?.monthly ?? [] },
  segments: analysis.segments ?? {},
  reputationManagement: {
    ownerResponses: withResponse,
    ownerResponseRate: round(withResponse / publicReviews.length),
    criticalReviews: criticalReviews.length,
    criticalReviewResponses: criticalAnswered,
    criticalReviewResponseRate: round(criticalAnswered / (criticalReviews.length || 1)),
    unansweredCriticalReviews: criticalReviews.length - criticalAnswered,
    criticalDefinition: 'Rating of 2 or below, all sources, written and star-only reviews included.',
  },
  complaintPatterns: {
    label: 'date-clustered complaint patterns',
    uncertaintyStatement: UNCERTAINTY_STATEMENT,
    patterns: (analysis.incidentClusters ?? []).map((cluster) => ({
      id: cluster.id,
      windowStart: cluster.dateStart,
      windowEnd: cluster.dateEnd,
      complaintCount: cluster.reviewCount,
      reviewIds: cluster.reviewIds,
      sharedThemes: (cluster.sharedThemes ?? []).filter(isPublishedTheme),
      // cluster.confidence deliberately dropped: a 0.95 beside a cluster reads as proof.
    })),
  },
  recommendedActions: filterSuppressed(analysis.actionBoard).map((item) => ({
    themeId: item.themeId,
    theme: item.theme,
    managementPriority: item.priority,
    frequency: {
      mentions: item.evidence?.mentions,
      shareOfWrittenReviews: publicThemes[item.themeId]?.frequency.shareOfWrittenReviews ?? null,
    },
    negativeSignal: {
      negativeMentions: item.evidence?.negativeMentions,
      negativeShare: item.evidence?.negativeShare,
      averageRatingWhenMentioned: item.evidence?.averageRatingWhenMentioned,
    },
    recommendedAction: item.recommendedAction,
    suggestedOwner: item.suggestedOwner,
    successMeasure: item.successMeasure,
    // item.priorityScore deliberately dropped: no composite ranking is published.
  })),
  method: {
    classificationMethod: analysis.quality?.classificationMethod,
    classificationVersion: analysis.quality?.classificationVersion,
    limitations: analysis.quality?.limitations ?? [],
    recommendedValidation: analysis.quality?.recommendedValidation,
    semanticCoverageNote: `Theme figures cover the ${writtenReviews} reviews containing written text. Rating figures cover all ${publicReviews.length} reviews.`,
    derivedFlags: {
      low_confidence: {
        rule: `Written reviews where overall sentiment confidence <= ${LOW_CONFIDENCE_THRESHOLD}.`,
        threshold: LOW_CONFIDENCE_THRESHOLD,
        count: lowConfidenceCount,
        excludes: 'Star-only reviews, which carry confidence 1.0 only because they contain no text.',
        usage: 'Available in the review explorer and methodology only. Never used in executive metrics or management priority.',
      },
    },
    omittedFeatures: {
      rating_text_mismatch:
        'Not published in version 1. The classifier uses the star rating as a prior on sentiment, so ' +
        'sentiment cannot contradict the rating. Subrating and theme-sentiment disagreement measure ' +
        'different concepts and are not merged under this label. Requires manual validation first.',
    },
    redaction: {
      statement: 'Public excerpts have been lightly redacted for privacy.',
      rules: [
        'Names of identified staff and owners are replaced with a neutral role, or removed where a role word already appears beside the name.',
        "A reviewer's own name is removed from the owner response that replies to them.",
        'Contact details are removed.',
        'Reviewer names, reviewer identifiers, profile and photo URLs, and direct source review URLs are not published at all.',
      ],
      verificationNote:
        'Public excerpts cannot be independently verified against their source through this build, because direct source URLs are withheld.',
    },
    excludedFromPublicBuild: [
      'reviewer.displayName, reviewer.reviewCount, reviewer.isLocalGuide',
      'sourceUrl (direct source review links)',
      'originalText (untranslated original wording)',
      'classification.themes[].matchedTerms',
      'classification.incidentClusterId',
      'taxonomy keyword lists',
      `theme: ${SUPPRESSED_THEME_IDS.join(', ')} (named-person analysis)`,
      'actionBoard.priorityScore (composite ranking)',
      'incidentClusters[].confidence',
      'client.imageUrl (hotlinked third-party asset)',
    ],
  },
};

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

mkdirSync(p('public/data'), { recursive: true });
mkdirSync(p('build-reports'), { recursive: true });

const write = (rel, value) => {
  const json = `${JSON.stringify(value, null, 2)}\n`;
  writeFileSync(p(rel), json, 'utf8');
  return { path: rel, bytes: Buffer.byteLength(json), sha256: sha256(json) };
};

const writtenDashboard = write('public/data/dashboard.json', dashboard);
const writtenReviewsFile = write('public/data/reviews.public.json', publicReviews);

const after = hashCanonical();
const canonicalIntact = Object.keys(CANONICAL).every((k) => before[k].sha256 === after[k].sha256);
if (!canonicalIntact) {
  console.error('FATAL: a canonical input changed during the build. Aborting without writing BUILD.json.');
  process.exit(1);
}

const buildRecord = {
  builderVersion: BUILDER_VERSION,
  generatedAt: new Date().toISOString(),
  canonicalInputs: before,
  privateInputs: {
    redactionNames: {
      path: 'private/redaction-names.json',
      sha256: sha256(readFileSync(p('private/redaction-names.json'))),
      individuals: redactionConfig.individuals.length,
      note: 'Contents are private and are not published.',
    },
  },
  canonicalIntegrity: {
    verified: true,
    method: 'sha256 compared before and after the build; the build only reads canonical files.',
  },
  clientIdReconciliation: {
    published: client.client.id,
    sources: { 'data/client.json': client.client.id, 'data/analysis.json': analysis.clientId },
    note: 'The identity file value is authoritative.',
  },
  thresholds: { lowConfidence: LOW_CONFIDENCE_THRESHOLD },
  transformations: [
    'Field allowlist projection for every review record.',
    'All published strings NFKC-normalised, folding styled Unicode letters to plain ASCII so name matching cannot be bypassed by decorative text.',
    'Ratings cast to integers (24 canonical records carried float ratings).',
    'ratingDistribution coalesced from split integer/float keys into five integer buckets.',
    'Critical-review flags recomputed as rating <= 2 across all sources; a separate critical_review_with_text label marks records carrying written evidence.',
    'possible_shared_incident renamed to date_clustered_complaint.',
    'low_confidence derived for written reviews at the threshold above; star-only excluded.',
    'rating_text_mismatch not derived or published.',
    'Identified staff and owner names redacted to neutral roles.',
    'Reviewer names removed from owner responses.',
    'Contact details removed.',
    'staff_recognition theme removed from records, theme map, narrative and actions.',
    'Taxonomy reduced to theme id/label pairs; keyword lists dropped.',
    'priorityScore and incident-cluster confidence dropped.',
    'Incident clusters relabelled as date-clustered complaint patterns with a mandatory uncertainty statement.',
  ],
  outputs: [writtenDashboard, writtenReviewsFile],
  counts: {
    records: publicReviews.length,
    writtenReviews,
    starOnlyReviews: publicReviews.length - writtenReviews,
    ratingDistribution,
    criticalReviews: criticalReviews.length,
    unansweredCriticalReviews: criticalReviews.length - criticalAnswered,
    lowConfidence: lowConfidenceCount,
    publishedThemes: Object.keys(publicThemes).length,
    suppressedThemes: SUPPRESSED_THEME_IDS,
    redactedStrings: redactedStringCount,
    redactionEvents: redactionLog.reduce((n, entry) => n + entry.events.length, 0),
    unicodeNormalisedStrings: normalisedStringCount,
  },
};

write('public/data/BUILD.json', buildRecord);

// Private audit log. Contains original text and therefore the original names:
// it must never be committed or published.
writeFileSync(
  p('build-reports/redaction-log.json'),
  `${JSON.stringify({ generatedAt: buildRecord.generatedAt, entries: redactionLog }, null, 2)}\n`,
  'utf8',
);

console.log('Build complete.');
console.log(`  records            ${publicReviews.length}`);
console.log(`  written / star-only ${writtenReviews} / ${publicReviews.length - writtenReviews}`);
console.log(`  themes published    ${Object.keys(publicThemes).length} (suppressed: ${SUPPRESSED_THEME_IDS.join(', ')})`);
console.log(`  low_confidence      ${lowConfidenceCount} at <= ${LOW_CONFIDENCE_THRESHOLD}`);
console.log(`  critical / unanswered ${criticalReviews.length} / ${criticalReviews.length - criticalAnswered}`);
console.log(`  redacted strings    ${redactedStringCount} (${buildRecord.counts.redactionEvents} substitutions)`);
console.log(`  canonical intact    ${canonicalIntact ? 'yes' : 'NO'}`);
console.log(`  outputs             ${writtenDashboard.bytes} B dashboard, ${writtenReviewsFile.bytes} B reviews`);
