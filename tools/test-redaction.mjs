#!/usr/bin/env node
/**
 * Unit tests for the redaction rules.
 *
 * These tests use an inline FIXTURE name list with invented placeholder names
 * (Alice, Bob, Carol Smythe, ...). They deliberately do NOT load
 * private/redaction-names.json: this file is committed to a public repository, so it
 * must not contain real names, and a unit test should not depend on private data.
 *
 * The cases mirror the *shapes* found in the real corpus — all-caps names, lowercase
 * names, styled Unicode, a dotted capital I, honorifics with and without a following
 * space, a surname in two spellings, a truncated surname, appositive commas, praise
 * lists, and role words adjacent on either side.
 */

import { createRedactor, redactString } from './lib/redact.mjs';

const FIXTURE = {
  individuals: [
    { names: ['Carol Smythe', 'Carol Smithe', 'Smythe', 'Smithe', 'Smy', 'Carol'], role: 'manager' },
    { names: ['Bob'], role: 'lifeguard' },
    { names: ['Dave'], role: 'housekeeping' },
    { names: ['Alice'], role: null },
    { names: ['Erin'], role: null },
    { names: ['Frank'], role: null },
    { names: ['Grace'], role: null },
    { names: ['Ingrid'], role: null },
  ],
  honorificsBefore: ['Mr', 'Mrs', 'Ms', 'Miss', 'Mister', 'Madam', 'Sir'],
  honorificsAfter: ['anna', 'ayya', 'aiya', 'malli', 'akka', 'uncle', 'aunty', 'maama', 'mama', 'nangi', 'nona'],
  reviewerNameStopwords: ['the', 'cat', 'guide', 'and', 'for', 'with', 'from', 'this', 'that', 'team'],
};

const redactor = createRedactor(FIXTURE);

let pass = 0;
let fail = 0;

/** `expected` may be a string (exact) or a RegExp (shape). */
function t(label, input, expected, displayName = null) {
  const { text } = redactString(input.normalize('NFKC'), { redactor, displayName });
  const ok = expected instanceof RegExp ? expected.test(text) : text === expected;
  if (ok) {
    pass += 1;
    console.log(`  PASS  ${label}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${label}`);
    console.log(`        got      ${JSON.stringify(text)}`);
    console.log(`        expected ${expected instanceof RegExp ? String(expected) : JSON.stringify(expected)}`);
  }
}

console.log('Redaction rules\n' + '='.repeat(64));

console.log('\nRole adjacent -> name removed, role kept');
t('role before name (all caps)', 'The life guard BOB was really good.', 'The life guard was really good.');
t('role before name (misspelled role)', 'The life gaurd Bob was very supportive.', 'The life gaurd was very supportive.');
t('role after name with appositive comma', 'the highlight was definitely BOB, the lifeguard.', 'the highlight was definitely the lifeguard.');
t('role after name, no comma', 'Alice the manager was very helpful.', 'The manager was very helpful.');
t('role after name mid-sentence', 'Great day! Alice our host was very kind.', 'Great day! Our host was very kind.');
t('seniority qualifier between name and role', 'Contact Carol Smythe, General Manager, for details.',
  'Contact General Manager, for details.');

console.log('\nNo adjacent role -> neutral replacement');
t('bare name at sentence start', 'Alice welcomed us well.', 'A staff member welcomed us well.');
t('bare name mid-sentence', 'Great fun and excellent service from Alice', 'Great fun and excellent service from a staff member');
t('role word in same sentence stays generic', 'Alice is a great host and the lunch was nice!', 'A staff member is a great host and the lunch was nice!');
t('role known elsewhere in text is used', 'The life guard was great. Bob helped us in every event.',
  'The life guard was great. The lifeguard helped us in every event.');

console.log('\nHonorifics');
t('Mr. with space', 'Mr. Alice was very helpful.', 'A staff member was very helpful.');
// Carol Smythe carries role "manager" in the fixture, so rule (b) names the role.
// The point of this case is that "Mr." with no following space is still consumed.
t('Mr. without space', 'Superb service Mr.Carol Smithe and the team.', 'Superb service the manager and the team.');
t('Miss lowercase name', 'special thanks for miss grace who was kind', 'special thanks for a staff member who was kind');
t('Sinhala honorific after', 'specially ERIN maama he helped us a lot', 'specially a staff member he helped us a lot');
t('possessive', "Mr. Alice's hospitality was great.", "A staff member's hospitality was great.");

console.log('\nUnicode and case variants');
// U+1D400 U+1D425 are mathematical bold "A" and "l"; NFKC folds them to ASCII. The real
// corpus contains a name written this way, which plain case-folding cannot match.
t('styled Unicode (mathematical alphanumerics)', 'thanks \u{1D400}\u{1D425}ice the manager and the front desk team',
  'thanks the manager and the front desk team');
t('dotted capital I (U+0130)', 'İngrid is a worker with beautiful heart.', 'A staff member is a worker with beautiful heart.');
t('all lowercase name', 'good service from the life guard team, alice and erin, amazing',
  /^good service from the life guard team, (?:a staff member|several staff members).*amazing$/);
t('truncated surname form', 'thanks Carol Smy and the team', 'thanks the manager and the team');

console.log('\nDeterminer already present in the source');
t('the + name', 'amazing customer service from the grace and the team',
  'amazing customer service from the staff member and the team');
t('housekeeping role adjacent', 'and house keeping dave was excellent', 'and house keeping was excellent');

console.log('\nPraise lists collapse');
t('four names in a list', 'A special thank you to Alice, Erin, Frank, and Grace for the care.',
  'A special thank you to several staff members for the care.');
t('two names with ampersand', 'A special thanks to Alice & Erin who provided excellent service.',
  'A special thanks to several staff members who provided excellent service.');

console.log('\nReviewer names in owner responses');
t('greeting', 'Dear Vera, thank you for your kind words!', 'Dear guest, thank you for your kind words!', 'Vera Testcase');
t('inline trailing address removed', 'We are grateful for your kind words, Aiden!', 'We are grateful for your kind words!', 'Aiden Sample');
t('short/stopword tokens untouched', 'Thank you for visiting, The Cat Guide!', 'Thank you for visiting, The Cat Guide!', 'The Cat Guide');

console.log('\nContact details');
t('email removed', 'contact me directly: Carol Smythe General Manager carolsmythe10@example.com',
  /General Manager \[contact detail removed\]$/);
t('name inside an email local-part is not shredded', 'write to alicesmythe10@example.com please',
  'write to [contact detail removed] please');

console.log('\nNon-matches are left byte-identical');
const untouched = 'The pools are very clean and the slides are fast. Food was delicious.';
t('no names present', untouched, untouched);
const shouty = 'Our room was infested with COCKROACHES and spider webs.';
t('all-caps emphasis is not a name', shouty, shouty);
const lowercaseStarts = 'pools are very clean.bathrooms also very clean.';
t('naturally lowercase sentence starts are not rewritten', lowercaseStarts, lowercaseStarts);

console.log(`\n${'='.repeat(64)}\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
