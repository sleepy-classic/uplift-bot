// Rebuilt /help: one ephemeral gold card, phone first.
//
// The front page lists the five commands that get a new server working, the
// bot version and the guild language. One select menu holds six categories and
// a "back to start" option. Every category swaps the same message.
//
// The categories are built from the real command registry, never from a
// separate list: every registered command lands in exactly one category, and
// a new command falls into "more" (or "admin" when it needs a permission) until
// a rule names it. The one line under each command is its real definition.

import { ACCESS, describe, payloads } from '../commands/definitions.js';
import { langLabel, normalizeLang, t } from '../i18n.js';
import { S, VERSION } from '../ui/theme.js';
import { buildPanelPayload, page, section, selectMenu } from '../ui/panel.js';

export const HELP_HOME = 'home';
export const HELP_SELECT_ID = 'help:cat';
export const HELP_CATEGORY_KEYS = ['build', 'sites', 'account', 'billing', 'admin', 'more'];
export const HELP_FEATURED = ['setup-check', 'language', 'upgrade', 'build', 'start'];
export const HELP_LINE_MAX = 64;

// The rules for the everyone commands. A command that needs a permission goes
// to admin first; anything without a rule goes to more.
const CATEGORY_RULES = {
  build: new Set([
    'score',
    'audit',
    'compare',
    'build',
    'upgrade',
    'brief',
    'theme',
    'colors',
    'style-vote',
    'guess',
    'goal',
    'streak',
    'stats',
    'start',
    'site',
    'docs',
    'about',
    'faq',
    'changelog',
    'roadmap',
    'links',
  ]),
  sites: new Set([
    'my-sites',
    'my-builds',
    'subscribe',
    'demos',
    'random',
    'wall',
    'hall-of-fame',
    'visits',
    'status-public',
    'welcome-preview',
  ]),
  account: new Set([
    'link',
    'unlink',
    'mydata',
    'profile',
    'rank',
    'leaderboard',
    'my-stats',
    'badges',
    'remind',
    'roles',
    'apply',
    'event',
    'events',
  ]),
  billing: new Set(['price', 'plan', 'referral']),
};

export function categoryOf(name) {
  if (!payloads.has(name)) return null;
  const level = ACCESS.get(name)?.level ?? 'everyone';
  if (level !== 'everyone') return 'admin';
  for (const key of ['billing', 'sites', 'account', 'build']) {
    if (CATEGORY_RULES[key].has(name)) return key;
  }
  return 'more';
}

// Every registered command, once, in the order the registry declares them.
export const HELP_COMMANDS = (() => {
  const out = Object.fromEntries(HELP_CATEGORY_KEYS.map((key) => [key, []]));
  for (const name of payloads.keys()) {
    const category = categoryOf(name);
    if (category) out[category].push(name);
  }
  return out;
})();

export function categoryCommands(key) {
  return [...(HELP_COMMANDS[key] ?? [])];
}

export function featuredCommands() {
  return HELP_FEATURED.filter((name) => payloads.has(name));
}

export function oneLine(value, max = HELP_LINE_MAX) {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1).replace(/[.,;:\s]+$/, '');
  return `${cut}.`;
}

export function helpLine(name, lang = 'en') {
  const code = normalizeLang(lang);
  return oneLine(describe(name, code) || describe(name, 'en'));
}

function commandLine(name, lang) {
  return `**/${name}** — ${helpLine(name, lang)}`;
}

function menuRow(lang, current = null) {
  const options = HELP_CATEGORY_KEYS.map((key) => ({
    label: t(lang, `helpPages.categories.${key}`),
    value: key,
    description: t(lang, 'helpPages.commandCount', { count: HELP_COMMANDS[key].length }),
    default: key === current,
  }));
  options.push({ label: t(lang, 'helpPages.back'), value: HELP_HOME });
  return selectMenu(HELP_SELECT_ID, t(lang, 'helpPages.pick'), options);
}

export function helpHomeSpec(lang = 'en', guildLang = lang) {
  const code = normalizeLang(lang);
  const guildCode = normalizeLang(guildLang);
  const featured = featuredCommands().slice(0, 5).map((name) => commandLine(name, code));
  const sections = [
    section(t(code, 'helpPages.featured'), featured.join('\n')),
    section(
      t(code, 'helpPages.server'),
      `**${t(code, 'helpPages.version')}** \`v${VERSION}\` ${S.dot} **${t(code, 'helpPages.language')}** ${langLabel(guildCode)}`,
    ),
  ];
  return {
    lang: code,
    image: 'icon',
    picture: 'small',
    sectionMax: 3900,
    pages: [page({ title: t(code, 'helpPages.title'), intro: t(code, 'helpPages.intro'), sections })],
    menus: [menuRow(code, null)],
  };
}

export function helpCategorySpec(lang = 'en', key = 'build') {
  const code = normalizeLang(lang);
  const category = HELP_CATEGORY_KEYS.includes(key) ? key : 'more';
  const label = t(code, `helpPages.categories.${category}`);
  const lines = HELP_COMMANDS[category].map((name) => commandLine(name, code));
  return {
    lang: code,
    image: 'icon',
    picture: 'small',
    sectionMax: 3900,
    pages: [
      page({
        title: label,
        intro: t(code, `helpPages.intros.${category}`),
        sections: [section(label, lines.join('\n'))],
      }),
    ],
    menus: [menuRow(code, category)],
  };
}

// The payload of the front page or of one category page.
export function helpView(lang = 'en', category = HELP_HOME, { guildLang = lang } = {}) {
  const key = String(category ?? HELP_HOME).toLowerCase();
  const spec =
    key === HELP_HOME || !HELP_CATEGORY_KEYS.includes(key)
      ? helpHomeSpec(lang, guildLang)
      : helpCategorySpec(lang, key);
  return buildPanelPayload(spec, 0, null);
}

// The select menu swaps the same message, never a new one.
export async function handleHelpSelect(interaction, { lang = 'en', guildLang = lang } = {}) {
  const raw = String(interaction.values?.[0] ?? HELP_HOME).toLowerCase();
  const category = raw === HELP_HOME || !HELP_CATEGORY_KEYS.includes(raw) ? HELP_HOME : raw;
  await interaction.update(helpView(lang, category, { guildLang }));
  return true;
}

// Any command that is missing or sits in the wrong place is a gap.
export function helpGaps(names = [...payloads.keys()]) {
  const gaps = [];
  for (const name of names) {
    if (!payloads.has(name)) {
      gaps.push(`/${name} is not a registered command`);
      continue;
    }
    const category = categoryOf(name);
    if (!category || !HELP_COMMANDS[category]?.includes(name)) {
      gaps.push(`/${name} is missing from the help categories`);
      continue;
    }
    for (const code of ['en', 'de']) {
      if (!helpLine(name, code)) gaps.push(`${code}: /${name} has no help line`);
    }
  }
  for (const name of payloads.keys()) {
    const hits = HELP_CATEGORY_KEYS.filter((key) => HELP_COMMANDS[key].includes(name)).length;
    if (hits !== 1) gaps.push(`/${name} appears in ${hits} categories`);
  }
  return gaps;
}
