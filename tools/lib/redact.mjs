/**
 * Redaction for the public build.
 *
 * Three independent concerns, applied in this order to every published string:
 *   1. Identified individuals (staff, owner)  -> neutral role, or deletion when a
 *                                                role word already sits beside the name
 *   2. Reviewer names inside owner responses  -> "guest" / "our guest"
 *   3. Contact details (email addresses)      -> "[contact detail removed]"
 *
 * Original text is never modified in place; canonical files are read-only.
 * Every substitution is recorded so the build can emit a private audit log.
 */

const ROLE_PATTERNS = [
  { role: 'lifeguard', re: /life\s?g(?:ua|au|a)rds?|lifeg(?:ua|au|a)rds?/i },
  { role: 'manager', re: /\bmanagers?\b/i },
  { role: 'receptionist', re: /\breception(?:ist)?\b|\bfront\s+desk\b/i },
  { role: 'security officer', re: /\bsecurity\s+officer\b/i },
  { role: 'host', re: /\bhosts?\b/i },
  { role: 'chef', re: /\bchefs?\b|\bcooks?\b/i },
  { role: 'pool attendant', re: /\bpool\s+atten(?:der|dant)s?\b/i },
  { role: 'housekeeping', re: /\bhouse\s?keep(?:ing|er)s?\b/i },
];

