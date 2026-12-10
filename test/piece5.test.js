// Piece 5: self roles, applications, events, giveaways, the close flow with a
// reason and a transcript, ticket stats and the welcome variants.
// No Discord connection: every panel, form and parser is checked offline.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import { rolesSpec, currentSelfRoles } from '../src/commands/roles.js';
import { applyModal, APPLY_MODAL_ID } from '../src/commands/apply.js';
import { parseStart, eventSpec, eventsSpec, eventLink } from '../src/commands/events.js';
import { giveawaySpec, pickWinner, ENTRY_WINDOW_MS } from '../src/features/giveaways.js';
import { applySpec, APPLY_WINDOW_MS } from '../src/features/applications.js';
import {
  TICKET_CLOSE_ID,
  TICKET_READ_ONLY_MS,
  TICKET_REASON_MODAL,
  buildTranscript,
  closeReasonModal,
  isTicketChannel,
  ticketName,
} from '../src/features/tickets.js';
import { SELF_ROLES } from '../src/features/member-roles.js';
import { buildPanelPayload, PANEL_FLAGS } from '../src/ui/panel.js';
import { statsOf } from '../src/commands/tickets.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { createStore } from '../src/store.js';
import { flattenKeys, strings, t } from '../src/i18n.js';
import en5 from '../src/i18n/en.part5.js';
import de5 from '../src/i18n/de.part5.js';

const LANGS = ['en', 'de'];
const GUILD = '1580588452624212041';

function panelJson(spec) {
  return JSON.stringify(buildPanelPayload(spec, 0, null));
}

function textsOf(payload) {
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.content === 'string') found.push(node.content);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk((payload.components ?? []).map((entry) => (entry.toJSON ? entry.toJSON() : entry)));
  return found.join(' ');
}

// The room a close leaves behind: messages, authors, one embed, one file.
function fakeRoom(messages) {
  return {
    name: 'ticket-owner',
    messages: {
      fetch: async () => new Map(messages.map((message, index) => [String(index), message])),
    },
  };
}

test('the six v1.6.0 commands are registered', () => {
  for (const name of ['roles', 'apply', 'event', 'events', 'giveaway', 'ticket-stats']) {
    assert.ok(COMMAND_NAMES.includes(name), `/${name} is not registered`);
  }
});

test('the roles panel lists every self role and marks the ones the member has', () => {
  for (const lang of LANGS) {
    const spec = rolesSpec(lang, { current: ['owner'], guildName: 'Uplift' });
    const menu = spec.menus[0].components[0].toJSON();
    assert.deepEqual(
      menu.options.map((option) => option.value),
      SELF_ROLES.map((role) => role.key),
      `${lang}: the menu must hold every self role`,
    );
    for (const option of menu.options) {
      assert.ok(option.label.length > 0 && option.description.length > 0, `${lang}: bare role option`);
    }
    const payload = buildPanelPayload(spec, 0, null);
    assert.equal(payload.flags, PANEL_FLAGS, `${lang}: the roles answer must be a panel`);
    assert.ok(payload.files?.[0]?.name?.endsWith('.png'), `${lang}: the roles panel has no picture`);
    assert.match(textsOf(payload), /✓/, `${lang}: the role the member has is not ticked`);
  }
});

test('the member roles are read from the cache, not from the interaction', () => {
  const member = {
    roles: {
      cache: new Map([['1', { id: '1', name: SELF_ROLES[0].name }], ['2', { id: '2', name: 'Member' }]]),
    },
  };
  assert.deepEqual(currentSelfRoles(member), [SELF_ROLES[0].key]);
  assert.deepEqual(currentSelfRoles(null), []);
});

