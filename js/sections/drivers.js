/**
 * Section 5 — Experience drivers.
 *
 * Fifteen themes in one sortable table. Four things are shown and none is combined:
 *
 *   Frequency        mentions, and share of WRITTEN reviews
 *   Negative signal  negative share of that theme's mentions, average rating when mentioned
 *   Confidence       share of that theme's mentions the classifier was unsure about
 *   Priority         the authored High/Medium judgement, full-dataset, never recomputed
 *
 * There is deliberately no total, no index and no default "worst first" order. Sorting is
 * per column and always by a single real measure, so the reader chooses the lens rather
 * than inheriting one. Safety can sit at low frequency and high priority at the same time.
 *
 * Evidence quotes come from the selected records. They are already redacted by the build;
 * they are escaped again here because they are review-derived text.
 */

import { count, percent, escapeHtml, monthYear } from '../format.js';

const EVIDENCE_PER_THEME = 3;

/**
 * View state for this section only: which column is sorted and which rows are open.
 * Kept module-local and rebuilt into the markup on every render — no shared store.
 */
let sortKey = 'mentions';
let sortDirection = 'desc';
const expanded = new Set();

const COLUMNS = [
  { key: 'theme', label: 'Theme', group: '', numeric: false },
  { key: 'mentions', label: 'Mentions', group: 'Frequency', numeric: true },
  { key: 'share', label: 'Share of written', group: 'Frequency', numeric: true },
  { key: 'negativeShare', label: 'Negative share', group: 'Negative signal', numeric: true },
  { key: 'averageRating', label: 'Avg rating when mentioned', group: 'Negative signal', numeric: true },
  { key: 'lowConfidenceShare', label: 'Low confidence', group: 'Confidence', numeric: true },
  { key: 'priority', label: 'Management priority', group: '', numeric: false },
];

const PRIORITY_ORDER = { High: 2, Medium: 1 };

export function renderDrivers(container, context) {
  const { dashboard, metrics, records, writtenTotal } = context;
  const rows = buildRows(dashboard, metrics);

  if (rows.length === 0) {
    container.innerHTML = `
      <p class="note">
        No written reviews in the current selection, so there are no theme figures to show.
        Theme metrics are only ever computed from reviews containing text.
      </p>`;
    return;
  }

  const evidence = collectEvidence(records);
  sortRows(rows);

  container.innerHTML = `
    <p class="report-section__lead">
      ${count(rows.length)} themes across ${count(writtenTotal)} reviews with written text.
    </p>
    <p class="note">
      <strong>Every share in this table is a share of written reviews</strong>
      (${count(writtenTotal)}), never of all ${count(dashboard.dataset.totalReviews)}. A review
      can carry several themes, so mentions sum to more than the number of reviews.
      Frequency, negative signal, confidence and priority are separate measures and are not
      combined into a score.
    </p>

    <div class="scroll-x" tabindex="0">
      <table class="drivers">
        <caption>
          Sort any column to change the lens. There is no overall ranking.
        </caption>
        <thead>
          <tr class="drivers__groups">
            <td></td>
            <th scope="colgroup" colspan="2">Frequency</th>
            <th scope="colgroup" colspan="2">Negative signal</th>
            <th scope="colgroup">Confidence</th>
            <th scope="colgroup">Authored</th>
          </tr>
          <tr>${COLUMNS.map(headerCell).join('')}</tr>
        </thead>
        <tbody>
          ${rows.map((row) => bodyRows(row, evidence[row.id] ?? [], writtenTotal)).join('')}
        </tbody>
      </table>
    </div>

    <p class="note note--quiet">
      Average rating when mentioned covers every review carrying the theme, whatever its
      sentiment. Low confidence is the share of that theme's assignments the classifier
      scored at or below 0.75 — see the methodology section. Management priority is authored
      against the full dataset and does not change with the filters.
    </p>
  `;

  // Assignment rather than addEventListener: this section re-renders on every filter
  // change and on every sort, and an assigned handler replaces the previous one instead
  // of stacking. `context` is captured explicitly so a re-render has what it needs.
  container.onclick = (event) => onClick(event, container, context);
}

function onClick(event, container, context) {
  const sortButton = event.target.closest('[data-sort]');
  if (sortButton) {
    const key = sortButton.dataset.sort;
    if (key === sortKey) {
      sortDirection = sortDirection === 'desc' ? 'asc' : 'desc';
    } else {
      sortKey = key;
      // Text sorts read better ascending; measures read better largest-first.
      sortDirection = key === 'theme' ? 'asc' : 'desc';
    }
    renderDrivers(container, context);
    // Keep the keyboard where it was after the re-render.
    container.querySelector(`[data-sort="${key}"]`)?.focus();
    return;
  }

  const toggle = event.target.closest('[data-evidence]');
  if (toggle) {
    const id = toggle.dataset.evidence;
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
    renderDrivers(container, context);
    container.querySelector(`[data-evidence="${id}"]`)?.focus();
  }
}

