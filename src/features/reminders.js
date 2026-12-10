// Personal reminders: read the time the member typed, save it, send a DM at the
// time, and give every waiting reminder its timer again after a restart.

import { t } from '../i18n.js';
import { card } from '../ui/embeds.js';
import { logError } from '../logger.js';

const MAX_MS = 7 * 24 * 60 * 60 * 1000;
const UNIT = { d: 86_400_000, h: 3_600_000, m: 60_000 };

// "20m", "2h", "1d", "1h30", "in 20 minutes", "2026-12-20 18:00", "20.12.2026 18:00".
// Returns { at } or { error: 'when' | 'past' | 'soon' | 'far' }.
export function parseWhen(input, now = Date.now()) {
  const raw = String(input ?? '').trim().toLowerCase();
  if (!raw) return { error: 'when' };

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})[ t](\d{1,2}):(\d{2})$/.exec(raw);
  const german = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})$/.exec(raw);
  if (iso || german) {
    const parts = iso
      ? [iso[1], iso[2], iso[3], iso[4], iso[5]]
      : [german[3], german[2], german[1], german[4], german[5]];
    const [year, month, day, hour, minute] = parts.map(Number);
    const at = Date.UTC(year, month - 1, day, hour, minute);
    const date = new Date(at);
    if (
      Number.isNaN(at) ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day ||
      date.getUTCHours() !== hour ||
      date.getUTCMinutes() !== minute
    ) {
      return { error: 'when' };
    }
    if (at <= now) return { error: 'past' };
    if (at - now > MAX_MS) return { error: 'far' };
    return { at };
  }

  const cleaned = raw
    .replace(/\bin\b/g, ' ')
    .replace(/minutes?|mins?/g, 'm')
    .replace(/hours?|hrs?/g, 'h')
    .replace(/days?/g, 'd')
    .replace(/[^0-9dhm]/g, '')
    // "1h30" means one hour and thirty minutes.
    .replace(/h(\d+)$/, 'h$1m');
  const match = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?$/.exec(cleaned);
  if (!match || !cleaned) return { error: 'when' };
  const ms =
    Number(match[1] ?? 0) * UNIT.d + Number(match[2] ?? 0) * UNIT.h + Number(match[3] ?? 0) * UNIT.m;
  if (ms < UNIT.m) return { error: 'soon' };
  if (ms > MAX_MS) return { error: 'far' };
  return { at: now + ms };
}

export function reminderCard(lang, reminder) {
  return card({
    lang,
    title: t(lang, 'remind.dmTitle'),
    intro: t(lang, 'remind.dmBody'),
    tone: 'ok',
    fields: [
      { name: t(lang, 'remind.fieldText'), value: String(reminder.text ?? '').slice(0, 1000) },
      { name: t(lang, 'remind.fieldWhen'), value: `<t:${Math.floor(Number(reminder.due ?? Date.now()) / 1000)}:R>`, inline: true },
    ],
  });
}

// Sends one DM. A closed DM is not an error for the bot, only for that member.
export async function deliverReminder(client, store, guildId, id, lang = 'en') {
  const reminder = store.reminder(guildId, id);
  if (!reminder || reminder.sent) return null;
  const user = await client?.users?.fetch?.(reminder.userId).catch(() => null);
  const sent = await user
    ?.send?.({ embeds: [reminderCard(lang, reminder)] })
    .then(() => true)
    .catch(() => false);
  store.markReminderSent(guildId, id, { delivered: Boolean(sent) });
  return Boolean(sent);
}

// One timer for one reminder. Never more than seven days.
export function scheduleReminder(client, store, guildId, id, lang = 'en') {
  const reminder = store.reminder(guildId, id);
  if (!reminder || reminder.sent) return null;
  const delay = Math.max(0, Math.min(MAX_MS, Number(reminder.due) - Date.now()));
  const timer = setTimeout(() => {
    deliverReminder(client, store, guildId, id, lang).catch((error) => logError('reminder', error));
  }, delay);
  timer.unref?.();
  return timer;
}

// After a restart: every reminder that is still waiting gets its timer again.
export function resumeReminders(client, store) {
  let count = 0;
  for (const [guildId, entry] of Object.entries(store?.data?.guilds ?? {})) {
    for (const reminder of entry.reminders ?? []) {
      if (reminder.sent) continue;
      scheduleReminder(client, store, guildId, reminder.id, entry.language ?? 'en');
      count += 1;
    }
  }
  return count;
}
