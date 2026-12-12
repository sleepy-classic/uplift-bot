// The answers the staff teach the bot (v1.28.0).
// One file in DATA_DIR, read at boot like the site copy. A saved fact answers a
// later question only when the words match well: the bar is high on purpose, so
// a wrong answer is never given. A member can never save a fact.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { terms } from '../knowledge/search.js';
import { seedItems } from './answer-seeds.js';

export const ANSWER_FILE = 'answers.json';
export const KEEP = 500;
// The bar: three shared words, almost the whole saved question, most of the asked one.
export const MIN_SHARED = 3;
export const MIN_SAVED = 0.8;
export const MIN_ASKED = 0.6;

export function answersPath(dir = config.dataDir) {
  return path.join(dir, ANSWER_FILE);
}

export function readAnswers(dir = config.dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(answersPath(dir), 'utf8'));
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    return items.filter((item) => item?.id && item?.question && item?.answer);
  } catch {
    return [];
  }
}

export function writeAnswers(items, dir = config.dataDir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const target = answersPath(dir);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ items: items.slice(-KEEP) }, null, 2));
    fs.renameSync(tmp, target);
    return true;
  } catch {
    return false;
  }
}

let state = { dir: config.dataDir, items: [], seq: 0 };

// Piece 43: the answers that ship with the bot. Only a fresh file is filled, so
// the team keeps every change and every delete.
export function seedAnswers(dir = config.dataDir, { at = Date.now() } = {}) {
  if (readAnswers(dir).length > 0) return 0;
  const seeds = seedItems({ at });
  writeAnswers(seeds, dir);
  return seeds.length;
}

export function initAnswers(dir = config.dataDir) {
  const items = readAnswers(dir);
  state = { dir, items, seq: items.length };
  return items.length;
}

export function answers() {
  return state.items;
}

export function savedCount() {
  return state.items.length;
}

export function clearAnswers(dir = state.dir) {
  state = { dir, items: [], seq: 0 };
  writeAnswers([], dir);
}

// One fact: the question as the member asked it, the staff reply, the language,
// the staff name and the date. `faq` puts it in the public /faq list too.
export function saveFact({ question, answer, lang = 'en', staff = '', at = Date.now(), faq = false, dir = state.dir }) {
  const text = String(answer ?? '').trim().slice(0, 900);
  const asked = String(question ?? '').trim().slice(0, 300);
  if (!text || !asked) return null;
  state.seq += 1;
  const item = {
    id: `a${String(at).slice(-6)}${state.seq}`,
    question: asked,
    answer: text,
    lang: lang === 'de' ? 'de' : 'en',
    staff: String(staff ?? '').slice(0, 60),
    at: Number(at),
    faq: Boolean(faq),
  };
  state.items.push(item);
  writeAnswers(state.items, dir);
  return item;
}

export function removeFact(id, dir = state.dir) {
  const before = state.items.length;
  state.items = state.items.filter((item) => item.id !== String(id));
  if (state.items.length === before) return false;
  writeAnswers(state.items, dir);
  return true;
}

export function faqItems(items = state.items) {
  return items.filter((item) => item.faq);
}

// The bar for a saved fact. Weak matches return null, never a guess.
export function matchSaved(question, items = state.items) {
  const wanted = new Set(terms(question));
  if (wanted.size === 0) return null;
  let best = null;
  for (const item of items) {
    const saved = new Set(terms(item.question));
    if (saved.size === 0) continue;
    const shared = [...saved].filter((word) => wanted.has(word)).length;
    const savedShare = shared / saved.size;
    const askedShare = shared / wanted.size;
    const need = saved.size <= 2 ? 2 : MIN_SHARED;
    if (shared < need || savedShare < MIN_SAVED || askedShare < MIN_ASKED) continue;
    const score = savedShare * 2 + askedShare;
    if (!best || score > best.score) best = { item, score };
  }
  return best?.item ?? null;
}

// The saved facts that answer a question now, newest first: only the best one.
export function learnedFor(question, items = state.items) {
  const item = matchSaved(question, items);
  return item ? [item] : [];
}

// ------------------------------------------------------------- the offer
// A staff reply gets three buttons. The fact waits here until one is pressed.
const pending = new Map();
let pendingSeq = 0;

export function rememberOffer(fact, { now = Date.now() } = {}) {
  pendingSeq += 1;
  const id = `o${pendingSeq}`;
  pending.set(id, { ...fact, at: Number(fact.at ?? now) });
  if (pending.size > 200) pending.delete(pending.keys().next().value);
  return id;
}

export function offerOf(id) {
  return pending.get(String(id)) ?? null;
}

export function dropOffer(id) {
  return pending.delete(String(id));
}

export function resetOffers() {
  pending.clear();
  pendingSeq = 0;
}

// The line shown once, when the first fact is saved.
export const FIRST_FACT_KEY = 'learn.first';
