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
// Optional query for the site answer: ask for the short "what your site got"
// details. An older function ignores it and its answer still works.
export const DETAILS_QUERY = 'details=1';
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

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

// A true or false answer in a few plain shapes, or null when it is not a flag.
function flag(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value > 0;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on', 'written', 'done'].includes(text)) return true;
    if (['false', '0', 'no', 'off', 'none', ''].includes(text)) return false;
  }
  return null;
}

// The first explicit boolean flag in a list of objects, or null when none is there.
function explicitFlag(sources, keys, objectMeansTrue = false) {
  for (const source of sources) {
    if (!isObject(source)) continue;
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      const value = source[key];
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) return value.length > 0;
      if (isObject(value)) {
        for (const inner of ['written', 'done', 'pages', 'ok', 'clean', 'safe', 'replaced', 'ready', 'present']) {
          if (!Object.prototype.hasOwnProperty.call(value, inner)) continue;
          const nested = value[inner];
          if (Array.isArray(nested)) return nested.length > 0;
          if (isObject(nested)) return Object.keys(nested).length > 0;
          const nestedFlag = flag(nested);
          if (nestedFlag !== null) return nestedFlag;
          if (typeof nested === 'string') return nested.trim().length > 0;
        }
        if (objectMeansTrue) return Object.keys(value).length > 0;
        continue;
      }
      const parsed = flag(value);
      if (parsed !== null) return parsed;
      if (typeof value === 'string' && value.trim()) return true;
    }
  }
  return null;
}

function rhythmPhraseFrom(value) {
  if (typeof value === 'string') return str(value, 200).trim();
  if (!isObject(value)) return '';
  const direct = pick(value, ['rhythmPhrase', 'rhythm_phrase', 'phrase', 'plain', 'text', 'summary'], '');
  if (direct) return str(direct, 200).trim();
  const report = isObject(value.report) ? value.report : null;
  if (report) {
    const text = pick(report, ['en', 'plain', 'de'], '');
    if (text) return str(text, 200).trim();
  }
  return '';
}

function rhythmOf(details, roots) {
  const phraseKeys = ['rhythmPhrase', 'rhythm_phrase', 'rhythmText', 'rhythm_text'];
  for (const source of [...details, ...roots]) {
    if (!isObject(source)) continue;
    for (const key of phraseKeys) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      const value = source[key];
      if (typeof value !== 'string') continue;
      const phrase = str(value, 200).trim();
      if (phrase) return { on: true, phrase };
    }
    if (!Object.prototype.hasOwnProperty.call(source, 'rhythm')) continue;
    const value = source.rhythm;
    if (value === undefined || value === null) continue;
    if (typeof value === 'boolean') return { on: value, phrase: '' };
    if (typeof value === 'number') return { on: value > 0, phrase: '' };
    if (typeof value === 'string') {
      const phrase = str(value, 200).trim();
      if (!phrase) continue;
      if (['false', '0', 'no', 'off', 'none'].includes(phrase.toLowerCase())) return { on: false, phrase: '' };
      return { on: true, phrase };
    }
    if (isObject(value)) {
      return { on: Object.keys(value).length > 0, phrase: rhythmPhraseFrom(value) };
    }
  }
  return { on: false, phrase: '' };
}

function fileNamesOf(raw, body) {
  const names = new Set();
  for (const source of [body, raw, raw?.result, raw?.data, raw?.build]) {
    if (!isObject(source)) continue;
    for (const key of ['files', 'previews']) {
      if (!isObject(source[key])) continue;
      for (const name of Object.keys(source[key])) names.add(String(name).toLowerCase());
    }
  }
  return names;
}

function detailSources(raw, body) {
  const nested = [raw?.result, raw?.data, raw?.build].filter(isObject);
  const details = [];
  for (const source of [raw, body, ...nested]) {
    if (!isObject(source)) continue;
    for (const key of ['details', 'got', 'extras']) {
      if (isObject(source[key])) details.push(source[key]);
    }
  }
  const roots = [body, raw, ...nested].filter(isObject);
  return { details, roots };
}

const DETAIL_KEYS = [
  'rhythmPhrase', 'rhythm_phrase', 'rhythmText', 'rhythm_text',
  'legalPages', 'legal_pages', 'searchPack', 'search_pack',
  'thirdPartyReplaced', 'third_party_replaced',
];

// True when the answer or its details object carries at least one real detail.
function hasDetailData(sources) {
  for (const source of sources) {
    if (!isObject(source)) continue;
    for (const key of DETAIL_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      const value = source[key];
      if (value === undefined || value === null) continue;
      if (typeof value === 'string' && !value.trim()) continue;
      return true;
    }
    // Older answers carry rhythm or thirdParty objects and still give a block.
    for (const key of ['rhythm', 'thirdParty', 'third_party']) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      const value = source[key];
      if (value === undefined || value === null || value === false) continue;
      if (typeof value === 'string' && !value.trim()) continue;
      if (isObject(value) && Object.keys(value).length === 0) continue;
      if (Array.isArray(value) && value.length === 0) continue;
      return true;
    }
  }
  return false;
}

