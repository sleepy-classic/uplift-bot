// Piece 40 (v1.28.0): the Monday card, the 87 commands, the FAQ list and
// both languages for every new key.
import test from 'node:test';
import assert from 'node:assert/strict';

import { SECTIONS, payloads, VERSION } from '../src/commands/definitions.js';
import { COMMAND_COUNT } from '../src/features/command-docs.js';
import { strings } from '../src/i18n.js';
import { recapDayKey, isRecapTime, postRecap, runRecapCheck, recapPayload } from '../src/features/recap.js';
import { faqPayload } from '../src/commands/studio.js';
import { clearAnswers, initAnswers, saveFact } from '../src/features/learn.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const staffNames = SECTIONS.find((section) => section.key === 'staff').commands;

test('v1.28.0 has 87 commands and both new ones are in the staff group', () => {
  assert.equal(VERSION, '1.28.0');
  assert.equal(COMMAND_COUNT, 87);
  assert.equal(payloads.size, 87);
  assert.ok(payloads.has('answers'));
  assert.ok(payloads.has('recap'));
  assert.ok(staffNames.includes('answers'));
  assert.ok(staffNames.includes('recap'));
});

test('the Monday card comes once, at 09:00 Berlin', async () => {
  // Monday, 14 December 2026, 08:00 UTC = 09:00 Berlin.
  const monday = Date.UTC(2026, 11, 14, 8, 0, 0);
  assert.equal(recapDayKey(monday), '2026-12-14');
  assert.equal(isRecapTime(monday), true);
  assert.equal(isRecapTime(Date.UTC(2026, 11, 14, 6, 0, 0)), false);
  assert.equal(isRecapTime(Date.UTC(2026, 11, 15, 8, 0, 0)), false);

  const sent = [];
  const meta = {};
  const store = {
    meta: () => meta,
    save: () => {},
    tickets: () => ({ openedWeek: [], closedWeek: [] }),
    ticketRooms: () => ({}),
    answerLog: () => [],
  };
  const guild = { id: 'g1', channels: { cache: new Map([['notes', { name: 'staff-notes', send: async (payload) => sent.push(payload) }]]) } };
  assert.equal(await runRecapCheck({ store, guild, now: () => monday }), '2026-12-14');
  assert.equal(sent.length, 1);
  // A second check the same day does nothing.
  assert.equal(await runRecapCheck({ store, guild, now: () => monday }), null);
  assert.equal(sent.length, 1);
  // A Tuesday does nothing either.
  assert.equal(await runRecapCheck({ store, guild, now: () => Date.UTC(2026, 11, 15, 8) }), null);
  assert.equal(sent.length, 1);
  assert.match(JSON.stringify(sent[0]), /The week/);
  assert.equal(await postRecap(null, { store }), null);
});

test('/recap answers in German and in English', () => {
  const numbers = { opened: 0, closed: 0, open: 0, questions: [], saved: 0, failed: [] };
  assert.match(JSON.stringify(recapPayload('en', numbers)), /Real numbers from the last seven days/);
  assert.match(JSON.stringify(recapPayload('de', numbers)), /Echte Zahlen aus den letzten sieben Tagen/);
});

test('/faq shows the facts saved as FAQ, newest first', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-f-'));
  clearAnswers(dir);
  initAnswers(dir);
  saveFact({ question: 'Is the first check free?', answer: 'Yes, no account and no card.', lang: 'en', staff: 'Mara', faq: true, dir });
  saveFact({ question: 'Not a FAQ.', answer: 'Hidden.', lang: 'en', staff: 'Mara', faq: false, dir });
  for (const lang of ['en', 'de']) {
    const payload = faqPayload(lang, '1');
    const text = JSON.stringify(payload);
    assert.match(text, /Is the first check free/);
    assert.doesNotMatch(text, /Not a FAQ/);
  }
  assert.match(JSON.stringify(faqPayload('en', '1', [])), /Six short answers/);
  assert.doesNotMatch(JSON.stringify(faqPayload('en', '1', [])), /From the team/);
});

test('every new key is in both languages', () => {
  const keys = [
    'learn.offer', 'learn.save', 'learn.saveFaq', 'learn.never', 'learn.rule', 'learn.staffOnly',
    'learn.answerFrom', 'learn.answerBy', 'learn.faqList',
    'answers.title', 'answers.intro', 'answers.confirm', 'answers.yes', 'answers.no', 'answers.remove',
    'recap.title', 'recap.tickets', 'recap.zero.opened', 'recap.zero.failed', 'recap.times',
    'ticketCare.stillOpen', 'ticketCare.closedSelf',
    'ticketClose.pick', 'ticketClose.reason.solved', 'ticketClose.reason.noReply',
    'ticketClose.reason.byHand', 'ticketClose.reason.wrongPlace',
    'help.commands.answers.note', 'help.commands.recap.note', 'release.items.v1280.l1',
  ];
  for (const key of keys) {
    for (const lang of ['en', 'de']) {
      const value = key.split('.').reduce((node, part) => node?.[part], strings[lang]);
      assert.equal(typeof value, 'string', `${lang} is missing ${key}`);
      assert.ok(value.length > 0, `${lang} has an empty ${key}`);
    }
  }
});
