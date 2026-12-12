// The pinned cards of the server: one card per channel, the answers behind the
// menus. v1.29.0: every post is a card from src/ui/card.js, so there is one look.
// Every word lives in src/i18n; every mark lives in theme.js.

import { BANNER_FILE, ICON_FILE } from './assets.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { card, withRows } from './card.js';
import { linkButton, primaryButton, quietButton, row, selectRow } from './components.js';
import { S } from './theme.js';
// v1.16.0: the welcome panel is built once, in features/welcome.js.
import { welcomePayload } from '../features/welcome.js';

// Local files, uploaded with the message. No external host is needed.
export const BANNER_PATH = BANNER_FILE;
export const ICON_PATH = ICON_FILE;
export const BANNER_REF = 'attachment://banner.png';
export const BANNER_NAME = 'banner.png';

// v1.29.0 shim: the old callers ask for one small header line under the pinned
// card of a room. It is a card now, built by the one builder, never plain text
// and never an embed. `lang` and the room key are all it needs.
export function sectionHeader(lang, key) {
  return card({ lang, title: t(lang, `posts.section.${key}`) });
}

// The two texts the owner wrote. They go into the card, word for word.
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

function siteUrl(hash = '') {
  return `${config.siteUrl}${hash}`;
}

// One card, the banner on top, its buttons under the text.
function post(options, { buttons = [], menus = [], files = [] } = {}) {
  return withRows(card(options), { components: [...menus, ...buttons], files });
}

// ---------------------------------------------------------------- the cards

// v1.16.0: the plain welcome text became the gold welcome panel, the same one a
// new member gets by DM. The old card is edited in place, never posted beside it.
export function welcomePost(lang, extra = {}) {
  return welcomePayload(lang, {
    guildName: extra?.guildName ?? 'Uplift',
    askUrl: extra?.askUrl ?? null,
  });
}

export function announcementPost(lang) {
  return post(
    { lang, title: t(lang, 'posts.announcement.title'), picture: 'banner', text: ANNOUNCEMENT_TEXT },
    {
      buttons: [
        row(
          linkButton(t(lang, 'posts.announcement.site'), siteUrl('/#check')),
          linkButton(t(lang, 'posts.announcement.demos'), siteUrl('/#examples')),
        ),
      ],
    },
  );
}

export function rulesPost(lang) {
  const lines = t(lang, 'posts.rules.lines')
    .split('|')
    .map((line) => line.trim())
    .filter(Boolean);
  return card({
    lang,
    title: t(lang, 'posts.rules.title'),
    text: lines.map((line) => `${S.arrow} ${line}`).join('\n'),
  });
}

export function helpPost(lang) {
  return post(
    { lang, title: t(lang, 'posts.help.title'), intro: t(lang, 'posts.help.intro') },
    {
      buttons: [row(primaryButton('help:open', t(lang, 'posts.help.button')))],
      menus: [
        selectRow(
          'help:pick',
          t(lang, 'posts.help.pick'),
          HELP_VALUES.map((value) => ({ label: t(lang, `faq.q${value}`), value })),
        ),
      ],
    },
  );
}

export function showSitePost(lang) {
  const lines = t(lang, 'posts.show.lines')
    .split('|')
    .map((line) => line.trim())
    .filter(Boolean);
  return post(
    {
      lang,
      title: t(lang, 'posts.show.title'),
      intro: t(lang, 'posts.show.intro'),
      text: lines.map((line) => `${S.arrow} ${line}`).join('\n'),
    },
    {
      buttons: [
        row(
          linkButton(t(lang, 'posts.show.button'), siteUrl('/#check')),
          linkButton(t(lang, 'posts.show.demos'), siteUrl('/#examples')),
        ),
      ],
    },
  );
}

export function pingRolePost(lang) {
  return post(
    {
      lang,
      title: t(lang, 'pingRole.title'),
      intro: t(lang, 'pingRole.intro'),
      text: t(lang, 'pingRole.description'),
    },
    { buttons: [row(quietButton('pingrole:toggle', t(lang, 'pingRole.title')))] },
  );
}

export function designPost(lang) {
  return card({ lang, title: t(lang, 'posts.design.title'), intro: t(lang, 'posts.design.intro') });
}

export function bugsPost(lang) {
  return card({ lang, title: t(lang, 'posts.bugs.title'), intro: t(lang, 'posts.bugs.intro') });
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
    const builder = CHANNEL_BUTTONS[key];
    return post(
      { lang, title: t(lang, `channelCard.${key}.title`), intro: t(lang, `channelCard.${key}.intro`), text: lines.join('\n') },
      { buttons: builder ? [builder(lang)] : [] },
    );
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
  return post(
    { lang, title: t(lang, `posts.menu.${key}.title`), intro: t(lang, `posts.menu.${key}.body`) },
    { buttons: [row(linkButton(t(lang, `posts.menu.${key}.button`), urls[key]))] },
  );
}

export function helpAnswer(lang, value) {
  const key = HELP_VALUES.includes(String(value)) ? String(value) : HELP_VALUES[0];
  return post(
    {
      lang,
      title: t(lang, 'faq.title'),
      intro: t(lang, `faq.q${key}`),
      text: t(lang, `faq.a${key}`),
    },
    { buttons: [row(linkButton(t(lang, 'links.audit'), siteUrl('/#check')))] },
  );
}
