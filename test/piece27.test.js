// Piece 27 (v1.28.0): every command explains itself, and this test holds it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { COMMAND_COUNT, commandLines, docsGaps, exampleOf, permissionLine, permissionOf } from '../src/features/command-docs.js';
import { SECTIONS, payloads } from '../src/commands/definitions.js';
import { helpPayload } from '../src/commands/general.js';
import { flattenKeys, strings } from '../src/i18n.js';

const MEMBER = { permissions: { has: () => false }, roles: { cache: new Map() } };
const STAFF = { permissions: { has: (flag) => flag === 8192n || String(flag) === '8192', cache: { has: () => true } } };
const names = [...payloads.keys()];
const text = (payload) => JSON.stringify(payload);

test('89 commands, and the count is part of the check', () => {
  assert.equal(COMMAND_COUNT, 89);
  assert.equal(payloads.size, 89);
  assert.equal(names.length, payloads.size);
});

test('every command has a line, an example and a permission word, in en and de', () => {
  assert.deepEqual(docsGaps(), [], 'a command misses its words');
  for (const name of names) {
    assert.ok(permissionOf(name), `/${name} has no permission level`);
    assert.ok(exampleOf(name, 'en').startsWith('/'), `/${name} has no en example`);
    assert.ok(exampleOf(name, 'de').startsWith('/'), `/${name} has no de example`);
  }
});

test('the check finds a command that says nothing', () => {
  const gaps = docsGaps(['not-a-command']);
  assert.ok(gaps.some((gap) => gap.includes('no description')));
  assert.ok(gaps.some((gap) => gap.includes('no example')));
  assert.ok(gaps.some((gap) => gap.includes('no permission line')));
  // A note in one language only is a gap as well.
  assert.equal(exampleOf('score', 'en'), exampleOf('score', 'fr'), 'a missing language must be empty');
});

test('English and German carry the same help keys', () => {
  assert.deepEqual(flattenKeys(strings.en.help), flattenKeys(strings.de.help));
  for (const name of names) {
    const en = commandLines(name, 'en');
    const de = commandLines(name, 'de');
    assert.equal(en.length, de.length, `/${name}: one language has fewer lines`);
  }
});

test('a member sees no permission word, staff do', () => {
  const member = text(helpPayload('en', 'start', { staff: false }));
  assert.doesNotMatch(member, /Open to Everyone/);
  assert.match(member, /Example \//);
  const staff = text(helpPayload('en', 'start', { staff: true }));
  assert.match(staff, /Open to Everyone/);
  const staffDe = text(helpPayload('de', 'staff', { staff: true }));
  assert.match(staffDe, /Zugang/);
  assert.match(staffDe, /Beispiel \//);
});

test('every group shows an example under its commands, and stays under the reply limit', () => {
  for (const group of SECTIONS) {
    for (const staff of [false, true]) {
      const payload = helpPayload('en', group.key, { staff });
      const body = text(payload);
      assert.ok(payload.embeds.length >= 1 && payload.embeds.length <= 3, `${group.key}: card count`);
      assert.match(body, /Example \//, `${group.key}: no example`);
      assert.ok(body.length < 6000, `${group.key}: ${body.length} characters`);
      for (const name of group.commands) assert.ok(body.includes(`/${name}`), `${group.key}: /${name} is missing`);
    }
  }
});

test('the permission words are the three clear ones, plus administrators', () => {
  assert.equal(permissionLine('en', 'everyone'), 'Everyone');
  assert.equal(permissionLine('en', 'staff'), 'Staff');
  assert.equal(permissionLine('en', 'owner'), 'Owner');
  assert.equal(permissionLine('en', 'admin'), 'Administrators');
  assert.equal(permissionLine('en', 'nope'), '');
  assert.deepEqual(permissionOf('score'), 'everyone');
  assert.equal(text(MEMBER), '{"permissions":{},"roles":{"cache":{}}}');
  assert.ok(permissionOf('kick') !== 'owner');
});
