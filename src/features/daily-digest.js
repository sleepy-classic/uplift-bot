// v1.16.0: the daily digest.
//
// One gold card in #stats every day at 08:00 Berlin: sites published, upgrades
// run, the top style of the day, the open tickets and the newest site.
// An unknown number prints "-". A day where nothing changed still posts, and it
// says "quiet day". A day guard keeps two boots in one morning to one card.

import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';
import { logError } from '../logger.js';

export const DIGEST_ZONE = 'Europe/Berlin';
export const DIGEST_HOUR = 8;
// The card may go out between 08:00 and 08:04:59. The guard holds for the day.
export const DIGEST_WINDOW_MIN = 5;
export const DIGEST_KEY = 'digest.day';
export const DIGEST_CHANNEL = 'stats';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The wall clock of one instant in Berlin, without a library.
export function berlinParts(at = Date.now(), zone = DIGEST_ZONE) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
  }).formatToParts(new Date(at));
  const out = {};
  for (const { type, value } of parts) out[type] = value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    weekday: out.weekday,
  };
}

// The Berlin day as 2026-12-11. This is the day guard.
export function digestDayKey(at = Date.now()) {
  const parts = berlinParts(at);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function isDigestTime(at = Date.now()) {
  const parts = berlinParts(at);
  return parts.hour === DIGEST_HOUR && parts.minute < DIGEST_WINDOW_MIN;
}

// The next 08:00 Berlin after `at`, as an epoch millisecond value. It is computed
// on boot and after every card, so a restart needs no stored timer.
export function nextRunAt(at = Date.now()) {
  const parts = berlinParts(at);
  const { year, month, day } = parts;
  for (let add = 0; add <= 1; add += 1) {
    const candidate = berlinInstant(year, month, day + add, DIGEST_HOUR, 0);
    if (candidate > at + 1000) return candidate;
  }
  return berlinInstant(year, month, day + 2, DIGEST_HOUR, 0);
}

// The instant of a Berlin wall clock time: find the offset that fits it.
function berlinInstant(year, month, day, hour, minute) {
  const wanted = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = wanted;
  for (let step = 0; step < 3; step += 1) {
    const parts = berlinParts(guess);
    const shown = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
    const shift = wanted - shown;
    if (shift === 0) break;
    guess += shift;
  }
  return guess;
}

// The day the last card went out, or null.
export function lastDigestDay(store, guildId) {
  return store?.meta?.(guildId)?.[DIGEST_KEY] ?? null;
}

function number(value) {
  return value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value);
}

function stringOrNull(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text === '' ? null : text;
}

function siteList(data) {
  const list = Array.isArray(data?.sites) ? data.sites : [];
  return list.filter((site) => site && typeof site === 'object');
}

function siteLink(site) {
  const url = stringOrNull(site?.url) ?? stringOrNull(site?.link) ?? stringOrNull(site?.website);
  return url && /^https?:\/\//i.test(url) ? url : null;
}

function siteName(site) {
  return stringOrNull(site?.name) ?? stringOrNull(site?.title) ?? siteLink(site);
}

function dayLine(entry, key) {
  const list = Array.isArray(entry?.history) ? entry.history : [];
  const today = list.find((row) => row?.date === key);
  return today ?? null;
}

