// /event makes a real Discord scheduled event and announces it. /events lists
// the next five, two per page, with the number of people who said yes.

import { GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { deferFirst } from '../features/network-reply.js';
import { findChannel } from '../setup.js';
import { logError } from '../logger.js';
import { S, mono } from '../ui/theme.js';
import { linkButton } from '../ui/components.js';
import { buildPanelPayload, buttonRow, page, replyPanel, section } from '../ui/panel.js';

const PAGE_SIZE = 2;
const E = MessageFlags.Ephemeral;

// "2026-12-20 18:00", "20.12.2026 18:00" or a full date string. Times are UTC.
export function parseStart(text) {
  const clean = String(text ?? '').trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(clean);
  if (match) {
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])));
  }
  match = /^(\d{2})\.(\d{2})\.(\d{4})[ ](\d{2}):(\d{2})$/.exec(clean);
  if (match) {
    return new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4]), Number(match[5])));
  }
  const date = new Date(clean);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function eventLink(guildId, eventId) {
  return `https://discord.com/events/${guildId}/${eventId}`;
}

export function eventSpec(lang, { guildId, title, start, place, description, link }) {
  return {
    lang,
    image: 'banner',
    footer: `${S.dot} ${t(lang, 'events.footer')}`,
    pages: [
      page({
        title: t(lang, 'events.cardTitle', { title: String(title).slice(0, 80) }),
        intro: t(lang, 'events.cardIntro'),
        sections: [
          section(t(lang, 'events.fieldWhen'), `<t:${Math.floor(start.getTime() / 1000)}:f> ${S.dot} <t:${Math.floor(start.getTime() / 1000)}:R>`),
          section(t(lang, 'events.fieldPlace'), String(place).slice(0, 200)),
          section(t(lang, 'events.fieldAbout'), String(description || t(lang, 'common.none')).slice(0, 600)),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'events.open'), link ?? eventLink(guildId, '')))],
  };
}

export function eventsSpec(lang, list, guildName = '') {
  const pages = [];
  for (let index = 0; index < list.length; index += PAGE_SIZE) {
    const chunk = list.slice(index, index + PAGE_SIZE);
    const sections = chunk.map((event, offset) => {
      const place = `${S.arrow} ${t(lang, 'events.yes', { count: mono(String(event.userCount ?? 0)) })} ${S.dot} <t:${Math.floor(event.scheduledStartTimestamp / 1000)}:R>`;
      const body = place;
      return { label: `${index + offset + 1}. ${String(event.name).slice(0, 70)}`, value: body, thumbnail: null };
    });
    pages.push(
      page({
        title: t(lang, 'events.title'),
        intro: t(lang, 'events.intro'),
        sections,
      }),
    );
  }
  if (pages.length === 0) {
    pages.push(page({ title: t(lang, 'events.title'), intro: t(lang, 'events.none'), sections: [] }));
  }
  return {
    lang,
    image: 'banner',
    footer: `${S.dot} ${guildName || t(lang, 'events.footer')}`,
    pages,
    buttons: [buttonRow(linkButton(t(lang, 'links.site'), 'https://uplift-nro00c.freebuff.site'))],
  };
}

async function event(interaction, { lang }) {
  const title = (interaction.options.getString('title') ?? '').trim();
  const startText = (interaction.options.getString('start') ?? '').trim();
  const place = (interaction.options.getString('place') ?? '').trim();
  const description = (interaction.options.getString('description') ?? '').trim();
  const start = parseStart(startText);

  if (!title || !place || !start) {
    return replyPanel(interaction, {
      lang,
      image: 'banner',
      ephemeral: true,
      pages: [
        page({
          title: t(lang, 'events.title'),
          intro: t(lang, 'events.badInput'),
          sections: [section(t(lang, 'events.fieldWhen'), t(lang, 'events.example'))],
        }),
      ],
    });
  }
  if (start.getTime() < Date.now() + 60_000) {
    return replyPanel(interaction, {
      lang,
      image: 'banner',
      ephemeral: true,
      pages: [page({ title: t(lang, 'events.title'), intro: t(lang, 'events.tooSoon'), sections: [] })],
    });
  }

  await deferFirst(interaction, { ephemeral: true });
  let created = null;
  try {
    created = await interaction.guild.scheduledEvents.create({
      name: title.slice(0, 100),
      scheduledStartTime: start,
      privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
      entityType: GuildScheduledEventEntityType.External,
      entityMetadata: { location: place.slice(0, 100) },
      description: description.slice(0, 1000),
      reason: `Created by ${interaction.user.tag}`,
    });
  } catch (error) {
    logError('/event', error);
    return replyPanel(interaction, {
      lang,
      image: 'banner',
      ephemeral: true,
      pages: [page({ title: t(lang, 'events.title'), intro: t(lang, 'events.failed'), sections: [] })],
    });
  }

  const link = eventLink(interaction.guildId, created.id);
  const channel = await findChannel(interaction.guild, 'announcements');
  const card = eventSpec(lang, {
    guildId: interaction.guildId,
    title,
    start,
    place,
    description,
    link,
  });

  let posted = true;
  if (channel?.send) {
    await channel
      .send({ ...buildPanelPayload(card, 0, null), allowedMentions: { parse: [] } })
      .catch((error) => {
        posted = false;
        logError('event card', error);
      });
  } else {
    posted = false;
  }

  return replyPanel(interaction, {
    lang,
    image: 'banner',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'events.createdTitle'),
        intro: posted ? t(lang, 'events.created', { channel: `<#${channel.id}>` }) : t(lang, 'events.createdNoPost'),
        sections: [
          section(t(lang, 'events.fieldWhen'), `<t:${Math.floor(start.getTime() / 1000)}:f> ${S.dot} <t:${Math.floor(start.getTime() / 1000)}:R>`),
          section(t(lang, 'events.fieldPlace'), place.slice(0, 200)),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'events.open'), link))],
  });
}

async function events(interaction, { lang }) {
  await deferFirst(interaction);
  const all = await interaction.guild.scheduledEvents.fetch().catch(() => null);
  const now = Date.now();
  const list = [...(all?.values?.() ?? [])]
    .filter((entry) => Number(entry.scheduledStartTimestamp ?? 0) > now)
    .sort((a, b) => a.scheduledStartTimestamp - b.scheduledStartTimestamp)
    .slice(0, 5);
  return replyPanel(interaction, eventsSpec(lang, list, interaction.guild.name));
}

export const handlers = { event, events };

export { E };
