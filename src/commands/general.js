// Start-here commands: help, ping, status, rules, language, site, invite,
// serverinfo, userinfo, poll, announce, score.

import { ButtonStyle, MessageFlags } from 'discord.js';
import { t, normalizeLang, langLabel } from '../i18n.js';
import { POLL_MAX_OPTIONS, describe, SECTIONS } from './definitions.js';
import { scoreSite } from '../score.js';
import { findChannel } from '../setup.js';
import { config } from '../config.js';
import { cooldownWait, isStaff, permissionError } from '../guards.js';
import { failureLang, failureSpec, scoreFailureKind } from '../features/failure.js';
import { inviteUrl } from '../permissions.js';
import { logAction } from '../features/log.js';
import { card, errorCard, headerFile, helpCards, okCard, priceCard, scoreCard } from '../ui/embeds.js';
import { askConfirm, linkButton, primaryButton, quietButton, row, selectRow, siteRows } from '../ui/components.js';
import { dropPage, getPage, registerPage } from '../ui/pages.js';
import { S, VERSION, bar, formatDuration, formatNumber, mono } from '../ui/theme.js';
import { actionButton, buildPanelPayload, buttonRow, page, replyPanel, section } from '../ui/panel.js';
import { levelInfo } from '../features/levels.js';
// v1.22.0: the live roadmap, and its card for #roadmap.
import { currentRoadmap } from '../features/roadmap-live.js';
import { deferFirst, nextStep, replyAfter } from '../features/network-reply.js';
import { helpLines } from '../features/command-docs.js';
// Piece 49: the door of /help for someone new.
import { helpView } from '../features/help-pages.js';
import { postBuildingCard } from '../features/roadmap-post.js';
// Piece 42: the public status card, in a channel.
import { statusBoardSpec, statusView } from '../features/public-status.js';
import { ticketLog } from '../features/ticket-flow.js';

const E = MessageFlags.Ephemeral;

// v1.24.0: every command carries a line, an example and a note. Staff also see
// the permission word; a member never does.
function helpGroups(lang, { staff = false } = {}) {
  return SECTIONS.map((group) => ({
    key: group.key,
    lines: helpLines(group.key, lang, { staff }),
    count: group.commands.length,
  }));
}

function helpPayload(lang, groupKey = 'start', options = {}) {
  const groups = helpGroups(lang, options);
  const payload = {
    embeds: helpCards(lang, groupKey, groups),
    components: [
      selectRow(
        'help:group',
        t(lang, 'help.pick'),
        groups.map((group) => ({
          label: t(lang, `help.groups.${group.key}`),
          value: group.key,
          description: `${group.count} ${t(lang, 'common.entries')}`,
        })),
      ),
    ],
  };
  // v1.26.0: the header picture on top of the first help card.
  const file = headerFile();
  if (file) {
    payload.embeds[0].setImage(`attachment://${file.name}`);
    payload.files = [file];
  }
  return payload;
}

// v1.32.0: /help, private, one card. Five start commands and six categories.
async function help(interaction, { lang, store = null }) {
  const guildLang = store?.language?.(interaction.guildId) ?? lang;
  return interaction.reply({ ...helpView(lang, 'home', { guildLang }), flags: MessageFlags.IsComponentsV2 | E });
}

async function ping(interaction, { lang }) {
  const roundTrip = Math.max(0, Date.now() - interaction.createdTimestamp);
  const gateway = Math.round(interaction.client.ws.ping);
  const embed = card({
    lang,
    title: t(lang, 'ping.title'),
    intro: t(lang, 'ping.intro'),
    tone: 'ok',
    fields: [
      { name: t(lang, 'status.latency'), value: `${mono(`${roundTrip} ms`)}  ${S.on.repeat(4)}${S.off.repeat(6)}` },
      { name: t(lang, 'status.ping'), value: mono(`${gateway} ms`), inline: true },
      { name: t(lang, 'status.uptime'), value: mono(formatDuration(interaction.client.uptime ?? 0)), inline: true },
    ],
  });
  return interaction.reply({ embeds: [embed] });
}

