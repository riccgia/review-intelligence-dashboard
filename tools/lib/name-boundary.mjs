/**
 * Whole-token name matching for the public-build verifier.
 *
 * This module exists because the verifier previously matched identified names with a
 * plain `String.prototype.includes`, which reports a hit whenever a name occurs inside a
 * longer word — the way a placeholder name like "Erin" sits inside "catering". A privacy
 * gate that fails on ordinary English is a gate that gets muted, so precision here
 * protects the check itself. Real examples are not quoted anywhere in this repository:
 * the whole-repo sweep would correctly fail on them.
 *
 * It deliberately reuses only the *boundary principle* from lib/redact.mjs, not its
 * matching strategy. redact.mjs expands each name into Unicode-confusable character
 * classes; the verifier instead strips text to NFKD, removes combining marks and
 * case-folds, then matches plain letters. Keeping the two strategies independent is the
 * point: a blind spot in one cannot hide a leak from the other. Only the lookaround
 * technique is shared, because ASCII `\b` is wrong for both of them.
 *
 * Matching is whole-token, never substring, and it is never softened by a stopword list.
 */

/**
 * Unicode word character, matching lib/redact.mjs.
 *
 * `\b` cannot be used. Without the `u` flag it is ASCII-only, so it reports a boundary
 * between an ASCII letter and a Sinhala or Tamil one — which is exactly the adjacency a
 * review corpus in Sri Lanka produces. Lookarounds built from `\p{L}` do not have that
 * blind spot.
 *
 * The underscore is retained for parity with redact.mjs even though flattenForMatch
 * normalises underscores to spaces before matching. If that normalisation is ever
 * relaxed, the boundary class is already correct.
 */
export const WORD_CHAR = '[\\p{L}\\p{N}_]';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Aggressive normalisation for both haystack and needle: NFKD, strip combining marks,
 * fold the dotted/dotless Turkish i, case-fold, and collapse whitespace.
 *
 * Underscores become spaces so that a published "firstname_surname" handle is two tokens
 * and is caught. A separator is not a stopword: this widens what the sweep detects, it
 * never excuses a match.
 */
export function flattenForMatch(s) {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[İı]/g, 'i')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ');
}

/** Wrap an already-escaped pattern source in Unicode-aware token boundaries. */
function bounded(source) {
  return new RegExp(`(?<!${WORD_CHAR})${source}(?!${WORD_CHAR})`, 'u');
}

/**
 * Matcher for one identified name form, which may be several words ("Carol Smythe").
 *
 * Interior whitespace matches any run of whitespace, so a name broken across a line in
 * published JSON still matches. A trailing possessive is caught for free: the apostrophe
 * in a possessive is not a word character, so the boundary after the name still holds.
 */
export function nameMatcher(name) {
  const parts = flattenForMatch(name).split(' ').filter(Boolean).map(escapeRe);
  if (parts.length === 0) return null;
  return bounded(parts.join('\\s+'));
}

/** Matcher for a single reviewer display-name token. */
export function tokenMatcher(token) {
  const flat = flattenForMatch(token).replace(/\s+/g, '');
  if (!flat) return null;
  return bounded(escapeRe(flat));
}
