// v1.20.0: the two buttons of the room check card.
//
// "Full audit" runs the same checks again and shows all ten in the thread.
// "Remove" deletes the thread, but only for the member who posted the link or
// for staff.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { scoreSite } from '../score.js';
import { card, verdict } from '../ui/embeds.js';
import { S, meter, mono } from '../ui/theme.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';
import { isStaff } from '../guards.js';
import { logError } from '../logger.js';
import { hostOf, roomFailSpec } from './room-cards.js';

// The links of the cards that are still open, for the audit button.
const links = new Map();
const LINK_MS = 30 * 60 * 1000;

export function rememberLink(id, url) {
  links.set(String(id), { url, at: Date.now() });
  return id;
}

export function linkOf(id) {
  const entry = links.get(String(id));
  if (!entry || Date.now() - entry.at > LINK_MS) return '';
  return entry.url;
}

export function resetLinks() {
  links.clear();
}

// Only the requester and staff may remove the thread.
export function mayRemove({ interaction, ownerId = '' } = {}) {
  const userId = String(interaction?.user?.id ?? '');
  if (userId && userId === String(ownerId)) return true;
  return isStaff(interaction?.member);
}

// v1.30.0: one card, never a plain line.
function line(interaction, text, lang = 'en') {
  const payload = { embeds: [card({ lang, title: t(lang, 'common.note'), fields: [{ name: t(lang, 'common.detail'), value: String(text) }] })], flags: MessageFlags.Ephemeral };
  if (interaction.replied || interaction.deferred) return interaction.followUp(payload);
  return interaction.reply(payload);
}

export async function handleRemove(interaction, { lang = 'en' } = {}) {
  const ownerId = String(interaction.customId ?? '').split(':')[2] ?? '';
  if (!mayRemove({ interaction, ownerId })) return line(interaction, t(lang, 'room.onlyOwner'), lang);
  const thread = interaction.channel;
  if (thread?.delete) await thread.delete().catch(() => {});
  return { ok: true, removed: true };
}

// The Full audit button: the same checks, all ten, in the same thread.
export async function handleAudit(interaction, { lang = 'en', score = scoreSite } = {}) {
  const id = String(interaction.customId ?? '').split(':')[2] ?? '';
  const url = linkOf(id) || '';
  await interaction.deferReply?.().catch?.(() => {});
  const result = url
    ? await Promise.resolve()
        .then(() => score.call(null, url))
        .catch((error) => (logError('room audit', error), { error: 'fetch' }))
    : { error: 'badUrl' };
  if (!url || result.error) return interaction.editReply?.(buildPanelPayload(roomFailSpec(lang, result), 0, null));

  const rows = (result.results ?? []).map(
    (entry) => `${entry.pass ? S.tick : S.cross} ${mono(String(entry.weight).padStart(2, ' '))} ${t(lang, `check.${entry.key}`)}`,
  );
  const half = Math.ceil(rows.length / 2);
  const spec = {
    lang,
    image: 'sites',
    pages: [
      page({
        title: t(lang, 'audit.title'),
        intro: t(lang, 'audit.intro', { host: hostOf(result.finalUrl ?? result.url) }),
        sections: [
          section(t(lang, 'audit.fieldScore'), `${meter(result.score)}\n${verdict(lang, result.score)}`),
          section(t(lang, 'audit.fieldChecks'), rows.slice(0, half).join('\n')),
          section(t(lang, 'audit.fieldNext'), rows.slice(half).join('\n') || t(lang, 'audit.nextLine')),
        ],
      }),
    ],
  };
  return interaction.editReply?.(buildPanelPayload(spec, 0, null));
}
