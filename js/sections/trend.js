/**
 * Section 4 — Trend.
 *
 * Monthly review volume as bars, and a three-month rolling average rating as a line.
 *
 * Three honesty rules are built into the render:
 *
 *   1. A month with no reviews is present on the axis with a null rating, so the line
 *      breaks. Joining across a closure period would invent a trend that never happened.
 *   2. A month with fewer than 10 reviews is marked — in the table as text, and on the
 *      line by a different point shape, so the marking is not carried by colour alone.
 *   3. The caption says plainly that this is a descriptive series, not a significance test.
 */

import { count, escapeHtml, monthYear } from '../format.js';
import { isActive } from '../filters.js';
import { LOW_SAMPLE_THRESHOLD, ROLLING_WINDOW } from '../derive.js';
import { paint, palette } from '../charts.js';

const CANVAS_ID = 'chart-trend';

export function renderTrend(container, { metrics, filters }) {
  const series = metrics.monthly ?? [];
  const filtered = isActive(filters);

  if (series.length === 0) {
    container.innerHTML = `<p class="note">No reviews in the current selection, so there is no series to plot.</p>`;
    return;
  }

  const gaps = series.filter((m) => !m.hasData);
  const lowSample = series.filter((m) => m.lowSample);

  container.innerHTML = `
    <p class="report-section__lead">
      ${count(series.length)} months from ${escapeHtml(monthYear(`${series[0].month}-01`))}
      to ${escapeHtml(monthYear(`${series[series.length - 1].month}-01`))}${
        filtered ? ', within the current selection' : ''
      }.
    </p>

    <p class="note">
      The line is a ${ROLLING_WINDOW}-month rolling average weighted by review count, so a
      month with two reviews does not pull as hard as a month with forty. It is a
      descriptive series: no significance test has been applied, and month-to-month
      movement on small counts should not be read as a change in performance.
    </p>

    ${
      gaps.length || lowSample.length
        ? `<ul class="caveats">
            ${
              gaps.length
                ? `<li><strong>${count(gaps.length)} month${gaps.length === 1 ? '' : 's'} with no reviews.</strong>
                    The line breaks at ${escapeHtml(gaps.map((m) => m.month).join(', '))} rather than
                    joining across the gap.</li>`
                : ''
            }
            ${
              lowSample.length
                ? `<li><strong>${count(lowSample.length)} month${lowSample.length === 1 ? '' : 's'}
                    with fewer than ${LOW_SAMPLE_THRESHOLD} reviews.</strong>
                    Marked with a hollow square on the line and flagged in the table.</li>`
                : ''
            }
          </ul>`
        : ''
    }

    <figure class="chart">
      <figcaption class="chart__caption">
        Monthly volume (bars, left axis) and ${ROLLING_WINDOW}-month rolling average rating
        (line, right axis).
      </figcaption>
      <div class="chart__canvas chart__canvas--wide">
        <canvas id="${CANVAS_ID}" role="img"
          aria-label="${escapeHtml(chartSummary(series))}"></canvas>
      </div>
      ${trendTable(series)}
    </figure>
  `;

  drawTrend(series);
}

function chartSummary(series) {
  const withData = series.filter((m) => m.hasData);
  const volumes = withData.map((m) => m.reviewCount);
  const peak = withData.find((m) => m.reviewCount === Math.max(...volumes));
  return (
    `Combined bar and line chart over ${series.length} months. ` +
    `Volume ranges from ${Math.min(...volumes)} to ${Math.max(...volumes)} reviews per month` +
    (peak ? `, peaking in ${peak.month}` : '') +
    `. ${series.filter((m) => !m.hasData).length} months have no reviews. ` +
    `Full figures are in the accompanying table.`
  );
}

