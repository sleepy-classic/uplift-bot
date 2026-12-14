// Piece 10 (v1.11.0): the link API, the member's sites and builds, the unlink,
// the sixty second cache and the owner-only health page. No network, no Discord.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import {
  UPL_CACHE_MS,
  UPL_TIMEOUT_MS,
  createUplink,
  normalizeAnswer,
} from '../src/features/upl-api.js';
import {
  buildUrl,
  linkWithCode,
  myBuildsSpec,
  mySitesSpec,
  showMyBuilds,
  showMySites,
  unlinkFlow,
} from '../src/features/link.js';
import { envReport, healthSpec } from '../src/features/health.js';
import { createStats } from '../src/features/stats.js';
import { createStore } from '../src/store.js';
import { t } from '../src/i18n.js';

// The text of a payload, read from its card.
function body(payload) {
  return JSON.stringify(payload.embeds ?? []);
}

const GUILD = '1580588452624212041';
const MEMBER = '111111111111111111';
const KEY = 'test-bot-key-please-ignore';

const SUCCESS = {
  ok: true,
  account: { name: 'Ada' },
  sites: [
    {
      slug: 'ada-shop',
      title: 'Ada Shop',
      live: true,
      views: 42,
      version: 3,
      url: 'https://uplift-nro00c.freebuff.site/s/ada-shop',
    },
    {
      slug: 'ada-portfolio',
      title: 'Ada Portfolio',
      live: false,
      views: 7,
      version: 1,
      url: 'https://uplift-nro00c.freebuff.site/s/ada-portfolio',
    },
    {
      slug: 'third',
      title: 'Third',
      live: true,
      views: 1,
      version: 2,
      url: 'https://uplift-nro00c.freebuff.site/s/third',
    },
  ],
  builds: [
    { id: 'b-2', score: 94, style: 'Quiet', createdAt: '2026-12-10T10:00:00Z' },
    { id: 'b-1', score: 61, style: 'Noir', createdAt: '2026-12-09T10:00:00Z' },
  ],
  score: { checks: 5, upgrades: 1 },
};

function answer(body = SUCCESS, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
}

function timeoutError() {
  const error = new Error('timed out');
  error.name = 'TimeoutError';
  return error;
}

// Records every call. The last answer is repeated when the queue runs dry.
function recorder(queue) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next instanceof Error) throw next;
    return next;
  };
  return { calls, fetchImpl };
}

function fakeInteraction(overrides = {}) {
  const sent = [];
  const interaction = {
    user: { id: MEMBER, username: 'ada' },
    guildId: GUILD,
    replied: false,
    deferred: false,
    sent,
    async reply(payload) {
      interaction.replied = true;
      sent.push(payload);
      return payload;
    },
    async editReply(payload) {
      sent.push(payload);
      return payload;
    },
    async followUp(payload) {
      sent.push(payload);
      return payload;
    },
    ...overrides,
  };
  return interaction;
}

// ------------------------------------------------------------- the link API

test('a good code links the account, and the code never comes back', async () => {
  let clock = 1000;
  const { calls, fetchImpl } = recorder([answer()]);
  const api = createUplink({ url: 'https://example.test/upl-link', botKey: KEY, fetchImpl, now: () => clock });

  const result = await api.exchange('123456', MEMBER, 'ada');
  assert.equal(result.ok, true);
  assert.equal(result.account.name, 'Ada');
  assert.equal(result.sites.length, 3);
  assert.equal(result.sites[0].live, true);
  assert.equal(result.sites[1].live, false);
  assert.equal(result.builds[0].score, 94);
  assert.equal(result.builds[0].style, 'Quiet');
  assert.equal(result.score.checks, 5);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://example.test/upl-link');
  assert.equal(calls[0].headers['x-upl-bot-key'], KEY);
  assert.equal(calls[0].body.action, 'exchange');
  assert.equal(calls[0].body.code, '123456');
  assert.equal(calls[0].body.discordId, MEMBER);
  // The answer of the site never carries the code back.
  assert.equal(JSON.stringify(result).includes('123456'), false);
  assert.equal(api.health().lastOk.exchange, clock);
});

test('a wrong code is one short answer, and a bad shape never leaves the bot', async () => {
  const { calls, fetchImpl } = recorder([answer({ ok: false, reason: 'code' })]);
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl });

  const wrong = await api.exchange('000000', MEMBER, 'ada');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reason, 'code');
  assert.equal(calls.length, 1);

  // Five digits or a letter is not a code: no call at all.
  for (const code of ['12345', '12ab34', '', '1234567']) {
    const bad = await api.exchange(code, MEMBER, 'ada');
    assert.equal(bad.reason, 'code');
  }
  assert.equal(calls.length, 1, 'a code that is not six digits never leaves the bot');
});