test('the application form asks four questions and the card shows the answers', () => {
  for (const lang of LANGS) {
    const modal = applyModal(lang);
    assert.equal(modal.custom_id, APPLY_MODAL_ID);
    const fields = modal.components.flatMap((row) => row.components);
    assert.deepEqual(
      fields.map((field) => field.custom_id),
      ['name', 'experience', 'why', 'link'],
    );
    for (const field of fields) {
      assert.ok(field.label.length > 0 && field.label.length <= 45, `${lang}: bad label`);
      assert.ok(field.max_length > 0 && field.max_length <= 1024, `${lang}: bad max length`);
    }
    assert.equal(fields.filter((field) => field.required).length, 3, `${lang}: three answers are required`);

    const spec = applySpec(lang, {
      id: 3,
      userId: '42',
      name: 'Ann',
      experience: 'I ran a shop site for four years.',
      why: 'I like tidy pages and I answer fast.',
      link: 'https://example.com',
      status: 'open',
    });
    const payload = buildPanelPayload(spec, 0, null);
    const json = JSON.stringify(payload);
    assert.match(json, /apply:accept:3/, `${lang}: no accept button`);
    assert.match(json, /apply:decline:3/, `${lang}: no decline button`);
    assert.match(textsOf(payload), /Ann/, `${lang}: the name is missing`);

    const decided = buildPanelPayload(applySpec(lang, { id: 3, userId: '42', status: 'accepted' }), 0, null);
    assert.doesNotMatch(JSON.stringify(decided), /apply:(accept|decline):3/, `${lang}: a decided card keeps its buttons`);
  }
  assert.equal(APPLY_WINDOW_MS, 24 * 60 * 60 * 1000);
});

test('an event time is read from both formats and a bad time is refused', () => {
  const iso = parseStart('2026-12-20 18:00');
  const german = parseStart('20.12.2026 18:00');
  assert.ok(iso instanceof Date && !Number.isNaN(iso.getTime()));
  assert.equal(iso.toISOString(), german.toISOString());
  assert.equal(iso.toISOString(), '2026-12-20T18:00:00.000Z');
  assert.equal(parseStart('not a date'), null);
  assert.equal(parseStart(''), null);
});

test('the event card and the event list carry the link and the yes count', () => {
  const start = parseStart('2026-12-20 18:00');
  for (const lang of LANGS) {
    const spec = eventSpec(lang, {
      guildId: GUILD,
      title: 'Design talk',
      start,
      place: '#design-talk',
      description: 'One hour, three pages.',
      link: eventLink(GUILD, '77'),
    });
    const json = panelJson(spec);
    assert.match(json, /discord\.com\/events\/1580588452624212041\/77/, `${lang}: no event link`);
    assert.match(json, /<t:1797789600/, `${lang}: the time is not a Discord timestamp`);
    assert.ok(buildPanelPayload(spec, 0, null).files?.[0]?.name?.endsWith('.png'));

    const list = eventsSpec(
      lang,
      [
        { name: 'Design talk', scheduledStartTimestamp: start.getTime(), userCount: 12 },
        { name: 'Page clinic', scheduledStartTimestamp: start.getTime() + 86_400_000, userCount: 0 },
      ],
      'Uplift',
    );
    assert.equal(list.pages.length, 1, `${lang}: two events fit on one page`);
    const text = JSON.stringify(list.pages[0]);
    assert.match(text, /12/, `${lang}: the yes count is missing`);
    const empty = eventsSpec(lang, [], 'Uplift');
    assert.equal(empty.pages.length, 1, `${lang}: an empty list still needs a page`);
    assert.match(JSON.stringify(empty.pages[0]), /\S/, `${lang}: the empty list has no words`);
  }
});

test('the giveaway card counts entries, shows the end and stops when it is over', () => {
  const record = {
    id: 4,
    guildId: GUILD,
    prize: 'One page rebuild',
    hostId: '42',
    channelId: 'chan',
    endsAt: Date.now() + 3_600_000,
    entries: ['1', '2', '3'],
    ended: false,
  };
  for (const lang of LANGS) {
    const json = panelJson(giveawaySpec(lang, record));
    assert.match(json, /giveaway:enter:4/, `${lang}: no enter button`);
    assert.match(json, /giveaway:end:4/, `${lang}: no end button`);
    assert.match(json, /giveaway:reroll:4/, `${lang}: no reroll button`);
    assert.match(textsOf(buildPanelPayload(giveawaySpec(lang, record), 0, null)), /3/, `${lang}: no entry count`);

    const ended = panelJson(giveawaySpec(lang, { ...record, ended: true, winnerId: '2' }));
    assert.match(ended, /"disabled":true/, `${lang}: the enter button must close`);
    assert.match(ended, /<@2>/, `${lang}: the winner is missing`);
  }
  assert.equal(ENTRY_WINDOW_MS, 5_000);
  assert.equal(pickWinner([]), null);
  assert.equal(pickWinner(['a', 'b'], () => 0), 'a');
  assert.equal(pickWinner(['a', 'b'], () => 0.99), 'b');
});

