// The single list of environment variables the bot cannot start without.
// MOVE-HOST.md must list the same names; test/move-host.test.js checks it.
// A variable is named here, never its value.

export const REQUIRED_ENV = [
  {
    name: 'DISCORD_TOKEN',
    aliases: ['DISCORD_BOT_TOKEN'],
    why: 'the Discord bot login',
  },
];

function hasValue(env, item) {
  return [item.name, ...(item.aliases ?? [])].some((name) => Boolean(String(env?.[name] ?? '').trim()));
}

export function missingRequiredEnv(env = process.env) {
  return REQUIRED_ENV.filter((item) => !hasValue(env, item));
}

export function requiredEnvMessage(missing) {
  const first = missing?.[0];
  if (!first) return '';
  return `Missing required environment variable ${first.name}. It is used for ${first.why}.`;
}
