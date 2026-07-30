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
});

export const createFilters = () => ({ ...DEFAULTS, sources: [], ratings: [], sentiments: [] });

/** Any filter narrowing the dataset? Drives the full-dataset narrative notice. */
export function isActive(filters) {
  return Boolean(
    filters.from ||
      filters.to ||
      filters.sources.length ||
      filters.ratings.length ||
      filters.theme ||
      filters.sentiments.length ||
      filters.writtenOnly,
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
  return parts;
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

  // De-duplicate so a repeated value cannot distort the control state.
  filters.sources = [...new Set(filters.sources)];
  filters.ratings = [...new Set(filters.ratings)].sort();
  filters.sentiments = [...new Set(filters.sentiments)];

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
  const query = params.toString();
  return query ? `#${query}` : '';
}
