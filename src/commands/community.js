// Community commands: idea, ideas, rank, leaderboard, remind, ticket, close,
// stats, welcome-preview, setup-check.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { deferFirst, replyAfter } from '../features/network-reply.js';
import { isStaff } from '../guards.js';
import { levelInfo, rankOf, topLevels } from '../features/levels.js';
import { checkSetup } from '../features/setupcheck.js';
import { closeTicket, closeQuestion, openTicket } from '../features/tickets.js';
import { card, errorCard, listCard, okCard, welcomeCard } from '../ui/embeds.js';
import { askConfirm, primaryButton, row } from '../ui/components.js';
import { pagedReply } from '../ui/pages.js';
import { page, replyPanel, section } from '../ui/panel.js';
import { parseWhen, scheduleReminder } from '../features/reminders.js';
import { S, bar, formatNumber, mono } from '../ui/theme.js';

const E = MessageFlags.Ephemeral;
const IDEAS_PER_PAGE = 6;
const BOARD_PER_PAGE = 10;

async function idea(interaction, { lang, store }) {
  const text = (interaction.options.getString('text') ?? '').trim();
  if (!text) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'idea.needText'))], flags: E });
  if (text.length > 400) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'idea.tooLong'))], flags: E });

  const saved = store.addIdea(interaction.guildId, { text, by: interaction.user.id });
  const embed = card({
    lang,
    title: t(lang, 'idea.title'),
    intro: t(lang, 'idea.intro'),
    tone: 'ok',
    fields: [
      { name: t(lang, 'idea.fieldIdea'), value: text.slice(0, 1000) },
      { name: t(lang, 'idea.fieldId'), value: mono(`#${String(saved.id).padStart(2, '0')}`), inline: true },
      { name: t(lang, 'common.note'), value: `${t(lang, 'idea.saved')} ${t(lang, 'idea.staffNote')}` },
    ],
  });
  return interaction.reply({ embeds: [embed], flags: E });
}

async function ideas(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'ideas.staffOnly'))], flags: E });
  }
  const list = store.ideas(interaction.guildId);
  if (list.length === 0) {
    return interaction.reply({ embeds: [okCard(lang, t(lang, 'ideas.title'), t(lang, 'ideas.empty'))], flags: E });
  }
  return pagedReply(interaction, {
    items: list,
    perPage: IDEAS_PER_PAGE,
    userId: interaction.user.id,
    lang,
    ephemeral: true,
    renderPage: (chunk, page, pages) =>
      listCard({
        lang,
        title: t(lang, 'ideas.title'),
        intro: t(lang, 'ideas.intro'),
        page,
        pages,
        lines: chunk.map(
          (entry) =>
            `${mono(`#${String(entry.id).padStart(2, '0')}`)} ${entry.text} ${S.dot} ${t(lang, 'ideas.by', { user: `<@${entry.by}>` })}`,
        ),
      }),
  });
}

async function rank(interaction, { lang, store }) {
  const user = interaction.options.getUser('user') ?? interaction.user;
  const entry = store.level(interaction.guildId, user.id);
  const info = levelInfo(entry.xp);
  const place = rankOf(store, interaction.guildId, user.id);

  const embed = card({
    lang,
    title: t(lang, 'rank.title', { name: user.username }),
    intro: t(lang, 'rank.intro'),
    thumbnail: user.displayAvatarURL?.({ size: 128 }) ?? undefined,
    fields: [
      {
        name: t(lang, 'rank.fieldLevel'),
        value: `${mono(`L${info.level}`)}  ${bar(info.progress, info.need, 10)}\n${t(lang, 'rank.top', { level: info.level })}`,
      },
      {
        name: t(lang, 'rank.fieldXp'),
        value: `${mono(String(info.xp))} ${S.dot} ${bar(info.progress, info.need, 6)}`,
        inline: true,
      },
      {
        name: t(lang, 'rank.fieldPlace'),
        value: mono(t(lang, 'rank.place', { place: place.place, total: Math.max(place.total, 1) })),
        inline: true,
      },
      {
        name: t(lang, 'rank.fieldNext'),
        value: info.xp === 0 ? t(lang, 'rank.noXp') : t(lang, 'rank.next', { need: info.need - info.progress, minutes: info.need - info.progress }),
      },
    ],
  });
  return interaction.reply({ embeds: [embed] });
}

async function leaderboard(interaction, { lang, store }) {
  const entries = topLevels(store, interaction.guildId, 100);
  if (entries.length === 0) {
    return interaction.reply({ embeds: [okCard(lang, t(lang, 'leaderboard.title'), t(lang, 'leaderboard.empty'))] });
  }
  const place = rankOf(store, interaction.guildId, interaction.user.id);
  const nameOf = (id) => interaction.guild.members?.cache?.get?.(id)?.displayName ?? `<@${id}>`;

  return pagedReply(interaction, {
    items: entries,
    perPage: BOARD_PER_PAGE,
    userId: interaction.user.id,
    lang,
    renderPage: (chunk, page, pages) => {
      const offset = page * BOARD_PER_PAGE;
      const lines = chunk.map((entry, index) => {
        const info = levelInfo(entry.xp);
        return t(lang, 'leaderboard.line', {
          place: offset + index + 1,
          name: nameOf(entry.id),
          level: info.level,
          xp: entry.xp,
        });
      });
      const embed = listCard({
        lang,
        title: t(lang, 'leaderboard.title'),
        intro: t(lang, 'leaderboard.intro'),
        page,
        pages,
        lines,
      });
      embed.addFields({
        name: `${S.arrow} ${t(lang, 'leaderboard.fieldYou')}`,
        value: t(lang, 'leaderboard.you', { place: place.place, total: Math.max(place.total, 1) }),
        inline: false,
      });
      return embed;
    },
  });
}

