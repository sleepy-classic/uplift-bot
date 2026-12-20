// Piece 24 (v1.28.0): a PR with no version, and the quiet card for #roadmap.
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildingSignature, postBuildingCard } from '../src/features/roadmap-post.js';
import { roadmapLine } from '../src/features/roadmap-card.js';
import { payloads } from '../src/commands/definitions.js';
import { flattenKeys, strings } from '../src/i18n/index.js';

const AT = Date.UTC(2026, 11, 11, 12);

function fakeStore() {
  const data = {};
  return {
    meta: () => data,
    setMeta: (guildId, key, value) => {
      data[key] = value;
    },
    data,
  };
}

function fakeGuild() {
  const sent = [];
  const channel = { name: 'roadmap', type: 0, send: async (payload) => sent.push(payload) };
  return { id: 'g1', sent, channels: { cache: new Map([['c1', channel]]) } };
}

function cache(pulls) {
  return { at: AT, issues: [], pulls };
}

test('/admin announce has the roadmap option, and the count stays 74', () => {
  assert.equal(payloads.size, 74);
  const announce = payloads.get('admin').options.find((option) => option.name === 'announce');
  const options = (announce?.options ?? []).map((option) => option.name);
  assert.ok(options.includes('roadmap'), '/admin announce has no roadmap option');
  assert.ok(options.includes('text'), '/admin announce lost its text option');
});

test('a pull request with no version in its title shows its label, or nothing', () => {
  assert.equal(roadmapLine({ number: 4, title: 'Fix the wall', labels: [], version: null }), '#4 Fix the wall');
  assert.match(roadmapLine({ number: 5, title: 'Fix the roof', labels: ['bug'], version: null }), /#5 Fix the roof.*bug/);
  assert.match(roadmapLine({ number: 6, title: 'v1.28.0: the wall', labels: [], version: '1.28.0' }), /v1\.28\.0/);
});

test('the quiet card posts nothing when the list has not changed', async () => {
  const store = fakeStore();
  const guild = fakeGuild();
  const list = cache([
    { number: 12, title: 'v1.28.0: the new wall', labels: [], version: '1.28.0' },
    { number: 13, title: 'Fix a small thing', labels: [], version: null },
  ]);

  const first = await postBuildingCard(guild, { store, lang: 'en', cache: list });
  assert.equal(first.posted, true);
  assert.equal(guild.sent.length, 1);

  const second = await postBuildingCard(guild, { store, lang: 'en', cache: list });
  assert.equal(second.posted, false);
  assert.equal(second.reason, 'unchanged');
  assert.equal(guild.sent.length, 1, 'a second card went out');

  const changed = cache([
    { number: 12, title: 'v1.28.0: the new wall', labels: [], version: '1.28.0' },
    { number: 14, title: 'v1.28.0: another thing', labels: [], version: '1.28.0' },
  ]);
  assert.notEqual(buildingSignature(changed), buildingSignature(list));
  const third = await postBuildingCard(guild, { store, lang: 'en', cache: changed });
  assert.equal(third.posted, true);
  assert.equal(guild.sent.length, 2);
});

test('an empty list and a missing room post nothing', async () => {
  const store = fakeStore();
  const guild = fakeGuild();
  const empty = await postBuildingCard(guild, { store, lang: 'en', cache: cache([]) });
  assert.equal(empty.posted, false);
  assert.equal(empty.reason, 'empty');
  const none = await postBuildingCard(guild, { store, lang: 'en', cache: null });
  assert.equal(none.posted, false);
  assert.equal(none.reason, 'noCopy');
  assert.equal(guild.sent.length, 0);
});

test('both languages carry the same keys', () => {
  assert.deepEqual(flattenKeys(strings.en), flattenKeys(strings.de));
});