test('me is kept for sixty seconds per person', async () => {
  let clock = 0;
  const { calls, fetchImpl } = recorder([answer()]);
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl, now: () => clock });

  const first = await api.me(MEMBER);
  assert.equal(first.ok, true);
  assert.equal(first.cached, false);
  assert.equal(calls.length, 1);

  clock = 59_000;
  const second = await api.me(MEMBER);
  assert.equal(second.cached, true);
  assert.equal(second.sites.length, 3);
  assert.equal(calls.length, 1, 'a button press must not hammer the API');

  clock = UPL_CACHE_MS + 1;
  await api.me(MEMBER);
  assert.equal(calls.length, 2, 'after one minute the site is asked again');
  assert.equal(UPL_CACHE_MS, 60_000);
  assert.equal(calls[0].body.action, 'me');
});

test('unlink forgets the link on both sides', async () => {
  const { calls, fetchImpl } = recorder([answer(), answer({ ok: true })]);
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl });

  await api.me(MEMBER);
  assert.equal(calls.length, 1);

  const done = await api.unlink(MEMBER);
  assert.equal(done.ok, true);
  assert.equal(calls[1].body.action, 'unlink');
  assert.equal(api.health().lastOk.unlink !== null, true);

  // The cache was dropped, so the next read asks again.
  await api.me(MEMBER);
  assert.equal(calls.length, 3);
});

test('without a key the bot asks nobody and says so in one line', async () => {
  let calls = 0;
  const api = createUplink({
    url: 'u',
    botKey: '',
    fetchImpl: async () => {
      calls += 1;
      return answer();
    },
  });

  assert.equal((await api.exchange('123456', MEMBER, 'ada')).reason, 'noKey');
  assert.equal((await api.me(MEMBER)).reason, 'noKey');
  assert.equal((await api.unlink(MEMBER)).reason, 'noKey');
  assert.equal(calls, 0);
  assert.equal(api.health().hasKey, false);

  const interaction = fakeInteraction();
  await linkWithCode(interaction, { lang: 'en', store: null, code: '123456', api });
  const payload = interaction.sent.at(-1);
  assert.match(body(payload), new RegExp(t('en', 'link.notReady').slice(0, 30)));
  assert.equal(payload.content, undefined, 'a missing key is a card, not a plain line');
});

test('a timeout stops after six seconds and retries once', async () => {
  let calls = 0;
  const api = createUplink({
    url: 'u',
    botKey: KEY,
    timeoutMs: 6000,
    fetchImpl: async () => {
      calls += 1;
      throw timeoutError();
    },
  });

  const result = await api.me(MEMBER);
  assert.equal(result.reason, 'timeout');
  assert.equal(calls, 2, 'one call and one retry, then it stops');
  assert.equal(UPL_TIMEOUT_MS, 6000);
});

test('a 503 gets one retry and then the answer', async () => {
  let calls = 0;
  const api = createUplink({
    url: 'u',
    botKey: KEY,
    fetchImpl: async () => {
      calls += 1;
      return calls === 1 ? answer({}, 503) : answer();
    },
  });

  const result = await api.me(MEMBER);
  assert.equal(result.ok, true);
  assert.equal(calls, 2);
  assert.equal(result.account.name, 'Ada');
});

test('a broken body is not a success', async () => {
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'not json' }) });
  const result = await api.me(MEMBER);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'body');
  assert.equal(normalizeAnswer({}).reason, 'body');
});

// ------------------------------------------------------------- the member panels

test('my-sites shows two per page, with views, version and the badge', () => {
  const empty = mySitesSpec('en', { sites: [] });
  assert.equal(empty.pages.length, 1);
  assert.match(JSON.stringify(empty.buttons), /private_build|Open \/build/);
  assert.ok(JSON.stringify(empty.buttons).includes(buildUrl()), 'the empty state points at /build');

  const filled = mySitesSpec('en', { sites: normalizeAnswer(SUCCESS).sites });
  assert.equal(filled.pages.length, 2, 'three sites, two per page');
  assert.equal(filled.pages[0].sections.length, 2);
  assert.equal(filled.pages[1].sections.length, 1);

  const firstPage = JSON.stringify(filled.pages[0]);
  assert.match(firstPage, /Ada Shop/);
  assert.match(firstPage, /ada-shop/);
  assert.match(firstPage, /42/);
  assert.match(firstPage, /version 3/);
  assert.match(firstPage, /live/);
  // The second site is offline, and the card says so.
  assert.match(firstPage, /offline/);
});