// v1.8.0: /remind <when> <what>. The time is saved to disk, so a restart keeps it.
async function remind(interaction, { lang, store, client }) {
  const when = (interaction.options.getString('when', true) ?? '').trim();
  const text = (interaction.options.getString('what', true) ?? '').trim();
  if (!text) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'remind.needText'))], flags: E });

  const parsed = parseWhen(when);
  if (parsed.error) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, `remind.bad.${parsed.error}`))], flags: E });
  }

  const saved = store.addReminder(interaction.guildId, { userId: interaction.user.id, text, due: parsed.at });
  scheduleReminder(client, store, interaction.guildId, saved.id, lang);

  return replyPanel(interaction, {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'remind.title'),
        intro: t(lang, 'remind.intro'),
        sections: [
          section(t(lang, 'remind.fieldWhen'), `<t:${Math.floor(parsed.at / 1000)}:F> ${S.dot} <t:${Math.floor(parsed.at / 1000)}:R>`),
          section(t(lang, 'remind.fieldText'), text.slice(0, 1000)),
          section(t(lang, 'remind.fieldNote'), t(lang, 'remind.saved')),
        ],
      }),
    ],
  });
}

async function ticket(interaction, { lang }) {
  return openTicket(interaction, { lang });
}

async function close(interaction, { lang }) {
  const question = closeQuestion(lang);
  const confirmed = await askConfirm(interaction, {
    lang,
    title: question.title,
    body: question.body,
    confirmLabel: t(lang, 'ticket.button'),
  });
  if (!confirmed) return undefined;
  return closeTicket(interaction, { lang, confirmed: true });
}

async function stats(interaction, { lang, store, stats: counter }) {
  const guild = interaction.guild;
  const snapshot = counter?.snapshot?.() ?? { messages: 0, todayMessages: 0, todayCommands: 0 };
  const members = guild.members?.cache;
  const bots = members?.filter?.((member) => member.user?.bot).size ?? 0;
  const online = members?.filter?.((member) => member.presence?.status && member.presence.status !== 'offline').size ?? 0;
  const top = counter?.topCommands?.(4) ?? [];
  const topLine = top.length > 0 ? top.map(([name, count]) => `/${name} ${mono(String(count))}`).join(' · ') : t(lang, 'common.none');

  const embed = card({
    lang,
    title: t(lang, 'stats.title'),
    intro: t(lang, 'stats.intro'),
    fields: [
      { name: t(lang, 'stats.fieldMembers'), value: t(lang, 'stats.members', { count: mono(formatNumber(guild.memberCount ?? 0)), humans: mono(formatNumber(Math.max(0, (guild.memberCount ?? 0) - bots))) }) },
      { name: t(lang, 'stats.bots'), value: mono(String(bots)), inline: true },
      { name: t(lang, 'stats.online'), value: mono(String(online)), inline: true },
      { name: t(lang, 'stats.channels'), value: mono(String(guild.channels?.cache?.size ?? 0)), inline: true },
      { name: t(lang, 'stats.fieldToday'), value: `${t(lang, 'stats.commands', { count: mono(String(snapshot.todayCommands ?? 0)) })}\n${t(lang, 'stats.messages', { count: mono(String(snapshot.todayMessages ?? 0)) })}` },
      { name: t(lang, 'stats.fieldAll'), value: `${t(lang, 'stats.commands', { count: mono(String(snapshot.commands ?? 0)) })}\n${t(lang, 'stats.messages', { count: mono(formatNumber(snapshot.messages ?? 0)) })}` },
      { name: t(lang, 'common.note'), value: `${t(lang, 'stats.top', { list: topLine })}\n${t(lang, 'stats.reset')}` },
    ],
  });
  return interaction.reply({ embeds: [embed], flags: E });
}

async function welcomePreview(interaction, { lang }) {
  return interaction.reply({ embeds: [welcomeCard(lang, interaction.member)], flags: E });
}

function setupCard(lang, guildName, report) {
  const field = (name, entries) => ({
    name,
    value: entries.map((entry) => `${entry.pass ? S.tick : S.cross} ${entry.text}`).join('\n'),
  });
  const embed = card({
    lang,
    title: t(lang, 'setupCheck.title'),
    intro: t(lang, 'setupCheck.intro', { name: guildName }),
    tone: report.missing === 0 ? 'ok' : 'calm',
    fields: [
      field(t(lang, 'setupCheck.fieldChannels'), report.channels),
      field(t(lang, 'setupCheck.fieldRoles'), report.roles),
      field(t(lang, 'setupCheck.fieldPosts'), report.posts),
      field(t(lang, 'setupCheck.fieldPerms'), report.perms),
      {
        name: t(lang, 'common.note'),
        value: report.missing === 0 ? `${S.tick} ${t(lang, 'setupCheck.allGood')}` : `${mono(String(report.missing))} ${S.dot} ${t(lang, 'setupCheck.fixButton')}`,
      },
    ],
  });
  return embed;
}

async function setupCheck(interaction, { lang, store }) {
  await deferFirst(interaction, { ephemeral: true });
  const report = await checkSetup(interaction.guild, { store, lang });
  return replyAfter(interaction, {
    embeds: [setupCard(lang, interaction.guild.name, report)],
    components: report.missing === 0 ? [] : [row(primaryButton('setup:fix', t(lang, 'setupCheck.fixButton')))],
    flags: E,
  });
}

export const handlers = {
  idea,
  ideas,
  rank,
  leaderboard,
  remind,
  ticket,
  close,
  stats,
  'welcome-preview': welcomePreview,
  'setup-check': setupCheck,
};
export { setupCard };
