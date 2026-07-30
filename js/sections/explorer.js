/**
 * Section 10 — Review explorer.
 *
 * An evidence register, not a feed: a ruled table, one row per review, with a disclosure
 * per row for the full text, per-theme evidence and any owner reply. Nothing is expanded
 * by default and no more than one page of rows is ever in the DOM.
 *
 * State. The explorer owns no filter state. Its controls write to the same central object
 * as the report's filter band, so a query here narrows the whole report and the two can
 * never disagree. Page number and which rows are open are view state and live here.
 *
 * Structure. `mountExplorer` renders the controls once and wires them; `renderExplorer`
 * re-renders only the results. That split exists so the search field is not destroyed
 * mid-keystroke — re-rendering the input would drop focus and the caret on every letter.
 *
 * Text. Every review-derived string is escaped before insertion. Search is plain substring
 * containment over `text` and `ownerResponse.text` only, both redacted at build time.
 * Nothing here classifies, matches keywords or scores sentiment.
 */

import { count, escapeHtml, date } from '../format.js';
import { SEARCH_MAX, LOW_CONFIDENCE_AT_OR_BELOW, isActive, describe } from '../filters.js';

const PAGE_SIZES = [25, 50, 100];
const DEBOUNCE_MS = 250;

const SENTIMENT_WORDS = {
  positive: 'Positive',
  negative: 'Negative',
  mixed: 'Mixed',
  neutral: 'Neutral',
  unknown: 'Not classified',
};

/** View state. Page number and open rows only — no filter values. */
let page = 1;
let pageSize = PAGE_SIZES[0];
let lastSignature = null;
const openRows = new Set();

let searchTimer = null;

// ---------------------------------------------------------------------------
// Controls — rendered once
// ---------------------------------------------------------------------------

const checkbox = (name, value, label, id, describedBy = '') => `
  <label class="control" for="${id}">
    <input type="checkbox" id="${id}" name="${name}" value="${escapeHtml(value)}"${
      describedBy ? ` aria-describedby="${describedBy}"` : ''
    } />
    <span>${escapeHtml(label)}</span>
  </label>`;

export function mountExplorer(form, { travelGroups, experienceTypes, onChange }) {
  form.innerHTML = `
    <h3 class="filters__heading">Search and narrow the evidence</h3>
    <p class="note note--quiet" id="explorer-scope">
      These controls write to the same filters as the rest of the report, so anything
      narrowed here narrows every section above.
    </p>

    <div class="filters__grid">
      <div class="filters__group">
        <span class="control control--stacked">
          <label for="explorer-search">Search review text</label>
          <input type="search" id="explorer-search" name="q" maxlength="${SEARCH_MAX}"
            autocomplete="off" aria-describedby="explorer-search-note" />
        </span>
        <p class="note note--quiet" id="explorer-search-note">
          Plain text match over published review and reply text only. No interpretation of
          meaning is applied.
        </p>
      </div>

      <fieldset class="filters__group">
        <legend>Travel group</legend>
        <div class="filters__options">
          ${travelGroups
            .map((g, i) => checkbox('group', g, humanise(g), `explorer-group-${i}`))
            .join('')}
        </div>
      </fieldset>

      <fieldset class="filters__group">
        <legend>Experience type</legend>
        <div class="filters__options">
          ${experienceTypes
            .map((v, i) => checkbox('experience', v, humanise(v), `explorer-experience-${i}`))
            .join('')}
        </div>
      </fieldset>

      <fieldset class="filters__group">
        <legend>Classification and status</legend>
        <div class="filters__options">
          ${checkbox('critical', '1', 'Critical only (rated 2 or below)', 'explorer-critical')}
          ${checkbox('unanswered', '1', 'Unanswered critical only', 'explorer-unanswered')}
          ${checkbox('lowconf', '1', 'Low-confidence classifications only', 'explorer-lowconf', 'explorer-lowconf-note')}
        </div>
        <p class="note note--quiet" id="explorer-lowconf-note">
          Low confidence means the classifier scored the overall sentiment at or below
          ${LOW_CONFIDENCE_AT_OR_BELOW}. Star-only reviews are excluded — see
          <a href="#method">Method and limitations</a>.
        </p>
      </fieldset>
    </div>
  `;

  const search = form.querySelector('#explorer-search');

  // Debounced so a query is applied once the typing pauses, not on every keystroke.
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => onChange(readExplorerControls(form)), DEBOUNCE_MS);
  });

  // Enter should apply immediately rather than wait out the debounce.
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      clearTimeout(searchTimer);
      onChange(readExplorerControls(form));
    }
  });

  form.addEventListener('change', (event) => {
    if (event.target === search) return;
    onChange(readExplorerControls(form));
  });

  form.addEventListener('submit', (event) => event.preventDefault());
}

