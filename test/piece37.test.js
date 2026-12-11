// Piece 37 (v1.27.0): /knowledge and the /help list that matches the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SECTIONS, payloads } from '../src/commands/definitions.js';
import { COMMAND_COUNT, docsGaps, helpLines } from '../src/features/command-docs.js';
import { startSpec, startTicketsSpec, startWhatSpec, START_HOME_ID, START_TICKETS_ID, START_WHAT_ID } from '../src/commands/front.js';
import { handlers } from '../src/commands/knowledge.js';
import { knowledgeCard, reportLines, sizeWords } from '../src/commands/knowledge.js';
import { FOOTER } from '../src/ui/theme.js';
import { loadKnowledge as readSite } from '../src/knowledge/live.js';
import { resetKnowledge } from '../src/knowledge/search.js';

// A boot with no network: fast, and the same as a dead site.
const loadKnowledge = (options = {}) =>
  readSite({ fetchImpl: async () => { throw new Error('no network'); }, perPageMs: 5, ...options });

const STAFF = { permissions: { has: () => true }, roles: { cache: new Map([['staff', true]]) } };
const MEMBER = { permissions: { has: () => false }, roles: { cache: new Map() } };
const text = (payload) => JSON.stringify(payload);

const buttons = (spec) => spec.buttons.flatMap((row) => row.components.map((button) => button.data));

test('/knowledge shows the source, the size and the last good read, in both languages', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-k-'));
  const summary = await loadKnowledge({ dir });
  assert.ok(summary.report.length > 8);
  assert.equal(sizeWords(1500), '1.5 KB');
  assert.equal(sizeWords(120), '120 B');

  const sample = {
    at: 1_700_000_000_000,
    failed: ['status: HTTP 404'],
    report: [
      { id: 'home', source: 'live', size: 2048 },
      { id: 'ai', source: 'cached', size: 900 },
      { id: 'best', source: 'builtin', size: 0 },
    ],
  };
  for (const lang of ['en', 'de']) {
    const card = knowledgeCard(lang, sample).toJSON();
    const body = text(card);
    assert.ok(/live/.test(body) || /gespeichert/.test(body), `${lang}: no source word`);
    assert.match(body, /KB|B\b/, `${lang}: no size`);
    assert.ok(body.includes('<t:'), `${lang}: no time`);
    assert.equal(card.footer.text, FOOTER);
  }
  assert.match(reportLines('en', [{ id: 'home', source: 'live', size: 2048 }]), /home\W+live 2\.0 KB/);
  resetKnowledge();
});

test('/knowledge is staff only, and reads the site again for staff', async () => {
  const sent = [];
  const reply = async (payload) => sent.push(payload);
  await handlers.knowledge({ member: MEMBER, reply }, { lang: 'en' });
  assert.match(text(sent[0]), /staff|Only staff/i);

  const staffSent = [];
  const staff = {
    member: STAFF,
    reply: async (payload) => staffSent.push(payload),
    deferred: true,
    editReply: async (payload) => staffSent.push(payload),
  };
  await handlers.knowledge(staff, { lang: 'en' });
  assert.equal(staffSent.length, 1, 'no card for staff');
  const body = text(staffSent[0]);
  assert.match(body, /built-in|live/, 'no source line');
  resetKnowledge();
});

test('the /help list matches the code: every command once, one line each', () => {
  assert.equal(COMMAND_COUNT, payloads.size);
  const listed = SECTIONS.flatMap((group) => group.commands);
  assert.equal(new Set(listed).size, listed.length, 'a command is in two groups');
  for (const name of payloads.keys()) {
    if (name === 'help') continue; // the hidden alias of /support
    assert.ok(listed.includes(name), `/${name} is missing from /help`);
  }
  for (const group of SECTIONS) {
    const lines = helpLines(group.key, 'en');
    for (const name of group.commands) {
      assert.ok(
        lines.some((line) => line.startsWith(`**/${name}** — `)),
        `/${name} has no line in ${group.key}`,
      );
    }
  }
  assert.deepEqual(docsGaps(), []);
});

test('the two new commands sit in their groups, in both languages', () => {
  const start = SECTIONS.find((group) => group.key === 'start');
  const staff = SECTIONS.find((group) => group.key === 'staff');
  assert.ok(start.commands.includes('start'));
  assert.ok(staff.commands.includes('knowledge'));
  for (const lang of ['en', 'de']) {
    assert.ok(helpLines('start', lang).some((line) => line.startsWith('**/start** — ')));
    assert.ok(helpLines('staff', lang).some((line) => line.startsWith('**/knowledge** — ')));
  }
});
