// The big panels: a card from the one builder, with a row of buttons underneath.
// v1.29.0: every panel is rendered by src/ui/card.js. There is no second look
// and no embed fallback any more: one card, one design.
//
// A panel is a short stack of pages: a title, one line, a few sections, the
// buttons and the footer. The paging lives in pages.js, the look in card.js.

import { ButtonBuilder, ButtonStyle } from 'discord.js';
import {
  BANNER_FILE,
  ICON_FILE,
  SUPPORT_FILE,
  COMMANDS_FILE,
  SITES_FILE,
  PROFILE_FILE,
  HEADER_FILE,
} from './assets.js';
import { BADGE_FILES } from './chips.js';
import { CARD_FLAGS, card, quietButton, row, selectRow, sendCard, updateCard } from './card.js';
import { S } from './theme.js';
import { getPage, registerPage } from './pages.js';
import { t } from '../i18n.js';


export const PANEL_FLAGS = CARD_FLAGS;

// Every picture the panels use. Drawn by assets.js, uploaded with the message.
export const PICTURES = {
  banner: { file: BANNER_FILE, name: 'banner.png', ref: 'attachment://banner.png' },
  icon: { file: ICON_FILE, name: 'icon.png', ref: 'attachment://icon.png' },
  support: { file: SUPPORT_FILE, name: 'support.png', ref: 'attachment://support.png' },
  commands: { file: COMMANDS_FILE, name: 'commands.png', ref: 'attachment://commands.png' },
  sites: { file: SITES_FILE, name: 'sites.png', ref: 'attachment://sites.png' },
  profile: { file: PROFILE_FILE, name: 'profile.png', ref: 'attachment://profile.png' },
  header: { file: HEADER_FILE, name: 'header.png', ref: 'attachment://header.png' },
  badge1: { file: BADGE_FILES.badge1, name: 'badge1.png', ref: 'attachment://badge1.png' },
  badge2: { file: BADGE_FILES.badge2, name: 'badge2.png', ref: 'attachment://badge2.png' },
  badge3: { file: BADGE_FILES.badge3, name: 'badge3.png', ref: 'attachment://badge3.png' },
};

export function picture(key) {
  return PICTURES[key] ?? null;
}

// One page of a panel. Short on purpose: title, one line, a few sections.
export function page({ title, intro = '', sections = [], thumbnail = null, picture = null, gallery = null }) {
  return { title, intro, sections, thumbnail, picture, gallery };
}

// A section is a small heading and its lines. Empty lines are dropped.
export function section(label, value) {
  return { label, value };
}

// A row of a choice: what the member reads, and what it means.
export function rowOf(label, value = '') {
  return { label, value };
}

export { rowOf as rowEntry };
// v1.29.0: the old name stays, so every caller keeps one import.
export { rowOf as row };

// The shape of a list or a choice panel: one card, a title, one row per entry
// and a select menu under the rows.
export function choicePanel({
  lang = 'en',
  title,
  intro = '',
  rows = [],
  select = null,
  buttons = [],
  picture: art = null,
  gallery = null,
  footer = null,
  ephemeral = false,
  thumbnail = null,
}) {
  const sections = rows.filter((entry) => entry && entry.label).map((entry) => section(entry.label, entry.value ?? ''));
  return {
    lang,
    image: art,
    thumbnail,
    ephemeral,
    footer,
    pages: [page({ title, intro, sections, gallery, thumbnail })],
    menus: select ? [select] : [],
    buttons,
  };
}

// The page arrows: back and next, both stopping at the ends.
function navRow(pageId, index, pages, lang) {
  return row(
    quietButton(`page:${pageId}:${index - 1}`, `${S.arrow} ${t(lang, 'common.back')}`, index <= 0),
    quietButton(`page:${pageId}:${index + 1}`, `${t(lang, 'common.next')} ${S.arrow}`, index >= pages - 1),
  );
}

