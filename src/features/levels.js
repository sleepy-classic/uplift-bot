// Simple XP: one point per message, at most one point per minute per member.
// The levels are stored in the JSON file next to the language setting.

export const XP_COOLDOWN_MS = 60_000;

// Level n starts at 25 * n * (n + 1) points: 50, 150, 300, 500, ...
export function levelStart(level) {
  const n = Math.max(0, Math.floor(Number(level) || 0));
  return 25 * n * (n + 1);
}

export function levelInfo(xp) {
  const points = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 0;
  while (levelStart(level + 1) <= points && level < 500) level += 1;
  const base = levelStart(level);
  const next = levelStart(level + 1);
  return {
    xp: points,
    level,
    progress: points - base,
    need: next - base,
    next,
  };
}

// Returns null when the minute is not over yet, else the new level state.
export function awardXp(store, guildId, userId, { now = Date.now() } = {}) {
  const entry = store.level(guildId, userId);
  if (entry.at && now - entry.at < XP_COOLDOWN_MS) return null;
  const before = levelInfo(entry.xp).level;
  const xp = entry.xp + 1;
  store.setLevel(guildId, userId, { xp, at: now });
  const after = levelInfo(xp);
  return { ...after, leveledUp: after.level > before };
}

export function rankOf(store, guildId, userId) {
  const levels = store.levels(guildId);
  const rows = Object.entries(levels)
    .map(([id, entry]) => ({ id, xp: Number(entry?.xp ?? 0) }))
    .sort((a, b) => b.xp - a.xp);
  const place = rows.findIndex((row) => row.id === String(userId));
  return { place: place < 0 ? rows.length + 1 : place + 1, total: rows.length };
}

export function topLevels(store, guildId, limit = 10) {
  const levels = store.levels(guildId);
  return Object.entries(levels)
    .map(([id, entry]) => ({ id, xp: Number(entry?.xp ?? 0) }))
    .sort((a, b) => b.xp - a.xp)
    .slice(0, limit);
}
