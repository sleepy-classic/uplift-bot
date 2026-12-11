// Piece 8: the stats JSON and its fallback, the cache, the seven-day chart, the
// wall pages and badges, the edit loop and the one-message rule. No network.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STATS_CACHE_MS,
  STATS_REFRESH_MS,
  chartRows,
  createLiveStats,
  ensureStatsPanel,
  normalizeStats,
  parseStatsPayload,
  recordHistory,
  sevenDayChart,
  statsPanelSpec,
} from '../src/features/live-stats.js';
import { wallBadge, wallPages, wallTop, hallOfFame, normalizeSites } from '../src/features/wall.js';
import { checkBadges, flameStrip, streakOf } from '../src/features/checks.js';
import { createStore } from '../src/store.js';
import { redact } from '../src/logger.js';
import { t } from '../src/i18n.js';

const GUILD = '1580588452624212041';
const SAMPLE = {
  visitors: { today: 12, week: 80, total: 400 },
  checks: { today: 5, total: 210 },
  upgrades: { today: 2, total: 120 },
  shares: 3,
  downloads: 4,
  waitlist: 20,
  avgScoreBefore: 62,
  avgScoreAfter: 91,
  updatedAt: '2026-12-10T10:00:00Z',
  sites: [
    {
      host: 'sommer.example',
      title: 'Bakery Sommer',
      scoreBefore: 62,
      scoreAfter: 91,
      style: 'Quiet',
      tookUpgrade: true,
      when: '2026-12-09T10:00:00Z',
    },
  ],
};

function answer(body = SAMPLE) {
  return { ok: true, text: async () => JSON.stringify(body) };
}

// ---------------------------------------------------------------- the JSON

test('the stats JSON is read without a guess', () => {
  const data = normalizeStats(SAMPLE);
  assert.equal(data.visitors.today, 12);
  assert.equal(data.checks.total, 210);
  assert.equal(data.upgrades.today, 2);
  assert.equal(data.avgScoreBefore, 62);
  assert.equal(data.sites.length, 1);

  // Zeros are real numbers, not a missing answer.
  const zeros = normalizeStats({ visitors: { today: 0, week: 0, total: 0 }, checks: { today: 0, total: 0 }, upgrades: { today: 0, total: 0 } });
  assert.equal(zeros.visitors.today, 0);

  // A body without the three counters is not an answer.
  assert.equal(normalizeStats({}), null);
  assert.equal(normalizeStats(null), null);
  assert.deepEqual(parseStatsPayload('not json'), { ok: false, reason: 'body' });
  assert.deepEqual(parseStatsPayload('{}'), { ok: false, reason: 'body' });
  assert.equal(parseStatsPayload(JSON.stringify(SAMPLE)).ok, true);
});

test('a failed call gives one quiet line, never a zero', () => {
  // v1.11.0: no second panel and no made-up number, only one line.
  const spec = statsPanelSpec('en', { status: 'warm', data: null, at: null, history: [] });
  const text = JSON.stringify(spec);
  assert.equal(text.includes('## 0'), false, 'the quiet panel must not show a made-up zero');
  assert.equal(spec.pages[0].title, t('en', 'live.title'));
  assert.equal(spec.pages[0].intro, t('en', 'live.failLine'));
  assert.equal(spec.pages[0].sections.length, 0, 'one quiet line, nothing else');
});

// ---------------------------------------------------------------- the cache

test('the last good answer lives for sixty seconds', async () => {
  let clock = 0;
  let calls = 0;
  let fail = false;
  const live = createLiveStats({
    key: 'test-key',
    now: () => clock,
    fetchImpl: async () => {
      calls += 1;
      if (fail) throw new Error('down');
      return answer();
    },
  });

  const first = await live.get();
  assert.equal(first.status, 'ok');
  assert.equal(calls, 1);

  // A second read inside the minute does not call the function again.
  clock = 30_000;
  const second = await live.get();
  assert.equal(second.status, 'ok');
  assert.equal(second.cached, true);
  assert.equal(calls, 1);

  // A forced refresh that fails still shows the last good answer inside the minute.
  fail = true;
  clock = 59_000;
  const stale = await live.get({ force: true });
  assert.equal(stale.status, 'ok');
  assert.equal(stale.stale, true);
  assert.equal(stale.data.visitors.today, 12);

  // After one minute without an answer, the panel has no numbers at all.
  clock = STATS_CACHE_MS + 60_000;
  const cold = await live.get({ force: true });
  assert.equal(cold.status, 'warm');
  assert.equal(cold.data, null);
  assert.equal(STATS_CACHE_MS, 60 * 1000);
  assert.equal(STATS_REFRESH_MS, 5 * 60 * 1000);
});

