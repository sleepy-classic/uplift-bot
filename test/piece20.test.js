// Piece 20 (v1.22.0): the honest line, the Remove button and the week count.
import test from 'node:test';
import assert from 'node:assert/strict';

import { handleRoomMessage, roomWeek, saveCheck } from '../src/features/room-check.js';
import { handleRemove, mayRemove } from '../src/features/room-buttons.js';
import { roomFailSpec, roomScoreSpec } from '../src/features/room-cards.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { t } from '../src/i18n.js';

function fakeStore() {
  const data = {};
  return {
    meta: () => data,
    setMeta: (guildId, key, value) => {
      data[key] = value;
    },
    language: () => 'en',
    data,
  };
}

const GUILD = 'g1';
const NOW = Date.UTC(2026, 11, 11, 12);

function message(content, { staff = false, bot = false, name = 'show-your-site' } = {}) {
  return {
    guild: { id: GUILD },
    guildId: GUILD,
    content,
    channel: { name },
    author: { id: 'u1', bot },
    member: { id: 'u1', guild: { ownerId: 'x' }, permissions: { has: () => staff } },
  };
}

const goodScore = (url) => ({
  url,
  finalUrl: url,
  score: 72,
  passed: 7,
  total: 10,
  failing: ['h1', 'imgAlt'],
  results: [{ key: 'h1', pass: false, weight: 20 }],
  data: { h1Count: 0, imagesWithoutAlt: 2 },
});

test('a failed check gives one honest line and no score', async () => {
  const store = fakeStore();
  const out = await handleRoomMessage(message('https://example.com'), {
    store,
    score: async () => ({ error: 'timeout', url: 'https://example.com' }),
    now: NOW,
  });
  assert.equal(out.reason, 'failed');
  assert.equal(out.score, null);
  const text = JSON.stringify(buildPanelPayload(roomFailSpec('en', { error: 'timeout' }), 0, null));
  assert.match(text, /could not read/, 'no honest line');
  assert.ok(!/\/100/.test(text), 'a score that was not measured');
  assert.equal(roomWeek({ store, guildId: GUILD, now: NOW }), null, 'a failed check is not a check');
});

test('the Remove button checks who pressed it', async () => {
  const owner = { id: 'u1', guild: { ownerId: 'x' }, permissions: { has: () => false } };
  const stranger = { id: 'u2', guild: { ownerId: 'x' }, permissions: { has: () => false } };
  const staff = { id: 'u3', guild: { ownerId: 'x' }, permissions: { has: () => true } };
  assert.equal(mayRemove({ interaction: { user: owner, member: owner }, ownerId: 'u1' }), true);
  assert.equal(mayRemove({ interaction: { user: stranger, member: stranger }, ownerId: 'u1' }), false);
  assert.equal(mayRemove({ interaction: { user: staff, member: staff }, ownerId: 'u1' }), true);

  let deleted = 0;
  let answered = null;
  const channel = { delete: async () => (deleted += 1) };
  await handleRemove(
    {
      customId: 'room:remove:u1',
      user: stranger,
      member: stranger,
      channel,
      reply: async (payload) => (answered = payload),
    },
    { lang: 'en' },
  );
  assert.equal(deleted, 0, 'a stranger must not delete the thread');
  assert.match(JSON.stringify(answered), new RegExp(t('en', 'room.onlyOwner').slice(0, 20)));

  await handleRemove(
    { customId: 'room:remove:u1', user: owner, member: owner, channel, reply: async () => {} },
    { lang: 'en' },
  );
  assert.equal(deleted, 1, 'the requester may delete the thread');
});

test('the card keeps the glass look in both languages', () => {
  for (const lang of ['en', 'de']) {
    const spec = roomScoreSpec(lang, goodScore('https://example.com'), { ownerId: 'u1' });
    const payload = buildPanelPayload(spec, 0, null);
    assert.ok(payload.components?.length > 0, `${lang}: no container`);
    assert.match(JSON.stringify(payload), /room:remove:u1/, `${lang}: no remove button`);
  }
});

test('a stored check counts in its own week', () => {
  const store = fakeStore();
  saveCheck({ store, guildId: GUILD, url: 'https://example.com', score: 80, at: NOW });
  assert.equal(roomWeek({ store, guildId: GUILD, now: NOW }), 1);
  assert.equal(roomWeek({ store, guildId: GUILD, now: NOW + 8 * 86_400_000 }), null, 'a later week is quiet');
});
