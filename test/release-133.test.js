// Release 1.33.0: code and package version agree, the newest changelog entry
// lists the release in plain words, and the docs carry no personal email.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION, PACKAGE_JSON } from '../src/version.js';
import { VERSION as DEFINED_VERSION } from '../src/commands/definitions.js';
import { VERSION as THEME_VERSION } from '../src/ui/theme.js';
import { sectionOf } from '../src/features/changelog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

test('the bot version is 1.33.0 in package.json, the lockfile and the code', () => {
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  assert.equal(pkg.version, '1.33.0');
  assert.equal(VERSION, '1.33.0');
  assert.equal(PACKAGE_JSON.version, VERSION);
  assert.equal(DEFINED_VERSION, VERSION);
  assert.equal(THEME_VERSION, VERSION);
  assert.equal(lock.version, '1.33.0');
  assert.equal(lock.packages?.['']?.version, '1.33.0');
});

test('the newest changelog entry is 1.33.0 and lists the five owner-facing changes', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.length > 0, 'no changelog headings');
  assert.equal(headings[0], '1.33.0', 'the newest heading must be 1.33.0');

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
