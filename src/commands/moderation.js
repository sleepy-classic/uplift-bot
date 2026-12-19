// Moderation commands. Rights first, then a confirm for anything destructive,
// then the action, then #mod-log, then a card with the result.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { permissionError, botPermissionError, targetError } from '../guards.js';
import { logAction } from '../features/log.js';
import { logError } from '../logger.js';
import { askConfirm } from '../ui/components.js';
import { card, errorCard, okCard } from '../ui/embeds.js';
import { S, bar, mono } from '../ui/theme.js';
import { deferFirst, replyAfter } from '../features/network-reply.js';

const E = MessageFlags.Ephemeral;
const WARN_LIMIT = 3;
const WARN_TIMEOUT_MS = 10 * 60 * 1000;

async function deny(interaction, lang, message) {
  await replyAfter(interaction, { embeds: [errorCard(lang, message)], flags: E });
  return null;
}

// Shared start: rights, bot rights, target, reason. Returns null when all good.
async function prepare(interaction, { lang, flag, botFlag }) {
  const denied = permissionError(interaction.member, flag, lang);
  if (denied) return deny(interaction, lang, denied);

  const botDenied = botPermissionError(interaction.guild, botFlag ?? flag, lang);
  if (botDenied) return deny(interaction, lang, botDenied);

  await deferFirst(interaction, { ephemeral: true });
  const user = interaction.options.getUser('member', true);
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  const problem = targetError(interaction.guild, interaction.member, member, lang);
  if (problem) return deny(interaction, lang, problem);

  const reason = (interaction.options.getString('reason') ?? '').trim() || t(lang, 'common.noReason');
  return { member, reason };
}

function resultCard(lang, title, rows) {
  return okCard(lang, title, rows.map(([name, value]) => `${S.arrow} ${name}: ${value}`).join('\n'));
}

// Uses the confirm message when there is one, else sends a new ephemeral card.
async function respond(interaction, embed) {
  if (interaction.replied || interaction.deferred) {
    return interaction.editReply({ embeds: [embed] }).catch(() => {});
  }
  return interaction.reply({ embeds: [embed], flags: E });
}

async function logMod(interaction, lang, { title, member, reason, extra = [], tone = 'quiet' }) {
  await logAction(
    interaction.guild,
    {
      tone,
      title,
      fields: [
        { name: t(lang, 'log.target'), value: `${member.user?.tag ?? member.id} (${member.id})` },
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
        { name: t(lang, 'log.reason'), value: reason ?? t(lang, 'common.noReason') },
        ...extra,
      ],
    },
    lang,
  );
}

async function kick(interaction, { lang }) {
  const prepared = await prepare(interaction, { lang, flag: 'KickMembers' });
  if (!prepared) return undefined;
  const { member, reason } = prepared;

  const confirmed = await askConfirm(interaction, {
    lang,
    title: t(lang, 'mod.kickConfirmTitle', { user: member.user?.tag ?? member.id }),
    body: `${t(lang, 'mod.kickConfirmBody')}\n\n${t(lang, 'mod.fieldReason')}: ${reason}`,
    confirmLabel: t(lang, 'mod.fieldAction'),
  });
  if (!confirmed) return undefined;

  try {
    await member.kick(reason);
  } catch (error) {
    logError('/kick', error);
    return interaction.editReply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))] });
  }
  await logMod(interaction, lang, { title: t(lang, 'log.kick'), member, reason, tone: 'calm' });
  return interaction.editReply({
    embeds: [
      resultCard(lang, t(lang, 'log.kick'), [
        [t(lang, 'mod.fieldTarget'), member.user?.tag ?? member.id],
        [t(lang, 'mod.fieldReason'), reason],
      ]),
    ],
  });
}

async function ban(interaction, { lang }) {
  const prepared = await prepare(interaction, { lang, flag: 'BanMembers' });
  if (!prepared) return undefined;
  const { member, reason } = prepared;

  const confirmed = await askConfirm(interaction, {
    lang,
    title: t(lang, 'mod.banConfirmTitle', { user: member.user?.tag ?? member.id }),
    body: `${t(lang, 'mod.banConfirmBody')}\n\n${t(lang, 'mod.fieldReason')}: ${reason}`,
    confirmLabel: t(lang, 'mod.fieldAction'),
  });
  if (!confirmed) return undefined;

  try {
    await interaction.guild.bans.create(member.id, { reason });
  } catch (error) {
    logError('/ban', error);
    return interaction.editReply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))] });
  }
  await logMod(interaction, lang, { title: t(lang, 'log.ban'), member, reason, tone: 'error' });
  return interaction.editReply({
    embeds: [
      resultCard(lang, t(lang, 'log.ban'), [
        [t(lang, 'mod.fieldTarget'), member.user?.tag ?? member.id],
        [t(lang, 'mod.fieldReason'), reason],
      ]),
    ],
  });
}

