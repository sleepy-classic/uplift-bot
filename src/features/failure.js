// One shape for every failure reply: one plain line about what happened, one
// line about the next step, in the guild language. No codes, no raw vendor
// text, no English leaking into a German reply. The card keeps the gold panel
// look, is private by default, and carries at most one Primary action.

import { ButtonStyle } from 'discord.js';
import { t } from '../i18n.js';
import { actionButton, buttonRow, page, replyPanel, section } from '../ui/panel.js';

export const FAILURE_KINDS = [
  'generic',
  'address',
  'build',
  'upgrade',
  'modelLimit',
  'assistantMember',
  'assistantServer',
  'rateLimit',
  'checkLimit',
  'siteBusy',
  'noKey',
  'siteTimeout',
  'siteLogin',
  'siteNotFound',
  'siteFetch',
  'siteBody',
  'siteHttp',
  'siteHtml',
  'siteTooBig',
  'freeSites',
  'planLimit',
  'wrongLanguage',
  'expired',
  'briefExpired',
  'wallExpired',
  'checkExpired',
  'announceExpired',
  'ticketExpired',
  'permissionPost',
  'permissionCommand',
];

const RETRY_MINUTES = new Set(['rateLimit', 'modelLimit', 'assistantMember', 'siteBusy']);
const SET = new Set(FAILURE_KINDS);

export function normalizeFailureLang(value) {
  return String(value ?? '').toLowerCase().startsWith('de') ? 'de' : 'en';
}

// The guild's saved language first. If the guild saved none, the member's
// Discord locale decides: German gets German, everything else gets English.
export function failureLang(interaction, store = null, fallback = 'en') {
  const guildId = interaction?.guildId ?? interaction?.guild?.id ?? null;
  if (guildId && store) {
    let saved = false;
    if (typeof store.languageSet === 'function') saved = Boolean(store.languageSet(guildId));
    else if (typeof store.language === 'function') saved = store.language(guildId) === 'de';
    if (saved && typeof store.language === 'function') {
      return normalizeFailureLang(store.language(guildId));
    }
  }
  const locale = interaction?.locale ?? interaction?.user?.locale ?? null;
  if (locale) return String(locale).toLowerCase().startsWith('de') ? 'de' : 'en';
  return normalizeFailureLang(fallback);
}

// The language for normal replies: a saved guild or member language first,
// then the same locale rule as above.
export function interactionLang(interaction, store = null, fallback = 'en') {
  const guildId = interaction?.guildId ?? interaction?.guild?.id ?? null;
  if (guildId && store) {
    let saved = false;
    if (typeof store.languageSet === 'function') saved = Boolean(store.languageSet(guildId));
    else if (typeof store.language === 'function') saved = store.language(guildId) === 'de';
    if (saved) {
      if (typeof store.languageFor === 'function') {
        return normalizeFailureLang(store.languageFor(guildId, interaction?.user?.id));
      }
      if (typeof store.language === 'function') return normalizeFailureLang(store.language(guildId));
    }
  }
  return failureLang(interaction, store, fallback);
}

function retryNext(lang, vars = {}) {
  if (vars.seconds !== undefined) {
    const seconds = Math.max(1, Math.ceil(Number(vars.seconds) || 0));
    return seconds <= 1
      ? t(lang, 'failures.retryInSecondOne')
      : t(lang, 'failures.retryInSeconds', { seconds });
  }
  const ms = Number(vars.retryAfterMs ?? 0);
  const minutes = Math.max(1, Math.ceil(Number(vars.minutes ?? (ms > 0 ? ms / 60_000 : 1)) || 1));
  return minutes <= 1 ? t(lang, 'failures.retryInOne') : t(lang, 'failures.retryIn', { minutes });
}

export function failureCopy(lang, kind = 'generic', vars = {}) {
  const safeLang = normalizeFailureLang(lang);
  const safeKind = SET.has(String(kind)) ? String(kind) : 'generic';
  const safeVars = { count: 1, ...vars };
  let what = t(safeLang, `failures.${safeKind}.what`, safeVars);
  if (!what || what === `failures.${safeKind}.what`) what = t(safeLang, 'failures.generic.what');
  let next = t(safeLang, `failures.${safeKind}.next`, safeVars);
  if (RETRY_MINUTES.has(safeKind) || (safeKind === 'checkLimit' && vars.seconds !== undefined)) {
    next = retryNext(safeLang, vars);
  }
  if (!next || next === `failures.${safeKind}.next`) next = t(safeLang, 'failures.generic.next');
  return {
    lang: safeLang,
    kind: safeKind,
    title: vars.title ? String(vars.title) : t(safeLang, 'failures.title'),
    what: String(what),
    next: String(next),
  };
}

