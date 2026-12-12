// Piece 42: the public status card.
// Three parts, one look: the site, the assistant and the wall. Each line says
// up or down and when it was last checked. The card works in a channel (the
// command posts it) and from a button that posts it in the same channel.
//
// The view is a pure function of what the bot already knows. No new request is
// made on a press, so the card is never slower than the button.

import { ButtonStyle } from 'discord.js';
import { t } from '../i18n.js';
import { S, formatDuration, mono } from '../ui/theme.js';
import { linkButton } from '../ui/components.js';
import { actionButton, buttonRow, page, section } from '../ui/panel.js';
import { config } from '../config.js';
import { averageFirstAnswer } from './workload.js';

export const STATUS_REFRESH_ID = 'status:refresh';
export const STATUS_POST_ID = 'status:post';
export const STATUS_KEYS = ['site', 'assistant', 'wall'];

function stamp(at) {
  const ms = Number(at);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return `<t:${Math.floor(ms / 1000)}:R>`;
}

// The three parts. `live` is the stats reader, when the caller has one.
export function statusView({ client = null, store = null, guildId = '', live = null, items = null, now = Date.now() } = {}) {
  let siteHealth = null;
  try {
    siteHealth = live?.health?.() ?? null;
  } catch {
    siteHealth = null;
  }
  const saved = store?.live?.(guildId)?.health ?? null;
  const siteAt = siteHealth?.at ?? saved?.at ?? null;
  const siteStatus = siteHealth?.status ?? saved?.status ?? 'unknown';

  let sites = 0;
  try {
    const list = store?.meta?.(guildId)?.['wall.sites'];
    sites = Array.isArray(list) ? list.length : 0;
  } catch {
    sites = 0;
  }

  const assistantUp = Boolean(client?.isReady?.() ?? client?.user);

  // Piece 43: how many tickets wait, and the average first answer of the week.
  // Both come from what the bot already saved. No private field is in the card.
  const list = Array.isArray(items) ? items : [];
  const waiting = list.filter((item) => item && !item.closedAt && !item.claimedBy).length;
  const week = store?.tickets?.(guildId)?.answerWeek;
  const averageMs = averageFirstAnswer(Array.isArray(week) ? week : []);

  return {
    now,
    waiting,
    averageMs,
    parts: [
      { key: 'site', up: siteStatus === 'ok', at: siteAt, detail: siteStatus },
      { key: 'assistant', up: assistantUp, at: now, detail: assistantUp ? 'ready' : 'offline' },
      { key: 'wall', up: sites > 0, at: saved?.at ?? null, count: sites },
    ],
    sites,
  };
}

// One line per part: a tick or a hollow circle, the name, the state and the time.
export function statusLines(lang, view = {}) {
  return (view.parts ?? [])
    .map((part) => {
      const when = stamp(part.at);
      const state = part.up ? t(lang, 'publicStatus.up') : t(lang, 'publicStatus.down');
      const last = when ? t(lang, 'publicStatus.lastCheck', { when }) : t(lang, 'publicStatus.never');
      const count = part.key === 'wall' && Number(part.count ?? 0) > 0 ? ` ${S.dot} ${t(lang, 'publicStatus.sites', { count: mono(String(part.count)) })}` : '';
      return `${part.up ? S.tick : S.cross} **${t(lang, `publicStatus.${part.key}`)}** ${S.dot} ${state}${count}\n-# ${last}`;
    })
    .join('\n');
}

export function statusBoardSpec(lang, view = {}, { site = config.siteUrl } = {}) {
  return {
    lang,
    image: 'header',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'publicStatus.title'),
        intro: t(lang, 'publicStatus.intro'),
        sections: [
          section(t(lang, 'publicStatus.title'), statusLines(lang, view)),
          section(
            t(lang, 'publicStatus.waiting'),
            `${mono(String(Number(view.waiting ?? 0)))} ${S.dot} ${t(lang, 'publicStatus.average')} ${mono(
              Number(view.averageMs) > 0 ? formatDuration(Number(view.averageMs)) : t(lang, 'common.none'),
            )}`,
          ),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(STATUS_REFRESH_ID, `${S.arrow} ${t(lang, 'publicStatus.refresh')}`, ButtonStyle.Secondary),
        linkButton(t(lang, 'publicStatus.openStatus'), `${site}/status`),
      ),
    ],
  };
}
