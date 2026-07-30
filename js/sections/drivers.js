/**
 * Section 5 — Experience drivers.
 *
 * Opens with the experience map, then the full table.
 *
 * THE MAP. Two published measures on two axes — mentions across, negative share up — and
 * one authored label on the marker outline and shape. Deliberately:
 *
 *   - Bubble size is UNIFORM. Encoding mentions on both the x-position and the area adds
 *     drama, not information, and exaggerates the frequent themes.
 *   - There are no quadrant labels, no reference lines and no thresholds. A median split
 *     would be a cut this analysis has never authored. The axes and the caption do the
 *     work instead.
 *   - The vertical axis is negative share, and is named as such. It is not severity: no
 *     policy-authored severity exists in this dataset.
 *   - Management priority is a third channel (shape, outline, and its own table column),
 *     never folded into either axis and never combined with them.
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
import { paint, palette, token } from '../charts.js';
import { pullQuote } from './pullquote.js';

const EVIDENCE_PER_THEME = 3;
const MAP_CANVAS_ID = 'chart-experience-map';

/** Uniform marker radius. Size carries no measure here — see the note at the top. */
const MARKER_RADIUS = 8;

/**
 * The three authored priority values, as three chart series. Each differs in shape as
 * well as in colour, so the encoding survives without hue — the same device the trend
 * chart uses for a low-sample month.
 */
const PRIORITY_BANDS = [
  { key: 'High', label: 'High priority', shape: 'rectRot', width: 3 },
  { key: 'Medium', label: 'Medium priority', shape: 'rect', width: 2 },
  { key: null, label: 'No priority authored', shape: 'rect', width: 1 },
];

/**
 * View state for this section only: which column is sorted and which rows are open.
 * Kept module-local and rebuilt into the markup on every render — no shared store.
 */
let sortKey = 'mentions';
let sortDirection = 'desc';

/**
 * Rows shown before the fold.
 *
 * The table stays complete: every theme is rendered into the DOM on every pass, and the
 * remainder sit in a second <tbody> behind a disclosure rather than being dropped. The
 * fold follows the current sort, so it is a view of the reader's own ordering and not a
 * ranking this module invents — sort by any column and the same eight-then-rest split
 * applies to that column's order.
 */
const VISIBLE_THEMES = 8;

/** Set at render time so the disclosure label can be rewritten without a re-render. */
let restCount = 0;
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
  restCount = Math.max(0, rows.length - VISIBLE_THEMES);

  container.innerHTML = `
    ${experienceMap(rows, writtenTotal)}

    ${mapQuote(rows, evidence)}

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
          ${rows.slice(0, VISIBLE_THEMES)
            .map((row) => bodyRows(row, evidence[row.id] ?? [], writtenTotal)).join('')}
        </tbody>
        ${
          rows.length > VISIBLE_THEMES
            ? `<tbody id="drivers-rest" hidden>
                ${rows.slice(VISIBLE_THEMES)
                  .map((row) => bodyRows(row, evidence[row.id] ?? [], writtenTotal)).join('')}
              </tbody>`
            : ''
        }
      </table>
    </div>

    ${
      rows.length > VISIBLE_THEMES
        ? `<p class="drivers__more">
            <button type="button" class="drivers__toggle" data-drivers-rest
              aria-expanded="false" aria-controls="drivers-rest">
              <span class="drivers__marker" aria-hidden="true">+</span>
              <span class="drivers__more-label">Show the remaining ${count(
                rows.length - VISIBLE_THEMES,
              )} themes</span>
            </button>
          </p>`
        : ''
    }

    <p class="note note--quiet">
      Average rating when mentioned covers every review carrying the theme, whatever its
      sentiment. Low confidence is the share of that theme's assignments the classifier
      scored at or below 0.75 — see the methodology section. Management priority is authored
      against the full dataset and does not change with the filters.
    </p>
  `;

  drawExperienceMap(rows);

  // Assignment rather than addEventListener: this section re-renders on every filter
  // change and on every sort, and an assigned handler replaces the previous one instead
  // of stacking. `context` is captured explicitly so a re-render has what it needs.
  container.onclick = (event) => onClick(event, container, context);
}

// ---------------------------------------------------------------------------
// Experience map
// ---------------------------------------------------------------------------

