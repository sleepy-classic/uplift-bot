// One plain 16+ confirmation before the first /build or /upgrade in a guild.
// This is a button confirmation, never a birth date check. The record holds
// only the date and the way it was given, once per member per guild. Saying no
// stores nothing, so the gate comes back the next time the member asks.

import { ButtonStyle, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { actionButton, buttonRow, page, section } from '../ui/panel.js';

export const AGE_CONFIRM_ID = 'age:confirm';
export const AGE_DECLINE_ID = 'age:no';

const E = MessageFlags.Ephemeral;

export function ageGateEnabled(store, guildId) {
  if (!store || typeof store.ageGateEnabled !== 'function') return true;
  return Boolean(store.ageGateEnabled(guildId));
}

export function ageConfirmation(store, guildId, userId) {
  if (!store || typeof store.ageConfirmation !== 'function') return null;
  return store.ageConfirmation(guildId, userId) ?? null;
}

// A guild can turn the gate off. A member who confirmed once is never asked again.
export function needsAgeGate(store, guildId, userId) {
  if (!store || !guildId || !userId) return false;
  if (typeof store.ageGateEnabled !== 'function' || typeof store.ageConfirmation !== 'function') return false;
  if (!ageGateEnabled(store, guildId)) return false;
  return !ageConfirmation(store, guildId, userId);
}

export function recordAgeConfirmation(store, guildId, userId, at = Date.now()) {
  if (!store || typeof store.confirmAge !== 'function') return null;
  return store.confirmAge(guildId, userId, { at });
}

export function ageGateSpec(lang = 'en', { siteUrl = config.siteUrl } = {}) {
  const code = lang === 'de' ? 'de' : 'en';
  const privacy = `${String(siteUrl).replace(/\/+$/, '')}/privacy`;
  return {
    lang: code,
    image: 'sites',
    picture: 'small',
    togglePicture: false,
    ephemeral: true,
    pages: [
      page({
        title: t(code, 'ageGate.title'),
        intro: t(code, 'ageGate.intro'),
        sections: [
          section(t(code, 'ageGate.storesLabel'), t(code, 'ageGate.storesLine')),
          section(t(code, 'ageGate.moreLabel'), t(code, 'ageGate.moreLine', { url: privacy })),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(AGE_CONFIRM_ID, t(code, 'ageGate.confirm'), ButtonStyle.Primary),
        actionButton(AGE_DECLINE_ID, t(code, 'ageGate.decline'), ButtonStyle.Secondary),
      ),
    ],
  };
}

export function ageDeclinePayload(lang = 'en') {
  const code = lang === 'de' ? 'de' : 'en';
  return { content: t(code, 'ageGate.declined'), flags: E };
}
