// Piece 42: the transcript file of every closed ticket, and a small index per
// member. A staff member opens the list, picks one, and the bot sends the .txt
// file back. File work only: no Discord, so a test can read the index.
//
// The folder is DATA_DIR/transcripts. The index sits next to the files, so a
// copy of the folder carries both.

import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { logError } from '../logger.js';
import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { page, section, selectMenu } from '../ui/panel.js';

export const INDEX_FILE = 'index.json';
export const KEEP_PER_MEMBER = 20;
export const KEEP_TOTAL = 500;

export function transcriptDir(dir = config.dataDir) {
  return path.join(dir, 'transcripts');
}

export function indexPath(dir = config.dataDir) {
  return path.join(transcriptDir(dir), INDEX_FILE);
}

// One line per closed ticket. A broken file is an empty index, never a crash.
export function readIndex(dir = config.dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(indexPath(dir), 'utf8'));
    return Array.isArray(parsed?.items) ? parsed.items.filter((row) => row?.name && row?.memberId) : [];
  } catch {
    return [];
  }
}

export function writeIndex(items = [], dir = config.dataDir) {
  try {
    fs.mkdirSync(transcriptDir(dir), { recursive: true });
    const target = indexPath(dir);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ items: items.slice(0, KEEP_TOTAL) }, null, 2));
    fs.renameSync(tmp, target);
    return true;
  } catch (error) {
    logError('transcript index: cannot write the file', error);
    return false;
  }
}

// A file name only: a name with a path can never leave the folder.
export function cleanName(name) {
  return path.basename(String(name ?? '').trim());
}

// Adds one line. The same file name replaces the old line, never doubles it.
export function addTranscript(
  { memberId, name, number = null, category = '', messages = 0, reason = '', closedBy = '', at = Date.now() } = {},
  { dir = config.dataDir } = {},
) {
  const file = cleanName(name);
  const who = String(memberId ?? '');
  if (!who || !file || file === INDEX_FILE) return null;
  const items = readIndex(dir).filter((row) => row.name !== file);
  const entry = {
    memberId: who,
    name: file,
    number: number === null ? null : Number(number),
    category: String(category ?? ''),
    messages: Math.max(0, Number(messages) || 0),
    reason: String(reason ?? '').slice(0, 200),
    closedBy: String(closedBy ?? ''),
    at: Number(at) || Date.now(),
  };
  const list = [entry, ...items];
  // A member keeps the last twenty; the folder keeps the last five hundred.
  const seen = new Map();
  const trimmed = list.filter((row) => {
    const count = (seen.get(row.memberId) ?? 0) + 1;
    seen.set(row.memberId, count);
    return count <= KEEP_PER_MEMBER;
  });
  writeIndex(trimmed, dir);
  return entry;
}

// The newest first, for one member.
export function transcriptsOf(memberId, { dir = config.dataDir, limit = KEEP_PER_MEMBER } = {}) {
  const who = String(memberId ?? '');
  if (!who) return [];
  return readIndex(dir)
    .filter((row) => String(row.memberId) === who)
    .sort((a, b) => Number(b.at) - Number(a.at))
    .slice(0, Math.max(1, Number(limit) || KEEP_PER_MEMBER));
}

// The text of one saved file, or null. The name is cleaned first.
export function findTranscript(name, { dir = config.dataDir } = {}) {
  const file = cleanName(name);
  if (!file || file === INDEX_FILE) return null;
  const full = path.join(transcriptDir(dir), file);
  try {
    if (!fs.existsSync(full)) return null;
    return { name: file, path: full, text: fs.readFileSync(full, 'utf8') };
  } catch (error) {
    logError('transcript read', error);
    return null;
  }
}

// One line of the index, found by ticket number. Null when it is not there.
export function byNumber(number, { dir = config.dataDir } = {}) {
  const wanted = Number(number);
  if (!Number.isFinite(wanted)) return null;
  return readIndex(dir).find((row) => Number(row.number) === wanted) ?? null;
}

// The newest lines of the whole index, for a plain list.
export function latestTranscripts(count = 10, { dir = config.dataDir } = {}) {
  return readIndex(dir)
    .slice()
    .sort((a, b) => Number(b.at) - Number(a.at))
    .slice(0, Math.max(1, Number(count) || 10));
}

export function countTranscripts({ dir = config.dataDir } = {}) {
  return readIndex(dir).length;
}

// ------------------------------------------------------------- the staff card
export const HISTORY_PICK_ID = 'th:get';
export const HISTORY_MAX = 10;

export function whenText(at) {
  const ms = Number(at);
  if (!Number.isFinite(ms) || ms <= 0) return '-';
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

// The menu: the newest ten, one line per file.
export function historyChoices(entries = [], { limit = HISTORY_MAX } = {}) {
  return (Array.isArray(entries) ? entries : [])
    .slice(0, Math.max(1, Number(limit) || HISTORY_MAX))
    .map((entry) => ({
      label: String(entry.number === null ? entry.name : `#${entry.number}`).slice(0, 100),
      value: String(entry.name).slice(0, 100),
      description: `${entry.category || '-'} ${S.dot} ${whenText(entry.at)} ${S.dot} ${Number(entry.messages) || 0}`.slice(0, 100),
    }));
}

// One card: the past tickets of the member, then the menu to open one.
export function historySpec(lang, memberId, entries = [], { count = null } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const lines = list.map((entry) =>
    t(lang, 'history.line', {
      number: entry.number === null ? '-' : String(entry.number),
      category: entry.category || t(lang, 'common.none'),
      when: whenText(entry.at),
      messages: String(Number(entry.messages) || 0),
    }),
  );
  const total = count === null ? readIndex().length : Number(count);
  return {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'history.title'),
        intro: list.length > 0 ? t(lang, 'history.intro') : t(lang, 'history.none'),
        sections: [
          section(t(lang, 'history.count', { count: String(Math.max(0, total)) }), `<@${String(memberId)}>`),
          ...(list.length > 0 ? [section(t(lang, 'history.open'), lines.join('\n'))] : []),
        ],
      }),
    ],
    menus: list.length > 0 ? [selectMenu(`${HISTORY_PICK_ID}:${String(memberId)}`, t(lang, 'history.pick'), historyChoices(list))] : [],
  };
}
