import { createReadStream } from 'node:fs';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { ensurePack, etagOf, listPacks } from '../packs.js';
import { loadUiStrings } from '../i18n.js';

const code = z.string().regex(/^[a-z]{2,3}$/);

export const contentRoutes: FastifyPluginAsync = async (app) => {
  const ui = loadUiStrings();

  // Which interface languages exist, and how complete each one is
  app.get('/strings', async (_req, reply) => {
    reply.header('Cache-Control', 'public, max-age=300');
    return { languages: [...ui.values()].map((u) => ({ code: u.language, version: u.version, missing: u.missing })) };
  });

  // The interface texts of one language (gaps are filled with English). The app caches them for offline use.
  app.get('/strings/:lang', async (req, reply) => {
    const p = z.object({ lang: code }).safeParse(req.params);
    if (!p.success) return reply.code(400).send({ error: 'bad_request' });
    const s = ui.get(p.data.lang);
    if (!s) return reply.code(404).send({ error: 'language_not_found' });
    const etag = `"${s.version}"`;
    reply.header('ETag', etag).header('Cache-Control', 'public, max-age=300');
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    return { language: s.language, version: s.version, strings: s.strings };
  });

  // Languages the app can show explanations in (step 1 of the onboarding: "What is your primary language?")
  app.get('/languages', async (_req, reply) => {
    const { rows } = await app.db.query(
      `select code, name, native_name as "nativeName", learnable, ui_supported as "uiSupported" from languages order by name`,
    );
    reply.header('Cache-Control', 'public, max-age=300');
    return { languages: rows };
  });

  // Language packs that are available to download for a user whose primary language is `known`
  // (step 2: "Which language do you want to learn?" - the known language is never offered).
  app.get('/packs', async (req, reply) => {
    const q = z.object({ known: code.default('en') }).safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'bad_request' });
    const packs = await listPacks(app.db, app.config.packsDir, q.data.known);
    reply.header('Cache-Control', 'no-cache');
    return {
      known: q.data.known,
      packs: packs.map(({ file: _file, ...p }) => ({ ...p, downloadUrl: `/v1/packs/${p.language}?known=${q.data.known}` })),
    };
  });

  // The language pack: ONE gzip-compressed JSON file with the whole course.
  app.get('/packs/:lang', async (req, reply) => {
    const p = z.object({ lang: code }).safeParse(req.params);
    const q = z.object({ known: code.default('en') }).safeParse(req.query);
    if (!p.success || !q.success) return reply.code(400).send({ error: 'bad_request' });
    if (p.data.lang === q.data.known) return reply.code(400).send({ error: 'cannot_learn_known_language' });
    const info = await ensurePack(app.db, app.config.packsDir, p.data.lang, q.data.known);
    if (!info) return reply.code(404).send({ error: 'pack_not_found' });

    const etag = etagOf(info);
    reply.header('ETag', etag).header('Cache-Control', 'public, max-age=300').header('x-pack-version', info.version);
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    // already gzip: send as-is (and tell the compress plugin to leave it alone)
    return reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Encoding', 'gzip')
      .header('Content-Length', info.sizeBytes)
      .send(createReadStream(info.file));
  });
};
