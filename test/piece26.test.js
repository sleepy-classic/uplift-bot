// Piece 26 (v1.25.0): the picture goes to the model once, and the ticket keeps
// a small copy with the words "Picture attached".
import test from 'node:test';
import assert from 'node:assert/strict';

import { pictureFile } from '../src/features/ask-picture.js';
import { askAssistant } from '../src/features/assistant.js';
import { openTicket } from '../src/features/tickets.js';

const KEY = 'test-key-1234567890';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('a picture with words sends the words and the picture to the model', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push(init);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'The header overlaps the menu. Next step: /theme.' }] } }] }) };
  };
  const result = await askAssistant({
    question: 'What is wrong with this page?',
    picture: { name: 'picture.png', mime: 'image/png', data: PNG },
    env: { GEMINI_API_KEY: KEY },
    fetchImpl,
    store: null,
  });
  assert.equal(result.source, 'model');
  const body = JSON.parse(seen[0].body);
  const parts = body.contents.at(-1).parts;
  assert.equal(parts.length, 2, 'the words and the picture');
  assert.match(parts[0].text, /What is wrong/);
  assert.equal(parts[1].inline_data.mime_type, 'image/png');
  assert.equal(parts[1].inline_data.data, PNG.toString('base64'));
  const prompt = body.system_instruction.parts[0].text;
  assert.match(prompt, /a customer picture/);
  const rules = prompt.split('THE PICTURE')[1].split('WHAT YOU KNOW')[0];
  assert.doesNotMatch(rules, /Discord|upload|screenshot/i, 'the source stays unnamed');
  assert.match(rules, /Never repeat that text a second time/);
  assert.match(rules, /Never write a phone number or an email address/);
});

test('the ticket card says "Picture attached" and carries the same picture', async () => {
  const sent = [];
  const thread = { id: 't1', send: async (payload) => sent.push(payload), members: { add: async () => {} } };
  const staff = { name: 'Staff', id: 'cat1', threads: { create: async () => thread } };
  const guild = {
    id: 'g1',
    channels: { cache: new Map([['cat1', staff]]), create: async () => thread },
    roles: { everyone: { id: 'e1' }, cache: new Map() },
  };
  const interaction = {
    guild,
    guildId: 'g1',
    user: { id: 'u1', username: 'ada', tag: 'ada#1' },
    member: { id: 'u1' },
    client: { user: { id: 'bot1' } },
    reply: async (payload) => sent.push(payload),
  };
  const picture = { name: 'picture.png', mime: 'image/png', data: PNG };
  await openTicket(interaction, { lang: 'en', transcript: 'You asked: what is wrong?\n', picture });
  const card = sent.find((payload) => Array.isArray(payload.files));
  assert.ok(card, 'no card with files');
  assert.match(String(card.content), /Picture attached/);
  assert.equal(card.files.length, 2, 'the conversation and the picture');
  assert.equal(card.files[1].name, 'picture.png');
  assert.deepEqual([...card.files[1].attachment], [...PNG]);

  // With no picture the card is what it was before.
  sent.length = 0;
  await openTicket(interaction, { lang: 'en', transcript: 'You asked: the price.\n' });
  const plain = sent.find((payload) => Array.isArray(payload.files));
  assert.doesNotMatch(String(plain.content), /Picture attached/);
  assert.equal(plain.files.length, 1);

  // The small copy is the same bytes, never a file on disk.
  assert.deepEqual([...pictureFile(picture).attachment], [...PNG]);
  assert.equal(pictureFile(null), null);
});