function buildRows(dashboard, metrics) {
  return Object.entries(metrics.themes).map(([id, m]) => ({
    id,
    theme: dashboard.themes[id]?.label ?? id,
    mentions: m.frequency.mentions,
    share: m.frequency.shareOfWrittenReviews,
    negativeMentions: m.negativeSignal.negativeMentions,
    negativeShare: m.negativeSignal.negativeShare,
    averageRating: m.negativeSignal.averageRatingWhenMentioned,
    lowConfidenceMentions: m.confidence.lowConfidenceMentions,
    lowConfidenceShare: m.confidence.lowConfidenceShare,
    priority: dashboard.themes[id]?.managementPriority ?? null,
    sentimentCounts: m.sentimentCounts,
  }));
}

function sortRows(rows) {
  const direction = sortDirection === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    if (sortKey === 'theme') return a.theme.localeCompare(b.theme) * direction;
    if (sortKey === 'priority') {
      const delta = (PRIORITY_ORDER[a.priority] ?? 0) - (PRIORITY_ORDER[b.priority] ?? 0);
      return delta !== 0 ? delta * direction : a.theme.localeCompare(b.theme);
    }
    const av = a[sortKey];
    const bv = b[sortKey];
    if (av === null && bv === null) return a.theme.localeCompare(b.theme);
    if (av === null) return 1;
    if (bv === null) return -1;
    return (av - bv) * direction || a.theme.localeCompare(b.theme);
  });
}

function headerCell(column) {
  const active = column.key === sortKey;
  const ariaSort = active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none';
  const arrow = active ? (sortDirection === 'asc' ? '↑' : '↓') : '';
  return `
    <th scope="col" aria-sort="${ariaSort}" class="${column.numeric ? 'is-numeric' : ''}">
      <button type="button" data-sort="${column.key}" class="drivers__sort">
        <span>${escapeHtml(column.label)}</span>
        <span class="drivers__arrow" aria-hidden="true">${arrow}</span>
      </button>
    </th>`;
}

function bodyRows(row, quotes, writtenTotal) {
  const open = expanded.has(row.id);
  const hasQuotes = quotes.length > 0;

  return `
    <tr>
      <th scope="row" class="drivers__theme">
        ${
          hasQuotes
            ? `<button type="button" class="drivers__toggle" data-evidence="${escapeHtml(row.id)}"
                aria-expanded="${open}" aria-controls="evidence-${escapeHtml(row.id)}">
                <span class="drivers__marker" aria-hidden="true">${open ? '−' : '+'}</span>
                ${escapeHtml(row.theme)}
              </button>`
            : escapeHtml(row.theme)
        }
      </th>
      <td class="is-numeric">${count(row.mentions)}</td>
      <td class="is-numeric">
        ${percent(row.share)}
        <span class="drivers__denominator">of ${count(writtenTotal)} written</span>
      </td>
      <td class="is-numeric">
        ${percent(row.negativeShare)}
        <span class="drivers__denominator">${count(row.negativeMentions)} of ${count(row.mentions)}</span>
      </td>
      <td class="is-numeric">${row.averageRating === null ? '—' : row.averageRating}</td>
      <td class="is-numeric">
        ${percent(row.lowConfidenceShare)}
        <span class="drivers__denominator">${count(row.lowConfidenceMentions)} of ${count(row.mentions)}</span>
      </td>
      <td>${row.priority ? escapeHtml(row.priority) : '<span class="drivers__none">Not prioritised</span>'}</td>
    </tr>
    ${
      hasQuotes
        ? `<tr class="drivers__evidence-row" id="evidence-${escapeHtml(row.id)}"${open ? '' : ' hidden'}>
            <td colspan="${COLUMNS.length}">
              <p class="note note--quiet">
                Representative excerpts from the current selection. Lightly redacted for privacy.
              </p>
              <ul class="evidence">
                ${quotes.map(quoteItem).join('')}
              </ul>
            </td>
          </tr>`
        : ''
    }`;
}

function quoteItem(quote) {
  return `
    <li class="evidence__item">
      <p class="evidence__meta">
        <span class="evidence__rating">${quote.rating} star</span>
        · ${escapeHtml(monthYear(quote.publishedAt))}
        · ${escapeHtml(quote.source)}
        · classified ${escapeHtml(quote.sentiment)}
      </p>
      <blockquote class="evidence__quote">${escapeHtml(quote.evidence)}</blockquote>
    </li>`;
}

/**
 * Pick a few excerpts per theme from the selected records.
 *
 * This is selection, not analysis: the sentiment label and the evidence sentence were both
 * decided by the offline classifier and are read here as given. Nothing is scored, matched
 * or re-interpreted. Negative excerpts are taken first so a theme's problems are not
 * hidden behind its praise.
 */
function collectEvidence(records) {
  const byTheme = {};

  for (const record of records) {
    for (const theme of record.classification.themes) {
      if (!theme.evidence) continue;
      (byTheme[theme.id] ??= []).push({
        rating: record.rating,
        publishedAt: record.publishedAt,
        source: record.source,
        sentiment: theme.sentiment,
        evidence: theme.evidence,
      });
    }
  }

  const order = { negative: 0, mixed: 1, neutral: 2, positive: 3 };
  for (const [id, list] of Object.entries(byTheme)) {
    list.sort((a, b) => (order[a.sentiment] ?? 9) - (order[b.sentiment] ?? 9));
    byTheme[id] = list.slice(0, EVIDENCE_PER_THEME);
  }
  return byTheme;
}
