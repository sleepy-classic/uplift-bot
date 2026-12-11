// Piece 22 (v1.28.0): the top idea, the room average and both languages.
import test from 'node:test';
import assert from 'node:assert/strict';

import { pickAdvice, topIdea, weeklyNumbers } from '../src/features/weekly-numbers.js';
import { weeklyPayload } from '../src/features/weekly-card.js';
import { saveCheck } from '../src/features/room-store.js';
import { payloads, VERSION } from '../src/commands/definitions.js';
import { flattenKeys, strings } from '../src/i18n/index.js';

const GUILD = 'g1';
const SUNDAY = Date.UTC(2026, 11, 13, 17, 1);

function fakeStore({ ideas = [], votes = {}, tickets = {} } = {}) {
  const data = {};
  return {
    meta: () => data,
    setMeta: (guildId, key, value) => {
      data[key] = value;
    },
    save: () => {},
    language: () => 'en',
    tickets: () => ({ opened: 0, closed: 0, answerWeek: [], ...tickets }),
    ideas: () => ideas,
    votes: () => votes,
    data,
  };
}

test('v1.28.0, 87 commands and one more option on /digest', () => {
  assert.equal(VERSION, '1.28.0');
  assert.equal(payloads.size, 87);
  const options = (payloads.get('digest').options ?? []).map((option) => option.name);
  assert.ok(options.includes('weekly'), '/digest has no weekly option');
  assert.ok(options.includes('post'), '/digest lost its post option');
});

test('the best idea wins only when it clearly leads', () => {
  const ideas = [
    { id: 1, text: 'Dark wall', by: 'u1', at: SUNDAY },
    { id: 2, text: 'More styles', by: 'u2', at: SUNDAY },
  ];
  const clear = fakeStore({ ideas, votes: { 'suggest:1': { up: ['a', 'b'] }, 'suggest:2': { up: ['c'] } } });
  assert.equal(topIdea(clear, GUILD, SUNDAY).id, 1);

  const tie = fakeStore({ ideas, votes: { 'suggest:1': { up: ['a'] }, 'suggest:2': { up: ['b'] } } });
  assert.equal(tie && topIdea(tie, GUILD, SUNDAY), null, 'a tie is no winner');

  const none = fakeStore({ ideas, votes: {} });
  assert.equal(none && topIdea(none, GUILD, SUNDAY), null, 'no votes, no winner');
});

test('the room numbers are real: a count and an average score', () => {
  const store = fakeStore();
  saveCheck({ store, guildId: GUILD, url: 'https://a.example', score: 80, at: SUNDAY });
  saveCheck({ store, guildId: GUILD, url: 'https://b.example', score: 60, at: SUNDAY });
  const numbers = weeklyNumbers({ store, guildId: GUILD, at: SUNDAY });
  assert.equal(numbers.room.checks, 2);
  assert.equal(numbers.room.average, 70);
});

test('the closing line is the widest measured gap, never a guess', () => {
  const base = {
    tickets: { opened: 0, closed: 0, open: 0, slowestMs: null },
    answers: { count: 10, yes: 5, share: 0.5, topics: [{ topic: 'price', count: 2 }] },
    room: { checks: 4, average: 95 },
    ideas: { count: 1, top: null },
  };
  assert.deepEqual(pickAdvice(base), { key: 'answers', values: { topic: 'price' } });
  const slow = { ...base, answers: { count: 1, yes: 1, share: 1, topics: [] }, tickets: { ...base.tickets, slowestMs: 30 * 3_600_000 } };
  assert.equal(pickAdvice(slow).key, 'slow');
  const ok = { ...base, answers: { count: 4, yes: 4, share: 1, topics: [] } };
  assert.equal(pickAdvice(ok).key, 'notEnough');
});

test('English and German carry the same keys, and both show the card', () => {
  assert.deepEqual(flattenKeys(strings.en), flattenKeys(strings.de));
  const numbers = weeklyNumbers({ store: fakeStore(), guildId: GUILD, at: SUNDAY });
  for (const lang of ['en', 'de']) {
    const payload = weeklyPayload(lang, numbers);
    assert.ok(payload.components?.length > 0, `${lang}: no container`);
    assert.match(JSON.stringify(payload), /v1\.28\.0/, `${lang}: no version`);
  }
});
