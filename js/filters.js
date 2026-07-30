/**
 * Filter state: defaults, validation, application, and URL round-trip.
 *
 * Pure functions over plain objects. No DOM, no state held here — main.js owns the one
 * mutable filter object and passes it in.
 *
 * Filtering reads only fields the build produced: dates, source, rating, theme ids,
 * sentiment labels and the written-text flag. No review text is inspected.
 */

export const SENTIMENTS = ['positive', 'mixed', 'neutral', 'negative', 'unknown'];

export const DEFAULTS = Object.freeze({
  from: null, // ISO date, inclusive
  to: null, // ISO date, inclusive
  sources: [], // empty = all
  ratings: [], // empty = all
  theme: null, // single theme id, null = all
  sentiments: [], // empty = all
  writtenOnly: false,
  // Added for the review explorer. They live here rather than in explorer-local state so
  // there is exactly one filter system: the explorer's controls and the report's filter
  // band write to the same object, and every section stays consistent with the evidence.
  search: '', // plain substring over sanitised public text only
  travelGroups: [], // empty = all
  experienceTypes: [], // empty = all
  criticalOnly: false, // rating <= 2, all sources
  unansweredCriticalOnly: false, // rating <= 2 with no owner reply
  lowConfidenceOnly: false, // written reviews with sentiment confidence <= 0.75
});

export const SEARCH_MAX = 100;

/** Overall-sentiment confidence at or below this marks a written review low-confidence. */
export const LOW_CONFIDENCE_AT_OR_BELOW = 0.75;

export const createFilters = () => ({
  ...DEFAULTS,
  sources: [],
  ratings: [],
  sentiments: [],
  travelGroups: [],
  experienceTypes: [],
});

/** Any filter narrowing the dataset? Drives the full-dataset narrative notice. */
export function isActive(filters) {
  return Boolean(
    filters.from ||
      filters.to ||
      filters.sources.length ||
      filters.ratings.length ||
      filters.theme ||
      filters.sentiments.length ||
      filters.writtenOnly ||
      filters.search ||
      filters.travelGroups.length ||
      filters.experienceTypes.length ||
      filters.criticalOnly ||
      filters.unansweredCriticalOnly ||
      filters.lowConfidenceOnly,
  );
}

/** Human-readable list of what is currently applied. */
export function describe(filters, themeLabels = {}) {
  const parts = [];
  if (filters.from || filters.to) {
    parts.push(`dates ${filters.from ?? 'earliest'} to ${filters.to ?? 'latest'}`);
  }
  if (filters.sources.length) parts.push(`source ${filters.sources.join(', ')}`);
  if (filters.ratings.length) parts.push(`${[...filters.ratings].sort().join(', ')} star`);
  if (filters.theme) parts.push(`theme ${themeLabels[filters.theme] ?? filters.theme}`);
  if (filters.sentiments.length) parts.push(`sentiment ${filters.sentiments.join(', ')}`);
  if (filters.writtenOnly) parts.push('written reviews only');
  if (filters.search) parts.push(`text containing \u201c${filters.search}\u201d`);
  if (filters.travelGroups.length) parts.push(`travel group ${filters.travelGroups.join(', ')}`);
  if (filters.experienceTypes.length) {
    parts.push(`experience ${filters.experienceTypes.map((v) => v.replace(/_/g, ' ')).join(', ')}`);
  }
  if (filters.criticalOnly) parts.push('critical reviews only');
  if (filters.unansweredCriticalOnly) parts.push('unanswered critical only');
  if (filters.lowConfidenceOnly) parts.push('low-confidence classifications only');
  return parts;
}

/**
 * Plain case-insensitive substring match over text the build already sanitised.
 *
 * This is string containment and nothing else: no tokenising, no stemming, no synonyms,
 * no relevance scoring. Only `text` and `ownerResponse.text` are searched — both redacted
 * at build time — so a query can never reach an unpublished field.
 */
export function matchesSearch(record, needle) {
  if (!needle) return true;
  const query = needle.toLowerCase();
  if (record.text && record.text.toLowerCase().includes(query)) return true;
  const reply = record.ownerResponse?.text;
  return Boolean(reply && reply.toLowerCase().includes(query));
}

/**
 * Apply filters to records. Date bounds are inclusive by calendar day: `publishedAt` is
 * a full timestamp, so comparing the first 10 characters keeps a review published late
 * on the `to` date inside the range.
 */
