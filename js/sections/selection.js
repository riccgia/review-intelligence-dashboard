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

import { count, percent, dateRange, sourceList, escapeHtml } from '../format.js';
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

  const dist = ratings.distribution;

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

    <div class="scroll-x">
      <table class="figures">
        <caption>
          Recomputed from the ${count(totals.reviews)} selected records
          ${elapsedMs !== undefined ? `· ${elapsedMs.toFixed(1)} ms` : ''}
        </caption>
        <tbody>
          <tr>
            <th scope="row">Average rating</th>
            <td>${value(ratings.average)}</td>
            <td class="figures__note">All ${count(totals.reviews)} selected reviews, star-only included</td>
          </tr>
          <tr>
            <th scope="row">Star distribution</th>
            <td>${[5, 4, 3, 2, 1].map((n) => `${n}★ ${count(dist[n])}`).join('  ·  ')}</td>
            <td class="figures__note">Counts, not shares</td>
          </tr>
          <tr>
            <th scope="row">Written / star-only</th>
            <td>${count(totals.writtenReviews)} / ${count(totals.starOnlyReviews)}</td>
            <td class="figures__note">
              Theme figures use the ${count(totals.writtenReviews)} written reviews as their denominator
            </td>
          </tr>
          <tr>
            <th scope="row">Critical reviews</th>
            <td>${count(response.criticalReviews)}</td>
            <td class="figures__note">${escapeHtml(response.criticalDefinition)}</td>
          </tr>
          <tr>
            <th scope="row">Unanswered critical</th>
            <td>${count(response.unansweredCriticalReviews)}</td>
            <td class="figures__note">
              ${count(response.criticalReviewResponses)} of ${count(response.criticalReviews)} answered
              (${percent(response.criticalReviewResponseRate)})
            </td>
          </tr>
          <tr>
            <th scope="row">Owner response rate</th>
            <td>${percent(response.ownerResponseRate)}</td>
            <td class="figures__note">${count(response.ownerResponses)} replies</td>
          </tr>
          <tr>
            <th scope="row">Period in selection</th>
            <td>${escapeHtml(dateRange(period.from, period.to))}</td>
            <td class="figures__note">${escapeHtml(sourceList(ratings.sources))}</td>
          </tr>
        </tbody>
      </table>
    </div>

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
