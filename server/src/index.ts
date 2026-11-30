import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
const db = new PrismaClient();
const port = Number(process.env.PORT ?? 3333);
const app = createApp(db, { secret: process.env.JWT_SECRET ?? '', frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173', production: process.env.NODE_ENV === 'production' });
await db.$connect();
const server = app.listen(port, '127.0.0.1', () => console.log(`API disponível em http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.close(() => { void db.$disconnect().then(() => process.exit(0)); }); });
