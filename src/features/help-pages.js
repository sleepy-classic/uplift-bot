// Piece 50: /help pages that fit a phone screen.
//
// One short line about Uplift, five buttons, and one page per job with at
// most seven commands. A group with more than seven commands gets a More
// button for the next seven, and every page has Back. The first page of a
// group also jumps to its later pages, so every command is at most two taps
// from /help. Every registered command lives in the help map, so /help can
// never drift from the real command list.

import { ButtonStyle } from 'discord.js';
import { ACCESS, payloads } from '../commands/definitions.js';
import { quietButton } from '../ui/components.js';
import { actionButton, buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';

export const HELP_HOME_ID = 'help:home';
export const HELP_PAGE_PREFIX = 'help:page:';
export const HELP_PAGE_SIZE = 7;
export const LINE_MAX = 64;

const WORDS = {
  en: {
    title: 'Help',
    intro: 'Uplift checks, builds and upgrades websites from Discord.',
    back: 'Back',
    more: 'More',
    page: (number) => `Page ${number}`,
  },
  de: {
    title: 'Hilfe',
    intro: 'Uplift prüft, baut und verbessert Websites aus Discord.',
    back: 'Zurück',
    more: 'Mehr',
    page: (number) => `Seite ${number}`,
  },
};

// The five choices, in the order of the buttons. Commands are ordered by
// what a new member does first, then the rest.
export const HELP_GROUPS = [
  {
    key: 'upgrade',
    labels: { en: 'Upgrade a site', de: 'Website verbessern' },
    intros: {
      en: 'Check a site, upgrade it, see better results.',
      de: 'Prüfe eine Seite, verbessere sie, sieh bessere Ergebnisse.',
    },
    commands: [
      'upgrade',
      'score',
      'audit',
      'compare',
      'wall',
      'hall-of-fame',
      'demos',
      'random',
      'guess',
      'style-vote',
      'visits',
      'status-public',
      'stats',
      'goal',
      'streak',
    ],
  },
  {
    key: 'build',
    labels: { en: 'Build a site', de: 'Website bauen' },
    intros: {
      en: 'Start a new site and pick its look.',
      de: 'Starte eine neue Seite und wähle ihren Stil.',
    },
    commands: [
      'build',
      'brief',
      'theme',
      'colors',
      'docs',
      'links',
      'site',
      'about',
      'faq',
      'roadmap',
      'changelog',
      'invite',
      'help',
    ],
  },
  {
    key: 'sites',
    labels: { en: 'My sites', de: 'Meine Websites' },
    intros: {
      en: 'Your sites, your account and your progress.',
      de: 'Deine Websites, dein Konto und dein Fortschritt.',
    },
    commands: [
      'my-sites',
      'my-builds',
      'link',
      'unlink',
      'subscribe',
      'profile',
      'my-stats',
      'rank',
      'leaderboard',
      'badges',
      'referral',
      'remind',
      'welcome-preview',
      'roles',
      'apply',
      'event',
      'events',
    ],
  },
  {
    key: 'plan',
    labels: { en: 'Plan and pricing', de: 'Plan und Preis' },
    intros: {
      en: 'Prices, plans and help from a person.',
      de: 'Preise, Pläne und Hilfe von einem Menschen.',
    },
    commands: [
      'price',
      'plan',
      'support',
      'ticket',
      'close',
      'ask',
      'answer',
      'kb',
      'start',
      'rules',
      'ping',
      'status',
      'feedback',
      'idea',
      'suggest',
      'report',
      'serverinfo',
      'userinfo',
    ],
  },
  {
    key: 'staff',
    labels: { en: 'Staff', de: 'Team' },
    intros: {
      en: 'Moderation, tickets and server tools.',
      de: 'Moderation, Tickets und Server-Werkzeuge.',
    },
    commands: [
      'kick',
      'ban',
      'timeout',
      'warn',
      'clean',
      'slowmode',
      'lock',
      'unlock',
      'poll',
      'giveaway',
      'announce',
      'setup-check',
      'language',
      'ideas',
      'support-stats',
      'ticket-stats',
      'answers',
      'recap',
      'transcript',
      'knowledge',
      'unanswered',
      'assistant-stats',
      'note',
      'permissions',
      'server-reset',
      'server-reset-cancel',
      'digest',
      'milestone',
      'site-of-the-week',
      'health',
    ],
  },
];

// One short line per command, in both languages.
const LINES = {
  score: { en: 'Scores a site out of 100 with a fix list.', de: 'Bewertet eine Website mit 100 Punkten und Fix-Liste.' },
  audit: { en: 'Full audit of one page, check by check.', de: 'Vollständiger Check einer Seite, Punkt für Punkt.' },
  compare: { en: 'Shows what Uplift would change on a page.', de: 'Zeigt, was Uplift an einer Seite ändern würde.' },
  upgrade: { en: 'Upgrades a site, with the code.', de: 'Verbessert eine Website, mit dem Code.' },
  wall: { en: 'Sites others upgraded, before and after.', de: 'Verbesserte Websites anderer, vorher und nachher.' },
  'hall-of-fame': { en: 'The best upgrade of the last seven days.', de: 'Das beste Upgrade der letzten sieben Tage.' },
  demos: { en: 'The three demo shops.', de: 'Die drei Demo-Shops.' },
  random: { en: 'Opens a random demo site.', de: 'Öffnet eine zufällige Demo-Seite.' },
  guess: { en: 'Guess the after score. Three rounds.', de: 'Rate die Punktzahl danach. Drei Runden.' },
  'style-vote': { en: 'Votes which of the 11 styles is best.', de: 'Stimmt ab, welcher der 11 Stile der beste ist.' },
  visits: { en: 'Visitors per day for the last seven days.', de: 'Besucher pro Tag für die letzten sieben Tage.' },
  'status-public': { en: 'The site, the assistant and the wall.', de: 'Die Website, der Assistent und die Wand.' },
  stats: { en: 'Live numbers: visitors, checks and upgrades.', de: 'Live-Zahlen: Besucher, Checks und Upgrades.' },
  goal: { en: 'Progress to the next hundred site checks.', de: 'Fortschritt bis zu den nächsten hundert Checks.' },
  streak: { en: 'Days in a row you checked a site.', de: 'Tage in Folge, an denen du eine Seite geprüft hast.' },
  build: { en: 'Builds a site from one line.', de: 'Baut eine Seite aus einer Zeile.' },
  brief: { en: 'Opens a site brief in a private thread.', de: 'Öffnet eine Seitenbeschreibung in einem privaten Thread.' },
  theme: { en: 'Shows the four Uplift designs.', de: 'Zeigt die vier Uplift-Designs.' },
  colors: { en: 'Shows the Uplift colour palette.', de: 'Zeigt die Farbpalette von Uplift.' },
  docs: { en: 'Docs, site and demo links in one card.', de: 'Doku, Website und Demo-Links in einer Karte.' },
  links: { en: 'All Uplift links, a badge and your code.', de: 'Alle Uplift-Links, ein Badge und dein Code.' },
  site: { en: 'Shows the Uplift site.', de: 'Zeigt die Uplift-Website.' },
  invite: { en: 'Gives you my invite link.', de: 'Gibt dir meinen Invite-Link.' },
  about: { en: 'What Uplift is, in three short pages.', de: 'Was Uplift ist, in drei kurzen Seiten.' },
  changelog: { en: 'What changed in the bot, newest first.', de: 'Was sich im Bot geändert hat, neueste zuerst.' },
  roadmap: { en: 'What comes next. Vote for the one you want.', de: 'Was als Nächstes kommt. Stimme ab.' },
  faq: { en: 'Six short questions and answers.', de: 'Sechs kurze Fragen und Antworten.' },
  help: { en: 'What I can do, one group at a time.', de: 'Was ich kann, Gruppe für Gruppe.' },
  'my-sites': { en: 'Your sites, with views, version and live state.', de: 'Deine Websites, mit Aufrufen, Version und Status.' },
  'my-builds': { en: 'Your recent builds, with score and style.', de: 'Deine letzten Builds, mit Punktzahl und Stil.' },
  link: { en: 'Links Discord to your account.', de: 'Verbindet Discord mit deinem Konto.' },
  unlink: { en: 'Removes the link to your account.', de: 'Entfernt die Verbindung zu deinem Konto.' },
  subscribe: { en: 'Sends you a DM when a new site is upgraded.', de: 'Schickt dir eine DM bei jeder neuen Verbesserung.' },
  profile: { en: 'Your profile: level, badges and rank.', de: 'Dein Profil: Level, Badges und Rang.' },
  badges: { en: 'What each badge means and how to get it.', de: 'Was jedes Badge bedeutet und wie man es bekommt.' },
  rank: { en: 'Shows your level and points.', de: 'Zeigt dein Level und deine Punkte.' },
  leaderboard: { en: 'The ten members with most points.', de: 'Die zehn Mitglieder mit den meisten Punkten.' },
  'my-stats': { en: 'Your checks, your streak and your badges.', de: 'Deine Checks, deine Serie und deine Badges.' },
  referral: { en: "Shows your code, or saves a friend's.", de: 'Zeigt deinen Code oder speichert den eines Freundes.' },
  remind: { en: 'Reminds you in a DM at the time you pick.', de: 'Erinnert dich per DM zur gewählten Zeit.' },
  'welcome-preview': { en: 'Shows what a new member sees.', de: 'Zeigt, was ein neues Mitglied sieht.' },
  roles: { en: 'Pick your roles. Pick again to take one off.', de: 'Wähle deine Rollen. Nochmal wählen nimmt sie weg.' },
  apply: { en: 'Applies for the team.', de: 'Bewirbt dich für das Team.' },
  event: { en: 'Creates a real event and announces it.', de: 'Erstellt ein echtes Event und kündigt es an.' },
  events: { en: 'The next five events, with how many said yes.', de: 'Die nächsten fünf Events, mit Zusagen.' },
  price: { en: 'Free to look. Premium 24.99, Max 49.99.', de: 'Kostenlos prüfen. Premium 24,99, Max 49,99.' },
  plan: { en: 'Your plan and what this month used.', de: 'Dein Plan und was diesen Monat genutzt wurde.' },
  support: { en: 'The help panel: categories, questions, a person.', de: 'Das Hilfe-Panel: Kategorien, Fragen, ein Mensch.' },
  ticket: { en: 'Opens a private ticket channel.', de: 'Öffnet einen privaten Ticket-Kanal.' },
  close: { en: 'Closes your ticket channel.', de: 'Schließt deinen Ticket-Kanal.' },
  ask: { en: 'Asks the assistant, in private.', de: 'Fragt den Assistenten, privat.' },
  answer: { en: 'Finds the closest pages in the knowledge file.', de: 'Findet die nächsten Seiten in der Wissensdatei.' },
  kb: { en: 'Searches the site, design and commands.', de: 'Durchsucht Website, Design und Befehle.' },
  start: { en: 'The front door: check, best, wall, tickets.', de: 'Der Eingang: Prüfung, Bestes, Wand, Tickets.' },
  rules: { en: 'Shows the rules.', de: 'Zeigt die Regeln.' },
  ping: { en: 'Checks that I am awake.', de: 'Prüft, ob ich wach bin.' },
  status: { en: 'Uptime, latency and what I am doing.', de: 'Laufzeit, Latenz und was ich tue.' },
  feedback: { en: 'Sends private feedback to the team, with stars.', de: 'Schickt privates Feedback mit Sternen ans Team.' },
  idea: { en: 'Sends a feature idea to the team.', de: 'Schickt eine Idee für ein Feature ans Team.' },
  suggest: { en: 'Posts your suggestion with a vote card and a thread.', de: 'Postet deinen Vorschlag mit Abstimmung und Thread.' },
  report: { en: 'Sends a private report to the staff.', de: 'Schickt eine private Meldung an das Team.' },
  serverinfo: { en: 'Shows facts about this server.', de: 'Zeigt Fakten über diesen Server.' },
  userinfo: { en: 'Shows info about a member.', de: 'Zeigt Infos über ein Mitglied.' },
  language: { en: 'Sets the bot language here. Admins only.', de: 'Setzt die Bot-Sprache hier. Nur Admins.' },
  announce: { en: 'Posts an announcement in #announcements. Admins only.', de: 'Postet eine Ankündigung in #announcements. Nur Admins.' },
  'setup-check': { en: 'Checks the server setup and fixes it. Admins only.', de: 'Prüft das Server-Setup und repariert es. Nur Admins.' },
  poll: { en: 'A poll with buttons and a live count.', de: 'Eine Umfrage mit Buttons und Live-Zähler.' },
  ideas: { en: 'Lists saved ideas. Staff only.', de: 'Listet gespeicherte Ideen. Nur Team.' },
  kick: { en: 'Kicks a member. Mods only.', de: 'Kickt ein Mitglied. Nur Mods.' },
  ban: { en: 'Bans a member. Mods only.', de: 'Bannt ein Mitglied. Nur Mods.' },
  timeout: { en: 'Gives a member a timeout. Mods only.', de: 'Gibt einem Mitglied einen Timeout. Nur Mods.' },
  warn: { en: 'Warns a member. 3 warns = timeout.', de: 'Verwarnt ein Mitglied. 3 Verwarnungen = Timeout.' },
  clean: { en: 'Deletes recent messages. Mods only.', de: 'Löscht neue Nachrichten. Nur Mods.' },
  slowmode: { en: 'Sets slowmode in this channel. Mods only.', de: 'Setzt Slowmode in diesem Kanal. Nur Mods.' },
  lock: { en: 'Locks this channel for members. Mods only.', de: 'Sperrt diesen Kanal für Mitglieder. Nur Mods.' },
  unlock: { en: 'Opens this channel again. Mods only.', de: 'Öffnet diesen Kanal wieder. Nur Mods.' },
  'support-stats': { en: 'Open tickets, closed today, average. Staff.', de: 'Offene Tickets, heute geschlossen, Durchschnitt. Team.' },
  giveaway: { en: 'Starts, ends or rerolls a giveaway. Staff only.', de: 'Startet, beendet oder wiederholt ein Giveaway. Nur Team.' },
  'ticket-stats': { en: 'Tickets and files. Staff.', de: 'Tickets und Dateien. Team.' },
  answers: { en: 'Saved answers from the team. Staff only.', de: 'Gespeicherte Antworten vom Team. Nur Team.' },
  recap: { en: 'The week in numbers. Staff only.', de: 'Die Woche in Zahlen. Nur Team.' },
  transcript: { en: 'A closed ticket, as a file.', de: 'Ein geschlossenes Ticket als Datei.' },
  knowledge: { en: 'Reads the site again and shows each source. Staff.', de: 'Liest die Website neu und zeigt jede Quelle. Team.' },
  unanswered: { en: 'The last answers that did not help. Staff only.', de: 'Die letzten Antworten, die nicht halfen. Nur Team.' },
  'assistant-stats': { en: 'Questions, answers, handovers today. Staff.', de: 'Fragen, Antworten, Übergaben heute. Team.' },
  note: { en: 'Saves a staff note on a member. Staff only.', de: 'Speichert eine Team-Notiz zu einem Mitglied. Nur Team.' },
  permissions: { en: 'Who can use which command. Staff only.', de: 'Wer welchen Befehl nutzen darf. Nur Team.' },
  'server-reset': { en: 'Removes and rebuilds the Uplift setup. Owner only.', de: 'Entfernt und baut das Uplift-Setup neu. Nur Owner.' },
  'server-reset-cancel': { en: 'Cancels a waiting server reset. Owner only.', de: 'Bricht einen wartenden Server-Reset ab. Nur Owner.' },
  digest: { en: 'The weekly summary. Staff only.', de: 'Die Wochenzusammenfassung. Nur Team.' },
  milestone: { en: 'Announces the numbers in #announcements. Staff only.', de: 'Kündigt die Zahlen in #announcements an. Nur Team.' },
  'site-of-the-week': { en: 'Pins the best upgrade of the week. Staff only.', de: 'Pinnt das beste Upgrade der Woche. Nur Team.' },
  health: { en: 'Version, uptime and every key.', de: 'Version, Laufzeit und jeder Schlüssel.' },
};

// The help map: one entry per command, with its page and one short line.
export const HELP_MAP = Object.fromEntries(
  HELP_GROUPS.flatMap((group) =>
    group.commands.map((name) => [name, { group: group.key, line: LINES[name] ?? { en: '', de: '' } }]),
  ),
);

export function oneLine(value, max = LINE_MAX) {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1).replace(/[.,;:\s]+$/, '');
  return `${cut}.`;
}

