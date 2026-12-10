// The pinned cards of the server: one banner card per channel, a small section
// header under it, and the answers behind the menus.
// Every word lives in src/i18n; every colour and mark lives in theme.js.

import { BANNER_FILE, ICON_FILE } from './assets.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { card } from './embeds.js';
import { linkButton, primaryButton, quietButton, row, selectRow } from './components.js';
import { S } from './theme.js';

// Local files, uploaded with the message. No external host is needed.
export const BANNER_PATH = BANNER_FILE;
export const ICON_PATH = ICON_FILE;
export const BANNER_REF = 'attachment://banner.png';
export const BANNER_NAME = 'banner.png';

const RULE = S.line.repeat(14);

// The two texts the owner wrote. They go into the description, word for word.
export const WELCOME_TEXT = `Welcome to Uplift.
We make websites look better and work better.
Post your site in #show-your-site. We will check it and tell you the score.
Ask anything in #support. We answer fast.
Talk design in #design-talk.
Report problems in #bugs.
Be kind. No spam. Enjoy.`;

export const ANNOUNCEMENT_TEXT = `Uplift is open.
Send a link to your site. We check it in under a minute.
You get a score out of 100 and a clear list of what to fix.
Then we build the new version for you.
Free to look: https://uplift-nro00c.freebuff.site
Try it and tell us what you think.`;

export const MENU_VALUES = ['about', 'check', 'demos', 'talk'];
export const HELP_VALUES = ['1', '2', '3', '4', '5'];

// A small two-line header, set in our marks, that sits under a card.
export function sectionHeader(lang, key) {
  return `${S.arrow} ${t(lang, `posts.section.${key}`)}\n${RULE}`;
}

function bannerFiles() {
  return [{ attachment: BANNER_PATH, name: BANNER_NAME }];
}

function plain(embed) {
  return embed.toJSON();
}

function siteUrl(hash = '') {
  return `${config.siteUrl}${hash}`;
}

// ---------------------------------------------------------------- the cards

export function welcomePost(lang, extra = {}) {
  const embed = card({ lang, title: t(lang, 'posts.welcome.title'), image: BANNER_REF }).setDescription(
    WELCOME_TEXT,
  );
  // v1.9.0: one extra button to the live numbers, when the channel exists.
  const statsRow = extra?.statsUrl
    ? [row(linkButton(t(lang, 'live.statsLink'), extra.statsUrl)).toJSON()]
    : [];
  return {
    content: '',
    embeds: [plain(embed)],
    components: [
      selectRow(
        'welcome:pick',
        t(lang, 'posts.welcome.pick'),
        MENU_VALUES.map((value) => ({
          label: t(lang, `posts.menu.${value}.label`),
          value,
          description: t(lang, `posts.menu.${value}.hint`),
        })),
      ).toJSON(),
      ...statsRow,
    ],
    files: bannerFiles(),
  };
}

export function announcementPost(lang) {
  const embed = card({ lang, title: t(lang, 'posts.announcement.title'), image: BANNER_REF }).setDescription(
    ANNOUNCEMENT_TEXT,
  );
  return {
    content: '',
    embeds: [plain(embed)],
    components: [
      row(
        linkButton(t(lang, 'posts.announcement.site'), siteUrl('/#check')),
        linkButton(t(lang, 'posts.announcement.demos'), siteUrl('/#examples')),
      ).toJSON(),
    ],
    files: bannerFiles(),
  };
}

export function rulesPost(lang) {
  const lines = t(lang, 'posts.rules.lines')
    .split('|')
    .map((line) => line.trim())
    .filter(Boolean);
  const embed = card({ lang, title: t(lang, 'posts.rules.title') }).setDescription(
    lines.map((line) => `${S.arrow} ${line}`).join('\n'),
  );
  return { content: '', embeds: [plain(embed)], components: [], files: [] };
}

export function helpPost(lang) {
  const embed = card({ lang, title: t(lang, 'posts.help.title'), intro: t(lang, 'posts.help.intro') });
  return {
    content: '',
    embeds: [plain(embed)],
    components: [
      row(primaryButton('help:open', t(lang, 'posts.help.button'))).toJSON(),
      selectRow(
        'help:pick',
        t(lang, 'posts.help.pick'),
        HELP_VALUES.map((value) => ({ label: t(lang, `faq.q${value}`), value })),
      ).toJSON(),
    ],
    files: [],
  };
}

export function showSitePost(lang) {
  const lines = t(lang, 'posts.show.lines')
    .split('|')
    .map((line) => line.trim())
    .filter(Boolean);
  const embed = card({
    lang,
    title: t(lang, 'posts.show.title'),
    intro: t(lang, 'posts.show.intro'),
    fields: [{ name: t(lang, 'posts.show.field'), value: lines.map((line) => `${S.arrow} ${line}`).join('\n') }],
  });
  return {
    content: '',
    embeds: [plain(embed)],
    components: [
      row(
        linkButton(t(lang, 'posts.show.button'), siteUrl('/#check')),
        linkButton(t(lang, 'posts.show.demos'), siteUrl('/#examples')),
      ).toJSON(),
    ],
    files: [],
  };
}

