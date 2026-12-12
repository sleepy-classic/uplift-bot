// Piece 41: one panel for the whole bot.
//
// One message, one channel, six buttons and a language menu. A click is enough:
// no command, no second message. The panel is saved by its message id in
// store.json, so a restart edits that message and never posts another.
//
// Everything on it uses the one design: gold on ink, glass, a small picture and
// short lines. Every card here is a pure function, so the tests need no Discord.

import crypto from 'node:crypto';
import { ButtonStyle } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { S, formatDuration, mono } from '../ui/theme.js';
import { linkButton, quietButton } from '../ui/components.js';
import { actionButton, buildPanelPayload, buttonRow, page, section, selectMenu } from '../ui/panel.js';
import { SECTIONS, describe } from '../commands/definitions.js';
import { logError } from '../logger.js';
// Piece 42: one button posts the public status card in this channel.
import { STATUS_POST_ID } from './public-status.js';

export const MAIN_CHANNEL = 'panel';
export const MAIN_KEY = 'main';
// The ids the router answers. The ticket and the assistant reuse the buttons
// the bot already has, so one door opens for every entry.
export const MAIN_IDS = {
  ticket: 'support:human',
  ask: 'support:assistant',
  status: 'main:status',
  links: 'main:links',
  staff: 'main:staff',
  commands: 'support:cmds',
  language: 'main:lang',
  group: 'main:group',
  board: 'staff:board',
};

const SITE = () => config.siteUrl;

// The one panel. Header picture, four short lines, three rows and the menu.
export function mainSpec(lang) {
  const lines = [1, 2, 3, 4].map((index) => `${S.arrow} ${t(lang, `main.line${index}`)}`).join('\n');
  return {
    lang,
    image: 'header',
    picture: 'big',
    footer: SITE().replace(/^https?:\/\//, ''),
    pages: [
      page({
        title: t(lang, 'main.title'),
        intro: t(lang, 'main.intro'),
        sections: [section(t(lang, 'main.what'), lines)],
      }),
    ],
    menus: [
      selectMenu(MAIN_IDS.language, t(lang, 'main.language'), [
        { label: 'English', value: 'en', description: t('en', 'main.languageHint') },
        { label: 'Deutsch', value: 'de', description: t('de', 'main.languageHint') },
      ]),
    ],
    buttons: [
      buttonRow(
        actionButton(MAIN_IDS.ticket, t(lang, 'main.ticket'), ButtonStyle.Primary),
        actionButton(MAIN_IDS.ask, t(lang, 'main.ask'), ButtonStyle.Secondary),
      ),
      buttonRow(
        actionButton(MAIN_IDS.status, t(lang, 'main.status'), ButtonStyle.Secondary),
        actionButton(MAIN_IDS.links, t(lang, 'main.links'), ButtonStyle.Secondary),
      ),
      buttonRow(
        actionButton(MAIN_IDS.staff, t(lang, 'main.staff'), ButtonStyle.Secondary),
        actionButton(MAIN_IDS.commands, t(lang, 'main.commands'), ButtonStyle.Secondary),
      ),
    ],
  };
}

export function mainPayload(lang) {
  return buildPanelPayload(mainSpec(lang), 0, null);
}

// Status: what the bot knows now. No network call on a button.
export function statusSpec(lang, info = {}) {
  const site = SITE();
  return {
    lang,
    image: 'header',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'main.statusTitle'),
        intro: t(lang, 'main.statusIntro'),
        sections: [
          section('Uplift', t(lang, 'common.done')),
          section(t(lang, 'main.uptime'), mono(formatDuration(Number(info.uptimeMs ?? 0)))),
          section(t(lang, 'main.ping'), mono(`${Math.round(Number(info.pingMs ?? 0))} ms`)),
          section(t(lang, 'main.version'), mono(`v${info.version ?? ''}`)),
          section(t(lang, 'main.ticketsOpen'), mono(String(Number(info.ticketsOpen ?? 0)))),
          section(t(lang, 'main.siteLine'), `${site}\n${site}/status`),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(STATUS_POST_ID, `${S.arrow} ${t(lang, 'publicStatus.post')}`, ButtonStyle.Secondary),
        linkButton(t(lang, 'main.siteStatus'), `${site}/status`),
        linkButton(t(lang, 'main.siteLine'), site),
      ),
    ],
  };
}

export function linksSpec(lang) {
  const site = SITE();
  return {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'main.linksTitle'),
        intro: t(lang, 'main.linksIntro'),
        sections: [
          section(t(lang, 'main.linksTitle'), [`${S.arrow} ${site}`, `${S.arrow} ${site}/#check`, `${S.arrow} ${site}/wall`].join('\n')),
        ],
      }),
    ],
    buttons: [
      buttonRow(linkButton(t(lang, 'action.check'), `${site}/#check`), linkButton(t(lang, 'action.demo'), `${site}/#examples`)),
      buttonRow(linkButton(t(lang, 'action.code'), `${site}/#price`), linkButton(t(lang, 'main.siteLine'), site)),
    ],
  };
}

