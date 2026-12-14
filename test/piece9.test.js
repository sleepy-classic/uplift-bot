// Piece 9 (v1.10.0): the new layout in the manifest, a reset that only removes
// what the bot made, the changelog that never double-posts, the score by DM,
// the badge, the share card and the referral count. No network, no Discord.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ChannelType } from 'discord.js';

import { LAYOUT, setupGuild } from '../src/setup.js';
import { createManifest } from '../src/features/manifest.js';
import { createStore } from '../src/store.js';
import { buildResetPlan } from '../src/features/server-reset.js';
import {
  changesFor,
  changelogSpec,
  postRelease,
  readState,
  releaseCard,
  sectionOf,
  statePath,
} from '../src/features/changelog.js';
import { DM_PER_HOUR, handleDirectMessage, linkIn } from '../src/features/dm-score.js';
import {
  badgeCodeBlock,
  badgeSnippet,
  cleanHost,
  referralCode,
  referralUrl,
  shareCardImage,
  shareText,
} from '../src/features/share.js';
import { GLYPHS, textWidth } from '../src/ui/font.js';
import { redact } from '../src/logger.js';
import { VERSION } from '../src/ui/theme.js';
import { t } from '../src/i18n.js';

// The text of a payload: a plain line or one gold card.
function sentText(payload) {
  if (!payload) return '';
  if (typeof payload.content === 'string' && payload.content.trim()) return payload.content;
  return (payload.embeds ?? [])
    .map((embed) => (embed?.toJSON ? embed.toJSON() : embed))
    .map((embed) => [embed.title, embed.description, ...(embed.fields ?? []).map((field) => `${field.name} ${field.value}`)].filter(Boolean).join('\n'))
    .join('\n');
}


const GUILD = '1580588452624212041';
const LANGS = ['en', 'de'];

// ------------------------------------------------------------------ fake guild

let counter = 0;
const nextId = (prefix) => `${prefix}-${++counter}`;

class FakeMessage {
  constructor(channel, payload) {
    this.id = nextId('msg');
    this.channel = channel;
    this.content = payload?.content ?? '';
    this.embeds = payload?.embeds ?? [];
    this.components = payload?.components ?? [];
    this.files = payload?.files ?? [];
    this.author = { id: 'bot', bot: true };
    this.pinned = false;
  }
  async edit() {
    return this;
  }
  async pin() {
    this.pinned = true;
    return this;
  }
  async react() {
    return this;
  }
}

class FakeChannel {
  constructor(guild, options) {
    this.id = nextId('chan');
    this.guild = guild;
    this.name = options.name;
    this.type = options.type ?? ChannelType.GuildText;
    this.parentId = options.parent ?? null;
    this.topic = options.topic;
    this.store = new Map();
    this.permissionOverwrites = { edit: async () => ({}) };
    this.messages = {
      fetch: async (argument) => {
        if (typeof argument === 'string') {
          const found = this.store.get(argument);
          if (!found) throw new Error('Unknown Message');
          return found;
        }
        return new Map(this.store);
      },
    };
  }
  async send(payload) {
    const message = new FakeMessage(this, payload);
    this.store.set(message.id, message);
    return message;
  }
  async setName(name) {
    this.name = name;
    return this;
  }
  async setParent(id) {
    this.parentId = id;
    return this;
  }
  async setTopic(topic) {
    this.topic = topic;
    return this;
  }
}

