// In-memory counters for /stats. No file, no database.
// Daily numbers reset at midnight; the totals keep counting.
// v1.11.0: the last command errors, for the owner-only /health page.

import { redact } from '../logger.js';

const ERROR_KEEP = 20;
// v1.31.0: the last two hundred replies, so the bot can show its own speed.
const TIMING_KEEP = 200;

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function createStats({ now = () => new Date() } = {}) {
  let day = dayKey(now());
  const totals = { messages: 0, commands: 0 };
  let today = { messages: 0, commands: 0, names: {} };
  const startedAt = Date.now();
  const errors = [];
  const timings = [];
  const byName = new Map();

  const sortNumbers = (list) => [...list].sort((a, b) => a - b);
  // The slowest name of the last hour, with how often it ran.
  function slowestHour(hours = 1) {
    const since = Date.now() - Math.max(1, Number(hours) || 1) * 3_600_000;
    const recent = timings.filter((entry) => entry.at >= since);
    if (recent.length === 0) return null;
    const worst = recent.reduce((top, entry) => (entry.ms > (top?.ms ?? -1) ? entry : top), null);
    const same = recent.filter((entry) => entry.name === worst?.name);
    const list = sortNumbers(same.map((entry) => entry.ms));
    return { name: worst?.name ?? null, ms: Math.round(Number(worst?.ms) || 0), count: same.length, p50: quantile(list, 0.5) };
  }
  const quantile = (sorted, q) => {
    if (sorted.length === 0) return null;
    const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
    return Math.round(sorted[at]);
  };

  function roll() {
    const current = dayKey(now());
    if (current !== day) {
      day = current;
      today = { messages: 0, commands: 0, names: {} };
    }
  }

  return {
    message() {
      roll();
      totals.messages += 1;
      today.messages += 1;
    },
    command(name) {
      roll();
      totals.commands += 1;
      today.commands += 1;
      const key = String(name ?? '?');
      today.names[key] = (today.names[key] ?? 0) + 1;
    },
    // One short line per failed command. A secret is never kept.
    // v1.31.0: a reply time, for /health.
    timing(name, ms) {
      const value = Math.max(0, Number(ms) || 0);
      const key = String(name ?? 'reply').slice(0, 40);
      timings.push({ name: key, ms: value, at: Date.now() });
      if (timings.length > TIMING_KEEP) timings.splice(0, timings.length - TIMING_KEEP);
      const list = byName.get(key) ?? [];
      list.push(value);
      if (list.length > TIMING_KEEP) list.splice(0, list.length - TIMING_KEEP);
      byName.set(key, list);
      return value;
    },
    speed() {
      const all = sortNumbers(timings.map((entry) => entry.ms));
      const slowest = timings.reduce((top, entry) => (entry.ms > (top?.ms ?? -1) ? entry : top), null);
      return {
        count: all.length,
        p50: quantile(all, 0.5),
        p95: quantile(all, 0.95),
        average: all.length > 0 ? Math.round(all.reduce((sum, value) => sum + value, 0) / all.length) : null,
        slowest,
        // v1.32.0: the slowest command of the last hour, for /health.
        hour: slowestHour(),
        names: [...byName.keys()].slice(0, 20),
      };
    },
    error(where, cause) {
      const message = redact(String(cause?.message ?? cause ?? '')).slice(0, 160);
      errors.push({ name: String(where ?? '?').slice(0, 40), message, at: Date.now() });
      if (errors.length > ERROR_KEEP) errors.splice(0, errors.length - ERROR_KEEP);
      return errors[errors.length - 1];
    },
    // The newest first, ten by default.
    errors(limit = 10) {
      const size = Math.max(1, Number(limit) || 10);
      return errors.slice(-size).reverse();
    },
    topCommands(limit = 4) {
      return Object.entries(today.names)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit);
    },
    snapshot() {
      roll();
      return {
        day,
        startedAt,
        uptimeMs: Date.now() - startedAt,
        messages: totals.messages,
        commands: totals.commands,
        todayMessages: today.messages,
        todayCommands: today.commands,
        names: { ...today.names },
      };
    },
    reset() {
      day = dayKey(now());
      today = { messages: 0, commands: 0, names: {} };
    },
  };
}
