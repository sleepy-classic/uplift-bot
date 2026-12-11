// v1.23.0: one picture per /ask, for that one answer and never stored.
//
// The bot reads the size and the type before anything else. The bytes stay in
// memory: the model sees them once, and the ticket gets a small copy.

import { t } from '../i18n.js';

export const MAX_PICTURE_BYTES = 8 * 1024 * 1024;
export const PICTURE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
export const PICTURE_OPTION = 'picture';
export const PICTURE_DOWNLOAD_MS = 10_000;

// png, jpg or webp: the declared type first, then the name of the file.
export function pictureMime(attachment) {
  const declared = String(attachment?.contentType ?? '').toLowerCase().split(';')[0].trim();
  if (Object.values(PICTURE_TYPES).includes(declared)) return declared;
  const extension = /\.([a-z0-9]+)$/i.exec(String(attachment?.name ?? ''))?.[1]?.toLowerCase();
  return PICTURE_TYPES[extension] ?? null;
}

// The size and the type first. Nothing else happens for a bad picture.
export function checkPicture(attachment) {
  if (!attachment) return { ok: false, reason: 'none' };
  const mime = pictureMime(attachment);
  if (!mime) return { ok: false, reason: 'type' };
  const size = Number(attachment.size ?? 0);
  if (!Number.isFinite(size) || size <= 0) return { ok: false, reason: 'empty' };
  if (size > MAX_PICTURE_BYTES) return { ok: false, reason: 'big' };
  return { ok: true, mime, size };
}

// One line: what is allowed. Used for a big file and for a wrong type.
export function rejectText(lang) {
  return t(lang, 'ask.picture.reject');
}

export function failedText(lang) {
  return t(lang, 'ask.picture.failed');
}

// A picture with no words: what the bot can and cannot do, then one question.
export function pictureOnlyText(lang) {
  return t(lang, 'ask.picture.only');
}

// Download the bytes, and check the real size again: a declared size can lie.
export async function readPicture(attachment, { fetchImpl = globalThis.fetch, timeoutMs = PICTURE_DOWNLOAD_MS } = {}) {
  const check = checkPicture(attachment);
  if (!check.ok) return check;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(String(attachment.url ?? ''), { signal: controller.signal });
    if (!response.ok) return { ok: false, reason: 'download' };
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length === 0) return { ok: false, reason: 'download' };
    if (data.length > MAX_PICTURE_BYTES) return { ok: false, reason: 'big' };
    const name = `picture.${check.mime === 'image/jpeg' ? 'jpg' : check.mime.split('/')[1]}`;
    return { ok: true, mime: check.mime, name, data };
  } catch {
    return { ok: false, reason: 'download' };
  } finally {
    clearTimeout(timer);
  }
}

// The part the model reads. The bytes go in, once.
export function picturePart(picture) {
  if (!picture?.data) return null;
  return { inline_data: { mime_type: picture.mime || 'image/png', data: Buffer.from(picture.data).toString('base64') } };
}

// The rules for a picture. The member's own words are never repeated back.
export function picturePrompt() {
  return [
    'THE PICTURE',
    '- The member attached a customer picture. Name it "a customer picture" and never guess or state where it came from.',
    '- Read the picture and answer about the picture and the question as one thing. Say what you see in plain words.',
    '- You may quote text you read in the picture once, if it helps. Never repeat that text a second time.',
    '- Never write a phone number or an email address you read in the picture. Say "a contact in the picture" instead.',
  ];
}

// The small copy for the ticket: the same bytes, never a file on disk.
export function pictureFile(picture) {
  if (!picture?.data) return null;
  return { attachment: Buffer.from(picture.data), name: picture.name || 'picture.png' };
}