async function status(interaction, { lang, client, stats }) {
  const snapshot = stats?.snapshot?.() ?? { messages: 0, todayCommands: 0, todayMessages: 0 };
  const memory = process.memoryUsage().rss;
  const embed = card({
    lang,
    title: t(lang, 'status.title'),
    intro: t(lang, 'status.intro'),
    tone: 'ok',
    fields: [
      { name: t(lang, 'status.uptime'), value: mono(formatDuration(client.uptime ?? 0)), inline: true },
      { name: t(lang, 'status.latency'), value: mono(`${Math.max(0, Date.now() - interaction.createdTimestamp)} ms`), inline: true },
      { name: t(lang, 'status.ping'), value: mono(`${Math.round(client.ws.ping)} ms`), inline: true },
      { name: t(lang, 'status.guilds'), value: mono(String(client.guilds.cache.size)), inline: true },
      { name: t(lang, 'status.commands'), value: mono(String(client.commands?.size ?? 0)), inline: true },
      { name: t(lang, 'status.version'), value: mono(`v${VERSION}`), inline: true },
      { name: t(lang, 'status.today'), value: mono(String(snapshot.todayCommands ?? 0)), inline: true },
      { name: t(lang, 'status.messages'), value: mono(formatNumber(snapshot.messages ?? 0)), inline: true },
      { name: t(lang, 'status.memory'), value: mono(`${Math.round(memory / 1024 / 1024)} MB`), inline: true },
      { name: t(lang, 'common.note'), value: t(lang, 'status.note') },
    ],
    // v1.26.0: the header picture, and the version in the footer.
    header: true,
  });
  const file = headerFile();
  return interaction.reply({ embeds: [embed], ...(file ? { files: [file] } : {}), flags: E });
}

async function serverinfo(interaction, { lang }) {
  await deferFirst(interaction);
  const guild = interaction.guild;
  const owner = await guild.fetchOwner?.().catch(() => null);
  const bots = guild.members?.cache?.filter?.((member) => member.user?.bot).size ?? 0;
  const embed = card({
    lang,
    title: t(lang, 'serverinfo.title', { name: guild.name }),
    intro: t(lang, 'serverinfo.intro'),
    thumbnail: guild.iconURL?.({ size: 128 }) ?? undefined,
    fields: [
      { name: t(lang, 'serverinfo.members'), value: mono(formatNumber(guild.memberCount ?? 0)), inline: true },
      { name: t(lang, 'serverinfo.bots'), value: mono(String(bots)), inline: true },
      { name: t(lang, 'serverinfo.channels'), value: mono(String(guild.channels?.cache?.size ?? 0)), inline: true },
      { name: t(lang, 'serverinfo.roles'), value: mono(String(guild.roles?.cache?.size ?? 0)), inline: true },
      { name: t(lang, 'serverinfo.boosts'), value: mono(String(guild.premiumSubscriptionCount ?? 0)), inline: true },
      { name: t(lang, 'serverinfo.tier'), value: mono(String(guild.premiumTier ?? 0)), inline: true },
      { name: t(lang, 'serverinfo.owner'), value: owner ? `<@${owner.id ?? owner.user?.id}>` : `<@${guild.ownerId}>` },
      {
        name: t(lang, 'serverinfo.created'),
        value: guild.createdTimestamp ? `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>` : t(lang, 'common.unknown'),
      },
    ],
  });
  return replyAfter(interaction, { embeds: [embed] });
}

async function userinfo(interaction, { lang, store }) {
  await deferFirst(interaction);
  const user = interaction.options.getUser('user') ?? interaction.user;
  const member =
    user.id === interaction.user.id
      ? interaction.member
      : await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) {
    return replyAfter(interaction, { embeds: [errorCard(lang, t(lang, 'common.memberNotFound'))], flags: E });
  }

  const roles =
    [...member.roles.cache.values()]
      .filter((role) => role.id !== interaction.guild.roles.everyone.id)
      .sort((a, b) => b.position - a.position)
      .slice(0, 15)
      .map((role) => `<@&${role.id}>`)
      .join(' ') || t(lang, 'common.none');

  const warnings = store.warns(interaction.guildId, member.id).length;
  const level = levelInfo(store.level(interaction.guildId, member.id).xp);
  const joined = member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : t(lang, 'common.unknown');

  const embed = card({
    lang,
    title: t(lang, 'userinfo.title', { name: member.user.username }),
    intro: t(lang, 'userinfo.intro'),
    thumbnail: member.user.displayAvatarURL?.({ size: 128 }) ?? undefined,
    fields: [
      { name: t(lang, 'userinfo.level'), value: `L${mono(String(level.level))}`, inline: true },
      { name: t(lang, 'userinfo.warnings'), value: mono(String(warnings)), inline: true },
      { name: t(lang, 'userinfo.topRole'), value: `<@&${member.roles.highest.id}>`, inline: true },
      { name: t(lang, 'userinfo.nickname'), value: member.nickname ?? t(lang, 'common.notSet'), inline: true },
      { name: t(lang, 'userinfo.created'), value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: t(lang, 'userinfo.joined'), value: joined, inline: true },
      { name: t(lang, 'userinfo.id'), value: mono(member.id) },
      { name: t(lang, 'userinfo.roles'), value: roles },
    ],
  });
  return replyAfter(interaction, { embeds: [embed] });
}

