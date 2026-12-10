// The manifest: a small file that remembers what the setup made.
// A reset reads this file and touches nothing else. A channel, category or role
// that the bot did not create is never in it, so a reset can never remove it.

import fs from 'node:fs';
import path from 'node:path';
import { logError } from '../logger.js';

export const KINDS = ['roles', 'categories', 'channels'];

const EMPTY_GUILD = () => ({ roles: {}, categories: {}, channels: {}, created: Date.now(), updated: 0 });

export function createManifest({ dir = './data', file = 'manifest.json', memory = false } = {}) {
  const target = path.join(dir, file);
  let data = { guilds: {} };

  if (!memory) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(target)) {
        const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
        data = { guilds: {}, ...parsed };
        data.guilds ??= {};
      }
    } catch (error) {
      logError('manifest: cannot read the file', error);
    }
  }

  function save() {
    if (memory) return;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${target}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
      fs.renameSync(tmp, target);
    } catch (error) {
      logError('manifest: cannot write the file', error);
    }
  }

  function ensure(guildId) {
    const id = String(guildId);
    data.guilds[id] ??= EMPTY_GUILD();
    for (const kind of KINDS) data.guilds[id][kind] ??= {};
    return data.guilds[id];
  }

  const manifest = {
    data,
    file: target,

    save,

    guild(guildId) {
      return ensure(guildId);
    },

    // Called by the setup for everything it creates. A second run keeps the first id.
    record(guildId, kind, { name, id }) {
      if (!KINDS.includes(kind)) throw new Error(`Unknown manifest kind: ${kind}`);
      const entry = ensure(guildId);
      entry[kind][String(name)] = { id: String(id), at: Date.now() };
      entry.updated = Date.now();
      save();
      return entry[kind][String(name)];
    },

    forget(guildId, kind, name) {
      const entry = ensure(guildId);
      const key = String(name);
      const had = Object.prototype.hasOwnProperty.call(entry[kind], key);
      delete entry[kind][key];
      if (had) {
        entry.updated = Date.now();
        save();
      }
      return had;
    },

    entries(guildId, kind) {
      const table = ensure(guildId)[kind] ?? {};
      return Object.entries(table).map(([name, value]) => ({ name, id: String(value?.id ?? ''), at: Number(value?.at ?? 0) }));
    },

    ids(guildId, kind) {
      return manifest.entries(guildId, kind).map((entry) => entry.id);
    },

    // True only when this exact object is the one the setup made.
    owns(guildId, kind, name, id) {
      const found = ensure(guildId)[kind]?.[String(name)];
      return Boolean(found && String(found.id) === String(id));
    },

    clear(guildId) {
      data.guilds[String(guildId)] = { ...EMPTY_GUILD(), updated: Date.now() };
      save();
      return data.guilds[String(guildId)];
    },

    summary(guildId) {
      const entry = ensure(guildId);
      return {
        roles: Object.keys(entry.roles).length,
        categories: Object.keys(entry.categories).length,
        channels: Object.keys(entry.channels).length,
      };
    },
  };

  return manifest;
}
