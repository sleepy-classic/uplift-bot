// In-memory counters for /stats. No file, no database.
// Daily numbers reset at midnight; the totals keep counting.

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function createStats({ now = () => new Date() } = {}) {
  let day = dayKey(now());
  const totals = { messages: 0, commands: 0 };
  let today = { messages: 0, commands: 0, names: {} };
  const startedAt = Date.now();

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
