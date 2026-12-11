// Piece 41: the command list, as knowledge for the assistant.
// A question about the bot ("which command saves an answer?") now has an
// answer that comes from the registry itself, so it can never drift from the
// commands that really exist.

import { config } from '../config.js';

export function commandEntry(payload) {
  const name = String(payload?.name ?? '').trim();
  if (!name) return null;
  const en = String(payload.description ?? '').slice(0, 180);
  const de = String(payload.description_localizations?.de ?? payload.description ?? '').slice(0, 180);
  return {
    id: `cmd-${name}`,
    url: `${config.siteUrl}/#check`,
    title: `/${name}`,
    tags: `command befehl ${name} bot help liste list`,
    quote: en,
    lines: [en],
    de: { title: `/${name}`, quote: de, lines: [de] },
  };
}

// One page per command, plus one page that lists them all.
export function commandKnowledge(payloads = []) {
  const list = (Array.isArray(payloads) ? payloads : []).filter((payload) => payload?.name);
  const pages = list.map(commandEntry).filter(Boolean);
  const all = {
    id: 'commands',
    url: `${config.siteUrl}/#check`,
    title: 'Commands in Discord',
    tags: 'commands befehle help liste list ubersicht overview',
    quote: `Uplift has ${list.length} commands. /support is the door, and every command has a card.`,
    lines: list.map((payload) => `/${payload.name} — ${String(payload.description ?? '').slice(0, 120)}`),
    de: {
      title: 'Befehle in Discord',
      quote: `Uplift hat ${list.length} Befehle. /support ist die Tür, und jeder Befehl hat eine Karte.`,
      lines: list.map(
        (payload) =>
          `/${payload.name} — ${String(payload.description_localizations?.de ?? payload.description ?? '').slice(0, 120)}`,
      ),
    },
  };
  return [all, ...pages];
}
