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
  const buttons = [linkButton(t(lang, 'welcomePanel.start'), `${siteUrl}/build`)];
  // The ask room, when its id is known. Otherwise the server itself, one tap
  // away from the room. The standing panel in #start-here uses the fallback.
  const ask = askUrl ?? (config.guildId ? `https://discord.com/channels/${config.guildId}` : null);
  if (ask) buttons.push(linkButton(t(lang, 'welcomePanel.ask'), ask));
  buttons.push(actionButton(TICKET_ID, t(lang, 'welcomePanel.help'), ButtonStyle.Primary));
  return {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'welcomePanel.title', { server: guildName }),
        intro: t(lang, 'welcomePanel.intro'),
        sections: [section(t(lang, 'welcomePanel.tourLabel'), tourLines(lang))],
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