function experienceMap(rows, writtenTotal) {
  const plotted = rows.filter((r) => Number.isFinite(r.negativeShare));

  return `
    <div class="expmap">
      <h3 class="expmap__heading">What shapes the guest experience</h3>
      <p class="expmap__lead">
        Every theme placed by two measures that are never combined: how often guests raise
        it, and how much of that talk is negative. Management priority is authored
        separately and is shown by the marker, not by either axis.
      </p>

      <figure class="chart">
        <div class="expmap__plot">
          <canvas id="${MAP_CANVAS_ID}" role="img"
            aria-label="${escapeHtml(mapSummary(plotted))}"></canvas>
        </div>
        <ul class="expmap__legend">
          ${PRIORITY_BANDS.map(
            (band) => `
            <li>
              <span class="expmap__swatch expmap__swatch--${band.key ? band.key.toLowerCase() : 'none'}"
                aria-hidden="true"></span>
              ${escapeHtml(band.label)}
            </li>`,
          ).join('')}
        </ul>
        <p class="expmap__reading">
          Read it in four parts: themes far right and low down are frequent strengths;
          far right and higher up are frequent mixed areas; far left and high up are
          damaging but less often raised; and any marker carrying a High priority outline
          is one management has judged consequential whatever its position.
          Labels are omitted where markers crowd — the table below carries all
          ${count(rows.length)}.
        </p>
        ${mapTable(rows, writtenTotal)}
      </figure>
    </div>`;
}

/**
 * One excerpt beneath the map, from the theme carrying the highest negative share.
 *
 * That is a maximum over one published column, not a combined measure: the same theme the
 * map already puts at the top of the vertical axis. The excerpt itself is chosen by the
 * classifier, not by this module.
 */
function mapQuote(rows, evidence) {
  const plotted = rows.filter((row) => Number.isFinite(row.negativeShare));
  if (plotted.length === 0) return '';

  const worst = plotted.reduce((a, b) => (b.negativeShare > a.negativeShare ? b : a));
  const quote = (evidence[worst.id] ?? []).find((item) => item.sentiment === 'negative');
  if (!quote) return '';

  return `
    <p class="note note--quiet">
      From ${escapeHtml(worst.theme)}, the theme highest on the vertical axis
      (${percent(worst.negativeShare)} of its ${count(worst.mentions)} mentions):
    </p>
    ${pullQuote(quote, 'negative')}`;
}

/** Spoken summary for the canvas, which has no readable content of its own. */
function mapSummary(rows) {
  return `Scatter plot of ${rows.length} themes. Horizontal axis: mentions. Vertical axis: share of that theme's mentions labelled negative. Marker shape and outline show the authored management priority. The same figures are in the table below.`;
}

/** The accessible representation, built from the same array the chart is drawn from. */
function mapTable(rows, writtenTotal) {
  const ordered = [...rows].sort((a, b) => b.mentions - a.mentions);

  return `
    <details class="chart__data">
      <summary>Show the experience map as a table</summary>
      <div class="scroll-x" tabindex="0">
        <table>
          <caption>
            The data behind the map above — the same ${count(rows.length)} themes, the same
            figures, in one order rather than two dimensions.
          </caption>
          <thead>
            <tr>
              <th scope="col">Theme</th>
              <th scope="col">Mentions</th>
              <th scope="col">Share of written</th>
              <th scope="col">Negative signal</th>
              <th scope="col">Negative mentions</th>
              <th scope="col">Management priority</th>
            </tr>
          </thead>
          <tbody>
            ${ordered
              .map(
                (row) => `
              <tr>
                <th scope="row">${escapeHtml(row.theme)}</th>
                <td>${count(row.mentions)}</td>
                <td>
                  ${percent(row.share)}
                  <span class="drivers__denominator">of ${count(writtenTotal)} written</span>
                </td>
                <td>${percent(row.negativeShare)}</td>
                <td>${count(row.negativeMentions)}</td>
                <td>${
                  row.priority
                    ? escapeHtml(row.priority)
                    : '<span class="drivers__none">Not prioritised</span>'
                }</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </details>`;
}

/**
 * Theme labels, drawn by a local plugin rather than a library.
 *
 * Chart.js has no built-in data labels and no plugin is vendored, so this draws them in
 * about forty lines. Every marker is reserved first, then each label is tried to the right
 * of its own marker and, failing that, to the left; a label that fits neither is dropped
 * rather than allowed to sit on top of another. Greedy and deterministic — the same
 * selection every render. Dropped labels are disclosed in the prose above, and the table
 * below carries every theme either way.
 */
const labelPlugin = {
  id: 'theme-labels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const colors = palette();
    const gap = MARKER_RADIUS + 5;
    const half = 8;

    const overlaps = (box, boxes) =>
      boxes.some(
        (other) =>
          box.left < other.right &&
          box.right > other.left &&
          box.top < other.bottom &&
          box.bottom > other.top,
      );

    ctx.save();
    ctx.font = `11px ${token('--font-text') || 'sans-serif'}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colors.ink2;

    // Pass one: every marker is an obstacle, including markers whose own label is not
    // drawn. A label must never cover a mark it does not belong to.
    const occupied = [];
    const candidates = [];
    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;
      meta.data.forEach((element, index) => {
        occupied.push({
          left: element.x - MARKER_RADIUS,
          right: element.x + MARKER_RADIUS,
          top: element.y - MARKER_RADIUS,
          bottom: element.y + MARKER_RADIUS,
        });
        const text = dataset.data[index]?.label;
        if (text) candidates.push({ text, x: element.x, y: element.y });
      });
    });

    // Pass two: right of the marker, then left, then above, then below, then not at all.
    for (const { text, x, y } of candidates) {
      const width = ctx.measureText(text).width;
      const placements = [
        { align: 'left', at: x + gap, left: x + gap, right: x + gap + width, dy: 0 },
        { align: 'right', at: x - gap, left: x - gap - width, right: x - gap, dy: 0 },
        { align: 'center', at: x, left: x - width / 2, right: x + width / 2, dy: -gap - half },
        { align: 'center', at: x, left: x - width / 2, right: x + width / 2, dy: gap + half },
      ];

      for (const placement of placements) {
        const box = {
          ...placement,
          top: y + placement.dy - half,
          bottom: y + placement.dy + half,
        };
        if (box.right > chart.chartArea.right || box.left < chart.chartArea.left) continue;
        if (box.top < chart.chartArea.top || box.bottom > chart.chartArea.bottom) continue;
        if (overlaps(box, occupied)) continue;

        occupied.push(box);
        ctx.textAlign = placement.align;
        ctx.fillText(text, placement.at, y + placement.dy);
        break;
      }
    }

    ctx.restore();
  },
};

