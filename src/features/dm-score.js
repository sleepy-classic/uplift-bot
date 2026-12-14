// The score by direct message: a link, a score, the three best fixes.
// Nothing here needs a guild: a DM has no member, no channel cache and no
// permissions. Ten scores per person per hour, the same limit as /ask.

import { t } from '../i18n.js';
import { scoreSite } from '../score.js';
import { linkButton } from '../ui/components.js';
import { buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';
import { errorCard } from '../ui/embeds.js';
import { meter } from '../ui/theme.js';
import { logError } from '../logger.js';

export const DM_PER_HOUR = 10;
export const DM_PER_DAY = 300;
export const DM_WINDOW_MS = 60 * 60 * 1000;
export const DM_BUCKET = 'direct-message';
export const DM_FIXES = 3;

// A link with or without https://. An e-mail address is not a link.
const LINK = /(https?:\/\/[^\s<>()]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>()]*)?)/i;

export function linkIn(text) {
  const source = String(text ?? '');
  const pattern = new RegExp(LINK.source, 'gi');
  for (const match of source.matchAll(pattern)) {
    const before = source.slice(Math.max(0, match.index - 1), match.index);
    if (before === '@') continue;
    const found = match[0].replace(/[.,;:!?]+$/, '');
    if (/^https?:\/\//i.test(found) || found.includes('/') || /\.[a-z]{2,}$/i.test(found)) return found;
  }
  return null;
}

export function hostOf(url) {
  try {
    return new URL(String(url)).host || String(url);
  } catch {
    return String(url ?? '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  }
}

// The card a member gets in a DM: the score, three fixes, one button.
export function dmScoreSpec(lang, { host, result }) {
  const failing = result?.failing ?? [];
  const fixes =
    failing.length === 0
      ? t(lang, 'dm.clean')
      : failing
          .slice(0, DM_FIXES)
          .map((key, index) => `${index + 1}. ${t(lang, `check.${key}`)}`)
          .join('\n');
  return {
    lang,
    image: 'commands',
    picture: 'small',
    pages: [
      page({
        title: `Uplift ${host}`,
        intro: t(lang, 'dm.intro', { host }),
        sections: [
          section(t(lang, 'score.fieldScore'), `${meter(result.score)}\n${t(lang, 'score.checks', { passed: result.passed, total: result.total })}`),
          section(t(lang, 'dm.fixes'), fixes),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'dm.button'), result.finalUrl ?? result.url ?? `https://${host}`))],
  };
}

// Answers one direct message. Returns what it did, so the caller can log it.
export async function handleDirectMessage(
  message,
  { store = null, lang = 'en', now = Date.now(), fetchImpl = null } = {},
) {
  if (!message || message.author?.bot) return { handled: false };

  const answer = async (payload) => {
    try {
      await message.reply(payload);
      return true;
    } catch (error) {
      logError('dm reply', error);
      return false;
    }
  };

  const link = linkIn(message.content);
  if (!link) {
    await answer({ embeds: [errorCard(lang, t(lang, 'dm.notLink'))], allowedMentions: { parse: [] } });
    return { handled: true, ok: false, reason: 'notLink' };
  }

  // The same counter as /ask, kept under a bucket that is not a server.
  const gate = store?.assistantAsk
    ? store.assistantAsk(DM_BUCKET, message.author.id, {
        perMember: DM_PER_HOUR,
        perDay: DM_PER_DAY,
        windowMs: DM_WINDOW_MS,
        now,
      })
    : { ok: true };

  if (!gate.ok) {
    const minutes = Math.max(1, Math.ceil(Number(gate.retryAfterMs ?? DM_WINDOW_MS) / 60_000));
    await answer({ embeds: [errorCard(lang, t(lang, 'dm.slow', { minutes }))], allowedMentions: { parse: [] } });
    return { handled: true, ok: false, reason: 'limit' };
  }

  const result = await scoreSite(link, fetchImpl ? { fetchImpl } : {});
  if (result?.error) {
    await answer({ embeds: [errorCard(lang, t(lang, 'dm.fail'))], allowedMentions: { parse: [] } });
    return { handled: true, ok: false, reason: 'fetch' };
  }

  const host = hostOf(result.finalUrl ?? result.url ?? link);
  const payload = buildPanelPayload(dmScoreSpec(lang, { host, result }), 0, null);
  const sent = await answer(payload);
  return { handled: true, ok: sent, host, score: result.score };
}
