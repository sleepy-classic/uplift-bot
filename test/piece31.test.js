// Piece 31 (v1.27.0): the answers come from the file we own, never from a guess.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { MAX_ANSWER, fallbackAnswer, groundAnswer, groundedAnswer } from '../src/features/assistant.js';
import { PAGES, knowledgeFor, quoteOf, searchKnowledge, titleOf } from '../src/knowledge/search.js';
import { handlers } from '../src/commands/assistant.js';
import { t } from '../src/i18n.js';

const LANGS = ['en', 'de'];

// The /answer card, with no Discord: the options and the reply are enough.
function fakeInteraction(words, lang = 'en') {
  const sent = [];
  return {
    sent,
    options: { getString: () => words },
    user: { id: 'u1' },
    guildId: 'g1',
    async reply(payload) {
      sent.push(payload);
      return payload;
    },
    lang,
  };
}

test('the knowledge file is small, and every page speaks both languages', () => {
  // v1.27.0: the words live in site.en.js and site.de.js. The reader and the
  // fetch are code, and they stay small too.
  const bytes = fs
    .readdirSync('src/knowledge')
    .filter((name) => name.startsWith('site.') && name.endsWith('.js'))
    .reduce((sum, name) => sum + fs.statSync(`src/knowledge/${name}`).size, 0);
  assert.ok(bytes < 20_000, `${bytes} bytes is not a small file`);
  for (const name of ['read.js', 'live.js', 'search.js']) {
    const size = fs.statSync(`src/knowledge/${name}`).size;
    assert.ok(size < 8000, `${name} is ${size} bytes`);
  }
  assert.ok(PAGES.length >= 8 && PAGES.length <= 14, `${PAGES.length} pages`);

  for (const entry of PAGES) {
    assert.ok(entry.title && entry.quote && entry.url, `${entry.id} is missing a line`);
    assert.ok(entry.de.title && entry.de.quote, `${entry.id} has no German title or quote`);
    assert.equal(entry.de.lines.length, entry.lines.length, `${entry.id}: the lines differ in number`);
    assert.ok(quoteOf(entry, 'de') !== quoteOf(entry, 'en'), `${entry.id}: the German quote is English`);
  }
});

test('a question outside the file says so, and never makes up a number', () => {
  for (const lang of LANGS) {
    const answer = groundedAnswer(lang, 'Do you offer refunds or a money-back promise?');
    assert.equal(answer.ok, false);
    assert.equal(answer.matches.length, 0);
    assert.doesNotMatch(answer.text, /\d/, `${lang}: a number is not in the file`);
    assert.match(answer.text, lang === 'de' ? /Ticket/ : /ticket/);
    assert.equal(fallbackAnswer(lang, 'Do you offer refunds?'), answer.text);
  }
  // One stray word is not enough either.
  assert.equal(groundAnswer('the').ok, false);
  assert.equal(groundAnswer('please tell me').ok, false);
});

test('a question inside the file is answered with the words of that page', () => {
  const price = groundedAnswer('en', 'What does it cost?');
  assert.equal(price.ok, true);
  assert.equal(price.entry.id, 'price');
  assert.match(price.text, /24\.99 €/);

  const german = groundedAnswer('de', 'Was kostet das?');
  assert.equal(german.ok, true);
  assert.match(german.text, /24,99 €/);
  assert.match(german.text, /Nächster Schritt/);

  const styles = groundedAnswer('en', 'Which styles do you have?');
  assert.equal(styles.entry.id, 'styles');
  assert.match(styles.text, /Quiet/);

  const wall = groundedAnswer('de', 'Zeig mir die Wand mit Beispielen');
  assert.equal(wall.ok, true);
  for (const line of wall.text.split('\n').filter(Boolean).slice(1, -1)) {
    assert.ok(wall.entry.lines.includes(line) || wall.entry.de.lines.includes(line), `invented line: ${line}`);
  }
  for (const lang of LANGS) {
    assert.ok(groundedAnswer(lang, 'What is the price?').text.length <= MAX_ANSWER);
  }
});

test('the model sees only the matched pages, never the whole file', () => {
  const matches = searchKnowledge('What is the price?');
  const block = knowledgeFor(matches, 'en');
  assert.match(block, /24\.99 €/);
  assert.doesNotMatch(block, /Baeckerei Sommer/);
  assert.equal(knowledgeFor([], 'en'), '');
});

test('/answer quotes the closest pages, with no model at all', async () => {
  const interaction = fakeInteraction('price wall');
  await handlers.answer(interaction, { lang: 'en' });
  const sent = interaction.sent[0];
  const json = JSON.stringify(sent.embeds[0]?.toJSON ? sent.embeds[0].toJSON() : sent.embeds[0]);
  assert.match(json, /24\.99 €/);
  assert.match(json, /wall/i);
  assert.equal(sent.components, undefined, 'a found page needs no button');
  assert.match(json, /no AI/i);

  const german = fakeInteraction('Preis');
  await handlers.answer(german, { lang: 'de' });
  const text = JSON.stringify(german.sent[0].embeds[0]?.toJSON ? german.sent[0].embeds[0].toJSON() : german.sent[0].embeds[0]);
  assert.match(text, /24,99 €/);
  assert.match(text, /ohne KI/i);
});

test('/answer with no match says so and offers a ticket', async () => {
  const interaction = fakeInteraction('refund policy');
  await handlers.answer(interaction, { lang: 'en' });
  const sent = interaction.sent[0];
  const json = JSON.stringify(sent.embeds[0]?.toJSON ? sent.embeds[0].toJSON() : sent.embeds[0]);
  assert.match(json, /not in what I know/);
  assert.equal(sent.components.flatMap((row) => row.components).length, 1);
  assert.match(JSON.stringify(sent.components), /support:human/);
});
