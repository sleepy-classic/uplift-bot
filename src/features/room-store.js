// v1.20.0: what the room check remembers.
//
export const WINDOW_MS = 86_400_000;
export const CHECKS_KEY = 'room.checks';
export const WEEKS_KEY = 'room.weeks';

// One entry per link: the last score and when it was measured. One count per
// week: how many checks ran. Staff see a real number, or a dash.

export function checkKey(url) {
  try {
    const parsed = new URL(String(url));
    return `${parsed.host}${parsed.pathname}`.replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(url ?? '').toLowerCase();
  }
}

// The same ISO week key the votes use: the week a check lands in.
export function weekKey(at = Date.now()) {
  const date = new Date(Number(at));
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((day - yearStart) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ the store
function read(store, guildId, key) {
  const value = store?.meta?.(guildId)?.[key];
  return value && typeof value === 'object' ? value : {};
}

function write(store, guildId, key, value) {
  store?.setMeta?.(guildId, key, value);
  return value;
}

// The last measured check of this link, or null when there is none.
export function lastCheck({ store = null, guildId = null, url = '' } = {}) {
  const entry = read(store, guildId, CHECKS_KEY)[checkKey(url)] ?? null;
  if (!entry || !Number.isFinite(Number(entry.at))) return null;
  return { score: entry.score, at: Number(entry.at), url: entry.url ?? url };
}

// Can this link be checked now? No means the last score and the wait are used.
export function windowOf({ store = null, guildId = null, url = '', now = Date.now() } = {}) {
  const last = lastCheck({ store, guildId, url });
  if (!last) return { open: true, last: null, ms: 0 };
  const ms = WINDOW_MS - (now - last.at);
  return { open: ms <= 0, last, ms: Math.max(0, ms) };
}

export function saveCheck({ store = null, guildId = null, url = '', score = null, at = Date.now() } = {}) {
  if (score === null || !Number.isFinite(Number(score))) return null;
  const checks = read(store, guildId, CHECKS_KEY);
  checks[checkKey(url)] = { url, score: Number(score), at: Number(at) };
  write(store, guildId, CHECKS_KEY, checks);

  const weeks = read(store, guildId, WEEKS_KEY);
  const week = weekKey(at);
  // v1.21.0: a week keeps its count and the sum of its scores, so the weekly
  // report can show a real average. An old entry was a bare number.
  const before = weekOf(weeks, week);
  weeks[week] = { count: before.count + 1, sum: before.sum + Number(score) };
  write(store, guildId, WEEKS_KEY, weeks);
  return { week, count: before.count + 1 };
}

function weekOf(weeks, week) {
  const entry = weeks[week];
  if (typeof entry === 'number') return { count: entry, sum: 0 };
  return { count: Number(entry?.count ?? 0), sum: Number(entry?.sum ?? 0) };
}

// How many checks ran this week. Zero when the week is real but empty.
export function roomWeekCount({ store = null, guildId = null, now = Date.now() } = {}) {
  return weekOf(read(store, guildId, WEEKS_KEY), weekKey(now)).count;
}

// The average score of this week's checks, or null when there is none.
export function roomWeekScore({ store = null, guildId = null, now = Date.now() } = {}) {
  const { count, sum } = weekOf(read(store, guildId, WEEKS_KEY), weekKey(now));
  return count > 0 && sum > 0 ? Math.round(sum / count) : null;
}

// What the stats card shows: a real number, or null for a quiet week.
export function roomWeek({ store = null, guildId = null, now = Date.now() } = {}) {
  const count = roomWeekCount({ store, guildId, now });
  return count > 0 ? count : null;
}
