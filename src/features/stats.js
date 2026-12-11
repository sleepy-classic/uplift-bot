// In-memory counters for /stats. No file, no database.
// Daily numbers reset at midnight; the totals keep counting.
// v1.11.0: the last command errors, for the owner-only /health page.

import { redact } from '../logger.js';

const ERROR_KEEP = 20;

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function createStats({ now = () => new Date() } = {}) {
  let day = dayKey(now());
  const totals = { messages: 0, commands: 0 };
  let today = { messages: 0, commands: 0, names: {} };
  const startedAt = Date.now();
  const errors = [];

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
