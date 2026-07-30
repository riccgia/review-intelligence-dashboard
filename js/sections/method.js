/**
 * Section 11 — Method and limitations.
 *
 * A pure render function: it receives data and a container and writes markup. It does
 * not fetch, does not read shared state, and returns nothing.
 *
 * This section exists before any figure does. Every limitation the build knows about is
 * stated here in full rather than compressed into a footnote.
 */

import { count, percent, escapeHtml } from '../format.js';

const list = (items) => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

export function renderMethod(container, dashboard) {
  const { method, dataset } = dashboard;
  const lowConfidence = method.derivedFlags?.low_confidence;
  const redaction = method.redaction ?? {};

  container.innerHTML = `
    <p class="report-section__lead">${escapeHtml(method.semanticCoverageNote ?? '')}</p>

    <div class="method__block">
      <h3>Classification</h3>
      <p class="note">${escapeHtml(method.classificationMethod ?? '')}</p>
      <table class="figures">
        <caption>Classifier and coverage</caption>
        <tbody>
          <tr>
            <th scope="row">Classifier version</th>
            <td>${escapeHtml(method.classificationVersion ?? '—')}</td>
          </tr>
          <tr>
            <th scope="row">Reviews classified semantically</th>
            <td>${count(dataset.writtenReviews)}</td>
          </tr>
          <tr>
            <th scope="row">Star-only reviews</th>
            <td>${count(dataset.starOnlyReviews)}</td>
          </tr>
          <tr>
            <th scope="row">Semantic coverage</th>
            <td>${percent(dataset.semanticCoverage)}</td>
          </tr>
        </tbody>
      </table>
      <p class="note note--quiet">${escapeHtml(dataset.methodologyNote ?? '')}</p>
    </div>

    <div class="method__block">
      <h3>Limitations</h3>
      <ul class="method__list">${list(method.limitations ?? [])}</ul>
      <p class="note"><strong>Validation status.</strong> ${escapeHtml(method.recommendedValidation ?? '')}</p>
    </div>

    ${
      lowConfidence
        ? `<div class="method__block">
            <h3>Low-confidence classifications</h3>
            <p class="note">${escapeHtml(lowConfidence.rule)}</p>
            <table class="figures">
              <caption>Derived flag: low confidence</caption>
              <tbody>
                <tr><th scope="row">Threshold</th><td>${escapeHtml(String(lowConfidence.threshold))}</td></tr>
                <tr><th scope="row">Reviews flagged</th><td>${count(lowConfidence.count)}</td></tr>
              </tbody>
            </table>
            <p class="note note--quiet">${escapeHtml(lowConfidence.excludes)}</p>
            <p class="note note--quiet">${escapeHtml(lowConfidence.usage)}</p>
          </div>`
        : ''
    }

    ${
      method.omittedFeatures?.rating_text_mismatch
        ? `<div class="method__block">
            <h3>Not measured</h3>
            <p class="note">${escapeHtml(method.omittedFeatures.rating_text_mismatch)}</p>
          </div>`
        : ''
    }

    <div class="method__block">
      <h3>Privacy and redaction</h3>
      <p class="note">${escapeHtml(redaction.statement ?? '')}</p>
      <ul class="method__list">${list(redaction.rules ?? [])}</ul>
      <p class="note"><strong>Verifiability.</strong> ${escapeHtml(redaction.verificationNote ?? '')}</p>
    </div>

    <div class="method__block">
      <h3>Withheld from this report</h3>
      <p class="note">
        The following are present in the source data and deliberately excluded here. They
        are listed so the omissions are disclosed rather than silent.
      </p>
      <ul class="method__list">${list(method.excludedFromPublicBuild ?? [])}</ul>
    </div>
  `;
}
