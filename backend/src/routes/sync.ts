import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const pushBody = z.object({
  items: z
    .array(
      z.object({
        wordId: z.number().int().positive(),
        learnedAt: z.string().datetime(),
        weekKey: z.string().regex(/^\d{4}-W\d{2}$/),
      }),
    )
    .max(500),
});

// Progress is stored on the device first (offline-first); this endpoint only backs it up
// so that it can be restored after a reinstall.
export const syncRoutes: FastifyPluginAsync = async (app) => {
  app.post('/sync/learned', { preHandler: app.authenticate }, async (req, reply) => {
    const parsed = pushBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
    const { items } = parsed.data;
    if (items.length) {
      await app.db.query(
        `insert into learned_words (user_id, word_id, learned_at, week_key)
         select $1::uuid, w.id, i.learned_at, i.week_key
           from unnest($2::int[], $3::timestamptz[], $4::text[]) as i(word_id, learned_at, week_key)
           join words w on w.id = i.word_id
         on conflict (user_id, word_id) do nothing`,
        [req.user.sub, items.map((i) => i.wordId), items.map((i) => i.learnedAt), items.map((i) => i.weekKey)],
      );
    }
    return { ok: true };
  });

  app.get('/sync/learned', { preHandler: app.authenticate }, async (req) => {
    const { rows } = await app.db.query(
      `select word_id as "wordId", learned_at as "learnedAt", week_key as "weekKey"
         from learned_words where user_id = $1 order by learned_at`,
      [req.user.sub],
    );
    return { items: rows };
  });
};
