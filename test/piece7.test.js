// Piece 7: the manifest, the safe reset, the confirm word, the throttle, the
// command permissions and the small picture. No Discord call anywhere.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType, PermissionFlagsBits } from 'discord.js';

import { createManifest } from '../src/features/manifest.js';
import {
  buildResetPlan,
  isConfirmWord,
  performReset,
  resetThrottle,
  RESET_THROTTLE_MS,
} from '../src/features/server-reset.js';
import { LAYOUT, setupGuild } from '../src/setup.js';
import { createStore } from '../src/store.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { ACCESS, accessOf, auditPermissions, payloads } from '../src/commands/definitions.js';
import { PANEL_FLAGS, buildPanelPayload, page, replyPanel } from '../src/ui/panel.js';
import { permissionPages } from '../src/commands/staff.js';
import { parseWhen } from '../src/features/reminders.js';
import { t } from '../src/i18n.js';

const GUILD = '1580588452624212041';
const LANGS = ['en', 'de'];
let counter = 0;
const nextId = (prefix) => `${prefix}-${(counter += 1)}`;

// ---------------------------------------------------------------- fake server

class FakeMessage {
  constructor(channel, payload) {
    this.id = nextId('msg');
    this.channel = channel;
    this.content = payload?.content ?? '';
    this.embeds = payload?.embeds ?? [];
    this.components = payload?.components ?? [];
    this.files = payload?.files ?? [];
    this.pinned = false;
    this.reactions = { cache: new Map() };
  }
  async edit(payload = {}) {
    if (payload.components) this.components = payload.components;
    if (payload.embeds) this.embeds = payload.embeds;
    return this;
  }
  async pin() {
    this.pinned = true;
    return this;
  }
  async react(emoji) {
    return { emoji };
  }
  async delete() {
    this.channel.store.delete(this.id);
    return this;
  }
}

class FakeChannel {
  constructor(guild, options) {
    this.id = nextId('chan');
    this.guild = guild;
    this.name = options.name;
    this.type = options.type;
    this.parentId = options.parent ?? null;
    this.topic = options.topic ?? '';
    this.deleted = false;
    this.store = new Map();
    this.messages = {
      fetch: async (argument) => {
        if (typeof argument === 'string') {
          const found = this.store.get(argument);
          if (!found) throw new Error('Unknown Message');
          return found;
        }
        return new Map([...this.store.entries()].slice(-50));
      },
      fetchPins: async () => new Map(),
    };
    this.permissionOverwrites = { cache: new Map(), edit: async () => {} };
  }
  async send(payload) {
    const message = new FakeMessage(this, payload);
    this.store.set(message.id, message);
    return message;
  }
  async setTopic(value) {
    this.topic = value;
    return this;
  }
  async delete() {
    this.deleted = true;
    this.guild.channels.cache.delete(this.id);
    return this;
  }
}

class FakeRole {
  constructor(spec) {
    this.id = nextId('role');
    this.name = spec.name;
    this.managed = false;
    this.deleted = false;
  }
  async delete() {
    this.deleted = true;
    return this;
  }
}

class FakeGuild {
  constructor() {
    this.id = GUILD;
    this.name = 'Uplift';
    this.ownerId = 'owner';
    this.memberCount = 1;
    this.iconURL = () => null;
    const roles = new Map();
    this.roles = {
      cache: roles,
      everyone: { id: 'everyone', name: '@everyone' },
      fetch: async () => roles,
      create: async (options) => {
        const role = new FakeRole({ name: options.name });
        roles.set(role.id, role);
        return role;
      },
    };
    const channels = new Map();
    this.channels = {
      cache: channels,
      fetch: async () => channels,
      create: async (options) => {
        const channel = new FakeChannel(this, options);
        channels.set(channel.id, channel);
        return channel;
      },
    };
  }
  setIcon = async () => true;
}

async function readyGuild(manifest) {
  const guild = new FakeGuild();
  const store = createStore({ memory: true });
  const summary = await setupGuild(guild, { store, manifest, botUserId: 'bot-user', withIcon: false });
  return { guild, store, summary };
}

// ------------------------------------------------------------------- manifest

