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
    if (entry.languageSet === undefined) entry.languageSet = entry.language !== undefined && entry.language !== DEFAULT_LANG;
    entry.language ??= DEFAULT_LANG;
    entry.warns ??= {};
    entry.setup ??= {};
    entry.ids ??= {};
    entry.ideas ??= [];
    entry.levels ??= {};
    entry.votes ??= {};
    entry.tickets ??= { opened: 0, closed: 0, closedToday: 0, closedWeek: [], day: '', answerMs: 0, answers: 0 };
    // v1.21.0: the first answers of the last seven days, for the weekly report.
    entry.tickets.answerWeek ??= [];
    entry.applications ??= [];
    entry.applied ??= {};
    entry.giveaways ??= [];
    entry.ticketRooms ??= {};
    entry.rate ??= {};
    entry.meta ??= {};
    entry.notes ??= {};
    entry.feedback ??= [];
    entry.polls ??= [];
    entry.reset ??= { at: 0, pending: null };
    entry.reminders ??= [];
    entry.assistant ??= { day: '', questions: 0, answered: 0, handovers: 0, answers: 0, totalMs: 0, members: {}, threads: {} };
    entry.subscribers ??= [];
    entry.checks ??= {};
    entry.live ??= { history: [], upgrades: null, health: null };
    entry.siteOfWeek ??= null;
    entry.guess ??= {};
    // v1.33.0: the member profile and the build/upgrade runs kept for /mydata.
    entry.members ??= {};
    entry.buildRuns ??= {};
    entry.upgradeRuns ??= {};
    // The 16+ confirmation gate is on by default. Confirmations are member data.
    entry.ageGate ??= { enabled: true };
    entry.ageConfirmations ??= {};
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
    languageSet(guildId) {
      return Boolean(guild(guildId).languageSet);
    },
    setLanguage(guildId, lang) {
      guild(guildId).language = normalizeLang(lang);
      guild(guildId).languageSet = true;
      save();
      return guild(guildId).language;
    },
    // Piece 41: a member may pick a language for their own replies. The server
    // setting still decides everything the room sees.
    memberLanguage(guildId, userId) {
      return guild(guildId).meta?.['lang.member']?.[String(userId)] ?? null;
    },
    setMemberLanguage(guildId, userId, lang) {
      const entry = guild(guildId);
      entry.meta['lang.member'] ??= {};
      entry.meta['lang.member'][String(userId)] = normalizeLang(lang);
      save();
      return entry.meta['lang.member'][String(userId)];
    },
    // The small member profile shown by /mydata: the name and the first time
    // the bot saw this member in the guild. The first seen date never changes.
    member(guildId, userId) {
      return guild(guildId).members[String(userId)] ?? null;
    },
    touchMember(guildId, userId, { displayName = '', at = Date.now() } = {}) {
      const entry = guild(guildId);
      const key = String(userId);
      const when = Number(at) || Date.now();
      const name = String(displayName ?? '').slice(0, 100);
      const current = entry.members[key];
      if (!current) {
        entry.members[key] = { displayName: name, firstSeen: when };
        save();
        return entry.members[key];
      }
      let changed = false;
      if (name && current.displayName !== name) {
        current.displayName = name;
        changed = true;
      }
      if (!current.firstSeen) {
        current.firstSeen = when;
        changed = true;
      }
      if (changed) save();
      return current;
    },
    // Completed /build and /upgrade runs. Each line is the date and the site.
    buildRuns(guildId, userId) {
      return guild(guildId).buildRuns[String(userId)] ?? [];
    },
    addBuildRun(guildId, userId, { at = Date.now(), url = '' } = {}) {
      const entry = guild(guildId);
      const key = String(userId);
      const list = (entry.buildRuns[key] ??= []);
      const record = { at: Number(at) || Date.now(), url: String(url ?? '').slice(0, 500) };
      list.push(record);
      save();
      return record;
    },
    upgradeRuns(guildId, userId) {
      return guild(guildId).upgradeRuns[String(userId)] ?? [];
    },
    addUpgradeRun(guildId, userId, { at = Date.now(), url = '' } = {}) {
      const entry = guild(guildId);
      const key = String(userId);
      const list = (entry.upgradeRuns[key] ??= []);
      const record = { at: Number(at) || Date.now(), url: String(url ?? '').slice(0, 500) };
      list.push(record);
      save();
      return record;
    },
    languageFor(guildId, userId) {
      return this.memberLanguage(guildId, userId) ?? this.language(guildId);
    },
    // One plain 16+ confirmation per member per guild. No birth date is asked
    // or stored: only the date and that the button was pressed.
    ageGateEnabled(guildId) {
      return guild(guildId).ageGate?.enabled !== false;
    },
    setAgeGate(guildId, enabled) {
      const entry = guild(guildId);
      entry.ageGate ??= { enabled: true };
      entry.ageGate.enabled = Boolean(enabled);
      save();
      return entry.ageGate.enabled;
    },
    ageConfirmation(guildId, userId) {
      return guild(guildId).ageConfirmations[String(userId)] ?? null;
    },
    confirmAge(guildId, userId, { at = Date.now() } = {}) {
      const entry = guild(guildId);
      const key = String(userId ?? '');
      if (!key) return null;
      if (!entry.ageConfirmations[key]) {
        entry.ageConfirmations[key] = { at: Number(at) || Date.now(), method: 'button' };
        save();
      }
      return entry.ageConfirmations[key];
    },
    // Piece 41: the rating after a closed ticket. One per ticket and member.
    ticketRatings(guildId) {
      const entry = guild(guildId);
      entry.meta.ratings ??= [];
      return entry.meta.ratings;
    },
    addTicketRating(guildId, { ticketId, stars, by = '', staffId = '' } = {}) {
      const list = this.ticketRatings(guildId);
      const key = String(ticketId ?? '');
      const id = String(by ?? '');
      if (!key || !id) return { ok: false, reason: 'bad' };
      const found = list.find((row) => String(row.ticketId) === key && String(row.by) === id);
      if (found) return { ok: false, reason: 'once', record: found };
      const record = {
        ticketId: key,
        stars: Math.max(1, Math.min(5, Number(stars) || 0)),
        by: id,
        staffId: String(staffId ?? ''),
        at: Date.now(),
      };
      list.push(record);
      // The last five hundred are enough for a month of tickets.
      if (list.length > 500) list.splice(0, list.length - 500);
      save();
      return { ok: true, record };
    },
    // Piece 41: every ticket room, for the SLA timer and the staff view.
    ticketRoomList(guildId) {
      return guild(guildId).ticketRooms;
    },
    ticketSlaMark(guildId, channelId, at = Date.now()) {
      const room = guild(guildId).ticketRooms[String(channelId)];
      if (!room) return null;
      room.slaAt = Number(at);
      save();
      return room;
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
      // v1.28.0: the week keeps its openings, so /recap can count them.
      entry.openedWeek = [...(entry.openedWeek ?? []), Date.now()].filter((at) => Date.now() - at < 7 * 86_400_000);
      save();
      return entry;
    },
    ticketClosed(guildId, { answeredMs = null } = {}) {
      const entry = this.tickets(guildId);
      entry.closed += 1;
      entry.closedToday += 1;
      entry.closedWeek = [...(entry.closedWeek ?? []), Date.now()].filter((at) => Date.now() - at < 7 * 86_400_000);
      if (answeredMs !== null) {
        entry.answerMs += Math.max(0, Number(answeredMs) || 0);
        entry.answers += 1;
      }
      save();
      return entry;
    },
    ticketRooms(guildId) {
      return guild(guildId).ticketRooms;
    },
    ticketRoomOpened(guildId, channelId, userId) {
      guild(guildId).ticketRooms[String(channelId)] = { userId: String(userId), openedAt: Date.now(), answered: false };
      save();
      return guild(guildId).ticketRooms[String(channelId)];
    },
    ticketRoom(guildId, channelId) {
      return guild(guildId).ticketRooms[String(channelId)] ?? null;
    },
    // The first member of staff who writes in the room sets the answer time.
    ticketFirstAnswer(guildId, channelId, staffId) {
      const room = guild(guildId).ticketRooms[String(channelId)];
      if (!room || room.answered || String(room.userId) === String(staffId)) return null;
      const ms = Math.max(0, Date.now() - Number(room.openedAt ?? Date.now()));
      room.answered = true;
      room.answeredAt = Date.now();
      room.answerMs = ms;
      const entry = this.tickets(guildId);
      entry.answerMs += ms;
      entry.answers += 1;
      // The weekly report needs the slowest first answer of the week.
      entry.answerWeek = [...(entry.answerWeek ?? []), { at: Date.now(), ms }].filter(
        (row) => Date.now() - Number(row?.at ?? 0) < 7 * 86_400_000,
      );
      save();
      return ms;
    },
    ticketRoomClosed(guildId, channelId) {
      delete guild(guildId).ticketRooms[String(channelId)];
      save();
    },
    // v1.28.0: a message in the room resets the quiet clock.
    ticketTouch(guildId, channelId, at = Date.now()) {
      const room = guild(guildId).ticketRooms[String(channelId)];
      if (!room) return null;
      room.lastAt = Number(at);
      save();
      return room;
    },
    // The one calm line after seven quiet days goes out once.
    ticketNudged(guildId, channelId, at = Date.now()) {
      const room = guild(guildId).ticketRooms[String(channelId)];
      if (!room) return null;
      room.nudged = Number(at);
      save();
      return room;
    },

    // --------------------------------------------------------- applications
    applications(guildId) {
      return guild(guildId).applications;
    },
    addApplication(guildId, { userId, name, experience, why, link }) {
      const list = guild(guildId).applications;
      const nextId = list.reduce((max, entry) => Math.max(max, Number(entry.id) || 0), 0) + 1;
      const record = {
        id: nextId,
        userId: String(userId),
        name: String(name ?? '').slice(0, 100),
        experience: String(experience ?? '').slice(0, 1000),
        why: String(why ?? '').slice(0, 1000),
        link: String(link ?? '').slice(0, 400),
        at: Date.now(),
        status: 'open',
      };
      list.push(record);
      guild(guildId).applied[String(userId)] = Date.now();
      save();
      return record;
    },
    // Staff can let a member apply again right away.
    forgetApplication(guildId, userId) {
      delete guild(guildId).applied[String(userId)];
      save();
      return true;
    },
    lastApplication(guildId, userId) {
      const at = Number(guild(guildId).applied[String(userId)] ?? 0);
      return at > 0 ? at : null;
    },
    application(guildId, id) {
      return guild(guildId).applications.find((entry) => Number(entry.id) === Number(id)) ?? null;
    },
    decideApplication(guildId, id, { status, by }) {
      const record = this.application(guildId, id);
      if (!record) return null;
      record.status = String(status);
      record.decidedBy = String(by ?? '');
      record.decidedAt = Date.now();
      save();
      return record;
    },

    // ------------------------------------------------------------- giveaways
    giveaways(guildId) {
      return guild(guildId).giveaways;
    },
    addGiveaway(guildId, record) {
      const list = guild(guildId).giveaways;
      const nextId = list.reduce((max, entry) => Math.max(max, Number(entry.id) || 0), 0) + 1;
      const saved = { id: nextId, entries: [], ended: false, winnerId: null, ...record, id: nextId };
      list.push(saved);
      save();
      return saved;
    },
    giveaway(guildId, id) {
      return guild(guildId).giveaways.find((entry) => Number(entry.id) === Number(id)) ?? null;
    },
    giveawayEntry(guildId, id, userId) {
      const record = this.giveaway(guildId, id);
      if (!record || record.ended) return null;
      const pointer = String(userId);
      if (!record.entries.includes(pointer)) record.entries.push(pointer);
      save();
      return record;
    },
    giveawayEnd(guildId, id, { winnerId }) {
      const record = this.giveaway(guildId, id);
      if (!record) return null;
      record.ended = true;
      record.winnerId = winnerId ? String(winnerId) : null;
      record.endedAt = Date.now();
      save();
      return record;
    },

    // ---------------------------------------------------------- rate limits
    // True when the key may run now. The window is stored per key.
    allow(guildId, key, windowMs) {
      const table = guild(guildId).rate;
      const now = Date.now();
      const last = Number(table[String(key)] ?? 0);
      if (now - last < Number(windowMs)) return false;
      table[String(key)] = now;
      save();
      return true;
    },
    rateAt(guildId, key) {
      return Number(guild(guildId).rate[String(key)] ?? 0);
    },
    rateLeft(guildId, key, windowMs) {
      const last = Number(guild(guildId).rate[String(key)] ?? 0);
      return Math.max(0, Number(windowMs) - (Date.now() - last));
    },

    // -------------------------------------------------------------- small data
    meta(guildId) {
      return guild(guildId).meta;
    },
    setMeta(guildId, key, value) {
      guild(guildId).meta[String(key)] = value;
      save();
      return value;
    },

    // Staff notes on a member. Shown in /userinfo for staff only.
    notes(guildId, userId) {
      return guild(guildId).notes[String(userId)] ?? [];
    },
    addNote(guildId, userId, { text, by }) {
      const list = this.notes(guildId, userId);
      const note = { id: list.reduce((max, entry) => Math.max(max, Number(entry.id) || 0), 0) + 1, text: String(text).slice(0, 500), by: String(by ?? ''), at: Date.now() };
      list.push(note);
      guild(guildId).notes[String(userId)] = list;
      save();
      return note;
    },
    clearNotes(guildId, userId) {
      delete guild(guildId).notes[String(userId)];
      save();
    },

    // 1 to 5 stars from /feedback.
    feedback(guildId) {
      return guild(guildId).feedback;
    },
    addFeedback(guildId, { stars, by, name }) {
      const list = guild(guildId).feedback;
      const entry = { stars: Math.max(1, Math.min(5, Number(stars) || 0)), by: String(by ?? ''), name: String(name ?? '').slice(0, 60), at: Date.now() };
      list.push(entry);
      save();
      return entry;
    },
    feedbackCount(guildId) {
      const list = this.feedback(guildId);
      const total = list.reduce((sum, entry) => sum + Number(entry.stars ?? 0), 0);
      return { count: list.length, average: list.length > 0 ? total / list.length : null };
    },

    // Polls: one choice per member, a live count on the card.
    polls(guildId) {
      return guild(guildId).polls;
    },
    addPoll(guildId, { question, options, by, channelId = '', messageId = '' }) {
      const list = this.polls(guildId);
      const id = list.reduce((max, entry) => Math.max(max, Number(entry.id) || 0), 0) + 1;
      const poll = {
        id,
        question: String(question).slice(0, 200),
        options: options.map((text) => ({ text: String(text).slice(0, 100), votes: [] })),
        by: String(by ?? ''),
        channelId: String(channelId),
        messageId: String(messageId),
        at: Date.now(),
        closed: false,
      };
      list.push(poll);
      save();
      return poll;
    },
    poll(guildId, id) {
      return this.polls(guildId).find((entry) => Number(entry.id) === Number(id)) ?? null;
    },
    pollVote(guildId, id, index, userId) {
      const poll = this.poll(guildId, id);
      if (!poll || poll.closed) return null;
      const choice = Number(index);
      if (!(choice >= 0 && choice < poll.options.length)) return null;
      const voter = String(userId);
      for (const option of poll.options) option.votes = option.votes.filter((value) => value !== voter);
      poll.options[choice].votes.push(voter);
      save();
      return poll;
    },
    pollVotes(guildId, id, userId) {
      const poll = this.poll(guildId, id);
      if (!poll) return null;
      const voters = poll.options.map((option) => option.votes.length);
      const mine = poll.options.findIndex((option) => option.votes.includes(String(userId)));
      return { voters, mine };
    },

    // ---------------------------------------------------------------- reminders
    // Saved on disk, so a restart does not lose them.
    reminders(guildId) {
      return guild(guildId).reminders;
    },
    addReminder(guildId, { userId, text, due }) {
      const list = this.reminders(guildId);
      const id = list.reduce((max, entry) => Math.max(max, Number(entry.id) || 0), 0) + 1;
      const reminder = { id, userId: String(userId), text: String(text).slice(0, 300), due: Number(due), at: Date.now(), sent: false };
      list.push(reminder);
      save();
      return reminder;
    },
    reminder(guildId, id) {
      return this.reminders(guildId).find((entry) => Number(entry.id) === Number(id)) ?? null;
    },
    markReminderSent(guildId, id, { delivered = false } = {}) {
      const reminder = this.reminder(guildId, id);
      if (!reminder) return null;
      reminder.sent = true;
      reminder.delivered = Boolean(delivered);
      reminder.sentAt = Date.now();
      save();
      return reminder;
    },

    // ---------------------------------------------------------- v1.9.0 live data
    // One line per member who asked for a DM when a new site is upgraded.
    subscribers(guildId) {
      return guild(guildId).subscribers;
    },
    isSubscribed(guildId, userId) {
      return this.subscribers(guildId).includes(String(userId));
    },
    subscribe(guildId, userId) {
      const list = this.subscribers(guildId);
      const id = String(userId);
      if (!list.includes(id)) list.push(id);
      save();
      return true;
    },
    unsubscribe(guildId, userId) {
      const id = String(userId);
      guild(guildId).subscribers = this.subscribers(guildId).filter((value) => value !== id);
      save();
      return false;
    },

    // What a member checked, and on which days. A day is a UTC date.
    checks(guildId) {
      return guild(guildId).checks;
    },
    checkRecord(guildId, userId) {
      return this.checks(guildId)[String(userId)] ?? { total: 0, days: [], hosts: {} };
    },
    addCheck(guildId, userId, host, at = Date.now()) {
      const table = this.checks(guildId);
      const key = String(userId);
      const record = (table[key] ??= { total: 0, days: [], hosts: {} });
      record.total = Number(record.total ?? 0) + 1;
      const day = new Date(at).toISOString().slice(0, 10);
      record.days = [...new Set([...(record.days ?? []), day])].sort();
      record.hosts ??= {};
      if (host) record.hosts[String(host)] = at;
      record.lastAt = at;
      save();
      return record;
    },

    // The last good numbers, the seven-day history and the function health.
    live(guildId) {
      return guild(guildId).live;
    },
    siteOfWeek(guildId) {
      return guild(guildId).siteOfWeek;
    },
    setSiteOfWeek(guildId, value) {
      guild(guildId).siteOfWeek = value;
      save();
      return value;
    },

    // A quiz round per channel. Saved, so a restart does not kill a round.
    guess(guildId, channelId) {
      return guild(guildId).guess[String(channelId)] ?? null;
    },
    setGuess(guildId, channelId, value) {
      guild(guildId).guess[String(channelId)] = value;
      save();
      return value;
    },
    clearGuess(guildId, channelId) {
      delete guild(guildId).guess[String(channelId)];
      save();
    },

    // ------------------------------------------------------- v1.10.0 referrals
    // One code per member per server; the table holds the members who used it.
    referrals(guildId) {
      const entry = guild(guildId);
      entry.meta.referrals ??= {};
      return entry.meta.referrals;
    },
    referralCount(guildId, code) {
      return (this.referrals(guildId)[String(code)] ?? []).length;
    },
    referralBy(guildId, userId) {
      return guild(guildId).meta['referral.by']?.[String(userId)] ?? null;
    },
    // One code per member, and never the member's own code.
    useReferral(guildId, code, userId) {
      const key = String(code ?? '').trim().toUpperCase();
      const id = String(userId);
      if (!key) return { ok: false, reason: 'unknown' };
      if (this.referralBy(guildId, id)) return { ok: false, reason: 'once' };
      const table = this.referrals(guildId);
      (table[key] ??= []);
      if (table[key].includes(id)) return { ok: false, reason: 'once' };
      table[key].push(id);
      const entry = guild(guildId);
      entry.meta['referral.by'] ??= {};
      entry.meta['referral.by'][id] = key;
      save();
      return { ok: true, count: table[key].length };
    },

    // ------------------------------------------------------ v1.11.0 the link
    // One line per linked member: the name on the site and the number of sites.
    // The code is never written here; only the answer of a good exchange.
    links(guildId) {
      const entry = guild(guildId);
      entry.meta.links ??= {};
      return entry.meta.links;
    },
    linkOf(guildId, userId) {
      return this.links(guildId)[String(userId)] ?? null;
    },
    isLinked(guildId, userId) {
      return Boolean(this.linkOf(guildId, userId));
    },
    setLink(guildId, userId, { name = '', sites = 0, builds = 0 } = {}) {
      const table = this.links(guildId);
      table[String(userId)] = {
        name: String(name ?? '').slice(0, 80),
        sites: Math.max(0, Number(sites) || 0),
        builds: Math.max(0, Number(builds) || 0),
        at: Date.now(),
      };
      save();
      return table[String(userId)];
    },
    clearLink(guildId, userId) {
      const table = this.links(guildId);
      const had = Boolean(table[String(userId)]);
      delete table[String(userId)];
      save();
      return had;
    },
    linkedCount(guildId) {
      return Object.keys(this.links(guildId)).length;
    },

    // --------------------------------------------------- v1.12.0 the badges
    // One line per member: the badge and the moment it was earned. It lives in
    // store.json under DATA_DIR, so a restart keeps every badge.
    badges(guildId) {
      const entry = guild(guildId);
      entry.meta.badges ??= {};
      return entry.meta.badges;
    },
    badgesOf(guildId, userId) {
      return this.badges(guildId)[String(userId)] ?? {};
    },
    awardBadges(guildId, userId, keys = [], at = Date.now()) {
      const table = this.badges(guildId);
      const id = String(userId);
      const record = table[id] ?? {};
      let added = 0;
      for (const key of Array.isArray(keys) ? keys : []) {
        const name = String(key ?? '').trim();
        if (!name || record[name]) continue;
        record[name] = at;
        added += 1;
      }
      if (added > 0) {
        table[id] = record;
        save();
      }
      return { record, added };
    },

    // ------------------------------------------------------------ server reset
    rateMark(guildId, key, now = Date.now()) {
      guild(guildId).rate[String(key)] = now;
      save();
      return now;
    },
    setResetAt(guildId, now = Date.now()) {
      guild(guildId).reset.at = now;
      guild(guildId).reset.pending = null;
      this.rateMark(guildId, 'server-reset', now);
      return now;
    },
    resetPending(guildId) {
      const pending = guild(guildId).reset.pending;
      if (!pending) return null;
      // A waiting confirm lives for ten minutes, then it is gone.
      if (Date.now() - Number(pending.at ?? 0) > 10 * 60 * 1000) {
        guild(guildId).reset.pending = null;
        save();
        return null;
      }
      return pending;
    },
    setResetPending(guildId, value) {
      guild(guildId).reset.pending = value;
      save();
      return value;
    },
    clearResetPending(guildId) {
      const had = Boolean(guild(guildId).reset.pending);
      guild(guildId).reset.pending = null;
      save();
      return had;
    },

    // ------------------------------------------------------------- assistant
    // The daily numbers roll at midnight UTC. The members map holds one hour of
    // question times per member, so the limit needs no extra timer.
    assistant(guildId) {
      const entry = guild(guildId).assistant;
      const day = new Date().toISOString().slice(0, 10);
      if (entry.day !== day) {
        entry.day = day;
        entry.questions = 0;
        entry.answered = 0;
        entry.handovers = 0;
        entry.answers = 0;
        entry.totalMs = 0;
      }
      entry.members ??= {};
      entry.threads ??= {};
      return entry;
    },
    // Ten per member per hour, three hundred per day for the server.
    assistantAsk(guildId, userId, { perMember = 10, perDay = 300, windowMs = 3_600_000, now = Date.now() } = {}) {
      const entry = this.assistant(guildId);
      if (entry.questions >= perDay) {
        const midnight = new Date(now);
        midnight.setUTCHours(24, 0, 0, 0);
        return { ok: false, reason: 'server', retryAfterMs: Math.max(0, midnight.getTime() - now) };
      }
      const key = String(userId ?? 'unknown');
      const list = (entry.members[key] ?? []).filter((at) => now - Number(at) < windowMs);
      if (list.length >= perMember) {
        const oldest = Math.min(...list);
        return { ok: false, reason: 'member', retryAfterMs: Math.max(0, windowMs - (now - oldest)) };
      }
      list.push(now);
      entry.members[key] = list;
      entry.questions += 1;
      save();
      return { ok: true, left: perMember - list.length };
    },
    assistantAnswered(guildId, ms) {
      const entry = this.assistant(guildId);
      entry.answered += 1;
      entry.answers += 1;
      entry.totalMs += Math.max(0, Number(ms) || 0);
      save();
      return entry;
    },
    assistantHandover(guildId) {
      const entry = this.assistant(guildId);
      entry.handovers += 1;
      save();
      return entry;
    },
    assistantStats(guildId) {
      const entry = this.assistant(guildId);
      return {
        questions: entry.questions,
        answered: entry.answered,
        handovers: entry.handovers,
        averageMs: entry.answers > 0 ? entry.totalMs / entry.answers : null,
      };
    },
    assistantThreadOpen(guildId, channelId, userId) {
      const threads = guild(guildId).assistant.threads;
      threads[String(channelId)] = { userId: String(userId), answers: 0, at: Date.now() };
      save();
      return threads[String(channelId)];
    },
    assistantThread(guildId, channelId) {
      return guild(guildId).assistant?.threads?.[String(channelId)] ?? null;
    },
    assistantThreadAnswers(guildId, channelId) {
      return Number(this.assistantThread(guildId, channelId)?.answers ?? 0);
    },
    assistantThreadAnswered(guildId, channelId) {
      const thread = guild(guildId).assistant.threads[String(channelId)];
      if (!thread) return 0;
      thread.answers = Number(thread.answers ?? 0) + 1;
      save();
      return thread.answers;
    },

    // ---------------------------------------------------- v1.26.0 the answers
    // One line per answer: who asked, the question, the answer and whether it
    // helped. /unanswered reads the "not quite" lines; a ticket copies one.
    answerLog(guildId) {
      const entry = guild(guildId);
      entry.meta.answers ??= [];
      return entry.meta.answers;
    },
    logAnswer(guildId, { id, userId, question, answer, lang = 'en', at = Date.now() }) {
      const list = this.answerLog(guildId);
      const record = {
        id: String(id),
        userId: String(userId ?? ''),
        question: String(question ?? '').slice(0, 500),
        answer: String(answer ?? '').slice(0, 900),
        lang: lang === 'de' ? 'de' : 'en',
        at: Number(at),
        notQuite: false,
      };
      list.push(record);
      // The last hundred answers are enough for a week of tickets.
      if (list.length > 100) list.splice(0, list.length - 100);
      save();
      return record;
    },
    answerEntry(guildId, id) {
      return this.answerLog(guildId).find((entry) => entry.id === String(id)) ?? null;
    },
    noteNotQuite(guildId, id, { at = Date.now() } = {}) {
      const entry = this.answerEntry(guildId, id);
      if (!entry) return null;
      entry.notQuite = true;
      entry.notQuiteAt = Number(at);
      save();
      return entry;
    },
    // Newest first, ten at most: what staff read in /unanswered.
    unanswered(guildId, { limit = 10 } = {}) {
      return this.answerLog(guildId)
        .filter((entry) => entry.notQuite)
        .sort((a, b) => Number(b.notQuiteAt ?? b.at) - Number(a.notQuiteAt ?? a.at))
        .slice(0, limit);
    },
    // The three last messages of one member, so a ticket carries the talk.
    talkOf(guildId, userId) {
      const entry = guild(guildId);
      entry.meta.talks ??= {};
      return entry.meta.talks[String(userId)] ?? [];
    },
    pushTalk(guildId, userId, { role = 'user', text = '', at = Date.now() }) {
      const entry = guild(guildId);
      entry.meta.talks ??= {};
      const list = entry.meta.talks[String(userId)] ?? [];
      list.push({ role: role === 'assistant' ? 'assistant' : 'user', text: String(text ?? '').slice(0, 400), at: Number(at) });
      entry.meta.talks[String(userId)] = list.slice(-3);
      save();
      return entry.meta.talks[String(userId)];
    },

    // ------------------------------------------------------- v1.33.0 member data
    // Removes every member-level record in this guild store. Guild settings and
    // language stay untouched. Returns the counts so a report can say what went.
    purgeMember(guildId, userId) {
      const entry = guild(guildId);
      const id = String(userId ?? '');
      const removed = {
        profile: 0, warns: 0, ideas: 0, levels: 0, votes: 0, pollVotes: 0, ticketRooms: 0,
        applications: 0, applicationRefs: 0, giveaways: 0, giveawayEntries: 0, rate: 0,
        language: 0, ratings: 0, ratingRefs: 0, referrals: 0, referralUses: 0, links: 0,
        badges: 0, briefs: 0, answers: 0, answerVotes: 0, talks: 0, notes: 0, noteRefs: 0,
        feedback: 0, polls: 0, reminders: 0, subscribers: 0, checks: 0, guess: 0,
        assistantMembers: 0, assistantThreads: 0, buildRuns: 0, upgradeRuns: 0, resetPending: 0,
        ageConfirmation: 0,
      };
      if (!id) return removed;
      const has = (value) => String(value ?? '') === id;

      if (entry.members?.[id]) {
        delete entry.members[id];
        removed.profile = 1;
      }
      if (entry.warns?.[id]) {
        removed.warns = entry.warns[id].length;
        delete entry.warns[id];
      }
      const ideasBefore = entry.ideas.length;
      entry.ideas = entry.ideas.filter((idea) => !has(idea?.by));
      removed.ideas = ideasBefore - entry.ideas.length;
      if (entry.levels?.[id]) {
        delete entry.levels[id];
        removed.levels = 1;
      }
      for (const [key, row] of Object.entries(entry.votes ?? {})) {
        if (!row || typeof row !== 'object') continue;
        const before = (row.up?.length ?? 0) + (row.down?.length ?? 0);
        row.up = (row.up ?? []).filter((value) => !has(value));
        row.down = (row.down ?? []).filter((value) => !has(value));
        removed.votes += before - ((row.up?.length ?? 0) + (row.down?.length ?? 0));
        if ((row.up?.length ?? 0) === 0 && (row.down?.length ?? 0) === 0) delete entry.votes[key];
      }
      for (const [channelId, room] of Object.entries(entry.ticketRooms ?? {})) {
        if (has(room?.userId)) {
          delete entry.ticketRooms[channelId];
          removed.ticketRooms += 1;
        }
      }
      const appsBefore = entry.applications.length;
      entry.applications = entry.applications.filter((app) => !has(app?.userId));
      removed.applications = appsBefore - entry.applications.length;
      for (const app of entry.applications) {
        if (has(app?.decidedBy)) {
          app.decidedBy = '';
          removed.applicationRefs += 1;
        }
      }
      if (entry.applied?.[id] !== undefined) delete entry.applied[id];
      const giveaways = [];
      for (const giveaway of entry.giveaways ?? []) {
        if (has(giveaway?.hostId)) {
          removed.giveaways += 1;
          continue;
        }
        if (Array.isArray(giveaway.entries)) {
          const before = giveaway.entries.length;
          giveaway.entries = giveaway.entries.filter((value) => !has(value));
          removed.giveawayEntries += before - giveaway.entries.length;
        }
        if (has(giveaway?.winnerId)) giveaway.winnerId = null;
        giveaways.push(giveaway);
      }
      entry.giveaways = giveaways;
      for (const key of Object.keys(entry.rate ?? {})) {
        if (String(key) === id || String(key).split(':').includes(id)) {
          delete entry.rate[key];
          removed.rate += 1;
        }
      }
      if (entry.meta?.['lang.member']?.[id] !== undefined) {
        delete entry.meta['lang.member'][id];
        removed.language = 1;
      }
      const ratings = [];
      for (const rating of entry.meta?.ratings ?? []) {
        if (has(rating?.by)) {
          removed.ratings += 1;
          continue;
        }
        if (has(rating?.staffId)) {
          rating.staffId = '';
          removed.ratingRefs += 1;
        }
        ratings.push(rating);
      }
      if (entry.meta?.ratings) entry.meta.ratings = ratings;
      if (entry.meta?.['referral.by']?.[id] !== undefined) {
        delete entry.meta['referral.by'][id];
        removed.referrals += 1;
      }
      for (const [code, list] of Object.entries(entry.meta?.referrals ?? {})) {
        if (!Array.isArray(list)) continue;
        const before = list.length;
        const next = list.filter((value) => !has(value));
        removed.referralUses += before - next.length;
        if (next.length === 0) delete entry.meta.referrals[code];
        else entry.meta.referrals[code] = next;
      }
      for (const key of ['links', 'badges', 'briefs', 'talks']) {
        if (entry.meta?.[key]?.[id] === undefined) continue;
        const value = entry.meta[key][id];
        if (key === 'links') removed.links = 1;
        if (key === 'badges') removed.badges = Object.keys(value ?? {}).length;
        if (key === 'briefs') removed.briefs = Array.isArray(value) ? value.length : 1;
        if (key === 'talks') removed.talks = Array.isArray(value) ? value.length : 1;
        delete entry.meta[key][id];
      }
      const removedAnswerIds = new Set();
      if (Array.isArray(entry.meta?.answers)) {
        const next = [];
        for (const row of entry.meta.answers) {
          if (has(row?.userId)) {
            removed.answers += 1;
            if (row?.id) removedAnswerIds.add(String(row.id));
          } else next.push(row);
        }
        entry.meta.answers = next;
      }
      if (entry.meta?.votes?.seen) {
        for (const [answerId, voters] of Object.entries(entry.meta.votes.seen)) {
          if (!voters || typeof voters !== 'object' || voters[id] === undefined) continue;
          delete voters[id];
          removed.answerVotes += 1;
          if (Object.keys(voters).length === 0) delete entry.meta.votes.seen[answerId];
        }
      }
      if (entry.meta?.votes?.answers) {
        for (const answerId of removedAnswerIds) delete entry.meta.votes.answers[answerId];
      }
      if (entry.notes?.[id]) {
        removed.notes = entry.notes[id].length;
        delete entry.notes[id];
      }
      for (const list of Object.values(entry.notes ?? {})) {
        if (!Array.isArray(list)) continue;
        for (const note of list) {
          if (has(note?.by)) {
            note.by = '';
            removed.noteRefs += 1;
          }
        }
      }
      const feedbackBefore = entry.feedback.length;
      entry.feedback = entry.feedback.filter((row) => !has(row?.by));
      removed.feedback = feedbackBefore - entry.feedback.length;
      const polls = [];
      for (const poll of entry.polls ?? []) {
        if (has(poll?.by)) {
          removed.polls += 1;
          continue;
        }
        for (const option of poll.options ?? []) {
          if (!Array.isArray(option?.votes)) continue;
          const before = option.votes.length;
          option.votes = option.votes.filter((value) => !has(value));
          removed.pollVotes += before - option.votes.length;
        }
        polls.push(poll);
      }
      entry.polls = polls;
      const remindersBefore = entry.reminders.length;
      entry.reminders = entry.reminders.filter((row) => !has(row?.userId));
      removed.reminders = remindersBefore - entry.reminders.length;
      const subsBefore = entry.subscribers.length;
      entry.subscribers = entry.subscribers.filter((value) => !has(value));
      removed.subscribers = subsBefore - entry.subscribers.length;
      if (entry.checks?.[id]) {
        delete entry.checks[id];
        removed.checks = 1;
      }
      for (const state of Object.values(entry.guess ?? {})) {
        if (!state || typeof state !== 'object') continue;
        let changed = false;
        if (has(state.starter)) {
          state.starter = '';
          changed = true;
        }
        if (state.guesses && state.guesses[id] !== undefined) {
          delete state.guesses[id];
          changed = true;
        }
        if (state.wins && state.wins[id] !== undefined) {
          delete state.wins[id];
          changed = true;
        }
        if (Array.isArray(state.last?.winners)) {
          const before = state.last.winners.length;
          state.last.winners = state.last.winners.filter((value) => !has(value));
          if (state.last.winners.length !== before) changed = true;
        }
        if (changed) removed.guess += 1;
      }
      if (entry.assistant?.members?.[id]) {
        removed.assistantMembers = entry.assistant.members[id].length;
        delete entry.assistant.members[id];
      }
      for (const [channelId, thread] of Object.entries(entry.assistant?.threads ?? {})) {
        if (has(thread?.userId)) {
          delete entry.assistant.threads[channelId];
          removed.assistantThreads += 1;
        }
      }
      if (entry.buildRuns?.[id]) {
        removed.buildRuns = entry.buildRuns[id].length;
        delete entry.buildRuns[id];
      }
      if (entry.upgradeRuns?.[id]) {
        removed.upgradeRuns = entry.upgradeRuns[id].length;
        delete entry.upgradeRuns[id];
      }
      if (has(entry.reset?.pending?.by)) {
        entry.reset.pending = null;
        removed.resetPending = 1;
      }
      if (entry.ageConfirmations?.[id]) {
        delete entry.ageConfirmations[id];
        removed.ageConfirmation = 1;
      }
      save();
      return removed;
    },
    // Guild-level settings are separate from member data. Only the admin path
    // reaches this: the language goes back to default and setup/ids are cleared.
    resetGuildSettings(guildId) {
      const entry = guild(guildId);
      entry.language = DEFAULT_LANG;
      entry.languageSet = false;
      entry.setup = {};
      entry.ids = {};
      entry.ageGate = { enabled: true };
      if (entry.reset) entry.reset.pending = null;
      for (const key of ['wall.sites', 'room.checks', 'room.weeks', 'manifest.adopted', 'join.welcomeAt']) {
        delete entry.meta[key];
      }
      save();
      return { language: entry.language, languageSet: false, setupCleared: true, idsCleared: true };
    },
  };
}
