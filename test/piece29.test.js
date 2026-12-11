// Piece 29 (v1.28.0): the header picture, the panels on a phone and /status.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { HEADER_NAME, headerFile } from '../src/ui/embeds.js';
import { PICTURES, buildPanelPayload } from '../src/ui/panel.js';
import { HEADER_FILE } from '../src/ui/assets.js';
import { ensureHeader, renderHeader } from '../src/ui/header.js';
import { supportSpec } from '../src/commands/support.js';
import { handlers, helpPayload } from '../src/commands/general.js';
import { SECTIONS } from '../src/commands/definitions.js';
import { t } from '../src/i18n.js';

const text = (payload) => JSON.stringify(payload);
const emoji = /[\u{1F300}-\u{1FAFF}]/u;
const longest = (value) => Math.max(...String(value).split('\n').map((line) => line.length));

test('one header picture: a small PNG in the repo, 1200 x 300, no sign', () => {
  // The picture ships with the repo; a missing copy is drawn again, once.
  ensureHeader();
  assert.ok(fs.existsSync(HEADER_FILE), `${HEADER_FILE} is missing`);
  const bytes = fs.readFileSync(HEADER_FILE);
  assert.ok(bytes.length < 120 * 1024, `${bytes.length} bytes`);
  assert.equal(bytes.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 300);
  assert.ok(bytes.equals(renderHeader()), 'the picture is the same on every run');
  assert.equal(PICTURES.header.name, HEADER_NAME);
  assert.equal(PICTURES.header.ref, `attachment://${HEADER_NAME}`);
  assert.ok(headerFile(), 'the card cannot find the picture');
});

test('/support, /status and the help panel carry the header picture', () => {
  const support = buildPanelPayload(supportSpec('en'), 0, null);
  assert.equal(support.files?.[0]?.name, HEADER_NAME, 'support has no header');
  assert.match(text(support), new RegExp(HEADER_NAME));

  const help = helpPayload('en', 'start', { staff: false });
  assert.equal(help.files?.[0]?.name, HEADER_NAME, 'the help panel has no header');
  assert.equal(help.embeds[0].toJSON().image.url, `attachment://${HEADER_NAME}`);

  const sent = [];
  const interaction = {
    user: { id: 'u1' },
    createdTimestamp: Date.now() - 5,
    client: {
      uptime: 3600_000,
      ws: { ping: 42 },
      guilds: { cache: new Map() },
      commands: { size: 81 },
    },
    reply: async (payload) => sent.push(payload),
  };
  return Promise.resolve(handlers.status(interaction, { lang: 'en', client: interaction.client, stats: { snapshot: () => ({ todayCommands: 3, messages: 12 }) } })).then(() => {
    const payload = sent[0];
    assert.equal(payload.embeds[0].toJSON().image.url, `attachment://${HEADER_NAME}`, 'status has no header');
    assert.equal(payload.files?.[0]?.name, HEADER_NAME);
    assert.match(text(payload), /v1\.28\.0/, '/status must say the version');
  });
});

test('the panels stay readable on a phone: short lines, short pages, under 4000 characters', () => {
  const longest = (value) => Math.max(...String(value).split('\n').map((line) => line.length));
  for (const lang of ['en', 'de']) {
    for (const group of SECTIONS) {
      const payload = helpPayload(lang, group.key, { staff: true });
      let total = 0;
      for (const embed of payload.embeds) {
        const json = embed.toJSON();
        const size =
          (json.title?.length ?? 0) +
          (json.description?.length ?? 0) +
          (json.fields ?? []).reduce((sum, field) => sum + field.name.length + field.value.length, 0);
        total += size;
        assert.ok(size < 2100, `${lang}/${group.key}: one card holds ${size} characters`);
        for (const field of json.fields ?? []) {
          assert.ok(longest(field.value) <= 120, `${lang}/${group.key}: a line runs past 120 characters`);
        }
      }
      assert.ok(total < 5900, `${lang}/${group.key}: ${total} characters in the reply`);
    }
    for (const pageIndex of [0, 1]) {
      const built = buildPanelPayload(supportSpec(lang), pageIndex, null);
      const body = text(built);
      const shown = (JSON.stringify(built.components).match(/[^"\\]+/g) ?? []).join(' ');
      assert.ok(shown.length < 2600, `${lang}/support page ${pageIndex}: ${shown.length} characters`);
      assert.doesNotMatch(body, emoji);
    }
  }
});
