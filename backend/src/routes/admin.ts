import { timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { UUID_RE, setPremium } from '../users.js';

/**
 * Admin helpers for TESTING (manual premium). Disabled unless ADMIN_TOKEN is set.
 *   curl -X POST http://localhost:3000/v1/admin/users/<id-or-email>/premium \
 *        -H "x-admin-token: <ADMIN_TOKEN>" -H "content-type: application/json" -d '{"premium":true}'
 */
export const adminRoutes: FastifyPluginAsync = async (app) => {
  const guard = async (req: any, reply: any) => {
    const token = app.config.adminToken;
    if (!token) return reply.code(404).send({ error: 'not_found' });
    const got = Buffer.from(String(req.headers['x-admin-token'] ?? ''));
    const exp = Buffer.from(token);
    if (got.length !== exp.length || !timingSafeEqual(got, exp)) return reply.code(401).send({ error: 'unauthorized' });
  };

  app.get('/admin/users', { preHandler: guard }, async () => {
    const { rows } = await app.db.query(
      `select id, email, is_premium as "isPremium", premium_source as "premiumSource", created_at as "createdAt", last_seen_at as "lastSeenAt"
         from users order by created_at desc limit 50`,
    );
    return { users: rows };
  });

  app.post('/admin/users/:who/premium', { preHandler: guard }, async (req, reply) => {
    const who = String((req.params as any).who);
    const body = z.object({ premium: z.boolean() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    const { rows } = UUID_RE.test(who)
      ? await app.db.query<{ id: string }>('select id from users where id = $1', [who])
      : await app.db.query<{ id: string }>('select id from users where email = $1', [who]);
    const user = rows[0];
    if (!user) return reply.code(404).send({ error: 'user_not_found' });
    await setPremium(app.db, user.id, body.data.premium, 'manual');
    return { id: user.id, isPremium: body.data.premium };
  });
};
