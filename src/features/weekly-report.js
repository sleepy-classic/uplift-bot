// v1.21.0: the weekly report for the team.
//
// One card in #staff-notes on Sunday at 18:00 Berlin. The guard holds for the
// day: a restart later that Sunday still posts the card once, and never twice.
// Nothing is stored as a timer, so a restart needs no repair.

import { berlinParts } from './daily-digest.js';
import { logError } from '../logger.js';
import { weeklyNumbers } from './weekly-numbers.js';
import { weeklyPayload } from './weekly-card.js';

export const WEEKLY_ZONE = 'Europe/Berlin';
export const WEEKLY_HOUR = 18;
export const WEEKLY_KEY = 'weekly.day';
export const WEEKLY_CHANNEL = 'staff-notes';

// The Berlin day as 2026-12-13. This is the guard: one card per Sunday.
export function weeklyDayKey(at = Date.now()) {
  const parts = berlinParts(at, WEEKLY_ZONE);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

// Sunday from 18:00 Berlin. After that the card may go out at any time that day.
export function isWeeklyTime(at = Date.now()) {
  const parts = berlinParts(at, WEEKLY_ZONE);
  return parts.weekday === 'Sun' && parts.hour >= WEEKLY_HOUR;
}

// The Sunday the last card went out for, or null.
export function lastWeeklyDay(store, guildId) {
  return store?.meta?.(guildId)?.[WEEKLY_KEY] ?? null;
}

// Posts the card in #staff-notes and closes the day. Returns the day it closed.
export async function postWeekly(guild, { store, lang = 'en', at = Date.now() } = {}) {
  if (!guild) return null;
  const rooms = [...(guild.channels?.cache?.values?.() ?? [])].filter(
    (entry) => String(entry?.name).toLowerCase() === WEEKLY_CHANNEL,
  );
  // A text room first: a voice room with the same name cannot take a card.
  const channel = rooms.find((entry) => entry?.type === 0) ?? rooms[0] ?? null;
  if (!channel?.send) return null;

  const numbers = weeklyNumbers({ store, guildId: guild.id, at });
  // The guard is written first: a crash after the send must not post twice.
  const meta = store.meta(guild.id);
  meta[WEEKLY_KEY] = weeklyDayKey(at);
  store.save?.();
  await channel.send(weeklyPayload(lang, numbers));
  return weeklyDayKey(at);
}

// Called by the five-minute loop. It posts once per Sunday, from 18:00 on.
export async function runWeeklyCheck({ store, guild, lang = 'en', now = () => Date.now(), log = () => {} } = {}) {
  if (!store || !guild) return null;
  const at = now();
  if (!isWeeklyTime(at)) return null;
  const key = weeklyDayKey(at);
  if (lastWeeklyDay(store, guild.id) === key) return null;
  try {
    return await postWeekly(guild, { store, lang, at });
  } catch (error) {
    logError('weekly report', error);
    log('weekly report failed');
    return null;
  }
}

// The staff "post it now": the card of this week, and it closes the day.
export async function weeklyNow(guild, { store, lang = 'en', force = false, at = Date.now() } = {}) {
  if (!guild) return { ok: false, reason: 'guild' };
  const key = weeklyDayKey(at);
  if (!force && lastWeeklyDay(store, guild.id) === key) return { ok: false, reason: 'posted', day: key };
  const posted = await postWeekly(guild, { store, lang, at });
  if (!posted) return { ok: false, reason: 'channel' };
  return { ok: true, day: posted };
}
