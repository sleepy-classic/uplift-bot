// Piece 42: the transcript index and the saved answers as a menu.
// No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  addTranscript,
  cleanName,
  countTranscripts,
  findTranscript,
  historyChoices,
  historySpec,
  readIndex,
  transcriptsOf,
} from '../src/features/transcripts.js';
import { cannedAnswer, cannedChoices, cannedSpec } from '../src/features/canned.js';
import { buildPanelPayload } from '../src/ui/panel.js';

const LANGS = ['en', 'de'];

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-p42-'));
}

function json(payload = {}) {
  return JSON.parse(JSON.stringify(payload));
}

test('a closed ticket keeps a file and one line in the index', () => {
  const dir = tempDir();
  assert.deepEqual(readIndex(dir), []);
  // A path with a folder in it never reaches the folder: only the name counts.
  assert.equal(cleanName('../../data/transcripts/sample.txt'), 'sample.txt');

  const first = addTranscript(
    { memberId: 'u1', name: 'ticket-a-1.txt', number: 7, category: 'help', messages: 12, reason: 'solved', closedBy: 's1' },
    { dir },
  );
  assert.equal(first.memberId, 'u1');
  assert.equal(first.number, 7);
  // The same file twice is one line, not two.
  addTranscript({ memberId: 'u1', name: 'ticket-a-1.txt', number: 7, messages: 12 }, { dir });
  addTranscript({ memberId: 'u2', name: 'ticket-b-1.txt', number: 8, messages: 3 }, { dir });
  assert.equal(countTranscripts({ dir }), 2);
  assert.equal(transcriptsOf('u1', { dir }).length, 1);
  assert.deepEqual(transcriptsOf('u3', { dir }), []);

  const file = path.join(dir, 'transcripts', 'ticket-a-1.txt');
  fs.writeFileSync(file, 'hello ticket\n');
  const found = findTranscript('ticket-a-1.txt', { dir });
  assert.equal(found.text, 'hello ticket\n');
  // The index is not a transcript, even when the path points at it.
  assert.equal(findTranscript('../../data/transcripts/index.json', { dir }), null);
  assert.equal(findTranscript('nope.txt', { dir }), null);

  const choices = historyChoices(transcriptsOf('u1', { dir }));
  assert.equal(choices.length, 1);
  assert.equal(choices[0].value, 'ticket-a-1.txt');
  for (const lang of LANGS) {
    const built = json(buildPanelPayload(historySpec(lang, 'u1', transcriptsOf('u1', { dir })), 0, null));
    const text = JSON.stringify(built.components);
    assert.match(text, /ticket-a-1\.txt/, `${lang}: the file name is missing`);
    assert.match(text, /th:get:u1/, `${lang}: no menu for the transcript`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the saved answers open as a menu and post one answer', () => {
  const items = [
    { id: 'a1', question: 'What does it cost?', answer: '29 EUR.' },
    { id: 'a2', question: 'Is there a demo?', answer: 'Three demos.' },
  ];
  const choices = cannedChoices(items);
  assert.deepEqual(choices.map((row) => row.value), ['a2', 'a1'], 'the newest answer comes first');
  assert.equal(cannedAnswer('a1', items).answer, '29 EUR.');
  assert.equal(cannedAnswer('nope', items), null);

  for (const lang of LANGS) {
    const built = json(buildPanelPayload(cannedSpec(lang, items), 0, null));
    const text = JSON.stringify(built.components);
    assert.match(text, /canned:pick/, `${lang}: no menu`);
    assert.match(text, /a2/, `${lang}: the answers are missing`);
    const empty = JSON.stringify(json(buildPanelPayload(cannedSpec(lang, []), 0, null)).components);
    assert.doesNotMatch(empty, /canned:pick/, `${lang}: a menu with no answer`);
  }
});