/** The accessible representation, from the same series the chart is drawn from. */
function trendTable(series) {
  const rows = [...series]
    .reverse()
    .map(
      (m) => `
      <tr${m.lowSample ? ' class="is-low-sample"' : ''}>
        <th scope="row">${escapeHtml(m.month)}</th>
        <td>${count(m.reviewCount)}</td>
        <td>${m.averageRating === null ? '—' : m.averageRating}</td>
        <td>${m.rollingAverage === null ? '—' : m.rollingAverage}</td>
        <td class="figures__note">${escapeHtml(marker(m))}</td>
      </tr>`,
    )
    .join('');

  return `
    <details class="chart__data">
      <summary>Show monthly figures as a table (${count(series.length)} months, most recent first)</summary>
      <div class="scroll-x" tabindex="0">
        <table>
          <caption>Monthly volume and rating — the data behind the chart above</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Reviews</th>
              <th scope="col">Average rating</th>
              <th scope="col">${ROLLING_WINDOW}-month rolling</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </details>`;
}

function marker(month) {
  if (!month.hasData) return 'No reviews — gap in the series';
  if (month.lowSample) return `Low sample (fewer than ${LOW_SAMPLE_THRESHOLD} reviews)`;
  return '';
}

function drawTrend(series) {
  const canvas = document.getElementById(CANVAS_ID);
  const colors = palette();

  paint(canvas, {
    type: 'bar',
    data: {
      labels: series.map((m) => m.month),
      datasets: [
        {
          type: 'bar',
          label: 'Reviews',
          data: series.map((m) => m.reviewCount),
          // Low-sample months are drawn lighter, but the marking is also in the table and
          // in the point shape below, so colour never carries the meaning by itself.
          backgroundColor: series.map((m) => (m.lowSample ? colors.rule : colors.ruleStrong)),
          borderWidth: 0,
          yAxisID: 'volume',
          order: 2,
        },
        {
          type: 'line',
          label: `${ROLLING_WINDOW}-month rolling rating`,
          data: series.map((m) => m.rollingAverage),
          // Nulls must break the line: this is the gap-preservation rule.
          spanGaps: false,
          borderColor: colors.ink,
          borderWidth: 1.75,
          tension: 0,
          pointBackgroundColor: colors.surface,
          pointBorderColor: colors.ink,
          pointBorderWidth: 1.25,
          pointRadius: series.map((m) => (m.hasData ? (m.lowSample ? 3.5 : 2.5) : 0)),
          // Shape, not colour: a hollow square marks a low-sample month.
          pointStyle: series.map((m) => (m.lowSample ? 'rectRot' : 'circle')),
          yAxisID: 'rating',
          order: 1,
        },
      ],
    },
    options: {
      scales: {
        x: {
          border: { color: colors.ruleStrong },
          grid: { display: false },
          ticks: {
            color: colors.ink3,
            maxRotation: 0,
            autoSkipPadding: 24,
            callback(value) {
              const label = this.getLabelForValue(value);
              // Only label January, so an eight-year axis stays legible.
              return label.endsWith('-01') ? label.slice(0, 4) : '';
            },
          },
        },
        volume: {
          position: 'left',
          beginAtZero: true,
          border: { color: colors.ruleStrong },
          grid: { color: colors.rule, drawTicks: false },
          ticks: { color: colors.ink3, precision: 0 },
          title: { display: true, text: 'Reviews per month', color: colors.ink3 },
        },
        rating: {
          position: 'right',
          min: 1,
          max: 5,
          border: { color: colors.ruleStrong },
          grid: { display: false },
          ticks: { color: colors.ink3, stepSize: 1 },
          title: { display: true, text: 'Rating', color: colors.ink3 },
        },
      },
      plugins: {
        tooltip: {
          callbacks: {
            title: (items) => items[0].label,
            label(item) {
              const month = series[item.dataIndex];
              if (item.dataset.type === 'bar') {
                return month.hasData
                  ? `${month.reviewCount} reviews${month.lowSample ? ' (low sample)' : ''}`
                  : 'No reviews';
              }
              return month.rollingAverage === null
                ? 'No rolling average'
                : `Rolling ${month.rollingAverage} over ${month.rollingReviewCount} reviews`;
            },
          },
        },
      },
    },
  });
}
