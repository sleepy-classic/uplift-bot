// /knowledge: read the site again, right now, without a restart (v1.27.0).
// Shows which page came from the live site, which from the copy on disk and
// which from the built-in file, with the size and the time of the last good read.

import { MessageFlags } from 'discord.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { t } from '../i18n.js';
import { card, errorCard } from '../ui/embeds.js';

const field = (name, value, inline = false) => ({ name, value, inline });
import { loadKnowledge, FETCH_MS, TOTAL_MS, readDesignLibrary } from '../knowledge/live.js';
// Piece 42: /kb searches the same pages, plus the command list.
import { mergeExtra, quoteOf, searchKnowledge, titleOf } from '../knowledge/search.js';
import { commandKnowledge } from '../knowledge/commands.js';
import { payloads } from './definitions.js';
import { linkButton } from '../ui/components.js';
import { S } from '../ui/theme.js';
import { buttonRow, page, replyPanel, section } from '../ui/panel.js';

const E = MessageFlags.Ephemeral;
const SOURCE_KEY = { live: 'knowledge.live', cached: 'knowledge.cached', builtin: 'knowledge.builtin' };

export function sizeWords(bytes) {
  const number = Number(bytes ?? 0);
  if (number >= 1024) return `${(number / 1024).toFixed(1)} KB`;
  return `${number} B`;
}

export function stampOf(at) {
  if (!at) return '—';
  return `<t:${Math.floor(Number(at) / 1000)}:R>`;
}

// One line per page: its name, where it came from, its size.
export function reportLines(lang, report = []) {
  return report
    .map((entry) => {
      const source = t(lang, SOURCE_KEY[entry.source] ?? 'knowledge.builtin');
      return `\`${String(entry.id).padEnd(9).slice(0, 9)}\` ${source} ${sizeWords(entry.size)}`;
    })
    .join('\n')
    .slice(0, 3900);
}

export function knowledgeCard(lang, summary) {
  const live = summary.report.filter((entry) => entry.source === 'live').length;
  const cached = summary.report.filter((entry) => entry.source === 'cached').length;
  const builtin = summary.report.filter((entry) => entry.source === 'builtin').length;
  const failed = (summary.failed ?? []).slice(0, 5).join(', ');
  const nothing = t(lang, 'knowledge.none');
  return card({
    lang,
    title: t(lang, 'knowledge.title'),
    intro: t(lang, 'knowledge.intro'),
    tone: live > 0 ? 'ok' : 'calm',
    fields: [
      field(
        t(lang, 'knowledge.counts'),
        t(lang, 'knowledge.countsLine', { live, cached, builtin: Math.max(0, builtin) }),
      ),
      field(t(lang, 'knowledge.lastGood'), stampOf(summary.at)),
      field(t(lang, 'knowledge.page'), reportLines(lang, summary.report)),
      field(t(lang, 'knowledge.failed'), failed || nothing),
    ],
  });
}

async function knowledge(interaction, { lang }) {
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'knowledge.notStaff'))], flags: E });
  }
  // The card comes after the read: two requests in a row, so defer when we can.
  if (typeof interaction.deferReply === 'function' && !interaction.deferred && !interaction.replied) {
    try {
      await interaction.deferReply({ flags: E });
    } catch {
      // A test double has no deferReply. It replies below.
    }
  }
  const summary = await loadKnowledge({
    site: config.siteUrl,
    dir: config.dataDir,
    perPageMs: FETCH_MS,
    totalMs: TOTAL_MS,
  });
  const payload = { embeds: [knowledgeCard(lang, summary)], flags: E };
  if (typeof interaction.editReply === 'function' && interaction.deferred) return interaction.editReply(payload);
  return interaction.reply(payload);
}

// ------------------------------------------------------------------- piece 42

// The design library on disk and one page per command, on top of the site pages.
// The merge is safe to repeat: a page keeps its id and takes the newer words.
export function ensureKnowledge() {
  const docs = readDesignLibrary();
  if (docs) mergeExtra([docs], { source: 'docs' });
  mergeExtra(commandKnowledge([...payloads.values()]), { source: 'commands' });
  return true;
}

// A page may carry a path like /#designs. A button needs the full link.
export function absoluteUrl(url, site = config.siteUrl) {
  const text = String(url ?? '').trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text)) return text;
  return `${String(site).replace(/\/+$/, '')}${text.startsWith('/') ? '' : '/'}${text}`;
}

function sourceKey(entry) {
  if (entry?.source === 'docs') return 'kb.source.docs';
  if (entry?.source === 'commands') return 'kb.source.commands';
  return 'kb.source.site';
}

// One section per match, with the page title, the quote and the link.
export function kbSections(lang, matches = []) {
  return matches.map(({ entry }) =>
    section(
      `${S.arrow} ${titleOf(entry, lang).slice(0, 60)}`,
      `${quoteOf(entry, lang).slice(0, 240)}\n-# ${t(lang, sourceKey(entry))}${entry.url ? ` ${S.dot} ${absoluteUrl(entry.url)}` : ''}`,
    ),
  );
}

export function kbSpec(lang, words, matches = []) {
  const links = matches
    .filter(({ entry }) => entry?.url)
    .slice(0, 3)
    .map(({ entry }) => linkButton(titleOf(entry, lang).slice(0, 30), absoluteUrl(entry.url)));
  return {
    lang,
    image: 'commands',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'kb.title'),
        intro: matches.length > 0 ? t(lang, 'kb.found', { count: matches.length, words: String(words).slice(0, 60) }) : t(lang, 'kb.none'),
        sections: matches.length > 0 ? kbSections(lang, matches) : [section(t(lang, 'common.note'), t(lang, 'kb.hint'))],
      }),
    ],
    buttons: links.length > 0 ? [buttonRow(...links)] : [],
  };
}

async function kb(interaction, { lang }) {
  const words = String(interaction.options?.getString?.('words') ?? '').trim();
  ensureKnowledge();
  const matches = words ? searchKnowledge(words, { limit: 3 }) : [];
  return replyPanel(interaction, kbSpec(lang, words, matches));
}

export const handlers = { knowledge, kb };
