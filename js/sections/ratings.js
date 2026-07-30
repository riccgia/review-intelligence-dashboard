/**
 * Section 3 — Ratings.
 *
 * Three figures exist and are kept in three separate rows with three separate notes:
 *
 *   1. Google's published score        — what Google shows. Google reviews only.
 *   2. Google reviews captured here    — the subset this dataset holds, with the gap named.
 *   3. This dataset, all sources       — a blended average that exists nowhere but here.
 *
 * Tripadvisor reviews are in (3) and in nothing else. The note on every row says which
 * population it covers, so no reading of this table can conclude that Tripadvisor
 * contributes to Google's published score.
 *
 * The star distribution is drawn as five horizontal bars and repeated as a data table
 * built from the same array.
 */

import { count, percent, escapeHtml } from '../format.js';
import { isActive } from '../filters.js';
import { paint, palette } from '../charts.js';

const CANVAS_ID = 'chart-distribution';
const STARS = [5, 4, 3, 2, 1];

export function renderRatings(container, { dashboard, metrics, filters }) {
  const filtered = isActive(filters);
  const ds = dashboard.dataset;
  const published = ds.googlePublished ?? {};
  const captured = ds.googleCaptured ?? {};
  const blended = ds.blended ?? {};

  // The one array behind both the chart and the table.
  const distribution = STARS.map((star) => ({
    star,
    reviews: metrics.ratings.distribution[star] ?? 0,
    share: metrics.totals.reviews
      ? (metrics.ratings.distribution[star] ?? 0) / metrics.totals.reviews
      : null,
  }));

  container.innerHTML = `
    <div class="scroll-x" tabindex="0">
      <table class="figures figures--ruled">
        <caption>Three different populations. Each row states which reviews it covers.</caption>
        <thead>
          <tr>
            <th scope="col">Figure</th>
            <th scope="col">Value</th>
            <th scope="col">Population covered</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Google published score</th>
            <td class="figures__headline">${escapeHtml(String(published.score ?? '—'))}</td>
            <td class="figures__note">
              From ${count(published.reviewCount)} Google reviews, as published by Google.
              <strong>Google only.</strong> No Tripadvisor review contributes to this number.
            </td>
          </tr>
          <tr>
            <th scope="row">Google reviews captured here</th>
            <td>${count(captured.reviewCount)}</td>
            <td class="figures__note">
              ${count(captured.notCaptured)} of Google's ${count(published.reviewCount)}
              are not in this dataset (${percent(captured.notCapturedShare)}).
            </td>
          </tr>
          <tr>
            <th scope="row">This dataset, all sources</th>
            <td class="figures__headline">${dashOr(metrics.ratings.average)}</td>
            <td class="figures__note">
              ${count(metrics.totals.reviews)} reviews${
                filtered ? ' in the current selection' : ''
              } across ${escapeHtml(sourceBreakdown(metrics.ratings.sources))}.
              <strong>This is not the Google score</strong> and does not appear on Google.
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <figure class="chart">
      <figcaption class="chart__caption">
        Star distribution — ${count(metrics.totals.reviews)} reviews${
          filtered ? ' in the current selection' : ', all sources'
        }. Counts, star-only reviews included.
      </figcaption>
      <div class="chart__canvas">
        <canvas id="${CANVAS_ID}" role="img"
          aria-label="${escapeHtml(chartSummary(distribution, metrics.totals.reviews))}"></canvas>
      </div>
      ${distributionTable(distribution, metrics.totals.reviews)}
    </figure>
  `;

  drawDistribution(distribution);
}

function dashOr(value) {
  return value === null || value === undefined ? '—' : String(value);
}

function sourceBreakdown(sources) {
  const entries = Object.entries(sources ?? {});
  if (entries.length === 0) return 'no sources';
  return entries.map(([name, n]) => `${name} ${n}`).join(' and ');
}

/** Short spoken summary for the canvas, since a canvas has no readable content. */
function chartSummary(distribution, total) {
  const parts = distribution.map((d) => `${d.star} star, ${d.reviews}`);
  return `Bar chart of ${total} reviews by star rating: ${parts.join('; ')}.`;
}

/** The accessible representation, from the same array the chart is drawn from. */
function distributionTable(distribution, total) {
  return `
    <details class="chart__data">
      <summary>Show star distribution as a table</summary>
      <div class="scroll-x" tabindex="0">
        <table>
          <caption>Star distribution — the data behind the chart above</caption>
          <thead>
            <tr>
              <th scope="col">Rating</th>
              <th scope="col">Reviews</th>
              <th scope="col">Share of ${count(total)}</th>
            </tr>
          </thead>
          <tbody>
            ${distribution
              .map(
                (d) => `
              <tr>
                <th scope="row">${d.star} star</th>
                <td>${count(d.reviews)}</td>
                <td>${d.share === null ? '—' : percent(d.share)}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td>${count(total)}</td>
              <td>${total ? '100.0%' : '—'}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </details>`;
}

function drawDistribution(distribution) {
  const canvas = document.getElementById(CANVAS_ID);
  const colors = palette();

  paint(canvas, {
    type: 'bar',
    data: {
      labels: distribution.map((d) => `${d.star} star`),
      datasets: [
        {
          data: distribution.map((d) => d.reviews),
          backgroundColor: colors.ink2,
          borderWidth: 0,
          barPercentage: 0.72,
          categoryPercentage: 0.86,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      layout: { padding: { right: 12 } },
      scales: {
        x: {
          beginAtZero: true,
          border: { color: colors.ruleStrong },
          grid: { color: colors.rule, drawTicks: false },
          ticks: { color: colors.ink3, precision: 0 },
        },
        y: {
          border: { color: colors.ruleStrong },
          grid: { display: false },
          ticks: { color: colors.ink2 },
        },
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: (item) => `${item.parsed.x} reviews`,
          },
        },
      },
    },
  });
}
