'use strict';

const path = require('node:path');
const { put, del } = require('@vercel/blob');
const { env } = require('./env');

const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': { ext: 'jpg' },
  'image/png': { ext: 'png' },
  'image/gif': { ext: 'gif' },
  'image/webp': { ext: 'webp' },
};

function isBlobConfigured() {
  return !!env.BLOB_READ_WRITE_TOKEN;
}

function assertBlobConfigured() {
  if (!isBlobConfigured()) {
    const err = new Error('Blob storage is not configured. Set BLOB_READ_WRITE_TOKEN.');
    err.status = 503;
    throw err;
  }
}

function extForMime(mime) {
  return (ALLOWED_IMAGE_TYPES[mime] || {}).ext || null;
}

function validateImageBuffer(buf, mime) {
  if (!Buffer.isBuffer(buf) || !buf.length) return 'فایل تصویر نامعتبر است.';
  if (buf.length > 1200 * 1024) return 'حجم تصویر نباید بیشتر از ۱.۲ مگابایت باشد.';
  const type = ALLOWED_IMAGE_TYPES[mime];
  if (!type) return 'فرمت تصویر پشتیبانی نمی‌شود (jpg / png / gif / webp).';
  const b = buf;
  const ok =
    (mime === 'image/jpeg' && b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
    (mime === 'image/png' && b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) ||
    (mime === 'image/gif' && b.length > 4 && b.toString('ascii', 0, 4) === 'GIF8') ||
    (mime === 'image/webp' && b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP');
  if (!ok) return 'محتوای فایل با فرمت اعلام‌شده مطابقت ندارد.';
  return null;
}

async function uploadSkinImage({ id, buffer, mime }) {
  assertBlobConfigured();
  const err = validateImageBuffer(buffer, mime);
  if (err) { const e = new Error(err); e.status = 400; throw e; }
  const ext = extForMime(mime);
  const pathname = `skins/${id}.${ext}`;
  const blob = await put(pathname, buffer, {
    access: 'public',
    contentType: mime,
    addRandomSuffix: false,
    token: env.BLOB_READ_WRITE_TOKEN,
  });
  return { url: blob.url, pathname: blob.pathname || pathname };
}

async function deleteSkinImage({ url, pathname }) {
  if (!isBlobConfigured()) return;
  const target = url || pathname;
  if (!target) return;
  try {
    await del(target, { token: env.BLOB_READ_WRITE_TOKEN });
  } catch (e) {
    // Non-fatal: stale blob is better than breaking admin flow.
    console.error('[blob] delete failed', e.message);
  }
}

module.exports = {
  ALLOWED_IMAGE_TYPES,
  isBlobConfigured,
  validateImageBuffer,
  uploadSkinImage,
  deleteSkinImage,
};
