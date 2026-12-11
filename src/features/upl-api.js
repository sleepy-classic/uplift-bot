// The bot-only link API of the Uplift site: exchange, me and unlink.
// Every call stops after six seconds and gets one retry.
// The key and the code never reach a log line, a state file or a reply.

import { config } from '../config.js';

export const UPL_TIMEOUT_MS = 6000;
export const UPL_CACHE_MS = 60 * 1000;
export const UPL_ACTIONS = ['exchange', 'me', 'unlink'];

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(value, max = 300) {
  return String(value ?? '').slice(0, max);
}

export function normalizeSite(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    slug: str(raw.slug, 80),
    title: str(raw.title, 120),
    live: raw.live === true,
    views: num(raw.views),
    version: num(raw.version, 1),
    url: str(raw.url, 300),
  };
}

export function normalizeBuild(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: str(raw.id, 80),
    score: num(raw.score),
    style: str(raw.style, 40),
    createdAt: str(raw.createdAt, 40),
  };
}

// The live answer, in one shape. A broken body is never a success.
export function normalizeAnswer(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'body' };
  if (raw.ok === false) return { ok: false, reason: str(raw.reason, 40) || 'api' };
  if (raw.ok !== true) return { ok: false, reason: 'body' };
  return {
    ok: true,
    account: { name: str(raw.account?.name, 80) },
    sites: (Array.isArray(raw.sites) ? raw.sites : []).map(normalizeSite).filter(Boolean),
    builds: (Array.isArray(raw.builds) ? raw.builds : []).map(normalizeBuild).filter(Boolean),
    score: { checks: num(raw.score?.checks), upgrades: num(raw.score?.upgrades) },
  };
}

// One client per process. `get` never throws and never logs a secret.
export function createUplink({
  url = config.uplUrl,
  botKey = config.uplBotKey,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  cacheMs = UPL_CACHE_MS,
  timeoutMs = UPL_TIMEOUT_MS,
} = {}) {
  const cache = new Map();
  const lastOk = { exchange: null, me: null, unlink: null };
  let lastReason = null;

  function signal() {
    try {
      return typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
    } catch {
      return undefined;
    }
  }

  async function post(action, payload) {
    if (!botKey) {
      lastReason = 'noKey';
      return { ok: false, reason: 'noKey' };
    }
    let reason = 'fetch';
    // Two attempts at most: the first call, then one retry.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetchImpl(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
            'x-upl-bot-key': botKey,
          },
          body: JSON.stringify({ action, ...payload }),
          signal: signal(),
        });
        const status = Number(response?.status ?? (response?.ok ? 200 : 0));
        if (response?.ok === true) {
          const text = typeof response.text === 'function' ? await response.text() : '';
          let raw = null;
          try {
            raw = JSON.parse(String(text ?? ''));
          } catch {
            lastReason = 'body';
            return { ok: false, reason: 'body' };
          }
          const answer = normalizeAnswer(raw);
          if (answer.ok) {
            lastOk[action] = now();
            lastReason = null;
          } else {
            lastReason = answer.reason;
          }
          return answer;
        }
        // A 5xx gets the one retry; a 4xx is final.
        reason = status >= 500 ? 'busy' : 'http';
        if (status < 500) break;
      } catch (error) {
        const name = String(error?.name ?? '');
        reason = name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'fetch';
      }
    }
    lastReason = reason;
    return { ok: false, reason };
  }

  // The member's own numbers, kept for sixty seconds per person.
  async function me(discordId, { force = false } = {}) {
    const key = String(discordId ?? '');
    if (!key) return { ok: false, reason: 'none' };
    const hit = cache.get(key);
    if (!force && hit && now() - hit.at <= cacheMs) return { ...hit.result, cached: true };
    const result = await post('me', { discordId: key });
    // A link and a missing link are both real answers for a minute.
    if (result.ok || result.reason === 'none') cache.set(key, { at: now(), result });
    return { ...result, cached: false };
  }

  // The code is sent once, checked once, and never kept.
  async function exchange(code, discordId, discordName = '') {
    const digits = String(code ?? '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) return { ok: false, reason: 'code' };
    const key = String(discordId ?? '');
    cache.delete(key);
    const result = await post('exchange', { code: digits, discordId: key, discordName: str(discordName, 60) });
    if (result.ok) cache.set(key, { at: now(), result });
    return result;
  }

  async function unlink(discordId) {
    const key = String(discordId ?? '');
    const result = await post('unlink', { discordId: key });
    if (result.ok) cache.delete(key);
    return result;
  }

  return {
    me,
    exchange,
    unlink,
    cacheMs,
    timeoutMs,
    hasKey: () => Boolean(botKey),
    // For /health: the last good answer of each action, never the key.
    health() {
      return { hasKey: Boolean(botKey), lastOk: { ...lastOk }, reason: lastReason, cacheMs };
    },
  };
}

export const uplink = createUplink();