/** Read only the dimensions this form owns; the caller merges them into central state. */
export function readExplorerControls(form) {
  const data = new FormData(form);
  return {
    search: (data.get('q') ?? '').toString().trim().slice(0, SEARCH_MAX),
    travelGroups: data.getAll('group').map(String),
    experienceTypes: data.getAll('experience').map(String),
    criticalOnly: data.get('critical') === '1',
    unansweredCriticalOnly: data.get('unanswered') === '1',
    lowConfidenceOnly: data.get('lowconf') === '1',
  };
}

/** Write central state back into these controls, without disturbing a focused search box. */
export function syncExplorerControls(form, filters) {
  const search = form.querySelector('#explorer-search');
  if (search && document.activeElement !== search) search.value = filters.search ?? '';
  form.querySelector('#explorer-critical').checked = filters.criticalOnly;
  form.querySelector('#explorer-unanswered').checked = filters.unansweredCriticalOnly;
  form.querySelector('#explorer-lowconf').checked = filters.lowConfidenceOnly;

  const setGroup = (name, values) => {
    for (const input of form.querySelectorAll(`input[name="${name}"]`)) {
      input.checked = values.includes(input.value);
    }
  };
  setGroup('group', filters.travelGroups ?? []);
  setGroup('experience', filters.experienceTypes ?? []);
}

export function setExplorerEnabled(form, enabled) {
  for (const el of form.querySelectorAll('input, select, button')) el.disabled = !enabled;
  form.setAttribute('aria-busy', enabled ? 'false' : 'true');
}

// ---------------------------------------------------------------------------
// Results — re-rendered on every change
// ---------------------------------------------------------------------------

export function renderExplorer(container, { records, filters, dashboard, windowIndex, themeLabels }) {
  // Reset to the first page whenever the selection changes, so a page number from a wider
  // result set cannot survive into a narrower one.
  const signature = JSON.stringify(filters);
  if (signature !== lastSignature) {
    lastSignature = signature;
    page = 1;
    openRows.clear();
  }

  // Newest first, as the caption states. Sorting a copy keeps the caller's array intact.
  const ordered = [...records].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const total = ordered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (page > pages) page = pages;

  const start = (page - 1) * pageSize;
  const visible = ordered.slice(start, start + pageSize);
  const applied = describe(filters, themeLabels);

  if (total === 0) {
    container.innerHTML = `
      <p class="explorer__count" role="status">No reviews match the current filters.</p>
      ${applied.length ? `<p class="note note--quiet">Applied: ${escapeHtml(applied.join('; '))}.</p>` : ''}
      <p class="note">
        ${
          filters.search
            ? `No published review or reply text contains &ldquo;${escapeHtml(filters.search)}&rdquo;.
               Try a shorter query, or clear it to browse all reviews.`
            : 'Widen or clear the filters to see reviews again.'
        }
      </p>`;
    return;
  }

  container.innerHTML = `
    <p class="explorer__count" role="status">
      Showing <strong>${count(start + 1)}&ndash;${count(Math.min(start + pageSize, total))}</strong>
      of ${count(total)} reviews${isActive(filters) ? ' in the current selection' : ''}.
    </p>
    ${applied.length ? `<p class="note note--quiet">Applied: ${escapeHtml(applied.join('; '))}.</p>` : ''}

    <p class="note note--quiet">
      Reviewers are not identified. Sentiment and themes are produced by the offline
      classifier described in <a href="#method">Method and limitations</a>; they are an
      analytical aid, not ground truth. Excerpts are lightly redacted for privacy.
    </p>

    ${pagination(page, pages, total, 'top')}

    <div class="scroll-x" tabindex="0">
      <table class="explorer">
        <caption>
          One row per review, most recent first. Expand a row for its full text, theme
          evidence and any owner reply.
        </caption>
        <thead>
          <tr>
            <th scope="col">Review</th>
            <th scope="col">Rating</th>
            <th scope="col">Published</th>
            <th scope="col" class="hide-narrow">Sentiment</th>
            <th scope="col" class="hide-narrow">Themes</th>
            <th scope="col" class="hide-narrow">Status</th>
          </tr>
        </thead>
        <tbody>
          ${visible.map((record) => row(record, { windowIndex, themeLabels })).join('')}
        </tbody>
      </table>
    </div>

    ${pagination(page, pages, total, 'bottom')}
  `;

  container.onclick = (event) => {
    const toggle = event.target.closest('[data-row]');
    if (toggle) {
      const id = toggle.dataset.row;
      const detail = container.querySelector(`#detail-${id}`);
      if (!detail) return;
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      detail.hidden = open;
      if (open) openRows.delete(id);
      else openRows.add(id);
      const marker = toggle.querySelector('.drivers__marker');
      if (marker) marker.textContent = open ? '+' : '−';
      return;
    }

    const pageButton = event.target.closest('[data-page]');
    if (pageButton && !pageButton.disabled) {
      page = Number(pageButton.dataset.page);
      renderExplorer(container, { records, filters, dashboard, windowIndex, themeLabels });
      container.querySelector('.explorer__count')?.scrollIntoView({ block: 'nearest' });
    }
  };

  container.onchange = (event) => {
    const sizeSelect = event.target.closest('[data-page-size]');
    if (sizeSelect) {
      pageSize = Number(sizeSelect.value);
      page = 1;
      renderExplorer(container, { records, filters, dashboard, windowIndex, themeLabels });
      return;
    }
    const jump = event.target.closest('[data-page-jump]');
    if (jump) {
      page = Number(jump.value);
      renderExplorer(container, { records, filters, dashboard, windowIndex, themeLabels });
    }
  };
}

