/**
 * Section 1 — Coverage.
 *
 * A pure render function: data in, markup written to the given container.
 *
 * States what the dataset does and does not include before any figure is presented.
 * The Google-specific and all-source rows stay separate so neither can be read as the
 * other, and the written-text row makes the semantic coverage limit explicit up front.
 */

import { count, percent, dateRange, sourceList, escapeHtml } from '../format.js';

export function renderCoverage(container, dashboard) {
  const { dataset } = dashboard;
  const published = dataset.googlePublished ?? {};
  const captured = dataset.googleCaptured ?? {};
  const blended = dataset.blended ?? {};

  container.innerHTML = `
    <p class="report-section__lead">
      This report covers ${count(dataset.totalReviews)} reviews published between
      ${escapeHtml(dateRange(dataset.dateStart, dataset.dateEnd))}.
    </p>
    <div class="scroll-x" tabindex="0">
      <table class="figures">
        <caption>What this dataset contains</caption>
        <tbody>
          <tr>
            <th scope="row">Google rating, as published by Google</th>
            <td>${escapeHtml(String(published.score ?? '—'))} from ${count(published.reviewCount)} reviews</td>
            <td class="figures__note">${escapeHtml(published.note ?? '')}</td>
          </tr>
          <tr>
            <th scope="row">Google reviews captured here</th>
            <td>${count(captured.reviewCount)}</td>
            <td class="figures__note">
              ${count(captured.notCaptured)} not captured (${percent(captured.notCapturedShare)})
            </td>
          </tr>
          <tr>
            <th scope="row">All sources in this dataset</th>
            <td>${count(blended.reviewCount)} reviews</td>
            <td class="figures__note">${escapeHtml(sourceList(blended.sources))}</td>
          </tr>
          <tr>
            <th scope="row">Reviews with written text</th>
            <td>${count(dataset.writtenReviews)}</td>
            <td class="figures__note">
              ${count(dataset.starOnlyReviews)} are star ratings only, with no text to analyse
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="note">
      Theme figures throughout this report cover only the ${count(dataset.writtenReviews)}
      reviews containing written text. Rating figures cover all
      ${count(dataset.totalReviews)}.
    </p>
  `;
}
