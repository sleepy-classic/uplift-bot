// Release 1.32.0 history: the entry stays in the changelog with its four
// changes in plain words.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionOf } from '../src/features/changelog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the 1.32.0 changelog entry stays in history with its four release items', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.length > 0, 'no changelog headings');
  assert.ok(headings.includes('1.32.0'), 'the 1.32.0 heading must stay in the changelog');

  const section = sectionOf(markdown, '1.32.0');
  assert.ok(section, 'no 1.32.0 section');
  assert.equal(section.lines.length, 4, 'the entry must list four items');
  const text = section.lines.join('\n');
  assert.match(text, /`\/help` now uses five gold buttons with short pages of at most seven commands each/);
  assert.match(text, /Upgrade and build cards show the before and after picture of the site/);
  assert.match(text, /Every command that waits on the network now answers in time and says what failed in plain words/);
  assert.match(text, /A missing setup value now stops the bot with one clear line that names it/);
  assert.doesNotMatch(text, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/u, 'no emoji or box characters');
});
