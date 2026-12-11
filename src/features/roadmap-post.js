// v1.22.0: the "Being built now" card for #roadmap.
//
// It goes out only when the open pull requests changed since the last card. The
// small signature of that list is kept in the store, so a restart posts nothing.

import { t } from '../i18n.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';
import { roadmapGroups } from './roadmap-live.js';

export const POSTED_KEY = 'roadmap.posted';
export const ROADMAP_CHANNEL = 'roadmap';

// What the list is, in one short string: a number, a version and a title per PR.
export function buildingSignature(cache) {
  return roadmapGroups(cache)
    .building.map((entry) => `${entry.number}:${entry.version ?? ''}:${entry.title}`)
    .join('|');
}

export function buildingLines(lang, cache) {
  const { building } = roadmapGroups(cache);
  if (building.length === 0) return t(lang, 'roadmap.live.empty');
  return building
    .map((entry) => (entry.version ? `#${entry.number} ${entry.title} · v${entry.version}` : `#${entry.number} ${entry.title}`))
    .join('\n');
}

export function buildingSpec(lang, cache) {
  return {
    lang,
    image: 'commands',
    pages: [
      page({
        title: t(lang, 'roadmap.live.building'),
        intro: t(lang, 'roadmap.live.buildingIntro'),
        sections: [section(t(lang, 'roadmap.live.building'), buildingLines(lang, cache))],
      }),
    ],
  };
}

function roadmapRoom(guild) {
  const rooms = [...(guild?.channels?.cache?.values?.() ?? [])].filter(
    (entry) => String(entry?.name).toLowerCase() === ROADMAP_CHANNEL,
  );
  return rooms.find((entry) => entry?.type === 0) ?? rooms[0] ?? null;
}

// One quiet card, only for a changed list. Nothing else happens.
export async function postBuildingCard(guild, { store = null, lang = 'en', cache = null } = {}) {
  if (!guild) return { posted: false, reason: 'guild' };
  if (!cache) return { posted: false, reason: 'noCopy' };
  const signature = buildingSignature(cache);
  if (signature === '') return { posted: false, reason: 'empty' };
  if (store?.meta?.(guild.id)?.[POSTED_KEY] === signature) return { posted: false, reason: 'unchanged' };
  const channel = roadmapRoom(guild);
  if (!channel?.send) return { posted: false, reason: 'channel' };
  // The mark is written first: a crash after the send must not post twice.
  store?.setMeta?.(guild.id, POSTED_KEY, signature);
  await channel.send(buildPanelPayload(buildingSpec(lang, cache), 0, null));
  return { posted: true };
}
