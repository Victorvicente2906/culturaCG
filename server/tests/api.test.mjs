import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createApp } from '../dist/app.js';

test('API real com SQLite isolado: autenticação, curadoria, persistência e permissões', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'agenda-cg-test-'));
  const url = `file:${join(dir, 'test.db').replaceAll('\\', '/')}`;
  const db = new PrismaClient({ datasources: { db: { url } } });
  let server;
  const password = randomBytes(18).toString('hex');
  const secret = randomBytes(48).toString('hex');
  try {
    execFileSync(process.execPath, ['scripts/migrate.mjs'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
    const hash = await bcrypt.hash(password, 4);
    await db.user.create({ data: { name: 'Admin Teste', email: 'admin@test.example', passwordHash: hash, role: 'admin' } });
    await db.user.create({ data: { name: 'Curador Teste', email: 'curator@test.example', passwordHash: hash, role: 'curator' } });
    const app = createApp(db, { secret, frontendUrl: 'http://localhost:5173' });
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const client = () => {
      let cookie = '';
      return async (path, method = 'GET', body, expected = 200, extraHeaders = {}) => {
        const response = await fetch(`${base}${path}`, { method, headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders }, body: body !== undefined ? JSON.stringify(body) : undefined });
        const raw = await response.text();
        if (Array.isArray(expected)) assert.ok(expected.includes(response.status), `${method} ${path}: ${raw}`);
        else assert.equal(response.status, expected, `${method} ${path}: ${raw}`);
        const setCookie = response.headers.get('set-cookie');
        if (setCookie) { assert.match(setCookie, /HttpOnly/i); assert.match(setCookie, /SameSite=Strict/i); cookie = setCookie.split(';')[0]; }
        const data = raw ? JSON.parse(raw) : undefined;
        return Array.isArray(expected) ? { status: response.status, data } : data;
      };
    };
    const visitor = client(), organizer = client(), other = client(), curator = client(), admin = client();
    let event, category, createdCurator;
    const draft = { title: 'Festival de Teste', description: 'Evento cultural de integração', categoryId: '', startDateTime: new Date(Date.now() + 86400000).toISOString(), endDateTime: new Date(Date.now() + 90000000).toISOString(), venueName: 'Centro Cultural', address: 'Campo Grande, MS', images: ['https://example.com/image.jpg'], isFree: true, ticketPrice: 0 };
    await t.test('health, cadastro restrito e senhas protegidas', async () => {
      assert.equal((await visitor('/health')).status, 'ok');
      await visitor('/auth/register', 'POST', { name: 'Invasor', email: 'evil@test.example', password, role: 'admin' }, 400);
      const data = await organizer('/auth/register', 'POST', { name: 'Organizador', email: ' ORGANIZER@test.example ', password }, 201);
      assert.equal(data.user.role, 'organizer'); assert.equal(data.user.password, undefined); assert.equal(data.user.passwordHash, undefined);
      const stored = await db.user.findUniqueOrThrow({ where: { email: 'organizer@test.example' } });
      assert.notEqual(stored.passwordHash, password); assert.ok(await bcrypt.compare(password, stored.passwordHash));
      await visitor('/auth/register', 'POST', { name: 'Duplicado', email: 'ORGANIZER@test.example', password }, 409);
      await other('/auth/register', 'POST', { name: 'Outro Organizador', email: 'other@test.example', password }, 201);
      await curator('/auth/login', 'POST', { email: 'curator@test.example', password });
      await admin('/auth/login', 'POST', { email: 'admin@test.example', password });
      await visitor('/auth/login', 'POST', { email: 'admin@test.example', password: 'senha-incorreta' }, 401);
      assert.equal((await organizer('/auth/me')).user.role, 'organizer');
    });
    await t.test('categorias e curadores restritos ao admin', async () => {
      await visitor('/categories', 'POST', { name: 'Shows' }, 401);
      await organizer('/categories', 'POST', { name: 'Shows' }, 403);
      category = await admin('/categories', 'POST', { name: 'Shows', description: 'Música ao vivo' }, 201);
      draft.categoryId = category.id;
      assert.equal(category.description, 'Música ao vivo');
      await admin(`/categories/${category.id}`, 'PATCH', { description: 'Shows culturais' });
      createdCurator = await admin('/admin/curators', 'POST', { name: 'Novo Curador', email: 'new@test.example', password }, 201);
      assert.equal(createdCurator.passwordHash, undefined);
      await organizer('/admin/curators', 'GET', undefined, 403);
      await curator('/admin/dashboard', 'GET', undefined, 403);
      assert.equal((await admin('/admin/curators')).length, 2);
    });
    await t.test('validação de campos, preço, imagens, datas e categoria ativa', async () => {
      for (const invalid of [{ images: [] }, { images: ['javascript:alert(1)'] }, { isFree: false, ticketPrice: 0 }, { endDateTime: 'invalid' }, { endDateTime: new Date(Date.now()).toISOString() }, { categoryId: 'missing' }, { title: ' ' }]) await organizer('/events', 'POST', { ...draft, ...invalid }, 400);
      await admin(`/categories/${category.id}`, 'PATCH', { active: false });
      await organizer('/events', 'POST', draft, 400);
      const editedInactive = await admin(`/categories/${category.id}`, 'PATCH', { description: 'Descrição atualizada' });
      assert.equal(editedInactive.active, false);
      await admin(`/categories/${category.id}`, 'PATCH', { active: true });
    });
    await t.test('criação pendente e prevenção de falsificação de autor/status', async () => {
      await organizer('/events', 'POST', { ...draft, organizerId: 'fake', status: 'approved' }, 400);
      event = await organizer('/events', 'POST', draft, 201);
      assert.equal(event.status, 'pending'); assert.ok(event.organizerId);
      assert.deepEqual(event.images, draft.images);
      assert.equal((await visitor('/events')).length, 0);
      await visitor(`/events/${event.id}`, 'GET', undefined, 404);
      await organizer(`/events/${event.id}`, 'GET', undefined, 404);
      assert.equal((await other('/organizer/events')).length, 0);
      await organizer('/curation/events', 'GET', undefined, 403);
      await visitor('/curation/events', 'GET', undefined, 401);
    });
    await t.test('reprovação exige motivo e bloqueia acesso de organizadores', async () => {
      await organizer(`/events/${event.id}/approve`, 'POST', {}, 403);
      await curator(`/events/${event.id}/reject`, 'POST', { reason: ' ' }, 400);
      const rejected = await curator(`/events/${event.id}/reject`, 'POST', { reason: 'Corrija o endereço' });
      assert.equal(rejected.status, 'rejected'); assert.equal(rejected.rejectionReason, 'Corrija o endereço');
      await curator(`/events/${event.id}/approve`, 'POST', {}, 409);
      await visitor(`/events/${event.id}`, 'GET', undefined, 404);
      assert.equal((await organizer('/organizer/events'))[0].rejectionReason, 'Corrija o endereço');
    });
    await t.test('correção apenas pelo dono e reenvio para pendente', async () => {
      await other(`/events/${event.id}`, 'PATCH', draft, 409);
      const updated = await organizer(`/events/${event.id}`, 'PATCH', { ...draft, address: 'Endereço corrigido' });
      assert.equal(updated.status, 'pending'); assert.equal(updated.rejectionReason, null);
      await organizer(`/events/${event.id}`, 'PATCH', draft, 409);
    });
    await t.test('aprovação pública e decisões concorrentes preservam o status', async () => {
      const decisions = await Promise.all([
        curator(`/events/${event.id}/approve`, 'POST', {}, [200, 409]),
        curator(`/events/${event.id}/approve`, 'POST', {}, [200, 409]),
      ]);
      assert.deepEqual(decisions.map(result => result.status).sort(), [200, 409]);
      await curator(`/events/${event.id}/reject`, 'POST', { reason: 'atrasado' }, 409);
      assert.equal((await visitor('/events')).length, 1);
      assert.equal((await visitor(`/events/${event.id}`)).status, 'approved');
      await organizer(`/events/${event.id}`, 'PATCH', draft, 409);
    });
    await t.test('eventos encerrados ocultos e admin também pode analisar pendências', async () => {
      const ended = await organizer('/events', 'POST', { ...draft, startDateTime: new Date(Date.now() - 86400000).toISOString(), endDateTime: new Date(Date.now() - 3600000).toISOString() }, 201);
      await admin(`/events/${ended.id}/approve`, 'POST', {});
      await visitor(`/events/${ended.id}`, 'GET', undefined, 404);
      assert.equal((await visitor('/events')).length, 1);
      const stats = await admin('/admin/dashboard');
      assert.equal(stats.events, 2); assert.equal(stats.approved, 2);
    });
    await t.test('curador desativado perde acesso mesmo com cookie válido', async () => {
      const fresh = client();
      await fresh('/auth/login', 'POST', { email: createdCurator.email, password });
      await admin(`/admin/curators/${createdCurator.id}`, 'PATCH', { active: false });
      await fresh('/curation/events', 'GET', undefined, 401);
      await fresh('/auth/login', 'POST', { email: createdCurator.email, password }, 401);
    });
    await t.test('troca de senha por comando local preserva conta e exige a nova senha', async () => {
      const newPassword = randomBytes(18).toString('hex');
      execFileSync(process.execPath, ['scripts/set-password.mjs'], { env: { ...process.env, DATABASE_URL: url, ACCOUNT_EMAIL: 'organizer@test.example', ACCOUNT_PASSWORD: newPassword }, stdio: 'pipe' });
      const fresh = client();
      await fresh('/auth/login', 'POST', { email: 'organizer@test.example', password }, 401);
      assert.equal((await fresh('/auth/login', 'POST', { email: 'organizer@test.example', password: newPassword })).user.role, 'organizer');
    });
    await t.test('origem maliciosa, sessão inválida e logout', async () => {
      await organizer('/events', 'POST', draft, 403, { origin: 'https://evil.example' });
      await visitor('/auth/me', 'GET', undefined, 401, { cookie: 'agenda_session=invalid' });
      await organizer('/auth/logout', 'POST', undefined, 204);
      await organizer('/organizer/events', 'GET', undefined, 401);
    });
    await t.test('dados persistem após reconectar o Prisma e reiniciar o servidor', async () => {
      await new Promise(resolve => server.close(resolve)); server = undefined;
      await db.$disconnect();
      const reopened = new PrismaClient({ datasources: { db: { url } } });
      try {
        assert.equal(await reopened.event.count(), 2);
        const restarted = createApp(reopened, { secret, frontendUrl: 'http://localhost:5173' });
        server = restarted.listen(0, '127.0.0.1');
        await new Promise(resolve => server.once('listening', resolve));
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/events/${event.id}`);
        assert.equal(response.status, 200); assert.equal((await response.json()).title, draft.title);
      } finally { if (server) { await new Promise(resolve => server.close(resolve)); server = undefined; } await reopened.$disconnect(); }
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.$disconnect();
    await rm(dir, { recursive: true, force: true });
  }
});