test('without a key the bot asks nobody and shows warming up', async () => {
  let calls = 0;
  const live = createLiveStats({ key: '', fetchImpl: async () => ((calls += 1), answer()) });
  const view = await live.get({ force: true });
  assert.equal(view.status, 'warm');
  assert.equal(view.reason, 'noKey');
  assert.equal(calls, 0);
  assert.equal(live.health().status, 'noKey');
});

// ---------------------------------------------------------------- the chart

test('the seven-day chart holds seven days of blocks', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0);
  const rows = chartRows({
    data: { days: [{ date: '2026-12-10', visitors: 12 }] },
    history: [{ date: '2026-12-09', visitors: 6 }],
    now,
  });
  assert.equal(rows.length, 7);
  assert.equal(rows.at(-1).date, '2026-12-10');
  assert.equal(rows.at(-1).visitors, 12);
  assert.equal(rows.at(-2).visitors, 6);
  assert.equal(rows[0].visitors, null, 'a day nobody saw stays empty');

  const chart = sevenDayChart(rows);
  assert.equal(chart.split('\n').length, 7);
  assert.match(chart, /█/);
  assert.match(chart, /░/);
  assert.equal(sevenDayChart(rows, { empty: true }).includes('█'), false);
  // The chart draws with blocks only, never with a made-up value for a gap.
  assert.equal(chart.split('\n').at(-1).includes('12'), true);
  assert.equal(chart.split('\n')[0].includes('·'), true, 'a day with no answer is a dash');
});

test('the history keeps one line per day', () => {
  const store = createStore({ memory: true });
  recordHistory(store, GUILD, normalizeStats(SAMPLE), Date.UTC(2026, 11, 10, 12, 0));
  recordHistory(store, GUILD, normalizeStats(SAMPLE), Date.UTC(2026, 11, 10, 18, 0));
  const history = store.live(GUILD).history;
  assert.equal(history.length, 1);
  assert.equal(history[0].date, '2026-12-10');
  assert.equal(history[0].visitors, 12);
});

// ----------------------------------------------------------------- the wall

test('the wall shows three sites per page and the right badge', () => {
  const sites = Array.from({ length: 7 }, (unused, index) => ({
    host: `site${index}.example`,
    title: `Site ${index}`,
    scoreBefore: 40 + index,
    scoreAfter: 80 + index,
    style: 'Quiet',
    tookUpgrade: index % 2 === 0,
  }));
  const pages = wallPages(sites);
  assert.equal(pages.length, 3);
  assert.equal(pages[0].length, 3);
  assert.equal(pages[2].length, 1);

  assert.equal(wallBadge('en', { tookUpgrade: true }), t('en', 'wall.badgeTook'));
  assert.equal(wallBadge('en', { tookUpgrade: false }), t('en', 'wall.badgeThinking'));
  assert.equal(wallBadge('de', { tookUpgrade: true }), t('de', 'wall.badgeTook'));
  assert.notEqual(t('en', 'wall.badgeTook'), t('de', 'wall.badgeTook'));

  const top = wallTop(sites, 3);
  assert.equal(top.length, 3);
  assert.equal(top[0].host, sites[0].host);
  assert.equal(wallTop(sites, 10).length, 7);
});

test('a site without a real host is dropped and a URL is cleaned', () => {
  const sites = normalizeSites([
    { host: 'https://Bakery.example/path', scoreBefore: 60, scoreAfter: 88 },
    { host: 'not a host' },
    null,
  ]);
  assert.equal(sites.length, 1);
  assert.equal(sites[0].host, 'bakery.example');
  assert.equal(sites[0].afterUrl, 'https://bakery.example');
});

