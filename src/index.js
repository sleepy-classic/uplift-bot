// Uplift bot entry point.
// Long-running process: login, register commands, run the idempotent setup, listen.

import { pathToFileURL } from 'node:url';
import {
  Client,
  ChannelType,
  GatewayIntentBits,
  Partials,
  Events,
  ActivityType,
  MessageFlags,
  PermissionFlagsBits,
  REST,
  Routes,
} from 'discord.js';
import { config, assertConfig } from './config.js';
import { missingRequiredEnv, requiredEnvMessage } from './required-env.js';
import { createStore } from './store.js';
import { log, logWarn, logError, redact } from './logger.js';
import { commands, commandPayloads, resolveCommand } from './commands/index.js';
import { setupGuild } from './setup.js';
import { createManifest } from './features/manifest.js';
import { resumeReminders } from './features/reminders.js';
import { auditPermissions } from './commands/definitions.js';
import { createAutomod } from './features/automod.js';
import { createStats } from './features/stats.js';
import { createLiveStats, startStatsLoop } from './features/live-stats.js';
import { postRelease } from './features/changelog.js';
import { runPreflight } from './features/preflight.js';
import { runRoom } from './features/room-check.js';
import { handleDirectMessage } from './features/dm-score.js';
import { awardXp } from './features/levels.js';
import { onMemberAdd } from './features/members.js';
import { handleButton, handleReaction } from './features/interactions.js';
import { handleUiInteraction } from './features/ui-router.js';
import { isTicketChannel } from './features/tickets.js';
import { handleTicketFlow } from './features/ticket-flow.js';
import { handleFlow, startFlow } from './features/flow.js';
import { handleJoinInteraction, onGuildCreate } from './features/join-welcome.js';
// v1.30.0: the site brief form and its plan picker.
import { handleBriefInteraction } from './features/briefs.js';
// v1.31.0: the one-tap site check, and the reply time in /health.
import { handleQuickCheck } from './features/quick-check.js';
// v1.33.0: /mydata, the member's own data list and delete confirm.
import { handleMyDataInteraction } from './features/my-data.js';
// v1.31.0: the one ticket card, and the member menu.
import { handleTicketCard, maybeNotify, openTicketCard } from './features/ticket-card.js';
import { handleProfileCard, isProfileCard, profileCardPayload } from './features/profile-card.js';
import { handleAssistantMessage, isAssistantThread } from './features/assistant.js';
// v1.27.0: one short read of the site at boot, and the copy on disk.
import { loadKnowledge } from './knowledge/live.js';
// Piece 41: the command list is knowledge too, and so is the design library.
import { mergeExtra } from './knowledge/search.js';
import { commandKnowledge } from './knowledge/commands.js';
import { slaPass, SLA_TICK_MS } from './features/sla.js';
// v1.28.0: the answers the team saves, the quiet-ticket care and the recap.
import { initAnswers, seedAnswers } from './features/learn.js';
import { offerLearnSave } from './features/learn-offer.js';
import { carePass } from './features/ticket-care.js';
import { runRecapCheck } from './features/recap.js';
import { isStaff } from './guards.js';
import { resumeGiveaways } from './commands/giveaway.js';
import { sweepPages } from './ui/pages.js';
import { errorCard } from './ui/embeds.js';
import { buildPanelPayload } from './ui/panel.js';
import { failureLang, failureSpec, interactionLang } from './features/failure.js';
import { VERSION } from './ui/theme.js';
import { startMemoryLog } from './features/memory-log.js';
import { t } from './i18n.js';

const E = MessageFlags.Ephemeral;

// v1.8.0: every command says who may use it, and none may work in a DM.
function logPermissionAudit() {
  const report = auditPermissions();
  if (report.missing.length > 0) logWarn(`Commands without a permission set: ${report.missing.join(', ')}.`);
  if (report.dm.length > 0) logWarn(`Commands that would work in a DM: ${report.dm.join(', ')}.`);
  if (report.mismatched.length > 0) logWarn(`Commands with a wrong permission field: ${report.mismatched.join(', ')}.`);
  if (report.ok) log(`Permissions: all ${report.total} commands say who may use them, and none works in a DM.`);
  return report;
}

