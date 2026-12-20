// Release 1.33.1 history: the age-gate entry stays in the changelog, the
// privacy line stays in the README, and the docs carry no personal email.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionOf } from '../src/features/changelog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the 1.33.1 changelog entry stays in history with its four release items', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.includes('1.33.1'), 'the 1.33.1 heading must stay in the changelog');

  const section = sectionOf(markdown, '1.33.1');
  assert.ok(section, 'no 1.33.1 section');
  const body = section.lines.join('\n');
  assert.match(body, /16\+ confirmation before build/);
  assert.match(body, /Admin setting `\/age-gate`/);
  assert.match(body, /Age entry in `\/mydata`/);
  assert.match(body, /95 commands/);
  assert.doesNotMatch(body, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/u, 'no emoji or box characters');
});

test('the README keeps its privacy line and no doc lists a personal email', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /## Privacy/);
  assert.match(readme, /16\+ confirmation before the first `\/build` or `\/upgrade` is stored in `store\.json`/);
  assert.match(readme, /ageConfirmations\[member id\] = \{ at, method: "button" \}/);
  assert.match(readme, /no birth date is asked or stored/);
  for (const file of ['README.md', 'DEPLOY.md', 'MOVE-HOST.md', 'CHANGELOG.md']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, `${file} carries an email address`);
  }
});
