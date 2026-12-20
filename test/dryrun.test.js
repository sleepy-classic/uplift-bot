// Dry test. No Discord, no network: commands are validated, the setup runs against
// a fake guild, and the score + translations are checked.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType } from 'discord.js';

import { commands, commandPayloads, COMMAND_NAMES } from '../src/commands/index.js';
import { setupGuild, findInCache, WELCOME_TEXT, ANNOUNCEMENT_TEXT, LAYOUT } from '../src/setup.js';
import { createStore } from '../src/store.js';
import { strings, flattenKeys, t, normalizeLang } from '../src/i18n.js';
import { analyzeSite, normalizeUrl, CHECKS } from '../src/score.js';
import { readConfig } from '../src/config.js';

const EXPECTED = [
  'about', 'age-gate', 'announce', 'answer', 'answers', 'apply', 'ask', 'assistant-stats', 'audit', 'badges', 'ban', 'brief', 'build', 'changelog',
  'clean', 'close', 'colors', 'compare', 'demos', 'digest', 'docs', 'event', 'events', 'faq', 'feedback',
  'giveaway', 'goal', 'guess', 'hall-of-fame', 'health', 'help', 'idea', 'ideas', 'invite',
  'kb', 'kick', 'knowledge', 'language', 'leaderboard', 'link', 'links', 'lock', 'milestone', 'mydata', 'my-builds', 'my-sites', 'my-stats', 'note', 'permissions', 'ping', 'plan', 'poll', 'price',
  'profile', 'random', 'rank', 'recap', 'referral', 'remind', 'report', 'roadmap', 'roles', 'rules', 'score', 'server-reset',
  'server-reset-cancel', 'serverinfo', 'setup-check', 'site', 'site-of-the-week',
  'slowmode', 'start', 'stats', 'status', 'status-public', 'streak', 'style-vote', 'subscribe', 'suggest', 'support', 'support-stats', 'theme', 'ticket',
  'ticket-stats', 'transcript', 'timeout', 'unanswered', 'unlink', 'unlock', 'upgrade', 'userinfo', 'visits', 'wall', 'warn', 'welcome-preview',
].sort();

let counter = 0;
const nextId = (prefix) => `${prefix}-${++counter}`;

class FakeMessage {
  constructor(channel, payload) {
    this.id = nextId('msg');
    this.channel = channel;
    this.content = typeof payload === 'string' ? payload : payload?.content ?? '';
    this.embeds = payload?.embeds ?? [];
    this.components = payload?.components ?? [];
    this.files = payload?.files ?? [];
    this.author = { id: 'bot-user', bot: true };
    this.pinned = false;
    this.createdTimestamp = Date.now();
    this.reactions = [];
    this.edited = 0;
  }

  async edit(payload = {}) {
    this.content = payload.content ?? this.content;
    if (payload.embeds) this.embeds = payload.embeds;
    if (payload.components) this.components = payload.components;
    if (payload.files) this.files = payload.files;
    this.edited += 1;
    return this;
  }

  async pin() {
    this.pinned = true;
    return this;
  }

