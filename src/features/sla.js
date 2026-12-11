// Piece 41: the SLA timer.
// A ticket that waits too long for a first answer gets one calm ping in its
// room, with the staff role mentioned. Each ticket is pinged once; a second
// tick never repeats it. The rules are pure, so a test needs no Discord.

import { t } from '../i18n.js';
import { S, mono } from '../ui/theme.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';
import { findRole } from '../setup.js';
import { logError } from '../logger.js';

export const SLA_MINUTES = 15;
export const SLA_MS = SLA_MINUTES * 60 * 1000;
export const SLA_TICK_MS = 5 * 60 * 1000;

// The rooms that wait too long: open, no first answer, not pinged yet.
export function dueForPing(rooms = {}, { now = Date.now(), slaMs = SLA_MS } = {}) {
  const out = [];
  for (const [channelId, room] of Object.entries(rooms ?? {})) {
    if (!room || room.answered || room.slaAt) continue;
    const opened = Number(room.openedAt ?? 0);
    if (!opened) continue;
    if (now - opened < slaMs) continue;
    out.push({
      channelId,
      userId: String(room.userId ?? ''),
      openedAt: opened,
      minutes: Math.max(1, Math.round((now - opened) / 60_000)),
    });
  }
  return out.sort((a, b) => a.openedAt - b.openedAt);
}

export function slaSpec(lang, { minutes = SLA_MINUTES, channel = null, mention = '' } = {}) {
  return {
    lang,
    image: 'support',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'sla.title'),
        intro: t(lang, 'sla.intro'),
        sections: [
          section(t(lang, 'sla.channel'), channel ? `<#${channel}>` : t(lang, 'common.none')),
          section(t(lang, 'sla.line', { minutes: mono(String(minutes)) }), mention || t(lang, 'sla.ping')),
        ],
      }),
    ],
  };
}

// One pass over every room of one guild. A closed or answered room is left alone.
export async function slaPass({ guild, store, lang = 'en', now = Date.now() } = {}) {
  if (!guild || !store) return { pinged: 0, skipped: 0 };
  const rooms = store.ticketRoomList?.(guild.id) ?? {};
  const due = dueForPing(rooms, { now });
  if (due.length === 0) return { pinged: 0, skipped: 0 };
  const staffRole = findRole(guild, 'Admin');
  const mention = staffRole ? `<@&${staffRole.id}>` : t(lang, 'sla.ping');
  let pinged = 0;

  for (const entry of due) {
    const channel =
      guild.channels?.cache?.get?.(entry.channelId) ??
      (await guild.channels?.fetch?.(entry.channelId).catch(() => null));
    if (!channel?.send) {
      store.ticketSlaMark?.(guild.id, entry.channelId, now);
      continue;
    }
    const payload = buildPanelPayload(
      slaSpec(lang, { minutes: entry.minutes, channel: entry.channelId, mention }),
      0,
      null,
    );
    try {
      // A components v2 message carries no content. The mention is in the panel.
      await channel.send({ ...payload, allowedMentions: { parse: staffRole ? ['roles'] : [] } });
      store.ticketSlaMark(guild.id, entry.channelId, now);
      pinged += 1;
    } catch (error) {
      logError('sla ping', error);
      store.ticketSlaMark?.(guild.id, entry.channelId, now);
    }
  }
  return { pinged, skipped: due.length - pinged };
}