test('the hall of fame takes the best upgrade of the week', () => {
  const now = Date.UTC(2026, 11, 10);
  const sites = normalizeSites([
    { host: 'old.example', scoreBefore: 10, scoreAfter: 90, when: '2026-11-01T00:00:00Z' },
    { host: 'new.example', scoreBefore: 60, scoreAfter: 90, when: '2026-12-09T00:00:00Z' },
  ]);
  assert.equal(hallOfFame(sites, now).host, 'new.example');
  assert.equal(hallOfFame([], now), null);
});

// ------------------------------------------------------------- one message

class FakeMessage {
  constructor(channel, payload) {
    this.id = `msg-${(FakeMessage.count += 1)}`;
    this.channel = channel;
    this.components = payload?.components ?? [];
    this.embeds = payload?.embeds ?? [];
    this.files = payload?.files ?? [];
    this.pinned = false;
    this.edits = 0;
    this.author = { bot: true };
  }
  async edit(payload = {}) {
    this.edits += 1;
    if (payload.components) this.components = payload.components;
    if (payload.embeds) this.embeds = payload.embeds;
    return this;
  }
  async pin() {
    this.pinned = true;
    return this;
  }
}
FakeMessage.count = 0;

class FakeChannel {
  constructor() {
    this.id = 'chan-stats';
    this.guild = { id: GUILD };
    this.sent = [];
    this.store = new Map();
    this.messages = {
      fetch: async (id) => {
        if (typeof id === 'string') {
          const found = this.store.get(id);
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
    this.sent.push(message);
    return message;
  }
}

test('the stats panel is one message, pinned, edited again and again', async () => {
  const store = createStore({ memory: true });
  const channel = new FakeChannel();
  const view = { status: 'ok', data: normalizeStats(SAMPLE), at: Date.now(), history: [] };

  const first = await ensureStatsPanel(channel, { store, lang: 'en', view });
  assert.equal(first.created, true);
  assert.equal(first.message.pinned, true);
  assert.equal(first.message.edits, 1, 'the first show grows the bars in one extra edit');

  await ensureStatsPanel(channel, { store, lang: 'en', view });
  await ensureStatsPanel(channel, { store, lang: 'en', view });

  assert.equal(channel.sent.length, 1, 'a restart must not post a second panel');
  assert.ok(channel.sent[0].edits >= 3, 'every refresh edits the same message');
  assert.equal(store.ids(GUILD)['message.livestats'], channel.sent[0].id);
});

// ---------------------------------------------------------------- no secrets

test('no key or token reaches a log line', () => {
  const key = 'anon-secret-value-1234567890';
  const previous = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_ANON_KEY = key;
  try {
    const line = redact(`call failed with ${key} and token abcdefghijklmnop`);
    assert.equal(line.includes(key), false, 'the anon key must be hidden');
    assert.match(line, /\[hidden\]/);
  } finally {
    if (previous === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = previous;
  }
});

// ---------------------------------------------------------- check badges

test('check badges come from real checks, and a streak ends at a gap', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0);
  const days = ['2026-12-08', '2026-12-09', '2026-12-10'];
  assert.equal(streakOf(days, now), 3);
  assert.equal(streakOf(['2026-12-10'], now), 1);
  assert.equal(streakOf(['2026-12-08'], now), 0);
  assert.equal(flameStrip(3).length, 7);

  const record = { total: 10, hosts: { 'bakery.example': now, 'old.example': now } };
  const badges = checkBadges(record, [
    { host: 'bakery.example', scoreBefore: 62, scoreAfter: 91, tookUpgrade: true },
    { host: 'other.example', scoreBefore: 40, scoreAfter: 95 },
  ]);
  assert.equal(badges.firstCheck, true);
  assert.equal(badges.tenChecks, true);
  assert.equal(badges.tookUpgrade, true);
  assert.equal(badges.wallStar, true);
  assert.equal(checkBadges({ total: 0 }, []).firstCheck, false);
});
