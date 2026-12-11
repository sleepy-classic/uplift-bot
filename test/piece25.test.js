// Piece 25 (v1.28.0): the picture rules of /ask: size, type, and no words.
import test from 'node:test';
import assert from 'node:assert/strict';

import { MAX_PICTURE_BYTES, checkPicture, readPicture, rejectText } from '../src/features/ask-picture.js';
import { askAssistant } from '../src/features/assistant.js';
import { payloads, VERSION } from '../src/commands/definitions.js';

const KEY = 'test-key-1234567890';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const shot = (name = 'shot.png', contentType = 'image/png', size = 2000) => ({ name, contentType, size, url: 'https://cdn.example/p' });
const offline = async () => ({ ok: true, arrayBuffer: async () => new Uint8Array(0) });

test('v1.28.0, 86 commands and the picture option on /ask', () => {
  assert.equal(VERSION, '1.28.0');
  assert.equal(payloads.size, 86);
  const options = payloads.get('ask').options ?? [];
  assert.deepEqual(options.map((option) => option.name), ['question', 'picture']);
  assert.ok(!options[0].required, 'a picture with no words must be allowed');
  assert.ok(!options[1].required);
});

test('a file over 8 MB is refused before anything else happens', async () => {
  const big = shot('shot.png', 'image/png', MAX_PICTURE_BYTES + 1);
  assert.equal(checkPicture(big).reason, 'big');
  assert.equal((await readPicture(big, { fetchImpl: offline })).reason, 'big');
  assert.match(rejectText('en'), /8 MB/);
  assert.match(rejectText('en'), /png, jpg or webp/);
  assert.match(rejectText('de'), /8 MB/);
  // The declared size is not trusted: the real bytes are counted too.
  const liar = await readPicture(shot('shot.png', 'image/png', 10), {
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new Uint8Array(MAX_PICTURE_BYTES + 5) }),
  });
  assert.equal(liar.reason, 'big');
});

test('a wrong type is refused, and so is an empty file', () => {
  assert.equal(checkPicture(shot('shot.gif', 'image/gif')).reason, 'type');
  assert.equal(checkPicture(shot('notes.pdf', 'application/pdf')).reason, 'type');
  assert.equal(checkPicture(shot('shot.svg', 'image/svg+xml')).reason, 'type');
  assert.equal(checkPicture(shot('shot.png', 'image/png', 0)).reason, 'empty');
  assert.equal(checkPicture(shot('shot.jpg', 'image/jpeg')).ok, true);
  assert.equal(checkPicture({ name: 'shot.webp', size: 2000 }).mime, 'image/webp');
});

test('a picture with no words gets a short answer and one question, with no model call', async () => {
  let calls = 0;
  const result = await askAssistant({
    question: '',
    picture: { name: 'picture.png', mime: 'image/png', data: PNG },
    env: { GEMINI_API_KEY: KEY },
    fetchImpl: async () => {
      calls += 1;
      return { ok: true, json: async () => ({}) };
    },
    store: null,
  });
  assert.equal(calls, 0, 'no words means no model call');
  assert.equal(result.ok, true);
  assert.match(result.text, /customer picture/);
  assert.equal((result.text.match(/\?/g) ?? []).length, 1, 'exactly one question');
  assert.match(result.text, /\?$/);
});