export function pingRolePost(lang) {
  const embed = card({
    lang,
    title: t(lang, 'pingRole.title'),
    intro: t(lang, 'pingRole.intro'),
    fields: [{ name: t(lang, 'common.note'), value: t(lang, 'pingRole.description') }],
  });
  return {
    content: '',
    embeds: [plain(embed)],
    components: [row(quietButton('pingrole:toggle', t(lang, 'pingRole.title'))).toJSON()],
    files: [],
  };
}

export function designPost(lang) {
  const embed = card({ lang, title: t(lang, 'posts.design.title'), intro: t(lang, 'posts.design.intro') });
  return { content: '', embeds: [plain(embed)], components: [], files: [] };
}

export function bugsPost(lang) {
  const embed = card({ lang, title: t(lang, 'posts.bugs.title'), intro: t(lang, 'posts.bugs.intro') });
  return { content: '', embeds: [plain(embed)], components: [], files: [] };
}

// ------------------------------------------------- v1.10.0 the new rooms

// The one button a new room carries, when it needs one. The rest are links.
const CHANNEL_BUTTONS = {
  askAssistant: (lang) => row(primaryButton('support:assistant', t(lang, 'channelCard.askAssistant.button'))),
  ticket: (lang) => row(quietButton('support:human', t(lang, 'channelCard.ticket.button'))),
  faq: (lang) => row(linkButton(t(lang, 'channelCard.faq.button'), siteUrl('/#questions'))),
  demos: (lang) => row(linkButton(t(lang, 'channelCard.demos.button'), siteUrl('/#examples'))),
  styles: (lang) => row(linkButton(t(lang, 'channelCard.styles.button'), siteUrl('/#designs'))),
};

// Every room of the 1.10.0 layout has the same small card: a title, one line,
// three short lines and one button. One builder, thirteen rooms, one design.
export function channelPost(key) {
  return (lang) => {
    const lines = [1, 2, 3].map((n) => t(lang, `channelCard.${key}.l${n}`));
    const embed = card({
      lang,
      title: t(lang, `channelCard.${key}.title`),
      intro: t(lang, `channelCard.${key}.intro`),
      fields: [{ name: t(lang, 'channelCard.field'), value: lines.join('\n') }],
    });
    const builder = CHANNEL_BUTTONS[key];
    return {
      content: '',
      embeds: [plain(embed)],
      components: builder ? [builder(lang).toJSON()] : [],
      files: [],
    };
  };
}

// One builder per pinned card, keyed by the name stored in the server layout.
export const POSTS = {
  welcome: welcomePost,
  announcement: announcementPost,
  rules: rulesPost,
  help: helpPost,
  showSite: showSitePost,
  pingRole: pingRolePost,
  design: designPost,
  bugs: bugsPost,
  // v1.10.0
  changelog: channelPost('changelog'),
  askAssistant: channelPost('askAssistant'),
  ticket: channelPost('ticket'),
  faq: channelPost('faq'),
  uplift: channelPost('uplift'),
  demos: channelPost('demos'),
  styles: channelPost('styles'),
  introduce: channelPost('introduce'),
  offTopic: channelPost('offTopic'),
  reports: channelPost('reports'),
  staffNotes: channelPost('staffNotes'),
  teamChat: channelPost('teamChat'),
};

export function buildPost(key, lang, extra = {}) {
  const build = POSTS[key];
  if (!build) throw new Error(`Unknown post "${key}". Add it in src/ui/posts.js.`);
  return build(lang, extra);
}

// ---------------------------------------------------------------- the menus

export function welcomeAnswer(lang, value) {
  const key = MENU_VALUES.includes(String(value)) ? String(value) : MENU_VALUES[0];
  const urls = {
    about: siteUrl('/'),
    check: siteUrl('/#check'),
    demos: siteUrl('/#examples'),
    talk: config.discordInvite,
  };
  const embed = card({
    lang,
    title: t(lang, `posts.menu.${key}.title`),
    intro: t(lang, `posts.menu.${key}.body`),
  });
  return { embeds: [plain(embed)], components: [row(linkButton(t(lang, `posts.menu.${key}.button`), urls[key])).toJSON()] };
}

export function helpAnswer(lang, value) {
  const key = HELP_VALUES.includes(String(value)) ? String(value) : HELP_VALUES[0];
  const embed = card({
    lang,
    title: t(lang, 'faq.title'),
    intro: t(lang, `faq.q${key}`),
    fields: [{ name: t(lang, 'faq.fieldAnswer'), value: t(lang, `faq.a${key}`) }],
  });
  return { embeds: [plain(embed)], components: [row(linkButton(t(lang, 'links.audit'), siteUrl('/#check'))).toJSON()] };
}
