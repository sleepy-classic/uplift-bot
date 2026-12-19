// v1.11.0: the member's own account.
// Linking with a six-digit code, the member's published sites and recent builds,
// and the unlink. Every answer is ephemeral and in the panel look.
// The code goes to the site once. It never comes back, never in a reply.

import {
  ActionRowBuilder,
  MessageFlags,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { S, formatNumber, mono } from '../ui/theme.js';
import { linkButton, primaryButton, row } from '../ui/components.js';
import { card } from '../ui/embeds.js';
import { buildPanelPayload, page, replyPanel, section } from '../ui/panel.js';
import { uplink } from './upl-api.js';
import { deferFirst, failureLine, nextStep } from './network-reply.js';

export const LINK_MODAL = 'link:code';
export const LINK_START = 'link:start';
export const LINK_OPEN_MODAL = 'link:open-modal';
export const SITES_PER_PAGE = 2;
export const BUILDS_SHOWN = 8;

export function accountUrl() {
  return `${config.siteUrl}/account`;
}

export function buildUrl() {
  return `${config.siteUrl}/build`;
}

// One field, six digits. Nothing else is asked.
export function linkModal(lang) {
  return {
    customId: LINK_MODAL,
    title: t(lang, 'link.modalTitle').slice(0, 45),
    components: [
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('code')
          .setLabel(t(lang, 'link.fieldLabel').slice(0, 45))
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('123456')
          .setMinLength(6)
          .setMaxLength(6)
          .setRequired(true),
      ),
    ],
  };
}

// v1.30.0: one calm card, never a plain line. The last argument may be the
// language; the other arguments are buttons.
export function plainReply(interaction, text, ...rest) {
  const lang = typeof rest.at(-1) === 'string' ? rest.pop() : 'en';
  const buttons = rest.filter(Boolean);
  const payload = {
    embeds: [card({ lang, title: t(lang, 'common.note'), fields: [{ name: t(lang, 'common.detail'), value: String(text) }] })],
    flags: MessageFlags.Ephemeral,
  };
  if (buttons.length > 0) payload.components = [row(...buttons)];
  if (interaction.deferred && typeof interaction.editReply === 'function') return interaction.editReply(payload);
  if (interaction.replied) {
    const { flags, ...rest } = payload;
    return interaction.followUp(rest);
  }
  return interaction.reply(payload);
}

// ---------------------------------------------------------------- the panels

export function linkSpec(lang) {
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'link.title'),
        intro: t(lang, 'link.intro'),
        sections: [section(t(lang, 'link.where'), t(lang, 'link.whereLine'))],
      }),
    ],
    buttons: [
      row(primaryButton(LINK_OPEN_MODAL, t(lang, 'link.enter')), linkButton(t(lang, 'link.openAccount'), accountUrl())),
    ],
  };
}

export function linkedSpec(lang, { name = '', sites = 0 } = {}) {
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'link.okTitle'),
        intro: `**${S.mark} ${t(lang, 'link.okGold')}**`,
        sections: [
          section(t(lang, 'link.linkedAs'), name || t(lang, 'link.noName')),
          section(t(lang, 'link.sitesCount'), mono(String(formatNumber(sites)))),
        ],
      }),
    ],
    buttons: [row(linkButton(t(lang, 'linkDot.mySites'), config.siteUrl))],
  };
}

export function siteAddress(site) {
  return site?.url || `${config.siteUrl}/s/${site?.slug ?? ''}`;
}

export function siteSection(lang, site) {
  const badge = site.live ? `${S.tick} ${t(lang, 'mySites.live')}` : `${S.cross} ${t(lang, 'mySites.offline')}`;
  return section(
    site.title || site.slug || t(lang, 'mySites.unnamed'),
    [
      `${S.arrow} ${siteAddress(site)}`,
      `${mono(formatNumber(site.views))} ${t(lang, 'mySites.views')} ${S.dot} ${t(lang, 'mySites.version', {
        version: site.version,
      })} ${S.dot} ${badge}`,
    ].join('\n'),
  );
}