test('the manifest holds what the setup made, and nothing else', async () => {
  const manifest = createManifest({ memory: true });
  const { guild, summary } = await readyGuild(manifest);

  assert.equal(summary.errors.length, 0, summary.errors.join(' | '));
  const recorded = manifest.summary(GUILD);
  assert.ok(recorded.channels >= LAYOUT.channels.length, 'every created channel must be in the manifest');
  assert.ok(recorded.categories >= LAYOUT.categories.length, 'every created category must be in the manifest');
  assert.ok(recorded.roles >= LAYOUT.roles.length, 'every created role must be in the manifest');

  for (const def of LAYOUT.channels) {
    const channel = [...guild.channels.cache.values()].find((entry) => entry.name === def.name);
    assert.ok(channel, `#${def.name} was not created`);
    assert.equal(manifest.owns(GUILD, 'channels', def.name, channel.id), true, `#${def.name} is not owned`);
  }

  // A channel the member made is not in the manifest.
  const foreign = await guild.channels.create({ name: 'my-own-room', type: ChannelType.GuildText });
  assert.equal(manifest.ids(GUILD, 'channels').includes(foreign.id), false, 'a foreign channel got into the manifest');
});

test('setup stays idempotent and the manifest does not grow on a second run', async () => {
  const manifest = createManifest({ memory: true });
  const { guild, store, summary } = await readyGuild(manifest);
  const before = manifest.summary(GUILD);
  const channelCount = guild.channels.cache.size;

  const second = await setupGuild(guild, { store, manifest, botUserId: 'bot-user', withIcon: false });
  assert.equal(second.created.length, 0, `a second run created: ${second.created.join(', ')}`);
  assert.equal(second.errors.length, 0, second.errors.join(' | '));
  assert.equal(guild.channels.cache.size, channelCount, 'a second run added a channel');
  assert.deepEqual(manifest.summary(GUILD), before, 'the manifest changed on a second run');
  assert.ok(summary.created.length > 0, 'the first run created nothing');
});

// ---------------------------------------------------------------------- reset

test('the plan lists what goes and what comes back, without changing anything', async () => {
  const manifest = createManifest({ memory: true });
  const { guild } = await readyGuild(manifest);
  const foreign = await guild.channels.create({ name: 'my-own-room', type: ChannelType.GuildText });

  const plan = buildResetPlan(guild, manifest, GUILD);
  assert.ok(plan.remove.channels.length > 0, 'nothing would be removed');
  assert.equal(plan.remove.channels.some((entry) => entry.name === 'my-own-room'), false, 'the plan touches a foreign channel');
  assert.ok(plan.keepLine === undefined, 'the plan is plain data');
  assert.equal(plan.kept.channels >= 1, true, 'the foreign channel must be counted as kept');
  assert.equal(foreign.deleted, false, 'the plan deleted something');
  for (const def of LAYOUT.channels) {
    if (plan.remove.channels.some((entry) => entry.name === def.name)) continue;
    assert.ok(plan.create.channels.includes(def.name), `#${def.name} is neither removed nor rebuilt`);
  }
});

test('a reset never removes a channel the bot did not create', async () => {
  const manifest = createManifest({ memory: true });
  const { guild, store } = await readyGuild(manifest);
  const foreign = await guild.channels.create({ name: 'my-own-room', type: ChannelType.GuildText });
  const handMadeRole = await guild.roles.create({ name: 'Hand made' });

  const calls = [];
  const stubSetup = async (target, options) => {
    calls.push(options?.manifest ? 'manifest passed' : 'no manifest');
    return { created: ['#welcome'], errors: [] };
  };

  const result = await performReset(guild, { store, manifest, lang: 'en', setup: stubSetup });
  assert.equal(foreign.deleted, false, 'a foreign channel was deleted');
  assert.equal(handMadeRole.deleted, false, 'a foreign role was deleted');
  assert.equal(guild.channels.cache.get(foreign.id)?.name, 'my-own-room');
  assert.ok(result.removed.channels > 0, 'nothing was removed');
  assert.deepEqual(calls, ['manifest passed'], 'the rebuild did not get the manifest');
  assert.equal(manifest.owns(GUILD, 'channels', 'welcome', 'gone'), false);
});

test('the confirm word is RESET, and only RESET', () => {
  assert.equal(isConfirmWord('RESET'), true);
  assert.equal(isConfirmWord(' reset '), true);
  assert.equal(isConfirmWord('Reset'), true);
  assert.equal(isConfirmWord('RESE'), false);
  assert.equal(isConfirmWord('reset now'), false);
  assert.equal(isConfirmWord(''), false);
  assert.equal(isConfirmWord(null), false);
});