// ---------------------------------------------------------------------------

function row(record, { windowIndex, themeLabels }) {
  const id = escapeHtml(safeKey(record.id));
  const open = openRows.has(id);
  const sentiment = record.classification.overallSentiment;
  const written = record.classification.hasWrittenText;
  const themes = record.classification.themes ?? [];
  const statuses = statusList(record, windowIndex);

  const shown = themes.slice(0, 2).map((t) => themeLabels[t.id] ?? t.id);
  const extra = themes.length - shown.length;

  return `
    <tr>
      <th scope="row" class="explorer__source">
        <button type="button" class="drivers__toggle" data-row="${id}"
          aria-expanded="${open}" aria-controls="detail-${id}">
          <span class="drivers__marker" aria-hidden="true">${open ? '−' : '+'}</span>
          ${escapeHtml(anonymousLabel(record.source))}
        </button>
      </th>
      <td class="is-numeric">${record.rating} <span class="explorer__unit">star</span></td>
      <td class="explorer__date">${escapeHtml(date(record.publishedAt))}</td>
      <td class="hide-narrow">
        ${escapeHtml(SENTIMENT_WORDS[sentiment.label] ?? sentiment.label)}
        ${
          written
            ? `<span class="drivers__denominator">confidence ${escapeHtml(String(sentiment.confidence))}</span>`
            : '<span class="drivers__denominator">no text to classify</span>'
        }
      </td>
      <td class="hide-narrow">
        ${
          themes.length
            ? `${shown.map((t) => escapeHtml(t)).join(', ')}${extra > 0 ? ` <span class="drivers__denominator">+${extra} more</span>` : ''}`
            : '<span class="drivers__none">None</span>'
        }
      </td>
      <td class="explorer__status hide-narrow">
        ${statuses.length ? statuses.map((s) => `<span class="status-tag">${escapeHtml(s)}</span>`).join('') : '—'}
      </td>
    </tr>
    <tr class="drivers__evidence-row" id="detail-${id}"${open ? '' : ' hidden'}>
      <td colspan="6">${detail(record, { windowIndex, themeLabels })}</td>
    </tr>`;
}

/**
 * Status words, not colour. Every state is spelled out so meaning survives greyscale,
 * and each definition matches the one used everywhere else in the report.
 */
function statusList(record, windowIndex) {
  const out = [];
  if (record.rating <= 2) out.push('Critical');
  if (record.rating <= 2 && !record.ownerResponse) out.push('Unanswered');
  if (record.ownerResponse) out.push('Owner replied');
  if (!record.classification.hasWrittenText) out.push('Star rating only');
  if (
    record.classification.hasWrittenText &&
    Number(record.classification.overallSentiment.confidence) <= LOW_CONFIDENCE_AT_OR_BELOW
  ) {
    out.push('Low confidence');
  }
  const window = windowIndex.get(record.id);
  // Public window number only. Internal pattern ids never appear.
  if (window) out.push(`Complaint pattern, window ${window.number}`);
  return out;
}

