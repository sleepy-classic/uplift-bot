// v1.31.0: the cache, the one-tap site check and the reply-time numbers.
// No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createCache } from '../src/features/cache.js';
import {
  CHECK_OPEN_ID,
  CHECK_FORM_ID,
  checkModal,
  checkSpec,
  handleQuickCheck,
  recentChecks,
  resetCheckCache,
  tokenOf,
  urlOf,
  cacheStats,
} from '../src/features/quick-check.js';
import { scoreCache, scoreSite } from '../src/score.js';
import { createStats } from '../src/features/stats.js';
import { createStore } from '../src/store.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { t } from '../src/i18n.js';

const GUILD = '900000000000000001';
const LANGS = ['en', 'de'];
const json = (value) => JSON.parse(JSON.stringify(value));

const RESULT = {
  url: 'https://example.com/',
  finalUrl: 'https://example.com/',
  score: 78,
  passed: 8,
  total: 10,
  failing: ['imgAlt', 'description'],
  results: [
    { key: 'https', pass: true, weight: 10 },
    { key: 'title', pass: true, weight: 12 },
    { key: 'description', pass: false, weight: 10 },
    { key: 'viewport', pass: true, weight: 10 },
    { key: 'lang', pass: true, weight: 8 },
    { key: 'imgAlt', pass: false, weight: 12 },
    { key: 'h1', pass: true, weight: 10 },
    { key: 'headingOrder', pass: true, weight: 10 },
    { key: 'labels', pass: true, weight: 8 },
    { key: 'size', pass: true, weight: 10 },
  ],
  data: { imagesWithoutAlt: 2, images: 2, bytes: 1000 },
};

// ------------------------------------------------------------------- cache

test('the cache keeps a value for its time and drops it after', () => {
  let now = 1000;
  const cache = createCache({ ttlMs: 500, now: () => now });
  cache.set('a', 1);
  assert.equal(cache.get('a'), 1);
  now += 400;
  assert.equal(cache.get('a'), 1, 'inside the time');
  now += 200;
  assert.equal(cache.get('a'), null, 'after the time');
  assert.equal(cache.get('a'), null);
  const stats = cache.stats();
  assert.equal(stats.hits, 2, 'two reads inside the time');
  assert.ok(stats.misses >= 1);
  assert.equal(cache.size(), 0, 'an old value is dropped on the read');
});

test('two presses for the same key share one job', async () => {
  const cache = createCache({ ttlMs: 1000 });
  let runs = 0;
  const job = () =>
    new Promise((resolve) => {
      setTimeout(() => {
        runs += 1;
        resolve('answer');
      }, 10);
    });
  const [first, second] = await Promise.all([cache.memo('k', job), cache.memo('k', job)]);
  assert.equal(runs, 1, 'the job must run once');
  assert.equal(first.value, 'answer');
  assert.equal(second.value, 'answer');
  assert.equal(second.shared || first.shared, true);
  assert.equal(cache.stats().shared, 1);
  // A third press reads the kept value.
  const third = await cache.memo('k', job);
  assert.equal(third.cached, true);
  assert.equal(runs, 1);
});

test('the cache never grows past its limit, and force skips the value', async () => {
  const cache = createCache({ ttlMs: 1000, max: 2 });
  cache.set('a', 1);
  cache.set('b', 2);
  cache.set('c', 3);
  assert.equal(cache.size(), 2);
  assert.equal(cache.get('a'), null, 'the oldest left');
  let runs = 0;
  const job = async () => {
    runs += 1;
    return runs;
  };
  assert.equal((await cache.memo('b', job)).cached, true);
  assert.equal((await cache.memo('b', job, { force: true })).value, 1);
  assert.equal(runs, 1, 'a forced read runs the job');
});

test('the site score is read once in five minutes', async () => {
  resetCheckCache();
  let calls = 0;
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    url: 'https://cache.example/',
    headers: new Map([['content-type', 'text/html']]),
    body: null,
    text: async () => {
      calls += 1;
      return '<!doctype html><html lang="en"><head><title>A page with a clear title</title><meta name="description" content="A description that is long enough to pass."><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>Hello</h1><p>text</p></body></html>';
    },
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const first = await scoreSite('https://cache.example/');
    assert.equal(first.cached, false);
    assert.ok(first.score > 0);
    const second = await scoreSite('https://cache.example/');
    assert.equal(second.cached, true);
    assert.equal(calls, 1, 'the second look must not read the page');
    const forced = await scoreSite('https://cache.example/', { force: true });
    assert.equal(forced.cached, false);
    assert.equal(calls, 2, 'Check again reads the page');
    assert.equal((await scoreSite('not a link', { fetchImpl })).error, 'badUrl');
    const stats = cacheStats();
    assert.ok(stats.hits >= 1);
    assert.ok(scoreCache.size() >= 1, 'the good read stays in the cache');
  } finally {
    globalThis.fetch = realFetch;
  }
});

// -------------------------------------------------------------- the card

