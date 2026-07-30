/**
 * Derivation layer — arithmetic over already-classified records.
 *
 * Pure: no DOM, no fetch, no shared state. Same input, same output.
 *
 * WHAT THIS MODULE MAY DO: count, sum, average, group, and compute share-of-n over
 * fields the build already produced.
 *
 * WHAT IT MUST NOT DO: tokenise text, match keywords, score sentiment, or assign
 * themes. Theme ids and sentiment labels are read as opaque values that were decided
 * by the offline classifier. No review text is read here at all — `text`, `evidence`
 * and `context` are never touched, which is enforced by a check in tools/check-derive.mjs.
 *
 * Two denominators exist and must never be mixed:
 *   - rating metrics use every record, star-only included
 *   - theme metrics use only records with written text
 */

const RATINGS = [1, 2, 3, 4, 5];

/** Below this many reviews in a month, the figure is marked as a low sample. */
export const LOW_SAMPLE_THRESHOLD = 10;

/** Months in the rolling window, including the current month. */
export const ROLLING_WINDOW = 3;

const monthKey = (iso) => iso.slice(0, 7);

/** Every month from `first` to `last` inclusive, so absent months are representable. */
function monthAxis(first, last) {
  const out = [];
  let [year, month] = first.split('-').map(Number);
  const [lastYear, lastMonth] = last.split('-').map(Number);
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    out.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

/**
 * Monthly volume and a rolling average rating.
 *
 * The axis is continuous, so a month with no reviews is present with `reviewCount: 0`
 * and `averageRating: null`. A null breaks the line rather than joining across the gap,
 * which is what keeps a closure period from reading as a smooth trend.
 *
 * The rolling figure is weighted by review count across the window — the mean of the
 * reviews in those months, not the mean of their monthly means, which would let a month
 * with two reviews pull as hard as one with forty.
 *
 * A month with no reviews gets a null rolling value even when the two preceding months
 * have data. A window-based figure could be computed there, but plotting a point above a
 * month in which nothing happened draws a line straight through a closure period, which
 * is the exact reading the gap is meant to prevent.
 */
export function monthlySeries(records) {
  if (records.length === 0) return [];

  const buckets = new Map();
  for (const r of records) {
    const key = monthKey(r.publishedAt);
    const bucket = buckets.get(key) ?? { count: 0, total: 0 };
    bucket.count += 1;
    bucket.total += r.rating;
    buckets.set(key, bucket);
  }

  const keys = [...buckets.keys()].sort();
  const axis = monthAxis(keys[0], keys[keys.length - 1]);

  return axis.map((month, index) => {
    const bucket = buckets.get(month);
    const count = bucket?.count ?? 0;

    let windowCount = 0;
    let windowTotal = 0;
    for (let back = 0; back < ROLLING_WINDOW; back += 1) {
      const previous = buckets.get(axis[index - back]);
      if (previous) {
        windowCount += previous.count;
        windowTotal += previous.total;
      }
    }

    return {
      month,
      reviewCount: count,
      hasData: count > 0,
      averageRating: count > 0 ? Number((bucket.total / count).toFixed(3)) : null,
      rollingAverage:
        count > 0 && windowCount > 0 ? Number((windowTotal / windowCount).toFixed(3)) : null,
      rollingReviewCount: windowCount,
      lowSample: count > 0 && count < LOW_SAMPLE_THRESHOLD,
    };
  });
}

/** Rounded to `dp`, or null when there is nothing to average. */
function mean(values, dp = 3) {
  if (values.length === 0) return null;
  const total = values.reduce((sum, v) => sum + v, 0);
  return Number((total / values.length).toFixed(dp));
}

const share = (part, whole, dp = 4) => (whole === 0 ? null : Number((part / whole).toFixed(dp)));

/**
 * Aggregate a set of records.
 * Every returned figure is safe to render when `records` is empty: counts are 0 and
 * averages/shares are null rather than NaN.
 */
export function derive(records) {
  const written = records.filter((r) => r.classification.hasWrittenText);

  // -- Ratings: all records, star-only included -----------------------------
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const sources = {};
  let earliest = null;
  let latest = null;

  for (const r of records) {
    if (distribution[r.rating] !== undefined) distribution[r.rating] += 1;
    sources[r.source] = (sources[r.source] ?? 0) + 1;
    if (earliest === null || r.publishedAt < earliest) earliest = r.publishedAt;
    if (latest === null || r.publishedAt > latest) latest = r.publishedAt;
  }

  // -- Response and critical reviews ----------------------------------------
  // Critical is rating <= 2 across all sources, written and star-only alike.
  // Recomputed here rather than read from flags so the definition holds for any subset.
  const responded = records.filter((r) => r.ownerResponse !== null);
  const critical = records.filter((r) => r.rating <= 2);
  const criticalResponded = critical.filter((r) => r.ownerResponse !== null);
  // Critical reviews split by whether they carry written evidence. The two are reported
  // separately because a star-only complaint gives an owner nothing to reply to, and
  // folding them together would overstate what could have been actioned.
  const criticalWithText = critical.filter((r) => r.classification.hasWrittenText);
  const criticalWithTextResponded = criticalWithText.filter((r) => r.ownerResponse !== null);

  // -- Themes: written records only ------------------------------------------
  const themes = {};
  for (const record of written) {
    for (const theme of record.classification.themes) {
      const entry = (themes[theme.id] ??= {
        mentions: 0,
        sentimentCounts: { positive: 0, negative: 0, mixed: 0, neutral: 0 },
        ratings: [],
        lowConfidence: 0,
      });
      entry.mentions += 1;
      if (entry.sentimentCounts[theme.sentiment] !== undefined) {
        entry.sentimentCounts[theme.sentiment] += 1;
      }
      entry.ratings.push(record.rating);
      if (theme.confidence <= 0.75) entry.lowConfidence += 1;
    }
  }

  const themeMetrics = {};
  for (const [id, entry] of Object.entries(themes)) {
    const negative = entry.sentimentCounts.negative;
    themeMetrics[id] = {
      // Frequency, negative signal and confidence stay in separate objects. No composite
      // score is produced here, and none should be produced downstream.
      frequency: {
        mentions: entry.mentions,
        shareOfWrittenReviews: share(entry.mentions, written.length),
      },
      negativeSignal: {
        negativeMentions: negative,
        negativeShare: share(negative, entry.mentions),
        averageRatingWhenMentioned: mean(entry.ratings),
      },
      confidence: {
        lowConfidenceMentions: entry.lowConfidence,
        lowConfidenceShare: share(entry.lowConfidence, entry.mentions),
      },
      sentimentCounts: entry.sentimentCounts,
    };
  }

  // -- Segments: counts and average rating per value -------------------------
  const segments = {};
  for (const key of ['travelGroup', 'tripType', 'experienceType']) {
    const buckets = {};
    for (const r of records) {
      const value = r.classification.segments?.[key] ?? null;
      if (value === null) continue;
      (buckets[value] ??= []).push(r);
    }
    segments[key] = Object.entries(buckets)
      .map(([value, list]) => ({
        segment: value,
        reviewCount: list.length,
        averageRating: mean(list.map((r) => r.rating)),
        criticalShare: share(list.filter((r) => r.rating <= 2).length, list.length),
      }))
      .sort((a, b) => b.reviewCount - a.reviewCount);
    // Coverage is stated so a sparse segment cannot be read as a complete picture.
    segments[key].coverage = {
      classified: Object.values(buckets).reduce((n, list) => n + list.length, 0),
      of: records.length,
    };
  }

  // -- Flags ----------------------------------------------------------------
  const flagCounts = {};
  for (const r of records) {
    for (const flag of r.classification.flags) {
      flagCounts[flag] = (flagCounts[flag] ?? 0) + 1;
    }
  }

  return {
    monthly: monthlySeries(records),
    totals: {
      reviews: records.length,
      writtenReviews: written.length,
      starOnlyReviews: records.length - written.length,
      semanticCoverage: share(written.length, records.length),
    },
    ratings: {
      average: mean(records.map((r) => r.rating)),
      distribution,
      sources,
    },
    period: { from: earliest, to: latest },
    response: {
      ownerResponses: responded.length,
      ownerResponseRate: share(responded.length, records.length),
      criticalReviews: critical.length,
      criticalReviewResponses: criticalResponded.length,
      criticalReviewResponseRate: share(criticalResponded.length, critical.length),
      unansweredCriticalReviews: critical.length - criticalResponded.length,
      criticalWithText: criticalWithText.length,
      criticalStarOnly: critical.length - criticalWithText.length,
      criticalWithTextResponses: criticalWithTextResponded.length,
      criticalWithTextResponseRate: share(criticalWithTextResponded.length, criticalWithText.length),
      unansweredCriticalWithText: criticalWithText.length - criticalWithTextResponded.length,
      criticalDefinition: 'Rating of 2 or below, all sources, written and star-only included.',
    },
    themes: themeMetrics,
    segments,
    flagCounts,
  };
}

export { RATINGS };