// v1.8.0: a poll with buttons and a live count. Staff only, two to five answers.
async function poll(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'poll.staffOnly'))], flags: E });
  }

  const question = (interaction.options.getString('question') ?? '').trim();
  if (!question) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'poll.needQuestion'))], flags: E });
  }

  const options = [];
  for (let index = 1; index <= POLL_MAX_OPTIONS; index += 1) {
    const value = interaction.options.getString(`option${index}`);
    if (value && value.trim()) options.push(value.trim());
  }
  if (options.length < 2) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'poll.needOptions'))], flags: E });
  }

  const saved = store.addPoll(interaction.guildId, { question, options, by: interaction.user.id, channelId: interaction.channelId });
  return interaction.reply(buildPanelPayload(pollSpec(lang, saved), 0, null));
}

// The card and its one row of buttons. The router edits it after every vote.
export function pollSpec(lang, poll) {
  const total = poll.options.reduce((sum, option) => sum + option.votes.length, 0);
  return {
    lang,
    image: 'commands',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'poll.title', { question: poll.question }),
        intro: t(lang, 'poll.intro'),
        sections: poll.options.map((option, index) =>
          section(
            `${index + 1}. ${option.text}`,
            `${mono(String(option.votes.length))} ${t(lang, 'poll.votes')} ${bar(option.votes.length, Math.max(1, total), 8)}`,
          ),
        ),
      }),
    ],
    buttons: [
      buttonRow(
        ...poll.options.map((option, index) =>
          actionButton(`poll:${poll.id}:${index}`, `${index + 1} · ${option.text}`, ButtonStyle.Secondary),
        ),
      ),
    ],
  };
}

// v1.6.0: the preview comes first. Post or Cancel, nothing goes out by accident.
export async function announce(interaction, { lang, store }) {
  const failLang = failureLang(interaction, store, lang);
  const denied = permissionError(interaction.member, 'ManageGuild', lang);
  if (denied) return replyPanel(interaction, failureSpec(failLang, 'permissionCommand', { title: t(failLang, 'announce.title') }));

  // v1.22.0: the "Being built now" list, one quiet card in #roadmap. It posts
  // nothing when the list has not changed since the last card.
  if (interaction.options?.getBoolean?.('roadmap')) {
    await deferFirst(interaction, { ephemeral: true });
    const live = await currentRoadmap({
      dataDir: config.dataDir,
      token: config.githubToken,
      owner: config.roadmapOwner,
      repo: config.roadmapRepo,
    });
    const result = await postBuildingCard(interaction.guild, { store, lang, cache: live.cache });
    const reason = { unchanged: 'unchanged', empty: 'emptyList', channel: 'noChannel' }[result.reason] ?? 'noCopyPost';
    const base = result.posted ? t(lang, 'roadmap.live.posted') : t(lang, `roadmap.live.${reason}`);
    const line = result.posted || reason === 'unchanged' || reason === 'emptyList' ? base : `${base} ${nextStep(lang, 'channel')}`;
    return replyAfter(interaction, {
      embeds: [okCard(lang, t(lang, 'roadmap.live.building'), line)],
      flags: E,
    });
  }

  const text = (interaction.options.getString('text') ?? '').trim();
  if (!text) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'announce.needText'))], flags: E });

  await deferFirst(interaction, { ephemeral: true });
  const channel = await findChannel(interaction.guild, 'announcements');
  if (!channel) return replyAfter(interaction, { embeds: [errorCard(lang, t(lang, 'announce.channelMissing'))], flags: E });

  const title = (interaction.options.getString('title') ?? '').trim() || t(lang, 'announce.title');
  const data = { text, title, channelId: channel.id, userId: interaction.user.id, lang };
  const id = registerPage({
    kind: 'announce',
    userId: interaction.user.id,
    data,
    render: () => announcePreviewPayload(lang, data),
  });

  return replyAfter(interaction, announcePreviewPayload(lang, data, id));
}

