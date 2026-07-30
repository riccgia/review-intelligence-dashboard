/**
 * Executive opening.
 *
 * Not a numbered report section. It sits above the filter band and states the position in
 * the time a client will actually give it: the authored diagnosis, one dominant figure,
 * three findings, and the first management action.
 *
 * Five rules govern it, and each exists to stop this block becoming a dashboard:
 *
 *   1. It renders ONCE, at boot, from dashboard.json alone. It never re-renders on a
 *      filter change, so the "full dataset" caption it carries can never be wrong. Every
 *      figure here is published elsewhere in the report against the same denominator.
 *   2. Nothing is computed that the report does not already compute. The one derived
 *      value is the maximum of a single published measure (negative share) across the
 *      fifteen themes — a maximum over one column, not a composite of several.
 *   3. The authored headline is the dominant statement, rendered verbatim and unabridged.
 *      It is never rewritten, shortened or replaced here; the analysis owns those words.
 *      The day-visit / overnight-stay contrast is the more quotable finding and covers
 *      only 236 of 1,100 reviews, so it is supporting evidence and carries its coverage on
 *      the same line, not in a caption further down the page.
 *   4. No KPI-card grid. ONE dominant figure, then three secondary figures as a ruled
 *      list, then ruled findings. Scale carries the hierarchy, not four equal boxes.
 *   5. Exactly one tinted region in the opening — the first management action. The figures
 *      sit on plain paper.
 *
 * The dominant figure is shown to two decimals. The dataset carries three, and the
 * detailed tables below still publish three; at the top of the report a third decimal
 * implies a precision the reader should not act on. The qualification travels with it: it
 * is this dataset across all sources, not the score Google publishes.
 */

import { count, percent, dateRange, escapeHtml } from '../format.js';

/** Experience-type values that name a real experience. "unspecified" is not one. */
const DAY = 'day_visit';
const OVERNIGHT = 'overnight_stay';

/** Two decimals for the opening only. Kept local so the shared formatter is untouched. */
const lead = (value) => (Number.isFinite(value) ? value.toFixed(2) : '—');

export function renderExec(container, dashboard) {
  const { dataset, narrative, reputationManagement: reputation } = dashboard;
  const strengths = narrative?.strengths ?? [];
  const actions = dashboard.recommendedActions ?? [];

  const strongest = strengths[0];
  const alsoStrong = strengths.slice(1, 3).map((s) => s.theme);
  const risk = highestNegativeShare(dashboard.themes ?? {});
  const first = actions[0];
  const stay = experienceContrast(dashboard, dataset.totalReviews);

  container.innerHTML = `
    <p class="exec__eyebrow">The position</p>

    <div class="exec__spread">
      <div class="exec__lede">
        <p class="exec__diagnosis">${escapeHtml(narrative?.headline ?? '')}</p>
        ${stay ? supportLine(stay) : ''}
      </div>

      <div class="exec__rail">
        <dl class="exec__figures exec__figures--lead">
          ${figure('Average rating', lead(dataset.blended?.averageRating),
            'this dataset, all sources — not the Google score', 'lead')}
        </dl>

        <dl class="exec__figures exec__figures--secondary">
          ${figure('Reviews', count(dataset.totalReviews),
            dateRange(dataset.dateStart, dataset.dateEnd))}
          ${figure('Written reviews', count(dataset.writtenReviews),
            `${percent(dataset.semanticCoverage)} of the dataset — the denominator for every theme figure`)}
          ${figure('Unanswered critical', count(reputation?.unansweredCriticalReviews),
            `of ${count(reputation?.criticalReviews)} reviews rated 2 or below`)}
        </dl>
      </div>
    </div>

    <h2 class="exec__heading">What the evidence says</h2>
    <ul class="exec__findings">
      ${strongest ? finding('positive', 'Strongest driver', `
        <strong>${escapeHtml(strongest.theme)}</strong> —
        ${percent(strongest.positiveShare)} positive of ${count(strongest.mentions)} mentions,
        average ${strongest.averageRatingWhenMentioned} when mentioned.
      `, alsoStrong.length ? `${escapeHtml(alsoStrong.join(' and '))} follow.` : '',
        'drivers', 'Experience drivers') : ''}

      ${risk ? finding('negative', 'Most material risk', `
        <strong>${escapeHtml(risk.label)}</strong> —
        ${percent(risk.negativeShare)} negative of ${count(risk.mentions)} mentions,
        average ${risk.averageRating} when mentioned.
      `, `The highest negative share of the ${count(risk.of)} themes, on a low mention count:
        a small number of guests, badly let down.`,
        'drivers', 'Experience drivers') : ''}

      ${finding('caution', 'Service recovery', `
        <strong>${count(reputation?.unansweredCriticalReviews)} of
        ${count(reputation?.criticalReviews)} critical reviews carry no owner reply</strong>,
        and ${percent(reputation?.ownerResponseRate)} of all reviews are answered.
      `, `Reply dates are unreliable, so no speed-of-response figure is quoted anywhere in
        this report.`,
        'responses', 'Response management')}
    </ul>

    ${first ? firstAction(first) : ''}

    <p class="exec__scope">
      Diagnosis, findings and the first action are authored against all
      ${count(dataset.totalReviews)} reviews and do not change with the filters. Every figure
      below the filter band reflects your current selection.
    </p>
  `;
}