test('the close button asks for a reason and the reason reaches the transcript', () => {
  for (const lang of LANGS) {
    const modal = closeReasonModal(lang, 'chan-1');
    assert.equal(modal.custom_id, `${TICKET_REASON_MODAL}:chan-1`);
    assert.ok(modal.title.length <= 45, `${lang}: the modal title is too long`);
    const input = modal.components[0].components[0];
    assert.equal(input.custom_id, 'reason');
    assert.equal(input.required, true);
    assert.ok(input.max_length <= 400, `${lang}: the reason may not flood the log`);
  }
  assert.equal(TICKET_CLOSE_ID, 'ticket:close');
  assert.equal(TICKET_READ_ONLY_MS, 10 * 60 * 1000);
});

test('the transcript keeps every line, embed and file, oldest first', async () => {
  const room = fakeRoom([
    {
      createdTimestamp: Date.parse('2026-12-10T10:00:00Z'),
      author: { tag: 'owner#1', id: '42' },
      content: 'My page is slow.',
      embeds: [],
      attachments: new Map(),
    },
    {
      createdTimestamp: Date.parse('2026-12-10T10:01:00Z'),
      author: { tag: 'Uplift#1', id: 'bot' },
      content: '',
      embeds: [{ title: 'Support', description: 'Step 1 of 2' }],
      attachments: new Map([['a', { url: 'https://cdn.example/a.png' }]]),
    },
  ]);
  const { text, count } = await buildTranscript(room);
  assert.equal(count, 2);
  assert.match(text, /Uplift ticket transcript/);
  assert.match(text, /channel: #ticket-owner/);
  assert.ok(text.indexOf('My page is slow.') < text.indexOf('Step 1 of 2'), 'the order must stay oldest first');
  assert.match(text, /embed title: Support/);
  assert.match(text, /file: https:\/\/cdn\.example\/a\.png/);
  assert.ok(text.endsWith('\n'), 'the transcript must end with a newline');
  assert.ok(!text.includes('\r'), 'the transcript must not keep carriage returns');
});

test('a ticket room is recognised by its name, and the name is safe', () => {
  assert.equal(ticketName({ username: 'Anna Müller' }), 'ticket-anna-m-ller');
  assert.equal(ticketName({}), 'ticket-member');
  assert.equal(isTicketChannel({ name: 'ticket-owner' }), true);
  assert.equal(isTicketChannel({ name: 'general' }), false);
  assert.equal(isTicketChannel({}), false);
});

test('the ticket numbers count this week only and average the answers', () => {
  const store = createStore({ memory: true });
  store.ticketOpened(GUILD);
  store.ticketOpened(GUILD);
  store.ticketClosed(GUILD, { answeredMs: 60_000 });
  store.ticketClosed(GUILD, { answeredMs: 120_000 });
  const stats = statsOf(store, GUILD, {
    channels: { cache: new Map([['1', { id: '1', type: 0, name: 'ticket-owner' }]]) },
  });
  assert.equal(stats.open, 1);
  assert.equal(stats.closedToday, 2);
  assert.equal(stats.closedWeek, 2);
  assert.equal(stats.averageMs, 90_000);
  assert.deepEqual(stats.rooms, ['<#1>']);
});

test('German and English part 5 have the same keys and different words', () => {
  assert.deepEqual(flattenKeys(de5), flattenKeys(en5));
  for (const key of ['roles.title', 'events.title', 'giveaway.enter', 'ticketClose.reasonLabel', 'welcomeVariants.test']) {
    const [section, ...rest] = key.split('.');
    const read = (table) => rest.reduce((acc, part) => acc?.[part], table[section]);
    assert.notEqual(read(en5), read(de5), `${key} is not translated`);
    assert.ok(t('de', key).length > 0, `${key} does not resolve`);
  }
});

test('the welcome variants and the announce preview are in both languages', () => {
  for (const lang of LANGS) {
    for (const key of ['new', 'member', 'staff']) {
      assert.ok(t(lang, `welcomeVariants.variant.${key}`).length > 0, `${lang}: variant ${key} is bare`);
    }
    for (const key of ['post', 'cancel', 'posted', 'cancelled']) {
      assert.ok(t(lang, `announcePreview.${key}`).length > 0, `${lang}: announce ${key} is bare`);
    }
  }
  assert.ok(strings.en.ticketStats && strings.de.ticketStats, 'ticket stats need both languages');
  assert.equal(MessageFlags.IsComponentsV2 & 32768, 32768);
});
