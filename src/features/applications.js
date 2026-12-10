// Staff applications: a modal posts a tidy card to #applications, two buttons
// decide it, and the person gets a DM either way. One application per 24 hours.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { findChannel } from '../setup.js';
import { logAction } from './log.js';
import { errorCard, okCard } from '../ui/embeds.js';
import { S, mono } from '../ui/theme.js';
import { buildPanelPayload, buttonRow, page, replyPanel, section } from '../ui/panel.js';
import { quietButton, dangerButton } from '../ui/components.js';

export const APPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function applySpec(lang, record) {
  const status = record.status ?? 'open';
  return {
    lang,
    image: 'profile',
    footer: `${S.dot} ${t(lang, 'apply.footer')}`,
    pages: [
      page({
        title: t(lang, 'apply.title'),
        intro: t(lang, 'apply.intro', { user: `<@${record.userId}>` }),
        sections: [
          section(t(lang, 'apply.fieldName'), String(record.name ?? '').slice(0, 300)),
          section(t(lang, 'apply.fieldExperience'), String(record.experience ?? '').slice(0, 700)),
          section(t(lang, 'apply.fieldWhy'), String(record.why ?? '').slice(0, 700)),
          section(t(lang, 'apply.fieldLink'), String(record.link || t(lang, 'common.none')).slice(0, 200)),
          section(t(lang, 'apply.fieldStatus'), `${mono(`#${String(record.id).padStart(2, '0')}`)} ${S.dot} ${t(lang, `apply.status.${status}`)}`),
        ],
      }),
    ],
    buttons:
      status === 'open'
        ? [
            buttonRow(
              quietButton(`apply:accept:${record.id}`, t(lang, 'apply.accept')),
              dangerButton(`apply:decline:${record.id}`, t(lang, 'apply.decline')),
            ),
          ]
        : [],
  };
}

// Posts the card. Returns the record, or a reason why it did not work.
export async function submitApplication(guild, store, lang, { user, form }) {
  const last = store.lastApplication(guild.id, user.id);
  if (last && Date.now() - last < APPLY_WINDOW_MS) {
    return { ok: false, reason: 'waiting', leftMs: APPLY_WINDOW_MS - (Date.now() - last) };
  }

  const channel = await findChannel(guild, 'applications');
  if (!channel?.send) return { ok: false, reason: 'noChannel' };

  const record = store.addApplication(guild.id, {
    userId: user.id,
    name: form.name,
    experience: form.experience,
    why: form.why,
    link: form.link,
  });

  try {
    const message = await channel.send(buildPanelPayload(applySpec(lang, record), 0, null));
    record.messageId = message.id;
    store.save();
  } catch (error) {
    return { ok: false, reason: 'post', error };
  }

  return { ok: true, record };
}

// Accept or decline. The card is updated, the log gets a line, the person gets a DM.
export async function decideApplication(client, store, lang, { guildId, id, choice, moderator, message = null }) {
  const guild = client.guilds.cache.get(guildId) ?? (await client.guilds.fetch(guildId).catch(() => null));
  if (!guild) return { ok: false, reason: 'noGuild' };

  const record = store.application(guildId, id);
  if (!record) return { ok: false, reason: 'missing' };
  if (record.status !== 'open') return { ok: false, reason: 'done' };

  const status = choice === 'accept' ? 'accepted' : 'declined';
  store.decideApplication(guildId, id, { status, by: moderator.id });

  if (message) {
    await message.edit(buildPanelPayload(applySpec(lang, record), 0, null)).catch(() => {});
  }

  const member = await guild.members.fetch(record.userId).catch(() => null);
  let dm = true;
  try {
    if (!member) throw new Error('member gone');
    await member.send({
      embeds: [
        choice === 'accept'
          ? okCard(lang, t(lang, 'apply.title'), t(lang, 'apply.dmAccepted', { guild: guild.name }))
          : errorCard(lang, t(lang, 'apply.dmDeclined', { guild: guild.name })),
      ],
    });
  } catch {
    dm = false;
  }

  await logAction(
    guild,
    {
      tone: choice === 'accept' ? 'ok' : 'quiet',
      title: t(lang, `apply.log.${status}`),
      fields: [
        { name: t(lang, 'log.target'), value: `<@${record.userId}> (${record.userId})` },
        { name: t(lang, 'log.moderator'), value: `${moderator.tag ?? moderator.username ?? moderator.id} (${moderator.id})` },
        { name: t(lang, 'apply.fieldName'), value: String(record.name).slice(0, 200) },
      ],
    },
    lang,
  );

  return { ok: true, record, dm, member };
}

export async function denyApply(interaction, lang, key, extra = {}) {
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    ephemeral: true,
    pages: [page({ title: t(lang, 'apply.title'), intro: t(lang, `apply.${key}`, extra), sections: [] })],
  });
}

export const APPLY_FLAGS = MessageFlags.Ephemeral;