// Every number of the card. A number nobody knows stays null, and prints "-".
export function digestNumbers({ store, guildId, data = null, live = null, at = Date.now() } = {}) {
  const key = digestDayKey(at);
  const entry = live ?? store?.live?.(guildId) ?? {};
  const today = dayLine(entry, key);
  const sites = siteList(data);
  const published = sites.filter((site) => {
    const stamp = site?.publishedAt ?? site?.at ?? site?.createdAt ?? null;
    if (!stamp) return false;
    const time = typeof stamp === 'number' ? stamp : Date.parse(String(stamp));
    return Number.isFinite(time) && digestDayKey(time) === key;
  });
  const newest = sites[0] ?? sites[sites.length - 1] ?? null;
  const tickets = store?.tickets?.(guildId) ?? {};
  const opened = number(tickets.opened);
  const closed = number(tickets.closed);
  return {
    key,
    day: new Intl.DateTimeFormat('en-GB', { timeZone: DIGEST_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(at)),
    published: published.length > 0 ? published.length : number(data?.sites?.today) ?? null,
    upgrades: number(data?.upgrades?.today) ?? number(today?.upgrades) ?? null,
    style: stringOrNull(data?.topStyle) ?? stringOrNull(data?.style?.top) ?? stringOrNull(today?.style),
    openTickets: opened === null || closed === null ? null : Math.max(0, opened - closed),
    newestName: siteName(newest),
    newestUrl: siteLink(newest),
  };
}

function shown(lang, value) {
  return value === null || value === undefined ? t(lang, 'daily.none') : String(value);
}

// A day with no change at all.
export function isQuiet(numbers) {
  const known = [numbers.published, numbers.upgrades, numbers.openTickets].filter((value) => value !== null);
  return known.length === 0 || known.every((value) => Number(value) === 0);
}

export function digestSpec(lang, numbers) {
  const newest =
    numbers.newestUrl === null
      ? t(lang, 'daily.none')
      : [`${S.dot} ${numbers.newestName ?? numbers.newestUrl}`, numbers.newestUrl].join('\n');
  const intro = isQuiet(numbers) ? `${numbers.day}. ${t(lang, 'daily.quiet')}` : `${numbers.day}.`;
  return {
    lang,
    pages: [
      page({
        title: t(lang, 'daily.title'),
        intro,
        sections: [
          section(t(lang, 'daily.sites'), shown(lang, numbers.published)),
          section(t(lang, 'daily.upgrades'), shown(lang, numbers.upgrades)),
          section(t(lang, 'daily.style'), shown(lang, numbers.style)),
          section(t(lang, 'daily.tickets'), shown(lang, numbers.openTickets)),
          section(t(lang, 'daily.newest'), newest),
        ],
      }),
    ],
  };
}

export function digestPayload(lang, numbers) {
  return buildPanelPayload(digestSpec(lang, numbers), 0, null);
}

// Posts the card in #stats and closes the day. Returns the day it closed.
export async function postDigest(guild, { store, lang = 'en', data = null, at = Date.now() } = {}) {
  if (!guild) return null;
  const rooms = [...(guild.channels?.cache?.values?.() ?? [])].filter(
    (entry) => String(entry?.name).toLowerCase() === DIGEST_CHANNEL,
  );
  // A text room first: a voice room with the same name cannot take a card.
  const channel = rooms.find((entry) => entry?.type === 0) ?? rooms[0] ?? null;
  if (!channel?.send) return null;

  const numbers = digestNumbers({ store, guildId: guild.id, data, at });
  // The guard is written first: a crash after the send must not post twice.
  const meta = store.meta(guild.id);
  meta[DIGEST_KEY] = numbers.key;
  store.save?.();
  await channel.send(digestPayload(lang, numbers));
  return numbers.key;
}

// Called by the five-minute loop. It posts once per Berlin day, at 08:00.
export async function runDigestCheck({ client, store, guild, lang = 'en', data = null, now = () => Date.now(), log = () => {} } = {}) {
  if (!store || !guild) return null;
  const at = now();
  if (!isDigestTime(at)) return null;
  const key = digestDayKey(at);
  if (lastDigestDay(store, guild.id) === key) return null;
  try {
    return await postDigest(guild, { store, lang, data, at });
  } catch (error) {
    logError('daily digest', error);
    log('daily digest failed');
    return null;
  }
}

// The staff "see it now": posts the card for today, and closes the day.
export async function digestNow(guild, { store, lang = 'en', data = null, force = false, at = Date.now() } = {}) {
  if (!guild) return { ok: false, reason: 'guild' };
  const key = digestDayKey(at);
  if (!force && lastDigestDay(store, guild.id) === key) return { ok: false, reason: 'posted', day: key };
  const posted = await postDigest(guild, { store, lang, data, at });
  if (!posted) return { ok: false, reason: 'channel' };
  return { ok: true, day: posted };
}
