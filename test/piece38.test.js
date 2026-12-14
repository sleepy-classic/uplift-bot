// Piece 38 (v1.28.0): a staff reply becomes an answer, and the same question
// gets it next time. The bar is high, a member cannot save, removal confirms.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  clearAnswers,
  initAnswers,
  answers,
  matchSaved,
  matchSaved as match,
  saveFact,
  removeFact,
  faqItems,
  rememberOffer,
} from '../src/features/learn.js';
import { groundedAnswer } from '../src/features/assistant.js';
import { offerRow, handleLearnPress, questionFrom, LEARN_SAVE } from '../src/features/learn-offer.js';
import { answerFields, answersPayload, confirmPayload, handleAnswersPress } from '../src/commands/answers.js';
import { recapNumbers, recapSpec, recapCount } from '../src/features/recap.js';

// The text of a payload: a plain line or one gold card.
function sentText(payload) {
  if (!payload) return '';
  if (typeof payload.content === 'string' && payload.content.trim()) return payload.content;
  return (payload.embeds ?? [])
    .map((embed) => (embed?.toJSON ? embed.toJSON() : embed))
    .map((embed) => [embed.title, embed.description, ...(embed.fields ?? []).map((field) => `${field.name} ${field.value}`)].filter(Boolean).join('\n'))
    .join('\n');
}


const STAFF = { permissions: { has: () => true }, roles: { cache: new Map([['staff', true]]) }, id: 's1' };
const MEMBER = { permissions: { has: () => false }, roles: { cache: new Map() }, id: 'm1' };
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-a-'));
const json = (payload) => JSON.stringify(payload);

const buttonsOf = (payload) => (payload.components ?? []).flatMap((row) => (row.components ?? []).map((button) => button.data ?? button));

function fakePress(customId, member = STAFF) {
  const seen = { updated: null, replied: null };
  return {
    seen,
    interaction: {
      customId,
      member,
      values: [],
      async update(payload) {
        seen.updated = payload;
      },
      async reply(payload) {
        seen.replied = payload;
      },
    },
  };
}

test('a saved fact answers the same question later, in both languages', () => {
  const home = dir();
  clearAnswers(home);
  assert.equal(initAnswers(home), 0);

  const fact = saveFact({
    question: 'Can I keep the code after the beta?',
    answer: 'Yes. The page is one HTML file, and the file is yours.',
    lang: 'en',
    staff: 'Mara',
    at: 1_700_000_000_000,
    faq: false,
    dir: home,
  });
  assert.ok(fact.id.startsWith('a'));
  assert.equal(answers().length, 1);
  assert.equal(answers()[0].staff, 'Mara');
  // Read at boot, like the site copy.
  assert.equal(initAnswers(home), 1);

  // The words match well: the saved answer comes first.
  const hit = groundedAnswer('en', 'Can I keep the code after the beta?');
  assert.equal(hit.source, 'learned');
  assert.match(hit.text, /From the team:/);
  assert.match(hit.text, /one HTML file/);
  assert.match(hit.text, /Mara/);

  // An English fact is not used for a German question: the words must match.
  assert.equal(groundedAnswer('de', 'Kann ich den Code nach der Beta behalten?').learned, undefined);
  saveFact({
    question: 'Kann ich den Code nach der Beta behalten?',
    answer: 'Ja. Die Seite ist eine HTML-Datei, und die Datei gehört dir.',
    lang: 'de',
    staff: 'Mara',
    dir: home,
  });
  const de = groundedAnswer('de', 'Kann ich den Code nach der Beta behalten?');
  assert.ok(de.learned);
  assert.match(de.text, /Vom Team:/);
});

test('the bar is high: a weak match never uses a saved fact', () => {
  const home = dir();
  clearAnswers(home);
  saveFact({
    question: 'Can I keep the code after the beta?',
    answer: 'Yes. The file is yours.',
    lang: 'en',
    staff: 'Mara',
    dir: home,
  });
  // One shared word is not enough.
  assert.equal(matchSaved('Is the beta free?'), null);
  // Two words of a long saved question are not enough.
  assert.equal(matchSaved('Can I keep my old site?'), null);
  // A totally different question is not enough.
  assert.equal(matchSaved('What does a bakery demo cost?'), null);
  // A close question with the whole saved wording passes.
  assert.ok(matchSaved('can i keep the code after the beta'));
  const answer = groundedAnswer('en', 'Is the beta free?');
  assert.equal(answer.source, undefined);
});