export function createClient() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.DirectMessages, // v1.10.0: the score by DM
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMessageReactions,
    ],
    partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.GuildMember],
  });
  client.commands = commands;
  return client;
}

async function registerCommands(client) {
  const rest = new REST({ version: '10' }).setToken(config.token);
  const body = [...commandPayloads(), profileCardPayload()];
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(client.user.id, config.guildId), { body });
    log(`Registered ${body.length} commands in guild ${config.guildId}.`);
  } else {
    await rest.put(Routes.applicationCommands(client.user.id), { body });
    log(`Registered ${body.length} global commands.`);
  }
}

async function safeReply(interaction, payload) {
  try {
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload);
    else await interaction.reply(payload);
  } catch (error) {
    logError('safeReply', error);
  }
}

function attachHandlers(client, store, stats, manifest = null, live = null) {
  const automod = createAutomod({ store });

  client.on(Events.ClientReady, async (readyClient) => {
    log(`Logged in as ${readyClient.user.tag} (${readyClient.user.id}). Uplift v${VERSION}.`);
    try {
      await registerCommands(readyClient);
    } catch (error) {
      logError('register commands', error);
      logWarn('Commands are missing or outdated. Check the bot permissions and the GUILD_ID.');
    }

    const guild = config.guildId ? readyClient.guilds.cache.get(config.guildId) : null;
    if (!guild) {
      logWarn(
        `Guild ${config.guildId} not found. Invite the bot first, then restart. Guilds I see: ${readyClient.guilds.cache.size}.`,
      );
    } else {
      log(`Setup on "${guild.name}" (${guild.memberCount} members).`);
      const summary = await setupGuild(guild, { store, manifest, botUserId: readyClient.user.id });
      log(
        `Setup done: ${summary.created.length} created, ${summary.edited.length} edited, ${summary.skipped.length} already there, ${summary.errors.length} problem(s).`,
      );
    }

    readyClient.user.setPresence({
      status: 'online',
      activities: [{ name: `${commands.size} commands · /support`, type: ActivityType.Watching }],
    });

    // Giveaways that were running before a restart get their timer again.
    try {
      resumeGiveaways(readyClient, store, store.language(config.guildId));
    } catch (error) {
      logError('giveaway resume', error);
    }

    // v1.8.0: reminders live on disk, so a restart gives each one its timer again.
    try {
      const waiting = resumeReminders(readyClient, store);
      if (waiting > 0) log(`Reminders: ${waiting} waiting, each with its timer again.`);
    } catch (error) {
      logError('reminder resume', error);
    }

    logPermissionAudit();

    // v1.10.0: one card per version in #changelog, never twice.
    try {
      const release = await postRelease(readyClient, { store });
      if (release.posted) log(`Changelog: v${release.entry.version} posted.`);
      else if (release.reason === 'current') log(`Changelog: v${VERSION} is already in #changelog.`);
    } catch (error) {
      logError('changelog post', error);
    }

    // v1.18.0: one small card in #staff-notes, only when something is missing.
    try {
      await runPreflight(readyClient, { store, say: log });
    } catch (error) {
      logError('preflight', error);
    }

    // v1.9.0: the live panel in #stats, one message, edited every five minutes.
    try {
      startStatsLoop(readyClient, { store, live, log });
    } catch (error) {
      logError('live stats start', error);
    }

    setInterval(() => sweepPages(), 10 * 60 * 1000).unref?.();

    // v1.28.0: every 30 minutes, the quiet tickets and the Monday recap.
    const careTick = async () => {
      for (const guild of readyClient.guilds.cache.values()) {
        const lang = store.language(guild.id);
        await carePass({ guild, store, lang });
        await runRecapCheck({ guild, store, lang, log });
      }
    };
    careTick().catch((error) => logError('ticket care', error));
    setInterval(() => careTick().catch((error) => logError('ticket care', error)), 30 * 60 * 1000).unref?.();

    // Piece 41: the SLA timer. A ticket that waits too long gets one ping.
    const slaTick = async () => {
      for (const guild of readyClient.guilds.cache.values()) {
        await slaPass({ guild, store, lang: store.language(guild.id) });
      }
    };
    slaTick().catch((error) => logError('sla', error));
    setInterval(() => slaTick().catch((error) => logError('sla', error)), SLA_TICK_MS).unref?.();
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    const lang = interactionLang(interaction, store, config.defaultLanguage);
    const failLang = failureLang(interaction, store, lang);
    const failurePayload = (kind) => buildPanelPayload(failureSpec(failLang, kind), 0, null);
    // v1.33.2: a grouped command runs the handler of its subcommand.
    const routed = interaction.isChatInputCommand?.() ? resolveCommand(interaction) : null;
    const logicalName = routed?.name ?? interaction.commandName;
    // v1.33.0: keep the display name and first seen date for /mydata.
    // /mydata itself does not create a profile, so an empty member stays empty.
    const myDataPress =
      logicalName === 'mydata' || String(interaction.customId ?? '').startsWith('mydata:');
    if (interaction.guildId && interaction.user && !interaction.user.bot && !myDataPress) {
      store.touchMember(interaction.guildId, interaction.user.id, {
        displayName: interaction.member?.displayName || interaction.user.username || '',
      });
    }
    // v1.31.0: every press gets its reply time in the speed numbers.
    const startedAt = Date.now();
    const timedName = interaction.isChatInputCommand?.()
      ? `/${logicalName}`
      : `button:${String(interaction.customId ?? '').split(':')[0] || 'panel'}`;
    try {
      // v1.31.0: a right click on a member answers with one card.
      if (interaction.isUserContextMenuCommand?.() && isProfileCard(interaction.commandName)) {
        return await handleProfileCard(interaction, { store, lang });
      }

      if (interaction.isChatInputCommand()) {
        if (!interaction.inGuild()) {
          return await safeReply(interaction, {
            embeds: [errorCard(config.defaultLanguage, t(config.defaultLanguage, 'common.guildOnly'))],
            flags: E,
          });
        }
        const command = commands.get(interaction.commandName);
        if (!command || !routed) {
          return await safeReply(interaction, failurePayload('generic'));
        }
        stats.command(routed.name);
        // v1.31.0: /ticket answers with the one card, not a bare room.
        if (routed.name === 'ticket') {
          return await openTicketCard(interaction, { lang, store });
        }
        // v1.14.0: the shared flow. A command with input asks first, then answers.
        try {
          if (await startFlow(interaction, { lang, store, name: routed.name })) return undefined;
        } catch (error) {
          logError(`flow ${routed.name}`, error);
        }
        const context = { store, client, lang, stats, manifest, live };
        try {
          await routed.execute(interaction, context);
        } catch (error) {
          // v1.11.0: one short line for /health, then the usual log line.
          stats.error?.(routed.name, error);
          logError(`/${routed.name}`, error);
          await safeReply(interaction, failurePayload('generic'));
        }
        return undefined;
      }

      // First minute: the join welcome flow and its help button.
      if (await handleJoinInteraction(interaction, { store, client })) return undefined;

      // v1.31.0: the site check answers its own button, form and pages.
      if (await handleQuickCheck(interaction, { store, lang })) return undefined;

      // v1.31.0: the ticket card, the category form, Claim and Close.
      if (await handleTicketCard(interaction, { store, lang })) return undefined;

      // v1.33.0: /mydata answers its own buttons and confirm forms.
      if (await handleMyDataInteraction(interaction, { store, lang })) return undefined;

      // v1.30.0: the brief form and the plan picker answer their own presses.
      if (await handleBriefInteraction(interaction, { store, lang })) return undefined;

      // v1.14.0: the shared flow answers its own buttons, picks and forms.
      if (await handleFlow(interaction, { store, client })) return undefined;

      // v1.13.0: the ticket picker, the three steps and the staff buttons.
      // It runs first, so the ticket button opens the picker and never a bare room.
      if (await handleTicketFlow(interaction, { store, client })) return undefined;

      if (interaction.isButton()) {
        if (await handleButton(interaction, { store, client })) return undefined;
        if (await handleUiInteraction(interaction, { store, client, manifest, live })) return undefined;
        return await safeReply(interaction, failurePayload('expired'));
      }

      if (interaction.isAnySelectMenu?.() || interaction.isStringSelectMenu?.()) {
        if (await handleUiInteraction(interaction, { store, client, manifest, live })) return undefined;
        return await safeReply(interaction, failurePayload('expired'));
      }

      if (interaction.isModalSubmit?.()) {
        if (await handleUiInteraction(interaction, { store, client, manifest, live })) return undefined;
        return await safeReply(interaction, failurePayload('expired'));
      }
    } catch (error) {
      logError('interaction', error);
      await safeReply(interaction, failurePayload('generic'));
    } finally {
      // v1.31.0: one number per press, for /health.
      stats.timing?.(timedName, Date.now() - startedAt);
    }
    return undefined;
  });

  client.on(Events.MessageCreate, async (message) => {
    try {
      if (message.author?.bot) return;
      // v1.10.0: a link in a direct message gets a score. No guild is touched.
      if (!message.guild) {
        await handleDirectMessage(message, { store, lang: config.defaultLanguage });
        return;
      }
      stats.message();
      if (message.member) awardXp(store, message.guild.id, message.author.id);
      if (message.member && message.author?.id) {
        store.touchMember(message.guild.id, message.author.id, {
          displayName: message.member.displayName || message.author.username || '',
        });
      }
      // v1.28.0: a message in a ticket room resets its quiet clock. A staff
      // reply gets the three buttons that save it as an answer.
      if (message.member && isTicketChannel(message.channel)) {
        store.ticketTouch?.(message.guild.id, message.channel.id, message.createdTimestamp || Date.now());
        if (isStaff(message.member)) {
          store.ticketFirstAnswer(message.guild.id, message.channel.id, message.author.id);
          await offerLearnSave(message, {
            lang: store.language(message.guild.id),
            staffName: message.member.displayName || message.author.username,
          });
        }
      }
      // An assistant thread answers in the same panel look, and skips automod:
      // the assistant never moderates.
      if (message.channel?.isThread?.() && isAssistantThread(store, message.guild.id, message.channel)) {
        await handleAssistantMessage(message, { store });
        return;
      }
      // v1.31.0: one DM to the opener when the team answers.
      if (message.channel?.topic && String(message.channel.topic).startsWith('ticket ')) {
        await maybeNotify(message, { store });
      }
      // v1.20.0: a link in #show-your-site gets its own private check.
      if (String(message.channel?.name ?? '').toLowerCase() === 'show-your-site') {
        await runRoom(message, { store });
        return;
      }
      await automod.handleMessage(message);
    } catch (error) {
      logError('message', error);
    }
  });

  client.on(Events.GuildCreate, async (guild) => {
    try {
      const result = await onGuildCreate(guild, { store, client });
      if (result?.sent) log(`Join welcome sent in guild ${guild.id} (${result.via}).`);
    } catch (error) {
      logError('join welcome', error);
    }
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      await onMemberAdd(member, { store });
      if (member?.guild?.id && member?.id) {
        store.touchMember(member.guild.id, member.id, {
          displayName: member.displayName || member.user?.username || '',
        });
      }
    } catch (error) {
      logError('welcome member', error);
    }
  });

  client.on(Events.MessageReactionAdd, async (reaction, user) => {
    await handleReaction(reaction, user, true, { store });
  });

  client.on(Events.MessageReactionRemove, async (reaction, user) => {
    await handleReaction(reaction, user, false, { store });
  });

  client.on(Events.Error, (error) => logError('client', error));
  client.on(Events.Warn, (message) => logWarn('client', message));
  return client;
}

