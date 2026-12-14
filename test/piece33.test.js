// Piece 33 (v1.27.0): the staff view of the answers that did not help.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createStore } from '../src/store.js';
import { handlers } from '../src/commands/assistant.js';
import { recordAnswer } from '../src/features/answer-votes.js';
import { FOOTER } from '../src/ui/theme.js';

const GUILD = 'g1';
const STAFF = { permissions: { has: (flag) => flag === 8192n || String(flag) === '8192' }, roles: { cache: { has: () => true } } };
const MEMBER = { permissions: { has: () => false }, roles: { cache: { has: () => false } } };
const text = (payload) => JSON.stringify(payload);

function storeWithAnswer() {
  const store = createStore({ memory: true });
  const id = recordAnswer({ store, guildId: GUILD, command: 'ask', topic: 'price', lang: 'en' });
  store.logAnswer(GUILD, { id, userId: 'u1', question: 'What does it cost?', answer: 'Free to look. Premium 24.99 € a month. Code 19 €.', lang: 'en' });
  return { store, id };
}

test('/unanswered shows the ten newest, newest first, with the asker and one button each', async () => {
  const store = createStore({ memory: true });
  for (let index = 1; index <= 12; index += 1) {
    const id = recordAnswer({ store, guildId: GUILD, command: 'ask', topic: 'other', lang: 'en', at: 1_000 + index });
    store.logAnswer(GUILD, { id, userId: `u${index}`, question: `Question ${index}`, answer: 'An answer.', lang: 'en', at: 1_000 + index });
    store.noteNotQuite(GUILD, id, { at: 2_000 + index });
  }
  const sent = [];
  const interaction = {
    member: STAFF,
    guild: { members: { cache: { get: (id) => ({ displayName: `name-${id}` }) } } },
    guildId: GUILD,
    user: { id: 'staff' },
    async reply(payload) {
      sent.push(payload);
      return payload;
    },
  };
  await handlers.unanswered(interaction, { lang: 'en', store });
  const payload = sent[0];
  const body = text(payload.embeds?.[0]?.toJSON ? payload.embeds[0].toJSON() : payload.embeds?.[0] ?? payload);
  assert.match(body, /Question 12/);
  assert.match(body, /name-u12/);
  assert.ok(!body.includes('Question 2"'), 'the list stops at ten');
  const order = [...body.matchAll(/Question (\d+)/g)].map((match) => Number(match[1]));
  assert.deepEqual(order, [12, 11, 10, 9, 8, 7, 6, 5, 4, 3], 'newest first');
  const buttons = payload.components.flatMap((row) => row.components);
  assert.equal(buttons.length, 10, 'one button per line');
  assert.match(JSON.stringify(buttons), /unanswered:ticket:/);

  // A member sees one line and no list.
  const memberSent = [];
  await handlers.unanswered(
    { member: MEMBER, guild: interaction.guild, guildId: GUILD, user: { id: 'u3' }, reply: async (p) => memberSent.push(p) },
    { lang: 'en', store },
  );
  assert.match(text(memberSent[0]), /Only staff/);
});

test('both languages wear the same card and the same footer', async () => {
  const { store, id } = storeWithAnswer();
  store.noteNotQuite(GUILD, id);
  const sent = [];
  const interaction = {
    member: STAFF,
    guild: { members: { cache: { get: () => ({ displayName: 'ada' }) } } },
    guildId: GUILD,
    user: { id: 'staff' },
    reply: async (payload) => sent.push(payload),
  };
  await handlers.unanswered(interaction, { lang: 'de', store });
  const payload = sent[0];
  const body = text(payload.embeds?.[0]?.toJSON ? payload.embeds[0].toJSON() : payload.embeds?.[0] ?? payload);
  assert.match(body, /Antworten, die nicht halfen/);
  assert.match(body, /Gedrückt/);
  assert.equal(payload.embeds[0].toJSON().footer.text, FOOTER);
});
