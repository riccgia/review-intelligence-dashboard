#!/usr/bin/env node
/**
 * Unit tests for the public-build verifier's name matching.
 *
 * These tests use invented placeholder names (Alice, Bob, Carol Smythe, ...), the same
 * set test-redaction.mjs uses. They deliberately do NOT load
 * private/redaction-names.json, and no real identified name appears anywhere in this
 * file: it is committed to a public repository, and the whole-repo name sweep in
 * verify-public-data.mjs would — correctly — fail on it.
 *
 * Every placeholder below was chosen to sit inside an ordinary English word, because
 * that is the failure being guarded against.
 *
 * Two properties are tested, and both matter:
 *
 *   1. A name must not match inside a longer word. The sweep previously used substring
 *      matching, so a name like "Erin" was reported inside "catering" — turning the
 *      privacy gate red on files containing no name at all.
 *   2. A genuine standalone name must still fail the sweep, loudly. Precision must never
 *      be bought with recall: a false negative here publishes someone's name.
 */

import { nameMatcher, tokenMatcher, flattenForMatch, WORD_CHAR } from './lib/name-boundary.mjs';

let pass = 0;
let fail = 0;

function t(label, actual, expected) {
  const ok = actual === expected;
  if (ok) {
    pass += 1;
    console.log(`  PASS  ${label}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${label}`);
    console.log(`        got      ${JSON.stringify(actual)}`);
    console.log(`        expected ${JSON.stringify(expected)}`);
  }
}

/** Does `name` match anywhere in `text`, the way the sweep asks? */
const hits = (name, text) => {
  const re = nameMatcher(name);
  return re ? re.test(flattenForMatch(text)) : false;
};

const hitsToken = (token, text) => {
  const re = tokenMatcher(token);
  return re ? re.test(flattenForMatch(text)) : false;
};

console.log('Verifier name-boundary matching\n' + '='.repeat(64));

// ---------------------------------------------------------------------------
console.log('\nNames must not match inside a longer word (the reported regression)');
// ---------------------------------------------------------------------------

t('Erin does not match catering', hits('Erin', 'the catering was excellent'), false);
t('Erin does not match steering', hits('Erin', 'steering the boat'), false);
t('Erin does not match offering', hits('Erin', 'the leisure offering'), false);
t('Alice does not match chalice', hits('Alice', 'a silver chalice'), false);
t('Alice does not match malice', hits('Alice', 'no malice intended'), false);
t('Grace does not match disgrace', hits('Grace', 'an absolute disgrace'), false);
t('Frank does not match frankly', hits('Frank', 'frankly it was poor'), false);
t('Frank does not match frankfurter', hits('Frank', 'a frankfurter at the kiosk'), false);
t('Dave does not match Davenport', hits('Dave', 'the Davenport suite'), false);
t('Bob does not match bobbin', hits('Bob', 'a bobbin of thread'), false);
t('Bob does not match bobbing', hits('Bob', 'bobbing in the pool'), false);
t('Carol does not match Carolyn', hits('Carol', 'Carolyn was on shift'), false);

// A short name is the highest-risk case; prove the whole class, not one instance.
t(
  'no short placeholder matches any of a battery of ordinary words',
  ['Erin', 'Alice', 'Bob', 'Dave', 'Frank', 'Grace'].some((n) =>
    ['catering', 'steering', 'chalice', 'malice', 'bobbin', 'davenport', 'frankly', 'disgrace'].some(
      (w) => hits(n, `the ${w} of it`),
    ),
  ),
  false,
);

// ---------------------------------------------------------------------------
console.log('\nGenuine standalone names must still be caught');
// ---------------------------------------------------------------------------

t('bare name', hits('Erin', 'Erin was extremely helpful'), true);
t('name mid-sentence', hits('Erin', 'we were looked after by Erin all week'), true);
t('name at end of string', hits('Erin', 'our thanks to Erin'), true);
t('name as the entire string', hits('Erin', 'Erin'), true);
t('name followed by a full stop', hits('Erin', 'the duty manager is Erin.'), true);
t('name followed by a comma', hits('Erin', 'Erin, the duty manager, helped'), true);
t('name in a possessive', hits('Erin', "Erin's shift"), true);
t('name in a curly possessive', hits('Erin', 'Erin’s shift'), true);
t('name in quotation marks', hits('Erin', 'a staff member called "Erin" assisted'), true);
t('name in parentheses', hits('Erin', 'the duty manager (Erin) assisted'), true);
t('name hyphenated to a surname', hits('Erin', 'Erin-Fernando signed the form'), true);
t('name across a line break', hits('Erin', 'thanks to\nErin for everything'), true);
t('uppercase name', hits('Erin', 'ERIN WAS GREAT'), true);
t('lowercase name', hits('Erin', 'erin was great'), true);
t('name inside a JSON string value', hits('Erin', '{"quote":"Erin helped us"}'), true);
t('name adjacent to a JSON delimiter', hits('Erin', '["Erin","Alice"]'), true);
t('three-letter name still caught standalone', hits('Bob', 'Bob was on duty'), true);

