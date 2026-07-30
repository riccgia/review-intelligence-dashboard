/**
 * Section 9 — 90-day improvement agenda.
 *
 * The report's culmination: the nine authored recommendations as an editorial action list —
 * ruled blocks, each with the authored priority and theme, the evidence behind it, the
 * action, an owner, and how success would be measured. Not cards — no background, no
 * shadow, no radius — and not a seven-column table, which would be unreadable on a phone
 * and would bury the prose.
 *
 * The separation rules that govern this section:
 *
 *   - Frequency, negative signal and management priority are three labelled measures.
 *     There is no score, no index and no combined ordering.
 *   - The two action bands are the authored priority values RELABELLED, nothing more:
 *     Immediate is every High, Next is every Medium. No item moves band on any figure, and
 *     within a band the authored order is preserved and said to be. Banding an authored
 *     categorical field is not a ranking, and the wording says which of the two it is.
 *   - Protect is a different thing entirely and is built from the authored narrative
 *     strengths, not from the action list. No corrective action is recommended for those
 *     themes, and the section says so. It is not a third priority tier.
 *   - Safety carries High priority on 4.9% negative mentions. That is the intended
 *     behaviour of an authored judgement and is annotated rather than smoothed away.
 *   - There is no authored "first step" field, so none is manufactured. The authored
 *     recommendation is shown under its own label, verbatim.
 *   - When filters are active, the authored evidence stays put and the filtered equivalent
 *     appears beside it, labelled, so the two can never be confused.
 */

import { count, percent, escapeHtml, monthYear } from '../format.js';
import { isActive } from '../filters.js';
import { pullQuote } from './pullquote.js';

const MAX_EVIDENCE = 3;

/** Authored priority value -> band. Nothing else decides which band an action is in. */
const BANDS = [
  {
    key: 'immediate',
    name: 'Immediate',
    priority: 'High',
    note: `Every action the analysis authored as <strong>High</strong> management priority.
      High is a judgement about consequence, not a reading of how often a theme is
      mentioned — a theme raised rarely can still carry it. Items appear in their authored
      order and are not ranked within the band.`,
  },
  {
    key: 'next',
    name: 'Next',
    priority: 'Medium',
    note: `Every action the analysis authored as <strong>Medium</strong> management
      priority. Items appear in their authored order and are not ranked within the band.`,
  },
];

/** Strengths shown beneath the agenda. How many is a presentation choice, not a cut-off. */
const PROTECT_COUNT = 3;

const value = (v) => (v === null || v === undefined ? '—' : v);

export function renderActions(container, { dashboard, metrics, records, filters }) {
  const actions = dashboard.recommendedActions ?? [];
  const filtered = isActive(filters);

  if (actions.length === 0) {
    container.innerHTML = `<p class="note">No recommendations are recorded for this dataset.</p>`;
    return;
  }

  const evidence = collectEvidence(records);

  const banded = BANDS.map((band) => ({
    ...band,
    // Filter, never sort: the authored order survives inside each band untouched.
    items: actions.filter((action) => action.managementPriority === band.priority),
  }));
  // An action whose authored priority matches no band would silently vanish, so it is
  // shown rather than dropped.
  const unbanded = actions.filter(
    (action) => !BANDS.some((band) => band.priority === action.managementPriority),
  );

  container.innerHTML = `
    <p class="agenda__lead">
      ${count(actions.length)} authored recommendations, grouped by the management priority
      the analysis already assigned them, with the strengths to hold while they are worked
      through.
    </p>

    <p class="scope-caption">
      Management priority is an authored judgement, not a calculation. It is deliberately
      independent of how often a theme is mentioned: a low-frequency theme can carry High
      priority where the consequence of getting it wrong is severe. The bands below are
      those authored values relabelled — no score combines these measures, and the list is
      not ranked.
    </p>

    ${
      filtered
        ? `<p class="notice">
            The recommendations, priorities and authored evidence below describe the full
            dataset and do not change with the filters. Where a figure has been recomputed
            for your current selection it is labelled
            &ldquo;in selection&rdquo; and shown beside the authored figure.
          </p>`
        : ''
    }

    ${banded.map((band) => bandBlock(band, { dashboard, metrics, evidence, filtered })).join('')}

    ${
      unbanded.length
        ? `<div class="agenda__band">
            <div class="agenda__band-heading">
              <h3 class="agenda__band-name">Other authored actions</h3>
              <span class="agenda__band-count">${count(unbanded.length)}</span>
            </div>
            <p class="agenda__band-note">
              Recommendations carrying a management priority outside the two authored bands.
            </p>
            <ol class="actions">
              ${unbanded
                .map((action) => actionBlock(action, { metrics, evidence, filtered }))
                .join('')}
            </ol>
          </div>`
        : ''
    }

    ${protectBlock(dashboard)}
  `;

  container.onclick = (event) => {
    const toggle = event.target.closest('[data-action-evidence]');
    if (!toggle) return;
    const id = toggle.dataset.actionEvidence;
    const panel = container.querySelector(`#action-evidence-${id}`);
    if (!panel) return;
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    panel.hidden = open;
    const marker = toggle.querySelector('.drivers__marker');
    if (marker) marker.textContent = open ? '+' : '−';
  };
}

