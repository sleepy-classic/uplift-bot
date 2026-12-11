// Piece 41: the rating after a closed ticket, and the staff of the week.
// One tap, 1 to 5. The answer lives in store.json, so a restart keeps it.
//
// Everything here is a pure function of the numbers it gets, so a test can
// check the cards without Discord and without a clock.

import { ButtonStyle } from 'discord.js';
import { t } from '../i18n.js';
import { S, mono } from '../ui/theme.js';
import { quietButton } from '../ui/components.js';
import { actionButton, buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';

export const RATING_ID = 'rate';
export const STARS = [1, 2, 3, 4, 5];
export const WEEK_MS = 7 * 86_400_000;

export function starText(stars) {
  const value = Math.max(1, Math.min(5, Number(stars) || 0));
  return `${'★'.repeat(value)}${'☆'.repeat(5 - value)}`;
}

// One row of five buttons. The custom id carries the ticket and the stars.
export function ratingRow(ticketId, disabled = false) {
  return buttonRow(
    ...STARS.map((star) =>
      actionButton(`${RATING_ID}:${String(ticketId)}:${star}`, starText(star), ButtonStyle.Secondary, disabled),
    ),
  );
}

// The card the member gets by DM, and the card the room shows after a close.
export function ratingSpec(lang, { ticketId, number = '?', stars = 0 } = {}) {
  const given = Number(stars) > 0;
  return {
    lang,
    image: 'support',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'rate.title'),
        intro: given ? t(lang, 'rate.thanksLine', { stars: starText(stars) }) : t(lang, 'rate.ask', { number }),
        sections: [section(t(lang, 'rate.intro'), given ? t(lang, 'rate.thanks') : t(lang, 'rate.ask', { number }))],
      }),
    ],
    buttons: [ratingRow(ticketId, given)],
  };
}

export function ratingPayload(lang, options = {}) {
  return buildPanelPayload(ratingSpec(lang, options), 0, null);
}

// The average of the last seven days, and of all time.
export function ratingSummary(list = [], { now = Date.now(), days = 7 } = {}) {
  const items = (Array.isArray(list) ? list : []).filter((row) => Number(row?.stars) >= 1);
  const recent = items.filter((row) => now - Number(row.at ?? 0) < days * 86_400_000);
  const average = (rows) => (rows.length > 0 ? rows.reduce((sum, row) => sum + Number(row.stars), 0) / rows.length : null);
  return { count: items.length, average: average(items), week: recent.length, weekAverage: average(recent) };
}

export function ratingLine(lang, summary) {
  if (!summary || !summary.count) return t(lang, 'rate.none');
  return t(lang, 'rate.line', {
    stars: (summary.average ?? 0).toFixed(1),
    count: mono(String(summary.count)),
  });
}

// Everyone who closed or claimed a ticket in the window, most first.
export function staffOfWeek(items = [], { now = Date.now(), days = 7, names = {} } = {}) {
  const since = now - days * 86_400_000;
  const table = new Map();
  const rowFor = (id, name = '') => {
    const key = String(id ?? '');
    if (!key) return null;
    if (!table.has(key)) table.set(key, { id: key, name: name || key, closed: 0, claimed: 0 });
    const row = table.get(key);
    if (name && row.name === row.id) row.name = name;
    return row;
  };
  for (const item of Array.isArray(items) ? items : []) {
    if (Number(item?.closedAt ?? 0) >= since && item?.closedBy) {
      const row = rowFor(item.closedBy, names[item.closedBy] ?? item.closedByName);
      if (row) row.closed += 1;
    }
    if (Number(item?.claimedAt ?? 0) >= since && item?.claimedBy) {
      const row = rowFor(item.claimedBy, names[item.claimedBy] ?? item.claimedByName);
      if (row) row.claimed += 1;
    }
  }
  return [...table.values()]
    .sort((a, b) => b.closed - a.closed || b.claimed - a.claimed || a.id.localeCompare(b.id))
    .slice(0, 10);
}

export function leaderboardSpec(lang, rows = []) {
  const lines = rows.length
    ? rows
        .map((row, index) =>
          t(lang, 'main.boardLine', {
            place: index + 1,
            name: row.name,
            closed: mono(String(row.closed)),
            claimed: mono(String(row.claimed)),
          }),
        )
        .join('\n')
    : t(lang, 'main.boardEmpty');
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'main.boardTitle'),
        intro: t(lang, 'main.boardIntro'),
        sections: [section(`${S.arrow} ${t(lang, 'main.boardTitle')}`, lines)],
      }),
    ],
  };
}

// Reads one press and says what happened. `already` means the member rated it.
export function takeRating(press = {}) {
  const [, rawTicket, rawStars] = String(press.id ?? '').split(':');
  const stars = Number(rawStars);
  if (!rawTicket || !STARS.includes(stars)) return { ok: false, reason: 'bad' };
  return { ok: true, ticketId: rawTicket, stars };
}

export { quietButton };
