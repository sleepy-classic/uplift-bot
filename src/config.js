// Reads the whole configuration from environment variables.
// A token is never written to a file, never logged and never committed.

import fs from 'node:fs';

export const DEFAULT_GUILD_ID = '1580588452624212041';
export const DEFAULT_SITE_URL = 'https://uplift-nro00c.freebuff.site';
// The one public function the site writes its numbers to.
export const DEFAULT_STATS_URL = 'https://lwxtgbleoysggleccprd.supabase.co/functions/v1/upl-stats';
// v1.11.0: the bot-only function that links a member to a site account.
export const DEFAULT_LINK_URL = 'https://lwxtgbleoysggleccprd.supabase.co/functions/v1/upl-link';
// v1.15.0: the two public functions behind /build and /upgrade. UPLIFT_SITE_URL
// overrides this base.
export const DEFAULT_FUNCTIONS_URL = 'https://lwxtgbleoysggleccprd.supabase.co/functions/v1';

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

// Optional convenience for local runs: read .env when present.
// Real values from the host always win. The file is gitignored.
function loadDotEnv(file = '.env') {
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
      if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    }
  } catch {
    // A broken .env must not stop the bot.
  }
}

export function readConfig(env = process.env, { strict = false } = {}) {
  const dryRun = bool(env.DRY_RUN, false);
  // DISCORD_TOKEN is the name in .env.example. A host that saves the secret as
  // DISCORD_BOT_TOKEN works too.
  const token = String(env.DISCORD_TOKEN ?? env.DISCORD_BOT_TOKEN ?? '').trim();
  const guildId = (env.GUILD_ID ?? '').trim() || DEFAULT_GUILD_ID;

  if (strict && !dryRun && !token) {
    throw new Error(
      'DISCORD_TOKEN is missing. Copy .env.example to .env, paste your bot token, and start again.',
    );
  }
  if (guildId && !/^\d{5,25}$/.test(guildId)) {
    throw new Error(`GUILD_ID "${guildId}" is not a Discord server id (it must be digits only).`);
  }

  return {
    token,
    guildId,
    dryRun,
    siteUrl: ((env.SITE_URL ?? '').trim() || DEFAULT_SITE_URL).replace(/\/+$/, ''),
    discordInvite: (env.DISCORD_INVITE_URL ?? '').trim() || `${((env.SITE_URL ?? '').trim() || DEFAULT_SITE_URL).replace(/\/+$/, '')}/#community`,
    dataDir: (env.DATA_DIR ?? '').trim() || './data',
    // Live numbers from the Supabase function. The anon key is read from env
    // and is never logged, written to a file or sent anywhere else.
    statsUrl: ((env.UPLIFT_STATS_URL ?? '').trim() || DEFAULT_STATS_URL).replace(/\/+$/, ''),
    statsKey: String(env.UPLIFT_STATS_KEY ?? env.SUPABASE_ANON_KEY ?? '').trim(),
    // v1.11.0: the account link API. The key stays in the environment only.
    uplUrl: ((env.UPLIFT_LINK_URL ?? '').trim() || DEFAULT_LINK_URL).replace(/\/+$/, ''),
    uplBotKey: String(env.UPL_BOT_KEY ?? '').trim(),
    // v1.15.0: the public functions of the site. The anon key is the same one the
    // stats function reads, and it is never logged.
    siteBase: ((env.UPLIFT_SITE_URL ?? '').trim() || DEFAULT_FUNCTIONS_URL).replace(/\/+$/, ''),
    siteKey: String(env.UPLIFT_STATS_KEY ?? env.SUPABASE_ANON_KEY ?? '').trim(),
    // Optional: a user id that may always run /server-reset, next to the server
    // owner and the administrators.
    botOwnerId: (env.BOT_OWNER_ID ?? '').trim(),
    // v1.22.0: the shop repo behind /roadmap. The repo is public, so a token is
    // optional; it only raises the rate limit. A token is never logged.
    roadmapOwner: (env.ROADMAP_OWNER ?? '').trim() || 'sleepy-classic',
    roadmapRepo: (env.ROADMAP_REPO ?? '').trim() || 'uplift',
    githubToken: String(env.GITHUB_TOKEN ?? '').trim(),
    defaultLanguage: 'en',
  };
}

loadDotEnv();

export const config = readConfig(process.env);

export function assertConfig(cfg = config) {
  if (cfg.dryRun) return cfg;
  if (!cfg.token) {
    throw new Error(
      'DISCORD_TOKEN is missing. Copy .env.example to .env, paste your bot token, and start again.',
    );
  }
  if (cfg.token.split('.').length !== 3) {
    throw new Error('DISCORD_TOKEN does not look like a bot token (three parts, separated by dots). Copy it again from the Developer Portal.');
  }
  return cfg;
}