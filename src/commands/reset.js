// /server-reset and /server-reset-cancel. Owner only: the server owner, an
// administrator, or the bot owner from BOT_OWNER_ID. The reset shows its plan
// first and asks for the word RESET before it removes anything.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { isAdmin } from '../guards.js';
import { buildPanelPayload, page, PANEL_FLAGS } from '../ui/panel.js';
import { registerPage } from '../ui/pages.js';
import { buildResetPlan, resetPlanSpec } from '../features/server-reset.js';

// A one-page notice in the house look.
export function resetNoticeSpec(lang, text, title = null) {
  return {
    lang,
    image: 'support',
    picture: 'small',
    pages: [page({ title: title ?? t(lang, 'reset.title'), intro: text, sections: [] })],
  };
}

export function mayReset(interaction, { botOwnerId = config.botOwnerId } = {}) {
  if (botOwnerId && String(interaction.user?.id) === String(botOwnerId)) return true;
  return isAdmin(interaction.member);
}

async function serverReset(interaction, { lang, manifest }) {
  if (!mayReset(interaction)) {
    return interaction.reply({
      ...buildPanelPayload(resetNoticeSpec(lang, t(lang, 'reset.notOwner')), 0, null),
      flags: PANEL_FLAGS | MessageFlags.Ephemeral,
    });
  }

  const plan = buildResetPlan(interaction.guild, manifest, interaction.guildId);
  const id = registerPage({
    kind: 'reset',
    userId: interaction.user.id,
    pages: 1,
    data: { plan, lang, guildId: interaction.guildId },
    render: () => buildPanelPayload(resetPlanSpec(lang, plan, id), 0, null),
  });

  return interaction.reply({
    ...buildPanelPayload(resetPlanSpec(lang, plan, id), 0, null),
    flags: PANEL_FLAGS | MessageFlags.Ephemeral,
  });
}

async function serverResetCancel(interaction, { lang, store }) {
  if (!mayReset(interaction)) {
    return interaction.reply({
      ...buildPanelPayload(resetNoticeSpec(lang, t(lang, 'reset.notOwner')), 0, null),
      flags: PANEL_FLAGS | MessageFlags.Ephemeral,
    });
  }
  const had = store?.clearResetPending?.(interaction.guildId) ?? false;
  return interaction.reply({
    ...buildPanelPayload(resetNoticeSpec(lang, had ? t(lang, 'reset.cancelled') : t(lang, 'reset.nothing')), 0, null),
    flags: PANEL_FLAGS | MessageFlags.Ephemeral,
  });
}

export const handlers = { 'server-reset': serverReset, 'server-reset-cancel': serverResetCancel };