test('a reset is allowed once per ten minutes', () => {
  const store = createStore({ memory: true });
  assert.equal(resetThrottle(store, GUILD).blocked, false, 'the first reset must be allowed');

  const now = Date.now();
  store.rateMark(GUILD, 'server-reset', now);
  const soon = resetThrottle(store, GUILD, now + 60_000);
  assert.equal(soon.blocked, true);
  assert.ok(soon.minutes >= 1 && soon.minutes <= 10, `the wait is ${soon.minutes} minutes`);

  const later = resetThrottle(store, GUILD, now + RESET_THROTTLE_MS + 1);
  assert.equal(later.blocked, false, 'the window must end after ten minutes');
  assert.equal(RESET_THROTTLE_MS, 10 * 60 * 1000);
});

// ---------------------------------------------------------------- permissions

test('every command says who may use it, and none works in a DM', () => {
  const report = auditPermissions();
  assert.deepEqual(report.missing, [], 'a command has no permission set');
  assert.deepEqual(report.dm, [], 'a command works in a DM');
  assert.deepEqual(report.mismatched, [], 'a command carries the wrong permission field');
  assert.equal(report.ok, true);
  assert.equal(report.total, COMMAND_NAMES.length);

  for (const name of COMMAND_NAMES) {
    const access = accessOf(name);
    assert.ok(['everyone', 'staff', 'admin', 'owner'].includes(access.level), `/${name} has no level`);
    const payload = [...ACCESS.values()].find((entry) => entry.name === name);
    assert.ok(payload, `/${name} is missing from the access table`);
  }

  // Open to everyone.
  for (const name of ['ask', 'support', 'score', 'help', 'docs', 'account', 'room']) {
    assert.equal(accessOf(name).level, 'everyone', `/${name} must be open to everyone`);
  }
  // Staff only.
  for (const name of ['clean', 'slowmode', 'lock', 'unlock', 'note', 'giveaway', 'assistant-stats', 'ticket-stats', 'permissions', 'poll']) {
    assert.ok(COMMAND_NAMES.includes(name), `/${name} is not a command`);
    assert.ok(['staff', 'admin', 'owner'].includes(accessOf(name).level), `/${name} must be gated`);
  }
  // The admin group is admin only, and holds the owner reset paths.
  assert.equal(accessOf('admin').level, 'admin');
  assert.equal(accessOf('admin').permissions, PermissionFlagsBits.ManageGuild);
  const adminSubs = payloads.get('admin').options.map((option) => option.name);
  for (const name of ['age-gate', 'announce', 'server-reset', 'server-reset-cancel']) {
    assert.ok(adminSubs.includes(name), `/${name} must be inside /admin`);
  }
  // Administrators.
  for (const name of ['language', 'setup-check']) {
    assert.equal(accessOf(name).level, 'admin', `/${name} must be admin only`);
  }

  for (const lang of LANGS) {
    const pages = permissionPages(lang);
    assert.equal(pages.length, 4, `${lang}: one page per level`);
    const listed = pages.flatMap((entry) => (entry.sections?.[0]?.value ?? '').match(/\/[a-z-]+/g) ?? []);
    assert.equal(listed.length, COMMAND_NAMES.length, `${lang}: the list must hold every command`);
  }
});

// ------------------------------------------------------------- small pictures

test('the picture is small by default and big only where it is the point', () => {
  const small = buildPanelPayload({ lang: 'en', image: 'support', pages: [page({ title: 'Hi', sections: [] })] }, 0, null);
  const smallJson = JSON.stringify(small.components);
  assert.equal(small.flags, PANEL_FLAGS);
  assert.equal(smallJson.includes('"type":12'), false, 'a small panel must not carry a full-width gallery');
  assert.equal(smallJson.includes('"type":11'), true, 'a small panel needs its square thumbnail');
  assert.ok(small.files?.[0]?.name?.endsWith('.png'), 'the small picture must travel with the panel');

  const big = buildPanelPayload({ lang: 'en', image: 'support', picture: 'big', pages: [page({ title: 'Hi' })] }, 0, null);
  const bigJson = JSON.stringify(big.components);
  assert.equal(bigJson.includes('"type":12'), true, 'a big panel needs the full-width gallery');
  assert.equal(bigJson.includes('"type":11'), false, 'a big panel needs no square thumbnail');

  const none = buildPanelPayload({ lang: 'en', image: 'support', picture: 'none', pages: [page({ title: 'Hi' })] }, 0, null);
  assert.equal(JSON.stringify(none.components).includes('"type":12'), false);
  assert.equal(JSON.stringify(none.components).includes('"type":11'), false);

  // The toggle button carries the page id, so the router can flip the panel.
  const toggle = buildPanelPayload({ lang: 'en', image: 'support', pages: [page({ title: 'Hi' })] }, 0, 'abc123');
  assert.match(JSON.stringify(toggle), /picture:abc123/, 'the toggle button is missing');
  assert.match(JSON.stringify(toggle), /Big picture|Großes Bild/);
});

