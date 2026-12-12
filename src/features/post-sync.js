// Keeping the pinned cards in step with the code: read the card that Discord
// has, compare it with the card the bot wants, then create, edit or skip it.
// Nothing is ever posted twice: the message id and a fingerprint of the card
// are remembered per guild.

import crypto from 'node:crypto';
import { logError } from '../logger.js';

// What a card looks like once Discord has it. Timestamps and ids are dropped,
// so a card that did not change compares equal and is left alone.
export function projectEmbed(embed) {
  const json = typeof embed?.toJSON === 'function' ? embed.toJSON() : embed ?? {};
  return {
    title: json.title ?? null,
    description: json.description ?? null,
    color: json.color ?? null,
    image: json.image?.url ?? null,
    thumbnail: json.thumbnail?.url ?? null,
    fields: (json.fields ?? []).map((field) => [field.name, field.value, Boolean(field.inline)]),
  };
}

export function projectComponents(rows = []) {
  return (rows ?? []).map((row) =>
    (row.components ?? []).map((component) => [
      component.type ?? null,
      component.custom_id ?? null,
      component.label ?? null,
      component.url ?? null,
      component.placeholder ?? null,
      (component.options ?? []).map((option) => [option.label, option.value, option.description ?? null]),
    ]),
  );
}

export function samePost(message, payload) {
  const liveEmbeds = (message.embeds ?? []).map(projectEmbed).map(withoutImageHost);
  const wantedEmbeds = (payload.embeds ?? []).map(projectEmbed);
  return (
    String(message.content ?? '') === String(payload.content ?? '') &&
    JSON.stringify(liveEmbeds) === JSON.stringify(wantedEmbeds) &&
    JSON.stringify(projectComponents(message.components ?? [])) ===
      JSON.stringify(projectComponents(payload.components ?? []))
  );
}

// Discord swaps attachment://banner.png for a CDN link once the file is uploaded.
// Both forms mean the same card, so the host is not part of a signature.
function withoutImageHost(embed) {
  const url = embed?.image;
  if (typeof url === 'string' && url.includes('/banner.png')) {
    return { ...embed, image: 'attachment://banner.png' };
  }
  return embed;
}

// A short fingerprint of a card. The timestamp is left out: it changes on every
// build and says nothing about the design.
export function signature(payload) {
  const clean = {
    content: String(payload.content ?? ''),
    embeds: (payload.embeds ?? []).map((embed) => projectEmbed(embed)).map((embed) => ({ ...embed, timestamp: undefined })),
    components: projectComponents(payload.components ?? []),
  };
  return crypto.createHash('sha1').update(JSON.stringify(clean)).digest('hex').slice(0, 16);
}

// Finds the card that belongs to this key: the stored id first, then a bot
// message with the same title (or the same first line, for a header).
export async function findExisting(channel, key, payload, store, guildId) {
  const storedId = store?.ids?.(guildId)?.[`message.${key}`];
  if (storedId) {
    const found = await channel.messages.fetch(storedId).catch(() => null);
    if (found) return found;
  }
  const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const list = [...(recent?.values?.() ?? [])];
  const wantedTitle = payload.embeds?.[0]?.title ?? null;
  const wantedLine = String(payload.content ?? '').split('\n')[0];
  return (
    list.find((message) => {
      if (!message?.author?.bot) return false;
      if (wantedTitle && message.embeds?.[0]?.title === wantedTitle) return true;
      return wantedLine.length > 0 && String(message.content ?? '').split('\n')[0] === wantedLine;
    }) ?? null
  );
}

// A panel card is a components v2 block, and Discord only accepts it with the
// v2 flag on every call, the edit included. Without the flag the card is
// refused with "components[0]: value of field type must be one of (1,)".
function editBody(payload) {
  const body = {
    content: payload.content ?? '',
    embeds: payload.embeds ?? [],
    components: payload.components ?? [],
    files: payload.files ?? [],
  };
  if (payload.flags !== undefined && payload.flags !== null) body.flags = payload.flags;
  return body;
}

// Edits the card. An old plain card cannot always become a container card, so a
// refused edit removes the old message and posts the card again.
async function editCard(message, payload, { channel, guildId, key, summary, store, pin }) {
  try {
    await message.edit(editBody(payload));
    return message;
  } catch (error) {
    logError('card edit', error);
    await message.delete?.().catch(() => {});
    const fresh = await channel.send(payload);
    if (pin && fresh?.pin && !fresh.pinned) await fresh.pin().catch(() => {});
    summary?.edited?.push(`${key} (posted again)`);
    return fresh;
  }
}

export async function postFile(channel, guildId, key, payload, { summary, store, label, pin = false }) {
  const sig = signature(payload);
  const storedSig = store?.ids?.(guildId)?.[`sig.${key}`];
  let message = await findExisting(channel, key, payload, store, guildId);
  let changed = false;

  if (!message) {
    message = await channel.send(payload);
    summary.created.push(label);
    changed = true;
  } else if (storedSig !== sig) {
    await editCard(message, payload, { channel, guildId, key, summary, store, pin });
    summary.edited.push(label);
    changed = true;
  } else {
    summary.skipped.push(label);
  }

  if (pin && message?.pin && !message.pinned) {
    await message.pin().catch(() => {});
    if (!changed) summary.edited.push(`${label} (pin)`);
  }
  store?.remember?.(guildId, `message.${key}`, message.id);
  store?.remember?.(guildId, `sig.${key}`, sig);
  return message;
}
