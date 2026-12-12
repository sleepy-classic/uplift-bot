// v1.16.0: the welcome panel, gold glass.
//
// One panel in the welcome room: the server name, one line about Uplift, three
// buttons and the three tour lines. The same panel goes to a new member as a
// DM when their DMs are open. A closed DM is skipped quietly: no error line and
// no log noise.
//
// The panel is the pinned card of #start-here, so the old plain welcome text is
// replaced by it and never posted beside it (postFile compares the fingerprint).

import { ButtonStyle } from 'discord.js';
import { config } from '../config.js';
import { t } from '../i18n.js';
import { linkButton } from '../ui/components.js';
import { actionButton, buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';

// The ticket form hangs on this id; /support, /open-a-ticket and the tour all
// open the same door.
export const TICKET_ID = 'support:human';
// Piece 41: the third path of a new member. The router opens the team form.
export const JOIN_STAFF_ID = 'join:staff';
// Piece 42: the first path asks three short questions before the ticket.
import { ONBOARD_START_ID } from './onboarding.js';

// The room of the standing panel, in this order.
export const WELCOME_ROOMS = ['start-here', 'welcome'];

// The three tour lines, in the order a member walks them.
export function tourLines(lang) {
  return ['tour1', 'tour2', 'tour3'].map((key) => t(lang, `welcomePanel.${key}`)).join('\n');
}

// The link to the ask room: a button cannot run /ask, so it opens the room
// where /ask lives.
export function askRoomUrl(guild) {
  const wanted = 'ask-the-assistant';
  for (const channel of guild?.channels?.cache?.values?.() ?? []) {
    if (String(channel?.name).toLowerCase() === wanted) {
      return `https://discord.com/channels/${guild.id}/${channel.id}`;
    }
  }
  return null;
}

export function welcomeSpec(lang, { guildName = 'Uplift', siteUrl = config.siteUrl, askUrl = null } = {}) {
  // Piece 41: one message, three ways in. Each path ends in the right place:
  // a real ticket, the site itself, or the team application.
  const buttons = [
    // Piece 42: three short questions first, then the ticket with the answers.
    actionButton(ONBOARD_START_ID, t(lang, 'join.help'), ButtonStyle.Primary),
    linkButton(t(lang, 'join.site'), `${siteUrl}/build`),
    actionButton(JOIN_STAFF_ID, t(lang, 'join.staff'), ButtonStyle.Secondary),
  ];
  return {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'welcomePanel.title', { server: guildName }),
        intro: t(lang, 'welcomePanel.intro'),
        sections: [
          section(t(lang, 'join.help'), t(lang, 'join.helpLine')),
          section(t(lang, 'welcomePanel.tourLabel'), tourLines(lang)),
        ],
      }),
    ],
    buttons: [buttonRow(...buttons)],
  };
}

// The payload the setup posts and edits, and the one a member gets as a DM.
export function welcomePayload(lang, options = {}) {
  return buildPanelPayload(welcomeSpec(lang, options), 0, null);
}

// A DM to the new member. A closed DM returns dm:false and says nothing else.
export async function sendWelcomePanel(member, { lang = 'en' } = {}) {
  if (!member || member.user?.bot) return { dm: false, reason: 'bot' };
  const guild = member.guild;
  const payload = welcomePayload(lang, { guildName: guild?.name ?? 'Uplift', askUrl: askRoomUrl(guild) });
  try {
    await member.send(payload);
    return { dm: true };
  } catch {
    // A closed DM is a normal choice, not a problem.
    return { dm: false, reason: 'closed' };
  }
}

