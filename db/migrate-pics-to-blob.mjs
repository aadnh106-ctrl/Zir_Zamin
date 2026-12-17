import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { put } from '@vercel/blob';

const DATABASE_URL = process.env.DATABASE_URL;
const BLOB_READ_WRITE_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
if (!DATABASE_URL) { console.error('DATABASE_URL is required.'); process.exit(1); }
if (!BLOB_READ_WRITE_TOKEN) { console.error('BLOB_READ_WRITE_TOKEN is required.'); process.exit(1); }

const sql = neon(DATABASE_URL);
const root = process.cwd();

const mimeByExt = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' };

const { rows } = await sql.query('SELECT id, name, file, mime, blob_url, blob_path FROM skins ORDER BY created_at ASC');
let uploaded = 0;
let skipped = 0;

for (const skin of rows) {
  if (skin.blob_url) { skipped++; continue; }
  const file = String(skin.file || '');
  if (!file.startsWith('pics/')) { skipped++; continue; }
  const full = path.resolve(root, file);
  if (!full.startsWith(path.resolve(root, 'pics') + path.sep)) { console.warn('skip unsafe path', file); continue; }
  if (!fs.existsSync(full)) { console.warn('missing file', file); continue; }
  const ext = path.extname(full).toLowerCase();
  const mime = skin.mime || mimeByExt[ext] || 'application/octet-stream';
  const buf = fs.readFileSync(full);
  const pathname = `skins/${skin.id}${ext || ''}`;
  const blob = await put(pathname, buf, { access: 'public', contentType: mime, addRandomSuffix: false, token: BLOB_READ_WRITE_TOKEN });
  await sql.query('UPDATE skins SET blob_url=$1, blob_path=$2, file=$1, size=$3, mime=$4 WHERE id=$5', [blob.url, blob.pathname, buf.length, mime, skin.id]);
  console.log('uploaded', skin.id, '->', blob.url);
  uploaded++;
}

console.log(`Done. Uploaded: ${uploaded}, skipped: ${skipped}`);
