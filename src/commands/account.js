// v1.11.0: the member's own account and the owner's health page.
// /link, /my-sites, /my-builds, /unlink and /health.

import { PermissionFlagsBits } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { VERSION } from '../ui/theme.js';
import { askConfirm } from '../ui/components.js';
import { replyPanel } from '../ui/panel.js';
import { uplink } from '../features/upl-api.js';
import { envReport, healthSpec } from '../features/health.js';
import { cacheStats as checkCacheStats } from '../features/quick-check.js';
import { checkReadiness, readinessSpec } from '../features/preflight.js';
import { isStaff } from '../guards.js';
import {
  plainReply,
  showLinkHint,
  showMyBuilds,
  showMySites,
  unlinkFlow,
} from '../features/link.js';
import { showMyData } from '../features/my-data.js';

function isOwner(interaction) {
  const id = String(interaction.user?.id ?? '');
  if (config.botOwnerId && id === String(config.botOwnerId)) return true;
  if (interaction.guild?.ownerId && String(interaction.guild.ownerId) === id) return true;
  return Boolean(interaction.member?.permissions?.has?.(PermissionFlagsBits.Administrator));
}

async function link(interaction, { lang }) {
  return showLinkHint(interaction, { lang });
}

async function mySites(interaction, { lang, store }) {
  return showMySites(interaction, { lang, store });
}

async function myBuilds(interaction, { lang, store }) {
  return showMyBuilds(interaction, { lang, store });
}

async function mydata(interaction, { lang, store }) {
  return showMyData(interaction, { lang, store });
}

async function unlink(interaction, { lang, store }) {
  const confirmed = await askConfirm(interaction, {
    lang,
    title: t(lang, 'unlink.title'),
    body: t(lang, 'unlink.body'),
    confirmLabel: t(lang, 'unlink.confirm'),
    cancelLabel: t(lang, 'common.cancel'),
  });
  if (!confirmed) return undefined;
  return unlinkFlow(interaction, { lang, store });
}

async function health(interaction, { lang, store, stats, live, client }) {
  // v1.18.0: `check` is for staff. It shows what the bot cannot do, in private,
  // at any time. With nothing missing it says that all is ready.
  if (interaction.options?.getBoolean?.('check')) {
    if (!isStaff(interaction.member)) return plainReply(interaction, t(lang, 'health.ownerOnly'));
    return replyPanel(interaction, {
      ...readinessSpec(lang, checkReadiness({ guild: interaction.guild ?? null })),
      ephemeral: true,
    });
  }
  if (!isOwner(interaction)) return plainReply(interaction, t(lang, 'health.ownerOnly'));

  const snapshot = stats?.snapshot?.() ?? {};
  const startedAt = Number(snapshot.startedAt ?? 0);
  const upl = uplink.health();
  const statsHealth = live?.health?.() ?? { at: null };
  const apis = [
    { name: t(lang, 'health.apiMe'), at: upl.lastOk?.me ?? null },
    { name: t(lang, 'health.apiExchange'), at: upl.lastOk?.exchange ?? null },
    { name: t(lang, 'health.apiUnlink'), at: upl.lastOk?.unlink ?? null },
    { name: t(lang, 'health.apiStats'), at: statsHealth.at ?? null },
  ];

  return replyPanel(interaction, {
    ...healthSpec(lang, {
      version: VERSION,
      uptimeMs: startedAt > 0 ? Date.now() - startedAt : 0,
      commands: Number(client?.commands?.size ?? interaction.client?.commands?.size ?? 0),
      memory: process.memoryUsage(),
      env: envReport(process.env),
      errors: stats?.errors?.(10) ?? [],
      apis,
      linked: store?.linkedCount?.(interaction.guildId) ?? 0,
      // v1.31.0: the measured reply time and the site check cache.
      speed: stats?.speed?.() ?? null,
      cache: checkCacheStats(),
    }),
    ephemeral: true,
  });
}

export const handlers = {
  link,
  'my-sites': mySites,
  'my-builds': myBuilds,
  mydata,
  unlink,
  health,
};
