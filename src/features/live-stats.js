// Live numbers from the Uplift site.
// One public Supabase function answers with JSON. The bot never invents a
// number: a failed call shows "numbers are warming up", and the last good
// answer is kept for ten minutes.

import { S, bar, formatNumber } from '../ui/theme.js';
import { PANEL_FLAGS, buildPanelPayload, page, section, actionButton, buttonRow } from '../ui/panel.js';
import { linkButton } from '../ui/components.js';
import { ButtonStyle } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { card } from '../ui/embeds.js';
import { roomWeek } from './room-check.js';
import { logError, logWarn } from '../logger.js';
import { ensureWallPanel, normalizeSites } from './wall.js';
// v1.16.0: the daily card rides on this loop.
import { runDigestCheck } from './daily-digest.js';
// v1.21.0: so does the weekly report for the team.
import { runWeeklyCheck } from './weekly-report.js';
// v1.22.0: and the small copy of the repo behind /roadmap.
import { currentRoadmap } from './roadmap-live.js';

export const STATS_CACHE_MS = 60 * 1000;
export const STATS_REFRESH_MS = 5 * 60 * 1000;
export const STATS_HISTORY_DAYS = 7;
export const STATS_FETCH_MS = 6000;

function number(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function group(raw, keys) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of keys) out[key] = number(raw[key]);
  return out;
}

function days(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(entry.date ?? '')))
    .map((entry) => ({
      date: String(entry.date),
      visitors: number(entry.visitors),
      checks: number(entry.checks),
    }))
    .slice(-31);
}

function updatedMs(value) {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

// Reads one answer into a shape the panels use. Anything missing stays null.
export function normalizeStats(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const visitors = group(raw.visitors, ['today', 'week', 'total']);
  const checks = group(raw.checks, ['today', 'total']);
  const upgrades = group(raw.upgrades, ['today', 'total']);
  if (!visitors || !checks || !upgrades) return null;
  if (visitors.today === null && visitors.total === null) return null;

  return {
    visitors,
    checks,
    upgrades,
    shares: number(raw.shares),
    downloads: number(raw.downloads),
    waitlist: number(raw.waitlist),
    avgScoreBefore: number(raw.avgScoreBefore),
    avgScoreAfter: number(raw.avgScoreAfter),
    updatedAt: updatedMs(raw.updatedAt),
    sites: Array.isArray(raw.sites) ? raw.sites : [],
    days: days(raw.days),
  };
}

// A body that is not JSON, or JSON without the three counters, is not an answer.
export function parseStatsPayload(text) {
  if (text && typeof text === 'object') {
    const data = normalizeStats(text);
    return data ? { ok: true, data } : { ok: false, reason: 'body' };
  }
  try {
    const data = normalizeStats(JSON.parse(String(text ?? '')));
    return data ? { ok: true, data } : { ok: false, reason: 'body' };
  } catch {
    return { ok: false, reason: 'body' };
  }
}

function callStats(url, key, fetchImpl, timeoutMs) {
  const headers = { Accept: 'application/json', apikey: key, Authorization: `Bearer ${key}` };
  const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
  return fetchImpl(url, { method: 'GET', headers, signal });
}

// One instance per process. `get` never throws and never logs the key.
export function createLiveStats({
  url = config.statsUrl,
  key = config.statsKey,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  cacheMs = STATS_CACHE_MS,
  timeoutMs = STATS_FETCH_MS,
  initial = null,
} = {}) {
  let last = initial && initial.data ? { data: initial.data, at: Number(initial.at ?? 0) } : null;
  let reason = null;

  const ok = (cached) => ({ status: 'ok', data: last.data, at: last.at, cached, reason });
  const warm = (why) => ({ status: 'warm', data: null, at: last?.at ?? null, reason: why });

  async function get({ force = false } = {}) {
    const at = now();
    if (!force && last && at - last.at <= cacheMs) {
      reason = null;
      return ok(true);
    }
    if (!key) {
      reason = 'noKey';
      return warm(reason);
    }
    // v1.11.0: six seconds, then one retry, then the quiet line.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await callStats(url, key, fetchImpl, timeoutMs);
        if (!response || response.ok !== true) {
          reason = 'http';
          if (Number(response?.status ?? 0) >= 500) continue;
          break;
        }
        const parsed = parseStatsPayload(await response.text());
        if (!parsed.ok) {
          reason = parsed.reason ?? 'body';
          break;
        }
        last = { data: parsed.data, at };
        reason = null;
        return ok(false);
      } catch {
        // A timeout, a broken DNS or a function that is not deployed yet.
        reason = 'fetch';
      }
    }
    if (last && at - last.at <= cacheMs) return { ...ok(true), stale: true };
    return warm(reason);
  }

  return {
    get,
    cacheMs,
    lastGood: () => last,
    // For /status: a short, honest line about the function.
    health() {
      if (!key) return { status: 'noKey', at: null, ageMs: null };
      if (!last) return { status: 'warm', at: null, ageMs: null };
      return { status: 'ok', at: last.at, ageMs: Math.max(0, now() - last.at) };
    },
  };
}

