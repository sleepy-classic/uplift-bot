// Piece 18 (v1.26.0): the small vote under an answer.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  handleVote,
  recordAnswer,
  rememberAnswer,
  recordVote,
  resetAnswers,
  thanksLine,
  voteRow,
  voteTicketRow,
  voteStats,
  weekKey,
} from '../src/features/answer-votes.js';
import { statsSpec } from '../src/features/assistant.js';
import { payloads, VERSION } from '../src/commands/definitions.js';
import { t } from '../src/i18n.js';

// The stores the bot has: meta and setMeta, nothing else.
function fakeStore() {
  const data = {};
  return {
    meta: () => data,
    setMeta: (guildId, key, value) => {
      data[key] = value;
    },
    data,
  };
}

const GUILD = 'g1';

test('v1.19.0 and 83 commands', () => {
  assert.equal(VERSION, '1.26.0');
  assert.equal(payloads.size, 83);
});

test('the row has two quiet buttons under an answer', () => {
  const row = voteRow('en', 'abc');
  const ids = row.components.map((button) => button.data?.custom_id ?? button.custom_id);
  assert.deepEqual(ids, ['vote:yes:abc', 'vote:no:abc']);
  const styles = row.components.map((button) => button.data?.style ?? button.style);
  assert.deepEqual(styles, [2, 2], 'the buttons must be quiet');
  // v1.26.0: the person comes after "Not quite", not before it.
  assert.deepEqual(voteTicketRow('en', 'abc').components.map((button) => button.data?.custom_id ?? button.custom_id), [
    'vote:human:abc',
  ]);
});

test('one vote per member per answer', () => {
  const store = fakeStore();
  const id = recordAnswer({ store, guildId: GUILD, command: 'ask', topic: 'price', lang: 'en' });
  const first = recordVote({ store, guildId: GUILD, answerId: id, userId: 'u1', vote: 'yes' });
  assert.equal(first.ok, true);
  const second = recordVote({ store, guildId: GUILD, answerId: id, userId: 'u1', vote: 'no' });
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'twice');
  const other = recordVote({ store, guildId: GUILD, answerId: id, userId: 'u2', vote: 'no' });
  assert.equal(other.ok, true, 'a second member may vote');
});

test('the thank-you line replaces the row', async () => {
  resetAnswers();
  const store = fakeStore();
  const id = recordAnswer({ store, guildId: GUILD, command: 'ask', topic: 'styles', lang: 'en' });
  const spec = {
    lang: 'en',
    pages: [{ title: 'Answer', intro: 'The words', sections: [], buttons: [voteRow('en', id)] }],
  };
  rememberAnswer(id, spec);

  const updates = [];
  const interaction = {
    customId: `vote:yes:${id}`,
    user: { id: 'u1' },
    guildId: GUILD,
    async update(payload) {
      updates.push(payload);
      return payload;
    },
  };
  await handleVote(interaction, { store, lang: 'en' });
  assert.equal(updates.length, 1, 'the message must be updated');
  const text = JSON.stringify(updates[0]);
  assert.match(text, /noted that this answer helped|geholfen/i, 'no thank-you line');
  assert.ok(!text.includes('vote:no:'), 'the row must be gone');
  assert.match(thanksLine('en', { reason: 'twice' }), /already voted/i);
});

test('"Get a human" opens the ticket', async () => {
  const store = fakeStore();
  let opened = null;
  const interaction = { customId: 'vote:human:abc', user: { id: 'u1' }, guildId: GUILD };
  await handleVote(interaction, { store, lang: 'en', openHuman: (i, options) => (opened = { i, options }) });
  assert.ok(opened, 'the ticket flow did not open');
  assert.equal(opened.options.lang, 'en');
});

test('a vote on an old answer lands in the week it was cast', () => {
  const store = fakeStore();
  const old = Date.UTC(2026, 0, 5);
  const id = recordAnswer({ store, guildId: GUILD, command: 'ask', topic: 'demos', lang: 'de', at: old });
  const now = Date.UTC(2026, 11, 11);
  const result = recordVote({ store, guildId: GUILD, answerId: id, userId: 'u1', vote: 'no', at: now });
  assert.equal(result.ok, true);
  assert.equal(result.week, weekKey(now));
  const week = voteStats({ store, guildId: GUILD, now });
  assert.equal(week.no, 1);
  assert.deepEqual(week.topics.map((entry) => entry.topic), ['demos']);
});

test('the stats section shows "-" with no data', () => {
  const store = fakeStore();
  for (const lang of ['en', 'de']) {
    const spec = statsSpec(lang, { votes: voteStats({ store, guildId: GUILD }) });
    const values = spec.pages[0].sections.map((section) => section.value).join('\n');
    const dash = t(lang, 'common.none');
    assert.equal(spec.pages[0].sections.at(-1).label, t(lang, 'assistant.stats.votes'));
    assert.match(values, new RegExp(dash), `${lang}: no dash for a quiet week`);
    assert.ok(!/100%|NaN/.test(values), `${lang}: a made-up number`);
  }
});

test('the stats section counts the week, counts only', () => {
  const store = fakeStore();
  const ids = ['a', 'b', 'c'].map((topic) => recordAnswer({ store, guildId: GUILD, command: 'support', topic, lang: 'en' }));
  recordVote({ store, guildId: GUILD, answerId: ids[0], userId: 'u1', vote: 'yes' });
  recordVote({ store, guildId: GUILD, answerId: ids[1], userId: 'u2', vote: 'no' });
  recordVote({ store, guildId: GUILD, answerId: ids[2], userId: 'u3', vote: 'no' });
  const stats = voteStats({ store, guildId: GUILD });
  assert.equal(stats.answers, 3);
  assert.equal(stats.yes, 1);
  assert.equal(stats.no, 2);
  assert.equal(stats.share, 1 / 3);
  const text = JSON.stringify(statsSpec('en', { votes: stats }));
  assert.ok(!text.includes('u1'), 'no member name');
});