function dryRunReport() {
  const payloads = commandPayloads();
  const json = JSON.stringify(payloads);
  const chars = payloads.reduce(
    (sum, payload) =>
      sum +
      payload.name.length +
      (payload.description?.length ?? 0) +
      Object.values(payload.description_localizations ?? {}).reduce((total, text) => total + String(text).length, 0),
    0,
  );
  log(`Dry run: ${payloads.length} commands built, ${chars} characters of command text, ${json.length} bytes.`);
  const bad = payloads.filter((payload) => !payload.name || !payload.description);
  if (bad.length > 0) {
    logError('dry run', new Error(`Broken command payloads: ${bad.map((p) => p.name || '?').join(', ')}`));
    process.exitCode = 1;
    return;
  }
  log(`Dry run: Uplift v${VERSION}. Commands: ${[...commands.keys()].sort().join(', ')}.`);
  log('Dry run: no login, no Discord calls. Run "npm test" for the setup, design and command checks.');
}

// What Discord really holds after the setup ran. Used by --setup-only.
async function verifyGuild(guild, store) {
  await guild.channels.fetch();
  await guild.roles.fetch();
  const all = [...guild.channels.cache.values()];
  const categories = all
    .filter((channel) => channel.type === ChannelType.GuildCategory)
    .map((channel) => channel.name)
    .sort();
  const channels = all
    .filter((channel) => channel.type === ChannelType.GuildText)
    .map((channel) => `#${channel.name}`)
    .sort();
  const voice = all
    .filter((channel) => channel.type === ChannelType.GuildVoice)
    .map((channel) => channel.name)
    .sort();
  const roles = [...guild.roles.cache.values()].map((role) => role.name).sort();

  const posts = {};
  for (const [key, name] of [
    // v1.10.0: the room names of the new layout.
    ['welcome', 'start-here'],
    ['announcement', 'announcements'],
    ['rules', 'rules'],
    ['changelog', 'changelog'],
    ['help', 'support'],
    ['ticket', 'open-a-ticket'],
    ['faq', 'faq'],
    ['demos', 'demos'],
    ['styles', 'styles'],
    ['uplift', 'uplift'],
    ['introduce', 'introduce-yourself'],
    ['showSite', 'show-your-site'],
    ['design', 'design-talk'],
    ['offTopic', 'off-topic'],
    ['bugs', 'bugs'],
    ['staffNotes', 'staff-notes'],
    ['pingRole', 'general'],
  ]) {
    const channel = all.find((entry) => entry.name === name && entry.type === ChannelType.GuildText);
    if (!channel) {
      posts[key] = 'channel missing';
      continue;
    }
    const pinned = await channel.messages.fetchPins().catch(() => null);
    const ids = store.ids(guild.id);
    const message = ids[`message.${key}`]
      ? await channel.messages.fetch(ids[`message.${key}`]).catch(() => null)
      : null;
    const header = ids[`message.${key}.header`]
      ? await channel.messages.fetch(ids[`message.${key}.header`]).catch(() => null)
      : null;
    const embed = message?.embeds?.[0];
    posts[key] = {
      channel: `#${channel.name}`,
      topic: channel.topic ?? null,
      pinnedInChannel: pinned?.size ?? 0,
      storedMessageFound: Boolean(message),
      isPinned: message ? Boolean(message.pinned) : null,
      title: embed?.title ?? null,
      image: embed?.image?.url ?? null,
      descriptionChars: embed?.description?.length ?? 0,
      components: message?.components?.length ?? 0,
      header: header ? String(header.embeds?.[0]?.title ?? header.content ?? '').split('\n')[0] : null,
    };
  }

  const me = await guild.members.fetchMe().catch(() => null);
  return {
    guild: `${guild.name} (${guild.id})`,
    memberCount: guild.memberCount,
    botIsAdmin: me ? me.permissions.has(PermissionFlagsBits.Administrator) : null,
    icon: guild.iconURL?.({ size: 128 }) ?? null,
    categories,
    channels,
    voice,
    roles,
    posts,
  };
}

