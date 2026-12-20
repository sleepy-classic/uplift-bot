// v1.33.2: the top-level command list is folded into three groups. Discord
// allows 100 global commands. The full top-level list is written down here,
// so any change to it is deliberate, and every folded command keeps a real
// subcommand path and its old options.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FOLDED_COMMANDS,
  GROUPS,
  SUBCOMMAND_ROUTES,
  logicalPayloads,
  payloads,
} from '../src/commands/definitions.js';
import { COMMAND_NAMES, commandPayloads, commands, handlersByName, resolveCommand } from '../src/commands/index.js';
import { profileCardPayload } from '../src/features/profile-card.js';

const TOP_LEVEL = [
  'about', 'account', 'admin', 'answer', 'answers', 'apply', 'ask', 'assistant-stats', 'audit', 'ban', 'brief', 'build', 'changelog',
  'clean', 'close', 'colors', 'compare', 'demos', 'digest', 'docs', 'event', 'events', 'faq', 'giveaway', 'health', 'help', 'idea', 'ideas', 'invite',
  'kb', 'kick', 'knowledge', 'language', 'links', 'lock', 'milestone', 'note', 'permissions', 'ping', 'plan', 'poll', 'price',
  'random', 'recap', 'report', 'roadmap', 'roles', 'room', 'rules', 'score', 'serverinfo', 'setup-check', 'site', 'site-of-the-week',
  'slowmode', 'start', 'stats', 'status', 'status-public', 'suggest', 'support', 'support-stats', 'theme', 'ticket', 'ticket-stats', 'timeout', 'transcript',
  'unanswered', 'unlock', 'upgrade', 'userinfo', 'visits', 'warn', 'welcome-preview',
].sort();

const START_COMMANDS = ['setup-check', 'language', 'upgrade', 'build', 'help'];
const GROUP_NAMES = ['admin', 'room', 'account'];

test('the global command count stays under 100 and the top-level list is deliberate', () => {
  assert.deepEqual(COMMAND_NAMES, TOP_LEVEL);
  assert.ok(TOP_LEVEL.length <= 100, `top-level commands: ${TOP_LEVEL.length}`);
  // The slash commands plus the one user context menu command are registered together.
  const body = [...commandPayloads(), profileCardPayload()];
  assert.equal(commandPayloads().length, TOP_LEVEL.length);
  assert.ok(body.length <= 100, `global commands: ${body.length} (Discord allows 100)`);
  assert.equal(new Set(COMMAND_NAMES).size, COMMAND_NAMES.length, 'a top-level command is repeated');
});

test('the five start commands stay top-level and have no subcommand level', () => {
  for (const name of START_COMMANDS) {
    assert.ok(COMMAND_NAMES.includes(name), `/${name} must stay top-level`);
    assert.equal(SUBCOMMAND_ROUTES.has(name), false, `/${name} must not be grouped`);
    const options = payloads.get(name)?.options ?? [];
    assert.equal(options.some((option) => option.type === 1), false, `/${name} must not need a second level`);
  }
});

test('all three groups have subcommands, no group is empty, and every route has a handler', () => {
  assert.deepEqual(GROUPS.map((payload) => payload.name).sort(), [...GROUP_NAMES].sort());
  for (const name of GROUP_NAMES) {
    const payload = payloads.get(name);
    assert.ok(payload, `/${name} is missing`);
    const subcommands = payload.options ?? [];
    assert.ok(subcommands.length > 0, `/${name} is empty`);
    assert.ok(subcommands.length <= 25, `/${name} has ${subcommands.length} subcommands (Discord allows 25)`);
    const route = SUBCOMMAND_ROUTES.get(name);
    assert.ok(route && route.size === subcommands.length, `/${name} routes do not match its subcommands`);
    for (const sub of subcommands) {
      assert.equal(sub.type, 1, `/${name} ${sub.name} is not a subcommand`);
      assert.match(sub.name, /^[-_\p{Ll}\p{N}]{1,32}$/u, `bad subcommand name: ${name} ${sub.name}`);
      assert.ok(sub.description?.length > 0 && sub.description.length <= 100, `${name} ${sub.name}: bad description`);
      assert.ok((sub.options?.length ?? 0) <= 25, `${name} ${sub.name}: too many options`);
      assert.ok((sub.options ?? []).every((option) => option.type !== 1), `${name} ${sub.name}: a second nesting level`);
      const logical = route.get(sub.name);
      assert.ok(logical, `/${name} ${sub.name} has no route`);
      assert.equal(typeof handlersByName[logical], 'function', `/${name} ${sub.name} has no handler`);
    }
  }
});

test('every folded command has a working subcommand path and keeps its options', () => {
  for (const [logical, paths] of FOLDED_COMMANDS) {
    assert.equal(payloads.has(logical), false, `/${logical} is still top-level`);
    assert.ok(paths.length > 0, `/${logical} has no subcommand path`);
    const original = logicalPayloads.get(logical);
    assert.ok(original, `/${logical} has no logical definition`);
    for (const { group, subcommand } of paths) {
      const groupPayload = payloads.get(group);
      const sub = groupPayload?.options?.find((option) => option.name === subcommand);
      assert.ok(sub, `/${logical} has no /${group} ${subcommand}`);
      if (logical === 'wall') {
        const nested = original.options.find((option) => option.type === 1 && option.name === subcommand);
        assert.deepEqual(sub, JSON.parse(JSON.stringify(nested)), `/room ${subcommand} lost its options`);
      } else {
        assert.equal(sub.description, original.description, `/${logical} lost its description`);
        assert.deepEqual(sub.options ?? [], JSON.parse(JSON.stringify(original.options ?? [])), `/${logical} lost its options`);
      }
      assert.equal(SUBCOMMAND_ROUTES.get(group).get(subcommand), logical);
      const fake = { commandName: group, options: { getSubcommand: () => subcommand } };
      const resolved = resolveCommand(fake);
      assert.equal(resolved?.name, logical, `/${group} ${subcommand} does not resolve`);
      assert.equal(resolved?.execute, handlersByName[logical], `/${group} ${subcommand} runs the wrong handler`);
    }
  }
});

test('all 95 old commands are still reachable: top-level or through one subcommand path', () => {
  assert.equal(logicalPayloads.size, 95);
  for (const name of logicalPayloads.keys()) {
    assert.ok(payloads.has(name) || FOLDED_COMMANDS.has(name), `/${name} was lost in the fold`);
  }
});

test('a grouped command runs the handler of its chosen subcommand', async () => {
  assert.equal(commandPayloads().length, 74);
  const sent = [];
  const interaction = {
    commandName: 'room',
    guildId: 'g1',
    user: { id: 'u1' },
    options: { getSubcommand: () => 'subscribe' },
    reply: async (payload) => {
      sent.push(payload);
      return payload;
    },
  };
  const store = { isSubscribed: () => false, subscribe: () => {}, unsubscribe: () => {} };
  await commands.get('room').execute(interaction, { lang: 'en', store });
  assert.equal(sent.length, 1, '/room subscribe gave no reply');
  assert.match(JSON.stringify(sent[0]), /subscribe|upgrade/i);
});
