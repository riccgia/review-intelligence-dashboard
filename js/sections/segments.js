/**
 * Section 6 — Segments.
 *
 * Travel group, trip type and experience type, as tables rather than charts. Each
 * dimension has at most four values and most reviews carry no value at all, so a chart
 * would give visual weight to a handful of records without adding any comparison a table
 * does not already make.
 *
 * Two disclosures are mandatory here, because this is the sparsest data in the report:
 *
 *   1. Each dimension states its own coverage. Travel group is populated on roughly four
 *      in ten reviews, so a "friends" average is an average of that subset, not of the
 *      dataset. The coverage line says so before any figure is read.
 *   2. Any value with fewer than 20 records has its share suppressed and says why. A
 *      critical share computed on seven reviews moves 14 points per review.
 */

import { count, percent, escapeHtml } from '../format.js';

const MIN_FOR_SHARES = 20;

const DIMENSIONS = [
  {
    key: 'travelGroup',
    label: 'Travel group',
    note: 'Supplied by the reviewer on the source platform.',
  },
  {
    key: 'tripType',
    label: 'Trip type',
    note: 'Supplied by the reviewer on the source platform.',
  },
  {
    key: 'experienceType',
    label: 'Experience type',
    note: 'Inferred from structured review context by the offline classifier, not from review text.',
  },
];

export function renderSegments(container, { metrics }) {
  if (metrics.totals.reviews === 0) {
    container.innerHTML = `<p class="note">No reviews in the current selection, so there are no segments to show.</p>`;
    return;
  }

  const anySuppressed = DIMENSIONS.some((d) =>
    (metrics.segments[d.key] ?? []).some((s) => s.reviewCount < MIN_FOR_SHARES),
  );

  container.innerHTML = `
    <p class="report-section__lead">
      Three segment dimensions. Each is populated on only part of the dataset, so each
      states its own coverage.
    </p>

    ${DIMENSIONS.map((d) => dimensionTable(d, metrics)).join('')}

    ${
      anySuppressed
        ? `<p class="note">
            <strong>Suppressed shares.</strong> Where a segment holds fewer than
            ${MIN_FOR_SHARES} reviews, the critical share is withheld rather than printed.
            On a handful of records a single review moves the figure by several percentage
            points, which would read as a finding rather than as noise.
          </p>`
        : ''
    }
  `;
}

function dimensionTable(dimension, metrics) {
  const rows = metrics.segments[dimension.key] ?? [];
  const coverage = rows.coverage ?? { classified: 0, of: metrics.totals.reviews };
  const unclassified = coverage.of - coverage.classified;

  if (rows.length === 0) {
    return `
      <div class="segment">
        <h3>${escapeHtml(dimension.label)}</h3>
        <p class="note note--quiet">
          No review in the current selection carries a ${escapeHtml(dimension.label.toLowerCase())} value.
        </p>
      </div>`;
  }

  return `
    <div class="segment">
      <h3>${escapeHtml(dimension.label)}</h3>
      <p class="segment__coverage">
        Populated on <strong>${count(coverage.classified)} of ${count(coverage.of)}</strong>
        reviews in the current selection (${percent(coverage.classified / coverage.of)}).
        ${count(unclassified)} carry no value and are excluded from the rows below.
      </p>
      <p class="note note--quiet">${escapeHtml(dimension.note)}</p>
      <div class="scroll-x" tabindex="0">
        <table>
          <caption>
            ${escapeHtml(dimension.label)} — counts and averages over the
            ${count(coverage.classified)} reviews carrying a value
          </caption>
          <thead>
            <tr>
              <th scope="col">${escapeHtml(dimension.label)}</th>
              <th scope="col">Reviews</th>
              <th scope="col">Share of populated</th>
              <th scope="col">Average rating</th>
              <th scope="col">Critical share</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((row) => segmentRow(row, coverage)).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function segmentRow(row, coverage) {
  const small = row.reviewCount < MIN_FOR_SHARES;

  return `
    <tr${small ? ' class="is-low-sample"' : ''}>
      <th scope="row">${escapeHtml(humanise(row.segment))}</th>
      <td>${count(row.reviewCount)}</td>
      <td>${percent(row.reviewCount / coverage.classified)}</td>
      <td>${row.averageRating === null ? '—' : row.averageRating}</td>
      <td>
        ${
          small
            ? `<span class="is-suppressed">Suppressed</span>
               <span class="drivers__denominator">fewer than ${MIN_FOR_SHARES} reviews</span>`
            : percent(row.criticalShare)
        }
      </td>
    </tr>`;
}

/** Segment values arrive as classifier tokens: "overnight_stay" reads as "Overnight stay". */
function humanise(value) {
  const text = String(value).replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