async function timeout(interaction, { lang }) {
  const prepared = await prepare(interaction, { lang, flag: 'ModerateMembers' });
  if (!prepared) return undefined;
  const { member, reason } = prepared;
  const minutes = interaction.options.getInteger('minutes', true);

  if (minutes < 0 || minutes > 40320) return deny(interaction, lang, t(lang, 'mod.minutesRange'));

  if (minutes > 0) {
    const confirmed = await askConfirm(interaction, {
      lang,
      title: t(lang, 'mod.timeoutConfirmTitle', { user: member.user?.tag ?? member.id }),
      body: `${t(lang, 'mod.timeoutConfirmBody', { minutes })}\n\n${t(lang, 'mod.fieldReason')}: ${reason}`,
      confirmLabel: t(lang, 'mod.fieldAction'),
    });
    if (!confirmed) return undefined;
  }

  try {
    await member.timeout(minutes === 0 ? null : minutes * 60_000, reason);
  } catch (error) {
    logError('/timeout', error);
    return respond(interaction, errorCard(lang, t(lang, 'common.somethingWrong')));
  }

  await logMod(interaction, lang, {
    title: minutes === 0 ? t(lang, 'log.untimeout') : t(lang, 'log.timeout'),
    member,
    reason,
    extra: [{ name: t(lang, 'log.detail'), value: `${minutes} min` }],
    tone: minutes === 0 ? 'ok' : 'calm',
  });

  const embed = resultCard(
    lang,
    minutes === 0 ? t(lang, 'log.untimeout') : t(lang, 'log.timeout'),
    [
      [t(lang, 'mod.fieldTarget'), member.user?.tag ?? member.id],
      [t(lang, 'mod.fieldReason'), reason],
    ],
  );
  return respond(interaction, embed);
}

async function warn(interaction, { lang, store }) {
  const prepared = await prepare(interaction, { lang, flag: 'ModerateMembers' });
  if (!prepared) return undefined;
  const { member, reason } = prepared;

  const count = store.addWarn(interaction.guildId, member.id, { by: interaction.user.id, reason });
  await logMod(interaction, lang, {
    title: t(lang, 'log.warn'),
    member,
    reason,
    extra: [{ name: t(lang, 'log.count'), value: `${count}/${WARN_LIMIT}` }],
    tone: count >= WARN_LIMIT ? 'error' : 'calm',
  });

  let extraLine = '';
  if (count >= WARN_LIMIT) {
    const canTimeout = botPermissionError(interaction.guild, 'ModerateMembers', lang) === null;
    if (canTimeout) {
      await member.timeout(WARN_TIMEOUT_MS, `3 warnings: ${reason}`).catch((error) => logError('/warn timeout', error));
    }
    store.clearWarns(interaction.guildId, member.id);
    extraLine = t(lang, 'mod.warnThird', { user: member.user?.tag ?? member.id, minutes: WARN_TIMEOUT_MS / 60_000 });
  }

  const embed = card({
    lang,
    title: t(lang, 'log.warn'),
    intro: t(lang, 'mod.warnDone', { user: member.user?.tag ?? member.id, count, reason }),
    tone: count >= WARN_LIMIT ? 'error' : 'calm',
    fields: [
      {
        name: t(lang, 'common.numbers'),
        value: `${mono(`${count} / ${WARN_LIMIT}`)}  ${bar(count, WARN_LIMIT, 3)}`,
      },
      { name: t(lang, 'mod.fieldReason'), value: reason },
      ...(extraLine ? [{ name: t(lang, 'common.note'), value: extraLine }] : []),
    ],
  });
  return respond(interaction, embed);
}

