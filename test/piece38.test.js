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
  assert.match(seen.replied.content, /Only staff may save an answer/);
  assert.equal(answers().length, 0);
});

