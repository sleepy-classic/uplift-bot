// The weekly recap for the staff (v1.28.0).
// One card with real numbers: tickets opened, closed and still open, the three
// most asked questions, the saved answers and the pages that failed to read.
// Every count comes from a file we keep, and a zero gets one plain line.
import { berlinParts } from './daily-digest.js';
import { t } from '../i18n.js';
import { logError } from '../logger.js';
import { savedCount } from './learn.js';
import { card } from '../ui/embeds.js';

export const RECAP_ZONE = 'Europe/Berlin';
export const RECAP_HOUR = 9;
export const RECAP_DAY = 'Mon';
export const RECAP_KEY = 'recap.day';
export const RECAP_CHANNEL = 'staff-notes';
export const WEEK_MS = 7 * 86_400_000;

export function recapDayKey(at = Date.now()) {
  const parts = berlinParts(at, RECAP_ZONE);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

// Monday from 09:00 Berlin.
export function isRecapTime(at = Date.now()) {
  const parts = berlinParts(at, RECAP_ZONE);
  return parts.weekday === RECAP_DAY && parts.hour >= RECAP_HOUR;
}

const inWeek = (at, now) => Math.max(0, Number(now) - Number(at)) < WEEK_MS;

// The most asked questions of the week, from the answer log.
export function topQuestions(store, guildId, now = Date.now(), limit = 3) {
  const log = store?.answerLog ? store.answerLog(guildId) : [];
  const counts = new Map();
  for (const entry of log) {
    if (!entry?.question || !inWeek(entry.at ?? now, now)) continue;
    const key = String(entry.question).toLowerCase().replace(/[?.!]+$/g, '').trim().slice(0, 120);
    if (!key) continue;
    const found = counts.get(key) ?? { question: String(entry.question).trim(), count: 0 };
    found.count += 1;
    counts.set(key, found);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

// Real numbers only. `open` and `failed` may be given by the caller.
export function recapNumbers({ store = null, guildId = null, now = Date.now(), open = null, failed = null, saved = null } = {}) {
  const entry = store?.tickets ? store.tickets(guildId) : {};
  const opened = (entry.openedWeek ?? []).filter((at) => inWeek(at, now)).length;
  const closed = (entry.closedWeek ?? []).filter((at) => inWeek(at, now)).length;
  const rooms = store?.ticketRooms ? Object.keys(store.ticketRooms(guildId) ?? {}).length : 0;
  return {
    opened,
    closed,
    open: open === null ? rooms : Number(open),
    questions: topQuestions(store, guildId, now),
    saved: saved === null ? savedCount() : Number(saved),
    failed: Array.isArray(failed) ? failed.slice(0, 5) : [],
  };
}

// One count: the real number, plus one plain line when it is zero.
export function recapCount(lang, value, zeroKey) {
  const number = Number(value) || 0;
  return number > 0 ? `**${number}**` : `**0** — ${t(lang, `recap.zero.${zeroKey}`)}`;
}

// The card, in both languages.
export function recapSpec(lang, numbers) {
  const questions =
    numbers.questions.length > 0
      ? numbers.questions
          .map((row, index) => `${index + 1}. ${row.question} — ${t(lang, 'recap.times', { count: row.count })}`)
          .join('\n')
      : t(lang, 'recap.zero.questions');
  const failed = numbers.failed.length > 0 ? numbers.failed.join(', ') : t(lang, 'recap.zero.failed');
  return {
    title: t(lang, 'recap.title'),
    intro: t(lang, 'recap.intro'),
    fields: [
      {
        name: t(lang, 'recap.tickets'),
        value: [
          `${t(lang, 'recap.opened')} ${recapCount(lang, numbers.opened, 'opened')}`,
          `${t(lang, 'recap.closed')} ${recapCount(lang, numbers.closed, 'closed')}`,
          `${t(lang, 'recap.open')} ${recapCount(lang, numbers.open, 'open')}`,
        ].join('\n'),
      },
      { name: t(lang, 'recap.questions'), value: questions },
      { name: t(lang, 'recap.saved'), value: recapCount(lang, numbers.saved, 'saved') },
      { name: t(lang, 'recap.failed'), value: failed },
    ],
  };
}

export function recapPayload(lang, numbers) {
  const spec = recapSpec(lang, numbers);
  return { embeds: [card({ lang, title: spec.title, intro: spec.intro, fields: spec.fields })] };
}

// Posts the card in #staff-notes, once per Monday. The guard is written first.
export async function postRecap(guild, { store, lang = 'en', at = Date.now(), numbers = null } = {}) {
  if (!guild) return null;
  const channel = [...(guild.channels?.cache?.values?.() ?? [])].find(
    (entry) => String(entry?.name).toLowerCase() === RECAP_CHANNEL && typeof entry?.send === 'function',
  );
  if (!channel) return null;
  const meta = store.meta(guild.id);
  meta[RECAP_KEY] = recapDayKey(at);
  store.save?.();
  await channel.send(recapPayload(lang, numbers ?? recapNumbers({ store, guildId: guild.id, at })));
  return recapDayKey(at);
}

// Called by the loop. One card per Monday, from 09:00 Berlin.
export async function runRecapCheck({ store, guild, lang = 'en', now = () => Date.now(), log = () => {} } = {}) {
  if (!store || !guild) return null;
  const at = now();
  if (!isRecapTime(at)) return null;
  const day = recapDayKey(at);
  if (store.meta(guild.id)?.[RECAP_KEY] === day) return null;
  try {
    return await postRecap(guild, { store, lang, at });
  } catch (error) {
    logError('recap', error);
    log('The weekly recap could not be posted.');
    return null;
  }
}
