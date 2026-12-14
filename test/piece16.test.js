// Piece 16 (v1.17.0): the bot announces itself when it changes.
// No Discord connection and no network: a fake guild with one channel.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { postRelease, readState, releaseCard, statePath } from '../src/features/changelog.js';
import { config } from '../src/config.js';
import { VERSION } from '../src/ui/theme.js';
import { t } from '../src/i18n.js';

const GUILD = String(config.guildId ?? '');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-release-'));
}

function writeOld(dir, version = '1.0.0') {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(statePath(dir), JSON.stringify({ version, at: 1, entries: [] }));
}

function fakeClient({ withChannel = true } = {}) {
  const sent = [];
  const cache = new Map();
  if (withChannel) {
    cache.set('c1', {
      id: 'c1',
      name: 'changelog',
      type: 0,
      async send(payload) {
        sent.push(payload);
        return { id: `m${sent.length}` };
      },
    });
  }
  cache.find = (fn) => [...cache.values()].find(fn);
  const guild = { id: GUILD, name: 'Uplift', channels: { cache } };
  return { client: { guilds: { cache: new Map([[GUILD, guild]]) }, sent }, sent };
}

test('a first boot saves the version and posts nothing', async () => {
  const dir = tempDir();
  const { client, sent } = fakeClient();
  const result = await postRelease(client, { dir, say: () => {} });
  assert.equal(result.posted, false);
  assert.equal(result.reason, 'first');
  assert.equal(sent.length, 0, 'a first boot must not post');
  assert.equal(readState(dir).version, VERSION, 'the version must be saved quietly');
});

test('a new version posts one card, with the version in the title and a see all link', async () => {
  for (const lang of ['en', 'de']) {
    const dir = tempDir();
    writeOld(dir);
    const { client, sent } = fakeClient();
    const result = await postRelease(client, { dir, say: () => {}, store: { language: () => lang } });
    assert.equal(result.posted, true, `${lang}: the card did not go out`);
    assert.equal(sent.length, 1, `${lang}: one card`);
    const card = sent[0];
    assert.equal(card.embeds.length, 1);
    assert.ok(card.embeds[0].title.includes(VERSION), `${lang}: no version in the title`);
    assert.equal(card.components.length, 1);
    const button = card.components[0].components[0];
    assert.equal(button.style, 5, `${lang}: a link button`);
    assert.equal(button.label, t(lang, 'release.seeAll'), `${lang}: the button is not See all versions`);
    assert.match(button.url, /^https:\/\//);
    assert.equal(readState(dir).version, VERSION, `${lang}: the version must be stored after the post`);
  }
});

test('a second boot posts nothing', async () => {
  const dir = tempDir();
  writeOld(dir);
  const first = fakeClient();
  await postRelease(first.client, { dir, say: () => {} });
  assert.equal(first.sent.length, 1);

  const second = fakeClient();
  const result = await postRelease(second.client, { dir, say: () => {} });
  assert.equal(result.posted, false);
  assert.equal(result.reason, 'current');
  assert.equal(second.sent.length, 0, 'the same version went out twice');
});

test('a missing channel keeps the version open, and the next boot tries again', async () => {
  const dir = tempDir();
  writeOld(dir, '1.0.0');
  const broken = fakeClient({ withChannel: false });
  const failed = await postRelease(broken.client, { dir, say: () => {} });
  assert.equal(failed.posted, false);
  assert.equal(failed.reason, 'channel');
  assert.equal(readState(dir).version, '1.0.0', 'the version must stay unposted');

  const later = fakeClient();
  const retried = await postRelease(later.client, { dir, say: () => {} });
  assert.equal(retried.posted, true, 'the next boot must try again');
  assert.equal(later.sent.length, 1);
  assert.equal(readState(dir).version, VERSION);
});

test('the card carries the changes of this version and stays short', async () => {
  const card = releaseCard('en', { version: VERSION, lines: ['one thing', 'another thing'] });
  const body = card.embeds[0].fields.find((field) => field.value.includes('one thing'));
  assert.ok(body, 'the changes are missing');
  assert.ok(body.value.length <= 1024);
  assert.ok(card.embeds[0].fields.every((field) => field.value.length > 0));
});
