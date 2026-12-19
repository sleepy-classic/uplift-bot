// Buttons, menus and the confirm step. Every reply uses these builders,
// so nothing is styled inside a command.

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  StringSelectMenuBuilder,
} from 'discord.js';
import { C, S } from './theme.js';
import { confirmCard } from './embeds.js';
import { t } from '../i18n.js';
import { replyAfter } from '../features/network-reply.js';
import { config } from '../config.js';

export function row(...components) {
  return new ActionRowBuilder().addComponents(...components);
}

export function primaryButton(id, label, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(ButtonStyle.Primary).setDisabled(disabled);
}

export function quietButton(id, label, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(ButtonStyle.Secondary).setDisabled(disabled);
}

export function dangerButton(id, label, disabled = false) {
  return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(ButtonStyle.Danger).setDisabled(disabled);
}

export function linkButton(label, url) {
  return new ButtonBuilder().setLabel(String(label).slice(0, 80)).setStyle(ButtonStyle.Link).setURL(url);
}

// v1.26.0: the four site links of a card. Two per row, never more than five
// buttons, and the site's own anchors carry the words.
export const SITE_ANCHORS = { check: '/#check', demo: '/#examples', free: '/#check', code: '/#price' };

export function siteRows(lang, keys = [], { site = config.siteUrl, lead = null } = {}) {
  const links = keys
    .filter((key) => SITE_ANCHORS[key])
    .slice(0, 4)
    .map((key) => linkButton(t(lang, `action.${key}`), `${site}${SITE_ANCHORS[key]}`));
  const all = lead ? [lead, ...links] : links;
  const rows = [];
  for (let index = 0; index < all.length && rows.length < 3; index += 2) {
    rows.push(row(...all.slice(index, index + 2)));
  }
  return rows;
}

export function selectRow(id, placeholder, options, disabled = false) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(id)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setDisabled(disabled)
    .addOptions(
      options.slice(0, 25).map((option) => ({
        label: String(option.label).slice(0, 100),
        value: String(option.value).slice(0, 100),
        description: option.description ? String(option.description).slice(0, 100) : undefined,
      })),
    );
  return row(menu);
}

// Back and next for a paginated card. The target page is in the id. Both stop at the ends.
export function navRow(pageId, page, pages, lang = 'en') {
  const atStart = page <= 0;
  const atEnd = page >= pages - 1;
  return row(
    quietButton(`page:${pageId}:${page - 1}`, `${S.arrow} ${t(lang, 'common.back')}`, atStart),
    quietButton(`page:${pageId}:${page + 1}`, `${t(lang, 'common.next')} ${S.arrow}`, atEnd),
  );
}

// A row for the big panels. Same builders, one name that says where it goes.
export function panelRow(...components) {
  return row(...components);
}

export function disableAll(components = []) {
  return components.map((component) => {
    const json = typeof component?.toJSON === 'function' ? component.toJSON() : component;
    return {
      ...json,
      components: (json.components ?? []).map((child) => ({ ...child, disabled: true })),
    };
  });
}

let tokenCounter = 0;

// Asks first, then returns true. A destructive command only runs on true.
// The question disappears after 30 seconds and nothing happens.
export async function askConfirm(interaction, options = {}) {
  const {
    lang = 'en',
    title: heading,
    body,
    confirmLabel,
    cancelLabel,
    timeoutMs = 30_000,
  } = options;

  const token = `c${(tokenCounter += 1)}-${Date.now().toString(36)}`;
  const yesId = `confirm:${token}`;
  const noId = `cancel:${token}`;
  const yes = confirmLabel ?? t(lang, 'common.confirm');
  const no = cancelLabel ?? t(lang, 'common.cancel');

  const buttons = () => row(dangerButton(yesId, yes, true), quietButton(noId, no, true));

  await replyAfter(interaction, {
    embeds: [confirmCard({ lang, title: heading, body })],
    components: [row(dangerButton(yesId, yes), quietButton(noId, no))],
    flags: MessageFlags.Ephemeral,
  });

  const message = await interaction.fetchReply().catch(() => null);
  const answer = await message
    ?.awaitMessageComponent?.({
      filter: (candidate) =>
        candidate.user?.id === interaction.user.id &&
        (candidate.customId === yesId || candidate.customId === noId),
      time: timeoutMs,
    })
    ?.catch(() => null);

  if (!answer) {
    await interaction
      .editReply({
        embeds: [confirmCard({ lang, title: heading, body: t(lang, 'common.expired'), tone: 'quiet' })],
        components: [buttons()],
      })
      .catch(() => {});
    return false;
  }

  const confirmed = answer.customId === yesId;
  await answer
    .update({
      embeds: [
        confirmCard({
          lang,
          title: heading,
          body: confirmed ? body : `${body}\n\n${t(lang, 'common.cancelled')}`,
          tone: confirmed ? 'calm' : 'quiet',
        }),
      ],
      components: [buttons()],
    })
    .catch(() => {});
  return confirmed;
}

export const BUTTON_STYLES = { primary: ButtonStyle.Primary, quiet: ButtonStyle.Secondary, danger: ButtonStyle.Danger };
export const ACCENT = C.gold;
