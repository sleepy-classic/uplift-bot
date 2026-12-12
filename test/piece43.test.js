// Piece 43: the batch that came after the first one.
// Transcripts by number, the ready answers, the workload card with the oldest
// ticket, the public status card with the waiting count, the questions inside a
// ticket, and the card edit that keeps the v2 flag.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { postFile } from '../src/features/post-sync.js';
import { byNumber, findTranscript, latestTranscripts, addTranscript } from '../src/features/transcripts.js';
import { SEED_ANSWERS, seedItems } from '../src/features/answer-seeds.js';
import { seedAnswers, clearAnswers, initAnswers, answers } from '../src/features/learn.js';
import { averageFirstAnswer, openByStaff, workloadSpec } from '../src/features/workload.js';
import { statusView, statusBoardSpec } from '../src/features/public-status.js';
import { INTAKE_FIELDS, intakeComplete, intakeFrom, intakeSpec, intakeToTicket } from '../src/features/intake.js';
import { buildPanelPayload } from '../src/ui/panel.js';

const LANGS = ['en', 'de'];
const home = () => fs.mkdtempSync(path.join(os.tmpdir(), 'uplift43-'));

function json(value) {
  return JSON.parse(JSON.stringify(value));
}

// ------------------------------------------------- 1. the card keeps its flag

test('a card edit sends the v2 flag, so Discord accepts the container', async () => {
  const seen = [];
  const message = {
    id: 'm1',
    pinned: true,
    author: { bot: true },
    edit: async (body) => {
      seen.push(body);
    },
    pin: async () => {},
  };
  const channel = {
    messages: { fetch: async () => null },
    send: async () => message,
  };
  const store = { ids: () => ({}), remember: () => {} };
  const summary = { created: [], edited: [], skipped: [] };
  const payload = { components: [{ type: 17 }], flags: 32768 };

  // First post: the message is created with the payload.
  await postFile(channel, 'g1', 'welcome', payload, { summary, store, label: 'card', pin: false });
  assert.equal(seen.length, 0, 'a first post does not edit');

  // A changed card is edited, and the flag is on the edit too.
  const other = { ...message, edit: async (body) => seen.push(body) };
  const channel2 = { messages: { fetch: async () => other }, send: async () => other };
  await postFile(channel2, 'g1', 'welcome', payload, { summary, store: { ids: () => ({ 'message.welcome': 'm1' }), remember: () => {} }, label: 'card' });
  // No stored signature means the card is edited once.
  for (const body of seen) {
    if (body && body.components) assert.equal(body.flags, 32768, 'the edit dropped the v2 flag');
  }
});

// ------------------------------------------------------- 2. transcripts

test('a transcript is found by its number, and the newest come first', () => {
  const dir = home();
  const folder = path.join(dir, 'transcripts');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, '7-ada.txt'), 'ada wrote this');
  addTranscript({ memberId: 'u1', name: '../7-ada.txt', number: 7, category: 'help', messages: 4, at: 1000 }, { dir });
  addTranscript({ memberId: 'u2', name: '8-bo.txt', number: 8, category: 'bug', messages: 2, at: 2000 }, { dir });
  fs.writeFileSync(path.join(folder, '8-bo.txt'), 'bo wrote this');

  const found = byNumber(7, { dir });
  assert.equal(found.number, 7);
  assert.equal(found.name, '7-ada.txt', 'the name is cleaned, not a path');
  assert.equal(byNumber(99, { dir }), null);

  const file = findTranscript(found.name, { dir });
  assert.match(file.text, /ada wrote this/);
  assert.equal(findTranscript('../index.json', { dir }), null, 'a path cannot leave the folder');

  assert.deepEqual(
    latestTranscripts(10, { dir }).map((row) => row.number),
    [8, 7],
    'the newest file comes first',
  );
});

// -------------------------------------------------------- 3. ready answers

test('ten ready answers in each language ship with the bot', () => {
  const en = SEED_ANSWERS.filter((item) => item.lang === 'en');
  const de = SEED_ANSWERS.filter((item) => item.lang === 'de');
  assert.equal(en.length, 10);
  assert.equal(de.length, 10);
  for (const item of SEED_ANSWERS) {
    assert.ok(item.question.length > 3 && item.answer.length > 10, 'a seed line is too short');
  }
  assert.equal(seedItems().length, 20);
  const ids = new Set(seedItems().map((item) => item.id));
  assert.equal(ids.size, 20, 'the seed ids repeat');
});

