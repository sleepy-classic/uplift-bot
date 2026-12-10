// Tiny JSON store: guild language, warnings, message ids, feature ideas, XP.
// In memory for tests, on disk for the real bot. No database, no cost.

import fs from 'node:fs';
import path from 'node:path';
import { logError } from './logger.js';
import { DEFAULT_LANG, normalizeLang } from './i18n.js';

const EMPTY = () => ({ guilds: {} });

export function createStore({ dir = './data', memory = false } = {}) {
  const file = path.join(dir, 'store.json');
  let data = EMPTY();

  if (!memory) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(file)) {
        data = { ...EMPTY(), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
        data.guilds ??= {};
      }
    } catch (error) {
      logError('store: cannot read data file', error);
    }
  }

  function save() {
    if (memory) return;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
      fs.renameSync(tmp, file);
    } catch (error) {
      logError('store: cannot write data file', error);
    }
  }

  function guild(guildId) {
    const id = String(guildId);
    data.guilds[id] ??= { language: DEFAULT_LANG, warns: {}, setup: {}, ids: {}, ideas: [], levels: {} };
    const entry = data.guilds[id];
    entry.language ??= DEFAULT_LANG;
    entry.warns ??= {};
    entry.setup ??= {};
    entry.ids ??= {};
    entry.ideas ??= [];
    entry.levels ??= {};
    entry.votes ??= {};
    entry.tickets ??= { opened: 0, closed: 0, closedToday: 0, day: '', answerMs: 0, answers: 0 };
    return entry;
  }

  return {
    data,
    file,
    save,
    guild,
    language(guildId) {
      return normalizeLang(guild(guildId).language);
    },
    setLanguage(guildId, lang) {
      guild(guildId).language = normalizeLang(lang);
      save();
      return guild(guildId).language;
    },
    warns(guildId, userId) {
      return guild(guildId).warns[String(userId)] ?? [];
    },
    addWarn(guildId, userId, entry) {
      const list = this.warns(guildId, userId);
      list.push({ at: Date.now(), ...entry });
      guild(guildId).warns[String(userId)] = list;
      save();
      return list.length;
    },
    clearWarns(guildId, userId) {
      delete guild(guildId).warns[String(userId)];
      save();
    },
    ids(guildId) {
      return guild(guildId).ids;
    },
    remember(guildId, key, value) {
      guild(guildId).ids[key] = value;
      save();
    },

    // ---------------------------------------------------------------- ideas
    ideas(guildId) {
      return guild(guildId).ideas;
    },
    addIdea(guildId, { text, by }) {
      const list = guild(guildId).ideas;
      const nextId = list.reduce((max, idea) => Math.max(max, Number(idea.id) || 0), 0) + 1;
      const idea = { id: nextId, text: String(text), by: String(by ?? ''), at: Date.now() };
      list.push(idea);
      save();
      return idea;
    },
    removeIdea(guildId, id) {
      const entry = guild(guildId);
      const before = entry.ideas.length;
      entry.ideas = entry.ideas.filter((idea) => Number(idea.id) !== Number(id));
      save();
      return entry.ideas.length < before;
    },

    // ---------------------------------------------------------------- levels
    levels(guildId) {
      return guild(guildId).levels;
    },
    level(guildId, userId) {
      const entry = guild(guildId).levels[String(userId)];
      return { xp: Number(entry?.xp ?? 0), at: Number(entry?.at ?? 0) };
    },
    setLevel(guildId, userId, { xp, at }) {
      guild(guildId).levels[String(userId)] = { xp: Number(xp), at: Number(at ?? 0) };
      save();
    },

    // ---------------------------------------------------------------- votes
    votes(guildId) {
      return guild(guildId).votes;
    },
    voteCount(guildId, key) {
      const entry = guild(guildId).votes[String(key)];
      return { up: entry?.up?.length ?? 0, down: entry?.down?.length ?? 0 };
    },
    // One vote per member per key: a second press moves the vote, it never doubles.
    addVote(guildId, key, userId, direction) {
      const table = guild(guildId).votes;
      const entry = (table[String(key)] ??= { up: [], down: [] });
      const id = String(userId);
      entry.up = entry.up.filter((value) => value !== id);
      entry.down = entry.down.filter((value) => value !== id);
      if (direction === 'up') entry.up.push(id);
      if (direction === 'down') entry.down.push(id);
      save();
      return { up: entry.up.length, down: entry.down.length };
    },

    // --------------------------------------------------------------- tickets
    tickets(guildId) {
      const entry = guild(guildId).tickets;
      const day = new Date().toISOString().slice(0, 10);
      if (entry.day !== day) {
        entry.day = day;
        entry.closedToday = 0;
      }
      return entry;
    },
    ticketOpened(guildId) {
      const entry = this.tickets(guildId);
      entry.opened += 1;
      save();
      return entry;
    },
    ticketClosed(guildId, { answeredMs = null } = {}) {
      const entry = this.tickets(guildId);
      entry.closed += 1;
      entry.closedToday += 1;
      if (answeredMs !== null) {
        entry.answerMs += Math.max(0, Number(answeredMs) || 0);
        entry.answers += 1;
      }
      save();
      return entry;
    },
  };
}
