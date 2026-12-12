// v1.29.0: the send-level shim. The oldest callers still hand Discord an embed
// or a plain line. This file catches every payload as it leaves the bot and
// rebuilds it as the one gold card from src/ui/card.js. No old file is rewritten,
// and no message can leave in the old look.
//
// A card that is already a card passes through untouched: the payload carries a
// symbol, so nothing is rebuilt twice and nothing loops.

import * as djs from 'discord.js';
import { CARD_FLAGS, card } from './card.js';

// One mark per payload. A card built here keeps it on the way out.
const WRAPPED = Symbol.for('uplift.card');

const send = (payload) => payload && typeof payload === 'object';

function stripMarkdown(line) {
  return String(line ?? '')
    .replace(/^[#>\-*\s]+/, '')
    .replace(/\*\*|__|`|\*/g, '')
    .trim();
}

// A card already built by src/ui/card.js: a container, no embeds, no content.
function isCard(payload) {
  if (!send(payload)) return false;
  if (payload[WRAPPED]) return true;
  if (payload.embeds !== undefined) return false;
  if (payload.content !== undefined) return false;
  return Array.isArray(payload.components) && payload.components.length > 0;
}

// The old look, turned into the new one: title from the embed title or the first
// line, body from the description, fields in order, buttons kept, colour, footer
// and thumbnail dropped.
function rebuild(payload) {
  const embed = Array.isArray(payload.embeds) ? payload.embeds[0] : null;
  const e = embed?.toJSON ? embed.toJSON() : embed ?? {};
  const content = typeof payload.content === 'string' ? payload.content : '';
  const lines = content.split('\n').map((line) => line.trim()).filter(Boolean);
  const first = stripMarkdown(lines[0] ?? '');

  const title = stripMarkdown(e.title ?? '') || first || '';
  const rest = e.title ? content : lines.slice(1).join('\n');
  const body = String(e.description ?? rest ?? '').trim();
  const rows = (Array.isArray(e.fields) ? e.fields : [])
    .slice(0, 25)
    .map((field) => ({ label: stripMarkdown(field?.name ?? ''), value: String(field?.value ?? '') }));
  const buttons = (Array.isArray(payload.components) ? payload.components : []).filter(Boolean).slice(0, 5);

  const out = card({
    title: title.slice(0, 90),
    rows,
    text: body === title ? '' : body,
    buttons,
  });
  out[WRAPPED] = true;
  if (payload.files?.length) out.files = payload.files;
  if (typeof payload.flags === 'number') out.flags = payload.flags | CARD_FLAGS;
  if (payload.allowedMentions) out.allowedMentions = payload.allowedMentions;
  if (payload.tts) out.tts = payload.tts;
  return out;
}

// One payload in, one card out. A string becomes a card too, so no caller can
// post plain text by accident.
export function toCard(value) {
  if (typeof value === 'string') {
    const out = card({ text: value });
    out[WRAPPED] = true;
    return out;
  }
  if (!send(value)) return value;
  if (isCard(value)) return value;
  const hasEmbeds = Array.isArray(value.embeds) && value.embeds.length > 0;
  const hasContent = typeof value.content === 'string' && value.content.trim() !== '';
  const hasRows = Array.isArray(value.components) && value.components.length > 0;
  if (!hasEmbeds && !(hasContent && !hasRows)) return value;
  return rebuild(value);
}

function wrapArgs(args) {
  // send(payload): one object or one string, never more.
  if (args.length === 0) return args;
  const first = args[0];
  if (typeof first === 'string' || send(first)) {
    const next = [...args];
    next[0] = toCard(first);
    return next;
  }
  return args;
}

function patch(target, method) {
  const original = target?.prototype?.[method];
  if (typeof original !== 'function' || original[WRAPPED]) return false;
  const wrapped = function patched(...args) {
    return original.apply(this, wrapArgs(args));
  };
  wrapped[WRAPPED] = true;
  target.prototype[method] = wrapped;
  return true;
}

// Every place a message leaves the bot: a channel, a message, an interaction,
// a webhook. discord.js exports one class per kind, so the list is by name.
const CHANNELS = ['TextChannel', 'NewsChannel', 'ThreadChannel', 'DMChannel', 'VoiceChannel', 'StageChannel', 'Webhook'];
const MESSAGES = ['Message'];
const INTERACTIONS = [
  'ChatInputCommandInteraction',
  'ContextMenuCommandInteraction',
  'CommandInteraction',
  'ButtonInteraction',
  'AnySelectMenuInteraction',
  'StringSelectMenuInteraction',
  'UserSelectMenuInteraction',
  'RoleSelectMenuInteraction',
  'MentionableSelectMenuInteraction',
  'ChannelSelectMenuInteraction',
  'ModalSubmitInteraction',
];

const TARGETS = [
  ...CHANNELS.map((name) => [name, ['send']]),
  ...MESSAGES.map((name) => [name, ['reply', 'edit']]),
  ...INTERACTIONS.map((name) => [name, ['reply', 'editReply', 'followUp', 'update']]),
];

export function install() {
  let count = 0;
  for (const [name, methods] of TARGETS) {
    const target = djs[name];
    if (!target) continue;
    for (const method of methods) if (patch(target, method)) count += 1;
  }
  return count;
}

export const INTERCEPTED = install();
