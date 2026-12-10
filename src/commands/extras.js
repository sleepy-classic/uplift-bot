// The new panels of v1.5.0: /about, /changelog, /roadmap, /suggest, /report,
// /badges and /support-stats.

import { ChannelType } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { findChannel } from '../setup.js';
import { isStaff } from '../guards.js';
import { logAction } from '../features/log.js';
import { logError } from '../logger.js';
import { S, formatDuration, formatNumber, mono } from '../ui/theme.js';
import { linkButton, quietButton } from '../ui/components.js';
import { buildPanelPayload, buttonRow, page, replyPanel, section } from '../ui/panel.js';
import { BADGE_KEYS } from './profile.js';

const SITE = config.siteUrl;
const ROADMAP = ['1', '2', '3'];

async function about(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: 'banner',
    pages: [
      page({
        title: t(lang, 'about.title'),
        intro: t(lang, 'about.intro'),
        sections: [
          section(t(lang, 'about.what'), t(lang, 'about.whatBody')),
          section(t(lang, 'about.who'), t(lang, 'about.whoBody')),
        ],
      }),
      page({
        title: t(lang, 'about.how'),
        intro: t(lang, 'about.intro'),
        sections: [section(t(lang, 'about.how'), t(lang, 'about.howBody'))],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'actions.openSite'), SITE), linkButton(t(lang, 'links.demos'), `${SITE}/#examples`))],
  });
}

async function changelog(interaction, { lang }) {
  const versions = ['v150', 'v140', 'v130'];
  return replyPanel(interaction, {
    lang,
    image: 'commands',
    pages: versions.map((key) =>
      page({
        title: t(lang, `changelog.${key}.title`),
        intro: t(lang, 'changelog.intro'),
        sections: [section(t(lang, 'changelog.intro'), t(lang, `changelog.${key}.body`))],
      }),
    ),
    buttons: [buttonRow(linkButton(t(lang, 'actions.openSite'), SITE))],
  });
}

export function roadmapSpec(lang, store, guildId) {
  return {
    lang,
    image: 'commands',
    pages: [
      page({
        title: t(lang, 'roadmap.title'),
        intro: t(lang, 'roadmap.intro'),
        sections: ROADMAP.map((key) => {
          const counts = store.voteCount(guildId, `roadmap:${key}`);
          return section(
            `${key}. ${t(lang, `roadmap.item${key}.title`)}`,
            `${t(lang, `roadmap.item${key}.body`)}\n${mono(`▲ ${counts.up}  ▼ ${counts.down}`)}`,
          );
        }),
      }),
    ],
    buttons: [
      buttonRow(
        ...ROADMAP.map((key) => quietButton(`roadmap:vote:${key}`, `▲ ${t(lang, `roadmap.item${key}.title`).slice(0, 40)}`)),
      ),
    ],
  };
}

async function roadmap(interaction, { lang, store }) {
  return replyPanel(interaction, roadmapSpec(lang, store, interaction.guildId));
}

// The suggestion card, shared by /suggest and the vote buttons.
export function suggestSpec(lang, { id, text, userLabel, store, guildId }) {
  const counts = store.voteCount(guildId, `suggest:${id}`);
  return {
    lang,
    image: 'support',
    pages: [
      page({
        title: t(lang, 'suggest.title'),
        intro: t(lang, 'suggest.intro'),
        sections: [
          section(t(lang, 'suggest.field'), String(text).slice(0, 400)),
          section(t(lang, 'suggest.by'), `${userLabel} ${S.dot} ${mono(`#${String(id).padStart(2, '0')}`)} ${S.dot} ${mono(`▲ ${counts.up}  ▼ ${counts.down}`)}`),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        quietButton(`suggest:${id}:up`, `${t(lang, 'actions.voteUp')} ▲`),
        quietButton(`suggest:${id}:down`, `${t(lang, 'actions.voteDown')} ▼`),
        quietButton(`suggest:thread:${id}`, t(lang, 'actions.thread')),
      ),
    ],
  };
}

async function suggest(interaction, { lang, store, client }) {
  const text = (interaction.options.getString('text') ?? '').trim();
  if (!text) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'suggest.title'), intro: t(lang, 'suggest.needText'), sections: [] })],
    });
  }

  const channel =
    (await findChannel(interaction.guild, 'suggestions')) ??
    (await findChannel(interaction.guild, 'ideas')) ??
    interaction.channel;
  if (!channel?.send) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'suggest.title'), intro: t(lang, 'suggest.noChannel'), sections: [] })],
    });
  }

  const saved = store.addIdea(interaction.guildId, { text, by: interaction.user.id });
  const body = suggestSpec(lang, { id: saved.id, text, userLabel: String(interaction.user), store, guildId: interaction.guildId });

  try {
    const sent = await channel.send(buildPanelPayload(body, 0, null));
    const thread = await sent
      .startThread?.({ name: `idea ${String(saved.id).padStart(2, '0')}`, reason: 'Uplift suggestion' })
      .catch(() => null);
    if (thread) await thread.send(`${t(lang, 'suggest.thread')} ${interaction.user}`).catch(() => {});
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'suggest.title'), intro: t(lang, 'suggest.posted', { channel: `<#${channel.id}>` }), sections: [] })],
    });
  } catch (error) {
    logError('suggest', error);
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'suggest.title'), intro: t(lang, 'common.somethingWrong'), sections: [] })],
    });
  }
}

