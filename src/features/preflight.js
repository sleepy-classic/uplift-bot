// v1.18.0: the bot says plainly what it cannot do.
//
// At boot it looks at the four keys and the two rooms it needs. Each missing
// thing becomes one short line that says what waits. A key name is shown; a key
// value never is.
//
// The card goes to #staff-notes only when something is missing, and only once
// per boot. When everything is ready, the boot posts nothing at all.

import { config } from '../config.js';
import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';
import { findChannel } from '../setup.js';
import { logWarn } from '../logger.js';

// The four keys, in the order the card lists them.
export const KEYS = [
  { name: 'DISCORD_TOKEN', env: ['DISCORD_TOKEN', 'DISCORD_BOT_TOKEN'], why: 'preflight.noToken' },
  { name: 'UPLIFT_STATS_KEY', env: ['UPLIFT_STATS_KEY', 'SUPABASE_ANON_KEY'], why: 'preflight.noStats' },
  { name: 'UPL_BOT_KEY', env: ['UPL_BOT_KEY'], why: 'preflight.noBotKey' },
  { name: 'GEMINI_API_KEY', env: ['GEMINI_API_KEY'], why: 'preflight.noAssistant' },
];

// The two rooms, and the line that says what waits.
export const ROOMS = [
  { name: 'stats', why: 'preflight.noStatsRoom' },
  { name: 'changelog', why: 'preflight.noChangelogRoom' },
];

function has(env, names) {
  return names.some((name) => Boolean(String(env?.[name] ?? '').trim()));
}

function roomOf(guild, name) {
  const wanted = String(name).toLowerCase();
  for (const channel of guild?.channels?.cache?.values?.() ?? []) {
    if (String(channel?.name).toLowerCase() === wanted) return channel;
  }
  return null;
}

// Can the bot send here? When it cannot tell, it says yes: a wrong warning is
// worse than a quiet boot.
function canSend(channel, guild) {
  const me = guild?.members?.me;
  if (!channel || !me) return Boolean(channel);
  try {
    const perms = channel.permissionsFor?.(me);
    if (!perms || typeof perms.has !== 'function') return true;
    const send = perms.has('SendMessages');
    return send !== false;
  } catch {
    return true;
  }
}

// The report: what is there, what is missing, and one line per missing thing.
export function checkReadiness({ guild = null, env = process.env } = {}) {
  const keys = KEYS.map((key) => ({ name: key.name, ok: has(env, key.env), why: key.why }));
  const rooms = ROOMS.map((room) => {
    const channel = guild ? roomOf(guild, room.name) : null;
    return { name: room.name, ok: Boolean(channel) && canSend(channel, guild), why: room.why };
  });
  const missing = [
    ...keys.filter((key) => !key.ok).map((key) => ({ name: key.name, line: key.why })),
    ...rooms.filter((room) => !room.ok).map((room) => ({ name: room.name, line: room.why })),
  ];
  return { keys, rooms, missing, ready: missing.length === 0 };
}

// The card. With nothing missing it says that in one line, for /health check.
export function readinessSpec(lang, report) {
  const sections = [];
  if (report.missing.length > 0) {
    sections.push(
      section(
        t(lang, 'preflight.sectionMissing'),
        report.missing.map((entry) => `${S.cross} ${t(lang, entry.line)}`).join('\n'),
      ),
    );
    sections.push(
      section(
        t(lang, 'preflight.sectionKeys'),
        report.keys.map((key) => `${key.ok ? S.tick : S.cross} ${key.name}`).join('\n'),
      ),
    );
    sections.push(
      section(
        t(lang, 'preflight.sectionRooms'),
        report.rooms.map((room) => `${room.ok ? S.tick : S.cross} #${room.name}`).join('\n'),
      ),
    );
  }
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'preflight.title'),
        intro:
          report.missing.length > 0
            ? t(lang, 'preflight.intro', { count: report.missing.length })
            : t(lang, 'preflight.ready', { keys: report.keys.length, rooms: report.rooms.length }),
        sections,
      }),
    ],
  };
}

export function readinessPayload(lang, report) {
  return buildPanelPayload(readinessSpec(lang, report), 0, null);
}

// Runs once per boot. A second call in the same process does nothing.
let announced = false;

export function resetPreflight() {
  announced = false;
}

export async function runPreflight(client, { store = null, env = process.env, say = () => {}, guildId = null } = {}) {
  if (announced) return { posted: false, reason: 'once' };
  announced = true;

  const wanted = String(guildId ?? config.guildId ?? '');
  const guild = wanted ? client?.guilds?.cache?.get?.(wanted) ?? null : null;
  const report = checkReadiness({ guild, env });
  if (report.ready) {
    say('Preflight: everything is ready.');
    return { posted: false, reason: 'ready', report };
  }
  if (!guild) {
    logWarn(`Preflight: ${report.missing.length} thing(s) missing, no guild to tell.`);
    return { posted: false, reason: 'guild', report };
  }

  const channel = await findChannel(guild, 'staff-notes').catch(() => null);
  if (!channel?.send) {
    logWarn('Preflight: #staff-notes is missing, so the card waits.');
    return { posted: false, reason: 'channel', report };
  }

  const lang = store?.language?.(guild.id) ?? 'en';
  await channel.send(readinessPayload(lang, report));
  say(`Preflight: ${report.missing.length} line(s) in #staff-notes.`);
  return { posted: true, reason: 'posted', report };
}
