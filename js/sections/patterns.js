/**
 * Section 8 — Date-clustered complaint patterns.
 *
 * Seventeen windows in which several complaints were published close together and share
 * one or more themes. That is the entire claim.
 *
 * What this section is built to prevent:
 *
 *   - The mandatory uncertainty statement is rendered first, before any window, and the
 *     section will not render without it.
 *   - The former confidence score is not published and is not read from the data.
 *   - Pattern identifiers are NOT displayed. They are `incident-001` in the source, and
 *     printing them would put the word "incident" — and its implication of a single
 *     causal event — into the interface. Windows are numbered by date order instead.
 *   - The build's own longer uncertainty note is deliberately not rendered. It covers the
 *     same ground as the mandatory statement above, and it does so by naming a "shared
 *     incident" and "duplicated reviews" in order to deny them. Printing both stacks two
 *     caveats and puts that vocabulary on the page for no gain; the innocent explanations
 *     it adds are stated in plain prose below instead.
 *   - The authored window, review count and themes never change with the filters. Filters
 *     narrow only which excerpts can be shown, and the count in the selection is labelled
 *     separately from the authored count.
 */

import { count, escapeHtml, date } from '../format.js';
import { isActive } from '../filters.js';

const MAX_EXCERPTS = 2;

/**
 * The mandatory statement, rendered verbatim.
 *
 * Held as a constant so it cannot be reworded by a data change, and asserted
 * character-for-character by tools/check-phase6.mjs.
 */
export const UNCERTAINTY_STATEMENT =
  'Clustering reflects when complaints were posted, not evidence of a shared event, ' +
  'duplication, or coordination between reviewers.';

/**
 * Public window numbering, shared so the explorer cannot drift from this section.
 *
 * Returns Map(reviewId -> { number, windowStart, windowEnd }). The number is the public
 * label; internal pattern ids never leave this module.
 */
export function buildWindowIndex(dashboard) {
  const patterns = dashboard.complaintPatterns?.patterns ?? [];
  const ordered = [...patterns].sort((a, b) => b.windowStart.localeCompare(a.windowStart));
  const index = new Map();
  ordered.forEach((pattern, position) => {
    const number = ordered.length - position;
    for (const id of pattern.reviewIds ?? []) {
      index.set(id, { number, windowStart: pattern.windowStart, windowEnd: pattern.windowEnd });
    }
  });
  return index;
}

export function renderPatterns(container, { dashboard, records, filters }) {
  const block = dashboard.complaintPatterns ?? {};
  const patterns = block.patterns ?? [];
  const filtered = isActive(filters);
  const themeLabels = Object.fromEntries(
    Object.entries(dashboard.themes ?? {}).map(([id, t]) => [id, t.label]),
  );

  if (patterns.length === 0) {
    container.innerHTML = `
      <p class="statement">${escapeHtml(UNCERTAINTY_STATEMENT)}</p>
      <p class="note">No date-clustered complaint patterns are recorded for this dataset.</p>`;
    return;
  }

  const selected = new Map(records.map((r) => [r.id, r]));

  // Chronological, most recent first. Ordering by date carries no ranking implication;
  // ordering by size would suggest the biggest window is the most meaningful.
  const ordered = [...patterns].sort((a, b) => b.windowStart.localeCompare(a.windowStart));

  container.innerHTML = `
    <p class="statement">${escapeHtml(UNCERTAINTY_STATEMENT)}</p>

    <p class="note">
      ${count(patterns.length)} windows are recorded. A window is a period in which more than
      one complaint was published within a few days and the complaints share at least one
      theme. Windows may equally reflect a busy weekend, unrelated visits, or ordinary
      variation in when people write reviews.
    </p>

    ${
      filtered
        ? `<p class="note note--quiet">
            Windows, review counts and themes below are authored against the full dataset and
            do not change with the filters. Only the excerpts, and the
            &ldquo;in selection&rdquo; column, reflect the current filters.
          </p>`
        : ''
    }

    <div class="scroll-x" tabindex="0">
      <table class="patterns">
        <caption>Chronological, most recent window first. No window is ranked above another.</caption>
        <thead>
          <tr>
            <th scope="col">Window</th>
            <th scope="col">Dates</th>
            <th scope="col">Reviews</th>
            ${filtered ? '<th scope="col">In selection</th>' : ''}
            <th scope="col">Shared themes</th>
          </tr>
        </thead>
        <tbody>
          ${ordered.map((pattern, index) => patternRows(pattern, ordered.length - index, {
            selected,
            themeLabels,
            filtered,
          })).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.onclick = (event) => {
    const toggle = event.target.closest('[data-window]');
    if (!toggle) return;
    const row = container.querySelector(`#excerpts-${toggle.dataset.window}`);
    if (!row) return;
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    row.hidden = open;
    const marker = toggle.querySelector('.drivers__marker');
    if (marker) marker.textContent = open ? '+' : '−';
  };
}

function patternRows(pattern, number, { selected, themeLabels, filtered }) {
  const inSelection = pattern.reviewIds.filter((id) => selected.has(id));
  const excerpts = inSelection
    .map((id) => selected.get(id))
    .filter((r) => r.text)
    .slice(0, MAX_EXCERPTS);

  const themes = (pattern.sharedThemes ?? []).map((id) => themeLabels[id] ?? id);
  const hasExcerpts = excerpts.length > 0;
  // Identifier is the sequence number, never pattern.id.
  const key = `w${number}`;

  return `
    <tr>
      <th scope="row">
        ${
          hasExcerpts
            ? `<button type="button" class="drivers__toggle" data-window="${key}"
                aria-expanded="false" aria-controls="excerpts-${key}">
                <span class="drivers__marker" aria-hidden="true">+</span>
                Window ${number}
              </button>`
            : `Window ${number}`
        }
      </th>
      <td class="patterns__dates">
        ${escapeHtml(windowLabel(pattern))}
      </td>
      <td class="is-numeric">${count(pattern.complaintCount)}</td>
      ${
        filtered
          ? `<td class="is-numeric">${count(inSelection.length)}<span class="drivers__denominator">of ${count(
              pattern.complaintCount,
            )}</span></td>`
          : ''
      }
      <td>
        <ul class="patterns__themes">
          ${themes.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
        </ul>
      </td>
    </tr>
    ${
      hasExcerpts
        ? `<tr class="drivers__evidence-row" id="excerpts-${key}" hidden>
            <td colspan="${filtered ? 5 : 4}">
              <p class="note note--quiet">
                Excerpts from complaints published in this window, lightly redacted for
                privacy. They are shown as written. Appearing in the same window does not
                connect these reviewers to one another.
              </p>
              <ul class="evidence">
                ${excerpts.map(excerpt).join('')}
              </ul>
            </td>
          </tr>`
        : ''
    }`;
}

/** "27 July 2026" for a single day, "14–19 February 2026" for a span. */
function windowLabel(pattern) {
  const from = date(pattern.windowStart);
  const to = date(pattern.windowEnd);
  return from === to ? from : `${from} – ${to}`;
}

function excerpt(record) {
  return `
    <li class="evidence__item">
      <p class="evidence__meta">
        ${record.rating} star · ${escapeHtml(date(record.publishedAt))} · ${escapeHtml(record.source)}
      </p>
      <blockquote class="evidence__quote">${escapeHtml(truncate(record.text))}</blockquote>
    </li>`;
}

function truncate(text, limit = 320) {
  const clean = String(text ?? '').trim();
  return clean.length <= limit ? clean : `${clean.slice(0, limit).trimEnd()}…`;
}