function detail(record, { windowIndex, themeLabels }) {
  const written = record.classification.hasWrittenText;
  const themes = record.classification.themes ?? [];
  const window = windowIndex.get(record.id);

  const statuses = statusList(record, windowIndex);

  return `
    <dl class="explorer__detail">
      <dt>Status</dt>
      <dd>${statuses.length ? statuses.map((s) => escapeHtml(s)).join(' · ') : 'No status flags'}</dd>

      <dt>Review text</dt>
      <dd>
        ${
          written
            ? `<blockquote class="evidence__quote">${escapeHtml(record.text)}</blockquote>
               ${
                 record.isTranslated
                   ? `<p class="note note--quiet">
                        Shown in translation${
                          record.originalLanguage
                            ? ` from ${escapeHtml(record.originalLanguage)}`
                            : ''
                        }. The original wording is not published.
                      </p>`
                   : ''
               }`
            : `<p class="note note--quiet">
                 This reviewer left a ${record.rating}-star rating and no written text. It counts
                 towards every rating figure in this report and towards none of the theme
                 figures, because there is nothing to classify.
               </p>`
        }
      </dd>

      <dt>Classification</dt>
      <dd>
        ${
          written
            ? `Overall sentiment ${escapeHtml(SENTIMENT_WORDS[record.classification.overallSentiment.label] ?? '')},
               confidence ${escapeHtml(String(record.classification.overallSentiment.confidence))}.
               <span class="drivers__denominator">
                 Produced by the offline classifier, not verified by hand.
               </span>`
            : 'Not classified — this review has no text.'
        }
      </dd>

      ${
        themes.length
          ? `<dt>Themes and evidence</dt>
             <dd>
               <ul class="evidence">
                 ${themes
                   .map(
                     (t) => `
                   <li class="evidence__item">
                     <p class="evidence__meta">
                       ${escapeHtml(themeLabels[t.id] ?? t.id)}
                       · classified ${escapeHtml(t.sentiment)}
                       · confidence ${escapeHtml(String(t.confidence))}
                     </p>
                     ${
                       t.evidence
                         ? `<blockquote class="evidence__quote">${escapeHtml(t.evidence)}</blockquote>`
                         : ''
                     }
                   </li>`,
                   )
                   .join('')}
               </ul>
             </dd>`
          : ''
      }

      ${
        record.ownerResponse
          ? `<dt>Owner reply</dt>
             <dd>
               <blockquote class="evidence__quote exchange__reply">${escapeHtml(record.ownerResponse.text)}</blockquote>
               <p class="note note--quiet">
                 Published ${escapeHtml(date(record.ownerResponse.publishedAt))}. A reply records
                 that the business responded; it does not indicate the issue was resolved.
               </p>
             </dd>`
          : `<dt>Owner reply</dt><dd><span class="drivers__none">None on record</span></dd>`
      }

      ${
        window
          ? `<dt>Complaint pattern</dt>
             <dd>
               Published inside window ${window.number}
               (${escapeHtml(windowLabel(window))}), a date-clustered complaint pattern.
               <span class="drivers__denominator">
                 This records only that several complaints were posted close together and share
                 a theme. It is not evidence of a shared event, duplication, or coordination
                 between reviewers.
               </span>
             </dd>`
          : ''
      }

      <dt>Source</dt>
      <dd>
        ${escapeHtml(record.source)}
        <span class="drivers__denominator">
          Published ${escapeHtml(date(record.publishedAt))}. The reviewer is not identified and
          no link to the original review is published.
        </span>
      </dd>
    </dl>`;
}

function pagination(current, pages, total, position) {
  if (pages === 1 && position === 'bottom') return '';

  const options = PAGE_SIZES.map(
    (size) => `<option value="${size}"${size === pageSize ? ' selected' : ''}>${size}</option>`,
  ).join('');

  const pageOptions = Array.from({ length: pages }, (_, i) => i + 1)
    .map((n) => `<option value="${n}"${n === current ? ' selected' : ''}>Page ${n}</option>`)
    .join('');

  return `
    <nav class="pager" aria-label="Review pages, ${position} of table">
      <div class="pager__buttons">
        <button type="button" data-page="1" ${current === 1 ? 'disabled' : ''}>First</button>
        <button type="button" data-page="${current - 1}" ${current === 1 ? 'disabled' : ''}>Previous</button>
        <span class="pager__position">Page ${count(current)} of ${count(pages)}</span>
        <button type="button" data-page="${current + 1}" ${current === pages ? 'disabled' : ''}>Next</button>
        <button type="button" data-page="${pages}" ${current === pages ? 'disabled' : ''}>Last</button>
      </div>
      ${
        position === 'top'
          ? `<div class="pager__sizes">
              <label for="explorer-page-size">Per page</label>
              <select id="explorer-page-size" data-page-size>${options}</select>
              <label for="explorer-page-jump" class="visually-hidden">Jump to page</label>
              <select id="explorer-page-jump" data-page-jump>${pageOptions}</select>
            </div>`
          : ''
      }
    </nav>`;
}

const anonymousLabel = (source) => `${source} reviewer`;

function windowLabel(window) {
  const from = date(window.windowStart);
  const to = date(window.windowEnd);
  return from === to ? from : `${from} – ${to}`;
}

function humanise(value) {
  const text = String(value).replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Review ids are opaque base64-ish strings; reduce to a DOM-safe key. */
function safeKey(id) {
  return String(id).replace(/[^A-Za-z0-9_-]/g, '').slice(-24);
}