// The staff area: what the team needs today, in numbers and one button.
export function staffSpec(lang, view = {}) {
  const first = Number(view.avgFirstMs ?? 0);
  const rating = view.rating?.count
    ? t(lang, 'rate.line', { stars: (view.rating.average ?? 0).toFixed(1), count: mono(String(view.rating.count)) })
    : t(lang, 'rate.none');
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'main.staffTitle'),
        intro: t(lang, 'main.staffIntro'),
        sections: [
          section(t(lang, 'main.staffOpen'), mono(String(Number(view.open ?? 0)))),
          section(t(lang, 'main.staffWaiting'), mono(String(Number(view.waiting ?? 0)))),
          section(t(lang, 'main.staffFirst'), first > 0 ? mono(formatDuration(first)) : t(lang, 'common.none')),
          section(t(lang, 'main.staffRating'), rating),
          section(t(lang, 'main.staffSaved'), mono(String(Number(view.saved ?? 0)))),
          section(t(lang, 'main.boardTitle'), view.boardLine || t(lang, 'main.boardEmpty')),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(MAIN_IDS.board, t(lang, 'main.staffBoard'), ButtonStyle.Secondary),
        // Piece 42: who has how many open tickets, in one card.
        actionButton('staff:workload', t(lang, 'workload.open'), ButtonStyle.Secondary),
        actionButton('staff:refresh', t(lang, 'common.detail'), ButtonStyle.Secondary),
      ),
    ],
  };
}

// The command list, group by group. The counts come from the one registry, so
// the panel can never show a command that does not exist.
export const CMDS_PER_SECTION = 7;

export function commandsSpec(lang, groupKey = 'start') {
  const group = SECTIONS.find((entry) => entry.key === groupKey) ?? SECTIONS[0];
  const lines = group.commands.map((name) => `${S.arrow} ${mono(`/${name}`)} — ${describe(name, lang)}`);
  // A section holds seven lines, so no card runs past one phone screen.
  const sections = [];
  for (let index = 0; index < lines.length; index += CMDS_PER_SECTION) {
    const part = index / CMDS_PER_SECTION + 1;
    const label = `${t(lang, `help.groups.${group.key}`)} ${S.dot} ${part}`;
    sections.push(section(label, lines.slice(index, index + CMDS_PER_SECTION).join('\n')));
  }
  sections.push(section(t(lang, 'common.note'), t(lang, 'cmds.staffNote')));
  const total = SECTIONS.reduce((sum, entry) => sum + entry.commands.length, 0);
  return {
    lang,
    image: 'commands',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'cmds.title'),
        intro: t(lang, 'cmds.intro', { count: total }),
        sections,
      }),
    ],
    menus: [
      selectMenu(
        MAIN_IDS.group,
        t(lang, 'cmds.pick'),
        SECTIONS.map((entry) => ({
          label: t(lang, `help.groups.${entry.key}`),
          value: entry.key,
          description: t(lang, 'cmds.count', { count: entry.commands.length }),
        })),
      ),
    ],
  };
}

// A short signature of what Discord holds, so a restart edits only on a change.
export function panelSignature(payload) {
  return crypto.createHash('sha1').update(JSON.stringify(payload?.components ?? [])).digest('hex').slice(0, 16);
}

// Finds the panel that belongs to this guild: the saved id first, then the one
// bot message that carries the main button.
async function findPanel(channel, store, guildId) {
  const storedId = store?.ids?.(guildId)?.[`message.${MAIN_KEY}`];
  if (storedId) {
    const found = await channel.messages?.fetch?.(storedId).catch(() => null);
    if (found) return found;
  }
  const recent = await channel.messages?.fetch?.({ limit: 50 }).catch(() => null);
  for (const message of recent?.values?.() ?? []) {
    if (!message?.author?.bot) continue;
    if (JSON.stringify(message.components ?? []).includes(MAIN_IDS.status)) return message;
  }
  return null;
}

// Posts the panel once, then edits that message. Returns what happened.
export async function ensureMainPanel(channel, { store, guildId, lang = 'en' } = {}) {
  if (!channel?.send) return { status: 'no-channel' };
  const payload = mainPayload(lang);
  const sig = panelSignature(payload);
  const savedSig = store?.ids?.(guildId)?.[`sig.${MAIN_KEY}`];
  let message = await findPanel(channel, store, guildId);

  if (!message) {
    message = await channel.send(payload);
    store?.remember?.(guildId, `message.${MAIN_KEY}`, message.id);
    store?.remember?.(guildId, `sig.${MAIN_KEY}`, sig);
    return { status: 'posted', id: message.id };
  }

  if (savedSig !== sig) {
    try {
      await message.edit({ components: payload.components });
      store?.remember?.(guildId, `sig.${MAIN_KEY}`, sig);
      return { status: 'edited', id: message.id };
    } catch (error) {
      logError('main panel edit', error);
      return { status: 'failed', id: message.id };
    }
  }
  store?.remember?.(guildId, `message.${MAIN_KEY}`, message.id);
  return { status: 'skipped', id: message.id };
}