function bandBlock(band, { dashboard, metrics, evidence, filtered }) {
  if (band.items.length === 0) return '';

  return `
    <div class="agenda__band agenda__band--${escapeHtml(band.key)}">
      <div class="agenda__band-heading">
        <h3 class="agenda__band-name">${escapeHtml(band.name)}</h3>
        <span class="agenda__band-count">${count(band.items.length)}</span>
      </div>
      <p class="agenda__band-note">${band.note}</p>
      <ol class="actions">
        ${band.items
          .map((action, index) =>
            actionBlock(action, {
              metrics,
              evidence,
              filtered,
              // One excerpt in this section, under the first Immediate item. It comes from
              // the AUTHORED theme examples rather than the selection, so it stays put when
              // a filter is active — the same rule the rest of this section follows.
              quote:
                band.key === 'immediate' && index === 0
                  ? authoredNegativeExample(dashboard, action.themeId)
                  : null,
            }),
          )
          .join('')}
      </ol>
    </div>`;
}

/** The first authored negative example for a theme, as published. No selection logic. */
function authoredNegativeExample(dashboard, themeId) {
  return dashboard.themes?.[themeId]?.examples?.negative?.[0] ?? null;
}

/**
 * Protect — authored strengths, not actions.
 *
 * Read from narrative.strengths, which is authored against the full dataset and published
 * verbatim. Nothing here is a recommendation and the wording says so twice: once in the
 * note, once in the caption beneath the list.
 */
function protectBlock(dashboard) {
  const strengths = (dashboard.narrative?.strengths ?? []).slice(0, PROTECT_COUNT);
  if (strengths.length === 0) return '';

  return `
    <div class="agenda__band agenda__band--protect">
      <div class="agenda__band-heading">
        <h3 class="agenda__band-name">Protect</h3>
        <span class="agenda__band-count">${count(strengths.length)}</span>
      </div>
      <p class="agenda__band-note">
        <strong>Strengths to retain, not problems to fix.</strong> Protect these while
        implementing the two bands above. No corrective action is recommended for any of
        them, they carry no priority value, and they are not a third tier below Next. They
        are the authored strengths — the themes carrying the highest positive share of
        their own mentions — and the risk they describe is the risk of losing them while
        changing something else.
      </p>
      <ul class="protect">
        ${strengths
          .map(
            (item) => `
          <li class="protect__item">
            <span class="protect__theme">${escapeHtml(item.theme)}</span>
            <span class="protect__figures">
              ${percent(item.positiveShare)} positive
              · ${count(item.positiveMentions)} of ${count(item.mentions)} mentions
              · average ${value(item.averageRatingWhenMentioned)} when mentioned
            </span>
          </li>`,
          )
          .join('')}
      </ul>
      <p class="note note--quiet">
        Figures are authored against the full dataset. A strength is not a guarantee: each
        of these themes also carries negative mentions, which the experience drivers table
        shows in full.
      </p>
    </div>`;
}