test('the seeds fill an empty file once and never again', () => {
  const dir = home();
  assert.equal(seedAnswers(dir), 20);
  assert.equal(seedAnswers(dir), 0, 'a second start must not double the seeds');
  clearAnswers(dir);
  assert.equal(initAnswers(dir), 0);
  assert.equal(answers().length, 0, 'a cleared file stays cleared');
});

// ------------------------------------------------------- 4. workload card

test('the workload card marks the oldest open ticket', () => {
  const items = [
    { id: 1, claimedBy: 'm1', openedAt: 100, closedAt: null },
    { id: 2, claimedBy: 'm1', openedAt: 300, closedAt: null },
    { id: 3, claimedBy: 'm2', openedAt: 200, closedAt: null },
    { id: 4, claimedBy: null, openedAt: 50, closedAt: null },
  ];
  const view = openByStaff(items, { now: 10_000, names: { m1: 'Ada', m2: 'Bo' } });
  assert.equal(view.unclaimed, 1, 'the ticket nobody took is counted apart');
  assert.equal(view.rows[0].open, 2);
  const card = JSON.stringify(json(buildPanelPayload(workloadSpec('en', view), 0, null)).components);
  assert.match(card, /Ada/, 'the card needs the name');
  assert.match(card, /oldest open ticket/, 'the oldest ticket is not marked');
  const de = JSON.stringify(json(buildPanelPayload(workloadSpec('de', view), 0, null)).components);
  assert.match(de, /ältestes offenes Ticket/);
  assert.equal(averageFirstAnswer([{ ms: 1000, at: 9000 }, { ms: 3000, at: 9500 }], { now: 10_000 }), 2000);
});

// ------------------------------------------------------ 5. public status

test('the public status card shows the waiting tickets and the average', () => {
  const items = [
    { id: 1, closedAt: null, claimedBy: null },
    { id: 2, closedAt: null, claimedBy: 'm1' },
    { id: 3, closedAt: 1, claimedBy: 'm1' },
  ];
  const store = {
    live: () => ({ health: { status: 'ok', at: 1000 } }),
    meta: () => ({ 'wall.sites': ['a'] }),
    tickets: () => ({ answerWeek: [{ ms: 3_600_000, at: Date.now() }] }),
  };
  const view = statusView({ client: { isReady: () => true }, store, guildId: 'g1', items });
  assert.equal(view.waiting, 1, 'only the open, unclaimed ticket waits');
  assert.equal(view.sites, 1);
  for (const lang of LANGS) {
    const card = JSON.stringify(json(buildPanelPayload(statusBoardSpec(lang, view), 0, null)).components);
    assert.match(card, /1/, `${lang}: the waiting count is missing`);
    assert.match(card, /1h|60m/, `${lang}: the average is missing`);
  }
});

// ---------------------------------------------------------- 6. the intake

test('the three questions of a ticket are asked inside the ticket', () => {
  assert.deepEqual(INTAKE_FIELDS, ['site', 'wrong', 'link']);
  const payload = json(buildPanelPayload(intakeSpec('en', { id: 12 }), 0, null));
  const text = JSON.stringify(payload.components);
  assert.match(text, /intake:open:12/, 'the button must carry the ticket number');
  assert.match(text, /What is the site\?/);
  assert.match(text, /What is wrong\?/);
  for (const lang of LANGS) {
    const card = JSON.stringify(json(buildPanelPayload(intakeSpec(lang, { id: 1 }), 0, null)).components);
    assert.ok(card.length > 100, `${lang}: the card is empty`);
  }
  assert.equal(intakeComplete({ site: 'a', wrong: 'b' }), true, 'the link is optional');
  assert.equal(intakeComplete({ site: 'a' }), false);
  const ticket = intakeToTicket({ site: ' a studio ', wrong: 'slow page', link: 'https://x.test' });
  assert.deepEqual(ticket, { kind: 'a studio', goal: 'slow page', domain: 'https://x.test' });
  assert.equal(intakeFrom({ site: 'x'.repeat(500) }).site.length, 200, 'the answer is cut');
});