// Builds the payload of one page. `pageId` makes the arrows work.
// 'big' puts the picture on top, 'small' keeps it as a thumbnail beside the title.
export function buildPanelPayload(spec, index, pageId = null) {
  const { lang = 'en', pages = [], image = null, buttons = [], menus = [], thumbnail = null } = spec;
  const current = pages[index] ?? pages[0] ?? page({ title: t(lang, 'common.none') });
  const last = index >= pages.length - 1;
  const art = image ? picture(image) : null;
  const mode = current.picture ?? spec.picture ?? 'small';

  const rows = (current.sections ?? [])
    .filter((entry) => entry?.value)
    .map((entry) => ({ label: entry.label, value: entry.value }));

  // The badge chips sit in one line of pictures under the text.
  const chips = (current.gallery ?? []).map(picture).filter(Boolean);
  const chipLine = chips.map((chip) => `![](${chip.ref})`).join(' ');

  const actions = [];
  if (pageId && pages.length > 1) actions.push(navRow(pageId, index, pages.length, lang));
  if (pageId && art && spec.togglePicture !== false) {
    const label = mode === 'big' ? t(lang, 'panel.smallPicture') : t(lang, 'panel.bigPicture');
    actions.push(row(actionButton(`picture:${pageId}`, `${S.arrow} ${label}`, ButtonStyle.Secondary)));
  }
  actions.push(...menus, ...(spec.pageMenus?.[index] ?? []), ...(current.buttons ?? []), ...(buttons ?? []));

  const payload = card({
    lang,
    ephemeral: Boolean(spec.ephemeral),
    title: current.title ?? '',
    intro: current.intro ?? '',
    text: chipLine,
    rows,
    picture: mode === 'big' ? art : null,
    thumbnail: mode === 'small' ? (current.thumbnail ?? art?.ref ?? thumbnail) : (current.thumbnail ?? null),
    buttons: actions,
    extra: spec.footer && spec.footer !== t(lang, 'common.none') && last ? String(spec.footer) : '',
  });

  // v1.29.0: a small picture is a thumbnail that points at the upload, so the
  // file must travel with the card. Without it Discord refuses the card.
  if (art && !(payload.files ?? []).some((file) => file.name === art.name)) {
    payload.files = [...(payload.files ?? []), { attachment: art.file, name: art.name }];
  }
  if (chips.length > 0) {
    payload.files = [...(payload.files ?? []), ...chips.map((chip) => ({ attachment: chip.file, name: chip.name }))];
  }
  return payload;
}

// v1.29.0: one design only. The old embed that used to take over is gone, so
// this name simply builds the same card.
export function fallbackPayload(spec, index = 0) {
  return buildPanelPayload(spec, index, null);
}

// Replies with page one and remembers the rest for ten minutes.
export async function replyPanel(interaction, spec) {
  const { pages = [], ephemeral = false } = spec;
  const state = { picture: spec.picture ?? 'small', page: 0 };
  let id = null;
  const render = (index) => {
    state.page = index;
    return buildPanelPayload({ ...spec, picture: state.picture }, index, id);
  };
  id = registerPage({
    kind: 'panel',
    userId: interaction.user.id,
    pages: Math.max(1, pages.length),
    data: { lang: spec.lang ?? 'en', spec, state },
    render,
  });
  return sendCard(interaction, buildPanelPayload({ ...spec, picture: state.picture }, 0, id), { ephemeral });
}

// Replaces a panel in place, for a select menu or a button.
export async function updatePanel(interaction, spec, index = 0) {
  return updateCard(interaction, buildPanelPayload(spec, index, null));
}

// Flips one panel between the small and the big picture. Returns the new payload.
export function togglePicture(pageId) {
  const entry = getPage(pageId);
  const state = entry?.data?.state;
  if (!entry || entry.kind !== 'panel' || !state) return null;
  state.picture = state.picture === 'big' ? 'small' : 'big';
  const index = Math.min(Math.max(0, Number(state.page ?? 0)), entry.pages - 1);
  return entry.render(index);
}

// Small helpers for the buttons inside a panel.
export function actionRow(...buttons) {
  return row(...buttons);
}

export function backNext(id, page, pages, lang) {
  return navRow(id, page, pages, lang);
}

export function buttonRow(...buttons) {
  return row(...buttons);
}

export function selectMenu(id, placeholder, options) {
  return selectRow(id, placeholder, options);
}

export function actionButton(id, label, style = ButtonStyle.Secondary, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(String(label).slice(0, 80)).setStyle(style).setDisabled(disabled);
}