// One-shot mode: log in, register the commands, build the server, print the truth, exit.
async function runSetupOnly(store, manifest = null) {
  // Only the Guilds intent: the setup needs no member list and no message text.
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  client.on(Events.Error, (error) => logError('client', error));
  client.on(Events.Warn, (message) => logWarn('client', message));

  await client.login(config.token);
  log(`Logged in as ${client.user.tag} (${client.user.id}).`);

  let guild = await client.guilds.fetch(config.guildId);
  if (!guild.name) guild = await guild.fetch().catch(() => guild);
  log(`Guild: ${guild.name} (${guild.id}).`);

  const rest = new REST({ version: '10' }).setToken(config.token);
  const body = [...commandPayloads(), profileCardPayload()];
  const registered = await rest.put(Routes.applicationGuildCommands(client.user.id, config.guildId), {
    body,
  });
  log(`Registered ${Array.isArray(registered) ? registered.length : body.length} slash commands in guild ${config.guildId}.`);

  const summary = await setupGuild(guild, { store, manifest, botUserId: client.user.id, log });
  log(
    `Setup: ${summary.created.length} created, ${summary.edited.length} edited, ${summary.skipped.length} already there, ${summary.errors.length} problem(s).`,
  );
  if (summary.created.length > 0) log(`Created: ${summary.created.join(' | ')}`);
  if (summary.edited.length > 0) log(`Edited: ${summary.edited.join(' | ')}`);
  log(`Server icon: ${summary.icon.status}${summary.icon.detail ? ` (${summary.icon.detail})` : ''}`);
  for (const problem of summary.errors) logWarn(`Setup problem: ${problem}`);

  logPermissionAudit();
  const report = await verifyGuild(guild, store);
  console.log('--- LIVE CHECK ---');
  console.log(JSON.stringify({ registeredCommands: body.length, ...report }, null, 2));

  await client.destroy();
  process.exitCode = summary.errors.length === 0 ? 0 : 1;
  return null;
}