async function clear(interaction, { lang }) {
  const denied = permissionError(interaction.member, 'ManageMessages', lang);
  if (denied) return deny(interaction, lang, denied);
  const botDenied = botPermissionError(interaction.guild, 'ManageMessages', lang);
  if (botDenied) return deny(interaction, lang, botDenied);

  const count = interaction.options.getInteger('count', true);
  if (count < 1 || count > 100) return deny(interaction, lang, t(lang, 'mod.countRange'));

  await deferFirst(interaction, { ephemeral: true });
  const confirmed = await askConfirm(interaction, {
    lang,
    title: t(lang, 'mod.clearConfirmTitle', { count }),
    body: t(lang, 'mod.clearConfirmBody'),
    confirmLabel: t(lang, 'common.confirm'),
  });
  if (!confirmed) return undefined;

  let deleted = 0;
  try {
    const removed = await interaction.channel.bulkDelete(count, true);
    deleted = removed?.size ?? 0;
  } catch (error) {
    logError('/clear', error);
    return interaction.editReply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))] });
  }

  await logAction(
    interaction.guild,
    {
      tone: 'quiet',
      title: t(lang, 'log.clear'),
      fields: [
        { name: t(lang, 'log.channel'), value: `<#${interaction.channelId}>` },
        { name: t(lang, 'log.count'), value: String(deleted) },
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
      ],
    },
    lang,
  );

  return interaction.editReply({
    embeds: [
      card({
        lang,
        title: t(lang, 'log.clear'),
        intro: t(lang, 'mod.clearHint'),
        tone: 'ok',
        fields: [{ name: t(lang, 'common.numbers'), value: `${mono(String(deleted))} ${S.dot} ${t(lang, 'mod.clearDone', { count: deleted })}` }],
      }),
    ],
  });
}

async function slowmode(interaction, { lang }) {
  const denied = permissionError(interaction.member, 'ManageChannels', lang);
  if (denied) return deny(interaction, lang, denied);
  const botDenied = botPermissionError(interaction.guild, 'ManageChannels', lang);
  if (botDenied) return deny(interaction, lang, botDenied);

  const seconds = interaction.options.getInteger('seconds', true);
  if (seconds < 0 || seconds > 21600) return deny(interaction, lang, t(lang, 'mod.secondsRange'));

  await deferFirst(interaction, { ephemeral: true });
  try {
    await interaction.channel.setRateLimitPerUser(seconds, `Slowmode by ${interaction.user.tag}`);
  } catch (error) {
    logError('/slowmode', error);
    return deny(interaction, lang, t(lang, 'common.somethingWrong'));
  }

  await logAction(
    interaction.guild,
    {
      tone: 'quiet',
      title: t(lang, 'log.slowmode'),
      fields: [
        { name: t(lang, 'log.channel'), value: `<#${interaction.channelId}>` },
        { name: t(lang, 'log.detail'), value: `${seconds}s` },
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
      ],
    },
    lang,
  );

  return replyAfter(interaction, {
    embeds: [
      card({
        lang,
        title: t(lang, 'log.slowmode'),
        intro: t(lang, 'mod.slowmodeDone', { channel: `<#${interaction.channelId}>`, seconds }),
        tone: 'ok',
        fields: [{ name: t(lang, 'common.numbers'), value: `${mono(`${seconds}s`)}  ${bar(seconds, 300, 10)}` }],
      }),
    ],
    flags: E,
  });
}

async function setChannelLocked(interaction, lang, locked) {
  const denied = permissionError(interaction.member, 'ManageChannels', lang);
  if (denied) return deny(interaction, lang, denied);
  const botDenied = botPermissionError(interaction.guild, 'ManageChannels', lang);
  if (botDenied) return deny(interaction, lang, botDenied);

  await deferFirst(interaction, { ephemeral: true });
  if (locked) {
    const confirmed = await askConfirm(interaction, {
      lang,
      title: t(lang, 'mod.lockConfirmTitle', { channel: `<#${interaction.channelId}>` }),
      body: t(lang, 'mod.lockConfirmBody'),
      confirmLabel: t(lang, 'common.confirm'),
    });
    if (!confirmed) return undefined;
  }

  try {
    await interaction.channel.permissionOverwrites.edit(
      interaction.guild.roles.everyone,
      { SendMessages: locked ? false : null },
      { reason: `${locked ? 'Locked' : 'Unlocked'} by ${interaction.user.tag}` },
    );
  } catch (error) {
    logError(locked ? '/lock' : '/unlock', error);
    return respond(interaction, errorCard(lang, t(lang, 'common.noChannelPerm')));
  }

  await logAction(
    interaction.guild,
    {
      tone: locked ? 'calm' : 'ok',
      title: t(lang, locked ? 'log.lock' : 'log.unlock'),
      fields: [
        { name: t(lang, 'log.channel'), value: `<#${interaction.channelId}>` },
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
      ],
    },
    lang,
  );

  const embed = okCard(
    lang,
    t(lang, locked ? 'log.lock' : 'log.unlock'),
    t(lang, locked ? 'mod.lockDone' : 'mod.unlockDone', { channel: `<#${interaction.channelId}>` }),
  );
  return respond(interaction, embed);
}

async function lock(interaction, { lang }) {
  return setChannelLocked(interaction, lang, true);
}

async function unlock(interaction, { lang }) {
  return setChannelLocked(interaction, lang, false);
}

export const handlers = { kick, ban, timeout, warn, clear, clean: clear, slowmode, lock, unlock };
