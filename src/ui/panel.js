// The big panels: a container with a picture on top, short sections split by
// dividers, buttons at the bottom and the footer on the last page.
// Discord's component layout (containers, sections, galleries) carries the look;
// one page never holds more than a phone screen of text.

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
import { BANNER_FILE, ICON_FILE, SUPPORT_FILE, COMMANDS_FILE, SITES_FILE, PROFILE_FILE } from './assets.js';
import { FOOTER, S } from './theme.js';
import { navRow, panelRow } from './components.js';
import { getPage, registerPage } from './pages.js';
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
};

export function picture(key) {
  return PICTURES[key] ?? null;
}

// One page of a panel. Short on purpose: title, one line, a few sections.
// `picture` on a page beats the panel setting: 'big' is full width, 'small' is a
// square next to the title, 'none' sends no picture on that page.
export function page({ title, intro = '', sections = [], thumbnail = null, picture = null }) {
  return { title, intro, sections, thumbnail, picture };
}

// A section is a small heading and its lines. Empty lines are dropped.
export function section(label, value) {
  return { label, value };
}

function textDisplay(content) {
  return new TextDisplayBuilder().setContent(String(content));
}

function divider() {
  return new SeparatorBuilder().setDivider(true).setSpacing(1);
}

function gallery(ref, description = '') {
  return new MediaGalleryBuilder().addItems(
    new MediaGalleryItemBuilder().setURL(ref).setDescription(String(description).slice(0, 100)),
  );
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

  const container = new ContainerBuilder().setAccentColor(0xc08a2e);

  if (big) {
    container.addMediaGalleryComponents(gallery(art.ref, current.title ?? ''));
    container.addSeparatorComponents(divider());
  }

  const heading = textDisplay(`## ${S.mark} ${String(current.title ?? '').slice(0, 120)}`);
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

  for (const entry of current.sections ?? []) {
    if (!entry?.value) continue;
    container.addSeparatorComponents(divider());
    const body = textDisplay(`**${S.arrow} ${String(entry.label ?? '').slice(0, 80)}**\n${String(entry.value).slice(0, 700)}`);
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
  const footerText = last
    ? `${S.dot} ${String(spec.footer ?? FOOTER)} ${S.dot} ${t(lang, 'panel.page', { page: index + 1, pages: pages.length })}`
    : `${S.dot} ${t(lang, 'panel.page', { page: index + 1, pages: pages.length })}`;
  container.addTextDisplayComponents(textDisplay(`-# ${footerText}`));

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
  if (art) payload.files = [{ attachment: art.file, name: art.name }];
  return payload;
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
  const options = { ...payload };
  if (ephemeral) options.flags = PANEL_FLAGS | MessageFlags.Ephemeral;
  if (interaction.deferred || interaction.replied) return interaction.editReply(options);
  return interaction.reply(options);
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
        })),
      ),
  );
}

export function actionButton(id, label, style = ButtonStyle.Secondary, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(String(label).slice(0, 80)).setStyle(style).setDisabled(disabled);
}
