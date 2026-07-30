/**
 * Section 7 — Response management.
 *
 * How much of the review base the business replied to, and how much of the critical base
 * it left unanswered.
 *
 * Three things this section deliberately does not do:
 *
 *   1. It does not report response latency. The source dates do not support it: five of
 *      the 141 replies are dated BEFORE the review they answer, one by 194 days. A median
 *      computed over data containing impossible values would look authoritative and be
 *      wrong, so the figure is withheld and the reason is printed.
 *   2. It does not describe any reply as having resolved anything. A published reply is
 *      evidence that someone responded, and nothing more.
 *   3. It does not fold star-only complaints in with written ones. A one-star review with
 *      no text gives an owner nothing to answer, so the two populations are separated.
 */

import { count, percent, escapeHtml, monthYear } from '../format.js';
import { isActive } from '../filters.js';
import { pullQuote } from './pullquote.js';

const MAX_EXAMPLES = 3;

const value = (v) => (v === null || v === undefined ? '—' : v);

/** label, full-dataset value, selection value, note */
function row(label, full, selected, note, filtered, indent = false) {
  return `
    <tr${indent ? ' class="is-subrow"' : ''}>
      <th scope="row">${indent ? '<span class="subrow__marker" aria-hidden="true">└</span> ' : ''}${escapeHtml(label)}</th>
      <td>${full}</td>
      ${filtered ? `<td class="figures__selected">${selected}</td>` : ''}
      <td class="figures__note">${escapeHtml(note)}</td>
    </tr>`;
}

export function renderResponses(container, { dashboard, metrics, baseline, records, filters }) {
  const filtered = isActive(filters);
  const b = baseline.response;
  const m = metrics.response;
  const examples = pickExamples(records);
  const quote = pickUnansweredCritical(records);

  container.innerHTML = `
    <p class="report-section__lead">
      ${count(b.ownerResponses)} of ${count(baseline.totals.reviews)} reviews carry an owner
      reply (${percent(b.ownerResponseRate)}). Of the ${count(b.criticalReviews)} critical
      reviews, ${count(b.unansweredCriticalReviews)} have no reply on record.
    </p>

    ${backlog(b)}

    ${quote ? pullQuote(quote, 'negative') : ''}

    <div class="scroll-x" tabindex="0">
      <table class="figures">
        <caption>
          Response coverage${filtered ? ' — full dataset beside the current selection' : ''}
        </caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">All ${count(baseline.totals.reviews)} reviews</th>
            ${filtered ? '<th scope="col">Current selection</th>' : ''}
            <th scope="col">Basis</th>
          </tr>
        </thead>
        <tbody>
          ${row('Owner replies', count(b.ownerResponses), count(m.ownerResponses),
            'Reviews with a published reply', filtered)}
          ${row('Owner response rate', percent(b.ownerResponseRate), percent(m.ownerResponseRate),
            'Replies as a share of all reviews', filtered)}
          ${row('Critical reviews', count(b.criticalReviews), count(m.criticalReviews),
            b.criticalDefinition, filtered)}
          ${row('— with written evidence', count(b.criticalWithText), count(m.criticalWithText),
            'Text the owner could respond to', filtered, true)}
          ${row('— star rating only', count(b.criticalStarOnly), count(m.criticalStarOnly),
            'No text, so nothing specific to answer', filtered, true)}
          ${row('Critical reviews answered', count(b.criticalReviewResponses), count(m.criticalReviewResponses),
            'Any critical review with a reply', filtered)}
          ${row('Critical response rate', percent(b.criticalReviewResponseRate), percent(m.criticalReviewResponseRate),
            `${count(b.criticalReviewResponses)} of ${count(b.criticalReviews)} critical reviews`, filtered)}
          ${row('Critical unanswered', count(b.unansweredCriticalReviews), count(m.unansweredCriticalReviews),
            'No reply on record', filtered)}
          ${row('— written and unanswered', count(b.unansweredCriticalWithText), count(m.unansweredCriticalWithText),
            'The actionable backlog: a stated complaint with no reply', filtered, true)}
        </tbody>
      </table>
    </div>

    <p class="note">
      <strong>All critical reviews versus written critical reviews.</strong>
      ${count(b.criticalReviews)} reviews are rated 2 or below across both sources.
      ${count(b.criticalWithText)} of those contain written text; the remaining
      ${count(b.criticalStarOnly)} are a star rating alone. Every rate above is stated
      against whichever of the two populations its row names, and the two are never summed.
    </p>

    <div class="caveats">
      <p class="caveats__item">
        <strong>Response latency is not reported.</strong> Reply timestamps exist for all
        ${count(b.ownerResponses)} replies, but five of them are dated earlier than the review
        they answer — one by 194 days. Dates containing impossible values cannot support a
        median or an average, so no latency figure is published rather than one that would
        look precise and be unsound.
      </p>
      <p class="caveats__item">
        <strong>A reply is not a resolution.</strong> Nothing here indicates whether the
        underlying issue was fixed. The only fact recorded is that a reply was published.
      </p>
    </div>

    ${examplesMarkup(examples, filtered)}
  `;
}

