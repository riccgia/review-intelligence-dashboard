/**
 * Current-selection figures.
 *
 * A pure render function. Every number here is recomputed by js/derive.js from the
 * filtered records — none is read from the precomputed aggregates.
 *
 * Two rules are visible in the markup:
 *   - rating figures are labelled against all records in the selection, theme figures
 *     against written records only
 *   - when any filter is active, the authored narrative notice states that narrative and
 *     recommendations still describe the full dataset
 *
 * The container in index.html carries aria-live="polite". Nothing inside adds its own
 * role="status": nested live regions cause the same change to be announced twice.
 */

import { count, dateRange, sourceList, escapeHtml } from '../format.js';
import { describe, isActive } from '../filters.js';

const value = (v, fallback = '—') => (v === null || v === undefined ? fallback : v);

export function renderSelection(container, { metrics, filters, dashboard, themeLabels, elapsedMs }) {
  const active = isActive(filters);
  const applied = describe(filters, themeLabels);
  const { totals, ratings, response, period } = metrics;

  if (totals.reviews === 0) {
    container.innerHTML = `
      <p class="selection__count">No reviews match the current filters.</p>
      <p class="note">
        ${applied.length ? `Applied: ${escapeHtml(applied.join('; '))}.` : ''}
        Widen or clear the filters to see figures again.
      </p>
      ${noticeMarkup(dashboard, active)}
    `;
    return;
  }

  // A compact readout only. The figures themselves live in Summary, where the full dataset
  // sits beside the selection — printing the same table twice on one page would be noise.
  container.innerHTML = `
    <p class="selection__count">
      <strong>${count(totals.reviews)}</strong> of
      ${count(dashboard.dataset.totalReviews)} reviews in the current selection${
        active ? '' : ' (no filters applied)'
      }.
    </p>

    ${
      applied.length
        ? `<p class="note note--quiet">Applied: ${escapeHtml(applied.join('; '))}.</p>`
        : ''
    }

    <p class="note note--quiet">
      ${escapeHtml(dateRange(period.from, period.to))}
      · ${escapeHtml(sourceList(ratings.sources))}
      · average ${value(ratings.average)}
      · ${count(totals.writtenReviews)} with written text
      · ${count(response.criticalReviews)} critical${
        elapsedMs !== undefined ? ` · recomputed in ${elapsedMs.toFixed(1)} ms` : ''
      }
    </p>

    ${noticeMarkup(dashboard, active)}
  `;
}

/** The approved full-dataset notice, shown whenever a filter narrows the view. */
function noticeMarkup(dashboard, active) {
  if (!active) return '';
  const notice = dashboard.narrative?.filterNotice;
  if (!notice) return '';
  return `<p class="notice">${escapeHtml(notice)}</p>`;
}
