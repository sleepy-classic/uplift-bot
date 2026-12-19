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
import { changelogSpec, postRelease } from '../features/changelog.js';
// v1.22.0: the live roadmap of the shop repo.
import { currentRoadmap } from '../features/roadmap-live.js';
import { deferFirst, failureLine } from '../features/network-reply.js';
import { roadmapLiveSpec } from '../features/roadmap-card.js';
import { VERSION } from '../ui/theme.js';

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

// v1.10.0: the last five versions, read from the same file the bot posts from.
async function changelog(interaction, { lang, store }) {
  // v1.17.0: staff can post the card of this version at once.
  if (interaction.options?.getBoolean?.('post')) {
    await deferFirst(interaction, { ephemeral: true });
    const release = await postRelease(interaction.client, { store, force: true });
    const line = release.posted
      ? t(lang, 'release.postedNow', { version: VERSION })
      : t(lang, release.reason === 'channel' ? 'release.noChannel' : 'release.notPosted');
    return replyPanel(interaction, {
      lang,
      ephemeral: true,
      pages: [page({ title: t(lang, 'release.title'), intro: line, sections: [] })],
    });
  }
  return replyPanel(interaction, changelogSpec(lang));
}

// v1.22.0: the list comes from the repo, not from a written list. The last two
// arguments keep the old call places working; a missing copy shows the honest
// line, not an empty roadmap.
export function roadmapSpec(lang, store, guildId, live = null, options = {}) {
  return roadmapLiveSpec(lang, live, options);
}

async function roadmap(interaction, { lang, store }) {
  await deferFirst(interaction);
  const live = await currentRoadmap({
    dataDir: config.dataDir,
    token: config.githubToken,
    owner: config.roadmapOwner,
    repo: config.roadmapRepo,
  });
  return replyPanel(interaction, roadmapSpec(lang, store, interaction.guildId, live.cache, { failed: live.failed }));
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

  await deferFirst(interaction, { ephemeral: true });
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
      pages: [page({ title: t(lang, 'suggest.title'), intro: failureLine(lang, t(lang, 'suggest.failed'), 'channel'), sections: [] })],
    });
  }
}

async function report(interaction, { lang }) {
  const text = (interaction.options.getString('text') ?? '').trim();
  await deferFirst(interaction, { ephemeral: true });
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
  const chunks = [];
  for (let index = 0; index < keys.length; index += 4) chunks.push(keys.slice(index, index + 4));
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    pages: chunks.map((chunk, index) =>
      page({
        title: index === 0 ? t(lang, 'badges.title') : t(lang, 'badges.list'),
        intro: t(lang, 'badges.intro'),
        sections: [
          section(t(lang, 'badges.list'), chunk.map((key) => `${S.mark} ${t(lang, `badges.${key}`)}`).join('\n')),
        ],
      }),
    ),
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
