/**
 * Section 2 — Summary.
 *
 * The authored diagnosis, then the figures it rests on.
 *
 * The narrative is rendered verbatim from the build and always describes the full
 * dataset. It carries a visible scope caption saying so, and the figures table keeps the
 * full dataset in its own column: when a filter is active a second column appears beside
 * it, so a filtered number is never mistaken for the number the prose is talking about.
 *
 * No KPI-card grid. A ruled table reads faster and does not imply that six numbers are
 * equally important.
 */

import { count, percent, escapeHtml } from '../format.js';
import { isActive } from '../filters.js';
import { pullQuote } from './pullquote.js';

const dash = (v) => (v === null || v === undefined ? '—' : v);

/** One row: label, full-dataset value, selection value (when filtered), note. */
function row(label, full, selected, note, filtered) {
  return `
    <tr>
      <th scope="row">${escapeHtml(label)}</th>
      <td>${full}</td>
      ${filtered ? `<td class="figures__selected">${selected}</td>` : ''}
      <td class="figures__note">${escapeHtml(note)}</td>
    </tr>`;
}

export function renderSummary(container, { dashboard, metrics, baseline, filters }) {
  const filtered = isActive(filters);
  const narrative = dashboard.narrative ?? {};
  const strengths = narrative.strengths ?? [];
  const risks = narrative.risks ?? [];

  const f = (pick) => dash(pick(baseline));
  const s = (pick) => (metrics.totals.reviews === 0 ? '—' : dash(pick(metrics)));

  container.innerHTML = `
    <p class="report-section__lead">${escapeHtml(narrative.headline ?? '')}</p>
    <p class="scope-caption">
      Diagnosis, strengths, risks and recommendations are authored against all
      ${count(dashboard.dataset.totalReviews)} reviews. They do not change with the filters.
    </p>

    <div class="scroll-x" tabindex="0">
      <table class="figures">
        <caption>
          Headline figures${filtered ? ' — full dataset beside the current selection' : ''}
        </caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">All ${count(dashboard.dataset.totalReviews)} reviews</th>
            ${filtered ? `<th scope="col">Current selection</th>` : ''}
            <th scope="col">Basis</th>
          </tr>
        </thead>
        <tbody>
          ${row('Average rating, all sources', f((m) => m.ratings.average), s((m) => m.ratings.average),
            'This dataset only. Not the Google score.', filtered)}
          ${row('Reviews', count(baseline.totals.reviews), count(metrics.totals.reviews),
            'Written and star-only together', filtered)}
          ${row('Reviews with written text', count(baseline.totals.writtenReviews), count(metrics.totals.writtenReviews),
            'The denominator for every theme figure', filtered)}
          ${row('Critical reviews', count(baseline.response.criticalReviews), count(metrics.response.criticalReviews),
            baseline.response.criticalDefinition, filtered)}
          ${row('Unanswered critical', count(baseline.response.unansweredCriticalReviews),
            count(metrics.response.unansweredCriticalReviews), 'No owner reply on record', filtered)}
          ${row('Owner response rate', percent(baseline.response.ownerResponseRate),
            percent(metrics.response.ownerResponseRate), 'Replies as a share of reviews', filtered)}
        </tbody>
      </table>
    </div>

    <div class="summary__split">
      <div class="summary__column">
        <h3>Strengths</h3>
        <p class="note note--quiet">
          Themes with the highest positive share, across all written reviews.
        </p>
        <ul class="summary__list summary__list--positive">
          ${strengths.map(themeLine).join('')}
        </ul>
      </div>
      <div class="summary__column">
        <h3>Risks</h3>
        <p class="note note--quiet">
          Themes with the highest negative share, across all written reviews.
        </p>
        <ul class="summary__list summary__list--risk">
          ${risks.map(themeLine).join('')}
        </ul>
      </div>
    </div>

    ${voices(dashboard, strengths[0])}
  `;
}

/**
 * One excerpt, from the leading strength.
 *
 * It comes from the authored theme examples — full-dataset and published verbatim by the
 * build, exactly like the strengths and risks above it — so it stays put when a filter is
 * active, which is what the scope caption at the top of this section promises. The
 * classifier chose both the theme and the sentence; nothing is picked on merit here.
 *
 * The matching risk excerpt used to sit beside it. The report allows four pull quotes in
 * total and the leading risk is already quoted where it is argued, in Experience drivers,
 * so this section keeps the strength and the fourth quote moved to Response management,
 * which had none and carries the report's largest actionable number. The risk excerpt is
 * not lost: the same theme's negative examples remain in the drivers evidence disclosure.
 */
function voices(dashboard, strength) {
  const positive = dashboard.themes?.[strength?.themeId]?.examples?.positive?.[0];
  if (!positive) return '';

  return `
    <div class="summary__voices">
      <h3>In guests' words</h3>
      <p class="note note--quiet">
        One excerpt from the leading strength, as the classifier labelled it. A single
        review out of ${count(dashboard.dataset.writtenReviews)} is an illustration, not
        evidence of a rate.
      </p>
      ${pullQuote(positive, 'positive')}
    </div>`;
}

/**
 * Strength and risk lines quote the authored figures. Frequency and the sentiment share
 * are both shown so a high share on few mentions cannot read as a broad finding.
 */
function themeLine(item) {
  const isRisk = item.negativeShare !== undefined;
  const shareValue = isRisk ? item.negativeShare : item.positiveShare;
  const shareLabel = isRisk ? 'negative' : 'positive';
  const mentionCount = isRisk ? item.negativeMentions : item.positiveMentions;

  return `
    <li>
      <span class="summary__theme">${escapeHtml(item.theme)}</span>
      <span class="summary__figures">
        ${percent(shareValue)} ${shareLabel}
        · ${count(mentionCount)} of ${count(item.mentions)} mentions
        · avg ${dash(item.averageRatingWhenMentioned)}
      </span>
    </li>`;
}
