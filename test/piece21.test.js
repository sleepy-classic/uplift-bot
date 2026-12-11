// Piece 21 (v1.22.0): the Sunday guard and a quiet week that still posts.
import test from 'node:test';
import assert from 'node:assert/strict';

import { isWeeklyTime, runWeeklyCheck, weeklyDayKey, weeklyNow } from '../src/features/weekly-report.js';
import { weeklyNumbers } from '../src/features/weekly-numbers.js';
import { weeklyPayload } from '../src/features/weekly-card.js';

function fakeStore() {
  const data = {};
  return {
    meta: () => data,
    setMeta: (guildId, key, value) => {
      data[key] = value;
    },
    save: () => {},
    language: () => 'en',
    tickets: () => ({ opened: 0, closed: 0, answerWeek: [] }),
    ideas: () => [],
    votes: () => ({}),
    data,
  };
}

function fakeGuild() {
  const sent = [];
  const channel = { name: 'staff-notes', type: 0, send: async (payload) => sent.push(payload) };
  return { id: 'g1', sent, channels: { cache: new Map([['c1', channel]]) } };
}

// 13 December 2026 is a Sunday. Berlin is UTC+1 in December.
const SUNDAY_EARLY = Date.UTC(2026, 11, 13, 14, 0); // 15:00 Berlin
const SUNDAY = Date.UTC(2026, 11, 13, 17, 1); // 18:01 Berlin
const SUNDAY_LATE = Date.UTC(2026, 11, 13, 20, 30); // 21:30 Berlin, after a restart
const MONDAY = Date.UTC(2026, 11, 14, 17, 1);

test('the guard reads Berlin time and holds on Sunday from 18:00', () => {
  assert.equal(weeklyDayKey(SUNDAY), '2026-12-13');
  assert.equal(isWeeklyTime(SUNDAY_EARLY), false);
  assert.equal(isWeeklyTime(SUNDAY), true);
  assert.equal(isWeeklyTime(SUNDAY_LATE), true);
  assert.equal(isWeeklyTime(MONDAY), false, 'another day must not post');
});

test('two boots on one Sunday send one card, also after a restart', async () => {
  const store = fakeStore();
  const guild = fakeGuild();
  assert.equal(await runWeeklyCheck({ store, guild, now: () => SUNDAY_EARLY }), null, 'too early');
  assert.equal(await runWeeklyCheck({ store, guild, now: () => SUNDAY }), '2026-12-13');
  assert.equal(await runWeeklyCheck({ store, guild, now: () => SUNDAY_LATE }), null, 'a restart must not post twice');
  assert.equal(guild.sent.length, 1);
  assert.equal(store.data['weekly.day'], '2026-12-13');
});

test('a restart that missed the hour still posts the card once', async () => {
  const store = fakeStore();
  const guild = fakeGuild();
  assert.equal(await runWeeklyCheck({ store, guild, now: () => SUNDAY_LATE }), '2026-12-13');
  assert.equal(await runWeeklyCheck({ store, guild, now: () => SUNDAY_LATE + 600_000 }), null);
  assert.equal(guild.sent.length, 1);
});

test('a quiet week still posts, with dashes and the honest line', () => {
  const numbers = weeklyNumbers({ store: fakeStore(), guildId: 'g1', at: SUNDAY });
  assert.equal(numbers.advice.key, 'notEnough');
  const text = JSON.stringify(weeklyPayload('en', numbers));
  assert.match(text, /Not enough this week to pick one/, 'the honest line is missing');
  assert.match(text, /-/, 'a missing number must print a dash');
  assert.ok(!/fake|guess/.test(text));
});

test('staff can post the card at once, never twice', async () => {
  const store = fakeStore();
  const guild = fakeGuild();
  const first = await weeklyNow(guild, { store, at: MONDAY });
  assert.equal(first.ok, true);
  const second = await weeklyNow(guild, { store, at: MONDAY });
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'posted');
  assert.equal(guild.sent.length, 1);
});
