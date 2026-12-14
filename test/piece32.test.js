// Piece 32 (v1.28.0): two buttons, the counts, the ticket and /unanswered.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createStore } from '../src/store.js';
import { handleVote, recordAnswer, rememberAnswer, resetAnswers, voteRow } from '../src/features/answer-votes.js';
import { priorFields, ticketCard } from '../src/ui/embeds.js';
import { priorOf, transcriptOf } from '../src/commands/assistant.js';
import { handlers } from '../src/commands/assistant.js';
import { FOOTER } from '../src/ui/theme.js';

const GUILD = 'g1';
const STAFF = { permissions: { has: (flag) => flag === 8192n || String(flag) === '8192' }, roles: { cache: { has: () => true } } };
const MEMBER = { permissions: { has: () => false }, roles: { cache: { has: () => false } } };
const text = (payload) => JSON.stringify(payload);

function storeWithAnswer() {
  const store = createStore({ memory: true });
  const id = recordAnswer({ store, guildId: GUILD, command: 'ask', topic: 'price', lang: 'en' });
  store.logAnswer(GUILD, { id, userId: 'u1', question: 'What does it cost?', answer: 'Free to look. Premium 24.99 € a month. Code 19 €.', lang: 'en' });
  for (const entry of [
    { role: 'user', text: 'hi' },
    { role: 'assistant', text: 'Hello. Ask me about Uplift.' },
    { role: 'user', text: 'What does it cost?' },
    { role: 'assistant', text: 'Free to look. Premium 24.99 € a month. Code 19 €.' },
  ]) {
    store.pushTalk(GUILD, 'u1', entry);
  }
  return { store, id };
}

test('every answer ends with two buttons: that helped, not quite', () => {
  const row = voteRow('en', 'a1');
  const ids = row.components.map((button) => button.data?.custom_id ?? button.custom_id);
  assert.deepEqual(ids, ['vote:yes:a1', 'vote:no:a1']);
  const labels = row.components.map((button) => button.data?.label ?? button.label);
  assert.deepEqual(labels, ['That helped', 'Not quite']);
  const de = voteRow('de', 'a1').components.map((button) => button.data?.label ?? button.label);
  assert.deepEqual(de, ['Das half', 'Nicht ganz']);
});

test('"Not quite" is counted on the server, once per member, and offers a ticket', async () => {
  resetAnswers();
  const { store, id } = storeWithAnswer();
  const spec = { lang: 'en', pages: [{ title: 'Answer', intro: 'The words', sections: [], buttons: [voteRow('en', id)] }] };
  rememberAnswer(id, spec);

  const updates = [];
  const interaction = {
    customId: `vote:no:${id}`,
    user: { id: 'u1' },
    guildId: GUILD,
    async update(payload) {
      updates.push(payload);
      return payload;
    },
  };
  await handleVote(interaction, { store, lang: 'en' });
  assert.equal(updates.length, 1);
  assert.equal(store.answerEntry(GUILD, id).notQuite, true, 'the count must reach the server');
  assert.equal(store.unanswered(GUILD).length, 1);
  assert.match(text(updates[0]), /vote:human:/, '"Not quite" must offer a person');
  assert.match(text(updates[0]), /Open a ticket/);

  // One tap per member: a second press only says so.
  const twice = await handleVote(interaction, { store, lang: 'en' });
  assert.ok(twice, 'the card still answers');
  assert.equal(store.unanswered(GUILD).length, 1, 'a second tap must not count twice');
  assert.match(text(store.unanswered(GUILD)), /What does it cost/);
});

test('a ticket from an answer carries the question, the answer and three messages', () => {
  const { store, id } = storeWithAnswer();
  const prior = priorOf(store, GUILD, store.answerEntry(GUILD, id));
  assert.equal(prior.question, 'What does it cost?');
  assert.match(prior.answer, /24.99 €|49.99 €|19 €/);
  assert.equal(prior.messages.length, 3, 'the last three messages, no more');

  const json = ticketCard('en', { toString: () => '<@u1>' }, prior).toJSON();
  assert.match(text(json), /What they asked before/);
  assert.match(text(json), /The answer they got/);
  assert.match(text(json), /The three last messages/);
  assert.match(text(json), /24\.99 €|49\.99 €|19 €/);
  assert.match(text(json), /Member: What does it cost\?/);
  assert.match(text(json), /Uplift assistant: Free to look/);
  assert.match(json.footer.text, /^Uplift · v1\.31\.0$/);

  const german = priorFields('de', prior);
  assert.match(text(german), /Was vorher gefragt wurde/);
  assert.match(text(german), /Die drei letzten Nachrichten/);
  assert.match(transcriptOf(prior), /Question: What does it cost\?/);
});
