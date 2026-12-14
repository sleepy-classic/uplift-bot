// Ticket care (v1.28.0): a quiet ticket gets one line, then closes itself.
// Seven days with no message: one calm line. Seven more days: the room closes
// with "Closed itself after 14 days quiet." No message is ever sent twice.
import { t } from '../i18n.js';
import { card } from '../ui/embeds.js';
import { logError } from '../logger.js';
import { isTicketChannel } from './tickets.js';
import { CLOSE_REASONS } from './ticket-log.js';

export { CLOSE_REASONS };

export const QUIET_NUDGE_MS = 7 * 86_400_000;
export const QUIET_CLOSE_MS = 14 * 86_400_000;
export const CARE_KEY = 'ticketCare';


export function reasonLabel(lang, key) {
  return t(lang, `ticketClose.reason.${key}`);
}

// How long the room has been quiet, in milliseconds.
export function quietOf(room, now = Date.now()) {
  const last = Number(room?.lastAt ?? room?.openedAt ?? now);
  return Math.max(0, Number(now) - last);
}

// What the room needs now: nothing, one line, or the end.
export function careAction(room, now = Date.now()) {
  if (!room) return 'none';
  const quiet = quietOf(room, now);
  if (quiet >= QUIET_CLOSE_MS) return 'close';
  if (quiet >= QUIET_NUDGE_MS && !room.nudged) return 'nudge';
  return 'none';
}

// Locks the room for everyone and deletes it after the usual short wait.
async function closeQuietly(channel, { guild, lang, store, now }) {
  await channel
    .send({
      embeds: [card({ lang, title: t(lang, 'ticket.title'), intro: t(lang, 'ticketCare.closedSelf') })],
      allowedMentions: { parse: [] },
    })
    .catch((error) => logError('ticket care line', error));
  await channel.permissionOverwrites
    ?.edit?.(guild?.roles?.everyone?.id, { SendMessages: false }, { reason: 'Ticket care' })
    .catch(() => {});
  await channel
    .setTopic?.(t(lang, 'ticket.closedTopic', { reason: t(lang, 'ticketCare.reason') }), 'Ticket care')
    .catch(() => {});
  store?.ticketRoomClosed?.(guild?.id, channel.id);
  store?.ticketClosed?.(guild?.id, { answeredMs: null });
  const timer = setTimeout(() => {
    channel.delete('Ticket closed after 14 quiet days').catch((error) => logError('ticket care delete', error));
  }, 10 * 60 * 1000);
  timer.unref?.();
  return { at: now };
}

// One pass over every open ticket. Returns what it did, for a log line or a test.
export async function carePass({ guild, store, now = Date.now(), lang = 'en' } = {}) {
  const done = [];
  if (!guild || !store) return done;
  const channels = [...(guild.channels?.cache?.values?.() ?? [])];
  for (const channel of channels) {
    if (!isTicketChannel(channel)) continue;
    const room = store.ticketRoom?.(guild.id, channel.id) ?? null;
    if (!room) continue;
    const action = careAction(room, now);
    if (action === 'nudge') {
      try {
        await channel.send({
          embeds: [card({ lang, title: t(lang, 'ticket.title'), intro: t(lang, 'ticketCare.stillOpen') })],
          allowedMentions: { parse: [] },
        });
      } catch (error) {
        logError('ticket care nudge', error);
        continue;
      }
      store.ticketNudged?.(guild.id, channel.id, now);
      done.push({ channelId: channel.id, action });
    } else if (action === 'close') {
      await closeQuietly(channel, { guild, lang, store, now });
      done.push({ channelId: channel.id, action });
    }
  }
  return done;
}