export function failureText(lang, kind = 'generic', vars = {}) {
  const copy = failureCopy(lang, kind, vars);
  return `${copy.what} ${copy.next}`;
}

// The gold panel for a failure. Private by default, one Primary action at most.
export function failureSpec(lang, kind = 'generic', options = {}) {
  const {
    vars = {},
    title = null,
    what = null,
    next = null,
    action = null,
    secondary = [],
    ephemeral = true,
    image = 'support',
    picture = 'small',
  } = options;
  const copy = failureCopy(lang, kind, vars);
  const rows = [];
  if (action && action.id) {
    rows.push(actionButton(action.id, action.label ?? t(copy.lang, 'failures.retry'), ButtonStyle.Primary));
  }
  for (const item of secondary ?? []) {
    if (item?.id) rows.push(actionButton(item.id, item.label, ButtonStyle.Secondary));
  }
  return {
    lang: copy.lang,
    image,
    picture,
    ephemeral,
    pages: [
      page({
        title: title ?? copy.title,
        intro: what ?? copy.what,
        sections: [section(t(copy.lang, 'failures.nextLabel'), next ?? copy.next)],
      }),
    ],
    buttons: rows.length > 0 ? [buttonRow(...rows)] : [],
  };
}

export async function replyFailure(interaction, lang, kind = 'generic', options = {}) {
  return replyPanel(interaction, failureSpec(lang, kind, options));
}

// Maps a failed site call to one known failure kind. Raw server text is only
// inspected here and never echoed to the member.
export function siteFailureKind(result = {}, mode = 'build') {
  const reason = String(result?.reason ?? '').toLowerCase();
  const said = String(result?.said ?? '').toLowerCase();
  const status = Number(result?.status ?? 0);
  const text = `${reason} ${said}`;
  if (reason === 'nokey' || /not configured|not set up|missing.*key|no key/.test(text)) return 'noKey';
  if (reason === 'badurl' || reason === 'badaddress' || /\b(bad ?url|invalid (url|link|address)|missing (url|link|address)|not a (valid )?(url|link))\b/.test(said)) {
    return 'address';
  }
  if (status === 429 || reason === 'rate' || /rate.?limit|too many requests|quota|exceeded/.test(text)) return 'rateLimit';
  if (status === 404 || reason === 'notfound' || /\b404\b|not found|does not exist|no such site/.test(text)) return 'siteNotFound';
  if (status === 401 || status === 403 || /behind a login|sign in|signin|log in|login|unauthori[sz]ed|forbidden|\b401\b|\b403\b/.test(text)) {
    return 'siteLogin';
  }
  if (reason === 'timeout' || /timed? ?out|timeout|abort/.test(text)) return 'siteTimeout';
  if (reason === 'busy' || status >= 500 || /busy|unavailable|server error|\b50[0-9]\b|\b52[0-9]\b/.test(text)) return 'siteBusy';
  if (/language|sprache/.test(text)) return 'wrongLanguage';
  if (/language/i.test(reason)) return 'wrongLanguage';
  if (mode === 'upgrade' && (reason === 'badurl' || /bad ?url|invalid (url|link|address)|missing (url|link|address)|url.*invalid/.test(text))) {
    return 'address';
  }
  if (/invalid (url|link|address)|bad ?url|missing (url|link|address)|url is not valid|not a (valid )?(url|link)/.test(text)) return 'address';
  if (reason === 'notfound' || /free plan|no free|not enough|site limit|limit.*site/.test(text)) return 'freeSites';
  if (reason === 'body' || /json|parse|body/.test(text)) return 'siteBody';
  if (reason === 'fetch' || /fetch|network|econn|dns|failed to fetch/.test(text)) return 'siteFetch';
  return 'siteHttp';
}

export function siteFailureSpec(lang, result, options = {}) {
  const mode = options.mode ?? 'build';
  const kind = options.kind ?? siteFailureKind(result, mode);
  return failureSpec(lang, kind, options);
}

export function scoreFailureKind(result = {}) {
  if (result?.error === 'badUrl') return 'address';
  if (result?.error === 'timeout') return 'siteTimeout';
  if (result?.error === 'notHtml') return 'siteHtml';
  if (result?.error === 'tooBig') return 'siteTooBig';
  return 'siteFetch';
}