export function applyFilters(records, filters) {
  const { from, to, sources, ratings, theme, sentiments, writtenOnly } = filters;
  const hasSources = sources.length > 0;
  const hasRatings = ratings.length > 0;
  const hasSentiments = sentiments.length > 0;

  return records.filter((r) => {
    if (writtenOnly && !r.classification.hasWrittenText) return false;
    if (hasRatings && !ratings.includes(r.rating)) return false;
    if (hasSources && !sources.includes(r.source)) return false;

    if (from || to) {
      const day = r.publishedAt.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
    }

    if (hasSentiments && !sentiments.includes(r.classification.overallSentiment.label)) {
      return false;
    }

    // A record matches a theme filter if that theme is among its assignments.
    if (theme && !r.classification.themes.some((t) => t.id === theme)) return false;

    // Explorer dimensions. Flags are recomputed from the record rather than read from the
    // flags array, so one definition of "critical" holds everywhere.
    if (filters.criticalOnly && r.rating > 2) return false;
    if (filters.unansweredCriticalOnly && (r.rating > 2 || r.ownerResponse !== null)) return false;
    if (filters.lowConfidenceOnly) {
      // Star-only reviews carry confidence 1.0 because they have no text, so they are
      // excluded rather than counted as maximally certain.
      if (!r.classification.hasWrittenText) return false;
      if (Number(r.classification.overallSentiment.confidence) > LOW_CONFIDENCE_AT_OR_BELOW) return false;
    }

    if (filters.travelGroups.length) {
      const group = r.classification.segments?.travelGroup ?? null;
      if (!group || !filters.travelGroups.includes(group)) return false;
    }
    if (filters.experienceTypes.length) {
      const experience = r.classification.segments?.experienceType ?? null;
      if (!experience || !filters.experienceTypes.includes(experience)) return false;
    }

    if (filters.search && !matchesSearch(r, filters.search)) return false;

    return true;
  });
}

// ---------------------------------------------------------------------------
// URL state — a flat hash query string. Only non-default keys are written, so a
// pristine view has a clean URL.
// ---------------------------------------------------------------------------

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse the hash. Unknown keys and invalid values are dropped silently rather than
 * throwing: a hand-edited or stale URL should degrade to a wider view, never an error.
 * `valid` supplies the known sources and theme ids so nothing outside the dataset
 * can enter state.
 */
export function fromHash(hash, valid = {}) {
  const filters = createFilters();
  const raw = (hash ?? '').replace(/^#/, '');
  if (!raw) return filters;

  const params = new URLSearchParams(raw);
  const knownSources = valid.sources ?? [];
  const knownThemes = valid.themes ?? [];

  const from = params.get('from');
  if (from && ISO_DAY.test(from)) filters.from = from;

  const to = params.get('to');
  if (to && ISO_DAY.test(to)) filters.to = to;

  // A reversed range would silently return nothing; drop the bound instead.
  if (filters.from && filters.to && filters.from > filters.to) filters.to = null;

  const csv = (key) => (params.get(key) ?? '').split(',').map((v) => v.trim()).filter(Boolean);

  filters.sources = csv('source').filter((s) => knownSources.includes(s));
  filters.ratings = csv('rating')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  filters.sentiments = csv('sentiment').filter((s) => SENTIMENTS.includes(s));

  const theme = params.get('theme');
  if (theme && knownThemes.includes(theme)) filters.theme = theme;

  filters.writtenOnly = params.get('written') === '1';

  // Explorer dimensions.
  const search = params.get('q');
  if (search) filters.search = search.slice(0, SEARCH_MAX);

  filters.travelGroups = csv('group').filter((v) => (valid.travelGroups ?? []).includes(v));
  filters.experienceTypes = csv('experience').filter((v) => (valid.experienceTypes ?? []).includes(v));
  filters.criticalOnly = params.get('critical') === '1';
  filters.unansweredCriticalOnly = params.get('unanswered') === '1';
  filters.lowConfidenceOnly = params.get('lowconf') === '1';

  // De-duplicate so a repeated value cannot distort the control state.
  filters.sources = [...new Set(filters.sources)];
  filters.ratings = [...new Set(filters.ratings)].sort();
  filters.sentiments = [...new Set(filters.sentiments)];
  filters.travelGroups = [...new Set(filters.travelGroups)];
  filters.experienceTypes = [...new Set(filters.experienceTypes)];

  return filters;
}

/** Serialise to a hash fragment. Returns '' when nothing is applied. */
export function toHash(filters) {
  const params = new URLSearchParams();
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.sources.length) params.set('source', filters.sources.join(','));
  if (filters.ratings.length) params.set('rating', [...filters.ratings].sort().join(','));
  if (filters.theme) params.set('theme', filters.theme);
  if (filters.sentiments.length) params.set('sentiment', filters.sentiments.join(','));
  if (filters.writtenOnly) params.set('written', '1');
  if (filters.search) params.set('q', filters.search.slice(0, SEARCH_MAX));
  if (filters.travelGroups.length) params.set('group', filters.travelGroups.join(','));
  if (filters.experienceTypes.length) params.set('experience', filters.experienceTypes.join(','));
  if (filters.criticalOnly) params.set('critical', '1');
  if (filters.unansweredCriticalOnly) params.set('unanswered', '1');
  if (filters.lowConfidenceOnly) params.set('lowconf', '1');
  const query = params.toString();
  return query ? `#${query}` : '';
}
