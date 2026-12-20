// The two public Uplift functions the bot calls for /build and /upgrade.
// Both are live and need no JWT: the public anon key goes in `apikey` and in
// `Authorization: Bearer <anon>`. The key is read from the environment only and
// never reaches a log line, a state file or a reply.
//
// Every call stops after twenty seconds. A missing key is one clear reason, not
// a crash.

import { config } from '../config.js';

export const SITE_TIMEOUT_MS = 20_000;
export const BUILD_PATH = '/upl-build';
export const UPGRADE_PATH = '/upl-upgrade';
// The strength the site offers. The first is the gentlest.
export const STRENGTHS = ['gentle', 'standard', 'strong'];

function str(value, max = 300) {
  return String(value ?? '').slice(0, max);
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function pick(raw, keys, fallback = '') {
  for (const key of keys) {
    const value = raw?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return fallback;
}

// The build answer in one shape, whatever the function wraps it in.
export function normalizeBuild(raw) {
  const body = raw?.result ?? raw?.data ?? raw ?? null;
  if (!body || typeof body !== 'object') return { ok: false, reason: 'body' };
  const pages = body.pages ?? body.pageCount ?? body.pages_count ?? [];
  return {
    ok: true,
    name: str(pick(body, ['name', 'siteName', 'site_name', 'title', 'slug']), 120),
    style: str(pick(body, ['style', 'styleKey', 'style_key']), 40),
    previewUrl: str(pick(body, ['previewUrl', 'preview_url', 'preview', 'url', 'siteUrl']), 300),
    zipUrl: str(pick(body, ['zipUrl', 'zip_url', 'zip', 'download', 'downloadUrl']), 300),
    pages: Array.isArray(pages) ? pages.length : num(pages),
    // v1.32.0: the before and after pictures of the build, when the site sends them.
    beforeImage: imageUrl(pick(body, ['beforeImage', 'before_image'])),
    afterImage: imageUrl(pick(body, ['afterImage', 'after_image'])),
  };
}

// The upgrade answer in one shape.
// v1.32.0: a picture link is kept only when it is a real http(s) link.
function imageUrl(value) {
  const text = str(value, 300);
  return /^https?:\/\/[^\s]+$/i.test(text) ? text : '';
}

// v1.32.0: a public http(s) address, or an empty string. A local or private
// host can reach the server's own network, so it is never sent.
export function publicUrl(value) {
  const text = str(value, 300).trim();
  if (!/^https?:\/\/[^\s]+$/i.test(text)) return '';
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return '';
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return '';
  if (host === '0.0.0.0' || host === '::1' || host === '::') return '';
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    if (parts.some((part) => part > 255)) return '';
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return '';
    }
  }
  if (host.includes(':')) {
    if (/^f[cd][0-9a-f]{0,2}:/i.test(host) || /^fe[89ab][0-9a-f]?:/i.test(host) || host.startsWith('::ffff:')) return '';
  }
  if (!host.includes('.') && !host.includes(':')) return '';
  return text;
}

// The first public http(s) link in the member's words, or an empty string.
export function urlInText(value) {
  const raw = String(value ?? '');
  for (const found of raw.match(/https?:\/\/[^\s<>"')]+/gi) ?? []) {
    const url = publicUrl(found.replace(/[.,;:!?]+$/, ''));
    if (url) return url;
  }
  return '';
}

export function normalizeUpgrade(raw) {
  const body = raw?.result ?? raw?.data ?? raw ?? null;
  if (!body || typeof body !== 'object') return { ok: false, reason: 'body' };
  const facts = body.facts ?? body.factsKept ?? body.facts_kept ?? [];
  const pictures = body.pictures ?? body.images ?? body.picturesKept ?? body.pictures_kept ?? [];
  return {
    ok: true,
    before: num(pick(body, ['before', 'scoreBefore', 'score_before', 'beforeScore'])),
    after: num(pick(body, ['after', 'scoreAfter', 'score_after', 'afterScore'])),
    facts: Array.isArray(facts) ? facts.length : num(facts),
    pictures: Array.isArray(pictures) ? pictures.length : num(pictures),
    strength: str(pick(body, ['strength', 'level']), 40),
    resultUrl: str(pick(body, ['resultUrl', 'result_url', 'result', 'url']), 300),
    codeUrl: str(pick(body, ['codeUrl', 'code_url', 'code', 'download', 'zipUrl']), 300),
    // v1.32.0: the before and after pictures of the upgrade, when the site sends them.
    beforeImage: imageUrl(pick(body, ['beforeImage', 'before_image'])),
    afterImage: imageUrl(pick(body, ['afterImage', 'after_image'])),
  };
}

// One reason line for a failed call. The function's own words come first.
export function reasonOf(raw) {
  if (!raw || typeof raw !== 'object') return '';
  return str(pick(raw, ['reason', 'error', 'message', 'detail']), 200);
}

// The base of the two functions. UPLIFT_SITE_URL overrides it.
export function createSiteApi({
  base = config.siteBase,
  key = config.siteKey,
  fetchImpl = globalThis.fetch,
  timeoutMs = SITE_TIMEOUT_MS,
} = {}) {
  let lastReason = null;
  let lastOk = null;

  function signal() {
    try {
      return typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
    } catch {
      return undefined;
    }
  }

  async function post(path, body) {
    if (!key) {
      lastReason = 'noKey';
      return { ok: false, reason: 'noKey' };
    }
    try {
      const response = await fetchImpl(`${base}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          apikey: key,
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body),
        signal: signal(),
      });
      const status = Number(response?.status ?? (response?.ok ? 200 : 0));
      const text = typeof response?.text === 'function' ? await response.text() : '';
      let raw = null;
      try {
        raw = JSON.parse(String(text ?? ''));
      } catch {
        lastReason = 'body';
        return { ok: false, reason: 'body' };
      }
      if (response?.ok !== true || raw?.ok === false) {
        // The function says why. The failure helper classifies it; raw text is never echoed.
        const said = reasonOf(raw);
        const retryHeader = Number(response?.headers?.get?.('retry-after'));
        const retryAfterMs = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader * 1000 : undefined;
        lastReason = status === 429 ? 'rate' : said || (status >= 500 ? 'busy' : 'http');
        return { ok: false, reason: lastReason, said, status, ...(retryAfterMs ? { retryAfterMs } : {}) };
      }
      lastOk = Date.now();
      lastReason = null;
      return raw;
    } catch (error) {
      const name = String(error?.name ?? '');
      lastReason = name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'fetch';
      return { ok: false, reason: lastReason };
    }
  }

  async function build({ style, about, language = 'en', discordId = '', discordName = '', url = '' } = {}) {
    const body = { style, about, language, discordId, discordName, source: 'discord' };
    // v1.32.0: the address for the before and after pictures, only when it is valid.
    const address = publicUrl(url);
    if (address) body.url = address;
    const raw = await post(BUILD_PATH, body);
    if (!raw.ok) return raw;
    return normalizeBuild(raw);
  }

  async function upgrade({ url, strength = 'standard', discordId = '', discordName = '' } = {}) {
    const raw = await post(UPGRADE_PATH, { url, strength, discordId, discordName, source: 'discord' });
    if (!raw.ok) return raw;
    return normalizeUpgrade(raw);
  }

  return {
    build,
    upgrade,
    timeoutMs,
    hasKey: () => Boolean(key),
    // For /health: the last answer, never the key.
    health: () => ({ hasKey: Boolean(key), lastOk, reason: lastReason }),
  };
}

export const siteApi = createSiteApi();
