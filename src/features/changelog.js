// The changelog: one card per version in #changelog, and the last five entries
// for /changelog.
//
// The version that was written last lives in DATA_DIR (changelog.json). A
// restart finds the same version there and posts nothing. A version is written
// to that file only after Discord accepted the card, so a failed send is tried
// again on the next start.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { VERSION } from '../ui/theme.js';
import { card } from '../ui/embeds.js';
import { linkButton, row } from '../ui/components.js';
import { page, section } from '../ui/panel.js';
import { findChannel } from '../setup.js';
import { log, logError, logWarn } from '../logger.js';

export const CHANGELOG_FILE = 'CHANGELOG.md';
export const STATE_FILE = 'changelog.json';
export const KEEP_ENTRIES = 40;
export const SHOW_ENTRIES = 5;

// The root of the checkout: CHANGELOG.md sits next to package.json.
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// The i18n list that mirrors each version, used when CHANGELOG.md is missing.
export const VERSION_ITEMS = { '1.28.0': 'v1280', '1.27.0': 'v1270', '1.26.0': 'v1260', '1.25.0': 'v1250', '1.24.0': 'v1240', '1.23.0': 'v1230', '1.22.0': 'v1220', '1.21.0': 'v1210', '1.20.0': 'v1200', '1.19.0': 'v1190', '1.18.0': 'v1180', '1.17.0': 'v1170', '1.16.0': 'v1160', '1.15.0': 'v1150', '1.14.0': 'v1140', '1.13.0': 'v1130', '1.12.0': 'v1120', '1.11.0': 'v1110', '1.10.0': 'v1100', '1.9.0': 'v190', '1.8.0': 'v180' };

// ------------------------------------------------------------------ the file

export function readChangelog(dir = ROOT) {
  try {
    return fs.readFileSync(path.join(dir, CHANGELOG_FILE), 'utf8');
  } catch {
    return '';
  }
}

// The bullets of one version. A heading like "## 1.10.0 — 2026-12-10" starts a
// section; the next heading ends it. Returns null when the version is not there.
export function sectionOf(markdown, version) {
  const lines = String(markdown ?? '').split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s/.test(line) && line.includes(String(version)));
  if (start < 0) return null;
  const head = lines[start].replace(/^##\s*/, '').trim();
  const bullets = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s/.test(lines[index])) break;
    const match = /^[-*]\s+(.+)$/.exec(lines[index].trim());
    if (match) bullets.push(match[1].trim());
  }
  return { head, lines: bullets };
}

// -------------------------------------------------------------- the words

// A generated list of what is new, in the language of the caller. It is the
// fallback, and it keeps English and German on the same keys.
export function generatedLines(lang, version) {
  const key = VERSION_ITEMS[String(version)];
  if (!key) return [];
  const out = [];
  for (let index = 1; index <= 6; index += 1) {
    const path_ = `release.items.${key}.l${index}`;
    const value = t(lang, path_);
    if (value && value !== path_) out.push(value);
  }
  return out;
}

// What changed in one version: CHANGELOG.md first, the generated list second.
export function changesFor(lang, version = VERSION, { markdown = readChangelog() } = {}) {
  const found = sectionOf(markdown, version);
  if (found && found.lines.length > 0) return { lines: found.lines, source: 'file' };
  return { lines: generatedLines(lang, version), source: 'generated' };
}

export function buildDate(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

// ------------------------------------------------------------- the state file

export function statePath(dir = config.dataDir) {
  return path.join(dir, STATE_FILE);
}

export function readState(dir = config.dataDir) {
  const empty = { version: null, at: 0, entries: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath(dir), 'utf8'));
    return {
      version: parsed?.version ? String(parsed.version) : null,
      at: Number(parsed?.at ?? 0),
      entries: Array.isArray(parsed?.entries) ? parsed.entries : [],
    };
  } catch {
    return empty;
  }
}

export function writeState(state, dir = config.dataDir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const target = statePath(dir);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, target);
    return true;
  } catch (error) {
    logError('changelog: cannot write the state file', error);
    return false;
  }
}

// --------------------------------------------------------------- the card

