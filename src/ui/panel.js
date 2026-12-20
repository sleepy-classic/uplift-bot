// The big panels: a container with a picture on top, short sections split by
// dividers, buttons at the bottom and the footer on the last page.
// Discord's component layout (containers, sections, galleries) carries the look;
// one page never holds more than a phone screen of text.
//
// v1.12.0: the look is gold on ink glass, read from theme.js. When the client
// cannot send a container, the same page goes out as a clean embed, so a panel
// never fails to send.

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from 'discord.js';
import { BANNER_FILE, ICON_FILE, SUPPORT_FILE, COMMANDS_FILE, SITES_FILE, PROFILE_FILE, HEADER_FILE } from './assets.js';
import { BADGE_FILES } from './chips.js';
import { ACCENT, FOOTER, GLASS, S, clamp, header, panelFooter } from './theme.js';
import { navRow, panelRow } from './components.js';
import { card } from './embeds.js';
import { getPage, registerPage } from './pages.js';
import { logError } from '../logger.js';
import { t } from '../i18n.js';

export const PANEL_FLAGS = MessageFlags.IsComponentsV2;

// Every picture the panels use. Drawn by assets.js, uploaded with the message.
export const PICTURES = {
  banner: { file: BANNER_FILE, name: 'banner.png', ref: 'attachment://banner.png' },
  icon: { file: ICON_FILE, name: 'icon.png', ref: 'attachment://icon.png' },
  support: { file: SUPPORT_FILE, name: 'support.png', ref: 'attachment://support.png' },
  commands: { file: COMMANDS_FILE, name: 'commands.png', ref: 'attachment://commands.png' },
  sites: { file: SITES_FILE, name: 'sites.png', ref: 'attachment://sites.png' },
  profile: { file: PROFILE_FILE, name: 'profile.png', ref: 'attachment://profile.png' },
  // v1.26.0: the one header picture, gold glass on ink, 1200 x 300.
  header: { file: HEADER_FILE, name: 'header.png', ref: 'attachment://header.png' },
  // v1.12.0: the three badge chips, 64 px and under 40 KB each.
  badge1: { file: BADGE_FILES.badge1, name: 'badge1.png', ref: 'attachment://badge1.png' },
  badge2: { file: BADGE_FILES.badge2, name: 'badge2.png', ref: 'attachment://badge2.png' },
  badge3: { file: BADGE_FILES.badge3, name: 'badge3.png', ref: 'attachment://badge3.png' },
};

export function picture(key) {
  return PICTURES[key] ?? null;
}

// One page of a panel. Short on purpose: title, one line, a few sections.
// `picture` on a page beats the panel setting: 'big' is full width, 'small' is a
// square next to the title, 'none' sends no picture on that page.
// `gallery` holds picture keys that sit in one row, like the badge chips.
export function page({ title, intro = '', sections = [], thumbnail = null, picture = null, gallery = null }) {
  return { title, intro, sections, thumbnail, picture, gallery };
}

// A section is a small heading and its lines. Empty lines are dropped.
export function section(label, value) {
  return { label, value };
}

// A row of a choice: what the member reads, and what it means.
export function row(label, value = '') {
  return { label, value };
}

// v1.12.0: the shape of a list or a choice panel: one container, a gold accent,
// a header, one row per entry and a select menu under the rows.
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
  const sections = rows
    .filter((entry) => entry && entry.label)
    .map((entry) => section(entry.label, entry.value ?? ''));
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

function textDisplay(content) {
  return new TextDisplayBuilder().setContent(String(content));
}

function divider() {
  return new SeparatorBuilder().setDivider(true).setSpacing(GLASS.spacing);
}

function gallery(items) {
  return new MediaGalleryBuilder().addItems(
    ...items.map((item) => {
      const builder = new MediaGalleryItemBuilder().setURL(item.ref);
      // An empty description is not allowed, so only a real one is set.
      if (item.description) builder.setDescription(String(item.description).slice(0, 100));
      return builder;
    }),
  );
}