export function helpLine(name, lang = 'en') {
  const entry = HELP_MAP[name];
  const code = lang === 'de' ? 'de' : 'en';
  return oneLine(entry?.line?.[code] ?? entry?.line?.en ?? '');
}

// A command that is missing or sits on the wrong page is a gap.
export function helpGaps(names = [...payloads.keys()]) {
  const gaps = [];
  for (const name of names) {
    const entry = HELP_MAP[name];
    if (!entry) {
      gaps.push(`/${name} is missing from the help map`);
      continue;
    }
    const level = ACCESS.get(name)?.level ?? 'everyone';
    if (level === 'everyone' && entry.group === 'staff') {
      gaps.push(`/${name} is open to members but sits on the Staff page`);
    }
    for (const lang of ['en', 'de']) {
      if (!helpLine(name, lang)) gaps.push(`${lang}: /${name} has no help line`);
    }
  }
  return gaps;
}

function groupOf(key) {
  return HELP_GROUPS.find((entry) => entry.key === key) ?? HELP_GROUPS[0];
}

function labelOf(group, code) {
  return group.labels[code] ?? group.labels.en;
}

// The command pages of one group, at most seven commands each.
export function helpPagesOf(key) {
  const group = groupOf(key);
  const pages = [];
  for (let index = 0; index < group.commands.length; index += HELP_PAGE_SIZE) {
    pages.push(group.commands.slice(index, index + HELP_PAGE_SIZE));
  }
  return pages.length ? pages : [[]];
}