/**
 * The one figure this section exists to put in front of a manager: a written complaint
 * with no reply on record. It is set at scale because it is the actionable number — the
 * unanswered total includes star-only ratings with nothing specific to answer, and those
 * cannot be worked through. Both figures are published in the table below against the
 * same definitions; nothing here is computed that the table does not already state.
 */
function backlog(b) {
  return `
    <div class="backlog">
      <p class="backlog__value">${count(b.unansweredCriticalWithText)}</p>
      <p class="backlog__label">Written complaints with no reply on record</p>
      <p class="backlog__note">
        Of ${count(b.unansweredCriticalReviews)} unanswered critical reviews,
        ${count(b.unansweredCriticalWithText)} contain written text a reply could address.
        The remaining ${count(b.unansweredCriticalReviews - b.unansweredCriticalWithText)}
        are a star rating alone. Full dataset, not the current selection.
      </p>
    </div>`;
}

/**
 * One excerpt beside the backlog figure: a critical review, carrying written text, with no
 * published reply. Selected the same way the exchanges below are — filter, then take the
 * lowest-rated — so nothing is picked on merit and no new ranking is introduced. The text
 * was redacted by the build and is escaped again by the shared pull-quote template.
 */
function pickUnansweredCritical(records) {
  const r = records
    .filter((x) => x.classification?.hasWrittenText && !x.ownerResponse?.text && x.rating <= 2)
    .sort((a, b) => a.rating - b.rating)[0];
  if (!r) return null;
  return { evidence: truncate(r.text, 240), rating: r.rating, publishedAt: r.publishedAt, source: r.source };
}

/**
 * Representative replies, taken from the selected records.
 *
 * Critical reviews first, because an unanswered critical backlog is the finding this
 * section exists to surface, and a reply to a five-star review shows nothing about it.
 * Both texts were redacted by the build; they are escaped again here.
 */
function pickExamples(records) {
  return records
    .filter((r) => r.ownerResponse?.text && r.classification.hasWrittenText)
    .sort((a, b) => a.rating - b.rating)
    .slice(0, MAX_EXAMPLES)
    .map((r) => ({
      rating: r.rating,
      publishedAt: r.publishedAt,
      source: r.source,
      review: r.text,
      reply: r.ownerResponse.text,
      replyPublishedAt: r.ownerResponse.publishedAt,
    }));
}

function examplesMarkup(examples, filtered) {
  if (examples.length === 0) {
    return `<p class="note note--quiet">
      No review in the current selection has both written text and a published reply.
    </p>`;
  }

  return `
    <details class="chart__data">
      <summary>Show ${count(examples.length)} representative owner replies${
        filtered ? ' from the current selection' : ''
      }</summary>
      <p class="note note--quiet">
        Lowest-rated first. Both the review and the reply are shown as published, lightly
        redacted for privacy. Their presence says a reply exists; it does not say the issue
        was resolved. Reply dates are shown for reference only and are not used to compute
        latency.
      </p>
      <ol class="exchanges">
        ${examples.map(exchange).join('')}
      </ol>
    </details>`;
}

function exchange(item) {
  return `
    <li class="exchange">
      <p class="evidence__meta">
        ${item.rating} star · ${escapeHtml(monthYear(item.publishedAt))} · ${escapeHtml(item.source)}
      </p>
      <blockquote class="evidence__quote">${escapeHtml(truncate(item.review))}</blockquote>
      <p class="exchange__reply-label">
        Owner reply${
          item.replyPublishedAt ? ` · ${escapeHtml(monthYear(item.replyPublishedAt))}` : ''
        }
      </p>
      <blockquote class="evidence__quote exchange__reply">${escapeHtml(truncate(item.reply))}</blockquote>
    </li>`;
}

/** Excerpt long text rather than paginating inside a disclosure. */
function truncate(text, limit = 420) {
  const clean = String(text ?? '').trim();
  return clean.length <= limit ? clean : `${clean.slice(0, limit).trimEnd()}…`;
}
