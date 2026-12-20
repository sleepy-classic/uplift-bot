// /build and /upgrade are started by the shared flow in src/features/flow.js,
// which runs before the handler. The two handlers exist so the registry is
// complete, and if the flow did not start, the member gets one clear line.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { replyPanel } from '../ui/panel.js';
import { card, errorCard } from '../ui/embeds.js';
import { permissionError } from '../guards.js';
import { failureSpec } from '../features/failure.js';

const E = MessageFlags.Ephemeral;

function again(lang) {
  return failureSpec(lang, 'expired');
}

// One guild setting in plain words: the 16+ confirmation before build is on by
// default. An admin can turn it off; the confirmation records stay untouched.
async function ageGateSetting(interaction, { lang, store }) {
  const failLang = lang;
  const denied = permissionError(interaction.member, 'ManageGuild', failLang);
  if (denied) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'ageGate.cannotChange'))], flags: E });
  }
  const raw = String(interaction.options?.getString?.('state') ?? '').trim().toLowerCase();
  const current = typeof store?.ageGateEnabled === 'function' ? store.ageGateEnabled(interaction.guildId) : true;
  const changed = raw === 'on' || raw === 'off';
  if (changed && typeof store?.setAgeGate === 'function') store.setAgeGate(interaction.guildId, raw === 'on');
  const enabled = changed ? raw === 'on' : current;
  const state = enabled ? t(lang, 'ageGate.settingOn') : t(lang, 'ageGate.settingOff');
  const embed = card({
    lang,
    title: t(lang, 'ageGate.settingTitle'),
    intro: changed ? t(lang, 'ageGate.settingChanged', { state }) : t(lang, 'ageGate.settingLabel'),
    tone: changed ? 'ok' : 'calm',
    fields: [
      { name: t(lang, 'ageGate.settingLabel'), value: state, inline: true },
      { name: t(lang, 'common.note'), value: t(lang, enabled ? 'ageGate.settingOnLine' : 'ageGate.settingOffLine') },
    ],
  });
  return interaction.reply({ embeds: [embed], flags: E });
}

export const handlers = {
  build: async (interaction, { lang }) => replyPanel(interaction, again(lang)),
  upgrade: async (interaction, { lang }) => replyPanel(interaction, again(lang)),
  'age-gate': ageGateSetting,
};
