// Lists that need more than one screen: split into pages, remember the render
// function for ten minutes, and answer the page buttons.
// The target page is in the button id (page:<id>:<index>), so nothing is guessed.

import { randomBytes } from 'node:crypto';
import { MessageFlags } from 'discord.js';
import { navRow } from './components.js';
import { errorCard } from './embeds.js';
import { t } from '../i18n.js';

const TTL_MS = 10 * 60 * 1000;
const registry = new Map();

export function registerPage({ render, userId, pages = 1, kind = 'list', data = null }) {
  const id = randomBytes(4).toString('hex');
  registry.set(id, {
    render,
    userId: String(userId ?? ''),
    pages: Math.max(1, Number(pages) || 1),
    kind,
    data,
    at: Date.now(),
  });
  return id;
}

export function getPage(id) {
  const entry = registry.get(String(id));
  if (!entry) return null;
  if (Date.now() - entry.at > TTL_MS) {
    registry.delete(String(id));
    return null;
  }
  return entry;
}

export function dropPage(id) {
  registry.delete(String(id));
}

export function sweepPages() {
  const now = Date.now();
  for (const [id, entry] of registry) {
    if (now - entry.at > TTL_MS) registry.delete(id);
  }
}

export function pageCount(total, perPage) {
  const size = Math.max(1, Number(perPage) || 1);
  return Math.max(1, Math.ceil(Number(total) / size));
}

export function paginate(items, perPage) {
  const list = Array.isArray(items) ? items : [];
  const size = Math.max(1, Number(perPage) || 1);
  if (list.length === 0) return [[]];
  const pages = [];
  for (let index = 0; index < list.length; index += size) pages.push(list.slice(index, index + size));
  return pages;
}

// Replies with page one and the nav row. `renderPage(chunk, pageIndex, pages)` returns an embed.
export async function pagedReply(interaction, options) {
  const { items, perPage, renderPage, userId, lang = 'en', ephemeral = false } = options;
  const pages = paginate(items, perPage);
  const id = registerPage({
    render: (page) => renderPage(pages[page] ?? [], page, pages.length),
    userId,
    pages: pages.length,
    data: { lang },
  });
  return interaction.reply({
    embeds: [renderPage(pages[0], 0, pages.length)],
    components: pages.length > 1 ? [navRow(id, 0, pages.length, lang)] : [],
    flags: ephemeral ? MessageFlags.Ephemeral : undefined,
  });
}

// Answers a page button. Returns true when the button belonged to a page.
export async function handlePageButton(interaction) {
  const [, id, rawPage] = String(interaction.customId).split(':');
  const entry = getPage(id);
  const lang = entry?.data?.lang ?? 'en';
  if (!entry) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.expired'))], flags: MessageFlags.Ephemeral });
    return true;
  }
  if (entry.userId && entry.userId !== interaction.user.id) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.notYours'))], flags: MessageFlags.Ephemeral });
    return true;
  }

  const page = Math.max(0, Math.min(entry.pages - 1, Number(rawPage) || 0));
  if (entry.kind === 'panel') {
    const payload = await entry.render(page);
    await interaction.update(payload);
    return true;
  }
  const embed = entry.render(page);
  const payload = typeof embed?.toJSON === 'function' ? embed.toJSON() : embed;
  await interaction.update({
    embeds: [payload],
    components: entry.pages > 1 ? [navRow(id, page, entry.pages, lang)] : [],
  });
  return true;
}
