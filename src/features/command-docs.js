// v1.24.0: every command explains itself.
//
// One line of description (from the command definition, English and German),
// one example, a short note when the command hides something, and the
// permission word. A member never sees the permission word; staff do.

import { ACCESS, SECTIONS, describe, payloads } from '../commands/definitions.js';
import { t } from '../i18n.js';

export const COMMAND_COUNT = 83;
export const LEVELS = ['everyone', 'staff', 'admin', 'owner'];
const LANGUAGES = ['en', 'de'];

export function permissionOf(name) {
  return ACCESS.get(String(name))?.level ?? null;
}

export function permissionLine(lang, level) {
  return LEVELS.includes(level) ? t(lang, `help.perm.${level}`) : '';
}

function word(lang, path) {
  const value = t(lang, path);
  return value && value !== path ? value : '';
}

export function exampleOf(name, lang = 'en') {
  return word(lang, `help.commands.${name}.example`);
}

export function noteOf(name, lang = 'en') {
  return word(lang, `help.commands.${name}.note`);
}

// The lines under one command in /help: the name and the line, the example, the
// note, and for staff the permission word.
export function commandLines(name, lang = 'en', { staff = false } = {}) {
  const lines = [`**/${name}** — ${describe(name, lang)}`, `${t(lang, 'help.exampleLabel')} ${exampleOf(name, lang)}`];
  const note = noteOf(name, lang);
  if (note) lines.push(`${t(lang, 'help.noteLabel')} ${note}`);
  if (staff) lines.push(`${t(lang, 'help.permLabel')} ${permissionLine(lang, permissionOf(name))}`);
  return lines;
}

export function helpLines(groupKey, lang = 'en', options = {}) {
  const group = SECTIONS.find((entry) => entry.key === groupKey) ?? SECTIONS[0];
  return group.commands.flatMap((name) => commandLines(name, lang, options));
}

// Everything that is missing. The test calls it with every command; a quiet
// log line calls it at start.
export function docsGaps(names = [...payloads.keys()]) {
  const gaps = [];
  for (const name of names) {
    const payload = payloads.get(name);
    for (const lang of LANGUAGES) {
      const line = lang === 'en' ? payload?.description : payload?.description_localizations?.de;
      if (!String(line ?? '').trim()) gaps.push(`${lang}: /${name} has no description`);
      if (!exampleOf(name, lang)) gaps.push(`${lang}: /${name} has no example`);
      if (!permissionLine(lang, permissionOf(name))) gaps.push(`${lang}: /${name} has no permission line`);
    }
    if (Boolean(noteOf(name, 'en')) !== Boolean(noteOf(name, 'de'))) {
      gaps.push(`en/de: /${name} has a note in one language only`);
    }
  }
  return gaps;
}
