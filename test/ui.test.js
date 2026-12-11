// Design checks: one accent, one footer, no wall of text, working pagination
// and a confirm step that does nothing when it expires.

import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSite } from '../src/score.js';
import {
  auditCard,
  card,
  colorsCard,
  confirmCard,
  errorCard,
  fixCard,
  helpCard,
  listCard,
  okCard,
  scoreCard,
  statCard,
  themeCard,
  ticketCard,
  welcomeCard,
  welcomePreviewCard,
} from '../src/ui/embeds.js';
import { askConfirm, dangerButton, navRow, primaryButton, quietButton } from '../src/ui/components.js';
import { getPage, pageCount, paginate, registerPage } from '../src/ui/pages.js';
import { DESIGNS, FOOTER, PALETTE, S, TONE, bar, divider, hex, meter } from '../src/ui/theme.js';
import { strings, flattenKeys, t } from '../src/i18n.js';
import { HIDDEN_ALIASES, SECTIONS } from '../src/commands/definitions.js';
import { COMMAND_NAMES } from '../src/commands/index.js';

const BAD_HTML = `<!doctype html><html><head><title>Shop</title></head><body>
  <h1>Shop</h1><h3>Skip</h3><img src="a.png"><form><input id="q"></form><p>text</p></body></html>`;

const good = analyzeSite({
  url: 'https://example.com',
  html: BAD_HTML,
  bytes: 500,
  contentType: 'text/html',
});

const GROUPS = SECTIONS.map((section) => ({
  key: section.key,
  lines: section.commands.map((name) => `**/${name}** — ${name}`),
}));

function allCards() {
  const member = { displayName: 'Nora', toString: () => '<@1>', user: { username: 'nora' } };
  return [
    ['card', card({ title: 'A card', intro: 'One line.', fields: [{ name: 'Field', value: 'Value' }] })],
    ['listCard', listCard({ title: 'A list', intro: 'Intro.', lines: ['a', 'b'], page: 0, pages: 2 })],
    ['errorCard', errorCard('en', 'Something broke.')],
    ['okCard', okCard('en', 'Done', 'All good.')],
    ['confirmCard', confirmCard({ title: 'Sure?', body: 'Kick?' })],
    ['scoreCard', scoreCard('en', good)],
    ['auditCard', auditCard('en', good)],
    ['fixCard', fixCard('en', good)],
    ['helpCard', helpCard('en', 'start', GROUPS)],
    ['themeCard', themeCard('en', DESIGNS[2])],
    ['colorsCard', colorsCard('en')],
    ['welcomeCard', welcomeCard('en', member)],
    ['welcomePreviewCard', welcomePreviewCard('en', member)],
    ['ticketCard', ticketCard('en', member)],
    ['statCard', statCard('en', { title: 'Numbers', intro: 'Now.', rows: [['A', '1'], ['B', '2']], note: 'Note' })],
    ['germanCard', card({ lang: 'de', title: 'Karte', intro: 'Eine Zeile.', fields: [{ name: 'Feld', value: 'Wert' }] })],
  ];
}

test('every card uses the design: one accent, the footer, a timestamp, a mark', () => {
  for (const [label, embed] of allCards()) {
    const json = embed.toJSON();
    assert.ok(
      [TONE.calm, TONE.ok, TONE.error, TONE.quiet].includes(json.color),
      `${label}: colour ${json.color} is not from the palette`,
    );
    assert.equal(json.footer.text, FOOTER, `${label}: wrong footer`);
    assert.ok(json.timestamp, `${label}: no timestamp`);
    assert.match(json.title, /^◆ /, `${label}: title has no mark`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(JSON.stringify(json)), `${label}: contains an emoji`);
  }
  // Content cards use the gold accent. Green marks a pass, red an error. Nothing else.
  for (const [label, embed] of allCards()) {
    if (label === 'errorCard') continue;
    assert.ok([TONE.calm, TONE.ok].includes(embed.toJSON().color), `${label}: accent is not gold or green`);
  }
  assert.equal(okCard('en', 'a', 'b').toJSON().color, TONE.ok);
  assert.equal(errorCard('en', 'x').toJSON().color, TONE.error);
});

