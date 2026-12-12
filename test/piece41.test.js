// Piece 41: the one main panel, the rating after a close, the staff week,
// the SLA ping, the three-path welcome, and the knowledge the bot reads.
// No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ACCENT, C, S } from '../src/ui/theme.js';
import { buildPanelPayload, PANEL_FLAGS } from '../src/ui/panel.js';
import { mainSpec, mainPayload, panelSignature, ensureMainPanel, commandsSpec, linksSpec, staffSpec, statusSpec, MAIN_IDS } from '../src/features/main-panel.js';
import { ratingRow, ratingSpec, ratingSummary, staffOfWeek, leaderboardSpec, takeRating } from '../src/features/ticket-rating.js';
import { dueForPing, slaSpec, SLA_MS } from '../src/features/sla.js';
import { welcomeSpec, JOIN_STAFF_ID } from '../src/features/welcome.js';
import { designEntry, readDesignLibrary, DOCS_FILE } from '../src/knowledge/live.js';
import { commandKnowledge } from '../src/knowledge/commands.js';
import { mergeExtra, pageById, searchKnowledge } from '../src/knowledge/search.js';
import { COMMAND_NAMES, commandPayloads } from '../src/commands/index.js';
import { SECTIONS } from '../src/commands/definitions.js';
import { supportSpec } from '../src/commands/support.js';
import { strings, t } from '../src/i18n.js';
import { createStore } from '../src/store.js';

const LANGS = ['en', 'de'];
const GUILD = '1580588452624212041';

function json(payload = {}) {
  return JSON.parse(JSON.stringify(payload));
}

function fakeChannel() {
  const messages = new Map();
  let sent = 0;
  const channel = {
    sentCount: () => sent,
    send: async (payload) => {
      sent += 1;
      const message = {
        id: `m${sent}`,
        author: { bot: true },
        components: payload.components ?? [],
        edit: async (next) => {
          message.components = next.components ?? message.components;
          message.edited = (message.edited ?? 0) + 1;
        },
      };
      messages.set(message.id, message);
      return message;
    },
    messages: {
      fetch: async (query) => (typeof query === 'string' ? messages.get(query) ?? null : messages),
    },
  };
  return channel;
}

// ------------------------------------------------------------- the main panel

test('the main panel is one gold container with six buttons and a language menu', () => {
  for (const lang of LANGS) {
    const payload = json(mainPayload(lang));
    assert.equal(payload.flags, PANEL_FLAGS, `${lang}: not a component message`);
    const container = payload.components[0];
    assert.equal(container.type, 17, `${lang}: no container`);
    assert.equal(container.accent_color, ACCENT, `${lang}: not the theme gold`);
    const text = JSON.stringify(container);
    for (const id of ['support:human', 'support:assistant', 'main:status', 'main:links', 'main:staff', 'support:cmds']) {
      assert.ok(text.includes(id), `${lang}: the panel has no ${id} button`);
    }
    assert.ok(text.includes('main:lang'), `${lang}: no language menu`);
    assert.ok(text.includes('"en"') && text.includes('"de"'), `${lang}: the language menu is not EN and DE`);
    assert.equal(payload.files?.length, 1, `${lang}: one small picture, not more`);
    assert.ok(String(payload.files[0].name).endsWith('.png'));
  }
});

