import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}

const sql = neon(DATABASE_URL);
const schemaPath = path.resolve(process.cwd(), 'db/schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');

const statements = schema
  .split(/;\s*\n/)
  .map(s => s.trim())
  .filter(s => s.length > 0 && !s.startsWith('--'));

for (const stmt of statements) {
  await sql.query(stmt);
}

console.log(`Migration complete. Applied ${statements.length} statements.`);