test('a panel replies with its state, so the picture can change later', async () => {
  const sent = [];
  const interaction = {
    user: { id: '42' },
    deferred: false,
    replied: false,
    reply: async (payload) => {
      sent.push(payload);
      return payload;
    },
    editReply: async (payload) => sent.push(payload),
  };
  await replyPanel(interaction, {
    lang: 'de',
    image: 'banner',
    pages: [page({ title: 'Hallo' }), page({ title: 'Zwei' })],
  });
  assert.equal(sent.length, 1);
  assert.match(JSON.stringify(sent[0]), /picture:[0-9a-f]{8}/, 'the panel has no picture toggle');
  assert.ok(sent[0].files?.[0]?.name?.endsWith('.png'));
});

// --------------------------------------------------------------- small pieces

test('the reminder time reader takes minutes, hours, days and a date', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0);
  assert.equal(parseWhen('20m', now).at, now + 20 * 60_000);
  assert.equal(parseWhen('in 2 hours', now).at, now + 2 * 3_600_000);
  assert.equal(parseWhen('1h30', now).at, now + 90 * 60_000);
  assert.equal(parseWhen('1d', now).at, now + 86_400_000);
  assert.equal(parseWhen('2026-12-11 18:00', now).at, Date.UTC(2026, 11, 11, 18, 0));
  assert.equal(parseWhen('11.12.2026 18:00', now).at, Date.UTC(2026, 11, 11, 18, 0));
  assert.equal(parseWhen('soon', now).error, 'when');
  assert.equal(parseWhen('2020-01-01 10:00', now).error, 'past');
  assert.equal(parseWhen('30d', now).error, 'far');
});

test('polls, notes and feedback are saved and read back', () => {
  const store = createStore({ memory: true });
  const poll = store.addPoll(GUILD, { question: 'Which?', options: ['a', 'b'], by: '42' });
  assert.equal(poll.options.length, 2);

  store.pollVote(GUILD, poll.id, 0, '42');
  store.pollVote(GUILD, poll.id, 0, '43');
  store.pollVote(GUILD, poll.id, 1, '42');
  const after = store.poll(GUILD, poll.id);
  assert.equal(after.options[0].votes.length, 1, 'a member must have one vote only');
  assert.equal(after.options[1].votes.length, 1);

  store.addNote(GUILD, '42', { text: 'Watch the links', by: '99' });
  assert.equal(store.notes(GUILD, '42').length, 1);
  assert.equal(store.notes(GUILD, '42')[0].text, 'Watch the links');

  store.addFeedback(GUILD, { stars: 5, by: '42', name: 'owner' });
  store.addFeedback(GUILD, { stars: 3, by: '43', name: 'anna' });
  const stats = store.feedbackCount(GUILD);
  assert.equal(stats.count, 2);
  assert.equal(stats.average, 4);

  const reminder = store.addReminder(GUILD, { userId: '42', text: 'Check the site', due: Date.now() + 60_000 });
  assert.equal(store.reminder(GUILD, reminder.id).sent, false);
  store.markReminderSent(GUILD, reminder.id, { delivered: true });
  assert.equal(store.reminder(GUILD, reminder.id).sent, true);
});

test('the reset words exist in both languages', () => {
  for (const lang of LANGS) {
    for (const key of ['reset.title', 'reset.fieldKeep', 'reset.fieldRemoveChannels', 'reset.confirmTitle', 'reset.wrongWord', 'reset.throttled', 'feedback.title', 'docs.title', 'note.title', 'permissions.title', 'panel.bigPicture']) {
      const value = t(lang, key, { minutes: 5, count: 2, user: 'x', stars: 3, channels: 1, categories: 1, roles: 1 });
      assert.notEqual(value, key, `${lang}: ${key} is missing`);
      assert.ok(!value.includes('{'), `${lang}: ${key} keeps a placeholder`);
    }
  }
  assert.notEqual(t('en', 'reset.title'), t('de', 'reset.title'), 'German must be translated');
});