test('the same panel is edited after a restart, never posted twice', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-main-'));
  const store = createStore({ dir });
  const channel = fakeChannel();

  const first = await ensureMainPanel(channel, { store, guildId: GUILD, lang: 'en' });
  assert.equal(first.status, 'posted');
  assert.equal(channel.sentCount(), 1);
  assert.ok(store.ids(GUILD)['message.main'], 'the message id is not saved');

  // A second boot finds the message and leaves it alone.
  const again = await ensureMainPanel(channel, { store, guildId: GUILD, lang: 'en' });
  assert.equal(again.status, 'skipped');
  assert.equal(channel.sentCount(), 1, 'a second boot posted a second panel');

  // A changed panel edits the saved message.
  const changed = await ensureMainPanel(channel, { store, guildId: GUILD, lang: 'de' });
  assert.equal(changed.status, 'edited');
  assert.equal(channel.sentCount(), 1, 'the edit made a new message');
  assert.equal(changed.id, first.id);

  const sig = panelSignature(mainPayload('en'));
  assert.notEqual(sig, panelSignature(mainPayload('de')));
  assert.equal(sig, panelSignature(mainPayload('en')));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('status, links, staff and the command list are cards with real buttons', () => {
  for (const lang of LANGS) {
    const status = json(buildPanelPayload(statusSpec(lang, { uptimeMs: 1000, pingMs: 40, version: '1.28.0', ticketsOpen: 2 }), 0, null));
    assert.equal(status.components[0].accent_color, ACCENT, `${lang}: the status card lost the gold`);
    assert.match(JSON.stringify(status.components), /status/, `${lang}: no status link`);

    const links = json(buildPanelPayload(linksSpec(lang), 0, null));
    assert.match(JSON.stringify(links.components), /#check/, `${lang}: no check link`);

    const staff = json(buildPanelPayload(staffSpec(lang, { open: 1, waiting: 1, avgFirstMs: 60_000, rating: { count: 2, average: 4 }, saved: 3 }), 0, null));
    const staffText = JSON.stringify(staff.components);
    assert.match(staffText, /staff:board/, `${lang}: no staff board button`);

    const board = json(buildPanelPayload(leaderboardSpec(lang, [{ id: '1', name: 'Ada', closed: 3, claimed: 1 }]), 0, null));
    assert.match(JSON.stringify(board.components), /Ada/, `${lang}: the board has no name`);
  }
});

test('the command list shows only commands that exist', () => {
  const total = SECTIONS.reduce((sum, group) => sum + group.commands.length, 0);
  assert.equal(total, COMMAND_NAMES.length, 'the groups and the registry disagree');
  for (const lang of LANGS) {
    for (const group of SECTIONS) {
      const text = JSON.stringify(json(buildPanelPayload(commandsSpec(lang, group.key), 0, null)).components);
      for (const name of group.commands) assert.ok(text.includes(`/${name}`), `${lang}: /${name} is missing from ${group.key}`);
    }
  }
  const text = JSON.stringify(json(buildPanelPayload(commandsSpec('en', 'start'), 0, null)).components);
  assert.ok(!text.includes('/help'), 'the command list still shows /help');
  assert.ok(text.includes('main:group'), 'the group menu is missing');
});

// ---------------------------------------------------------------- the rating

test('a rating is five buttons, one press, one save', () => {
  const row = json(ratingRow('chan-1'));
  const buttons = row.components;
  assert.equal(buttons.length, 5);
  assert.deepEqual(
    buttons.map((button) => button.custom_id),
    ['rate:chan-1:1', 'rate:chan-1:2', 'rate:chan-1:3', 'rate:chan-1:4', 'rate:chan-1:5'],
  );

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-rate-'));
  const store = createStore({ dir });
  assert.deepEqual(takeRating({ id: 'rate:chan-1:4' }), { ok: true, ticketId: 'chan-1', stars: 4 });
  assert.equal(takeRating({ id: 'rate:chan-1:9' }).ok, false, 'six stars must not pass');
  assert.equal(takeRating({ id: 'nope' }).ok, false);

  const first = store.addTicketRating(GUILD, { ticketId: 'chan-1', stars: 5, by: 'member-1' });
  assert.equal(first.ok, true);
  const again = store.addTicketRating(GUILD, { ticketId: 'chan-1', stars: 1, by: 'member-1' });
  assert.equal(again.ok, false, 'one rating per ticket and member');
  assert.equal(again.reason, 'once');
  store.addTicketRating(GUILD, { ticketId: 'chan-2', stars: 3, by: 'member-2' });

  const summary = ratingSummary(store.ticketRatings(GUILD));
  assert.equal(summary.count, 2);
  assert.equal(summary.average, 4);

  // The card in both languages, with the five buttons.
  for (const lang of LANGS) {
    const payload = json(buildPanelPayload(ratingSpec(lang, { ticketId: 'chan-1', number: 7 }), 0, null));
    assert.equal(payload.components[0].accent_color, ACCENT);
    assert.match(JSON.stringify(payload.components), /rate:chan-1:5/, `${lang}: no rating buttons`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the staff of the week counts closed tickets of the last seven days', () => {
  const now = Date.now();
  const items = [
    { id: 1, claimedBy: 'a', claimedAt: now - 86_400_000, closedBy: 'a', closedAt: now - 3_600_000 },
    { id: 2, closedBy: 'a', closedAt: now - 2 * 86_400_000 },
    { id: 3, closedBy: 'b', closedAt: now - 86_400_000 },
    { id: 4, closedBy: 'b', closedAt: now - 30 * 86_400_000 },
    { id: 5, closedBy: 'c', closedAt: now - 40 * 86_400_000 },
  ];
  const rows = staffOfWeek(items, { now });
  assert.deepEqual(rows.map((row) => row.id), ['a', 'b']);
  assert.equal(rows[0].closed, 2);
  assert.equal(rows[0].claimed, 1);
  assert.equal(rows[1].closed, 1, 'a ticket of last month must not count');
  assert.deepEqual(staffOfWeek([], { now }), []);
  const named = staffOfWeek(items, { now, names: { a: 'Ada' } });
  assert.equal(named[0].name, 'Ada');
});

// ------------------------------------------------------------------- the SLA

test('the SLA finds a quiet ticket once, and never a claimed one', () => {
  const now = Date.now();
  const rooms = {
    quiet: { userId: 'u1', openedAt: now - SLA_MS - 1000 },
    answered: { userId: 'u2', openedAt: now - SLA_MS - 1000, answered: true },
    young: { userId: 'u3', openedAt: now - 60_000 },
    pinged: { userId: 'u4', openedAt: now - SLA_MS - 1000, slaAt: now - 1000 },
  };
  const due = dueForPing(rooms, { now });
  assert.deepEqual(due.map((row) => row.channelId), ['quiet']);
  assert.ok(due[0].minutes >= 15);
  assert.deepEqual(dueForPing(rooms, { now: now - 5 * 60_000 }).map((row) => row.channelId), []);
  assert.deepEqual(dueForPing({}, { now }), []);

  for (const lang of LANGS) {
    const payload = json(buildPanelPayload(slaSpec(lang, { minutes: 20, channel: 'c1', mention: '<@&42>' }), 0, null));
    assert.equal(payload.components[0].accent_color, ACCENT);
    assert.match(JSON.stringify(payload.components), /@&42/, `${lang}: the ping is missing`);
  }
});

// ------------------------------------------------------------- the welcome

test('a new member gets one message with three ways in', () => {
  for (const lang of LANGS) {
    const payload = json(buildPanelPayload(welcomeSpec(lang), 0, null));
    const text = JSON.stringify(payload.components);
    // Piece 42: the help path now starts with the three questions.
    assert.ok(text.includes('join:help'), `${lang}: no help path`);
    assert.ok(text.includes(JOIN_STAFF_ID), `${lang}: no staff path`);
    assert.ok(text.includes('/build'), `${lang}: no site path`);
    const buttons = payload.components[0].components.filter((entry) => entry.type === 1);
    assert.equal(buttons.flatMap((row) => row.components).length, 3, `${lang}: more or fewer than three paths`);
  }
});

// ------------------------------------------------------------- the knowledge

test('the design library on disk becomes knowledge, when it is there', () => {
  assert.equal(DOCS_FILE, 'docs/design-library.md');
  const entry = designEntry('# Uplift design library\n\nThe one look.\n\n- Ink `#0B0B0C`\n- Gold `#E6D6B8`\n');
  assert.equal(entry.id, 'design-library');
  assert.equal(entry.title, 'Uplift design library');
  assert.equal(entry.quote, 'The one look.');
  assert.deepEqual(entry.lines, ['Ink `#0B0B0C`', 'Gold `#E6D6B8`']);
  assert.match(entry.url, /#designs$/);

  // The real file of the repo is read, and it teaches the design words.
  const real = readDesignLibrary();
  assert.ok(real && real.lines.length >= 5, 'docs/design-library.md is missing or empty');
  const added = mergeExtra([{ ...real, id: 'design-library-test' }], { source: 'docs' });
  assert.equal(added, 1);
  const page = pageById('design-library-test');
  assert.equal(page.source, 'docs');
  const found = searchKnowledge('gold ink palette design');
  assert.ok(found.some((row) => row.entry.id === 'design-library-test'), 'the library is not findable');

  assert.equal(readDesignLibrary({ file: 'docs/no-such-file.md' }), null, 'a missing file must be quiet');
});

test('the command list is knowledge, and every command is in it', () => {
  const pages = commandKnowledge(commandPayloads());
  const all = pages.find((page) => page.id === 'commands');
  assert.ok(all, 'no command page');
  assert.equal(all.lines.length, COMMAND_NAMES.length);
  for (const name of COMMAND_NAMES) assert.ok(all.lines.some((line) => line.startsWith(`/${name} `)), `/${name} is missing`);
  assert.equal(pages.length, COMMAND_NAMES.length + 1);
  assert.ok(pages.every((page) => page.de && page.de.quote), 'a command has no German line');

  mergeExtra(pages, { source: 'commands' });
  const found = searchKnowledge('which command saves an answer answers');
  assert.ok(found.some((row) => row.entry.id === 'cmd-answers'), 'the command list does not find /answers');
});

// -------------------------------------------------------------- the two rules

test('no cross mark is left in any text of the bot', () => {
  assert.equal(S.cross, '○');
  assert.ok(!JSON.stringify(strings).includes('✕'), 'a text still carries a cross');
  assert.ok(!JSON.stringify(strings).includes('✖'), 'a text still carries a cross');
  const files = ['src/ui/theme.js', 'src/features/ticket-flow.js', 'src/ui/embeds.js'];
  for (const file of files) assert.ok(!fs.readFileSync(file, 'utf8').includes('✕'), `${file} still draws a cross`);
});

test('both languages carry every new text, and /support is the door', () => {
  const keys = (table, prefix = '') =>
    Object.entries(table).flatMap(([key, value]) => {
      const full = prefix ? `${prefix}.${key}` : key;
      return value && typeof value === 'object' ? keys(value, full) : [full];
    });
  const en = new Set(keys(strings.en));
  const de = new Set(keys(strings.de));
  for (const key of ['main.title', 'main.ticket', 'main.staff', 'rate.title', 'sla.title', 'join.help', 'cmds.title']) {
    assert.ok(en.has(key), `the English text ${key} is missing`);
    assert.ok(de.has(key), `the German text ${key} is missing`);
  }
  assert.match(t('de', 'main.languageSet', { lang: 'Deutsch' }), /Deutsch/);
  const panel = JSON.stringify(json(buildPanelPayload(supportSpec('en'), 0, null)).components);
  assert.ok(panel.includes('support:human'));
  assert.ok(!commandPayloads().some((payload) => payload.name === 'help'), '/help is still registered');
  assert.equal(C.gold, ACCENT);
});

test('a member language is saved, and the server language stays the default', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-lang-'));
  const store = createStore({ dir });
  assert.equal(store.languageFor(GUILD, 'u1'), 'en');
  store.setMemberLanguage(GUILD, 'u1', 'de');
  assert.equal(store.languageFor(GUILD, 'u1'), 'de');
  assert.equal(store.languageFor(GUILD, 'u2'), 'en', 'a second member is not changed');
  assert.equal(store.language(GUILD), 'en', 'the server language must not change');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the router loads, and every new button has a home', async () => {
  const router = await import('../src/features/ui-router.js');
  assert.equal(typeof router.handleUiInteraction, 'function');
  const routerText = fs.readFileSync('src/features/ui-router.js', 'utf8');
  const flowText = fs.readFileSync('src/features/ticket-flow.js', 'utf8');
  for (const id of ['main:status', 'main:links', 'main:staff', 'support:cmds', 'main:lang', 'main:group', 'staff:board', 'staff:refresh', 'join:staff', 'rate:']) {
    assert.ok(routerText.includes(id), `${id} has no handler in ui-router.js`);
  }
  assert.ok(flowText.includes(MAIN_IDS.ticket), 'the ticket button is not routed by the ticket flow');
  assert.ok(routerText.includes('applyModal'), 'the staff path does not open the team form');
});

test('the upgrade is written down, with its sources', () => {
  const text = fs.readFileSync('docs/what-we-added.md', 'utf8');
  assert.match(text, /main panel/i);
  assert.match(text, /https:\/\//, 'no source URL');
  assert.match(text, /not confirmed/i, 'a claim without a source is not marked');
  assert.match(text, /Top three things staff must do/i);
});