// ---------------------------------------------------------------------------
console.log('\nMulti-word names');
// ---------------------------------------------------------------------------

t('full name matches', hits('Carol Smythe', 'we met Carol Smythe at reception'), true);
t('full name tolerates a line break between parts', hits('Carol Smythe', 'we met Carol\nSmythe there'), true);
t('full name tolerates repeated whitespace', hits('Carol Smythe', 'we met Carol   Smythe there'), true);
t('full name does not match a longer first token', hits('Carol Smythe', 'Carolyn Smythe was not it'), false);
t('full name does not match a longer second token', hits('Carol Smythe', 'Carol Smythers was not it'), false);
t('full name does not match the parts apart', hits('Carol Smythe', 'Carol went and Smythe stayed'), false);

// ---------------------------------------------------------------------------
console.log('\nUnicode boundaries');
// ---------------------------------------------------------------------------

// ASCII \b would report a boundary between a Latin letter and a Sinhala or Tamil one and
// treat the name as standing alone. \p{L} lookarounds do not.
t('name fused to Sinhala script does not match', hits('Erin', 'ශ්‍රීErin'), false);
t('name fused to Tamil script does not match', hits('Erin', 'Erinநன்றி'), false);
t('name separated from Sinhala by a space does match', hits('Erin', 'ශ්‍රී Erin'), true);
t('name fused to Cyrillic does not match', hits('Erin', 'Erinд'), false);
t('name fused to a CJK character does not match', hits('Erin', 'Erin的'), false);
t('name beside a CJK character with a space does match', hits('Erin', 'Erin 的'), true);

// Diacritics are stripped by NFKD on both sides, so an accented spelling still matches.
t('accented spelling matches the plain name', hits('Erin', 'Érin was helpful'), true);
t('accented name form matches plain text', hits('Érin', 'Erin was helpful'), true);
t('dotted capital I folds to i', hits('Ingrid', 'İngrid was helpful'), true);
t('dotless i folds to i', hits('Ingrid', 'Ingrid was helpful'), true);
t('a decomposed diacritic does not create a false boundary', hits('Erin', 'catéring'), false);

// ---------------------------------------------------------------------------
console.log('\nPunctuation and separator boundaries');
// ---------------------------------------------------------------------------

t('underscore is a separator, so a name in a handle is caught', hits('Erin', 'erin_fernando@example.com'), true);
t('name joined by a dot is caught', hits('Erin', 'erin.fernando@example.com'), true);
t('name joined by a slash is caught', hits('Erin', 'staff/Erin/notes'), true);
t('name in a URL path segment is caught', hits('Erin', 'https://example.com/profile/Erin'), true);
t('digits adjacent to a name do not count as a boundary', hits('Erin', 'commit 9erin7 in the log'), false);
t('a name followed by digits does not match', hits('Erin', 'Erin2 is a different token'), false);
t('a name inside an alphanumeric id does not match', hits('Erin', 'build x7erin9z'), false);

// ---------------------------------------------------------------------------
console.log('\nReviewer display-name tokens use the same boundaries');
// ---------------------------------------------------------------------------

t('token does not match inside a longer word', hitsToken('makin', 'making the bed'), false);
t('token does not match inside sharing', hitsToken('harin', 'sharing a room'), false);
t('standalone token is caught', hitsToken('makin', 'Makin was the reviewer'), true);
t('token fused to Sinhala does not match', hitsToken('makin', 'makinශ්‍රී'), false);

// ---------------------------------------------------------------------------
console.log('\nMatcher construction');
// ---------------------------------------------------------------------------

t('word-character class includes letters, numbers and underscore', WORD_CHAR, '[\\p{L}\\p{N}_]');
t('empty name yields no matcher', nameMatcher(''), null);
t('whitespace-only name yields no matcher', nameMatcher('   '), null);
t('empty token yields no matcher', tokenMatcher(''), null);
t('matcher is built with the unicode flag', nameMatcher('Erin').unicode, true);
t(
  'regex metacharacters in a name are escaped rather than interpreted',
  hits('A.B', 'AXB is not a match'),
  false,
);
t('a name containing a dot still matches itself', hits('A.B', 'signed A.B today'), true);

// ---------------------------------------------------------------------------
console.log('\nNormalisation');
// ---------------------------------------------------------------------------

t('underscores become spaces', flattenForMatch('erin_fernando'), 'erin fernando');
t('whitespace collapses', flattenForMatch('Carol   \n Smythe'), 'carol smythe');
t('case folds', flattenForMatch('ERIN'), 'erin');
t('combining marks are stripped', flattenForMatch('Érin'), 'erin');
t('dotted capital I folds', flattenForMatch('İngrid'), 'ingrid');

console.log(`\n${'='.repeat(64)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
