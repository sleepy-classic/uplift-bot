// Small console logger. No dependency, no log files.
// Secrets never reach a line: every value is redacted before it prints.

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

const SECRET_NAMES = [
  'GEMINI_API_KEY',
  'DISCORD_TOKEN',
  'DISCORD_BOT_TOKEN',
  'SUPABASE_ANON_KEY',
  'UPLIFT_STATS_KEY',
  'UPL_BOT_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

// Replaces any secret value in a text with [hidden]. Short values are ignored.
export function redact(value) {
  let text = typeof value === 'string' ? value : String(value ?? '');
  for (const name of SECRET_NAMES) {
    const secret = String(process.env?.[name] ?? '').trim();
    if (secret.length < 8) continue;
    text = text.split(secret).join('[hidden]');
  }
  return text;
}

export function log(...args) {
  console.log(`[${stamp()}]`, ...args.map(redact));
}

export function logWarn(...args) {
  console.warn(`[${stamp()}] !`, ...args.map(redact));
}

export function logError(where, error) {
  const detail = error?.stack ?? error?.message ?? String(error);
  console.error(`[${stamp()}] x ${redact(where)}:`, redact(detail));
}
