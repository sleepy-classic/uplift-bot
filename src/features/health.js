// The owner-only health page: uptime, memory, the env names, the last command
// errors and the last good answer of each API call.
// A name is shown as a tick or a cross. A value is never shown.

import { S, VERSION, formatDuration, formatMb, mono } from '../ui/theme.js';
import { page, section } from '../ui/panel.js';
import { t } from '../i18n.js';

// The five names the bot reads. Two of them have a fallback, and the cross says
// what the process really has.
export function envReport(env = process.env) {
  return [
    { name: 'DISCORD_TOKEN', set: Boolean(String(env.DISCORD_TOKEN ?? env.DISCORD_BOT_TOKEN ?? '').trim()) },
    { name: 'GUILD_ID', set: Boolean(String(env.GUILD_ID ?? '').trim()) },
    {
      name: 'UPL_BOT_KEY',
      set: Boolean(String(env.UPL_BOT_KEY ?? '').trim()),
    },
    {
      name: 'UPLIFT_STATS_KEY',
      set: Boolean(String(env.UPLIFT_STATS_KEY ?? env.SUPABASE_ANON_KEY ?? '').trim()),
    },
    { name: 'DATA_DIR', set: Boolean(String(env.DATA_DIR ?? '').trim()) },
  ];
}

function when(at) {
  const ms = Number(at);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return `<t:${Math.floor(ms / 1000)}:R>`;
}

// `view` comes from the command: numbers, env names, errors and API times.
export function healthSpec(lang, view = {}) {
  const {
    version = VERSION,
    uptimeMs = 0,
    memory = {},
    env = [],
    errors = [],
    apis = [],
    linked = 0,
  } = view;

  const envLines = env
    .map((entry) => `${entry.set ? S.tick : S.cross} ${mono(entry.name)}`)
    .join('\n');

  const errorLines =
    errors.length > 0
      ? errors
          .map((entry) => {
            const at = when(entry.at);
            const head = `${S.cross} /${String(entry.name ?? '?').slice(0, 30)}`;
            return `${head}${at ? ` ${S.dot} ${at}` : ''}\n-# ${String(entry.message ?? '').slice(0, 120)}`;
          })
          .join('\n')
      : t(lang, 'health.noErrors');

  const apiLines = apis
    .map((entry) => {
      const at = when(entry.at);
      return at
        ? `${S.tick} ${entry.name} ${S.dot} ${at}`
        : `${S.cross} ${entry.name} ${S.dot} ${t(lang, 'health.never')}`;
    })
    .join('\n');

  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'health.title'),
        intro: t(lang, 'health.intro'),
        sections: [
          section(t(lang, 'health.version'), `${mono(version)}\n-# ${t(lang, 'health.uptime')} ${formatDuration(uptimeMs)}`),
          section(
            t(lang, 'health.memory'),
            `${mono(formatMb(memory.heapUsed))} ${S.dot} ${t(lang, 'health.memoryTotal')} ${mono(formatMb(memory.rss))}`,
          ),
          section(t(lang, 'health.env'), envLines || t(lang, 'health.never')),
          section(t(lang, 'health.apis'), apiLines || t(lang, 'health.never')),
          section(t(lang, 'health.errors'), errorLines),
          section(t(lang, 'health.linked'), mono(String(linked))),
        ],
      }),
    ],
  };
}