  async react(emoji) {
    this.reactions.push(emoji);
    return {};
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
    this.parentId = options.parent;
    this.topic = options.topic;
    this.permissionOverwrites = options.permissionOverwrites ?? [];
    this.store = new Map();
    this.threads = { create: async (thread) => ({ id: nextId('thread'), name: thread.name, send: async () => ({}) }) };
    this.messages = {
      fetch: async (argument) => {
        if (typeof argument === 'string') {
          const found = this.store.get(argument);
          if (!found) throw new Error('Unknown Message');
          return found;
        }
        const limit = argument?.limit ?? 50;
        return new Map([...this.store.entries()].slice(-limit));
      },
    };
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
}

class FakeGuild {
  constructor(guildId) {
    this.id = guildId;
    this.name = '𝒰𝓅𝓁𝒾𝒻𝓉';
    this.ownerId = 'owner';
    this.memberCount = 1;

    const roles = new Map();
    this.roles = {
      cache: roles,
      everyone: { id: 'everyone', name: '@everyone' },
      fetch: async () => roles,
      create: async (options) => {
        const role = { id: nextId('role'), name: options.name, permissions: options.permissions };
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
}

test('all commands are registered with valid payloads and German text', () => {
  assert.deepEqual(COMMAND_NAMES, EXPECTED);
  assert.equal(commands.size, EXPECTED.length);

  const payloads = commandPayloads();
  // Discord allows 8000 characters for all command names and descriptions together.
  const characters = payloads.reduce(
    (sum, payload) =>
      sum +
      payload.name.length +
      (payload.description?.length ?? 0) +
      Object.values(payload.description_localizations ?? {}).reduce((total, text) => total + String(text).length, 0),
    0,
  );
  assert.ok(characters < 8000, `command text is ${characters} characters (Discord allows 8000)`);
  assert.equal(payloads.length, EXPECTED.length, 'command count changed');

  for (const payload of payloads) {
    assert.match(payload.name, /^[-_\p{Ll}\p{N}]{1,32}$/u, `bad name: ${payload.name}`);
    assert.ok(payload.description?.length > 0 && payload.description.length <= 100, `bad description: ${payload.name}`);
    const german = payload.description_localizations?.de;
    assert.ok(german && german.length <= 100, `missing German description: ${payload.name}`);
    assert.ok((payload.options?.length ?? 0) <= 25, `too many options: ${payload.name}`);
    for (const option of payload.options ?? []) {
      assert.ok(option.name && option.description, `option without text in /${payload.name}`);
      assert.ok((option.description_localizations?.de ?? '').length > 0, `option without German text in /${payload.name}`);
    }
  }

  assert.equal(commands.get('language').data.options[0].choices.length, 2);
  assert.ok(commands.get('poll').data.options.length >= 3);
  assert.ok(commands.get('score').data.options[0].required);
});

test('setup creates the server, posts the exact texts, and is idempotent', async () => {
  const guild = new FakeGuild('1580588452624212041');
  const store = createStore({ memory: true });

  const first = await setupGuild(guild, { store, botUserId: 'bot-user' });
  assert.equal(first.errors.length, 0, first.errors.join(' | '));

  for (const def of LAYOUT.channels) {
    assert.ok(first.channels[def.name], `channel #${def.name} was not created`);
  }
  for (const def of LAYOUT.roles) {
    assert.ok(findInCache(guild.roles.cache, def.name), `role ${def.name} was not created`);
  }
  assert.ok(
    [...guild.channels.cache.values()].some((channel) => channel.type === ChannelType.GuildCategory),
    'no category was created',
  );

  const cardIn = (name) =>
    [...first.channels[name].store.values()].find((message) => (message.embeds ?? []).length > 0);

  // v1.16.0: the welcome card is a gold panel with three buttons, not an embed.
  const panelIn = (name) =>
    [...first.channels[name].store.values()].find((message) => (message.components ?? []).length > 0);
  const welcome = panelIn('start-here');
  assert.ok(welcome, 'there is no welcome panel');
  const welcomeBody = JSON.stringify(welcome.components);
  assert.ok(welcomeBody.includes('24.99 EUR'), 'the owner line must be on the panel');
  assert.ok(welcomeBody.includes('join:help'), 'the help button must be on the panel');
  assert.ok(!welcomeBody.includes('welcome:pick'), 'the old welcome menu must be gone');
  assert.equal(welcome.pinned, true, 'welcome must be pinned');

  const announcement = cardIn('announcements');
  assert.equal(announcement.embeds[0].description, ANNOUNCEMENT_TEXT);
  assert.equal(announcement.embeds[0].image.url, 'attachment://banner.png');
  assert.equal(announcement.pinned, true);

  const helpMessage = cardIn('support');
  assert.match(JSON.stringify(helpMessage.components), /help:open/);
  assert.match(JSON.stringify(helpMessage.components), /help:pick/);
  assert.equal(helpMessage.pinned, true);

  const generalMessage = cardIn('general');
  assert.match(JSON.stringify(generalMessage.components), /pingrole:toggle/);
  assert.ok(generalMessage.reactions.includes('🔔'), 'the ping role message needs a bell reaction');

  // v1.10.0: every room of the new layout has a topic line.
  for (const name of [
    'start-here',
    'rules',
    'announcements',
    'changelog',
    'support',
    'ask-the-assistant',
    'open-a-ticket',
    'faq',
    'uplift',
    'demos',
    'styles',
    'introduce-yourself',
    'design-talk',
    'show-your-site',
    'off-topic',
    'general',
    'reports',
    'staff-notes',
    'team-chat',
    'bugs',
  ]) {
    const { topic } = first.channels[name];
    assert.ok(topic && topic.length > 10, `#${name} has no topic line`);
  }

  const channelCount = guild.channels.cache.size;
  const roleCount = guild.roles.cache.size;
  const sizes = Object.fromEntries(
    Object.entries(first.channels).map(([name, channel]) => [name, channel.store.size]),
  );

  const second = await setupGuild(guild, { store, botUserId: 'bot-user' });
  assert.equal(second.errors.length, 0, second.errors.join(' | '));
  assert.equal(second.created.length, 0, `a second run created: ${second.created.join(', ')}`);
  assert.equal(second.edited.length, 0, `a second run edited: ${second.edited.join(', ')}`);
  assert.equal(guild.channels.cache.size, channelCount, 'a second run must not add channels');
  assert.equal(guild.roles.cache.size, roleCount, 'a second run must not add roles');
  for (const [name, size] of Object.entries(sizes)) {
    assert.equal(first.channels[name].store.size, size, `a second run posted again in #${name}`);
  }
});

test('welcome and announcement texts are exactly as specified', () => {
  assert.equal(
    WELCOME_TEXT,
    [
      'Welcome to Uplift.',
      'We make websites look better and work better.',
      'Post your site in #show-your-site. We will check it and tell you the score.',
      'Ask anything in #support. We answer fast.',
      'Talk design in #design-talk.',
      'Report problems in #bugs.',
      'Be kind. No spam. Enjoy.',
    ].join('\n'),
  );
  assert.equal(
    ANNOUNCEMENT_TEXT,
    [
      'Uplift is open.',
      'Send a link to your site. We check it in under a minute.',
      'You get a score out of 100 and a clear list of what to fix.',
      'Then we build the new version for you.',
      'Free to look: https://uplift-nro00c.freebuff.site',
      'Try it and tell us what you think.',
    ].join('\n'),
  );
});

test('English and German have the same keys, and all keys resolve', () => {
  const en = flattenKeys(strings.en);
  const de = flattenKeys(strings.de);
  assert.deepEqual(de, en);
  for (const key of en) {
    for (const lang of ['en', 'de']) {
      const value = t(lang, key, { demo: 'x' });
      assert.notEqual(value, key, `missing ${key} in ${lang}`);
      assert.ok(!value.includes('{demo}'), `placeholder not replaced in ${lang}/${key}`);
    }
  }
  assert.equal(normalizeLang('DE'), 'de');
  assert.equal(normalizeLang('fr'), 'en');
});

test('score finds the problems and gives 100 to a clean page', () => {
  const goodHtml = `<!doctype html><html lang="en"><head>
    <title>Uplift - better websites</title>
    <meta name="description" content="We make websites look better and work better. Free score in under a minute.">
    <meta name="viewport" content="width=device-width, initial-scale=1">
  </head><body>
    <h1>Uplift</h1><h2>Score</h2><img src="a.png" alt="A screenshot">
    <form><label for="email">Email</label><input id="email" type="email"></form>
  </body></html>`;
  const good = analyzeSite({
    url: 'https://example.com',
    html: goodHtml,
    bytes: Buffer.byteLength(goodHtml),
    contentType: 'text/html; charset=utf-8',
  });
  assert.equal(good.score, 100, `clean page scored ${good.score}: ${good.failing.join(', ')}`);
  assert.equal(good.failing.length, 0);

  const badHtml = `<html><head><title></title></head><body>
    <h1>a</h1><h3>skip</h3><img src="x.png"><input><p>hi</p></body></html>`;
  const bad = analyzeSite({
    url: 'http://example.com',
    html: badHtml,
    bytes: Buffer.byteLength(badHtml),
    contentType: 'text/html',
  });
  assert.ok(bad.score < 40, `broken page scored ${bad.score}`);
  for (const key of ['https', 'description', 'viewport', 'lang', 'imgAlt', 'labels', 'headingOrder']) {
    assert.ok(bad.failing.includes(key), `${key} should fail`);
  }
  assert.deepEqual(CHECKS.reduce((sum, check) => sum + check.weight, 0), 100);

  // Oversized page fails only the size check.
  const big = analyzeSite({
    url: 'https://example.com',
    html: goodHtml,
    bytes: 4 * 1024 * 1024,
    contentType: 'text/html',
  });
  assert.ok(big.failing.includes('size'));

  assert.equal(normalizeUrl('example.com').href, 'https://example.com/');
  assert.equal(normalizeUrl('ftp://example.com'), null);
  assert.equal(normalizeUrl(''), null);
  assert.ok(commands.get('score'));
});

test('config works in dry mode with a fake token and refuses to start without one', () => {
  assert.doesNotThrow(() => readConfig({ DRY_RUN: '1', DISCORD_TOKEN: 'test-token' }));
  const dry = readConfig({ DRY_RUN: '1', DISCORD_TOKEN: 'test-token' });
  assert.equal(dry.dryRun, true);
  assert.equal(dry.guildId, '1580588452624212041');
  assert.throws(() => readConfig({}, { strict: true }), /DISCORD_TOKEN is missing/);
  assert.throws(() => readConfig({ DISCORD_TOKEN: 'abc', GUILD_ID: 'not-a-number' }), /server id/);
});