// The four short details on the result card. `hasDetails` says whether the
// answer carried details at all, so an older answer adds no block.
export function gotFlags(input = {}) {
  // Already normalized: trust its flag and keep the values.
  if (isObject(input) && typeof input.hasDetails === 'boolean') {
    return {
      hasDetails: input.hasDetails,
      rhythm: Boolean(input.rhythm),
      rhythmPhrase: str(input.rhythmPhrase, 200).trim(),
      legalPages: Boolean(input.legalPages),
      searchPack: Boolean(input.searchPack),
      thirdPartyReplaced: Boolean(input.thirdPartyReplaced),
    };
  }
  const outer = input?.result ?? input?.data ?? input ?? null;
  const nested = isObject(outer?.build) ? outer.build : null;
  const body = nested ? { ...outer, ...nested } : outer;
  const off = { hasDetails: false, rhythm: false, rhythmPhrase: '', legalPages: false, searchPack: false, thirdPartyReplaced: false };
  if (!isObject(body)) return off;
  const { details, roots } = detailSources(input, body);
  if (!hasDetailData([...details, ...roots])) return off;
  const rhythm = rhythmOf(details, roots);
  const names = fileNamesOf(input, body);

  const legalExplicit = explicitFlag(
    [...details, ...roots],
    ['legalPages', 'legal_pages', 'legalPagesWritten', 'legal_pages_written', 'legalWritten', 'legal_written', 'privacyPages', 'privacy_pages'],
    true,
  );
  const legalScoped = explicitFlag(details, ['legal', 'privacy'], true);
  const legalObject = isObject(body.legal) || (Array.isArray(body.legal) && body.legal.length > 0);
  const legalPages = legalExplicit ?? legalScoped ?? (legalObject || (names.has('impressum.html') && names.has('datenschutz.html')));

  const searchExplicit = explicitFlag(
    [...details, ...roots],
    ['searchPack', 'search_pack', 'searchPackWritten', 'search_pack_written', 'searchFiles', 'search_files', 'sitemap', 'sitemapWritten', 'sitemap_written'],
    true,
  );
  const searchScoped = explicitFlag(details, ['search'], true);
  const searchPack = searchExplicit ?? searchScoped ?? (names.has('sitemap.xml') && names.has('robots.txt'));

  const thirdExplicit = explicitFlag(
    [...details, ...roots],
    [
      'thirdPartyReplaced', 'third_party_replaced', 'thirdPartySafe', 'third_party_safe',
      'thirdPartyClean', 'third_party_clean', 'thirdPartyGuard', 'third_party_guard',
      'externalReplaced', 'external_replaced', 'outsideReplaced', 'outside_replaced',
      'nothingExternal', 'nothing_external', 'noThirdParty', 'no_third_party',
    ],
    true,
  );
  const thirdScoped = explicitFlag(details, ['thirdParty', 'third_party', 'external', 'outside'], true);
  let thirdPartyReplaced = thirdExplicit ?? thirdScoped;
  if (thirdPartyReplaced === null || thirdPartyReplaced === undefined) {
    thirdPartyReplaced = false;
    for (const source of roots) {
      const report = source.thirdParty ?? source.third_party;
      if (typeof report === 'boolean') { thirdPartyReplaced = report; break; }
      if (typeof report === 'string') { const text = str(report, 200).trim(); if (text) { thirdPartyReplaced = !['false', '0', 'no', 'off', 'none'].includes(text.toLowerCase()); break; } }
      if (!isObject(report)) continue;
      if (report.blocked === true || report.clean === false || report.ok === false || report.safe === false) { thirdPartyReplaced = false; break; }
      if (report.clean === true || report.ok === true || report.safe === true) { thirdPartyReplaced = true; break; }
      if (Array.isArray(report.actions) || Array.isArray(report.findings) || Array.isArray(report.hosts)) { thirdPartyReplaced = true; break; }
    }
  }

  return {
    hasDetails: true,
    rhythm: rhythm.on,
    rhythmPhrase: rhythm.phrase,
    legalPages: Boolean(legalPages),
    searchPack: Boolean(searchPack),
    thirdPartyReplaced: Boolean(thirdPartyReplaced),
  };
}

// The build answer in one shape, whatever the function wraps it in.
export function normalizeBuild(raw) {
  const outer = raw?.result ?? raw?.data ?? raw ?? null;
  const nested = isObject(outer?.build) ? outer.build : null;
  const body = nested ? { ...outer, ...nested } : outer;
  if (!body || typeof body !== 'object') return { ok: false, reason: 'body' };
  const names = fileNamesOf(raw, body);
  const htmlFiles = [...names].filter((name) => /\.html?$/i.test(name)).length;
  const pages = body.pages ?? body.pageCount ?? body.pages_count ?? htmlFiles;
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
    ...gotFlags(raw),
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
    ...gotFlags(raw),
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

  async function post(path, body, { details = false } = {}) {
    if (!key) {
      lastReason = 'noKey';
      return { ok: false, reason: 'noKey' };
    }
    const address = details ? `${path}${path.includes('?') ? '&' : '?'}${DETAILS_QUERY}` : path;
    try {
      const response = await fetchImpl(`${base}${address}`, {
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
    const raw = await post(BUILD_PATH, body, { details: true });
    if (!raw.ok) return raw;
    return normalizeBuild(raw);
  }

  async function upgrade({ url, strength = 'standard', discordId = '', discordName = '' } = {}) {
    const raw = await post(UPGRADE_PATH, { url, strength, discordId, discordName, source: 'discord' }, { details: true });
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
