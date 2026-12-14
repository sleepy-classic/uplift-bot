// v1.20.0: a member drops a link in #show-your-site and the bot checks it.
//
// One private thread per link. One check per link per 24 hours. No link, a
// link that is not http, a bot or a staff member: no thread, no answer.
// A failed check gets one honest line, never a score that was not measured.

import { ChannelType } from 'discord.js';
import { t } from '../i18n.js';
import { scoreSite } from '../score.js';
import { firstUrl } from './assistant.js';
import { buildPanelPayload } from '../ui/panel.js';
import { card } from '../ui/embeds.js';
import { S } from '../ui/theme.js';
import { isStaff } from '../guards.js';
import { logError } from '../logger.js';
import { hostOf, roomAgainSpec, roomFailSpec, roomScoreSpec } from './room-cards.js';
import { rememberLink } from './room-buttons.js';
import { roomWeek, saveCheck, windowOf } from './room-store.js';

export { CHECKS_KEY, WEEKS_KEY, WINDOW_MS, checkKey, lastCheck, roomWeek, saveCheck, weekKey, windowOf } from './room-store.js';

export const ROOM = 'show-your-site';

// The one link of a message, or null. Only http and https count.
export function roomLink(text) {
  const raw = String(text ?? '');
  const url = firstUrl(raw);
  if (!url || !/^https?:\/\//i.test(String(url))) return null;
  // A mailto:, tel: or ftp: link is not an http link, so it gets no answer.
  if (!/https?:\/\//i.test(raw) && /\b(mailto|tel|ftp):/i.test(raw)) return null;
  return String(url);
}

// ------------------------------------------------------------------ the flow
// One message from the room, one answer. The test passes its own score.
export async function handleRoomMessage(message, { store = null, score = scoreSite, now = Date.now() } = {}) {
  const guildId = message?.guild?.id ?? message?.guildId ?? null;
  const channelName = String(message?.channel?.name ?? '').toLowerCase();
  if (channelName && channelName !== ROOM) return { handled: false, reason: 'room' };
  if (!message?.author || message.author.bot) return { handled: false, reason: 'bot' };
  const member = message.member ?? null;
  if (member && isStaff(member)) return { handled: false, reason: 'staff' };

  const url = roomLink(message.content ?? '');
  if (!url) return { handled: false, reason: 'nolink' };

  const lang = store?.language?.(guildId) ?? 'en';
  const window = windowOf({ store, guildId, url, now });
  const result = window.open
    ? await Promise.resolve()
        .then(() => score.call(null, url))
        .catch((error) => (logError('room check', error), { error: 'fetch' }))
    : null;
  const scoreValue = result && !result.error && Number.isFinite(Number(result.score)) ? Number(result.score) : null;

  let spec;
  if (!window.open) spec = roomAgainSpec(lang, window);
  else if (scoreValue === null) spec = roomFailSpec(lang, result ?? {});
  else spec = roomScoreSpec(lang, result, { ownerId: message.author.id });

  if (scoreValue !== null && window.open) saveCheck({ store, guildId, url, score: scoreValue, at: now });
  return { handled: true, reason: window.open ? (scoreValue === null ? 'failed' : 'checked') : 'again', url, spec, score: scoreValue };
}

// The whole turn: the thread, the card in it, and one line under the message.
export async function runRoom(message, { store = null, now = Date.now(), score = scoreSite } = {}) {
  const out = await handleRoomMessage(message, { store, score, now });
  if (!out.handled) return out;

  const lang = store?.language?.(message?.guild?.id ?? message?.guildId) ?? 'en';
  const thread = await ensureThread(message, out.url, lang);
  if (!thread) return { ...out, posted: false, reason: 'thread' };

  if (out.reason !== 'again') rememberLink(checkKey(out.url), out.url);
  const payload = buildPanelPayload(out.spec, 0, null);
  await thread.send(payload).catch((error) => logError('room check send', error));
  return { ...out, posted: true, threadId: thread.id };
}

// A private thread in the room, under the message. The bot says where it is.
async function ensureThread(message, url, lang = 'en') {
  if (message.thread?.send) return message.thread;
  const creator = message.channel?.threads?.create;
  if (!creator) return null;
  try {
    const thread = await message.channel.threads.create({
      name: `site-${hostOf(url)}`.replace(/[^a-z0-9-]+/gi, '-').slice(0, 90),
      type: ChannelType.PrivateThread,
      invitable: false,
      autoArchiveDuration: 1440,
      reason: `Site check for ${message.author?.id ?? 'a member'}`,
    });
    if (thread?.members?.add && message.author?.id) await thread.members.add(message.author.id).catch(() => {});
    // v1.30.0: the one gold card under the message, never a plain line.
    await message
      .reply?.({
        embeds: [
          card({
            lang,
            title: t(lang, 'room.title'),
            intro: t(lang, 'room.opened'),
            fields: [{ name: t(lang, 'room.thread'), value: `${S.arrow} <#${thread.id}>` }],
          }),
        ],
        allowedMentions: { parse: [] },
      })
      .catch(() => {});
    return thread;
  } catch (error) {
    logError('room thread', error);
    return null;
  }
}