/**
 * Day visit against overnight stay.
 *
 * The sharpest contrast in the dataset and the thinnest evidence in the opening: it is
 * computed over the 236 reviews that carry one of these two values, out of 1,100. The
 * coverage is rendered beside the comparison, in the same block, at reading size.
 */
function experienceContrast(dashboard, totalReviews) {
  const rows = dashboard.segments?.experienceType ?? [];
  const day = rows.find((r) => r.segment === DAY);
  const overnight = rows.find((r) => r.segment === OVERNIGHT);
  if (!day || !overnight) return null;
  return {
    day,
    overnight,
    classified: day.reviewCount + overnight.reviewCount,
    of: totalReviews,
  };
}

function supportLine({ day, overnight, classified, of }) {
  return `
    <div class="exec__support">
      <p class="exec__support-text">
        Day visits average <strong>${day.averageRating}</strong> with
        ${percent(day.criticalShare)} rated 2 or below. Overnight stays average
        <strong>${overnight.averageRating}</strong> with ${percent(overnight.criticalShare)}.
      </p>
      <p class="exec__support-basis">
        On ${count(classified)} of ${count(of)} reviews — the only ones the classifier gave a
        specific experience type (${count(day.reviewCount)} day visit,
        ${count(overnight.reviewCount)} overnight). The remaining
        ${count(of - classified)} are unspecified and are not in this comparison.
      </p>
    </div>`;
}

/** The single derived value in this block: a maximum over one published column. */
function highestNegativeShare(themes) {
  const entries = Object.entries(themes);
  if (entries.length === 0) return null;

  let best = null;
  for (const [, theme] of entries) {
    const shareValue = theme.negativeSignal?.negativeShare;
    if (!Number.isFinite(shareValue)) continue;
    if (best === null || shareValue > best.negativeShare) {
      best = {
        label: theme.label,
        negativeShare: shareValue,
        mentions: theme.frequency?.mentions,
        averageRating: theme.negativeSignal?.averageRatingWhenMentioned,
        of: entries.length,
      };
    }
  }
  return best;
}

/** Label above, value below in the DOM; reversed visually so the number reads first. */
function figure(label, value, note, variant = '') {
  return `
    <div class="exec__figure${variant ? ` exec__figure--${variant}` : ''}">
      <dt>
        ${escapeHtml(label)}
        <span class="exec__figure-note">${escapeHtml(note)}</span>
      </dt>
      <dd>${escapeHtml(String(value))}</dd>
    </div>`;
}

/**
 * `claim` and `qualifier` are composed here from published figures and already-escaped
 * theme labels, so they are inserted as markup. Every value interpolated into them passes
 * through escapeHtml or a number formatter first — no review-derived text reaches this
 * block at all.
 *
 * The claim is one line so the three findings can be scanned in a few seconds; the
 * qualifier carries the caveat that makes the claim honest and is never dropped to save
 * space. Both are rendered, always.
 */
function finding(tone, label, claim, qualifier, href, linkText) {
  return `
    <li class="exec__finding exec__finding--${tone}">
      <span class="exec__finding-label">${escapeHtml(label)}</span>
      <span class="exec__finding-text">${claim.trim()}</span>
      ${qualifier ? `<span class="exec__finding-note">${qualifier.trim()}</span>` : ''}
      <a class="exec__finding-link" href="#${escapeHtml(href)}">${escapeHtml(linkText)}</a>
    </li>`;
}

function firstAction(action) {
  const measure = action.successMeasure ?? {};
  return `
    <div class="exec__action">
      <p class="exec__action-label">First management action</p>
      <p class="exec__action-text">${escapeHtml(action.recommendedAction)}</p>
      <p class="exec__action-meta">
        ${escapeHtml(action.suggestedOwner)} · ${escapeHtml(action.theme)} ·
        ${escapeHtml(measure.metric ?? '')}: ${escapeHtml(measure.target ?? '')}
        <a class="exec__finding-link" href="#actions">90-day improvement agenda</a>
      </p>
    </div>`;
}