class FakeGuild {
  constructor(guildId = GUILD) {
    this.id = guildId;
    this.name = 'Uplift';
    this.memberCount = 1;
    this.ownerId = 'owner';
    const roles = new Map();
    this.roles = {
      cache: roles,
      everyone: { id: 'everyone', name: '@everyone' },
      fetch: async () => roles,
      create: async (options) => {
        const role = { id: nextId('role'), name: options.name };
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

async function readyGuild() {
  const guild = new FakeGuild();
  const store = createStore({ memory: true });
  const manifest = createManifest({ memory: true });
  const summary = await setupGuild(guild, { store, manifest, botUserId: 'bot', withIcon: false });
  return { guild, store, manifest, summary };
}

// ------------------------------------------------------------------- layout

test('the layout has four categories and the 26 rooms of 1.10.0 and piece 41', () => {
  assert.deepEqual(
    LAYOUT.categories.map((entry) => entry.name),
    ['Support', 'Uplift', 'Community', 'Staff'],
  );
  assert.equal(LAYOUT.channels.length, 26);
  const text = LAYOUT.channels.filter((entry) => entry.type !== 'voice');
  const voice = LAYOUT.channels.filter((entry) => entry.type === 'voice');
  assert.equal(text.length, 25);
  assert.deepEqual(voice.map((entry) => entry.name), ['Lounge']);

  const inCategory = (key) => text.filter((entry) => entry.category === key).map((entry) => entry.name);
  assert.deepEqual(inCategory('support'), [
    'panel',
    'start-here',
    'rules',
    'announcements',
    'changelog',
    'support',
    'ask-the-assistant',
    'open-a-ticket',
    'faq',
  ]);
  assert.deepEqual(inCategory('uplift'), ['uplift', 'wall', 'stats', 'demos', 'styles']);
  assert.deepEqual(inCategory('community'), ['general', 'introduce-yourself', 'design-talk', 'show-your-site', 'off-topic']);
  assert.deepEqual(inCategory('staff'), ['mod-log', 'applications', 'reports', 'bugs', 'staff-notes', 'team-chat']);

  // Every room points at a topic and a known category.
  const keys = new Set(LAYOUT.categories.map((entry) => entry.key));
  for (const def of LAYOUT.channels) {
    assert.ok(keys.has(def.category), `#${def.name} has no category`);
    if (def.type !== 'voice') assert.ok(def.topicKey, `#${def.name} has no topic key`);
    for (const lang of LANGS) {
      const line = t(lang, `topics.${def.topicKey}`);
      assert.notEqual(line, `topics.${def.topicKey}`, `${lang}: missing topic for #${def.name}`);
      assert.ok(line.length > 10 && line.length <= 190, `${lang}/#${def.name}: ${line.length} characters`);
    }
  }
});

test('the manifest holds every new room, including the voice channel', async () => {
  const { guild, manifest, summary } = await readyGuild();
  assert.equal(summary.errors.length, 0, summary.errors.join(' | '));

  for (const def of LAYOUT.channels) {
    const channel = [...guild.channels.cache.values()].find((entry) => entry.name === def.name);
    assert.ok(channel, `#${def.name} was not created`);
    assert.equal(manifest.owns(GUILD, 'channels', def.name, channel.id), true, `#${def.name} is not in the manifest`);
  }
  assert.equal(manifest.summary(GUILD).categories, 4);

  const lounge = [...guild.channels.cache.values()].find((entry) => entry.name === 'Lounge');
  assert.equal(lounge.type, ChannelType.GuildVoice, 'Lounge must be a voice channel');

  // The real 1.9.0 rooms keep their ids: the setup renames them, it never doubles them.
  assert.equal(manifest.owns(GUILD, 'channels', 'welcome', 'gone'), false);
  assert.equal(manifest.owns(GUILD, 'channels', 'start-here', 'gone'), false);
  assert.ok(manifest.entries(GUILD, 'channels').some((entry) => entry.name === 'start-here'));
});

test('a reset removes only bot-made rooms and rebuilds every layout room', async () => {
  const { guild, manifest } = await readyGuild();
  const foreign = await guild.channels.create({ name: 'my-own-room', type: ChannelType.GuildText });
  const plan = buildResetPlan(guild, manifest, GUILD);

  assert.equal(plan.remove.channels.some((entry) => entry.id === foreign.id), false, 'a foreign room is in the plan');
  assert.equal(plan.kept.channels >= 1, true);

  // Every layout room is removed (it is ours) or rebuilt.
  for (const def of LAYOUT.channels) {
    const removed = plan.remove.channels.some((entry) => entry.name === def.name);
    assert.ok(removed || plan.create.channels.includes(def.name), `#${def.name} is neither removed nor rebuilt`);
  }
  assert.ok(plan.remove.channels.some((entry) => entry.name === 'Lounge'), 'the voice channel must be removed too');
  assert.equal(plan.remove.categories.length, 4);
});

// ----------------------------------------------------------------- changelog

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-changelog-'));
}

function changelogClient() {
  const guild = new FakeGuild();
  const channel = new FakeChannel(guild, { name: 'changelog', type: ChannelType.GuildText });
  guild.channels.cache.set(channel.id, channel);
  return { client: { guilds: { cache: new Map([[GUILD, guild]]) } }, channel, guild };
}

test('the changelog card holds the version, the changes and the build date', () => {
  const card = releaseCard('en', { version: VERSION, at: Date.UTC(2026, 11, 10), lines: ['One thing', 'Another thing'] });
  const embed = card.embeds[0];
  assert.ok(embed.title.includes(VERSION), `the card must name ${VERSION}`);
  const values = embed.fields.map((field) => `${field.name} ${field.value}`).join('\n');
  assert.match(values, /2026-12-10/);
  assert.match(values, /One thing/);
  assert.match(values, /Another thing/);

  // Both languages build the card.
  for (const lang of LANGS) {
    assert.equal(releaseCard(lang, { version: VERSION, lines: ['x'] }).embeds.length, 1);
  }
});

test('the changelog reads CHANGELOG.md and has a generated list as a fallback', () => {
  const markdown = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  const section = sectionOf(markdown, '1.10.0');
  assert.ok(section, 'no section for 1.10.0');
  assert.ok(section.lines.length >= 3, 'the 1.10.0 section is too short');

  const fromFile = changesFor('en', '1.10.0', { markdown });
  assert.equal(fromFile.source, 'file');
  assert.deepEqual(fromFile.lines, section.lines);

  // No file, or no section: the generated list still says what is new.
  for (const lang of LANGS) {
    const generated = changesFor(lang, '1.10.0', { markdown: '' });
    assert.equal(generated.source, 'generated');
    assert.ok(generated.lines.length >= 3, `${lang}: the generated list is empty`);
    assert.equal(generated.lines.every((line) => !line.startsWith('release.')), true);
  }
});

test('the changelog posts once and never twice, even after a restart', async () => {
  const dir = tempDir();
  const { client, channel } = changelogClient();

  // v1.17.0: a first boot with no stored version is quiet, so start from an old one.
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(statePath(dir), JSON.stringify({ version: '1.9.0', at: 1, entries: [] }));

  const first = await postRelease(client, { dir, now: Date.UTC(2026, 11, 10), say: () => {} });
  assert.equal(first.posted, true);
  assert.equal(channel.store.size, 1, 'the first start must post one card');

  // A second start with the same version posts nothing.
  const second = await postRelease(client, { dir, say: () => {} });
  assert.equal(second.posted, false);
  assert.equal(second.reason, 'current');
  assert.equal(channel.store.size, 1, 'a restart posted the card again');

  const state = readState(dir);
  assert.equal(state.version, VERSION);
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].version, VERSION);
  assert.ok(fs.existsSync(statePath(dir)));

  // A new version does post again, and the old entry stays.
  fs.writeFileSync(
    statePath(dir),
    JSON.stringify({ version: '1.9.0', at: 1, entries: [{ version: '1.9.0', at: 1, lines: ['old'] }] }),
  );
  const third = await postRelease(client, { dir, say: () => {} });
  assert.equal(third.posted, true);
  assert.equal(readState(dir).entries.length, 2);
  assert.equal(channel.store.size, 2);
});

test('/changelog shows the last five entries, or the current one on a fresh install', async () => {
  const dir = tempDir();
  const { client } = changelogClient();
  await postRelease(client, { dir, say: () => {} });
  const spec = changelogSpec('en', { state: readState(dir) });
  assert.ok(JSON.stringify(spec).includes(VERSION), 'the state entry must name the current version');

  // An empty state still answers with the current version.
  const fresh = changelogSpec('en', { state: { version: null, at: 0, entries: [] } });
  assert.ok(JSON.stringify(fresh).includes(VERSION), 'a fresh install must show the current version');
  assert.equal(fresh.pages[0].sections.length >= 1, true);
});

// ------------------------------------------------------------------- the DM

function dmMessage(content, replies) {
  return {
    content,
    author: { id: '4242', bot: false, tag: 'member#1' },
    guild: null,
    guildId: null,
    reply: async (payload) => {
      replies.push(payload);
      return { id: 'reply' };
    },
  };
}

const PAGE = `<!doctype html><html><head><title>Bakery</title></head><body><h1>Hi</h1><img src="a.png"><input></body></html>`;

function goodFetch(html = PAGE) {
  return async (url) => ({
    ok: true,
    status: 200,
    url: String(url),
    headers: { get: () => 'text/html; charset=utf-8' },
    text: async () => html,
  });
}

test('a direct message finds a link, and a sentence is not a link', () => {
  assert.equal(linkIn('https://bakery.example/path?x=1'), 'https://bakery.example/path?x=1');
  assert.equal(linkIn('please check bakery.example'), 'bakery.example');
  assert.equal(linkIn('hello world'), null);
  assert.equal(linkIn('write me at someone@example.com'), null);
  assert.equal(linkIn(''), null);
});

test('a link in a DM comes back as a score with three fixes, and no guild is needed', async () => {
  const store = createStore({ memory: true });
  const replies = [];
  const result = await handleDirectMessage(dmMessage('https://bakery.example', replies), {
    store,
    lang: 'en',
    fetchImpl: goodFetch(),
  });

  assert.equal(result.handled, true);
  assert.equal(result.ok, true);
  assert.equal(replies.length, 1);
  const payload = replies[0];
  assert.ok(payload.components?.length > 0, 'the DM answer must be a panel');
  const text = JSON.stringify(payload);
  assert.match(text, /Bakery|bakery\.example/);
  assert.match(text, /fix/i, 'the answer must name the fixes');

  // A message that is not a link gets one polite line and nothing else.
  const rude = [];
  const notLink = await handleDirectMessage(dmMessage('hello there', rude), { store, lang: 'en', fetchImpl: goodFetch() });
  assert.equal(notLink.reason, 'notLink');
  assert.equal(rude.length, 1);
  assert.ok(sentText(rude[0]).includes(t('en', 'dm.notLink')), 'the card carries the line');
  assert.equal(rude[0].components, undefined);
});

test('the DM keeps the limit of ten scores per hour', async () => {
  const store = createStore({ memory: true });
  const now = Date.UTC(2026, 11, 10, 12, 0);
  const replies = [];
  for (let index = 0; index < DM_PER_HOUR; index += 1) {
    const answer = await handleDirectMessage(dmMessage('bakery.example', replies), {
      store,
      lang: 'en',
      now,
      fetchImpl: goodFetch(),
    });
    assert.equal(answer.ok, true, `score ${index + 1} was refused`);
  }
  const blocked = await handleDirectMessage(dmMessage('bakery.example', replies), {
    store,
    lang: 'en',
    now,
    fetchImpl: goodFetch(),
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'limit');
  assert.match(sentText(replies.at(-1)), /\d+/, 'the limit line must say when to try again');
});

// --------------------------------------------------------- badge and card

test('the badge is a snippet with a UTM link and inline SVG', () => {
  const snippet = badgeSnippet({ host: 'bakery.example', score: 91 });
  assert.match(snippet, /^<a href="https:\/\/bakery\.example\/\?utm_source=uplift&utm_medium=badge/);
  assert.match(snippet, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(snippet, /91\/100/);
  assert.match(snippet, /<\/a>$/);

  const block = badgeCodeBlock({ host: 'bakery.example', score: 91 });
  assert.match(block, /^```html\n/);
  assert.ok(block.length < 700, `the snippet is ${block.length} characters, the panel holds 700`);
  assert.equal(cleanHost('https://Bakery.example/path'), 'bakery.example');
});

test('the share card is a 1080 square PNG drawn in code', () => {
  for (const key of ['A', '0', '9', '?', ' ']) assert.ok(GLYPHS[key], `no glyph for ${key}`);
  assert.equal(textWidth('AB', 4), (2 * 6 - 1) * 4);

  const png = shareCardImage({ host: 'bakery.example', title: 'Bakery Sommer', scoreBefore: 62, scoreAfter: 91 });
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1080);
  assert.ok(png.length > 2000, 'the card is a real picture');
  assert.ok(
    shareCardImage({ host: 'x.example', title: 'X', scoreBefore: null, scoreAfter: 40 }).equals(
      shareCardImage({ host: 'x.example', title: 'X', scoreBefore: null, scoreAfter: 40 }),
    ),
    'the same site draws the same card',
  );

  const text = shareText('en', { host: 'bakery.example', title: 'Bakery', scoreBefore: 62, scoreAfter: 91 });
  assert.match(text, /62/);
  assert.match(text, /91/);
  assert.match(text, /utm_medium=sharecard/);
});

// -------------------------------------------------------------- the referral

test('a referral code is stable, and a member counts once', () => {
  const store = createStore({ memory: true });
  const mine = referralCode(GUILD, '4242');
  assert.match(mine, /^UP-[0-9A-F]{5}$/);
  assert.equal(referralCode(GUILD, '4242'), mine, 'the same member keeps the same code');
  assert.notEqual(referralCode(GUILD, '4343'), mine);
  assert.match(referralUrl(mine), /utm_medium=referral&utm_campaign=UP-/);

  assert.equal(store.referralCount(GUILD, mine), 0);
  assert.equal(store.useReferral(GUILD, mine, '5000').ok, true);
  assert.equal(store.useReferral(GUILD, mine, '5001').ok, true);
  assert.equal(store.referralCount(GUILD, mine), 2);

  // One code per member, and never twice.
  const again = store.useReferral(GUILD, mine, '5000');
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'once');
  assert.equal(store.referralCount(GUILD, mine), 2);
  assert.equal(store.referralBy(GUILD, '5000'), mine);
});

// ------------------------------------------------------------------- secrets

test('no key or token reaches a log line, not even from the new code', () => {
  const anon = 'anon-key-for-the-stats-function-123456';
  const gemini = 'gemini-key-for-the-assistant-123456';
  const previous = { SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY, GEMINI_API_KEY: process.env.GEMINI_API_KEY };
  process.env.SUPABASE_ANON_KEY = anon;
  process.env.GEMINI_API_KEY = gemini;
  try {
    const line = redact(`changelog failed with ${anon} and ${gemini} while posting`);
    assert.equal(line.includes(anon), false);
    assert.equal(line.includes(gemini), false);
    assert.match(line, /\[hidden\]/);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
