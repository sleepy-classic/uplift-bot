// /giveaway: start, end and reroll. Entries come from one button, one per member.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { deferFirst, failureLine, nextStep } from '../features/network-reply.js';
import { isStaff, permName } from '../guards.js';
import { failureLang, failureSpec } from '../features/failure.js';
import { endGiveaway, giveawaySpec } from '../features/giveaways.js';
import { logError } from '../logger.js';
import { buildPanelPayload, page, replyPanel } from '../ui/panel.js';
import { mono } from '../ui/theme.js';

const E = MessageFlags.Ephemeral;

function timers(client, store, lang) {
  // One timer per running giveaway. A restart rebuilds them from the store.
  const set = client.__giveawayTimers ?? new Map();
  client.__giveawayTimers = set;
  return {
    arm(record) {
      const left = Math.max(0, Number(record.endsAt ?? 0) - Date.now());
      if (set.has(record.id)) clearTimeout(set.get(record.id));
      const handle = setTimeout(async () => {
        set.delete(record.id);
        const fresh = store.giveaway(record.guildId, record.id);
        if (fresh && !fresh.ended) await endGiveaway(client, store, lang, fresh).catch((error) => logError('giveaway timer', error));
      }, left);
      handle.unref?.();
      set.set(record.id, handle);
    },
  };
}

// Called on start: running giveaways from the last run get their timer again.
export function resumeGiveaways(client, store, lang) {
  const helper = timers(client, store, lang);
  for (const guild of client.guilds.cache.values()) {
    for (const record of store.giveaways(guild.id)) {
      if (!record.ended && Number(record.endsAt ?? 0) > Date.now()) helper.arm(record);
    }
  }
}

async function start(interaction, { lang, store, client }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'banner',
      ephemeral: true,
      pages: [page({ title: t(lang, 'giveaway.title', { prize: '' }), intro: t(lang, 'common.needPerm', { perm: permName('ManageMessages', lang) }), sections: [] })],
    });
  }

  const prize = (interaction.options.getString('prize') ?? '').trim();
  const minutes = Math.max(1, Number(interaction.options.getInteger('minutes') ?? 60));
  const endsAt = Date.now() + minutes * 60_000;

  const record = store.addGiveaway(interaction.guildId, {
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    messageId: null,
    prize,
    hostId: interaction.user.id,
    endsAt,
    entries: [],
    ended: false,
    winnerId: null,
  });

  await deferFirst(interaction, { ephemeral: true });
  const payload = buildPanelPayload(giveawaySpec(lang, record), 0, null);
  const message = await interaction.channel.send(payload).catch(() => null);
  if (!message) {
    const failLang = failureLang(interaction, store, lang);
    return replyPanel(
      interaction,
      failureSpec(failLang, 'permissionPost', { title: t(failLang, 'giveaway.title', { prize }), image: 'banner' }),
    );
  }
  record.messageId = message.id;
  store.save();
  timers(client, store, lang).arm(record);

  return replyPanel(interaction, {
    lang,
    image: 'banner',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'giveaway.startedTitle'),
        intro: t(lang, 'giveaway.started', { channel: `<#${interaction.channelId}>`, id: mono(String(record.id)) }),
        sections: [{ label: t(lang, 'giveaway.fieldEnds'), value: `<t:${Math.floor(endsAt / 1000)}:R>` }],
      }),
    ],
  });
}

async function end(interaction, { lang, store, client }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'banner',
      ephemeral: true,
      pages: [page({ title: t(lang, 'giveaway.endedTitle'), intro: t(lang, 'common.needPerm', { perm: permName('ManageMessages', lang) }), sections: [] })],
    });
  }
  const raw = interaction.options.getString('id');
  const record = raw ? store.giveaway(interaction.guildId, raw) : store.giveaways(interaction.guildId).filter((entry) => !entry.ended).pop();
  await deferFirst(interaction, { ephemeral: true });
  const result = await endGiveaway(client, store, lang, record).catch((error) => {
    logError('/giveaway end', error);
    return { ok: false, reason: 'failed' };
  });

  const intro = result.ok
    ? t(lang, 'giveaway.endedOk', { user: `<@${result.winnerId}>` })
    : `${t(lang, `giveaway.fail.${result.reason ?? 'failed'}`, {})} ${nextStep(lang, 'command')}`;
  return replyPanel(interaction, {
    lang,
    image: 'banner',
    ephemeral: true,
    pages: [page({ title: t(lang, 'giveaway.endedTitle'), intro, sections: [] })],
  });
}

async function reroll(interaction, { lang, store, client }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'banner',
      ephemeral: true,
      pages: [page({ title: t(lang, 'giveaway.rerollTitle'), intro: t(lang, 'common.needPerm', { perm: permName('ManageMessages', lang) }), sections: [] })],
    });
  }
  const raw = interaction.options.getString('id');
  const record = raw ? store.giveaway(interaction.guildId, raw) : store.giveaways(interaction.guildId).pop();
  await deferFirst(interaction, { ephemeral: true });
  const result = await endGiveaway(client, store, lang, record, { reroll: true }).catch((error) => {
    logError('/giveaway reroll', error);
    return { ok: false, reason: 'failed' };
  });
  const intro = result.ok
    ? t(lang, 'giveaway.rerolled', { user: `<@${result.winnerId}>` })
    : `${t(lang, `giveaway.fail.${result.reason ?? 'failed'}`, {})} ${nextStep(lang, 'command')}`;
  return replyPanel(interaction, {
    lang,
    image: 'banner',
    ephemeral: true,
    pages: [page({ title: t(lang, 'giveaway.rerollTitle'), intro, sections: [] })],
  });
}

export const handlers = { giveaway: async (interaction, context) => {
  const sub = interaction.options.getSubcommand(false) ?? 'start';
  if (sub === 'end') return end(interaction, context);
  if (sub === 'reroll') return reroll(interaction, context);
  return start(interaction, context);
} };

export { E };
