// Release 1.33.0 history: the entry stays in the changelog with its five
// owner-facing changes in plain words, and the docs carry no personal email.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionOf } from '../src/features/changelog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the 1.33.0 changelog entry stays in history with its five release items', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.length > 0, 'no changelog headings');
  assert.ok(headings.includes('1.33.0'), 'the 1.33.0 heading must stay in the changelog');

  const section = sectionOf(markdown, '1.33.0');
  assert.ok(section, 'no 1.33.0 section');
  const text = section.lines.join('\n');
  assert.match(text, /First-minute welcome/);
  assert.match(text, /\/help.*five start commands.*six categories/s);
  assert.match(text, /Failure cards/);
  assert.match(text, /\/mydata.*deletion/i);
  assert.match(text, /Language handling/);
  assert.doesNotMatch(text, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/u, 'no emoji or box characters');
});

test('the docs list no personal email address', () => {
  for (const file of ['README.md', 'DEPLOY.md', 'MOVE-HOST.md', 'CHANGELOG.md']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, `${file} carries an email address`);
  }
});
