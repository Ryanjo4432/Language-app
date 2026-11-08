import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { publicUser, type UserRow } from '../users.js';

const body = z.object({ uiLang: z.string().min(2).max(10).optional() }).optional();

export const authRoutes: FastifyPluginAsync = async (app) => {
  // Anonymous account: no email/password needed for v1. The token is stored in the device secure storage.
  app.post(
    '/auth/anonymous',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const parsed = body.safeParse(req.body ?? undefined);
      if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
      const uiLang = (parsed.data?.uiLang ?? 'en').toLowerCase().split(/[-_]/)[0]!;
      const { rows } = await app.db.query<UserRow>(
        `insert into users (ui_lang) values ($1) returning *`,
        [/^[a-z]{2,3}$/.test(uiLang) ? uiLang : 'en'],
      );
      const user = rows[0]!;
      const token = app.jwt.sign({ sub: user.id }, { expiresIn: '3650d' });
      return reply.code(201).send({ token, user: publicUser(user) });
    },
  );
};
