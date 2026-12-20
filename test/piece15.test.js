// Piece 15 (v1.16.0): the welcome panel and the four role toggles.
// No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';

import { tourLines, welcomePayload, welcomeSpec, TICKET_ID, sendWelcomePanel } from '../src/features/welcome.js';
import { TOGGLE_ROLES, TOGGLE_PREFIX, canManageRoles, ensureToggleRole, currentToggleKeys, rolesSpec, toggleRoleButton } from '../src/commands/roles.js';
import { postFile } from '../src/features/post-sync.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { t } from '../src/i18n.js';
import {
  berlinParts,
  digestDayKey,
  digestNumbers,
  digestPayload,
  isDigestTime,
  isQuiet,
  nextRunAt,
  runDigestCheck,
} from '../src/features/daily-digest.js';

const LANGS = ['en', 'de'];

function json(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function text(value) {
  return JSON.stringify(json(value));
}

// A guild with four ping roles that can appear on demand.
function fakeGuild({ canManage = true } = {}) {
  const roles = new Map();
  const created = [];
  const guild = {
    id: 'g1',
    name: 'Uplift',
    roles: {
      cache: roles,
      async create(options) {
        const role = { id: `r${roles.size + 1}`, name: options.name };
        roles.set(role.id, role);
        created.push(role.name);
        return role;
      },
    },
    members: { me: { permissions: { has: () => canManage } } },
    created,
  };
  return guild;
}

function fakeMember(guild, names = []) {
  const roles = new Map();
  for (const name of names) roles.set(`x-${name}`, { id: `x-${name}`, name });
  roles.cache = new Map(roles);
  const member = {
    id: 'u1',
    user: { id: 'u1', username: 'ada', bot: false },
    roles: {
      cache: roles.cache,
      async add(role) {
        roles.cache.set(role.id, role);
      },
      async remove(role) {
        roles.cache.delete(role.id);
      },
    },
  };
  return member;
}

function fakeInteraction(guild, member, customId) {
  const state = {
    customId,
    guild,
    guildId: guild.id,
    member,
    user: member?.user ?? { id: 'u1', username: 'ada' },
    replied: null,
    updated: null,
    async reply(payload) {
      state.replied = payload;
      return payload;
    },
    async update(payload) {
      state.updated = payload;
      return payload;
    },
  };
  return state;
}

// --------------------------------------------------------------- the welcome

test('the welcome panel has the server name, the line, three buttons and the tour', () => {
  for (const lang of LANGS) {
    const spec = welcomeSpec(lang, { guildName: 'Uplift', siteUrl: 'https://x', askUrl: 'https://discord.com/channels/1/2' });
    const body = text(buildPanelPayload(spec, 0, null));
    assert.ok(body.includes(t(lang, 'welcomePanel.title', { server: 'Uplift' })), `${lang}: no server name`);
    assert.ok(body.includes(t(lang, 'welcomePanel.intro')), `${lang}: no line about Uplift`);
    assert.ok(body.includes('https://x/build'), `${lang}: no build page`);
    // Piece 41: three paths, one message.
    assert.ok(body.includes(t(lang, 'join.help')), `${lang}: no I need help`);
    assert.ok(body.includes(t(lang, 'join.site')), `${lang}: no I want to try the site`);
    assert.ok(body.includes(t(lang, 'join.staff')), `${lang}: no I am staff`);
    assert.ok(body.includes('join:staff'), `${lang}: the staff path is missing`);
    // Piece 42: the help path asks three questions, then opens the ticket.
    assert.ok(body.includes('join:help'), `${lang}: the help button does not start the three questions`);
    for (const key of ['tour1', 'tour2', 'tour3']) {
      assert.ok(body.includes(t(lang, `welcomePanel.${key}`)), `${lang}: ${key} is missing`);
    }
    assert.equal(tourLines(lang).split('\n').length, 3);
  }
  assert.equal(t('en', 'welcomePanel.intro'), 'Free to look. Premium 24.99 EUR a month, Max 49.99 EUR, the code alone 19 EUR.');
});

test('the welcome panel is posted once and never doubled', async () => {
  const store = { data: new Map(), ids: () => Object.fromEntries(store.data), remember: (guild, key, value) => store.data.set(key, value) };
  const sent = [];
  const channel = {
    id: 'c1',
    guild: { id: 'g1' },
    messages: { fetch: async () => new Map() },
    async send(payload) {
      const message = { id: `m${sent.length + 1}`, pinned: true, embeds: [], components: [], content: '', ...payload };
      sent.push(message);
      return message;
    },
  };
  const summary = { created: [], edited: [], skipped: [] };
  const payload = welcomePayload('en', { guildName: 'Uplift' });

  await postFile(channel, 'g1', 'welcome', payload, { summary, store, label: 'welcome', pin: true });
  await postFile(channel, 'g1', 'welcome', payload, { summary, store, label: 'welcome', pin: true });

  assert.equal(sent.length, 1, 'the panel was posted twice');
  assert.equal(summary.created.length, 1);
  assert.equal(summary.skipped.length, 1, 'the second run did not skip');
});

test('a closed DM is skipped quietly', async () => {
  const member = {
    id: 'u1',
    user: { id: 'u1', bot: false },
    guild: { id: 'g1', name: 'Uplift', channels: { cache: new Map() } },
    async send() {
      throw new Error('Cannot send messages to this user');
    },
  };
  const result = await sendWelcomePanel(member, { lang: 'en' });
  assert.deepEqual(result, { dm: false, reason: 'closed' });
});

test('a bot is never welcomed', async () => {
  const member = { id: 'b1', user: { id: 'b1', bot: true }, async send() { throw new Error('must not be called'); } };
  const result = await sendWelcomePanel(member, { lang: 'en' });
  assert.equal(result.dm, false);
  assert.equal(result.reason, 'bot');
});

// ---------------------------------------------------------- the role toggles

test('the four ping roles exist by name, and a second call makes no second one', async () => {
  assert.deepEqual(TOGGLE_ROLES.map((role) => role.name), ['Changelog', 'New sites', 'Help pings', 'Deutsch']);
  const guild = fakeGuild();
  const first = await ensureToggleRole(guild, 'changelog');
  const second = await ensureToggleRole(guild, 'changelog');
  assert.equal(first.id, second.id);
  assert.equal(guild.created.length, 1, 'the role was created twice');
  assert.equal(guild.created[0], 'Changelog');
});

test('one tap adds the role, the next tap takes it off', async () => {
  const guild = fakeGuild();
  const member = fakeMember(guild);

  const on = fakeInteraction(guild, member, `${TOGGLE_PREFIX}changelog`);
  assert.equal(await toggleRoleButton(on, { lang: 'en' }), true);
  assert.deepEqual(currentToggleKeys(member), ['changelog']);
  assert.ok(text(on.updated).includes(t('en', 'roleToggle.changelog')), 'the panel lost the button');
  assert.ok(text(on.updated).includes(t('en', 'roleToggle.added', { role: t('en', 'roleToggle.changelog') })), 'no added line');
  assert.ok(text(on.updated).includes('Changelog'), 'the role name is missing');

  const off = fakeInteraction(guild, member, `${TOGGLE_PREFIX}changelog`);
  assert.equal(await toggleRoleButton(off, { lang: 'en' }), true);
  assert.deepEqual(currentToggleKeys(member), []);
  assert.ok(text(off.updated).includes(t('en', 'roleToggle.removed', { role: t('en', 'roleToggle.changelog') })), 'no removed line');
});

test('without the permission the bot says which one is missing and changes nothing', async () => {
  const guild = fakeGuild({ canManage: false });
  const member = fakeMember(guild);
  assert.equal(canManageRoles(guild), false);
  const interaction = fakeInteraction(guild, member, `${TOGGLE_PREFIX}newSites`);
  await toggleRoleButton(interaction, { lang: 'en' });
  const body = text(interaction.replied);
  assert.ok(body.includes('Manage Roles'), 'the permission is not named');
  assert.deepEqual(currentToggleKeys(member), [], 'a role changed without the permission');
});

test('a bot, or a member who left, changes nothing and reads one line', async () => {
  const guild = fakeGuild();
  const bot = fakeInteraction(guild, { id: 'b1', user: { id: 'b1', bot: true }, roles: { cache: new Map() } }, `${TOGGLE_PREFIX}deutsch`);
  await toggleRoleButton(bot, { lang: 'en' });
  assert.ok(text(bot.replied).includes(t('en', 'roleToggle.gone')));

  const gone = fakeInteraction(guild, null, `${TOGGLE_PREFIX}deutsch`);
  await toggleRoleButton(gone, { lang: 'en' });
  assert.ok(text(gone.replied).includes(t('en', 'roleToggle.gone')));
});

test('the panel shows the picks and the four buttons', () => {
  for (const lang of LANGS) {
    const body = text(buildPanelPayload(rolesSpec(lang, { current: ['owner'], toggles: ['changelog', 'deutsch'] }), 0, null));
    assert.ok(body.includes(t(lang, 'roleToggle.picks')), `${lang}: no picks section`);
    assert.ok(body.includes(t(lang, 'roleToggle.changelog')), `${lang}: no Changelog`);
    assert.ok(body.includes(t(lang, 'roleToggle.deutsch')), `${lang}: no Deutsch`);
    for (const role of TOGGLE_ROLES) assert.ok(body.includes(`${TOGGLE_PREFIX}${role.key}`), `${lang}: no button ${role.key}`);
  }
});

// ------------------------------------------------------------ the daily card

function digestStore({ tickets = {}, meta = {}, data = null } = {}) {
  const store = {
    data: new Map(Object.entries(meta)),
    save() {},
    meta(guildId) {
      const key = `meta:${guildId}`;
      if (!store.data.has(key)) store.data.set(key, {});
      return store.data.get(key);
    },
    live() {
      return data ?? {};
    },
    tickets() {
      return tickets;
    },
  };
  return store;
}

function statsGuild() {
  const sent = [];
  const channel = {
    id: 'stats-1',
    name: 'stats',
    type: 0,
    async send(payload) {
      sent.push(payload);
      return { id: `m${sent.length}` };
    },
  };
  const guild = { id: 'g1', name: 'Uplift', channels: { cache: new Map([[channel.id, channel]]) }, sent };
  return guild;
}

// 08:00 Berlin on 11 December 2026 is 07:00 UTC (winter time, +1).
const MORNING = Date.parse('2026-12-11T07:00:02Z');

test('the daily card posts at 08:00 Berlin, once per day', async () => {
  assert.equal(isDigestTime(MORNING), true);
  assert.equal(isDigestTime(MORNING + 3 * 60 * 60 * 1000), false);
  assert.equal(digestDayKey(MORNING), '2026-12-11');
  const next = nextRunAt(MORNING);
  assert.ok(next > MORNING, 'the next 08:00 is in the future');
  assert.equal(berlinParts(next).hour, 8);
  assert.equal(berlinParts(next).minute, 0);

  const store = digestStore();
  const guild = statsGuild();
  const first = await runDigestCheck({ store, guild, now: () => MORNING });
  assert.equal(first, '2026-12-11');
  assert.equal(guild.sent.length, 1, 'one card in the morning');

  // A second boot in the same morning posts nothing.
  const second = await runDigestCheck({ store, guild, now: () => MORNING + 60_000 });
  assert.equal(second, null);
  assert.equal(guild.sent.length, 1, 'the day guard holds');

  // The next day posts again.
  const tomorrow = MORNING + 24 * 60 * 60 * 1000;
  assert.equal(await runDigestCheck({ store, guild, now: () => tomorrow }), '2026-12-12');
  assert.equal(guild.sent.length, 2);
});

test('an unknown number prints a dash and a quiet day says so', () => {
  const store = digestStore();
  const numbers = digestNumbers({ store, guildId: 'g1', data: null, at: MORNING });
  assert.equal(numbers.published, null);
  assert.equal(numbers.upgrades, null);
  assert.equal(numbers.style, null);
  assert.equal(numbers.openTickets, null);
  assert.equal(isQuiet(numbers), true);

  for (const lang of LANGS) {
    const body = text(digestPayload(lang, numbers));
    assert.ok(body.includes(t(lang, 'daily.none')), `${lang}: no dash for an unknown number`);
    assert.ok(body.includes(t(lang, 'daily.quiet')), `${lang}: a quiet day does not say quiet day`);
    for (const key of ['sites', 'upgrades', 'style', 'tickets', 'newest']) {
      assert.ok(body.includes(t(lang, `daily.${key}`)), `${lang}: no ${key} section`);
    }
  }
});

test('the card shows the numbers it knows, and the newest site with a link', () => {
  const store = digestStore({
    tickets: { opened: 9, closed: 4 },
    data: {
      history: [{ date: digestDayKey(MORNING), upgrades: 7, visitors: 120 }],
      history2: [],
    },
  });
  const data = {
    upgrades: { today: 7 },
    topStyle: 'Swiss',
    sites: [
      { name: 'Ada Tools', url: 'https://ada.example', publishedAt: MORNING },
      { name: 'Older', url: 'https://older.example', publishedAt: '2026-11-01T10:00:00Z' },
    ],
  };
  const numbers = digestNumbers({ store, guildId: 'g1', data, at: MORNING });
  assert.equal(numbers.upgrades, 7);
  assert.equal(numbers.style, 'Swiss');
  assert.equal(numbers.published, 1, 'only the site of today counts');
  assert.equal(numbers.openTickets, 5);
  assert.equal(numbers.newestUrl, 'https://ada.example');
  assert.equal(isQuiet(numbers), false);
  const body = text(digestPayload('en', numbers));
  assert.ok(body.includes('Swiss'));
  assert.ok(body.includes('https://ada.example'));
  assert.ok(body.includes('5'), 'the open tickets');
});

test('the command count stays 74', () => {
  assert.equal(COMMAND_NAMES.length, 74);
  assert.ok(COMMAND_NAMES.includes('roles'));
  for (const lang of LANGS) {
    assert.notEqual(t(lang, 'welcomePanel.help'), 'welcomePanel.help');
    assert.notEqual(t(lang, 'roleToggle.noPermission'), 'roleToggle.noPermission');
  }
});
