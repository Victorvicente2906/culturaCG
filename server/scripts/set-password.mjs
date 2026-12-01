import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();
try {
  const email = process.env.ACCOUNT_EMAIL?.trim().toLowerCase();
  const password = process.env.ACCOUNT_PASSWORD;
  if (!email || !password || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) throw new Error('Configure ACCOUNT_EMAIL e ACCOUNT_PASSWORD (mínimo 12 caracteres e máximo 72 bytes).');
  const user = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error('Conta não encontrada.');
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 12) } });
  console.log('Senha alterada. Remova ACCOUNT_PASSWORD do ambiente após o uso.');
} catch {
  console.error('Não foi possível alterar a senha. Verifique a conta, o banco e as variáveis ACCOUNT_EMAIL/ACCOUNT_PASSWORD.');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
