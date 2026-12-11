// /knowledge: read the site again, right now, without a restart (v1.27.0).
// Shows which page came from the live site, which from the copy on disk and
// which from the built-in file, with the size and the time of the last good read.

import { MessageFlags } from 'discord.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { t } from '../i18n.js';
import { card } from '../ui/embeds.js';

const field = (name, value, inline = false) => ({ name, value, inline });
import { loadKnowledge, FETCH_MS, TOTAL_MS } from '../knowledge/live.js';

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
    return interaction.reply({ content: t(lang, 'knowledge.notStaff'), flags: E });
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

export const handlers = { knowledge };
