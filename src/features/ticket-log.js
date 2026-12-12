// v1.13.0: every ticket, in DATA_DIR/tickets.json. One line per ticket: the
// category, who asked, when it opened, who claimed it, when it closed and why.
// The file survives a restart, and the count per category can be read from it.
//
// The rules are pure functions, so a test can check them without Discord.

import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { logError } from '../logger.js';

export const LOG_FILE = 'tickets.json';
export const KEEP_ITEMS = 500;
export const REASONS = ['solved', 'duplicate', 'notForUs'];
// v1.28.0: the four short reasons of the staff close list.
export const CLOSE_REASONS = ['solved', 'noReply', 'byHand', 'wrongPlace'];
export const CATEGORY_KEYS = ['apply', 'help', 'bug', 'billing', 'idea', 'other'];

export function logPath(dir = config.dataDir) {
  return path.join(dir, LOG_FILE);
}

export function emptyLog() {
  return { seq: 0, items: [] };
}

export function readLog(dir = config.dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(logPath(dir), 'utf8'));
    return {
      seq: Math.max(0, Number(parsed?.seq ?? 0) || 0),
      items: Array.isArray(parsed?.items) ? parsed.items : [],
    };
  } catch {
    return emptyLog();
  }
}

export function writeLog(state, dir = config.dataDir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const target = logPath(dir);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, target);
    return true;
  } catch (error) {
    logError('ticket log: cannot write the file', error);
    return false;
  }
}

// ---------------------------------------------------------------- the rules

// Only the team claims, not twice, not a closed ticket, not one that is taken.
export function claimRules(ticket, userId, { staff = false } = {}) {
  if (!ticket) return { ok: false, reason: 'missing' };
  if (!staff) return { ok: false, reason: 'staff' };
  if (ticket.closedAt) return { ok: false, reason: 'closed' };
  if (ticket.claimedBy && String(ticket.claimedBy) !== String(userId)) return { ok: false, reason: 'taken', by: ticket.claimedBy };
  if (ticket.claimedBy && String(ticket.claimedBy) === String(userId)) return { ok: false, reason: 'mine' };
  return { ok: true };
}

// The team closes with one of three reasons. The person who opened it may close
// it too, and then the reason is "solved".
export function closeRules(ticket, userId, { staff = false, reason = 'solved' } = {}) {
  if (!ticket) return { ok: false, reason: 'missing' };
  const opener = String(ticket.userId) === String(userId);
  if (!staff && !opener) return { ok: false, reason: 'staff' };
  if (ticket.closedAt) return { ok: false, reason: 'closed' };
  const key = String(reason || 'solved');
  if (!REASONS.includes(key)) return { ok: false, reason: 'reason' };
  return { ok: true, reason: key };
}

export function reopenRules(ticket, userId, { staff = false } = {}) {
  if (!ticket) return { ok: false, reason: 'missing' };
  if (!staff) return { ok: false, reason: 'staff' };
  if (!ticket.closedAt) return { ok: false, reason: 'open' };
  return { ok: true };
}

export function stateOf(ticket) {
  if (!ticket) return 'missing';
  if (ticket.closedAt) return 'closed';
  if (ticket.claimedBy) return 'claimed';
  return 'open';
}

// How many tickets each category has, in the order of the picker.
export function countByCategory(items = []) {
  const counts = Object.fromEntries(CATEGORY_KEYS.map((key) => [key, 0]));
  for (const item of items) {
    const key = CATEGORY_KEYS.includes(String(item?.category)) ? String(item.category) : 'other';
    counts[key] += 1;
  }
  return counts;
}

// ------------------------------------------------------------------ the log

export function createTicketLog({ dir = config.dataDir } = {}) {
  let state = readLog(dir);

  const reload = () => {
    state = readLog(dir);
    return state;
  };
  const save = () => writeLog(state, dir);

  return {
    dir,
    file: logPath(dir),
    reload,
    all() {
      reload();
      return state.items.slice();
    },
    count() {
      reload();
      return state.items.length;
    },
    get(id) {
      reload();
      return state.items.find((item) => Number(item.id) === Number(id)) ?? null;
    },
    recent(limit = 10) {
      reload();
      return state.items.slice(0, Math.max(0, Number(limit) || 0));
    },
    perCategory() {
      reload();
      return countByCategory(state.items);
    },
    // A number that never repeats, even after the file was trimmed.
    next() {
      const highest = state.items.reduce((top, item) => Math.max(top, Number(item.id) || 0), 0);
      return Math.max(Number(state.seq) || 0, highest) + 1;
    },
    add(entry = {}) {
      reload();
      const id = this.next();
      const item = {
        id,
        guildId: String(entry.guildId ?? ''),
        channelId: String(entry.channelId ?? ''),
        category: CATEGORY_KEYS.includes(String(entry.category)) ? String(entry.category) : 'other',
        userId: String(entry.userId ?? ''),
        username: String(entry.username ?? ''),
        what: String(entry.what ?? '').slice(0, 100),
        details: String(entry.details ?? '').slice(0, 1500),
        link: String(entry.link ?? '').slice(0, 500),
        // Piece 42: the three answers of a new member, when they exist.
        onboarding:
          entry.onboarding && typeof entry.onboarding === 'object'
            ? {
                kind: String(entry.onboarding.kind ?? '').slice(0, 200),
                domain: String(entry.onboarding.domain ?? '').slice(0, 200),
                goal: String(entry.onboarding.goal ?? '').slice(0, 200),
              }
            : null,
        openedAt: Number(entry.openedAt ?? Date.now()) || Date.now(),
        claimedBy: null,
        claimedAt: null,
        closedAt: null,
        closedBy: null,
        reason: null,
      };
      state = { seq: id, items: [item, ...state.items].slice(0, KEEP_ITEMS) };
      save();
      return item;
    },
    update(id, patch = {}) {
      reload();
      let changed = null;
      state = {
        ...state,
        items: state.items.map((item) => {
          if (Number(item.id) !== Number(id)) return item;
          changed = { ...item, ...patch };
          return changed;
        }),
      };
      if (changed) save();
      return changed;
    },
    claim(id, userId, { staff = false, at = Date.now() } = {}) {
      const ticket = this.get(id);
      const verdict = claimRules(ticket, userId, { staff });
      if (!verdict.ok) return { ok: false, ...verdict, ticket };
      const updated = this.update(id, { claimedBy: String(userId), claimedAt: Number(at) });
      return { ok: true, ticket: updated };
    },
    close(id, userId, { staff = false, reason = 'solved', at = Date.now() } = {}) {
      const ticket = this.get(id);
      const verdict = closeRules(ticket, userId, { staff, reason });
      if (!verdict.ok) return { ok: false, ...verdict, ticket };
      const updated = this.update(id, {
        closedAt: Number(at),
        closedBy: String(userId),
        reason: verdict.reason,
      });
      return { ok: true, reason: verdict.reason, ticket: updated };
    },
    reopen(id, userId, { staff = false, at = Date.now() } = {}) {
      const ticket = this.get(id);
      const verdict = reopenRules(ticket, userId, { staff });
      if (!verdict.ok) return { ok: false, ...verdict, ticket };
      const updated = this.update(id, { closedAt: null, closedBy: null, reason: null, reopenedAt: Number(at) });
      return { ok: true, ticket: updated };
    },
  };
}