function drawExperienceMap(rows) {
  const canvas = document.getElementById(MAP_CANVAS_ID);
  const colors = palette();

  const fills = {
    High: colors.cautionSoft,
    Medium: colors.neutralSoft,
    none: colors.surface,
  };
  const strokes = {
    High: colors.caution,
    Medium: colors.neutral,
    none: colors.ruleStrong,
  };

  const datasets = PRIORITY_BANDS.map((band) => {
    const key = band.key ?? 'none';
    return {
      label: band.label,
      data: rows
        .filter((row) => (row.priority ?? null) === band.key && Number.isFinite(row.negativeShare))
        .map((row) => ({
          x: row.mentions,
          y: row.negativeShare,
          r: MARKER_RADIUS,
          label: row.theme,
          negativeMentions: row.negativeMentions,
        })),
      backgroundColor: fills[key],
      borderColor: strokes[key],
      borderWidth: band.width,
      pointStyle: band.shape,
    };
  });

  paint(canvas, {
    type: 'bubble',
    data: { datasets },
    plugins: [labelPlugin],
    options: {
      layout: { padding: { top: 8, right: 8 } },
      scales: {
        x: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'Mentions — how often the theme appears',
            color: colors.ink2,
          },
          border: { color: colors.ruleStrong },
          grid: { color: colors.rule, drawTicks: false },
          // ink-2, not ink-3: these sit on the tinted plot, where ink-3 is 4.26:1.
          ticks: { color: colors.ink2, precision: 0 },
        },
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: "Negative signal — share of the theme's mentions labelled negative",
            color: colors.ink2,
          },
          border: { color: colors.ruleStrong },
          grid: { color: colors.rule, drawTicks: false },
          ticks: {
            color: colors.ink2,
            callback: (value) => `${Math.round(value * 100)}%`,
          },
        },
      },
      plugins: {
        tooltip: {
          callbacks: {
            title: (items) => items[0]?.raw?.label ?? '',
            label: (item) =>
              `${item.raw.x} mentions · ${Math.round(item.raw.y * 1000) / 10}% negative (${item.raw.negativeMentions})`,
            afterLabel: (item) => item.dataset.label,
          },
        },
      },
    },
  });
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
    return;
  }

  // The remaining themes. Toggled in place rather than by re-rendering, so the table is
  // not rebuilt and the sort, the focus and any open evidence row all survive.
  const rest = event.target.closest('[data-drivers-rest]');
  if (rest) {
    const body = container.querySelector('#drivers-rest');
    if (!body) return;
    const open = rest.getAttribute('aria-expanded') === 'true';
    body.hidden = open;
    rest.setAttribute('aria-expanded', String(!open));
    rest.querySelector('.drivers__marker').textContent = open ? '+' : '−';
    rest.querySelector('.drivers__more-label').textContent = open
      ? `Show the remaining ${restCount} themes`
      : `Hide the remaining ${restCount} themes`;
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
