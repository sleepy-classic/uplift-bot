// The texts of both languages, plus the lookup helpers.
// One file per language keeps a text change small and readable.

import en from './en.js';
import de from './de.js';

export const LANGS = ['en', 'de'];
export const DEFAULT_LANG = 'en';
export const strings = { en, de };

// Fills {name} placeholders. Missing keys fail loudly in tests, softly at runtime.
export function t(lang, key, vars = {}) {
  const table = strings[lang] ?? strings[DEFAULT_LANG];
  let value = readPath(table, key);
  if (value === undefined) value = readPath(strings[DEFAULT_LANG], key);
  if (value === undefined) return key;
  return String(value).replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? `{${name}}`));
}

function readPath(table, key) {
  return key.split('.').reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined), table);
}

export function normalizeLang(value) {
  const lang = String(value ?? '').toLowerCase().slice(0, 2);
  return LANGS.includes(lang) ? lang : DEFAULT_LANG;
}

export function langLabel(lang) {
  const table = strings[normalizeLang(lang)];
  return table.langName;
}

// Used by the tests to prove both languages have the same keys.
export function flattenKeys(table, prefix = '') {
  const out = [];
  for (const [key, value] of Object.entries(table)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') out.push(...flattenKeys(value, full));
    else out.push(full);
  }
  return out.sort();
}
