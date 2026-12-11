// Piece 28 (v1.25.0): the bot looks like the site. One accent, one shape, four
// cards, the site buttons and one header picture. No Discord connection.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { analyzeSite } from '../src/score.js';
import {
  HEADER_NAME,
  beforeAfterCard,
  card,
  headerFile,
  helpCard,
  priceCard,
  rankCard,
  scoreCard,
} from '../src/ui/embeds.js';
import { SITE_ANCHORS, siteRows } from '../src/ui/components.js';
import { PICTURES, buildPanelPayload } from '../src/ui/panel.js';
import { HEADER_FILE } from '../src/ui/assets.js';
import { ensureHeader, renderHeader } from '../src/ui/header.js';
import { ACCENT, C, FOOTER, GLASS, S, TONE, bar, divider, headline } from '../src/ui/theme.js';
import { leaderboardSpec } from '../src/commands/profile.js';
import { supportSpec } from '../src/commands/support.js';
import { handlers, helpPayload } from '../src/commands/general.js';
import { SECTIONS } from '../src/commands/definitions.js';
import { t } from '../src/i18n.js';

const HTML = `<!doctype html><html><head><title>Shop</title></head><body>
  <h1>Shop</h1><h3>Skip</h3><img src="a.png"><form><input id="q"></form><p>text</p></body></html>`;

const result = analyzeSite({ url: 'https://ada.example', html: HTML, bytes: 900_000, contentType: 'text/html' });
const text = (payload) => JSON.stringify(payload);
const emoji = /[\u{1F300}-\u{1FAFF}]/u;

function buttonsOf(rows = []) {
  return rows.flatMap((row) => (row.toJSON ? row.toJSON().components : row.components ?? []));
}

test('one accent: the gold of the site, on ink, with gold on every card', () => {
  assert.equal(C.gold, 0xe6d6b8);
  assert.equal(ACCENT, C.gold);
  assert.equal(GLASS.gold, C.gold);
  assert.equal(TONE.calm, C.gold);
  assert.equal(card({ title: 'A', intro: 'B' }).toJSON().color, TONE.calm);
});

test('one shape: a marked title, a bold headline and a thin rule of box characters', () => {
  const json = card({ title: 'The wall', intro: 'The ten best upgrades.' }).toJSON();
  assert.equal(json.title, `${S.mark} The wall`);
  assert.equal(json.description, `${headline('The ten best upgrades.')}\n${divider(18)}`);
  assert.match(json.description, /─{18}/);
  assert.equal(json.footer.text, FOOTER);
  assert.match(FOOTER, /^Uplift · v1\.25\.0$/);
  for (const field of json.fields ?? []) assert.match(field.name, /^▸ /);
  assert.doesNotMatch(text(json), emoji);
});

test('the check card: ten blocks and the number, then the three biggest fixes', () => {
  const json = scoreCard('en', result).toJSON();
  const score = json.fields.find((field) => field.name.includes(t('en', 'card.score')));
  assert.ok(score, 'no score field');
  assert.match(score.value, new RegExp(`${result.score} / 100`));
  const blocks = score.value.match(/[█░]{10}/g) ?? [];
  assert.equal(blocks.length, 1, 'the bar must be ten blocks');
  assert.equal(blocks[0], bar(result.score, 100, 10));
  const fixes = json.fields.find((field) => field.name.includes(t('en', 'card.threeFixes')));
  const lines = fixes.value.split('\n').filter(Boolean);
  assert.ok(lines.length >= 1 && lines.length <= 3, `${lines.length} fixes`);
  for (const line of lines) assert.match(line, /^\d\. /, 'each fix sits on its own line');
  assert.doesNotMatch(text(json), /e\.g\./);
});

test('the before-and-after card: two rows, each with its label and its score', () => {
  const json = beforeAfterCard('en', { host: 'ada.example', before: 62, after: 91 }).toJSON();
  assert.equal(json.title, `${S.mark} ${t('en', 'compare.title')}`);
  const before = json.fields.find((field) => field.name.includes(t('en', 'card.before')));
  const after = json.fields.find((field) => field.name.includes(t('en', 'card.after')));
  assert.ok(before && after, 'one row is missing');
  assert.match(before.value, /62 \/ 100/);
  assert.match(after.value, /91 \/ 100/);
  assert.equal(before.value.split('\n')[1], bar(62, 100, 10));
  assert.equal(after.value.split('\n')[1], bar(91, 100, 10));
  const de = beforeAfterCard('de', { host: 'ada.example', before: 62, after: 91 }).toJSON();
  assert.match(text(de), /Vorher/);
  assert.match(text(de), /Nach den drei Korrekturen/);
});