// Two sites per page, with one Open button for each of them.
export function mySitesSpec(lang, { sites = [], perPage = SITES_PER_PAGE } = {}) {
  if (sites.length === 0) {
    return {
      lang,
      image: 'sites',
      picture: 'small',
      pages: [
        page({ title: t(lang, 'mySites.title'), intro: t(lang, 'mySites.empty'), sections: [] }),
      ],
      buttons: [row(linkButton(t(lang, 'mySites.build'), buildUrl()))],
    };
  }

  const pages = [];
  for (let index = 0; index < sites.length; index += perPage) {
    const chunk = sites.slice(index, index + perPage);
    pages.push(
      page({
        title: t(lang, 'mySites.title'),
        intro: t(lang, 'mySites.intro'),
        sections: chunk.map((site) => siteSection(lang, site)),
        buttons: [
          row(...chunk.map((site) => linkButton(t(lang, 'mySites.open'), siteAddress(site)))),
        ],
      }),
    );
  }

  return { lang, image: 'sites', picture: 'small', pages, buttons: [] };
}

export function buildLine(lang, build) {
  const at = Date.parse(String(build.createdAt ?? ''));
  const when = Number.isFinite(at) ? `<t:${Math.floor(at / 1000)}:R>` : t(lang, 'live.none');
  return `${S.mark} ${mono(String(build.score))} ${S.dot} ${build.style || t(lang, 'myBuilds.noStyle')} ${S.dot} ${when}`;
}

export function myBuildsSpec(lang, { builds = [], limit = BUILDS_SHOWN } = {}) {
  if (builds.length === 0) {
    return {
      lang,
      image: 'sites',
      picture: 'small',
      pages: [
        page({ title: t(lang, 'myBuilds.title'), intro: t(lang, 'myBuilds.empty'), sections: [] }),
      ],
      buttons: [row(linkButton(t(lang, 'myBuilds.build'), buildUrl()))],
    };
  }

  const lines = builds.slice(0, limit).map((build) => buildLine(lang, build)).join('\n');
  return {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'myBuilds.title'),
        intro: t(lang, 'myBuilds.intro'),
        sections: [section(t(lang, 'common.list'), lines)],
      }),
    ],
    buttons: [row(linkButton(t(lang, 'myBuilds.open'), buildUrl()))],
  };
}

export function unlinkSpec(lang, { done = true } = {}) {
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'unlink.title'),
        intro: done ? t(lang, 'unlink.done') : t(lang, 'unlink.notLinked'),
        sections: done ? [section(t(lang, 'unlink.still'), t(lang, 'unlink.stillLine'))] : [],
      }),
    ],
  };
}

// ---------------------------------------------------------------- the flows

// One panel, also over an older reply (the confirm card of /unlink).
// Content and embeds are cleared, so a card never mixes two layouts.
async function sendPanel(interaction, spec, { ephemeral = true } = {}) {
  const payload = { ...buildPanelPayload(spec, 0, null) };
  if (ephemeral) payload.flags = payload.flags | MessageFlags.Ephemeral;
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({ ...payload, content: '', embeds: [] });
  }
  return interaction.reply(payload);
}

export async function showLinkHint(interaction, { lang }) {
  return replyPanel(interaction, { ...linkSpec(lang), ephemeral: true });
}

// The profile shows the linked mark from the store, so it never waits on the
// site. This refreshes that line in the background: a failure changes nothing.
export async function refreshLink(store, guildId, userId, api = uplink) {
  try {
    const view = await api.me(userId);
    if (view.ok) {
      store?.setLink?.(guildId, userId, {
        name: view.account?.name ?? '',
        sites: view.sites.length,
        builds: view.builds?.length ?? 0,
      });
    } else if (view.reason === 'none') {
      store?.clearLink?.(guildId, userId);
    }
  } catch {
    // The profile works without the site.
  }
  return Boolean(store?.isLinked?.(guildId, userId));
}

