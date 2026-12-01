import 'dotenv/config';
import { open, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const serverDir = fileURLToPath(new URL('..', import.meta.url));
const url = process.env.DATABASE_URL;
if (!url?.startsWith('file:')) throw new Error('Configure DATABASE_URL para um arquivo SQLite.');
// Prisma 6 on this Windows requires the SQLite file to exist before migrate deploy.
// Opening in append mode creates an empty file without truncating an existing database.
const databasePath = resolve(serverDir, 'prisma', url.slice(5).split('?')[0]);
await mkdir(dirname(databasePath), { recursive: true });
const file = await open(databasePath, 'a');
await file.close();
execFileSync(process.execPath, [resolve(serverDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], { cwd: serverDir, env: process.env, stdio: 'inherit' });