async function report(interaction, { lang }) {
  const text = (interaction.options.getString('text') ?? '').trim();
  let logged = true;
  try {
    await logAction(
      interaction.guild,
      {
        tone: 'quiet',
        title: t(lang, 'report.title'),
        fields: [
          { name: t(lang, 'report.field'), value: text.slice(0, 900) },
          { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
          { name: t(lang, 'log.channel'), value: `<#${interaction.channelId}>` },
        ],
      },
      lang,
    );
  } catch (error) {
    logged = false;
    logError('report', error);
  }

  return replyPanel(interaction, {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'report.title'),
        intro: logged ? t(lang, 'report.sent') : t(lang, 'report.failed'),
        sections: [section(t(lang, 'report.field'), text.slice(0, 400))],
      }),
    ],
  });
}

async function badges(interaction, { lang }) {
  const keys = BADGE_KEYS;
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    pages: [
      page({
        title: t(lang, 'badges.title'),
        intro: t(lang, 'badges.intro'),
        sections: [
          section(t(lang, 'badges.list'), keys.slice(0, 3).map((key) => `${S.mark} ${t(lang, `badges.${key}`)}`).join('\n')),
        ],
      }),
      page({
        title: t(lang, 'badges.list'),
        intro: t(lang, 'badges.intro'),
        sections: [section(t(lang, 'badges.list'), keys.slice(3).map((key) => `${S.mark} ${t(lang, `badges.${key}`)}`).join('\n'))],
      }),
    ],
    buttons: [buttonRow(quietButton('profile:board', t(lang, 'profile.leaderboard')))],
  });
}

async function supportStats(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'supportStats.title'), intro: t(lang, 'supportStats.notStaff'), sections: [] })],
    });
  }
  const channels = [...(interaction.guild.channels?.cache?.values?.() ?? [])].filter(
    (channel) => channel.type === ChannelType.GuildText && channel.name.startsWith('ticket-'),
  );
  const stats = store.tickets(interaction.guildId);
  const average = stats.answers > 0 ? formatDuration(stats.answerMs / stats.answers) : t(lang, 'common.unknown');
  const oldest = channels
    .map((channel) => channel.createdTimestamp ?? Date.now())
    .sort((a, b) => a - b)[0];

  return replyPanel(interaction, {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'supportStats.title'),
        intro: t(lang, 'supportStats.intro'),
        sections: [
          section(t(lang, 'supportStats.open'), channels.length === 0 ? t(lang, 'supportStats.none') : channels.slice(0, 6).map((channel) => `${S.arrow} <#${channel.id}>`).join('\n')),
          section(t(lang, 'supportStats.closed'), mono(formatNumber(stats.closedToday))),
          section(t(lang, 'supportStats.average'), mono(average)),
          section(t(lang, 'supportStats.oldest'), oldest ? `<t:${Math.floor(oldest / 1000)}:R>` : t(lang, 'supportStats.none')),
        ],
      }),
    ],
    buttons: [buttonRow(quietButton('profile:board', t(lang, 'profile.leaderboard')))],
  });
}

export const handlers = {
  about,
  changelog,
  roadmap,
  suggest,
  report,
  badges,
  'support-stats': supportStats,
};
