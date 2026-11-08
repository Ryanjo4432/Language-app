import { timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { UUID_RE, getUser, setPremium } from '../users.js';

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const GRANT = new Set(['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE', 'TRANSFER']);
const REVOKE = new Set(['CANCELLATION', 'EXPIRATION']);

export const billingRoutes: FastifyPluginAsync = async (app) => {
  /**
   * RevenueCat webhook. In the RevenueCat dashboard (Project settings > Integrations > Webhooks):
   *   URL:                  https://<your-api>/v1/billing/revenuecat-webhook
   *   Authorization header: the value of REVENUECAT_WEBHOOK_AUTH
   * The app logs in to RevenueCat with our user id, so `app_user_id` is the users.id UUID.
   */
  app.post('/billing/revenuecat-webhook', async (req, reply) => {
    const expected = app.config.revenueCatWebhookAuth;
    if (!expected) return reply.code(503).send({ error: 'webhook_not_configured' });
    const got = String(req.headers.authorization ?? '');
    if (!safeEqual(got, expected)) return reply.code(401).send({ error: 'unauthorized' });

    const event = (req.body as any)?.event;
    if (!event || typeof event.type !== 'string') return reply.code(400).send({ error: 'bad_request' });

    const candidates: string[] = [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? [])].filter(
      (x: unknown): x is string => typeof x === 'string',
    );
    const userId = candidates.find((c) => UUID_RE.test(c));
    let user = userId ? await getUser(app.db, userId) : null;

    await app.db.query(`insert into billing_events (user_id, provider, event_type, payload) values ($1, 'revenuecat', $2, $3)`, [
      user?.id ?? null,
      event.type,
      JSON.stringify(req.body),
    ]);

    if (user) {
      const entitlements: string[] = event.entitlement_ids ?? [];
      const hasPremium = entitlements.length === 0 || entitlements.includes(app.config.premiumEntitlement);
      if (GRANT.has(event.type) && hasPremium) {
        await setPremium(app.db, user.id, true, 'revenuecat');
      } else if (REVOKE.has(event.type) && hasPremium && user.premium_source === 'revenuecat') {
        // never revoke a manually granted premium (testing) from a webhook
        await setPremium(app.db, user.id, false, 'revenuecat');
      }
    }
    return { ok: true };
  });

  /**
   * Called by the app right after a purchase / "Restore purchases" so premium is unlocked immediately,
   * without waiting for the webhook. Asks RevenueCat's REST API (needs REVENUECAT_SECRET_KEY).
   */
  app.post('/billing/sync', { preHandler: app.authenticate }, async (req, reply) => {
    const user = await getUser(app.db, req.user.sub);
    if (!user) return reply.code(401).send({ error: 'unauthorized' });
    const key = app.config.revenueCatSecretKey;
    if (key) {
      try {
        const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user.id)}`, {
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data: any = await res.json();
          const ent = data?.subscriber?.entitlements?.[app.config.premiumEntitlement];
          const active = !!ent && (ent.expires_date == null || new Date(ent.expires_date).getTime() > Date.now());
          if (active && !user.is_premium) await setPremium(app.db, user.id, true, 'revenuecat');
          if (!active && user.is_premium && user.premium_source === 'revenuecat') {
            await setPremium(app.db, user.id, false, 'revenuecat');
          }
        } else {
          req.log.warn({ status: res.status }, 'revenuecat sync failed');
        }
      } catch (e) {
        req.log.warn(e, 'revenuecat sync error');
      }
    }
    const fresh = await getUser(app.db, user.id);
    return { isPremium: !!fresh?.is_premium };
  });
};
