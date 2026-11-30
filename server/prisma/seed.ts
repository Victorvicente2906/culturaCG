import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();
try {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) throw new Error('Defina SEED_PASSWORD com 12 a 72 caracteres.');
  const passwordHash = await bcrypt.hash(password, 12);
  for (const [role, name, email] of [
    ['admin', 'Administrador', 'admin@agendaculturalcg.com'],
    ['curator', 'Curador Principal', 'curador@agendaculturalcg.com'],
    ['organizer', 'Organizador MC', 'organizador@agendaculturalcg.com'],
  ]) await db.user.upsert({ where: { email }, update: {}, create: { name, email, role, passwordHash } });
  for (const [id, name] of [['show', 'Shows'], ['fair', 'Feiras'], ['festival', 'Festivais'], ['exhibition', 'Exposições'], ['gastronomy', 'Gastronomia'], ['other', 'Outros']]) {
    await db.category.upsert({ where: { id }, update: {}, create: { id, name, description: `Eventos de ${name.toLowerCase()}.` } });
  }
  console.log('Contas e categorias de demonstração criadas. Contas existentes preservadas.');
} finally { await db.$disconnect(); }
