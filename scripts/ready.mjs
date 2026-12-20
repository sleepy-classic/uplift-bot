#!/usr/bin/env node
// Piece 91: npm run ready
// One command that says whether this bot is ready to host.
// Prints one PASS / FAIL / MISSING line per check. Exits non-zero on any FAIL or MISSING.
// Names of variables only. A token, a cookie or a key is never printed.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Required before a move. DISCORD_TOKEN is what the bot needs to start.
// DISCORD_APPLICATION_ID is needed to build the invite link.
export const REQUIRED_VARS = ['DISCORD_TOKEN', 'DISCORD_APPLICATION_ID'];

export const OPTIONAL_VARS = [
  { name: 'DISCORD_BOT_TOKEN', note: 'alternate name for DISCORD_TOKEN' },
  { name: 'GUILD_ID', note: 'the bot uses its default server when unset' },
  { name: 'DATA_DIR', note: 'the data folder; the default is ./data' },
  { name: 'SITE_URL', note: 'the built-in site is used when unset' },
  { name: 'DISCORD_INVITE_URL', note: 'invite link override' },
  { name: 'GEMINI_API_KEY', note: 'written answers work without it' },
  { name: 'GEMINI_MODEL', note: 'support assistant model' },
  { name: 'SUPABASE_ANON_KEY', note: 'public key for live stats and site functions' },
  { name: 'UPLIFT_STATS_KEY', note: 'alternate name for the public key' },
  { name: 'UPLIFT_STATS_URL', note: 'stats function address' },
  { name: 'UPL_BOT_KEY', note: 'account linking is off without it' },
  { name: 'UPLIFT_LINK_URL', note: 'account link function address' },
  { name: 'UPLIFT_SITE_URL', note: 'build and upgrade function address' },
  { name: 'ROADMAP_OWNER', note: 'roadmap repository owner' },
  { name: 'ROADMAP_REPO', note: 'roadmap repository name' },
  { name: 'GITHUB_TOKEN', note: 'only raises the roadmap rate limit' },
  { name: 'BOT_OWNER_ID', note: 'one extra member allowed to run /server-reset' },
  { name: 'DRY_RUN', note: 'set to 1 only for a local dry check; leave it unset on a host' },
  { name: 'OWNER_DISCORD_ID', note: 'is not used by this bot: the server owner and BOT_OWNER_ID have owner rights', unused: true },
  { name: 'ALERT_CHANNEL_ID', note: 'is not used by this bot: the code has no alert channel', unused: true },
  { name: 'TIMEZONE', note: 'is not used by this bot: times are Europe/Berlin', unused: true },
  { name: 'ROBLOSECURITY', note: 'is not used by this bot: presence stays off', unused: true },
];

export const ALL_VARS = [...REQUIRED_VARS, ...OPTIONAL_VARS.map((item) => item.name)];

const SECRET_NAME = /(TOKEN|KEY|SECRET|COOKIE|PASSWORD|PASSWD|AUTH|ROBLOSECURITY|SESSION)/i;

// Replaces anything that looks like a token, a cookie or a key with [hidden].
export function redact(value, env = process.env) {
  let text = String(value ?? '');
  for (const [name, raw] of Object.entries(env ?? {})) {
    if (!SECRET_NAME.test(name)) continue;
    const secret = String(raw ?? '').trim();
    if (secret.length < 4) continue;
    text = text.split(secret).join('[hidden]');
  }
  text = text.replace(/mfa\.[A-Za-z0-9_-]{20,}(?:\.[A-Za-z0-9_-]{20,})?/g, '[hidden]');
  text = text.replace(/\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{20,}\b/g, '[hidden]');
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [hidden]');
  text = text.replace(/\b(token|key|secret|cookie|password|authorization)\s*[:=]\s*\S+/gi, '$1=[hidden]');
  text = text.replace(/\b[A-Za-z0-9_=-]{32,}\b/g, '[hidden]');
  return text;
}

function loadDotEnv(env) {
  const file = path.join(ROOT, '.env');
  try {
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (/^\s*#/.test(line)) continue;
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (!match) continue;
      let value = match[2];
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (env[match[1]] === undefined) env[match[1]] = value;
    }
  } catch {
    // A broken .env must not stop the check.
  }
}