// Unicode look-alikes that a plain /i/ regex will not fold. This corpus contains a
// name beginning with U+0130 (dotted capital I), which does NOT match its ASCII
// counterpart under JavaScript simple case folding, so every letter is expanded
// into a confusable class.
const CONFUSABLES = {
  a: 'aàáâãäåāăą',
  c: 'cçćĉċč',
  e: 'eèéêëēĕėęě',
  i: 'iıíìîïĩīĭįİ',
  n: 'nñńņňŋ',
  o: 'oòóôõöøōŏő',
  s: 'sśŝşš',
  u: 'uùúûüũūŭůűų',
  y: 'yýÿŷ',
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Unicode word character, for boundary lookarounds that work on non-ASCII letters. */
const WORD_CHAR = '[\\p{L}\\p{N}_]';

/** Expand a literal name into a diacritic- and case-tolerant pattern source. */
function nameToPatternSource(name) {
  return [...name]
    .map((ch) => {
      if (ch === ' ') return '\\s+';
      const lower = ch.toLowerCase();
      const variants = CONFUSABLES[lower];
      if (!variants) return escapeRe(ch);
      const set = new Set([...variants, ...variants.toUpperCase()]);
      return `[${escapeRe([...set].join(''))}]`;
    })
    .join('');
}

/**
 * Build the matcher set once. Names are sorted longest-first so a full name is
 * consumed before a bare surname, and a longer name before one that is its prefix.
 */
export function createRedactor(config) {
  const entries = [];
  for (const person of config.individuals) {
    for (const name of person.names) {
      entries.push({ name, role: person.role });
    }
  }
  entries.sort((a, b) => b.name.length - a.name.length);

  // Longest-first so "Mrs" is tried before "Mr", and \s* not \s+ so the honorific is
  // still consumed when the source has no space ("Mr.Firstname Surname").
  const sortedBefore = [...config.honorificsBefore].sort((a, b) => b.length - a.length);
  const before = `(?:\\b(?:${sortedBefore.map(escapeRe).join('|')})\\.?\\s*)?`;
  const after = `(?:\\s+(?:${config.honorificsAfter.map(escapeRe).join('|')})\\b)?`;

  const matchers = entries.map(({ name, role }) => ({
    name,
    role,
    // Captures any honorific so "Mr. Firstname" and "Firstname anna" are removed whole.
    // The 'i' flag is essential: nameToPatternSource only builds character classes
    // for letters with known confusables, so letters like 't' or 'M' would otherwise
    // be matched case-sensitively and all-caps or all-lowercase forms would escape.
    // Unicode-aware boundaries stop a name matching inside a longer token, which would
    // otherwise shred an email local-part containing a name into fragments.
    // \b cannot be used here: without the 'u' flag it is ASCII-only, so it reports no
    // boundary before a name starting with U+0130, which would then escape entirely.
    re: new RegExp(
      `(?<!${WORD_CHAR})${before}${nameToPatternSource(name)}${after}(?:'s|’s)?(?!${WORD_CHAR})`,
      'giu',
    ),
  }));

  return { matchers, stopwords: new Set(config.reviewerNameStopwords.map((w) => w.toLowerCase())) };
}

/** Role mentioned anywhere in the string, used for rule (b). */
function rolesIn(text) {
  return ROLE_PATTERNS.filter((r) => r.re.test(text)).map((r) => r.role);
}

/** Sentence containing an offset, used to avoid "the host is a great host". */
function sentenceAround(text, index) {
  const start = Math.max(
    text.lastIndexOf('.', index),
    text.lastIndexOf('!', index),
    text.lastIndexOf('?', index),
    text.lastIndexOf('\n', index),
  );
  let end = text.length;
  for (const p of ['.', '!', '?', '\n']) {
    const i = text.indexOf(p, index);
    if (i !== -1 && i < end) end = i;
  }
  return text.slice(start + 1, end);
}

/** Is a role word immediately adjacent to the match? Then drop the name entirely. */
function adjacentRole(text, start, end) {
  const pre = text.slice(Math.max(0, start - 26), start);
  const post = text.slice(end, Math.min(text.length, end + 26));
  for (const { role, re } of ROLE_PATTERNS) {
    const preRe = new RegExp(`(?:${re.source})[\\s,\\-–—]*$`, 'i');
    // Allows a determiner and/or a seniority qualifier between the name and the role,
    // so "Firstname Surname, General Manager" and "Firstname our host" both count.
    const postRe = new RegExp(
      `^[\\s,\\-–—]*(?:the|our|a)?\\s*(?:general|assistant|senior|duty|head)?\\s*(?:${re.source})`,
      'i',
    );
    if (preRe.test(pre)) return { role, side: 'before' };
    if (postRe.test(post)) return { role, side: 'after' };
  }
  return null;
}

const startsSentence = (text, index) => !/[A-Za-z0-9,;:]\s*$/.test(text.slice(Math.max(0, index - 3), index));
const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Sentinel standing in for a removed name until punctuation is repaired. */
const DELETION_MARK = '\u0000';

/**
 * Repair the text around each removed name.
 *
 * "definitely NAME, the lifeguard" -> the appositive comma is now dangling,
 * so it is removed with the name. "NAME the manager was helpful" leaves "the" at a
 * sentence start, so the following word is capitalised. Capitalisation is applied
 * ONLY where a name was removed — this corpus is full of naturally lowercase
 * sentence starts ("pools are clean.bathrooms also clean") that must not be rewritten.
 */
function resolveDeletions(text) {
  if (!text.includes(DELETION_MARK)) return text;
  let t = text;

  // Name removed, then an appositive comma: drop the comma too.
  t = t.replace(new RegExp(`${DELETION_MARK}\\s*,\\s*`, 'g'), ' ');

  // Remaining sentinels collapse to a single space, capitalising the next word when
  // the removal left it at the start of a sentence.
  // Note the doubled backslashes: inside a template literal `\s` would collapse to a
  // literal "s", turning the class into [sS] instead of "any character".
  t = t.replace(new RegExp(`([\\s\\S]?)\\s*${DELETION_MARK}\\s*(\\p{L})?`, 'gu'), (_m, prev = '', next = '') => {
    const atSentenceStart = prev === '' || /[.!?\n]/.test(prev);
    const head = atSentenceStart && next ? next.toUpperCase() : next;
    const gap = prev && !/[\s([]/.test(prev) ? ' ' : '';
    return `${prev}${gap}${head}`;
  });

  return t.replace(new RegExp(DELETION_MARK, 'g'), '');
}

/**
 * Redact identified individuals from one string.
 * Returns { text, events } — events feed the private audit log.
 */
export function redactIndividuals(input, redactor) {
  if (!input) return { text: input, events: [] };
  let text = input;
  const events = [];
  const contextRoles = rolesIn(input);

  for (const { name, role, re } of redactor.matchers) {
    re.lastIndex = 0;
    // replace() with a callback keeps every offset relative to the string being
    // scanned, so no manual cursor arithmetic is needed and no match is skipped.
    text = text.replace(re, (matched, offset, whole) => {
      const end = offset + matched.length;
      const possessive = /['’]s$/.test(matched);

      const adjacent = adjacentRole(whole, offset, end);
      let replacement;
      let rule;

      if (adjacent) {
        // (a) A role word already sits beside the name: remove the name, keep the role.
        // A sentinel marks the deletion so punctuation and capitalisation can be
        // repaired afterwards without guessing which commas were appositives.
        replacement = DELETION_MARK;
        rule = `delete:role-adjacent-${adjacent.side}`;
      } else {
        const sentenceRoles = rolesIn(sentenceAround(whole, offset));
        // (b) Role known from elsewhere in the text but not this sentence -> name it.
        // (c) Otherwise stay fully generic.
        const usable = [role, ...contextRoles].find((r) => r && !sentenceRoles.includes(r));
        replacement = usable ? `the ${usable}` : 'a staff member';
        rule = usable ? `replace:role-${usable}` : 'replace:generic';
      }

      if (replacement !== DELETION_MARK) {
        // The source already supplies a determiner in "the NAME" / "a NAME", so
        // the replacement must drop its own or the text reads "the a staff member".
        if (/(?:^|\s)(?:the|a|an)\s+$/i.test(whole.slice(Math.max(0, offset - 5), offset))) {
          replacement = replacement.replace(/^(?:a|the)\s+/i, '');
        }
        if (possessive) replacement += "'s";
        if (startsSentence(whole, offset)) replacement = capitalise(replacement);
      }

      events.push({ name, matched, rule, replacement: replacement === DELETION_MARK ? '' : replacement });
      return replacement;
    });
  }

  // Only tidy when something was actually replaced. Tidying unconditionally would
  // cosmetically rewrite the 1000+ strings that need no redaction at all.
  return { text: events.length ? tidy(text) : text, events };
}

/**
 * Collapse "a staff member, a staff member, and a staff member" produced by a
 * praise list into a single honest phrase, and repair punctuation left by deletions.
 */
function tidy(text) {
  let t = resolveDeletions(text);
  t = t.replace(
    /\ba staff member(?:\s*,\s*a staff member)+(?:\s*,?\s*(?:and|&)\s*a staff member)?/gi,
    'several staff members',
  );
  t = t.replace(/\ba staff member\s*(?:,?\s*(?:and|&)\s*)a staff member\b/gi, 'several staff members');
  t = t.replace(/[ \t]{2,}/g, ' ');
  t = t.replace(/\s+([,.;:!?])/g, '$1');
  t = t.replace(/([,;:])\s*([,.;:])/g, '$2');
  t = t.replace(/,\s*\./g, '.');
  t = t.replace(/\(\s*\)/g, '');
  return t.trim();
}

/**
 * Redact the reviewer's own name from that review's owner response.
 * Driven by the canonical displayName for that exact record, so it is precise
 * rather than guessed — this is why stripping the reviewer field alone is not enough.
 */
export function redactReviewerName(input, displayName, redactor) {
  if (!input || !displayName) return { text: input, events: [] };
  const events = [];
  let text = input;

  const tokens = displayName
    .split(/[\s._\-]+/)
    .map((t) => t.replace(/[^\p{L}]/gu, ''))
    .filter((t) => t.length >= 4 && !redactor.stopwords.has(t.toLowerCase()));

  for (const token of tokens) {
    const re = new RegExp(`${nameToPatternSource(token)}(?:'s|’s)?`, 'g');
    text = text.replace(re, (matched, offset, whole) => {
      const pre = whole.slice(Math.max(0, offset - 12), offset);
      const isGreeting = /\b(?:Dear|Hi|Hello|Hey)\s+$/i.test(pre);
      const replacement = isGreeting ? 'guest' : 'our guest';
      events.push({ token, matched, rule: isGreeting ? 'reviewer:greeting' : 'reviewer:inline', replacement });
      return replacement;
    });
  }

  if (!events.length) return { text: input, events };
  // "thank you, our guest!" reads better without the trailing address.
  text = text.replace(/,\s*our guest([!.])/gi, '$1');
  return { text: tidy(text), events };
}

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/g;

export function redactContactDetails(input) {
  if (!input) return { text: input, events: [] };
  const events = [];
  const text = input.replace(EMAIL_RE, (matched) => {
    events.push({ matched, rule: 'contact:email', replacement: '[contact detail removed]' });
    return '[contact detail removed]';
  });
  return { text: events.length ? tidy(text) : input, events };
}

/**
 * Full pipeline for one published string.
 *
 * Contact details are removed FIRST. An email local-part such as "firstnamesurname10"
 * contains a name, so running name redaction first would rewrite the address into
 * fragments that the email pattern no longer recognises, leaking the remainder.
 */
export function redactString(input, { redactor, displayName = null }) {
  const events = [];
  let text = input;
  for (const step of [
    () => redactContactDetails(text),
    () => redactIndividuals(text, redactor),
    () => (displayName ? redactReviewerName(text, displayName, redactor) : { text, events: [] }),
  ]) {
    const result = step();
    text = result.text;
    events.push(...result.events);
  }
  return { text, events, changed: text !== input };
}