test('no card is a wall of text and no reply passes 4000 characters', () => {
  for (const [label, embed] of allCards()) {
    const json = embed.toJSON();
    const size =
      (json.title?.length ?? 0) +
      (json.description?.length ?? 0) +
      (json.fields ?? []).reduce((sum, field) => sum + field.name.length + field.value.length, 0) +
      FOOTER.length;
    assert.ok(size < 4000, `${label}: ${size} characters`);
    assert.ok((json.fields ?? []).length <= 25, `${label}: too many fields`);
    for (const field of json.fields ?? []) {
      assert.ok(field.value.length <= 1024, `${label}: field over 1024 characters`);
      assert.match(field.name, /^▸ /, `${label}: field without mark`);
    }
  }

  // A long list is clipped by the card, not sent as one huge message.
  const long = listCard({
    title: 'Long',
    intro: 'Intro.',
    lines: Array.from({ length: 40 }, (_, index) => `${index}. ${'x'.repeat(200)}`),
    page: 0,
    pages: 3,
  }).toJSON();
  const size = (long.description?.length ?? 0) + (long.fields ?? []).reduce((sum, f) => sum + f.value.length, 0);
  assert.ok(size < 4000, `long list is ${size} characters`);
});

test('every card keeps the one shape: a marked title, a bold headline, a thin rule', () => {
  const json = card({ title: 'Title', intro: 'Short intro.' }).toJSON();
  assert.equal(json.title, '◆ Title');
  assert.equal(json.description, `**Short intro.**\n${divider(18)}`);
  assert.match(divider(18), /^─+$/);
});

test('numbers read at a glance: monospace score and a bar', () => {
  assert.equal(bar(91, 100, 10), '█████████░');
  assert.equal(bar(100, 100, 10), '██████████');
  assert.equal(bar(0, 100, 10), '░░░░░░░░░░');
  assert.equal(bar(3, 3, 3), '██████'.slice(0, 3));
  assert.equal(meter(91), '`91` █████████░');
  assert.ok(meter(5).startsWith('` 5`'));
});