export function helpPageCount(key) {
  return helpPagesOf(key).length;
}

export function helpHomeSpec(lang = 'en') {
  const code = lang === 'de' ? 'de' : 'en';
  const words = WORDS[code];
  return {
    lang: code,
    image: 'icon',
    picture: 'small',
    pages: [page({ title: words.title, intro: words.intro, sections: [] })],
    buttons: [
      buttonRow(
        ...HELP_GROUPS.map((group) =>
          actionButton(`${HELP_PAGE_PREFIX}${group.key}`, labelOf(group, code), ButtonStyle.Secondary),
        ),
      ),
    ],
  };
}

export function helpGroupSpec(lang = 'en', key = HELP_GROUPS[0].key, pageIndex = 0) {
  const code = lang === 'de' ? 'de' : 'en';
  const words = WORDS[code];
  const group = groupOf(key);
  const label = labelOf(group, code);
  const pages = helpPagesOf(group.key);
  const index = Math.max(0, Math.min(pages.length - 1, Number(pageIndex) || 0));
  const lines = pages[index].map((name) => `**/${name}** — ${helpLine(name, code)}`);
  const buttons = [];
  // Back goes to the page before, or to the five choices on the first page.
  const backId = index === 0 ? HELP_HOME_ID : `${HELP_PAGE_PREFIX}${group.key}:${index - 1}`;
  buttons.push(quietButton(backId, words.back));
  if (index < pages.length - 1) {
    buttons.push(actionButton(`${HELP_PAGE_PREFIX}${group.key}:${index + 1}`, words.more, ButtonStyle.Secondary));
  }
  // The first page also jumps straight to the later pages, so every command
  // stays at most two taps from /help.
  if (index === 0) {
    for (let later = 2; later < pages.length; later += 1) {
      buttons.push(actionButton(`${HELP_PAGE_PREFIX}${group.key}:${later}`, words.page(later + 1), ButtonStyle.Secondary));
    }
  }
  return {
    lang: code,
    image: 'icon',
    picture: 'small',
    pages: [
      page({
        title: label,
        intro: group.intros?.[code] ?? group.intros?.en ?? '',
        sections: [section(index === 0 ? label : `${label} ${index + 1}`, lines.join('\n'))],
      }),
    ],
    buttons: [buttonRow(...buttons)],
  };
}

// The payload of the first page or of one group page.
export function helpView(lang = 'en', key = 'home', pageIndex = 0) {
  const spec = key === 'home' ? helpHomeSpec(lang) : helpGroupSpec(lang, key, pageIndex);
  return buildPanelPayload(spec, 0, null);
}

// Answers the five buttons, More, Back and the page jumps.
export async function handleHelpButton(interaction, { lang = 'en' } = {}) {
  const id = String(interaction.customId ?? '');
  if (id !== HELP_HOME_ID && !id.startsWith(HELP_PAGE_PREFIX)) return false;
  if (id === HELP_HOME_ID) {
    await interaction.update(helpView(lang, 'home'));
    return true;
  }
  const [key, rawPage] = id.slice(HELP_PAGE_PREFIX.length).split(':');
  await interaction.update(helpView(lang, key, Number(rawPage) || 0));
  return true;
}