test('the check card shows the score, three fixes and every check', () => {
  for (const lang of LANGS) {
    const token = tokenOf('https://example.com/');
    const spec = checkSpec(lang, { result: RESULT, token, cached: true, ageMs: 120_000 });
    assert.ok(spec.pages.length >= 3, `${lang}: score, checks, board`);
    const first = JSON.stringify(json(buildPanelPayload(spec, 0, null)));
    assert.ok(first.includes('78/100'), `${lang}: no score`);
    assert.ok(first.includes('example.com'), `${lang}: no host`);
    assert.ok(first.includes(`check:again:${token}`), `${lang}: no check-again button`);
    assert.ok(first.includes(`check:audit:${token}`), `${lang}: no audit button`);
    assert.ok(first.includes(t(lang, 'quick.cachedFor', { seconds: 120 })), `${lang}: no cache line`);

    const audit = spec.pages
      .slice(1, spec.pages.length - 1)
      .map((_, index) => JSON.stringify(json(buildPanelPayload(spec, index + 1, null))))
      .join('');
    assert.ok(audit.length > 0, `${lang}: no audit page`);
    for (const entry of RESULT.results) {
      assert.ok(audit.includes(t(lang, `check.${entry.key}`)), `${lang}: ${entry.key} missing`);
    }
    assert.ok(audit.includes(`check:back:${token}`), `${lang}: no back button`);
  }
});

test('a card never carries an emoji', () => {
  const spec = checkSpec('en', { result: RESULT, token: 'abcd1234' });
  const body = JSON.stringify(json(buildPanelPayload(spec, 0, null)));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(body), 'no emoji in the card');
});

test('the board lists the last checks, newest first', () => {
  const store = createStore({ memory: true });
  store.addCheck(GUILD, 'u1', 'one.example', 1000);
  store.addCheck(GUILD, 'u2', 'two.example', 5000);
  const rows = recentChecks(store, GUILD);
  assert.equal(rows[0].host, 'two.example');
  assert.equal(rows[1].host, 'one.example');
  assert.equal(recentChecks(store, 'other-guild').length, 0);
});

test('the form asks for one link and the button opens it', async () => {
  const modal = json(checkModal('de'));
  assert.equal(modal.custom_id, CHECK_FORM_ID);
  assert.ok(modal.title.length <= 45);
  assert.equal(modal.components[0].components[0].custom_id, 'url');

  const opened = fakePress({ customId: CHECK_OPEN_ID, isButton: () => true });
  assert.equal(await handleQuickCheck(opened, { lang: 'en' }), true);
  assert.equal(opened.modal, true, 'the modal did not open');
  assert.equal(await handleQuickCheck(fakePress({ customId: 'other:thing' }), { lang: 'en' }), false);
});

test('a submitted link answers from the cache, in one card', async () => {
  resetCheckCache();
  scoreCache.set('https://example.com/', { ...RESULT });
  const press = fakePress({ customId: CHECK_FORM_ID, modal: true, fields: { url: 'example.com' } });
  assert.equal(await handleQuickCheck(press, { lang: 'en' }), true);
  assert.equal(press.deferred, true, 'the answer must be deferred first');
  const body = JSON.stringify(press.lastEdit);
  assert.ok(body.includes('78/100'), 'no score');
  assert.ok((press.lastEdit.files ?? []).length > 0, 'the card travels with its picture');
});

test('the audit page opens from the button without a new read', async () => {
  resetCheckCache();
  scoreCache.set('https://example.com/', { ...RESULT });
  const token = tokenOf('https://example.com/');
  const press = fakePress({ customId: `check:audit:${token}` });
  assert.equal(await handleQuickCheck(press, { lang: 'en' }), true);
  const body = JSON.stringify(press.lastUpdate);
  assert.ok(body.includes(t('en', 'check.https')), 'the audit page is missing');
  assert.equal(urlOf(token), 'https://example.com/');
});

// ------------------------------------------------------------- reply time

test('the reply time is measured, with p50 and p95', () => {
  const stats = createStats();
  assert.equal(stats.speed().count, 0);
  for (const ms of [100, 120, 140, 160, 900]) stats.timing('/status', ms);
  const speed = stats.speed();
  assert.equal(speed.count, 5);
  assert.equal(speed.p50, 140);
  assert.equal(speed.p95, 900);
  assert.equal(speed.average, 284);
  assert.equal(speed.slowest.ms, 900);
});

// ----------------------------------------------------------------- helpers

function fakePress({ customId, values = [], modal = false, fields = null, staff = false, isButton = null }) {
  const press = {
    customId,
    values,
    deferred: false,
    replied: false,
    modal: false,
    updated: false,
    user: { id: 'u1', username: 'ada', tag: 'ada#1' },
    guildId: GUILD,
    guild: { id: GUILD },
    member: { id: 'u1', permissions: { has: () => staff }, roles: { cache: new Map() } },
    channel: { id: 'c1', name: 'ticket-ada' },
    lastEdit: null,
    lastUpdate: null,
    isStringSelectMenu: () => !modal && values.length > 0,
    isButton: () => (isButton ? isButton() : !modal && values.length === 0),
    isModalSubmit: () => modal,
    fields: fields ? { getTextInputValue: (name) => fields[name] ?? '' } : undefined,
    showModal: async () => {
      press.modal = true;
    },
    deferReply: async () => {
      press.deferred = true;
    },
    deferUpdate: async () => {
      press.deferred = true;
    },
    reply: async (payload) => {
      press.replied = true;
      press.lastReply = payload;
    },
    editReply: async (payload) => {
      press.lastEdit = payload;
    },
    update: async (payload) => {
      press.updated = true;
      press.lastUpdate = payload;
    },
    message: { edit: async () => {} },
  };
  return press;
}