function actionBlock(action, { metrics, evidence, filtered, quote = null }) {
  const id = escapeHtml(action.themeId);
  const live = metrics.themes[action.themeId];
  const quotes = evidence[action.themeId] ?? [];
  const measure = action.successMeasure ?? {};

  // Safety is the worked example of priority being independent of frequency.
  const lowFrequencyHighPriority =
    action.managementPriority === 'High' && (action.negativeSignal?.negativeShare ?? 0) < 0.1;

  return `
    <li class="action">
      <div class="action__header">
        <span class="action__priority">
          <span class="visually-hidden">Management priority:</span>
          ${escapeHtml(action.managementPriority)}
        </span>
        <h3 class="action__theme">${escapeHtml(action.theme)}</h3>
      </div>

      <dl class="action__body">
        <dt>Why it matters</dt>
        <dd>
          ${percent(action.negativeSignal?.negativeShare)} of the mentions are negative
          <span class="drivers__denominator">
            ${count(action.negativeSignal?.negativeMentions)} of ${count(action.frequency?.mentions)} mentions
            · average rating ${value(action.negativeSignal?.averageRatingWhenMentioned)} when mentioned
          </span>
          ${
            filtered && live
              ? `<span class="action__filtered">
                  In selection: ${percent(live.negativeSignal.negativeShare)} negative
                  (${count(live.negativeSignal.negativeMentions)} of ${count(live.frequency.mentions)}),
                  average ${value(live.negativeSignal.averageRatingWhenMentioned)}
                </span>`
              : ''
          }
          ${
            lowFrequencyHighPriority
              ? `<span class="action__annotation">
                  Negative mentions are a small share here, and priority is still High. That is
                  an authored judgement about consequence, not a reading of frequency.
                </span>`
              : ''
          }
        </dd>

        <dt>Evidence</dt>
        <dd>
          ${count(action.frequency?.mentions)} mentions
          ${
            action.frequency?.shareOfWrittenReviews !== null &&
            action.frequency?.shareOfWrittenReviews !== undefined
              ? `<span class="drivers__denominator">${percent(
                  action.frequency.shareOfWrittenReviews,
                )} of written reviews</span>`
              : ''
          }
          ${
            filtered && live
              ? `<span class="action__filtered">
                  In selection: ${count(live.frequency.mentions)} mentions
                  (${percent(live.frequency.shareOfWrittenReviews)} of written)
                </span>`
              : ''
          }
        </dd>

        <dt>Recommended action</dt>
        <dd class="action__prose">${escapeHtml(action.recommendedAction)}</dd>

        <dt>Suggested owner</dt>
        <dd>${escapeHtml(action.suggestedOwner)}</dd>

        <dt>Success measure</dt>
        <dd>${escapeHtml(measure.metric ?? '—')}</dd>

        <dt>Target</dt>
        <dd>${measure.target ? escapeHtml(measure.target) : '—'}</dd>
      </dl>

      ${quote ? pullQuote(quote, 'negative') : ''}

      ${
        quotes.length
          ? `<p class="action__disclose">
              <button type="button" class="drivers__toggle" data-action-evidence="${id}"
                aria-expanded="false" aria-controls="action-evidence-${id}">
                <span class="drivers__marker" aria-hidden="true">+</span>
                Show ${count(quotes.length)} supporting excerpt${quotes.length === 1 ? '' : 's'}
              </button>
            </p>
            <div class="action__evidence" id="action-evidence-${id}" hidden>
              <p class="note note--quiet">
                Negative excerpts for this theme from the current selection, lightly redacted
                for privacy. Shown as written.
              </p>
              <ul class="evidence">${quotes.map(quoteItem).join('')}</ul>
            </div>`
          : `<p class="note note--quiet">
              No negative excerpt for this theme in the current selection.
            </p>`
      }
    </li>`;
}

function quoteItem(quote) {
  return `
    <li class="evidence__item">
      <p class="evidence__meta">
        ${quote.rating} star · ${escapeHtml(monthYear(quote.publishedAt))} · ${escapeHtml(quote.source)}
      </p>
      <blockquote class="evidence__quote">${escapeHtml(quote.evidence)}</blockquote>
    </li>`;
}

/**
 * Negative excerpts per theme from the selected records.
 *
 * Selection only: the theme id, the sentiment label and the evidence sentence were all
 * decided by the offline classifier and are read here as given. Nothing is matched, scored
 * or re-interpreted.
 */
function collectEvidence(records) {
  const byTheme = {};
  for (const record of records) {
    for (const theme of record.classification.themes) {
      if (theme.sentiment !== 'negative' || !theme.evidence) continue;
      const list = (byTheme[theme.id] ??= []);
      if (list.length < MAX_EVIDENCE) {
        list.push({
          rating: record.rating,
          publishedAt: record.publishedAt,
          source: record.source,
          evidence: theme.evidence,
        });
      }
    }
  }
  return byTheme;
}