export async function main() {
  const missing = missingRequiredEnv(process.env);
  if (missing.length > 0) {
    console.error(redact(requiredEnvMessage(missing)));
    process.exitCode = 1;
    return null;
  }
  assertConfig(config);
  const store = createStore({ dir: config.dataDir });
  const manifest = createManifest({ dir: config.dataDir });
  const stats = createStats();
  const live = createLiveStats();
  log(`Data file: ${store.file}`);
  log(`Manifest file: ${manifest.file}`);
  logPermissionAudit();
  // v1.33.2: one memory line at startup, then the same line every 6 hours.
  startMemoryLog({ version: VERSION, commands: commands.size });

  if (config.dryRun) {
    dryRunReport();
    return null;
  }

  if (process.argv.includes('--setup-only')) {
    return runSetupOnly(store, manifest);
  }

  // v1.27.0: the live pages of the site, with a short timeout. A slow site or
  // no network keeps the built-in copy, and the bot still starts.
  try {
    const knowledge = await loadKnowledge({ site: config.siteUrl, dir: config.dataDir });
    log(
      `Knowledge: ${knowledge.live} pages read from the site, ${knowledge.cached} from the saved copy, ${knowledge.builtin} built-in.`,
    );
    if (knowledge.failed.length > 0) logWarn(`Knowledge: no answer from ${knowledge.failed.join(', ')}.`);
    if (knowledge.docs > 0) log('Knowledge: docs/design-library.md read.');
  } catch (error) {
    logError('knowledge', error);
  }

  // Piece 41: the command list answers questions about the bot itself.
  try {
    const pages = commandKnowledge(commandPayloads());
    mergeExtra(pages, { source: 'commands' });
    log(`Knowledge: ${pages[0]?.lines?.length ?? 0} commands added to the answers.`);
  } catch (error) {
    logError('knowledge commands', error);
  }

  // v1.28.0: the facts the team saved, read at boot like the site copy.
  try {
    // Piece 43: a fresh file starts with the ready answers, ten in each language.
    const seeded = seedAnswers(config.dataDir);
    if (seeded > 0) log(`Answers: ${seeded} ready answers written.`);
    const saved = initAnswers(config.dataDir);
    log(`Answers: ${saved} saved by the team.`);
  } catch (error) {
    logError('answers', error);
  }

  const client = attachHandlers(createClient(), store, stats, manifest, live);
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log(`${signal} received. Shutting down.`);
    setTimeout(() => process.exit(0), 5000).unref();
    try {
      store.save();
      await client.destroy();
    } catch (error) {
      logError('shutdown', error);
    }
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => logError('unhandledRejection', reason));
  process.on('uncaughtException', (error) => logError('uncaughtException', error));

  await client.login(config.token);
  return client;
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    logError('startup', error);
    process.exitCode = 1;
  });
}
