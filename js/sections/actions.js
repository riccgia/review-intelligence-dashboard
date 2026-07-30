/**
 * Section 9 — Recommended actions.
 *
 * The nine authored recommendations, as an editorial action list: ruled blocks, each with
 * the authored priority and theme, the evidence behind it, the action, an owner, and how
 * success would be measured. Not cards — no background, no shadow, no radius — and not a
 * seven-column table, which would be unreadable on a phone and would bury the prose.
 *
 * The separation rules that govern this section:
 *
 *   - Frequency, negative signal and management priority are three labelled measures.
 *     There is no score, no index and no combined ordering.
 *   - Priority is authored against the full dataset. Ordering the list by priority would
 *     imply priority ranks the evidence, so the list keeps its authored order and priority
 *     is stated per item.
 *   - Safety carries High priority on 4.9% negative mentions. That is the intended
 *     behaviour of an authored judgement and is annotated rather than smoothed away.
 *   - When filters are active, the authored evidence stays put and the filtered equivalent
 *     appears beside it, labelled, so the two can never be confused.
 */

import { count, percent, escapeHtml, monthYear } from '../format.js';
import { isActive } from '../filters.js';

const MAX_EVIDENCE = 3;

const value = (v) => (v === null || v === undefined ? '—' : v);

export function renderActions(container, { dashboard, metrics, records, filters }) {
  const actions = dashboard.recommendedActions ?? [];
  const filtered = isActive(filters);

  if (actions.length === 0) {
    container.innerHTML = `<p class="note">No recommendations are recorded for this dataset.</p>`;
    return;
  }

  const evidence = collectEvidence(records);

  container.innerHTML = `
    <p class="report-section__lead">
      ${count(actions.length)} recommendations, authored against all
      ${count(dashboard.dataset.totalReviews)} reviews.
    </p>

    <p class="scope-caption">
      Management priority is an authored judgement, not a calculation. It is deliberately
      independent of how often a theme is mentioned: a low-frequency theme can carry High
      priority where the consequence of getting it wrong is severe. No score combines these
      measures, and the list is not ranked.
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

    <ol class="actions">
      ${actions.map((action) => actionBlock(action, { metrics, evidence, filtered })).join('')}
    </ol>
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

function actionBlock(action, { metrics, evidence, filtered }) {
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
        <dt>Recommended action</dt>
        <dd class="action__prose">${escapeHtml(action.recommendedAction)}</dd>

        <dt>Suggested owner</dt>
        <dd>${escapeHtml(action.suggestedOwner)}</dd>

        <dt>Frequency</dt>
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

        <dt>Negative signal</dt>
        <dd>
          ${percent(action.negativeSignal?.negativeShare)} negative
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

        <dt>Success measure</dt>
        <dd>
          ${escapeHtml(measure.metric ?? '—')}
          ${measure.target ? `<span class="drivers__denominator">Target: ${escapeHtml(measure.target)}</span>` : ''}
        </dd>
      </dl>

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
