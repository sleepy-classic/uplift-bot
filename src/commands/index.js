// One registry: command payload plus the function that runs it.

import { payloads, SUBCOMMAND_ROUTES } from './definitions.js';
import { handlers as general } from './general.js';
import { handlers as studio } from './studio.js';
import { handlers as community } from './community.js';
import { handlers as moderation } from './moderation.js';
import { handlers as panels } from './panels.js';
import { handlers as support } from './support.js';
import { handlers as profile } from './profile.js';
import { handlers as extras } from './extras.js';
import { handlers as roles } from './roles.js';
import { handlers as apply } from './apply.js';
import { handlers as events } from './events.js';
import { handlers as giveaway } from './giveaway.js';
import { handlers as tickets } from './tickets.js';
import { handlers as assistant } from './assistant.js';
import { handlers as reset } from './reset.js';
import { handlers as staff } from './staff.js';
import { handlers as live } from './live.js';
import { handlers as account } from './account.js';
// v1.15.0: /build and /upgrade, started by the shared flow.
import { handlers as build } from './build.js';
// v1.27.0: /start, the front door.
import { handlers as front } from './front.js';
// v1.27.0: /knowledge, the new read of the site.
import { handlers as siteKnowledge } from './knowledge.js';
// v1.30.0: /brief, /plan and /referral.
import { handlers as uplift } from './uplift.js';
// v1.28.0: /answers and /recap, what the team taught.
import { handlers as learned } from './answers.js';
import { handlers as weeklyRecap } from './recap.js';

// The panel handlers come last: they replace the older card handlers of the same name.
const handlers = {
  ...general,
  ...studio,
  ...community,
  ...moderation,
  ...panels,
  ...support,
  ...profile,
  ...extras,
  ...roles,
  ...apply,
  ...events,
  ...giveaway,
  ...tickets,
  ...assistant,
  ...reset,
  ...staff,
  // v1.9.0 last: /stats and /wall answer with the live panels.
  ...live,
  // v1.11.0: /link, /my-sites, /my-builds, /unlink and /health.
  ...account,
  // v1.15.0: /build and /upgrade.
  ...build,
  // v1.27.0: /start and /knowledge.
  ...front,
  ...siteKnowledge,
  // v1.30.0: /brief, /plan and /referral.
  ...uplift,
  // v1.28.0: /answers and /recap.
  ...learned,
  ...weeklyRecap,
};

export const handlersByName = handlers;

// A grouped command runs the handler of its chosen subcommand. The option
// resolver hoists subcommand options, so the handler needs no changes.
export const commands = new Map(
  [...payloads.entries()].map(([name, payload]) => {
    const route = SUBCOMMAND_ROUTES.get(name);
    if (route) {
      for (const [subcommand, logical] of route) {
        if (typeof handlers[logical] !== 'function') {
          throw new Error(`No handler for /${name} ${subcommand} (/${logical}). Add it in src/commands/*.js.`);
        }
      }
      const execute = async (interaction, context) => {
        const subcommand = interaction.options?.getSubcommand?.(false) ?? null;
        const logical = subcommand ? route.get(subcommand) : null;
        if (!logical) throw new Error(`Unknown subcommand /${name} ${subcommand ?? ''}.`);
        return handlers[logical](interaction, context);
      };
      return [name, { data: payload, execute, route }];
    }
    const execute = handlers[name];
    if (typeof execute !== 'function') {
      throw new Error(`No handler for /${name}. Add it in src/commands/*.js.`);
    }
    return [name, { data: payload, execute }];
  }),
);

// The command that really runs an interaction, also inside a group.
export function resolveCommand(interaction) {
  const topName = String(interaction?.commandName ?? '');
  const command = commands.get(topName);
  if (!command) return null;
  if (!command.route) return { name: topName, topName, subcommand: null, execute: command.execute };
  const subcommand = interaction.options?.getSubcommand?.(false) ?? null;
  const name = subcommand ? command.route.get(subcommand) ?? null : null;
  if (!name) return null;
  const execute = handlers[name];
  return typeof execute === 'function' ? { name, topName, subcommand, execute } : null;
}

export function commandPayloads() {
  return [...commands.values()].map((command) => command.data);
}

export const COMMAND_NAMES = [...commands.keys()].sort();
