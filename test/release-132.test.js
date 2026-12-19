// Release 1.32.0: code and package version agree, and the newest changelog
// entry lists the four changes in plain words.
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

test('the bot version is 1.32.0 in code and package.json', () => {
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  assert.equal(pkg.version, '1.32.0');
  assert.equal(VERSION, '1.32.0');
  assert.equal(PACKAGE_JSON.version, VERSION);
  assert.equal(DEFINED_VERSION, VERSION);
  assert.equal(THEME_VERSION, VERSION);
  assert.equal(lock.version, '1.32.0');
  assert.equal(lock.packages?.['']?.version, '1.32.0');
});

test('the newest changelog entry is 1.32.0 and lists the four release items', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.length > 0, 'no changelog headings');
  assert.equal(headings[0], '1.32.0', 'the newest heading must be 1.32.0');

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