// The pictures one page uses, badge chips first in the order they are drawn.
function galleryPictures(keys = []) {
  // v1.32.0: an item is a local art key or a direct https link.
  return keys
    .map((key) => (/^https:\/\//i.test(String(key ?? '')) ? { ref: String(key) } : picture(key)))
    .filter(Boolean);
}

// Builds the payload of one page. `pageId` makes the arrows work.
// v1.8.0: the picture is a small square next to the title by default, so a panel
// reads as a compact widget. 'big' keeps the full-width picture where it is the point.
export function buildPanelPayload(spec, index, pageId = null) {
  const { lang = 'en', pages = [], image = null, buttons = [], menus = [], thumbnail = null } = spec;
  const current = pages[index] ?? pages[0] ?? page({ title: t(lang, 'common.none') });
  const last = index >= pages.length - 1;
  const art = image ? picture(image) : null;
  const mode = current.picture ?? spec.picture ?? 'small';
  const big = index === 0 && art && mode === 'big';
  const small = index === 0 && art && mode === 'small';
  const chips = galleryPictures(current.gallery ?? []);

  // The container block: a gold accent on ink glass.
  const container = new ContainerBuilder().setAccentColor(ACCENT);

  if (big) {
    container.addMediaGalleryComponents(gallery([{ ref: art.ref, description: current.title ?? '' }]));
    container.addSeparatorComponents(divider());
  }

  const heading = textDisplay(header(current.title));
  if (small) {
    container.addSectionComponents(
      new SectionBuilder().addTextDisplayComponents(heading).setThumbnailAccessory(new ThumbnailBuilder().setURL(art.ref)),
    );
  } else {
    container.addTextDisplayComponents(heading);
  }
  if (current.intro) {
    container.addTextDisplayComponents(textDisplay(`${S.slash} *${String(current.intro).slice(0, 300)}*`));
  }
  if (chips.length > 0) {
    container.addMediaGalleryComponents(gallery(chips.map((chip) => ({ ref: chip.ref }))));
  }

  const sectionMax = Number(spec.sectionMax) > 0 ? Math.min(4000, Number(spec.sectionMax)) : 700;
  for (const entry of current.sections ?? []) {
    if (!entry?.value) continue;
    container.addSeparatorComponents(divider());
    const body = textDisplay(`**${S.arrow} ${String(entry.label ?? '').slice(0, 80)}**\n${String(entry.value).slice(0, sectionMax)}`);
    const shot = entry.thumbnail ?? (index > 0 ? current.thumbnail ?? thumbnail : null);
    if (shot) {
      container.addSectionComponents(
        new SectionBuilder().addTextDisplayComponents(body).setThumbnailAccessory(new ThumbnailBuilder().setURL(shot)),
      );
    } else {
      container.addTextDisplayComponents(body);
    }
  }

  container.addSeparatorComponents(divider());
  const footerText = panelFooter({
    lang,
    extra: spec.footer && spec.footer !== FOOTER ? spec.footer : '',
    page: pages.length > 1 ? index : null,
    pages: pages.length > 1 ? pages.length : null,
  });
  container.addTextDisplayComponents(textDisplay(footerText));

  const rows = [];
  if (pageId && pages.length > 1) rows.push(navRow(pageId, index, pages.length, lang));
  if (pageId && art && spec.togglePicture !== false) {
    const label = mode === 'big' ? t(lang, 'panel.smallPicture') : t(lang, 'panel.bigPicture');
    rows.push(panelRow(actionButton(`picture:${pageId}`, `${S.arrow} ${label}`, ButtonStyle.Secondary)));
  }
  if (menus.length > 0) rows.push(...menus);
  if (spec.pageMenus?.[index]) rows.push(...spec.pageMenus[index]);
  if (current.buttons?.length > 0) rows.push(...current.buttons);
  if (buttons.length > 0) rows.push(...buttons);
  for (const extra of rows.slice(0, 5)) container.addActionRowComponents(extra);

  const payload = { components: [container], flags: PANEL_FLAGS };
  const files = [];
  if (art) files.push({ attachment: art.file, name: art.name });
  for (const chip of chips) files.push({ attachment: chip.file, name: chip.name });
  if (files.length > 0) payload.files = files;
  return payload;
}

// The same page as a clean embed: same colour, same words, same buttons.
// Used when the client cannot send a container block.
export function fallbackPayload(spec, index = 0) {
  const { lang = 'en', pages = [], image = null, buttons = [], menus = [] } = spec;
  const current = pages[index] ?? pages[0] ?? page({ title: t(lang, 'common.none') });
  const art = image ? picture(image) : null;
  const fields = (current.sections ?? [])
    .filter((entry) => entry?.value)
    .slice(0, 10)
    .map((entry) => ({
      name: `${S.arrow} ${String(entry.label ?? '').slice(0, 250)}`,
      value: `${S.line.repeat(8)}\n${clamp(String(entry.value), 1024)}`,
      inline: false,
    }));

  const embed = card({
    lang,
    title: current.intro ? `${current.title} — ${current.intro}` : current.title,
    fields,
    tone: 'calm',
  });
  if (art) embed.setImage(art.ref);
  else if (spec.thumbnail) embed.setThumbnail(spec.thumbnail);

  const rows = [
    ...menus,
    ...(spec.pageMenus?.[index] ?? []),
    ...(current.buttons ?? []),
    ...(buttons ?? []),
  ].slice(0, 5);

  const payload = { embeds: [embed], components: rows };
  if (art) payload.files = [{ attachment: art.file, name: art.name }];
  return payload;
}

function ephemeralFlags(payload, ephemeral) {
  if (!ephemeral) return payload;
  return { ...payload, flags: (payload.flags ?? 0) | MessageFlags.Ephemeral };
}

// Sends a payload in the panel look, and the embed when the client says no.
async function sendPanelPayload(interaction, spec, payload, index, { ephemeral }) {
  const send = async (body) =>
    interaction.deferred || interaction.replied ? interaction.editReply(body) : interaction.reply(body);
  try {
    return await send(ephemeralFlags(payload, ephemeral));
  } catch (error) {
    logError('panel: the container did not send, the embed took over', error);
    const plain = ephemeralFlags(fallbackPayload(spec, index), ephemeral);
    if (interaction.deferred || interaction.replied) return interaction.editReply(plain);
    return interaction.reply(plain);
  }
}

// Replies with page one and remembers the rest for ten minutes.
export async function replyPanel(interaction, spec) {
  const { lang = 'en', pages = [], ephemeral = false } = spec;
  const state = { picture: spec.picture ?? 'small', page: 0 };
  const render = (index) => {
    state.page = index;
    return buildPanelPayload({ ...spec, picture: state.picture }, index, id);
  };
  const id = registerPage({
    kind: 'panel',
    userId: interaction.user.id,
    pages: Math.max(1, pages.length),
    data: { lang, spec, state },
    render,
  });
  const payload = buildPanelPayload({ ...spec, picture: state.picture }, 0, id);
  return sendPanelPayload(interaction, spec, payload, 0, { ephemeral });
}

// Replaces a panel in place, for a select menu or a button. A client without
// container support still gets the embed.
export async function updatePanel(interaction, spec, index = 0) {
  const payload = buildPanelPayload(spec, index, null);
  try {
    return await interaction.update(payload);
  } catch (error) {
    logError('panel: the container did not update, the embed took over', error);
    return interaction.update(fallbackPayload(spec, index));
  }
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
  return panelRow(...buttons);
}

export function backNext(id, page, pages, lang) {
  return navRow(id, page, pages, lang);
}

export function buttonRow(...buttons) {
  return new ActionRowBuilder().addComponents(...buttons);
}

export function selectMenu(id, placeholder, options) {
  return panelRow(
    new StringSelectMenuBuilder()
      .setCustomId(id)
      .setPlaceholder(String(placeholder).slice(0, 150))
      .addOptions(
        options.slice(0, 25).map((option) => ({
          label: String(option.label).slice(0, 100),
          value: String(option.value).slice(0, 100),
          description: option.description ? String(option.description).slice(0, 100) : undefined,
          ...(option.default ? { default: true } : {}),
        })),
      ),
  );
}

export function actionButton(id, label, style = ButtonStyle.Secondary, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(String(label).slice(0, 80)).setStyle(style).setDisabled(disabled);
}
