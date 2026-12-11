// v1.19.0: the votes under an answer, kept as counts.
//
// A vote is kept with the command, the topic, the language and the day. Staff
// see counts only: no name and no free text.
//
// A vote on an old answer still counts. It lands in the week it was cast, not
// in the week the answer went out.

import { randomBytes } from 'node:crypto';

export const VOTE_YES = 'yes';
export const VOTE_NO = 'no';
export const VOTE_HUMAN = 'human';

export const KEEP_MS = 30 * 86_400_000;
export const WEEK_KEEP = 8;
export const META_KEY = 'votes';

// The week a vote lands in: the ISO week of the day it was cast.
export function weekKey(at = Date.now()) {
  const date = new Date(Number(at));
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((day - yearStart) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function newAnswerId(now = Date.now()) {
  return `a${Number(now).toString(36)}${randomBytes(3).toString('hex')}`;
}

function emptyVotes() {
  return { weeks: {}, seen: {}, answers: {} };
}

export function readVotes(store, guildId) {
  const raw = store?.meta?.(guildId)?.[META_KEY];
  return raw && typeof raw === 'object' ? { ...emptyVotes(), ...raw } : emptyVotes();
}

function saveVotes(store, guildId, data) {
  store?.setMeta?.(guildId, META_KEY, data);
  return data;
}

// One answer went out: count it in this week, and remember what it was about.
export function recordAnswer({
  store = null,
  guildId = null,
  command = 'ask',
  topic = 'other',
  lang = 'en',
  at = Date.now(),
  answerId = newAnswerId(at),
} = {}) {
  const data = readVotes(store, guildId);
  data.answers[answerId] = { command, topic, lang, at: Number(at) };
  const week = weekKey(at);
  data.weeks[week] ??= { answers: 0, yes: 0, no: 0, topics: {} };
  data.weeks[week].answers += 1;
  prune(data, at);
  saveVotes(store, guildId, data);
  return answerId;
}

// One tap: kept once per member and answer, counted in the week it was cast.
export function recordVote({
  store = null,
  guildId = null,
  answerId = '',
  userId = '',
  vote = VOTE_YES,
  at = Date.now(),
} = {}) {
  const data = readVotes(store, guildId);
  const id = String(answerId);
  const member = String(userId);
  data.seen[id] ??= {};
  if (data.seen[id][member]) return { ok: false, reason: 'twice', vote, answerId: id };
  if (vote !== VOTE_YES && vote !== VOTE_NO) return { ok: false, reason: 'unknown', vote, answerId: id };

  const answer = data.answers[id] ?? { command: 'ask', topic: 'other', lang: 'en', at: Number(at) };
  const week = weekKey(at);
  const bucket = (data.weeks[week] ??= { answers: 0, yes: 0, no: 0, topics: {} });

  data.seen[id][member] = Number(at);
  if (vote === VOTE_YES) bucket.yes += 1;
  else {
    bucket.no += 1;
    bucket.topics[answer.topic] ??= { no: 0 };
    bucket.topics[answer.topic].no += 1;
  }
  prune(data, at);
  saveVotes(store, guildId, data);
  return { ok: true, vote, answerId: id, topic: answer.topic, command: answer.command, lang: answer.lang, week };
}

function prune(data, at) {
  const now = Number(at);
  for (const [id, voters] of Object.entries(data.seen)) {
    const newest = Math.max(0, ...Object.values(voters).map(Number));
    if (now - newest > KEEP_MS * 3) delete data.seen[id];
  }
  const weeks = Object.keys(data.weeks).sort();
  for (const key of weeks.slice(0, Math.max(0, weeks.length - WEEK_KEEP))) delete data.weeks[key];
}

// What staff see: counts only, and a dash where there is nothing.
export function voteStats({ store = null, guildId = null, now = Date.now() } = {}) {
  const data = readVotes(store, guildId);
  const bucket = data.weeks[weekKey(now)] ?? { answers: 0, yes: 0, no: 0, topics: {} };
  const votes = bucket.yes + bucket.no;
  const topics = Object.entries(bucket.topics ?? {})
    .map(([topic, counts]) => ({ topic, count: Number(counts?.no ?? 0) }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
    .slice(0, 3);
  return {
    week: weekKey(now),
    answers: bucket.answers,
    yes: bucket.yes,
    no: bucket.no,
    share: votes > 0 ? bucket.yes / votes : null,
    topics,
  };
}
