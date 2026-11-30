import express, { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Prisma, PrismaClient, type Event, type User } from '@prisma/client';
import { z } from 'zod';

const publicUser = (user: User) => ({ id: user.id, name: user.name, email: user.email, role: user.role, active: user.active });
const publicEvent = (event: Event) => ({ ...event, images: JSON.parse(event.images) as string[] });
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const accountSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.').max(72).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'A senha deve ter no máximo 72 bytes.'),
}).strict();
const categorySchema = z.object({ name: z.string().trim().min(2).max(100), description: z.string().trim().max(2000).optional(), active: z.boolean().optional() }).strict();
const eventFields = z.object({
  title: z.string().trim().min(1).max(200), description: z.string().trim().min(1).max(10000),
  categoryId: z.string().min(1), startDateTime: z.string().datetime({ offset: true }), endDateTime: z.string().datetime({ offset: true }),
  venueName: z.string().trim().min(1).max(200), address: z.string().trim().min(1).max(500),
  images: z.array(z.string().url().refine(value => /^https?:\/\//i.test(value), 'Use uma URL HTTP ou HTTPS.')).min(1).max(10),
  isFree: z.boolean(), ticketPrice: z.number().finite().min(0).max(1000000).optional(),
}).strict();
const eventSchema = eventFields.superRefine((data, ctx) => {
  if (new Date(data.endDateTime) < new Date(data.startDateTime)) ctx.addIssue({ code: 'custom', path: ['endDateTime'], message: 'O término deve ser igual ou posterior ao início.' });
  if (!data.isFree && (!data.ticketPrice || data.ticketPrice <= 0)) ctx.addIssue({ code: 'custom', path: ['ticketPrice'], message: 'Informe um preço positivo para evento pago.' });
});
const asyncRoute = (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler => (req, res, next) => { Promise.resolve(handler(req, res)).catch(next); };

export function createApp(db: PrismaClient, options: { secret: string; frontendUrl: string; production?: boolean }) {
  if (options.secret.length < 32 || options.secret.includes('replace-with')) throw new Error('JWT_SECRET deve ser um segredo aleatório de pelo menos 32 caracteres.');
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: options.frontendUrl, credentials: true }));
  app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin && req.headers.origin !== options.frontendUrl) return next(new HttpError(403, 'Origem não permitida.'));
    next();
  });
  app.use(express.json({ limit: '256kb' }));
  const cookieOptions = { httpOnly: true, secure: !!options.production, sameSite: 'strict' as const, path: '/api' };
  const session = (res: Response, user: User) => {
    const token = jwt.sign({}, options.secret, { subject: user.id, expiresIn: '8h', algorithm: 'HS256' });
    res.cookie('agenda_session', token, { ...cookieOptions, maxAge: 8 * 60 * 60 * 1000 });
    return res.json({ user: publicUser(user) });
  };
  const auth: RequestHandler = (req, res, next) => {
    const done = (error?: unknown) => { if (error) next(error); else next(); };
    void (async () => {
      const cookie = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith('agenda_session='))?.slice('agenda_session='.length);
      if (!cookie) throw new HttpError(401, 'Entre na sua conta para continuar.');
      let subject: string;
      try {
        const payload = jwt.verify(cookie, options.secret, { algorithms: ['HS256'] });
        if (typeof payload === 'string' || !payload.sub) throw new Error();
        subject = payload.sub;
      } catch { throw new HttpError(401, 'Sessão inválida ou expirada.'); }
      const user = await db.user.findUnique({ where: { id: subject } });
      if (!user?.active) throw new HttpError(401, 'Sessão inválida ou usuário inativo.');
      res.locals.user = user;
    })().then(() => done(), done);
  };
  const roles = (...allowed: string[]): RequestHandler => (_req, res, next) => allowed.includes((res.locals.user as User).role) ? next() : next(new HttpError(403, 'Você não tem permissão para esta ação.'));
  const activeCategory = async (id: string) => {
    if (!await db.category.findFirst({ where: { id, active: true } })) throw new HttpError(400, 'Selecione uma categoria ativa.');
  };
  const eventData = (data: z.infer<typeof eventSchema>) => ({ ...data, startDateTime: new Date(data.startDateTime), endDateTime: new Date(data.endDateTime), images: JSON.stringify(data.images), ticketPrice: data.isFree ? 0 : data.ticketPrice! });
  app.get('/api/health', asyncRoute(async (_req, res) => { await db.$queryRaw`SELECT 1`; res.json({ status: 'ok' }); }));
  app.post('/api/auth/register', asyncRoute(async (req, res) => {
    const data = accountSchema.parse(req.body);
    const user = await db.user.create({ data: { name: data.name, email: data.email, passwordHash: await bcrypt.hash(data.password, 12), role: 'organizer' } });
    res.status(201); return session(res, user);
  }));
  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const data = accountSchema.pick({ email: true, password: true }).parse(req.body);
    const user = await db.user.findUnique({ where: { email: data.email } });
    if (!user?.active || !await bcrypt.compare(data.password, user.passwordHash)) throw new HttpError(401, 'Credenciais inválidas.');
    return session(res, user);
  }));
  app.post('/api/auth/logout', (_req, res) => { res.clearCookie('agenda_session', cookieOptions); res.status(204).end(); });
  app.get('/api/auth/me', auth, (_req, res) => res.json({ user: publicUser(res.locals.user) }));
  app.get('/api/categories', asyncRoute(async (_req, res) => res.json(await db.category.findMany({ orderBy: { name: 'asc' } }))));
  app.post('/api/categories', auth, roles('admin'), asyncRoute(async (req, res) => res.status(201).json(await db.category.create({ data: categorySchema.parse(req.body) }))));
  app.patch('/api/categories/:id', auth, roles('admin'), asyncRoute(async (req, res) => res.json(await db.category.update({ where: { id: req.params.id }, data: categorySchema.partial().parse(req.body) }))));
  app.get('/api/events', asyncRoute(async (_req, res) => res.json((await db.event.findMany({ where: { status: 'approved', endDateTime: { gte: new Date() } }, orderBy: { startDateTime: 'asc' } })).map(publicEvent))));
  app.get('/api/events/:id', asyncRoute(async (req, res) => {
    const event = await db.event.findFirst({ where: { id: req.params.id, status: 'approved', endDateTime: { gte: new Date() } } });
    if (!event) throw new HttpError(404, 'Evento não encontrado.');
    return res.json(publicEvent(event));
  }));
  app.get('/api/organizer/events', auth, roles('organizer'), asyncRoute(async (_req, res) => res.json((await db.event.findMany({ where: { organizerId: res.locals.user.id }, orderBy: { createdAt: 'desc' } })).map(publicEvent))));
  app.get('/api/curation/events', auth, roles('curator', 'admin'), asyncRoute(async (_req, res) => res.json((await db.event.findMany({ orderBy: { createdAt: 'desc' } })).map(publicEvent))));
  app.post('/api/events', auth, roles('organizer'), asyncRoute(async (req, res) => {
    const data = eventSchema.parse(req.body); await activeCategory(data.categoryId);
    return res.status(201).json(publicEvent(await db.event.create({ data: { ...eventData(data), organizerId: res.locals.user.id, status: 'pending' } })));
  }));
  app.patch('/api/events/:id', auth, roles('organizer'), asyncRoute(async (req, res) => {
    const data = eventSchema.parse(req.body); await activeCategory(data.categoryId);
    const result = await db.event.updateMany({ where: { id: req.params.id, organizerId: res.locals.user.id, status: 'rejected' }, data: { ...eventData(data), status: 'pending', rejectionReason: null } });
    if (!result.count) throw new HttpError(409, 'Somente eventos próprios reprovados podem ser corrigidos e reenviados.');
    return res.json(publicEvent((await db.event.findUniqueOrThrow({ where: { id: req.params.id } }))));
  }));
  for (const action of ['approve', 'reject'] as const) {
    app.post(`/api/events/:id/${action}`, auth, roles('curator', 'admin'), asyncRoute(async (req, res) => {
      const data = (action === 'reject' ? z.object({ reason: z.string().trim().min(1, 'Informe o motivo da reprovação.').max(2000) }).strict() : z.object({}).strict()).parse(req.body ?? {});
      const result = await db.event.updateMany({ where: { id: req.params.id, status: 'pending', organizerId: { not: res.locals.user.id } }, data: { status: action === 'approve' ? 'approved' : 'rejected', rejectionReason: 'reason' in data ? data.reason as string : null } });
      if (!result.count) throw new HttpError(409, 'Evento já analisado, inexistente ou sem permissão para esta análise.');
      return res.json(publicEvent(await db.event.findUniqueOrThrow({ where: { id: req.params.id } })));
    }));
  }
  app.get('/api/admin/curators', auth, roles('admin'), asyncRoute(async (_req, res) => res.json((await db.user.findMany({ where: { role: 'curator' }, orderBy: { name: 'asc' } })).map(publicUser))));
  app.post('/api/admin/curators', auth, roles('admin'), asyncRoute(async (req, res) => {
    const data = accountSchema.parse(req.body);
    return res.status(201).json(publicUser(await db.user.create({ data: { name: data.name, email: data.email, passwordHash: await bcrypt.hash(data.password, 12), role: 'curator' } })));
  }));
  app.patch('/api/admin/curators/:id', auth, roles('admin'), asyncRoute(async (req, res) => {
    const data = accountSchema.partial().extend({ active: z.boolean().optional() }).strict().parse(req.body);
    const user = await db.user.findFirst({ where: { id: req.params.id, role: 'curator' } });
    if (!user) throw new HttpError(404, 'Curador não encontrado.');
    const { password, ...profile } = data;
    return res.json(publicUser(await db.user.update({ where: { id: user.id }, data: { ...profile, ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}) } })));
  }));
  app.get('/api/admin/dashboard', auth, roles('admin'), asyncRoute(async (_req, res) => {
    const [events, approved, pending, users] = await db.$transaction([db.event.count(), db.event.count({ where: { status: 'approved' } }), db.event.count({ where: { status: 'pending' } }), db.user.count({ where: { active: true } })]);
    return res.json({ events, approved, pending, users });
  }));
  app.use((_req, _res, next) => next(new HttpError(404, 'Rota não encontrada.')));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues.map(issue => issue.message).join(' ') });
    if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') return res.status(409).json({ message: 'E-mail ou nome já cadastrado.' });
      if (error.code === 'P2025') return res.status(404).json({ message: 'Registro não encontrado.' });
    }
    if (error instanceof SyntaxError) return res.status(400).json({ message: 'JSON inválido.' });
    if (typeof error === 'object' && error && 'status' in error && error.status === 413) return res.status(413).json({ message: 'Requisição muito grande.' });
    console.error('Falha interna na API.');
    return res.status(500).json({ message: 'Não foi possível concluir a operação.' });
  });
  return app;
}
