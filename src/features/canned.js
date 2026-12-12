// Piece 42: the saved answers, as a menu inside a ticket.
// Staff save an answer once (the three buttons under a reply). Inside a ticket
// they open the menu, pick one, and the bot posts it in the room.
//
// The list and the pick are pure functions, so a test needs no Discord.

import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { page, section, selectMenu } from '../ui/panel.js';

export const CANNED_PICK_ID = 'canned:pick';
// Piece 42: the button on the ticket card opens the menu.
export const CANNED_OPEN_ID = 'canned:open';
export const CANNED_MAX = 25;
export const CANNED_SHOWN = 10;

// The menu choices: newest first, so a new answer is at the top.
export function cannedChoices(items = [], { limit = CANNED_MAX } = {}) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item?.id && item?.question && item?.answer)
    .slice(-Math.max(1, Number(limit) || CANNED_MAX))
    .reverse()
    .map((item) => ({
      label: String(item.question).slice(0, 100),
      value: String(item.id),
      description: String(item.answer).slice(0, 100),
    }));
}

// The card: what the team saved, then the menu.
export function cannedSpec(lang, items = []) {
  const choices = cannedChoices(items);
  const seen = (Array.isArray(items) ? items : []).filter((item) => item?.answer).slice(-CANNED_SHOWN).reverse();
  const lines = seen.map((item) => `${S.dot} ${String(item.question).slice(0, 120)}`).join('\n');
  return {
    lang,
    image: 'commands',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'canned.title'),
        intro: choices.length > 0 ? t(lang, 'canned.intro') : t(lang, 'canned.none'),
        sections: choices.length > 0 ? [section(t(lang, 'canned.list'), lines)] : [],
      }),
    ],
    menus:
      choices.length > 0
        ? [selectMenu(CANNED_PICK_ID, t(lang, 'canned.pick'), choices)]
        : [],
  };
}

// The answer behind one id, or null.
export function cannedAnswer(id, items = []) {
  const key = String(id ?? '');
  if (!key) return null;
  const found = (Array.isArray(items) ? items : []).find((item) => String(item?.id) === key);
  return found && String(found.answer ?? '').trim() ? found : null;
}
