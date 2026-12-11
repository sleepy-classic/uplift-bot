// v1.22.0: the roadmap of the shop's own repo, read from GitHub.
//
// The bot reads the open issues and the open pull requests once every ten
// minutes and keeps a small copy in DATA_DIR. A failed read never wipes the last
// good copy: the card then says when it was last read.

import fs from 'node:fs';
import path from 'node:path';

export const OWNER = 'sleepy-classic';
export const REPO = 'uplift';
export const CACHE_FILE = 'roadmap.json';
export const REFRESH_MS = 10 * 60 * 1000;
export const API = 'https://api.github.com';
export const NEXT_LABEL = 'next';
export const OWNER_LABEL = 'need-owner';

// The version a pull request title says, or null. "v1.23.0 part 4: …" → 1.23.0.
export function versionOf(title) {
  const match = /v?(\d+\.\d+\.\d+)/.exec(String(title ?? ''));
  return match ? match[1] : null;
}

function labelNames(raw) {
  const list = Array.isArray(raw?.labels) ? raw.labels : [];
  return list
    .map((label) => (typeof label === 'string' ? label : label?.name))
    .filter((name) => typeof name === 'string' && name.trim() !== '')
    .map((name) => name.trim());
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function shortTitle(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > 70 ? `${text.slice(0, 69)}…` : text;
}

// The issues only: the open list of GitHub holds pull requests too.
export function tidyIssues(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((entry) => entry && !entry.pull_request && num(entry.number) !== null)
    .map((entry) => ({ number: num(entry.number), title: shortTitle(entry.title), labels: labelNames(entry) }));
}

export function tidyPulls(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((entry) => entry && num(entry.number) !== null)
    .map((entry) => ({
      number: num(entry.number),
      title: shortTitle(entry.title),
      labels: labelNames(entry),
      version: versionOf(entry.title),
    }));
}

// The four groups of the card, in the order the team reads them.
export function roadmapGroups(cache) {
  const issues = Array.isArray(cache?.issues) ? cache.issues : [];
  const pulls = Array.isArray(cache?.pulls) ? cache.pulls : [];
  return {
    next: issues.filter((entry) => entry.labels.includes(NEXT_LABEL)),
    building: pulls,
    owner: issues.filter((entry) => entry.labels.includes(OWNER_LABEL)),
    planned: issues.filter((entry) => !entry.labels.includes(NEXT_LABEL) && !entry.labels.includes(OWNER_LABEL)),
  };
}

// ------------------------------------------------------------------ the copy
export function cachePath(dataDir = './data') {
  return path.join(dataDir, CACHE_FILE);
}

export function readRoadmap(dataDir = './data') {
  try {
    const raw = JSON.parse(fs.readFileSync(cachePath(dataDir), 'utf8'));
    if (!raw || num(raw.at) === null) return null;
    return { at: Number(raw.at), issues: tidyIssues(raw.issues), pulls: tidyPulls(raw.pulls) };
  } catch {
    return null;
  }
}

export function writeRoadmap(dataDir = './data', cache) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(cachePath(dataDir), JSON.stringify(cache), 'utf8');
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------- the read
export async function fetchRoadmap({ fetchImpl = globalThis.fetch, owner = OWNER, repo = REPO, token = '', at = Date.now(), timeoutMs = 6000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('no fetch');
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'UpliftBot/1.22.0' };
  if (token) headers.authorization = `Bearer ${token}`;
  const read = async (url) => {
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout?.(timeoutMs) });
    if (!response || !response.ok) throw new Error(`GitHub answered ${response?.status ?? 'nothing'}`);
    return response.json();
  };
  const [issues, pulls] = await Promise.all([
    read(`${API}/repos/${owner}/${repo}/issues?state=open&per_page=100`),
    read(`${API}/repos/${owner}/${repo}/pulls?state=open&per_page=100`),
  ]);
  return { at: Number(at), issues: tidyIssues(issues), pulls: tidyPulls(pulls) };
}

// A copy younger than ten minutes, or one new read. A failed read keeps the old
// copy and says so.
export async function currentRoadmap({ dataDir = './data', fetchImpl, token = '', now = Date.now(), owner = OWNER, repo = REPO } = {}) {
  const cached = readRoadmap(dataDir);
  if (cached && now - cached.at < REFRESH_MS) return { cache: cached, failed: false };
  try {
    const fresh = await fetchRoadmap({ fetchImpl, owner, repo, token, at: now });
    writeRoadmap(dataDir, fresh);
    return { cache: fresh, failed: false };
  } catch (error) {
    return { cache: cached, failed: true, reason: String(error?.message ?? error) };
  }
}