// ------------------------------------------------------------- seven-day chart

export function dayKey(at = Date.now()) {
  return new Date(at).toISOString().slice(0, 10);
}

function lastSevenDays(now = Date.now()) {
  const out = [];
  const today = new Date(now);
  for (let offset = STATS_HISTORY_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    out.push(date.toISOString().slice(0, 10));
  }
  return out;
}

// The site may send its own days. When it does not, the bot's saved history is
// used. A day that was never seen stays empty; no value is made up.
export function chartRows({ data = null, history = [], now = Date.now() } = {}) {
  const fromSite = new Map((data?.days ?? []).map((entry) => [entry.date, entry]));
  const fromStore = new Map((history ?? []).map((entry) => [entry.date, entry]));
  return lastSevenDays(now).map((date) => {
    const entry = fromSite.get(date) ?? fromStore.get(date) ?? null;
    return { date, visitors: entry?.visitors ?? null, checks: entry?.checks ?? null };
  });
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// One row per day: Mon ◆◆◆◇◇ 12. A day with no answer shows a quiet dash.
export function sevenDayChart(rows, { width = 6, empty = false } = {}) {
  const values = rows.map((row) => Number(row.visitors ?? 0));
  const peak = Math.max(1, ...values);
  return rows
    .map((row, index) => {
      const label = WEEKDAY[new Date(`${row.date}T00:00:00Z`).getUTCDay()] ?? row.date.slice(5);
      if (row.visitors === null || row.visitors === undefined) return `${label} ${S.off.repeat(width)} ${S.dot}`;
      const blocks = empty ? S.off.repeat(width) : bar(row.visitors, peak, width);
      return `${label} ${blocks} ${formatNumber(row.visitors)}`;
    })
    .join('\n');
}

// Keeps one line per UTC day, for the days the site did not send.
export function recordHistory(store, guildId, data, at = Date.now()) {
  if (!store || !data) return [];
  const entry = store.live(guildId);
  const list = Array.isArray(entry.history) ? entry.history : [];
  const date = dayKey(at);
  const line = {
    date,
    visitors: data.visitors?.today ?? null,
    checks: data.checks?.today ?? null,
    upgrades: data.upgrades?.today ?? null,
  };
  const history = [...list.filter((row) => row.date !== date), line]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(-31);
  entry.history = history;
  store.save();
  return history;
}

function dash(lang, value) {
  return value === null || value === undefined ? t(lang, 'live.none') : formatNumber(value);
}

function scoreLine(lang, data) {
  if (data.avgScoreBefore === null && data.avgScoreAfter === null) return t(lang, 'live.none');
  const gain =
    data.avgScoreAfter !== null && data.avgScoreBefore !== null
      ? Math.round((data.avgScoreAfter - data.avgScoreBefore) * 10) / 10
      : null;
  return t(lang, 'live.scoresLine', {
    before: dash(lang, data.avgScoreBefore),
    after: dash(lang, data.avgScoreAfter),
    gain: gain === null ? t(lang, 'live.none') : `${gain >= 0 ? '+' : ''}${gain}`,
  });
}

function smallLine(lang, data) {
  return t(lang, 'live.smallLine', {
    shares: dash(lang, data.shares),
    downloads: dash(lang, data.downloads),
    waitlist: dash(lang, data.waitlist),
  });
}

function panelButtons(lang, siteUrl) {
  return [
    buttonRow(
      actionButton('stats:refresh', `${S.arrow} ${t(lang, 'live.refresh')}`, ButtonStyle.Secondary),
      linkButton(t(lang, 'live.openSite'), siteUrl),
    ),
  ];
}

// The dashboard: big numbers, a thin chart, quiet labels.
// v1.11.0: a failed call gives one quiet line, not a second panel.
export function statsPanelSpec(lang, view, { siteUrl = config.siteUrl, emptyBars = false, now = Date.now(), store = null, guildId = null } = {}) {
  const failed = view?.status !== 'ok' || !view?.data;
  if (failed) {
    return {
      lang,
      pages: [
        page({
          title: t(lang, 'live.title'),
          intro: t(lang, 'live.failLine'),
          sections: [],
        }),
      ],
      buttons: panelButtons(lang, siteUrl),
    };
  }

  const data = view.data;
  const rows = chartRows({ data, history: view?.history ?? [], now });
  const updated = view.at ? `<t:${Math.floor(Number(view.at) / 1000)}:R>` : t(lang, 'live.none');

  return {
    lang,
    pages: [
      page({
        title: t(lang, 'live.title'),
        intro: t(lang, 'live.intro'),
        sections: [
          section(t(lang, 'live.visitors'), `## ${dash(lang, data.visitors.today)}\n-# ${t(lang, 'live.visitorsLine', {
            week: dash(lang, data.visitors.week),
            total: dash(lang, data.visitors.total),
          })}`),
          section(t(lang, 'live.checks'), `## ${dash(lang, data.checks.today)}\n-# ${t(lang, 'live.checksLine', {
            total: dash(lang, data.checks.total),
          })}`),
          // The gold accent and the one big mark belong to the upgrades.
          section(
            t(lang, 'live.upgrades'),
            `## ${dash(lang, data.upgrades.today)} ${S.mark}\n-# ${t(lang, 'live.upgradesLine', {
              total: dash(lang, data.upgrades.total),
            })}`,
          ),
          section(t(lang, 'live.scores'), `${scoreLine(lang, data)}\n${smallLine(lang, data)}`),
          // v1.20.0: the checks that links in #show-your-site started, this week.
          section(
            t(lang, 'room.stats'),
            roomWeek({ store, guildId }) === null ? t(lang, 'common.none') : mono(formatNumber(roomWeek({ store, guildId }))),
          ),
          section(t(lang, 'live.chart'), `${sevenDayChart(rows, { empty: emptyBars })}\n-# ${t(lang, 'live.updated', { when: updated })}`),
        ],
      }),
    ],
    buttons: panelButtons(lang, siteUrl),
  };
}

// The chart alone, for /visits.
export function visitsSpec(lang, view, { now = Date.now() } = {}) {
  const rows = chartRows({ data: view?.data ?? null, history: view?.history ?? [], now });
  const any = rows.some((row) => row.visitors !== null);
  return {
    lang,
    pages: [
      page({
        title: t(lang, 'live.visitsTitle'),
        intro: t(lang, 'live.visitsIntro'),
        sections: [
          section(
            t(lang, 'live.chart'),
            any ? sevenDayChart(rows) : `${S.off.repeat(6)} ${S.dot}\n${t(lang, 'live.chartEmpty')}`,
          ),
          section(t(lang, 'live.health'), t(lang, view?.status === 'ok' ? 'live.healthOk' : 'live.warmingBody', {
            seconds: view?.at ? Math.max(0, Math.round((Date.now() - Number(view.at)) / 1000)) : 0,
          })),
        ],
      }),
    ],
    buttons: panelButtons(lang, config.siteUrl),
  };
}

export function livePayload(spec, index = 0) {
  return buildPanelPayload(spec, index, null);
}

// ------------------------------------------------------------------ one message

function channelByName(guild, name) {
  const wanted = String(name).toLowerCase();
  for (const channel of guild?.channels?.cache?.values?.() ?? []) {
    if (String(channel?.name).toLowerCase() === wanted && channel?.type === 0) return channel;
  }
  return null;
}

export { channelByName };

async function findPanelMessage(channel, marker) {
  const recent = await channel.messages?.fetch?.({ limit: 50 }).catch(() => null);
  for (const message of recent?.values?.() ?? []) {
    if (!message?.author?.bot) continue;
    try {
      if (JSON.stringify(message.components ?? []).includes(marker)) return message;
    } catch {
      // A message with broken components is not our panel.
    }
  }
  return null;
}

// Keeps exactly one stats message in #stats: creates it once, pins it, then
// edits that same message. On the first show the bars arrive in one extra edit.
export async function ensureStatsPanel(channel, { store, lang, view, siteUrl = config.siteUrl } = {}) {
  const guildId = String(channel?.guild?.id ?? channel?.guildId ?? '');
  const key = 'message.livestats';
  let message = null;
  const known = guildId ? store?.ids?.(guildId)?.[key] : null;
  if (known) message = await channel.messages?.fetch?.(known).catch(() => null);
  if (!message) message = await findPanelMessage(channel, 'stats:refresh');

  let created = false;
  if (!message) {
    const first = buildPanelPayload(statsPanelSpec(lang, view, { siteUrl, emptyBars: true, store, guildId }), 0, null);
    message = await channel.send(first);
    created = true;
  }

  // One extra edit on the first show: the bars grow in from empty.
  const payload = buildPanelPayload(statsPanelSpec(lang, view, { siteUrl, store, guildId }), 0, null);
  await message.edit(payload);

  if (message.pin && !message.pinned) await message.pin().catch?.(() => {});
  if (guildId) store?.remember?.(guildId, key, message.id);
  return { message, created };
}

// DMs every subscriber when the upgrade count grows. Never throws.
export async function notifyUpgrades(client, store, guildId, data, lang) {
  const entry = store?.live?.(guildId);
  if (!entry || !data?.upgrades) return 0;
  const previous = entry.upgrades;
  const total = data.upgrades.total;
  entry.upgrades = total ?? null;
  store.save?.();
  if (previous === null || previous === undefined || total === null || total <= previous) return 0;

  const subscribers = store.subscribers?.(guildId) ?? [];
  if (subscribers.length === 0 || !client?.users?.fetch) return 0;
  let sent = 0;
  for (const userId of subscribers.slice(0, 25)) {
    try {
      const user = await client.users.fetch(userId);
      await user.send({
        embeds: [
          card({
            lang,
            title: t(lang, 'subscribe.title'),
            intro: t(lang, 'subscribe.dmBody', { total, added: total - previous }),
          }),
        ],
      });
      sent += 1;
    } catch {
      // A closed DM is not an error we must report.
    }
  }
  return sent;
}

// The five-minute loop. Edits one message, survives a restart, never piles up.
export function startStatsLoop(client, { store, live, lang = 'en', log = () => {}, now = () => Date.now() } = {}) {
  const state = { timer: null, started: false, ticks: 0, lastView: null };

  async function tick() {
    if (!client || !store || !live) return null;
    const guild = config.guildId ? client.guilds?.cache?.get?.(config.guildId) : null;
    const view = await live.get();
    state.ticks += 1;
    state.lastView = view;
    if (!guild) return view;

    const guildId = guild.id;
    const entry = store.live(guildId);
    entry.health = {
      status: view.status,
      at: now(),
      fetchedAt: view.at ?? null,
      reason: view.reason ?? null,
    };
    store.save?.();

    if (view.status === 'ok' && view.data) {
      const history = recordHistory(store, guildId, view.data, now());
      view.history = history;
      try {
        await notifyUpgrades(client, store, guildId, view.data, store.language(guildId));
      } catch (error) {
        logError('live stats dm', error);
      }
    } else {
      view.history = store.live(guildId).history ?? [];
    }

    // v1.16.0: the daily card. One per Berlin day, at 08:00, also after a restart.
    await runDigestCheck({ store, guild, lang: store.language(guildId), data: view.data ?? null, now, log });

    // v1.21.0: the weekly report. One per Sunday, from 18:00 Berlin.
    await runWeeklyCheck({ store, guild, lang: store.language(guildId), now, log });

    // v1.22.0: the roadmap copy. A read at most every ten minutes; a failed read
    // keeps the old copy.
    await currentRoadmap({
      dataDir: config.dataDir,
      token: config.githubToken,
      owner: config.roadmapOwner,
      repo: config.roadmapRepo,
      now: now(),
    });

    const lang = store.language(guildId);
    try {
      const channel = channelByName(guild, 'stats');
      if (channel) await ensureStatsPanel(channel, { store, lang, view });
    } catch (error) {
      logError('live stats panel', error);
      logWarn('The #stats panel could not be updated. Check the bot permissions in #stats.');
    }

    // The pinned wall follows the sites. It is only edited when they change.
    if (view.status === 'ok' && view.data) {
      const sites = normalizeSites(view.data.sites);
      if (sites.length > 0) {
        try {
          const wallChannel = channelByName(guild, 'wall');
          if (wallChannel) await ensureWallPanel(wallChannel, { store, lang, sites });
        } catch (error) {
          logError('live wall panel', error);
        }
      }
    }
    return view;
  }

  if (!state.started) {
    state.started = true;
    tick().catch((error) => logError('live stats tick', error));
    state.timer = setInterval(() => {
      tick().catch((error) => logError('live stats tick', error));
    }, STATS_REFRESH_MS);
    state.timer.unref?.();
  }

  return { ...state, tick };
}

export { channelByName as findTextChannel };
export { PANEL_FLAGS };
