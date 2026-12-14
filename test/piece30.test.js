// Piece 30 (v1.27.0): the ranked cards and the price card, with their buttons.
import test from 'node:test';
import assert from 'node:assert/strict';

import { priceCard, rankCard } from '../src/ui/embeds.js';
import { SITE_ANCHORS, siteRows } from '../src/ui/components.js';
import { leaderboardSpec } from '../src/commands/profile.js';
import { t } from '../src/i18n.js';

const text = (payload) => JSON.stringify(payload);

function buttonsOf(rows = []) {
  return rows.flatMap((row) => (row.toJSON ? row.toJSON().components : row.components ?? []));
}

test('the wall and the leaderboard: a ranked list with the bar and the own place', () => {
  const rows = Array.from({ length: 12 }, (_, index) => ({ id: `member${index}`, name: `member${index}`, value: 300 - index * 10 }));
  const cardJson = rankCard('en', { title: 'The wall', intro: 'Top ten.', rows: rows.slice(0, 10), mine: 'member3' }).toJSON();
  const list = cardJson.fields[0].value.split('\n');
  assert.equal(list.length, 10, 'the card shows the top ten');
  for (const line of list) assert.match(line, /[◆◇]{8}/, 'every place carries the bar');
  assert.match(list[3], /^▸ /, 'the own place is marked');
  assert.match(list[3], /\*\*member3\*\*/);

  const board = leaderboardSpec('en', {
    entries: rows.map((row) => ({ id: row.id, xp: row.value })),
    nameOf: (id) => id,
    myPlace: 4,
    myTotal: 12,
    myId: 'member3',
  });
  const first = board.pages[0].sections[0].value.split('\n');
  assert.equal(first.length, 10, 'the leaderboard puts ten on a page');
  for (const line of first) assert.match(line, /[◆◇]{8}/, 'every place carries the bar');
  assert.match(first[3], /^▸ /, 'the own place is marked');
});

test('the price card and the free page: one big price line, the promise, two buttons', () => {
  for (const [free, price] of [[false, '24.99 €'], [true, '0 €']]) {
    const json = priceCard('en', { free }).toJSON();
    const line = json.fields.find((field) => field.name.includes(t('en', 'card.priceField')));
    assert.ok(line.value.startsWith(`**${price}**`), `${price}: no big price line`);
    assert.doesNotMatch(line.value, /##/, 'a heading does not render inside a field');
    assert.match(text(json), /Free to look/);
    const rows = siteRows('en', ['free', 'code']);
    assert.equal(rows.length, 1, 'two buttons fit in one row');
    const buttons = buttonsOf(rows);
    assert.equal(buttons.length, 2);
    assert.deepEqual(buttons.map((button) => button.label), [t('en', 'action.free'), t('en', 'action.code')]);
  }
});

test('the site buttons: four words, two per row, never more than five, with the site links', () => {
  const site = 'https://uplift.example';
  for (const lang of ['en', 'de']) {
    const rows = siteRows(lang, ['check', 'demo', 'free', 'code'], { site, lead: { toJSON: () => ({ components: [{ label: 'Lead' }] }) } });
    assert.ok(rows.length <= 3, `${lang}: too many rows`);
    const buttons = buttonsOf(rows);
    assert.ok(buttons.length <= 5, `${lang}: ${buttons.length} buttons`);
    assert.equal(buttons.length, 5);
    for (const row of rows) assert.ok(buttonsOf([row]).length <= 2, 'more than two in a row');
    const links = buttons.filter((button) => button.url).map((button) => button.url);
    assert.ok(links.includes(`${site}${SITE_ANCHORS.check}`));
    assert.ok(links.includes(`${site}${SITE_ANCHORS.demo}`));
    assert.ok(links.includes(`${site}${SITE_ANCHORS.code}`));
    assert.notEqual(t(lang, 'action.check'), 'action.check');
    assert.notEqual(t(lang, 'action.demo'), 'action.demo');
    assert.notEqual(t(lang, 'action.free'), 'action.free');
    assert.notEqual(t(lang, 'action.code'), 'action.code');
  }
});
