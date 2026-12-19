// One place for commands and flows that call the network before they answer.
// Discord drops any interaction that is not answered inside three seconds.
// A deferred reply is editable for fifteen minutes; the longest network wait
// in the bot is the twenty second site build/upgrade call, so no work can
// outrun that window. There is no keepalive timer and no fake progress bar.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';

export const DEFER_WINDOW_MS = 15 * 60 * 1000;
export const LONGEST_NETWORK_WAIT_MS = 20_000;
export const E = MessageFlags.Ephemeral;

// Defers once, with the same ephemeral flag the reply had before.
// A test double without deferReply keeps the old direct reply path.
export async function deferFirst(interaction, { ephemeral = false } = {}) {
  if (!interaction || interaction.deferred || interaction.replied) return false;
  if (typeof interaction.deferReply !== 'function') return false;
  try {
    if (ephemeral) await interaction.deferReply({ flags: E });
    else await interaction.deferReply();
    return true;
  } catch {
    return false;
  }
}

// Edits the deferred reply, or replies when the interaction was never deferred.
export async function replyAfter(interaction, payload) {
  if (interaction?.deferred && typeof interaction.editReply === 'function') return interaction.editReply(payload);
  if (interaction?.replied && typeof interaction.followUp === 'function') return interaction.followUp(payload);
  return interaction.reply(payload);
}

// Defers a component update in place. It skips an interaction already answered.
// A test double without deferUpdate keeps the old update path.
export async function deferUpdateFirst(interaction) {
  if (!interaction || interaction.deferred || interaction.replied) return false;
  if (typeof interaction.deferUpdate !== 'function') return false;
  try {
    await interaction.deferUpdate();
    return true;
  } catch {
    return false;
  }
}

// Edits the message after a deferred update, or updates it when not deferred.
export async function updateAfter(interaction, payload) {
  if (interaction?.deferred && typeof interaction.editReply === 'function') return interaction.editReply(payload);
  if (interaction?.replied) return replyAfter(interaction, payload);
  if (typeof interaction?.update === 'function') return interaction.update(payload);
  return replyAfter(interaction, payload);
}

// One short next step in plain words, after a failed deferred call.
export function nextStep(lang, key = 'retry') {
  return t(lang, `network.next.${key}`);
}

export function failureLine(lang, what, key = 'retry') {
  return `${what} ${nextStep(lang, key)}`;
}