test('the theme carries the four designs and the six palette values', () => {
  assert.deepEqual(
    DESIGNS.map((design) => design.name),
    ['Quiet', 'Editorial', 'Noir', 'Soft'],
  );
  assert.equal(PALETTE.length, 6);
  assert.equal(hex(0xc08a2e), '#C08A2E');
  for (const entry of PALETTE) assert.match(hex(entry.color), /^#[0-9A-F]{6}$/);
  for (const lang of ['en', 'de']) {
    for (const design of DESIGNS) {
      assert.notEqual(t(lang, `themes.design.${design.key}`), `themes.design.${design.key}`);
    }
  }
});

test('pagination splits, counts and remembers its page', () => {
  assert.equal(pageCount(25, 5), 5);
  assert.equal(pageCount(0, 5), 1);
  assert.equal(paginate(Array.from({ length: 25 }, (_, i) => i), 5).length, 5);
  assert.deepEqual(paginate([], 5), [[]]);

  const id = registerPage({ render: (page) => card({ title: `Page ${page}` }), userId: 'u1', pages: 3 });
  const entry = getPage(id);
  assert.ok(entry);
  assert.equal(entry.pages, 3);
  assert.equal(entry.userId, 'u1');
  assert.equal(getPage(id).render(1).toJSON().title, '◆ Page 1');
  assert.equal(getPage('nope'), null);

  const first = navRow(id, 0, 3, 'en').toJSON().components;
  assert.equal(first[0].disabled, true, 'back must be off on page one');
  assert.equal(first[1].disabled, false);
  assert.equal(first[1].custom_id, `page:${id}:1`);

  const last = navRow(id, 2, 3, 'en').toJSON().components;
  assert.equal(last[1].disabled, true, 'next must be off on the last page');
  assert.equal(last[0].custom_id, `page:${id}:1`);
});

test('buttons have clear labels and the right styles', () => {
  assert.equal(primaryButton('a', 'Go').toJSON().style, 1);
  assert.equal(quietButton('b', 'Back').toJSON().style, 2);
  assert.equal(dangerButton('c', 'Ban').toJSON().style, 4);
  assert.equal(dangerButton('c', 'Ban', true).toJSON().disabled, true);
});

test('the confirm step runs only on Confirm and does nothing when it expires', async () => {
  const answered = fakeInteraction('confirm');
  assert.equal(
    await askConfirm(answered, { lang: 'en', title: 'Kick?', body: 'Really?' }),
    true,
  );
  assert.ok(answered.replied, 'the question must be sent first');

  const cancelled = fakeInteraction('cancel');
  assert.equal(await askConfirm(cancelled, { lang: 'en', title: 'Kick?', body: 'Really?' }), false);

  const expired = fakeInteraction('timeout');
  assert.equal(await askConfirm(expired, { lang: 'en', title: 'Kick?', body: 'Really?' }), false);
  assert.ok(expired.edited, 'the question must be replaced when it expires');
});

function fakeInteraction(mode) {
  const state = {
    user: { id: 'u1' },
    replied: false,
    deferred: false,
    edited: null,
    payload: null,
    async reply(payload) {
      state.replied = true;
      state.payload = payload;
      return payload;
    },
    async fetchReply() {
      return {
        awaitMessageComponent: async () => {
          if (mode === 'timeout') throw new Error('Collector received no interactions');
          const yesId = state.payload.components[0].toJSON?.().components?.[0]?.custom_id ??
            state.payload.components[0].components[0].custom_id;
          const noId = state.payload.components[0].toJSON?.().components?.[1]?.custom_id ??
            state.payload.components[0].components[1].custom_id;
          return {
            customId: mode === 'confirm' ? yesId : noId,
            update: async () => {},
          };
        },
      };
    },
    async editReply(payload) {
      state.edited = payload;
      return payload;
    },
  };
  return state;
}

test('the help groups cover every visible command exactly once', () => {
  const listed = SECTIONS.flatMap((section) => section.commands);

  // v1.12.0: a hidden alias works but is not in a list. /help is /support.
  const visible = COMMAND_NAMES.filter((name) => !HIDDEN_ALIASES.includes(name));
  assert.deepEqual([...listed].sort(), [...visible].sort());
  for (const name of HIDDEN_ALIASES) assert.ok(COMMAND_NAMES.includes(name), `${name} must stay registered`);
  assert.equal(new Set(listed).size, listed.length, 'a command is listed twice');
  for (const section of SECTIONS) {
    assert.ok(section.commands.length > 0, `empty group ${section.key}`);
  }
});

test('the audit card shows all ten checks, ticked or crossed', () => {
  const json = auditCard('en', good).toJSON();
  const checks = json.fields.find((field) => field.name.includes('Every check'));
  assert.ok(checks, 'no check field');
  const lines = checks.value.split('\n').filter((line) => line.startsWith('✓') || line.startsWith('○'));
  assert.equal(lines.length, 10, `found ${lines.length} checks`);
  assert.ok(lines.some((line) => line.startsWith('○')), 'a broken page must show hollow circles');
});

test('German has every key and every card renders in German', () => {
  assert.deepEqual(flattenKeys(strings.de), flattenKeys(strings.en));
  for (const key of flattenKeys(strings.en)) {
    assert.notEqual(t('de', key, { demo: 'x' }), key, `missing ${key}`);
  }
  for (const [, embed] of allCards()) {
    assert.equal(embed.toJSON().footer.text, FOOTER);
  }
});

test('the marks are unicode shapes, not emoji', () => {
  const marks = Object.values(S).join('');
  assert.ok(marks.includes('◆') && marks.includes('▸') && marks.includes('█') && marks.includes('░'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(marks), 'a mark is an emoji');
});
