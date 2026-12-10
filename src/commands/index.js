// One registry: command payload plus the function that runs it.

import { builders, payloads } from './definitions.js';
import { handlers as general } from './general.js';
import { handlers as studio } from './studio.js';
import { handlers as community } from './community.js';
import { handlers as moderation } from './moderation.js';

const handlers = { ...general, ...studio, ...community, ...moderation };

export const commands = new Map(
  builders.map((builder) => {
    const payload = payloads.get(builder.name);
    const execute = handlers[payload.name];
    if (typeof execute !== 'function') {
      throw new Error(`No handler for /${payload.name}. Add it in src/commands/*.js.`);
    }
    return [payload.name, { data: payload, execute }];
  }),
);

export function commandPayloads() {
  return [...commands.values()].map((command) => command.data);
}

export const COMMAND_NAMES = [...commands.keys()].sort();
