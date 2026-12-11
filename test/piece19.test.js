// Piece 19 (v1.28.0): a link in #show-your-site is checked by itself.
import test from 'node:test';
import assert from 'node:assert/strict';

import { handleRoomMessage, roomLink, roomWeek, saveCheck, windowOf } from '../src/features/room-check.js';
import { handleRemove, mayRemove } from '../src/features/room-buttons.js';
import { roomAgainSpec, roomFailSpec, roomScoreSpec } from '../src/features/room-cards.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { payloads, VERSION } from '../src/commands/definitions.js';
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

test('v1.28.0 and 86 commands', () => {
  assert.equal(VERSION, '1.28.0');
  assert.equal(payloads.size, 86);
});

test('only an http link counts', () => {
  assert.match(roomLink('look at https://example.com here'), /^https:\/\/example\.com\/?$/);
  assert.equal(roomLink('mailto:me@example.com'), null);
  assert.equal(roomLink('just words'), null);
});

test('a link gives one card, with the score, the fix lines and two buttons', async () => {
  const store = fakeStore();
  const out = await handleRoomMessage(message('look: https://example.com'), { store, score: goodScore, now: NOW });
  assert.equal(out.handled, true);
  assert.equal(out.reason, 'checked');
  assert.equal(out.score, 72);

  const text = JSON.stringify(buildPanelPayload(out.spec, 0, null));
  assert.match(text, /72/, 'the score is missing');
  assert.match(text, /room:audit:/, 'no full audit button');
  assert.match(text, /room:remove:u1/, 'no remove button');
  assert.match(text, /uplift-nro00c|https:\/\//, 'no upgrade link');
  assert.equal(roomWeek({ store, guildId: GUILD, now: NOW }), 1);
});

test('a second link within a day is refused with the last score', async () => {
  const store = fakeStore();
  await handleRoomMessage(message('https://example.com'), { store, score: goodScore, now: NOW });
  let ran = 0;
  const counting = (url) => {
    ran += 1;
    return goodScore(url);
  };
  const second = await handleRoomMessage(message('again https://example.com'), {
    store,
    score: counting,
    now: NOW + 3_600_000,
  });
  assert.equal(second.handled, true);
  assert.equal(second.reason, 'again');
  assert.equal(ran, 0, 'the check must not run again');
  const text = JSON.stringify(buildPanelPayload(roomAgainSpec('en', windowOf({ store, guildId: GUILD, url: 'https://example.com', now: NOW + 3_600_000 })), 0, null));
  assert.match(text, /72/, 'the last score is missing');
  assert.match(text, /hours/, 'the wait is missing');
  assert.equal(roomWeek({ store, guildId: GUILD, now: NOW + 3_600_000 }), 1, 'a refusal does not count');
});

test('the day is over and the check runs again', async () => {
  const store = fakeStore();
  await handleRoomMessage(message('https://example.com'), { store, score: goodScore, now: NOW });
  const later = await handleRoomMessage(message('https://example.com'), {
    store,
    score: goodScore,
    now: NOW + 86_400_000 + 1000,
  });
  assert.equal(later.reason, 'checked');
});

test('a plain message, a bot and a staff member get no answer', async () => {
  const store = fakeStore();
  for (const [text, options] of [
    ['no link in here', {}],
    ['https://example.com', { bot: true }],
    ['https://example.com', { staff: true }],
    ['https://example.com', { name: 'general' }],
  ]) {
    const out = await handleRoomMessage(message(text, options), { store, score: goodScore, now: NOW });
    assert.equal(out.handled, false, `${text} must be ignored`);
  }
  assert.equal(roomWeek({ store, guildId: GUILD, now: NOW }), null);
});
