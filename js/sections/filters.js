/**
 * Filter controls.
 *
 * Rendered once, then a single `change` listener on the form reads every control and
 * hands a plain filter object back to main.js. Change events from form controls bubble
 * to the form, so no per-control wiring and no event bus is needed.
 *
 * The DOM is not a second source of truth: main.js owns the filter object, and
 * `syncControls` writes it back into the controls after a URL-driven change.
 *
 * Every group uses a fieldset with a visible legend, and every control a visible label.
 * No placeholder-only labelling.
 */

import { SENTIMENTS, createFilters } from '../filters.js';
import { escapeHtml } from '../format.js';

const SENTIMENT_LABELS = {
  positive: 'Positive',
  mixed: 'Mixed',
  neutral: 'Neutral',
  negative: 'Negative',
  unknown: 'Unrated text (star-only)',
};

const checkbox = (name, value, label, id) => `
  <label class="control" for="${id}">
    <input type="checkbox" id="${id}" name="${name}" value="${escapeHtml(value)}" />
    <span>${escapeHtml(label)}</span>
  </label>`;

export function renderFilters(form, { sources, themes, bounds, onChange }) {
  const themeOptions = Object.entries(themes)
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)}</option>`)
    .join('');

  // The heading lives inside the form and is re-emitted here on purpose: this function
  // replaces the form's innerHTML, so a heading authored in index.html would be destroyed
  // and the form's aria-labelledby would point at a missing id. Caught by axe against the
  // rendered DOM, not by static checks against index.html.
  form.innerHTML = `
    <h2 class="filters__heading" id="filters-heading">Filter this report</h2>
    <div class="filters__grid">
      <fieldset class="filters__group">
        <legend>Published between</legend>
        <div class="filters__dates">
          <span class="control control--stacked">
            <label for="filter-from">From</label>
            <input type="date" id="filter-from" name="from"
              min="${escapeHtml(bounds.from)}" max="${escapeHtml(bounds.to)}" />
          </span>
          <span class="control control--stacked">
            <label for="filter-to">To</label>
            <input type="date" id="filter-to" name="to"
              min="${escapeHtml(bounds.from)}" max="${escapeHtml(bounds.to)}" />
          </span>
        </div>
      </fieldset>

      <fieldset class="filters__group">
        <legend>Rating</legend>
        <div class="filters__options filters__options--inline">
          ${[1, 2, 3, 4, 5]
            .map((n) => checkbox('rating', String(n), `${n} star`, `filter-rating-${n}`))
            .join('')}
        </div>
      </fieldset>

      <fieldset class="filters__group">
        <legend>Source</legend>
        <div class="filters__options">
          ${sources
            .map((s, i) => checkbox('source', s, s, `filter-source-${i}`))
            .join('')}
        </div>
      </fieldset>

      <fieldset class="filters__group">
        <legend>Sentiment</legend>
        <div class="filters__options">
          ${SENTIMENTS.map((s, i) =>
            checkbox('sentiment', s, SENTIMENT_LABELS[s] ?? s, `filter-sentiment-${i}`),
          ).join('')}
        </div>
      </fieldset>

      <div class="filters__group">
        <span class="control control--stacked">
          <label for="filter-theme">Theme</label>
          <select id="filter-theme" name="theme">
            <option value="">All themes</option>
            ${themeOptions}
          </select>
        </span>
        <p class="note note--quiet">
          Theme figures cover reviews with written text only.
        </p>
      </div>

      <fieldset class="filters__group">
        <legend>Text</legend>
        <div class="filters__options">
          ${checkbox('written', '1', 'Written reviews only', 'filter-written')}
        </div>
      </fieldset>
    </div>

    <div class="filters__actions">
      <button type="button" class="filters__clear" data-action="clear">Clear all filters</button>
    </div>
  `;

  form.addEventListener('change', () => onChange(readControls(form)));

  form.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="clear"]')) {
      onChange(createFilters());
    }
  });

  // A stray Enter keypress inside a filter form should not attempt a navigation.
  form.addEventListener('submit', (event) => event.preventDefault());
}

/** Build a filter object from the current control values. */
export function readControls(form) {
  const data = new FormData(form);
  const all = (name) => data.getAll(name).map(String);

  return {
    from: data.get('from') || null,
    to: data.get('to') || null,
    sources: all('source'),
    ratings: all('rating').map(Number),
    theme: data.get('theme') || null,
    sentiments: all('sentiment'),
    writtenOnly: data.get('written') === '1',
  };
}

/** Write a filter object back into the controls. */
export function syncControls(form, filters) {
  form.querySelector('#filter-from').value = filters.from ?? '';
  form.querySelector('#filter-to').value = filters.to ?? '';
  form.querySelector('#filter-theme').value = filters.theme ?? '';
  form.querySelector('#filter-written').checked = filters.writtenOnly;

  const setGroup = (name, values) => {
    for (const input of form.querySelectorAll(`input[name="${name}"]`)) {
      input.checked = values.map(String).includes(input.value);
    }
  };
  setGroup('rating', filters.ratings);
  setGroup('source', filters.sources);
  setGroup('sentiment', filters.sentiments);
}

/** Controls stay disabled until the records they filter have arrived. */
export function setEnabled(form, enabled) {
  for (const el of form.querySelectorAll('input, select, button')) el.disabled = !enabled;
  form.setAttribute('aria-busy', enabled ? 'false' : 'true');
}
