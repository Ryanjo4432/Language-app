import type { FastifyPluginAsync } from 'fastify';
import { deleteAccountPage, privacyPage, supportPage, termsPage } from './pages.js';

export const legalRoutes: FastifyPluginAsync = async (app) => {
  const html = (fn: (c: typeof app.config) => string) => async (_req: unknown, reply: any) =>
    reply.type('text/html; charset=utf-8').header('Cache-Control', 'public, max-age=300').send(fn(app.config));

  app.get('/', html(supportPage));
  app.get('/privacy', html(privacyPage));
  app.get('/terms', html(termsPage));
  app.get('/delete-account', html(deleteAccountPage));
  app.get('/support', html(supportPage));
};