// The card that goes into #changelog: version, what changed and the build date.
export function releaseCard(lang, { version = VERSION, at = Date.now(), lines = [] } = {}) {
  const body = lines.length > 0 ? lines.map((line) => `\u2022 ${line}`).join('\n') : t(lang, 'release.empty');
  const embed = card({
    lang,
    title: `${t(lang, 'release.title')} ${version}`,
    intro: t(lang, 'release.intro'),
    fields: [
      { name: t(lang, 'release.version'), value: version },
      { name: t(lang, 'release.date'), value: buildDate(at) },
      // A field holds 1024 characters. A long file never breaks the post.
      { name: t(lang, 'release.changes'), value: body.slice(0, 1024) },
    ],
  });
  return {
    content: '',
    embeds: [embed.toJSON()],
    components: [row(linkButton(t(lang, 'release.seeAll'), config.siteUrl)).toJSON()],
    files: [],
  };
}

// ------------------------------------------------------------- the posting

let inFlight = false;

// Posts the card of the current version once. Returns what it did.
export async function postRelease(client, options = {}) {
  const { dir = config.dataDir, now = Date.now(), say = log, force = false } = options;
  if (inFlight) return { posted: false, reason: 'busy' };

  const state = readState(dir);
  // v1.17.0: a first boot saves the version and says nothing. A new bot must not
  // post the history of every version to an empty server.
  if (!force && state.version === null) {
    writeState({ version: VERSION, at: now, entries: state.entries }, dir);
    return { posted: false, reason: 'first', version: VERSION };
  }
  if (!force && state.version === VERSION) return { posted: false, reason: 'current', version: VERSION };

  const guildId = String(config.guildId ?? '');
  const guild = guildId ? client?.guilds?.cache?.get?.(guildId) : null;
  if (!guild) return { posted: false, reason: 'guild' };

  let channel = null;
  try {
    channel = await findChannel(guild, 'changelog');
  } catch (error) {
    logError('changelog: cannot find the channel', error);
  }
  if (!channel) {
    logWarn('Changelog: #changelog is missing. Run the setup again.');
    return { posted: false, reason: 'channel' };
  }

  const lang = options.store?.language?.(guild.id) ?? 'en';
  const { lines } = changesFor(lang, VERSION);
  const payload = releaseCard(lang, { version: VERSION, at: now, lines });

  inFlight = true;
  try {
    const message = await channel.send(payload);
    const entry = { version: VERSION, at: now, date: buildDate(now), lines, messageId: String(message?.id ?? '') };
    const next = {
      version: VERSION,
      at: now,
      entries: [entry, ...state.entries.filter((item) => String(item?.version) !== VERSION)].slice(0, KEEP_ENTRIES),
    };
    writeState(next, dir);
    say(`Changelog: posted v${VERSION} in #${channel.name ?? 'changelog'}.`);
    return { posted: true, entry, message };
  } catch (error) {
    logError('changelog: cannot post the card', error);
    return { posted: false, reason: 'send' };
  } finally {
    inFlight = false;
  }
}

// -------------------------------------------------------------- /changelog

// The last five entries, one section each. Without a state file the current
// version is shown from CHANGELOG.md, so the command works on a fresh install.
export function changelogSpec(lang, { state = readState(), markdown = readChangelog(), now = Date.now() } = {}) {
  const known = Array.isArray(state?.entries) ? state.entries.slice(0, SHOW_ENTRIES) : [];
  if (known.length === 0) {
    const { lines } = changesFor(lang, VERSION, { markdown });
    return {
      lang,
      image: 'commands',
      picture: 'small',
      pages: [
        page({
          title: `${t(lang, 'release.title')} ${VERSION}`,
          intro: t(lang, 'release.intro'),
          sections: [
            section(t(lang, 'release.changes'), lines.map((line) => `\u2022 ${line}`).join('\n') || t(lang, 'release.empty')),
            section(t(lang, 'release.date'), buildDate(now)),
          ],
        }),
      ],
      buttons: [],
    };
  }

  const sections = known.map((entry) => {
    const lines = Array.isArray(entry?.lines) && entry.lines.length > 0
      ? entry.lines.slice(0, 3).map((line) => `\u2022 ${line}`).join('\n')
      : t(lang, 'release.empty');
    return section(`${entry.version} ${'\u00b7'} ${buildDate(entry.at ?? now)}`, lines);
  });

  return {
    lang,
    image: 'commands',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'release.lastFive'),
        intro: t(lang, 'release.intro'),
        sections,
      }),
    ],
    buttons: [],
  };
}