// Exactly the embed that will go out, plus the two buttons.
export function announcePreviewPayload(lang, data, pageId = null) {
  const embed = card({
    lang,
    title: String(data.title).slice(0, 240),
    intro: t(lang, 'announce.intro'),
    tone: 'calm',
    fields: [
      { name: t(lang, 'announce.fieldText'), value: String(data.text).slice(0, 3500) },
      { name: t(lang, 'announce.fieldChannel'), value: `<#${data.channelId}>`, inline: true },
      { name: t(lang, 'log.moderator'), value: `<@${data.userId}>`, inline: true },
      { name: t(lang, 'announcePreview.title'), value: t(lang, 'announcePreview.note') },
    ],
  });
  const components = pageId
    ? [
        row(
          primaryButton(`announce:post:${pageId}`, t(lang, 'announcePreview.post')),
          quietButton(`announce:cancel:${pageId}`, t(lang, 'announcePreview.cancel')),
        ),
      ]
    : [];
  return { embeds: [embed], components, flags: E };
}

// The Post button: sends once, then shows the sent card.
export async function postAnnouncement(interaction, { lang, store }) {
  const failLang = failureLang(interaction, store, lang);
  const [, , pageId] = String(interaction.customId).split(':');
  const entry = getPage(pageId);
  if (!entry || entry.kind !== 'announce') {
    return replyPanel(interaction, failureSpec(failLang, 'announceExpired', { title: t(failLang, 'announce.title') }));
  }
  if (entry.userId && entry.userId !== interaction.user.id) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'announcePreview.notYours'))], flags: E });
  }

  const data = entry.data ?? {};
  const channel = interaction.guild.channels.cache.get(data.channelId) ?? (await findChannel(interaction.guild, 'announcements'));
  if (!channel?.send) {
    return replyPanel(interaction, failureSpec(failLang, 'permissionPost', { title: t(failLang, 'announce.title') }));
  }

  const embed = card({
    lang,
    title: String(data.title ?? t(lang, 'announce.title')).slice(0, 240),
    intro: t(lang, 'announce.intro'),
    tone: 'calm',
    fields: [
      { name: t(lang, 'announce.fieldText'), value: String(data.text ?? '').slice(0, 3500) },
      { name: t(lang, 'announce.fieldChannel'), value: `<#${channel.id}>`, inline: true },
      { name: t(lang, 'log.moderator'), value: `${interaction.user}`, inline: true },
    ],
  });

  try {
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch {
    return replyPanel(interaction, failureSpec(failLang, 'permissionPost', { title: t(failLang, 'announce.title') }));
  }

  dropPage(pageId);
  await logAction(
    interaction.guild,
    {
      tone: 'quiet',
      title: t(lang, 'log.title'),
      fields: [
        { name: t(lang, 'log.action'), value: t(lang, 'announce.title'), inline: true },
        { name: t(lang, 'log.channel'), value: `<#${channel.id}>`, inline: true },
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
        { name: t(lang, 'log.detail'), value: String(data.text ?? '').slice(0, 900) },
      ],
    },
    lang,
  );

  return interaction.update({
    embeds: [okCard(lang, t(lang, 'announce.title'), t(lang, 'announcePreview.posted', { channel: `<#${channel.id}>` }))],
    components: [],
  });
}

// The Cancel button: nothing is sent, the preview turns into a short note.
export async function cancelAnnouncement(interaction, { lang }) {
  const [, , pageId] = String(interaction.customId).split(':');
  dropPage(pageId);
  return interaction.update({
    embeds: [okCard(lang, t(lang, 'announcePreview.title'), t(lang, 'announcePreview.cancelled'))],
    components: [],
  });
}

