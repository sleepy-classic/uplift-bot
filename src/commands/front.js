// /start: the front door of the bot (v1.27.0).
// One gold card, the bot's name, one line, and rows of two buttons. Every link
// opens the real page of the site. "What can you do?" lists the four things.

import { t } from '../i18n.js';
import { config } from '../config.js';
import { S } from '../ui/theme.js';
import { linkButton, quietButton } from '../ui/components.js';
import { buttonRow, page, replyPanel, section } from '../ui/panel.js';

const SITE = config.siteUrl;
export const START_WHAT_ID = 'start:what';
export const START_HOME_ID = 'start:home';
export const START_TICKETS_ID = 'start:tickets';
export const START_HELP_ID = 'support:human';

// The four buttons that open the site, and the two that stay in Discord.
export function startLinks(lang) {
  return [
    linkButton(t(lang, 'start.button.check'), `${SITE}/#check`),
    linkButton(t(lang, 'start.button.best'), `${SITE}/best`),
    linkButton(t(lang, 'start.button.wall'), `${SITE}/wall`),
    quietButton(START_HELP_ID, t(lang, 'start.button.help')),
    quietButton(START_TICKETS_ID, t(lang, 'start.button.tickets')),
    linkButton(t(lang, 'start.button.site'), SITE),
  ];
}

// The four things, in plain words.
export function fourThings(lang) {
  return [1, 2, 3, 4].map((index) => `${S.arrow} ${t(lang, `start.what.line${index}`)}`).join('\n');
}

export function startSpec(lang) {
  const links = startLinks(lang);
  return {
    lang,
    image: 'header',
    picture: 'big',
    pages: [
      page({
        title: t(lang, 'start.title'),
        intro: t(lang, 'start.intro'),
        sections: [section(t(lang, 'start.what.list'), fourThings(lang))],
      }),
    ],
    buttons: [
      buttonRow(links[0], links[1]),
      buttonRow(links[2], links[3]),
      buttonRow(links[4], links[5]),
      buttonRow(quietButton(START_WHAT_ID, t(lang, 'start.button.what'))),
    ],
  };
}

// The second card: the four things again, with the next step, and the way back.
export function startWhatSpec(lang) {
  return {
    lang,
    image: 'header',
    picture: 'big',
    pages: [
      page({
        title: t(lang, 'start.what.title'),
        intro: t(lang, 'start.what.intro'),
        sections: [
          section(t(lang, 'start.what.list'), fourThings(lang)),
          section(t(lang, 'start.what.nextLabel'), t(lang, 'start.what.next')),
        ],
      }),
    ],
    buttons: [buttonRow(quietButton(START_HOME_ID, t(lang, 'start.button.back')))],
  };
}

// "My tickets": the room if the member has one, otherwise the door to a person.
export function startTicketsSpec(lang, channelId = null) {
  return {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'start.tickets.title'),
        intro: channelId
          ? t(lang, 'start.tickets.found', { channel: `<#${channelId}>` })
          : t(lang, 'start.tickets.none'),
        sections: [],
      }),
    ],
    buttons: channelId
      ? [buttonRow(quietButton(START_HOME_ID, t(lang, 'start.button.back')))]
      : [
          buttonRow(
            quietButton(START_HELP_ID, t(lang, 'start.button.help')),
            quietButton(START_HOME_ID, t(lang, 'start.button.back')),
          ),
        ],
  };
}

// The ticket room of this member: a ticket channel they can see. No fetch.
export function ticketRoomOf(guild, userId) {
  const channels = guild?.channels?.cache;
  const list = typeof channels?.values === 'function' ? [...channels.values()] : [...(channels ?? [])];
  for (const channel of list) {
    if (!String(channel?.name ?? '').startsWith('ticket-')) continue;
    const overwrites = channel?.permissionOverwrites?.cache;
    const entries = typeof overwrites?.some === 'function' ? [...overwrites.values()] : [...(overwrites ?? [])];
    if (entries.some((entry) => entry?.id === userId)) return channel.id;
  }
  return null;
}

async function start(interaction, { lang }) {
  return replyPanel(interaction, startSpec(lang));
}

export const handlers = { start };
