// Piece 4: every panel builds, moves, carries its picture, keeps its pages short,
// and speaks both languages. No Discord connection: the payloads are built offline.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import { buildPanelPayload, PANEL_FLAGS, PICTURES } from '../src/ui/panel.js';
import { supportSpec, flowSpec, questionSpec, CATEGORIES, QUESTIONS } from '../src/commands/support.js';
import { profileSpec, leaderboardSpec } from '../src/commands/profile.js';
import { roadmapSpec, suggestSpec } from '../src/commands/extras.js';
import { themeSpec, faqSpec } from '../src/commands/panels.js';
import { handlers } from '../src/commands/extras.js';
import { handlers as supportHandlers } from '../src/commands/support.js';
import { handlers as panelHandlers } from '../src/commands/panels.js';
import { createStore } from '../src/store.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { DESIGNS } from '../src/ui/theme.js';
import { t } from '../src/i18n.js';

const LANGS = ['en', 'de'];
const BUDGET = 1100; // characters of text per page, one phone screen

// The panels of piece 4, as builders, so every page can be built offline.
function panelBuilders(lang) {
  const store = createStore({ memory: true });
  const guildId = '1580588452624212041';
  store.addIdea(guildId, { text: 'A preview of my site in the card', by: '42' });
  const member = {
    id: '42',
    user: { id: '42', username: 'owner', displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png' },
    joinedTimestamp: Date.now() - 12 * 86_400_000,
    permissions: { has: () => false },
    roles: { cache: new Map() },
  };

  return [
    ['support', supportSpec(lang)],
    ...CATEGORIES.map((key) => [`support flow ${key}`, flowSpec(lang, key)]),
    ['support question', questionSpec(lang, '3')],
    [
      'profile',
      profileSpec(lang, {
        member,
        xp: 240,
        place: 3,
        total: 40,
        topCommands: [['score', 12], ['audit', 5], ['theme', 2]],
        guildCreated: Date.now() - 90 * 86_400_000,
      }),
    ],
    [
      'leaderboard',
      leaderboardSpec(lang, {
        entries: Array.from({ length: 23 }, (_, index) => ({ id: String(100 + index), xp: 300 - index * 10 })),
        nameOf: (id) => `member${id}`,
        myPlace: 4,
        myTotal: 23,
      }),
    ],
    ['roadmap', roadmapSpec(lang, store, guildId)],
    ['suggest', suggestSpec(lang, { id: 1, text: 'Show the score in the thread', userLabel: 'owner', store, guildId })],
    ...DESIGNS.slice(0, 2).map((design) => [`theme ${design.key}`, themeSpec(lang, design)]),
    ['faq', faqSpec(lang, '2')],
  ];
}

// Only the words a member reads: the text of the displays, not ids or labels.
function pageText(page) {
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.content === 'string') found.push(node.content);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk((page.components ?? []).map((entry) => (entry.toJSON ? entry.toJSON() : entry)));
  return found.join(' ');
}

test('every panel builds, page by page, with its picture and a short page', () => {
  for (const lang of LANGS) {
    for (const [name, spec] of panelBuilders(lang)) {
      assert.equal(spec.image !== null && PICTURES[spec.image] !== undefined, true, `${name} has no picture`);
      assert.ok(spec.pages.length >= 1, `${name} has no pages`);
      for (let index = 0; index < spec.pages.length; index += 1) {
        const payload = buildPanelPayload(spec, index, null);
        assert.equal(payload.flags, PANEL_FLAGS, `${name} page ${index + 1} is not a component panel`);
        assert.ok(payload.components.length > 0, `${name} page ${index + 1} is empty`);
        if (index === 0) {
          assert.equal(payload.files?.[0]?.name, PICTURES[spec.image].name, `${name} does not send its picture`);
          assert.match(JSON.stringify(payload.components), new RegExp(PICTURES[spec.image].ref.replace(/[./]/g, '\\$&')), `${name} does not show its picture`);
        }
        const text = pageText(payload);
        const characters = text.length;
        assert.ok(characters <= BUDGET, `${name} page ${index + 1} is ${characters} characters (budget ${BUDGET})`);
        const keys = (text.match(/\b(support|profile|about|changelog|roadmap|suggest|report|badges|supportStats|actions|panel)\.[a-zA-Z][a-zA-Z0-9.]+/g) ?? []).filter(
          (key) => !key.endsWith('.png'),
        );
        assert.deepEqual(keys, [], `${name} has an untranslated key`);
      }
    }
  }
});

test('the arrows move through the pages and stop at both ends', () => {
  for (const lang of LANGS) {
    for (const [name, spec] of panelBuilders(lang)) {
      if (spec.pages.length < 2) continue;
      const id = 'panel-test';
      const first = JSON.stringify(buildPanelPayload(spec, 0, id));
      const middle = JSON.stringify(buildPanelPayload(spec, 1, id));
      const last = JSON.stringify(buildPanelPayload(spec, spec.pages.length - 1, id));
      assert.match(first, new RegExp(`page:${id}:1`), `${name} page 1 has no next button`);
      assert.match(middle, new RegExp(`page:${id}:0`), `${name} page 2 has no back button`);
      assert.match(middle, new RegExp(`page:${id}:2|page:${id}:${spec.pages.length - 1}`), `${name} page 2 has no next button`);
      assert.match(last, /"disabled":true/, `${name} does not stop at its last page`);
      assert.match(last, /panel\.page|Seite|Page/i, `${name} has no page line`);
    }
  }
});