// The one place a code is used. It is not logged and not stored.
export async function linkWithCode(interaction, { lang, store, code, api = uplink }) {
  await deferFirst(interaction, { ephemeral: true });
  const result = await api.exchange(code, interaction.user.id, interaction.user.username);
  if (!result.ok) {
    if (result.reason === 'code') return plainReply(interaction, t(lang, 'link.badCode'), lang);
    if (result.reason === 'noKey') return plainReply(interaction, failureLine(lang, t(lang, 'link.notReady'), 'setup'), lang);
    return plainReply(interaction, t(lang, 'link.busy'), lang);
  }
  store?.setLink?.(interaction.guildId, interaction.user.id, {
    name: result.account?.name ?? '',
    sites: result.sites.length,
    builds: result.builds?.length ?? 0,
  });
  return sendPanel(interaction, linkedSpec(lang, { name: result.account?.name, sites: result.sites.length }));
}

export async function showMySites(interaction, { lang, store, api = uplink, force = false } = {}) {
  await deferFirst(interaction, { ephemeral: true });
  const view = await api.me(interaction.user.id, { force });
  if (!view.ok) {
    if (view.reason === 'none') {
      return plainReply(
        interaction,
        t(lang, 'mySites.noneLine'),
        primaryButton(LINK_START, t(lang, 'linkDot.connect')),
        lang,
      );
    }
    if (view.reason === 'noKey') return plainReply(interaction, failureLine(lang, t(lang, 'link.notReady'), 'setup'), lang);
    return plainReply(interaction, t(lang, 'mySites.failed'), lang);
  }

  store?.setLink?.(interaction.guildId, interaction.user.id, {
    name: view.account?.name ?? '',
    sites: view.sites.length,
    builds: view.builds?.length ?? 0,
  });
  return replyPanel(interaction, { ...mySitesSpec(lang, { sites: view.sites }), ephemeral: true });
}

export async function showMyBuilds(interaction, { lang, store, api = uplink, force = false } = {}) {
  await deferFirst(interaction, { ephemeral: true });
  const view = await api.me(interaction.user.id, { force });
  if (!view.ok) {
    if (view.reason === 'none') {
      return plainReply(
        interaction,
        t(lang, 'myBuilds.noneLine'),
        primaryButton(LINK_START, t(lang, 'linkDot.connect')),
      );
    }
    if (view.reason === 'noKey') return plainReply(interaction, failureLine(lang, t(lang, 'link.notReady'), 'setup'), lang);
    return plainReply(interaction, t(lang, 'myBuilds.failed'), lang);
  }

  store?.setLink?.(interaction.guildId, interaction.user.id, {
    name: view.account?.name ?? '',
    sites: view.sites.length,
    builds: view.builds?.length ?? 0,
  });
  return replyPanel(interaction, { ...myBuildsSpec(lang, { builds: view.builds }), ephemeral: true });
}

export async function unlinkFlow(interaction, { lang, store, api = uplink } = {}) {
  await deferFirst(interaction, { ephemeral: true });
  const result = await api.unlink(interaction.user.id);
  if (!result.ok) {
    if (result.reason === 'none') {
      store?.clearLink?.(interaction.guildId, interaction.user.id);
      return sendPanel(interaction, unlinkSpec(lang, { done: false }));
    }
    if (result.reason === 'noKey') return plainReply(interaction, failureLine(lang, t(lang, 'link.notReady'), 'setup'), lang);
    return plainReply(interaction, t(lang, 'unlink.failed'), lang);
  }
  store?.clearLink?.(interaction.guildId, interaction.user.id);
  return sendPanel(interaction, unlinkSpec(lang, { done: true }));
}
