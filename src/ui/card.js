// v1.29.0: the one card builder of the bot.
// Every message the bot sends is a card from here: an ink panel with a gold
// accent line, gold labels, light body text, gold primary buttons and a small
// footer with the bot name. No emoji, no box characters, no plain text.
//
// A card is a Discord container (components v2), so the dark panel, the thin
// gold line and the small footer come from Discord itself and look the same on
// a phone and on a desktop.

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
import { BANNER_FILE, HEADER_FILE } from './assets.js';
import { C, FOOTER, S, clamp } from './theme.js';

export const CARD_FLAGS = MessageFlags.IsComponentsV2;

// Gold is the normal tone, red only for an error, green only for a pass.
export const TONE = {
  calm: C.gold,
  ok: C.green,
  error: C.red,
  quiet: C.slate,
};

// The pictures a card may carry on top. Drawn once, kept in the repo.
export const PICTURES = {
  header: { file: HEADER_FILE, name: 'header.png', ref: 'attachment://header.png' },
  banner: { file: BANNER_FILE, name: 'banner.png', ref: 'attachment://banner.png' },
};

export function picture(key) {
  return PICTURES[key] ?? null;
}

// ---------------------------------------------------------------- the pieces

export function rule() {
  return new SeparatorBuilder().setDivider(true).setSpacing(1);
}

function text(content) {
  return new TextDisplayBuilder().setContent(String(content));
}

export function heading(value) {
  return `## ${S.mark} ${String(value ?? '').trim()}`.slice(0, 90);
}

export function label(value) {
  return `**${S.arrow} ${String(value ?? '').trim()}**`.slice(0, 90);
}

// One footer line, always with the bot name.
export function footerLine(extra = '') {
  const bits = extra ? `${extra} ${S.dot} ` : '';
  return `-# ${bits}${FOOTER}`;
}

// --------------------------------------------------------------- the buttons

export function goldButton(id, text, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(String(text).slice(0, 80)).setStyle(ButtonStyle.Primary).setDisabled(disabled);
}

export function quietButton(id, text, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(String(text).slice(0, 80)).setStyle(ButtonStyle.Secondary).setDisabled(disabled);
}

export function dangerButton(id, text, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(String(text).slice(0, 80)).setStyle(ButtonStyle.Danger).setDisabled(disabled);
}

export function linkButton(text, url) {
  return new ButtonBuilder().setLabel(String(text).slice(0, 80)).setStyle(ButtonStyle.Link).setURL(url);
}

export function row(...components) {
  return new ActionRowBuilder().addComponents(...components);
}

export function selectRow(id, placeholder, options, disabled = false) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(id)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setDisabled(disabled)
    .addOptions(
      (options ?? []).slice(0, 25).map((option) => ({
        label: String(option.label).slice(0, 100),
        value: String(option.value).slice(0, 100),
        description: option.description ? String(option.description).slice(0, 100) : undefined,
      })),
    );
  return row(menu);
}

// ------------------------------------------------------------------ the card

// One card. `rows` are label plus body sections, `text` is a block of light
// body text, `buttons` and `menus` are action rows, the picture sits on top.
export function card(options = {}) {
  const {
    lang = 'en',
    tone = 'calm',
    ephemeral = false,
    title = '',
    intro = '',
    text: body = '',
    rows = [],
    buttons = [],
    menus = [],
    picture: art = null,
    thumbnail = null,
    extra = '',
  } = options;

  const container = new ContainerBuilder().setAccentColor(TONE[tone] ?? TONE.calm);
  const files = [];

  const shown = art ? picture(art) ?? art : null;
  if (shown && shown.ref) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(shown.ref).setDescription(String(title).slice(0, 90) || 'Uplift'),
      ),
    );
    container.addSeparatorComponents(rule());
    if (shown.file) files.push({ attachment: shown.file, name: shown.name });
  }

  if (title) {
    const head = text(heading(title));
    if (thumbnail) {
      container.addSectionComponents(
        new SectionBuilder().addTextDisplayComponents(head).setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail)),
      );
    } else {
      container.addTextDisplayComponents(head);
    }
  }
  if (intro) container.addTextDisplayComponents(text(`*${String(intro).slice(0, 300)}*`));

  for (const entry of rows) {
    if (!entry || entry.value === undefined || entry.value === null || String(entry.value).trim() === '') continue;
    container.addSeparatorComponents(rule());
    const block = `${label(entry.label ?? '')}\n${clamp(String(entry.value), 1000)}`;
    if (entry.thumbnail) {
      container.addSectionComponents(
        new SectionBuilder().addTextDisplayComponents(text(block)).setThumbnailAccessory(new ThumbnailBuilder().setURL(entry.thumbnail)),
      );
    } else {
      container.addTextDisplayComponents(text(block));
    }
  }

  if (body) {
    container.addSeparatorComponents(rule());
    container.addTextDisplayComponents(text(clamp(String(body), 1800)));
  }

  container.addSeparatorComponents(rule());
  container.addTextDisplayComponents(text(footerLine(extra)));

  for (const action of [...menus, ...buttons].filter(Boolean).slice(0, 5)) container.addActionRowComponents(action);

  const payload = { components: [container], flags: ephemeral ? CARD_FLAGS | MessageFlags.Ephemeral : CARD_FLAGS };
  if (files.length > 0) payload.files = files;
  return payload;
}

// A finished card plus the rows and the private flag of one call.
export function withRows(payload, { components = [], ephemeral = false, files = [] } = {}) {
  const out = { ...payload, components: [...(payload.components ?? [])] };
  const rows = components.filter(Boolean).slice(0, 5);
  if (rows.length > 0) out.components[0] = out.components[0].addActionRowComponents?.(...rows) ?? out.components[0];
  if (ephemeral) out.flags = (out.flags ?? CARD_FLAGS) | MessageFlags.Ephemeral;
  if (files.length > 0) out.files = [...(out.files ?? []), ...files];
  return out;
}

// ------------------------------------------------------------------- sending

function payloadOf(value) {
  return value && value.components ? value : card(value ?? {});
}

export async function sendCard(interaction, value, options = {}) {
  const body = options && Object.keys(options).length > 0 ? withRows(payloadOf(value), options) : payloadOf(value);
  if (interaction.deferred || interaction.replied) return interaction.editReply(body);
  return interaction.reply(body);
}

export async function updateCard(interaction, value, options = {}) {
  const body = options && Object.keys(options).length > 0 ? withRows(payloadOf(value), options) : payloadOf(value);
  return interaction.update(body);
}

export async function editCard(message, value, options = {}) {
  const body = options && Object.keys(options).length > 0 ? withRows(payloadOf(value), options) : payloadOf(value);
  return message.edit(body);
}