test('a member can never save an answer', async () => {
  const home = dir();
  clearAnswers(home);
  initAnswers(home);
  const offerId = rememberOffer({ question: 'What is the price?', answer: '29 euro.', lang: 'en', staff: 'Mara' });
  assert.match(json(offerRow('en', offerId)), /Save as an answer/);
  assert.match(json(offerRow('de', offerId)), /Als Antwort speichern/);

  const { interaction, seen } = fakePress(`${LEARN_SAVE}:${offerId}`, MEMBER);
  await handleLearnPress(interaction, { lang: 'en' });
  assert.match(sentText(seen.replied), /Only staff may save an answer/);
  assert.equal(answers().length, 0);
});

test('one tap saves the fact, and the first save shows the rule once', async () => {
  const home = dir();
  clearAnswers(home);
  initAnswers(home);
  const offerId = rememberOffer({ question: 'Do you build shops?', answer: 'Yes, one page at a time.', lang: 'en', staff: 'Mara' });
  const { interaction, seen } = fakePress(`${LEARN_SAVE}:${offerId}`, STAFF);
  await handleLearnPress(interaction, { lang: 'en' });
  assert.equal(answers().length, 1);
  assert.match(sentText(seen.updated), /Saved answers come from staff only/);

  const second = rememberOffer({ question: 'Do you build cafés?', answer: 'Yes.', lang: 'en', staff: 'Mara' });
  const again = fakePress(`${LEARN_SAVE}:${second}`, STAFF);
  await handleLearnPress(again.interaction, { lang: 'en' });
  assert.equal(answers().length, 2);
  assert.doesNotMatch(sentText(again.seen.updated), /Saved answers come from staff only/);

  // The FAQ button stores the same fact, and the FAQ list shows it.
  const third = rememberOffer({ question: 'Is there a waitlist?', answer: 'Yes, on the site.', lang: 'en', staff: 'Mara' });
  const faq = fakePress(`learn:faq:${third}`, STAFF);
  await handleLearnPress(faq.interaction, { lang: 'en' });
  assert.equal(faqItems().length, 1);
  assert.equal(answers().length, 3);
  assert.match(json(answersPayload('en', answers())), /Is there a waitlist/);

  // Never mind stores nothing.
  const fourth = rememberOffer({ question: 'And a logo?', answer: 'No.', lang: 'en', staff: 'Mara' });
  const never = fakePress(`learn:never:${fourth}`, STAFF);
  await handleLearnPress(never.interaction, { lang: 'en' });
  assert.equal(answers().length, 3);
  assert.match(sentText(never.seen.updated), /Nothing saved/);
});

test('removal asks a plain question and only yes removes', async () => {
  const home = dir();
  clearAnswers(home);
  initAnswers(home);
  const fact = saveFact({ question: 'Is the first check free?', answer: 'Yes.', lang: 'en', staff: 'Mara', dir: home });
  const list = answersPayload('en', answers());
  assert.ok(json(list).includes(`ans:rm:${fact.id}`));
  assert.match(json(list), /Remove/);
  assert.match(confirmPayload('de', fact.id).embeds[0].data.title, /entfernen/);

  const ask = fakePress(`ans:rm:${fact.id}`, STAFF);
  await handleAnswersPress(ask.interaction, { lang: 'en' });
  assert.match(json(ask.seen.updated), /Remove this answer\?/);
  assert.equal(answers().length, 1);

  const no = fakePress('ans:no', STAFF);
  await handleAnswersPress(no.interaction, { lang: 'en' });
  assert.equal(answers().length, 1);

  const yes = fakePress(`ans:yes:${fact.id}`, STAFF);
  await handleAnswersPress(yes.interaction, { lang: 'en' });
  assert.equal(answers().length, 0);
  assert.equal(removeFact(fact.id), false);
});

