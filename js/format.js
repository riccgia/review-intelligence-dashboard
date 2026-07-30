/**
 * Formatting helpers. Pure functions, no DOM, no state.
 */

const NUMBER = new Intl.NumberFormat('en-GB');
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });

export const count = (value) => (Number.isFinite(value) ? NUMBER.format(value) : '—');

/** Share expressed as a percentage. `dp` guards against implying false precision. */
export function percent(value, dp = 1) {
  if (!Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(dp)}%`;
}

export function date(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : DATE.format(d);
}

export function monthYear(iso) {
  if (!iso) return '—';
  // A bare "YYYY-MM-DD" parses as UTC, which is what the dataset means.
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : MONTH_YEAR.format(d);
}

/** "2018-01-02" to "2026-07-27" -> "Jan 2018 – Jul 2026" */
export const dateRange = (from, to) => `${monthYear(from)} – ${monthYear(to)}`;

/** { Google: 1076, Tripadvisor: 24 } -> "Google 1,076 · Tripadvisor 24" */
export const sourceList = (sources) =>
  Object.entries(sources ?? {})
    .map(([name, n]) => `${name} ${count(n)}`)
    .join(' · ');

/** Escape text for safe insertion via innerHTML. */
export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
