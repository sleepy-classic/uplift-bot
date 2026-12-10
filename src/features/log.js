// Sends every moderator action to #mod-log, in the same design as the rest.

import { card } from '../ui/embeds.js';
import { t } from '../i18n.js';
import { findChannel } from '../setup.js';
import { logError } from '../logger.js';

export const COLORS = {
  mod: 0xc08a2e,
  automod: 0x82622a,
  ok: 0x4f8a5b,
  bad: 0xb04a3f,
  info: 0xc08a2e,
};

export async function logAction(guild, { tone = 'quiet', title, description, fields = [] }, lang = 'en') {
  if (!guild) return;
  try {
    const channel = await findChannel(guild, 'mod-log');
    if (!channel) return;
    const clean = fields
      .filter((item) => item && item.value !== undefined && item.value !== null && String(item.value).length > 0)
      .slice(0, 20)
      .map((item) => ({
        name: String(item.name).slice(0, 240),
        value: String(item.value).slice(0, 1000),
        inline: Boolean(item.inline),
      }));
    const embed = card({
      lang,
      title: title ?? t(lang, 'log.title'),
      intro: description ? String(description).slice(0, 300) : undefined,
      tone,
      fields: clean,
    });
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    logError('mod-log send', error);
  }
}