function nodeMeets(current, range) {
  const match = /(\d+)(?:\.(\d+))?/.exec(String(range ?? ''));
  if (!match) return { ok: true, need: String(range ?? '') };
  const needMajor = Number(match[1]);
  const needMinor = Number(match[2] ?? 0);
  const [major, minor] = String(current).split('.').map(Number);
  return {
    ok: major > needMajor || (major === needMajor && minor >= needMinor),
    need: `${needMajor}.${needMinor}`,
  };
}

function importRoot(rel) {
  return import(pathToFileURL(path.join(ROOT, rel)).href);
}

export async function runReady({ env = process.env } = {}) {
  const actualEnv = { ...env };
  loadDotEnv(actualEnv);
  const lines = [];
  const add = (status, text) => {
    lines.push(`${status} ${redact(text, actualEnv)}`);
  };

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

  // 1. Node.js meets the engine field in package.json.
  const nodeWant = String(pkg.engines?.node ?? '');
  const nodeCheck = nodeMeets(process.versions.node, nodeWant);
  if (nodeCheck.ok) add('PASS', `node ${process.versions.node} meets engines ${nodeWant}`);
  else add('FAIL', `node ${process.versions.node} does not meet engines ${nodeWant}`);

  // 2. Dependencies are installed and npm ls --omit=dev --depth=0 is clean.
  const modules = path.join(ROOT, 'node_modules');
  if (!fs.existsSync(modules)) {
    add('FAIL', 'dependencies: node_modules is missing; run npm ci');
  } else {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const listed = spawnSync(npm, ['ls', '--omit=dev', '--depth=0'], {
      cwd: ROOT,
      env: actualEnv,
      encoding: 'utf8',
      timeout: 60_000,
    });
    if (listed.error) {
      add('FAIL', `dependencies: cannot run npm ls (${listed.error.message})`);
    } else if (listed.status !== 0) {
      const detail = `${listed.stderr ?? ''}\n${listed.stdout ?? ''}`
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(0, 3)
        .join(' | ');
      add('FAIL', `dependencies: npm ls --omit=dev --depth=0 is not clean: ${detail || `exit ${listed.status}`}`);
    } else {
      add('PASS', 'dependencies: node_modules is present and npm ls --omit=dev --depth=0 is clean');
    }
  }

  // 3. Version and command count come from the real command list.
  let version = String(pkg.version ?? '');
  let commandCount = 0;
  try {
    const { VERSION: codeVersion } = await importRoot('src/version.js');
    const { commands, commandPayloads } = await importRoot('src/commands/index.js');
    const { profileCardPayload } = await importRoot('src/features/profile-card.js');
    version = codeVersion;
    commandCount = commands.size;
    const payloads = commandPayloads();
    const registered = payloads.length + (profileCardPayload()?.name ? 1 : 0);
    const free = 100 - registered;
    if (version !== pkg.version) {
      add('FAIL', `version: src/version.js says ${version} but package.json says ${pkg.version}`);
    } else if (commandCount !== payloads.length) {
      add('FAIL', `commands: registry has ${commandCount} commands but ${payloads.length} payloads`);
    } else {
      add(
        'PASS',
        `version ${version}; ${payloads.length} slash commands; ${registered} registered with the profile menu; ${free} free places`,
      );
    }
  } catch (error) {
    add('FAIL', `version and commands: cannot read the real command list (${error.message})`);
  }

  // 4. Required environment variables are present, by name only.
  const has = (name) => Boolean(String(actualEnv[name] ?? '').trim());
  if (has('DISCORD_TOKEN') || has('DISCORD_BOT_TOKEN')) {
    add('PASS', 'DISCORD_TOKEN is set');
  } else {
    add('MISSING', 'DISCORD_TOKEN is not set (needed for the Discord login)');
  }
  if (has('DISCORD_APPLICATION_ID')) {
    add('PASS', 'DISCORD_APPLICATION_ID is set');
  } else {
    add('MISSING', 'DISCORD_APPLICATION_ID is not set (needed for the invite link; copy it from the Developer Portal)');
  }
  for (const item of OPTIONAL_VARS) {
    if (item.unused) {
      add('optional', `${item.name} ${item.note}${has(item.name) ? ' (it is set, but the bot ignores it)' : ''}`);
    } else if (has(item.name)) {
      add('PASS', `${item.name} is set`);
    } else {
      add('optional', `${item.name} is not set (${item.note})`);
    }
  }

  // 5. Clean git worktree, or name the uncommitted files.
  const git = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, env: actualEnv, encoding: 'utf8' });
  if (git.error || git.status !== 0) {
    add('optional', 'git is not available here; cannot check for uncommitted files');
  } else {
    const files = String(git.stdout ?? '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.slice(3).trim());
    if (files.length === 0) add('PASS', 'git worktree is clean');
    else add('FAIL', `git worktree has uncommitted files: ${files.join(', ')}`);
  }

  // 6. Self-check: the state file is readable.
  const dataDir = path.resolve(ROOT, String(actualEnv.DATA_DIR ?? '').trim() || './data');
  const dataLabel = path.relative(ROOT, dataDir) || '.';
  const storeLabel = path.join(dataLabel, 'store.json');
  try {
    if (!fs.existsSync(path.join(dataDir, 'store.json'))) {
      add('PASS', `state file ${storeLabel} is not there yet; a fresh one will be created`);
    } else {
      const parsed = JSON.parse(fs.readFileSync(path.join(dataDir, 'store.json'), 'utf8'));
      if (!parsed || typeof parsed !== 'object') throw new Error('not a JSON object');
      add('PASS', `state file ${storeLabel} is readable`);
    }
  } catch (error) {
    add('FAIL', `state file ${storeLabel} is not readable: ${error.message}`);
  }

  // 7. Self-check: the data folder is writable.
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const probe = path.join(dataDir, `.ready-${process.pid}-${Date.now()}.tmp`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    add('PASS', `data folder ${dataLabel} is writable`);
  } catch (error) {
    add('FAIL', `data folder ${dataLabel} is not writable: ${error.message}`);
  }

  // 8. Self-check: the language files are complete.
  try {
    const { strings, LANGS } = await importRoot('src/i18n.js');
    const pairs = (table, prefix = '') => {
      const out = [];
      for (const [key, value] of Object.entries(table ?? {})) {
        const full = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === 'object') out.push(...pairs(value, full));
        else out.push([full, value]);
      }
      return out;
    };
    const base = new Map(pairs(strings.en));
    const problems = [];
    for (const lang of LANGS ?? ['en', 'de']) {
      const current = new Map(pairs(strings[lang]));
      for (const [key] of base) if (!current.has(key)) problems.push(`${lang} misses ${key}`);
      for (const [key] of current) if (!base.has(key)) problems.push(`en misses ${key}`);
      for (const [key, value] of current) {
        if (typeof value !== 'string' || !value.trim()) problems.push(`${lang}.${key} is empty`);
      }
    }
    if (problems.length > 0) {
      add(
        'FAIL',
        `language files are incomplete: ${problems.slice(0, 3).join('; ')}${problems.length > 3 ? ` (+${problems.length - 3} more)` : ''}`,
      );
    } else {
      add('PASS', `language files are complete: ${base.size} keys in ${(LANGS ?? ['en', 'de']).join(' and ')}`);
    }
  } catch (error) {
    add('FAIL', `language files: cannot read src/i18n.js (${error.message})`);
  }

  // 9. The invite link with the real permissions integer from the code.
  try {
    const { inviteUrl, BOT_PERMISSIONS_BITFIELD } = await importRoot('src/permissions.js');
    const appId = String(actualEnv.DISCORD_APPLICATION_ID ?? '').trim();
    const bitfield = BOT_PERMISSIONS_BITFIELD.toString();
    const url = inviteUrl(appId || 'YOUR_APP_ID');
    if (!url.includes(`permissions=${bitfield}`)) {
      add('FAIL', `invite link does not carry the real permissions integer ${bitfield}`);
    } else {
      add('PASS', `invite link (permissions ${bitfield}): ${url}${appId ? '' : ' (set DISCORD_APPLICATION_ID to fill the client id)'}`);
    }
  } catch (error) {
    add('FAIL', `invite link: cannot read src/permissions.js (${error.message})`);
  }

  // 10. Final line: the memory figure from the bot's own memory check.
  try {
    const { memoryLine } = await importRoot('src/features/memory-log.js');
    add('PASS', memoryLine({ version, commands: commandCount, memory: process.memoryUsage() }));
  } catch (error) {
    add('FAIL', `memory line: ${error.message}`);
  }

  const failed = lines.some((line) => line.startsWith('FAIL ') || line.startsWith('MISSING '));
  return { lines, failed };
}

async function main() {
  try {
    const { lines, failed } = await runReady({ env: process.env });
    for (const line of lines) console.log(line);
    process.exitCode = failed ? 1 : 0;
  } catch (error) {
    console.error(redact(`FAIL ready check crashed: ${error?.message ?? error}`, process.env));
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) await main();
