// Piece 23 (v1.25.0): the four groups in order, and a failed read.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { currentRoadmap, roadmapGroups, versionOf, writeRoadmap } from '../src/features/roadmap-live.js';
import { roadmapLivePayload, roadmapLiveSpec } from '../src/features/roadmap-card.js';
import { payloads, VERSION } from '../src/commands/definitions.js';

const AT = Date.UTC(2026, 11, 11, 12);

function cache() {
  return {
    at: AT,
    issues: [
      { number: 9, title: 'A planned thing', labels: ['nice-to-have'] },
      { number: 7, title: 'The next thing', labels: ['next'] },
      { number: 8, title: 'A question for the owner', labels: ['need-owner'] },
    ],
    pulls: [{ number: 12, title: 'v1.25.0: the new wall', labels: [], version: '1.25.0' }],
  };
}

function text(payload) {
  return JSON.stringify(payload);
}

test('v1.25.0 and 81 commands', () => {
  assert.equal(VERSION, '1.25.0');
  assert.equal(payloads.size, 81);
});

test('the four groups keep their order, and so does the card', () => {
  const groups = roadmapGroups(cache());
  assert.deepEqual(groups.next.map((entry) => entry.number), [7]);
  assert.deepEqual(groups.building.map((entry) => entry.number), [12]);
  assert.deepEqual(groups.owner.map((entry) => entry.number), [8]);
  assert.deepEqual(groups.planned.map((entry) => entry.number), [9]);

  const spec = roadmapLiveSpec('en', cache());
  const labels = spec.pages[0].sections.map((entry) => entry.label);
  assert.deepEqual(labels, [
    'In the next version',
    'Being built now',
    'Waiting for you',
    'Planned (1 of 1)',
  ]);
  const body = text(roadmapLivePayload('en', cache()));
  for (const line of ['#7 The next thing', '#12 v1.25.0', '#8 A question for the owner', '#9 A planned thing']) {
    assert.ok(body.includes(line), `${line} is missing`);
  }
});

test('planned shows ten first, and a button asks for more', () => {
  const many = { at: AT, issues: Array.from({ length: 13 }, (_, index) => ({ number: index + 1, title: `Thing ${index + 1}`, labels: [] })), pulls: [] };
  const first = roadmapLivePayload('en', many);
  assert.ok(text(first).includes('#10 Thing 10'), 'ten lines fit');
  assert.ok(!text(first).includes('#11 Thing 11'), 'the eleventh line waits');
  assert.match(text(first), /roadmap:more:1/, 'no button for more');
  const second = roadmapLivePayload('en', many, { page: 1 });
  assert.ok(text(second).includes('#13 Thing 13'), 'the second step misses a line');
});

test('a failed read keeps the last good copy and says when it was read', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-roadmap-'));
  writeRoadmap(dir, cache());
  const result = await currentRoadmap({
    dataDir: dir,
    now: AT + 30 * 60_000,
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(result.failed, true);
  assert.equal(result.cache.issues.length, 3, 'the copy is gone');

  const body = text(roadmapLivePayload('en', result.cache, { failed: true, now: AT + 30 * 60_000 }));
  assert.match(body, /last good copy/, 'no line about the last read');
  assert.match(body, /30m/, 'the time of the last read is missing');
  assert.match(body, /#7 The next thing/, 'the lines must stay');
});

test('with no copy at all the card says so, and never shows an empty list', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-roadmap-'));
  const result = await currentRoadmap({
    dataDir: dir,
    now: AT,
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(result.cache, null);
  const body = text(roadmapLivePayload('en', result.cache, { failed: result.failed }));
  assert.match(body, /cannot read the list right now/);
  assert.ok(!/#\d/.test(body), 'a made-up line');
});

test('a version is read from the title, or nothing is', () => {
  assert.equal(versionOf('v1.25.0 part 4: the wall'), '1.25.0');
  assert.equal(versionOf('Fix the wall'), null);
});