async function rules(interaction, { lang }) {
  const embed = card({
    lang,
    title: t(lang, 'rules.title'),
    intro: t(lang, 'rules.intro'),
    fields: [{ name: t(lang, 'welcome.rulesTitle'), value: t(lang, 'welcome.rulesBody') }],
  });
  return interaction.reply({ embeds: [embed], flags: E });
}

async function language(interaction, { lang, store }) {
  const wanted = interaction.options.getString('language');
  if (!wanted) {
    const embed = card({
      lang,
      title: t(lang, 'language.title'),
      intro: t(lang, 'language.intro'),
      fields: [
        { name: t(lang, 'language.fieldNow'), value: `${mono(lang)} ${S.dot} ${langLabel(lang)}`, inline: true },
        { name: t(lang, 'common.note'), value: t(lang, 'language.current', { lang: langLabel(lang) }) },
      ],
    });
    return interaction.reply({ embeds: [embed], flags: E });
  }

  const failLang = failureLang(interaction, store, lang);
  const rawWanted = String(wanted ?? '').trim().toLowerCase();
  if (!['en', 'de'].includes(rawWanted)) {
    return replyPanel(interaction, failureSpec(failLang, 'wrongLanguage'));
  }
  const denied = permissionError(interaction.member, 'ManageGuild', lang);
  if (denied) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'language.cannotChange'))], flags: E });

  const next = normalizeLang(rawWanted);
  store.setLanguage(interaction.guildId, next);
  const embed = card({
    lang: next,
    title: t(next, 'language.title'),
    intro: t(next, 'language.intro'),
    tone: 'ok',
    fields: [{ name: t(next, 'language.fieldNow'), value: `${mono(next)} ${S.dot} ${langLabel(next)}` }],
  });
  return interaction.reply({ embeds: [embed], flags: E });
}

async function score(interaction, { lang, store = null }) {
  const failLang = failureLang(interaction, store, lang);
  const wait = cooldownWait(store, interaction.guildId, interaction.user?.id, 'score');
  if (wait !== null) {
    return replyPanel(interaction, failureSpec(failLang, 'checkLimit', { vars: { seconds: wait }, image: 'commands' }));
  }
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);

  if (result.error) {
    return replyPanel(interaction, failureSpec(failLang, scoreFailureKind(result), { image: 'commands' }));
  }

  const fixId = registerPage({
    kind: 'fix',
    userId: interaction.user.id,
    render: () => null,
    data: { lang, result },
  });

  return interaction.editReply({
    embeds: [scoreCard(lang, result)],
    // The fix button first, then the site links, two per row.
    components: siteRows(lang, ['demo', 'code'], { lead: primaryButton(`fix:${fixId}`, t(lang, 'score.fixButton')) }),
  });
}

// v1.26.0: the free page. One big price line, the free promise, two buttons.
async function site(interaction, { lang }) {
  const embed = priceCard(lang, {
    free: true,
    title: t(lang, 'site.title'),
    intro: t(lang, 'site.intro'),
    extra: [
      { name: t(lang, 'site.fieldOffer'), value: t(lang, 'site.description') },
      { name: t(lang, 'score.fieldUrl'), value: config.siteUrl },
    ],
  });
  return interaction.reply({ embeds: [embed], components: siteRows(lang, ['free', 'code']) });
}

async function invite(interaction, { lang, client }) {
  const url = inviteUrl(client.user.id);
  const embed = card({
    lang,
    title: t(lang, 'invite.title'),
    intro: t(lang, 'invite.intro'),
    fields: [{ name: t(lang, 'common.note'), value: t(lang, 'invite.description') }],
  });
  return interaction.reply({
    embeds: [embed],
    components: [row(linkButton(t(lang, 'invite.button'), url))],
    flags: E,
  });
}

// Piece 42: the card goes into the channel, so everyone sees the same three lines.
async function statusPublic(interaction, { lang, store = null, live = null }) {
  const view = statusView({ client: interaction.client, store, guildId: interaction.guildId, live, items: ticketLog().all() });
  return replyPanel(interaction, statusBoardSpec(lang, view));
}

export const handlers = { help, ping, status, 'status-public': statusPublic, serverinfo, userinfo, poll, announce, rules, language, score, site, invite };
export { helpPayload };
