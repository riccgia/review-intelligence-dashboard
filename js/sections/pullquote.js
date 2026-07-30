/**
 * Pull quote — one shared template, used sparingly.
 *
 * The excerpt is a published, already-redacted evidence sentence chosen by the offline
 * classifier. Nothing here reads, matches or interprets review text; the caller passes a
 * record it has already selected, and this function only sets it.
 *
 * Attribution is rating, month and source. There is no reviewer name, no staff name, no
 * source link and none is implied — the build withholds all four, and a quote that looked
 * attributable would misrepresent what can be verified.
 *
 * The text sits directly inside the <blockquote> with no wrapper element, so the escaping
 * check in the section suites can see that nothing unescaped survives inside a quote.
 */

import { escapeHtml, monthYear } from '../format.js';

/**
 * @param {{evidence: string, rating: number, publishedAt: string, source: string}} quote
 * @param {'positive'|'negative'} tone  matches the classifier's own label for the excerpt
 */
export function pullQuote(quote, tone) {
  if (!quote?.evidence) return '';

  // Authored theme examples carry no source field; selected records do. A missing part is
  // dropped rather than printed empty.
  const attribution = [
    Number.isFinite(quote.rating) ? `${quote.rating} star` : null,
    quote.publishedAt ? monthYear(quote.publishedAt) : null,
    quote.source ?? null,
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  return `
    <figure class="pullquote pullquote--${escapeHtml(tone)}">
      <blockquote class="pullquote__text">${escapeHtml(quote.evidence)}</blockquote>
      <figcaption class="pullquote__meta">
        <span class="pullquote__source">${attribution}</span>
        · classified ${escapeHtml(tone)} · lightly redacted for privacy
      </figcaption>
    </figure>`;
}