test('a member who is not linked gets one line and a Link button', async () => {
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl: async () => answer({ ok: false, reason: 'none' }) });
  const interaction = fakeInteraction();
  await showMySites(interaction, { lang: 'en', store: null, api });

  const payload = interaction.sent.at(-1);
  assert.match(body(payload), new RegExp(t('en', 'mySites.noneLine').slice(0, 30)));
  assert.ok(payload.embeds.length >= 1, 'one card');
  assert.match(JSON.stringify(payload.components), /link:start/);
});

test('a linked member sees a panel, and the store remembers the link', async () => {
  const store = createStore({ memory: true });
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl: async () => answer() });
  const interaction = fakeInteraction();
  await showMySites(interaction, { lang: 'en', store, api });

  const payload = interaction.sent.at(-1);
  assert.equal(payload.flags & MessageFlags.IsComponentsV2, MessageFlags.IsComponentsV2);
  assert.match(JSON.stringify(payload.components), /Ada Shop/);
  assert.equal(store.isLinked(GUILD, MEMBER), true);
  assert.equal(store.linkedCount(GUILD), 1);
});

test('my-builds lists the score and the style, newest first', async () => {
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl: async () => answer() });
  const interaction = fakeInteraction();
  await showMyBuilds(interaction, { lang: 'en', store: null, api });

  const payload = interaction.sent.at(-1);
  const text = JSON.stringify(payload.components);
  assert.match(text, /94/);
  assert.match(text, /Quiet/);
  assert.match(text, /61/);
  assert.match(text, /Noir/);
  assert.ok(text.indexOf('Quiet') < text.indexOf('Noir'), 'the newest build comes first');
  assert.match(text, /Open the newest/);

  const emptyBuilds = myBuildsSpec('en', { builds: [] });
  assert.ok(JSON.stringify(emptyBuilds.buttons).includes(buildUrl()), 'an empty list points at /build');
});

test('unlink says it is done and that the sites stay on the site', async () => {
  const store = createStore({ memory: true });
  store.setLink(GUILD, MEMBER, { name: 'Ada', sites: 3 });
  const api = createUplink({ url: 'u', botKey: KEY, fetchImpl: async () => answer({ ok: true }) });
  const interaction = fakeInteraction();

  await unlinkFlow(interaction, { lang: 'en', store, api });
  const text = JSON.stringify(interaction.sent.at(-1).components);
  assert.match(text, /Unlinked/);
  assert.match(text, /still on the site/);
  assert.equal(store.isLinked(GUILD, MEMBER), false);
  assert.equal(store.linkedCount(GUILD), 0);
});

// ------------------------------------------------------------------- health

test('the health page shows names and ticks, never a value', () => {
  const env = envReport({ DISCORD_TOKEN: 'a-real-looking-token', UPL_BOT_KEY: '' });
  assert.equal(env.find((entry) => entry.name === 'DISCORD_TOKEN').set, true);
  assert.equal(env.find((entry) => entry.name === 'UPL_BOT_KEY').set, false);
  assert.equal(env.find((entry) => entry.name === 'UPLIFT_STATS_KEY').set, false);

  const stats = createStats();
  stats.error('link', new Error('the site did not answer'));
  assert.equal(stats.errors(10).length, 1);

  const spec = healthSpec('en', {
    uptimeMs: 90_000,
    memory: { heapUsed: 8 * 1024 * 1024, rss: 20 * 1024 * 1024 },
    env,
    errors: stats.errors(10),
    apis: [
      { name: 'Link: me', at: null },
      { name: 'The stats function', at: Date.now() - 5000 },
    ],
    linked: 2,
  });

  const text = JSON.stringify(spec);
  assert.match(text, /UPL_BOT_KEY/);
  assert.ok(text.includes('○ `UPL_BOT_KEY`'), 'a missing name must show a cross');
  assert.ok(text.includes('✓ `DISCORD_TOKEN`'), 'a set name must show a tick');
  assert.match(text, /\/link/);
  assert.match(text, /never/);
  assert.equal(text.includes('a-real-looking-token'), false, 'a value must never reach the page');
  assert.match(text, /001:30|1m 30s|90s/, 'uptime is shown');
});