test('the support menu has the six categories and the ten questions', () => {
  for (const lang of LANGS) {
    const spec = supportSpec(lang);
    const category = spec.menus[0];
    const question = spec.pageMenus[1][0];
    const values = (row) => row.components[0].toJSON().options.map((option) => option.value);
    assert.deepEqual(values(category), CATEGORIES, `${lang}: wrong categories`);
    assert.deepEqual(values(question), QUESTIONS, `${lang}: wrong questions`);
    assert.equal(values(category).length, 6);
    assert.equal(values(question).length, 10);
    assert.equal(spec.pages.length, 2, `${lang}: support needs two pages`);
  }
});

test('the support flow has two or three steps and a way to a human', () => {
  for (const lang of LANGS) {
    for (const key of CATEGORIES) {
      const spec = flowSpec(lang, key);
      assert.ok(spec.pages.length >= 2 && spec.pages.length <= 3, `${key}: ${spec.pages.length} steps`);
      assert.equal(spec.ephemeral, true, `${key}: the flow must be private`);
      const built = JSON.stringify(buildPanelPayload(spec, spec.pages.length - 1, 'flow'));
      assert.match(built, /support:human/, `${key}: no talk-to-a-human button`);
      assert.match(built, /support:done/, `${key}: no done button`);
    }
  }
});

test('the leaderboard puts ten per page and marks the top three', () => {
  const spec = leaderboardSpec('en', {
    entries: Array.from({ length: 23 }, (_, index) => ({ id: String(100 + index), xp: 300 - index * 10 })),
    nameOf: (id) => `member${id}`,
    myPlace: 4,
    myTotal: 23,
  });
  assert.equal(spec.pages.length, 3);
  const first = JSON.stringify(spec.pages[0].sections[0].value);
  assert.equal((first.match(/#\s*\d+/g) ?? []).length, 10, 'first page must hold ten places');
  assert.match(first, /#\s*1/, 'the top place must show');
});

test('the new commands build their panels', async () => {
  const store = createStore({ memory: true });
  const guild = {
    id: '1580588452624212041',
    name: 'Uplift',
    iconURL: () => null,
    bannerURL: () => null,
    ownerId: '42',
    memberCount: 12,
    preferredLocale: 'en-US',
    premiumTier: 0,
    roles: { cache: new Map() },
    createdAt: new Date(Date.now() - 9e9),
    createdTimestamp: Date.now() - 90 * 86_400_000,
    channels: { cache: new Map(), fetch: async () => new Map() },
    members: { cache: new Map(), fetch: async (id) => ({ id, user: { id, username: `m${id}`, createdTimestamp: Date.now() - 9e9, displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png' }, joinedTimestamp: Date.now(), permissions: { has: () => false }, roles: { cache: new Map(), highest: { id: 'everyone', name: 'everyone' } } }) },
  };
  const sent = [];
  const interaction = (options = {}) => ({
    user: { id: '42', username: 'tester' },
    member: { id: '42', joinedTimestamp: Date.now() - 86_400_000, permissions: { has: () => true }, roles: { cache: new Map(), highest: { id: 'everyone', name: 'everyone' } }, user: { id: '42', username: 'tester', createdTimestamp: Date.now() - 9e9, displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png' } },
    guild,
    guildId: guild.id,
    channelId: 'chan',
    channel: { id: 'chan' },
    client: {
      uptime: 3600_000,
      user: { id: 'bot', username: 'Uplift', tag: 'Uplift#1' },
      ws: { ping: 42 },
      guilds: { cache: new Map([[guild.id, guild]]) },
    },
    deferred: false,
    replied: false,
    options: { getUser: () => null, getString: () => 'A preview of my site in the card' },
    reply: async (payload) => sent.push(payload),
    editReply: async (payload) => sent.push(payload),
    ...options,
  });

  // The score, audit and compare panels go to the network, so they are not built here.
  const offline = { ...panelHandlers, ...supportHandlers, ...handlers };
  for (const name of ['score', 'audit', 'compare']) delete offline[name];
  for (const [name, handler] of Object.entries(offline)) {
    const lang = 'en';
    const before = sent.length;
    const it = interaction();
    await handler(it, { lang, store, stats: store ? { snapshot: () => ({}), topCommands: () => [] } : null, client: it.client });
    assert.ok(sent.length > before, `/${name} sent no panel`);
    const payload = sent[sent.length - 1];
    assert.equal(payload.flags & MessageFlags.IsComponentsV2, MessageFlags.IsComponentsV2, `/${name} is not a panel`);
    assert.ok(payload.components?.length > 0, `/${name} has no components`);
    assert.ok(payload.files?.[0]?.name?.endsWith('.png'), `/${name} has no picture`);
  }
});

test('the panel commands are all registered and the count is printed', () => {
  const expected = [
    'support', 'profile', 'about', 'changelog', 'roadmap', 'suggest', 'report', 'badges', 'support-stats',
    'score', 'audit', 'compare', 'theme', 'colors', 'demos', 'price', 'rules', 'serverinfo', 'userinfo',
    'stats', 'faq', 'links', 'invite', 'status', 'setup-check', 'welcome-preview', 'ideas', 'help',
    'roles', 'apply', 'event', 'events', 'giveaway', 'ticket-stats', 'ask', 'assistant-stats',
    'feedback', 'docs', 'note', 'permissions', 'server-reset', 'server-reset-cancel',
  ];
  for (const name of expected) assert.ok(COMMAND_NAMES.includes(name), `/${name} is not registered`);
  console.log(`final command count: ${COMMAND_NAMES.length}`);
  assert.equal(COMMAND_NAMES.length, 87);
});

test('the German panel is not the English one', () => {
  const english = JSON.stringify(buildPanelPayload(supportSpec('en'), 0, null));
  const german = JSON.stringify(buildPanelPayload(supportSpec('de'), 0, null));
  assert.notEqual(english, german, 'German must be translated');
  assert.match(german, /kat|frage|hilfe/i, 'German words are missing');
  assert.match(t('de', 'support.title'), /\S/);
});
