// v1.21.0: the numbers of the weekly staff report.
//
// Every number comes from the bot's own store or the site's feed. A number
// nobody knows stays null and the card prints "-" for it. The closing line is
// picked from these numbers only; a thin week says it cannot pick one.

import { roomWeekCount, roomWeekScore } from './room-store.js';
import { voteStats, weekKey } from './vote-store.js';

export const WEEK_MS = 7 * 86_400_000;
// A share below this is a gap: fewer than four of five "Yes, it helped".
export const SHARE_GAP = 0.8;
// A room average below this is a gap.
export const SCORE_GAP = 80;
// A first answer slower than six hours is a gap.
export const ANSWER_GAP_MS = 6 * 3_600_000;

function number(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// The ideas that came in during the last seven days.
export function ideasThisWeek(store, guildId, at = Date.now()) {
  const list = store?.ideas?.(guildId) ?? [];
  return list.filter((idea) => {
    const stamp = number(idea?.at);
    return stamp !== null && stamp > at - WEEK_MS && stamp <= at + 60_000;
  });
}

// The idea with the most up votes, only when it leads the next one clearly.
export function topIdea(store, guildId, at = Date.now()) {
  const ideas = ideasThisWeek(store, guildId, at);
  if (ideas.length === 0) return null;
  const table = store?.votes?.(guildId) ?? {};
  const scored = ideas
    .map((idea) => {
      const entry = table[`suggest:${idea.id}`] ?? {};
      const up = Array.isArray(entry.up) ? entry.up.length : 0;
      return { id: Number(idea.id), text: String(idea.text ?? ''), up };
    })
    .sort((a, b) => b.up - a.up || a.id - b.id);
  const best = scored[0];
  const next = scored[1] ?? null;
  // One vote is a vote, but a tie is no winner.
  if (best.up < 1) return null;
  if (next && next.up >= best.up) return null;
  return best;
}

// The slowest first answer in the last seven days, in milliseconds.
export function slowestAnswer(store, guildId, at = Date.now()) {
  const list = store?.tickets?.(guildId)?.answerWeek;
  if (!Array.isArray(list)) return null;
  const fresh = list.filter((row) => number(row?.at) !== null && at - Number(row.at) <= WEEK_MS);
  const times = fresh.map((row) => number(row.ms)).filter((ms) => ms !== null);
  return times.length > 0 ? Math.max(...times) : null;
}

// The one thing to fix next week, as a key with its numbers. It is the widest
// measured gap, never a guess. No gap means no pick.
export function pickAdvice(numbers) {
  const share = numbers.answers.share;
  const average = numbers.room.average;
  const slowest = numbers.tickets.slowestMs;
  const gaps = [
    {
      key: 'answers',
      gap: share === null ? 0 : Math.max(0, SHARE_GAP - share),
      values: { topic: numbers.answers.topics[0]?.topic ?? null },
    },
    {
      key: 'sites',
      gap: average === null ? 0 : Math.max(0, (SCORE_GAP - average) / SCORE_GAP),
      values: { score: average },
    },
    {
      key: 'slow',
      gap: slowest === null ? 0 : Math.max(0, slowest / ANSWER_GAP_MS - 1),
      values: { hours: slowest === null ? null : Math.max(1, Math.round(slowest / 3_600_000)) },
    },
  ];
  const best = gaps.reduce((top, entry) => (entry.gap > top.gap ? entry : top), gaps[0]);
  if (best.gap <= 0) return { key: 'notEnough', values: {} };
  return { key: best.key, values: best.values };
}

// Every number of the card, plus the closing line.
export function weeklyNumbers({ store = null, guildId = null, at = Date.now() } = {}) {
  const tickets = store?.tickets?.(guildId) ?? {};
  const opened = number(tickets.opened);
  const closed = number(tickets.closed);
  const votes = voteStats({ store, guildId, now: at });
  const ideas = ideasThisWeek(store, guildId, at);
  const top = topIdea(store, guildId, at);
  const numbers = {
    week: weekKey(at),
    tickets: {
      opened,
      closed,
      open: opened === null || closed === null ? null : Math.max(0, opened - closed),
      slowestMs: slowestAnswer(store, guildId, at),
    },
    answers: {
      count: number(votes.answers),
      yes: votes.yes,
      share: votes.share,
      topics: (votes.topics ?? []).slice(0, 2),
    },
    room: {
      checks: roomWeekCount({ store, guildId, now: at }),
      average: roomWeekScore({ store, guildId, now: at }),
    },
    ideas: {
      count: ideas.length,
      top: top ? { text: top.text, votes: top.up } : null,
    },
  };
  return { ...numbers, advice: pickAdvice(numbers) };
}
