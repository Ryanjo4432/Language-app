import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import helmet from '@fastify/helmet';
import compress from '@fastify/compress';
import rateLimit from '@fastify/rate-limit';
import type { Config } from './config.js';
import type { Db } from './db/index.js';
import { authRoutes } from './routes/auth.js';
import { meRoutes } from './routes/me.js';
import { contentRoutes } from './routes/content.js';
import { syncRoutes } from './routes/sync.js';
import { billingRoutes } from './routes/billing.js';
import { adminRoutes } from './routes/admin.js';
import { legalRoutes } from './legal/routes.js';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
    config: Config;
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export async function buildApp(db: Db, config: Config, opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger ?? false,
    // Believe only the proxies we really have: with `true` anybody could send a fake X-Forwarded-For and dodge the rate limits.
    trustProxy: (_address, hop) => hop < config.trustProxy,
    bodyLimit: 256 * 1024,
  });

  app.decorate('db', db);
  app.decorate('config', config);

  await app.register(helmet, {
    // the legal pages use inline <style>
    contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"] } },
  });
  await app.register(compress, { threshold: 1024 }); // content packs compress ~5x
  // no CORS headers on purpose: only the mobile app talks to this API, websites must not
  await app.register(rateLimit, { max: 240, timeWindow: '1 minute' });
  await app.register(fastifyJwt, { secret: config.jwtSecret, sign: { algorithm: 'HS256' }, verify: { algorithms: ['HS256'] } });

  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'unauthorized' });
    }
    // the account may have been deleted since the token was issued
    const { rows } = await db.query('select 1 from users where id = $1', [req.user.sub]);
    if (!rows.length) return reply.code(401).send({ error: 'unauthorized' });
    void db.query('update users set last_seen_at = now() where id = $1', [req.user.sub]).catch(() => {});
  });

  app.get('/health', async () => ({ ok: true }));

  await app.register(legalRoutes);
  await app.register(authRoutes, { prefix: '/v1' });
  await app.register(contentRoutes, { prefix: '/v1' });
  await app.register(meRoutes, { prefix: '/v1' });
  await app.register(syncRoutes, { prefix: '/v1' });
  await app.register(billingRoutes, { prefix: '/v1' });
  await app.register(adminRoutes, { prefix: '/v1' });

  app.setErrorHandler((err: any, _req, reply) => {
    if (err?.validation || err?.name === 'ZodError') return reply.code(400).send({ error: 'bad_request' });
    if (err?.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'internal_error' });
  });

  return app;
}
