// Site checks per member: the streak, the four check badges and the rank.
// No Discord here; the store is passed in, so the tests run without a server.

import { S } from '../ui/theme.js';

export const CHECK_BADGE_KEYS = ['firstCheck', 'tenChecks', 'tookUpgrade', 'wallStar'];

export function dayKey(at = Date.now()) {
  return new Date(at).toISOString().slice(0, 10);
}

function lastDays(now = Date.now(), count = 7) {
  const today = new Date(now);
  const out = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    out.push(
      new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset))
        .toISOString()
        .slice(0, 10),
    );
  }
  return out;
}

// Days in a row, ending today. A gap ends the run.
export function streakOf(days = [], now = Date.now()) {
  const seen = new Set((Array.isArray(days) ? days : []).map(String));
  const today = new Date(now);
  let streak = 0;
  for (let offset = 0; offset < 3650; offset += 1) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    if (!seen.has(date.toISOString().slice(0, 10))) break;
    streak += 1;
  }
  return streak;
}

// A strip of seven shapes:  ▲ for a day with a check, △ for a day without.
export function flameStrip(streak, width = 7) {
  const filled = Math.max(0, Math.min(width, Number(streak) || 0));
  return `${'▲'.repeat(filled)}${'△'.repeat(Math.max(0, width - filled))}`;
}

export function weekStrip(days = [], now = Date.now()) {
  const seen = new Set((Array.isArray(days) ? days : []).map(String));
  return lastDays(now)
    .map((date) => (seen.has(date) ? S.on : S.off))
    .join('');
}

function hostList(record) {
  return Object.keys(record?.hosts ?? {});
}

function wallTopHosts(wallSites, limit = 10) {
  const list = (Array.isArray(wallSites) ? wallSites : []).filter(
    (site) => typeof site?.scoreBefore === 'number' && typeof site?.scoreAfter === 'number',
  );
  return list
    .sort((a, b) => b.scoreAfter - b.scoreBefore - (a.scoreAfter - a.scoreBefore))
    .slice(0, limit)
    .map((site) => String(site.host));
}

// The four new badges. Every one comes from real data: checks the member ran,
// and the wall sites those checks touched.
export function checkBadges(record = {}, wallSites = []) {
  const total = Number(record?.total ?? 0);
  const hosts = hostList(record);
  const sites = (Array.isArray(wallSites) ? wallSites : []).filter(Boolean);
  const took = sites.some((site) => site.tookUpgrade && hosts.includes(String(site.host)));
  const top = wallTopHosts(sites);
  return {
    firstCheck: total >= 1,
    tenChecks: total >= 10,
    tookUpgrade: took,
    wallStar: hosts.some((host) => top.includes(host)),
  };
}

export function earnedBadges(record = {}, wallSites = []) {
  const earned = checkBadges(record, wallSites);
  return CHECK_BADGE_KEYS.filter((key) => earned[key]);
}

// Saves one check and returns the new totals.
export function recordCheck(store, guildId, userId, host, { at = Date.now(), wallSites = null } = {}) {
  if (!store || !guildId || !userId) return null;
  const record = store.addCheck(guildId, userId, host, at);
  const sites = wallSites ?? store.meta?.(guildId)?.['wall.sites'] ?? [];
  const streak = streakOf(record.days, at);
  return {
    total: Number(record.total ?? 0),
    streak,
    badges: earnedBadges(record, sites),
    record,
  };
}

export function memberChecks(store, guildId, userId, wallSites = null) {
  const record = store.checkRecord(guildId, userId);
  const sites = wallSites ?? store.meta?.(guildId)?.['wall.sites'] ?? [];
  return {
    total: Number(record.total ?? 0),
    streak: streakOf(record.days),
    days: [...(record.days ?? [])].sort(),
    hosts: hostList(record),
    badges: earnedBadges(record, sites),
  };
}

// Every member with at least one check, most checks first.
export function checkRanks(store, guildId) {
  const table = store.checks(guildId) ?? {};
  return Object.entries(table)
    .map(([id, record]) => ({ id: String(id), total: Number(record?.total ?? 0) }))
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total);
}

export function checkPlace(store, guildId, userId) {
  const ranks = checkRanks(store, guildId);
  const index = ranks.findIndex((entry) => entry.id === String(userId));
  return { place: index >= 0 ? index + 1 : null, total: ranks.length };
}

export { lastDays };