test('/answers keeps ten per page and shows who wrote it and when', () => {
  const home = dir();
  clearAnswers(home);
  initAnswers(home);
  for (let index = 0; index < 12; index += 1) {
    saveFact({ question: `Question ${index + 1} about shops`, answer: `Answer ${index + 1}.`, lang: 'en', staff: 'Mara', at: 1_700_000_000_000 + index, dir: home });
  }
  const first = answersPayload('en', answers(), 0);
  const second = answersPayload('en', answers(), 1);
  assert.equal(buttonsOf(first).filter((button) => String(button.custom_id).startsWith('ans:rm:')).length, 10);
  assert.equal(buttonsOf(second).filter((button) => String(button.custom_id).startsWith('ans:rm:')).length, 2);
  assert.match(json(first), /Page 1 of 2/);
  assert.match(json(first), /Saved by Mara on 2023-11-14/);
  assert.match(json(answersPayload('de', answers(), 0)), /Gespeichert von Mara/);
  assert.match(json(answersPayload('en', [], 0)), /Nothing yet/);
});

test('the question comes from the member message above the staff reply', () => {
  const collected = new Map([
    ['1', { content: 'Old words', author: { id: 'm1' } }],
    ['2', { content: 'My site is slow on phones.', author: { id: 'm1' } }],
    ['3', { content: 'Staff reply', author: { id: 's1' } }],
  ]);
  assert.equal(questionFrom(collected, { staffId: 's1' }), 'My site is slow on phones.');
});

test('/recap counts real values and says one plain line for a zero', () => {
  const home = dir();
  clearAnswers(home);
  initAnswers(home);
  const now = 1_700_000_000_000;

  const empty = recapNumbers({ store: null, now, open: 0, failed: [], saved: 0 });
  assert.deepEqual([empty.opened, empty.closed, empty.open, empty.saved], [0, 0, 0, 0]);
  const zero = json(recapSpec('en', empty));
  assert.match(zero, /No ticket opened this week/);
  assert.match(zero, /No answer saved yet/);
  assert.match(zero, /Every page read/);
  assert.match(json(recapSpec('de', empty)), /Kein Ticket diese Woche geöffnet/);

  const store = {
    meta: () => ({}),
    save: () => {},
    tickets: () => ({
      openedWeek: [now - 1000, now - 2000, now - 9 * 86_400_000],
      closedWeek: [now - 3000],
    }),
    ticketRooms: () => ({ a: {}, b: {} }),
    answerLog: () => [
      { question: 'What does it cost?', at: now - 1000 },
      { question: 'What does it cost?', at: now - 2000 },
      { question: 'What does it cost?', at: now - 3000 },
      { question: 'Can I keep the code?', at: now - 4000 },
    ],
  };
  saveFact({ question: 'What does it cost?', answer: '29 euro.', lang: 'en', staff: 'Mara', dir: home });
  const real = recapNumbers({ store, guildId: 'g1', now, failed: ['status: HTTP 404'] });
  assert.equal(real.opened, 2);
  assert.equal(real.closed, 1);
  assert.equal(real.open, 2);
  assert.equal(real.saved, 1);
  assert.equal(real.questions[0].question, 'What does it cost?');
  assert.equal(real.questions[0].count, 3);
  assert.deepEqual(real.failed, ['status: HTTP 404']);
  const card = json(recapSpec('de', real));
  assert.match(card, /\*\*2\*\*/);
  assert.match(card, /3 Mal/);
  assert.match(card, /status: HTTP 404/);
  assert.equal(recapCount('en', 4, 'opened'), '**4**');
});

test('answer fields keep the question, the answer, the person and the date', () => {
  const fields = answerFields('en', [
    { question: 'Is the first check free?', answer: 'Yes.', staff: 'Mara', at: 1_700_000_000_000 },
  ]);
  assert.match(fields[0].name, /Is the first check free/);
  assert.match(fields[0].value, /Saved by Mara on 2023-11-14/);
});
