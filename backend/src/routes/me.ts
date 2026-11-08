import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { LEVELS, getUser, publicUser } from '../users.js';

const patch = z
  .object({
    uiLang: z.string().regex(/^[a-z]{2,3}$/),
    learningLang: z.string().regex(/^[a-z]{2,3}$/),
    startLevel: z.enum(LEVELS),
    dailyGoal: z.union([z.literal(10), z.literal(20), z.literal(30)]),
  })
  .partial();

export const meRoutes: FastifyPluginAsync = async (app) => {
  app.get('/me', { preHandler: app.authenticate }, async (req, reply) => {
    const user = await getUser(app.db, req.user.sub);
    if (!user) return reply.code(401).send({ error: 'unauthorized' });
    return { user: publicUser(user) };
  });

  app.patch('/me', { preHandler: app.authenticate }, async (req, reply) => {
    const parsed = patch.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
    const d = parsed.data;
    const { rows } = await app.db.query(
      `update users set
         ui_lang       = coalesce($2, ui_lang),
         learning_lang = coalesce($3, learning_lang),
         start_level   = coalesce($4, start_level),
         daily_goal    = coalesce($5, daily_goal)
       where id = $1 returning *`,
      [req.user.sub, d.uiLang ?? null, d.learningLang ?? null, d.startLevel ?? null, d.dailyGoal ?? null],
    );
    return { user: publicUser(rows[0]) };
  });

  // Required by Apple (5.1.1(v)) and Google Play: users must be able to delete their account and data.
  app.delete('/me', { preHandler: app.authenticate }, async (req, reply) => {
    await app.db.query('delete from users where id = $1', [req.user.sub]); // cascades to learned_words
    return reply.code(204).send();
  });
};
