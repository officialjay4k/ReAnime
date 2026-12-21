import '../tests/isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * The push round trip the preferences screen drives: ask for the key, store a
 * subscription, remove it by endpoint. Delivery itself needs a push service and
 * is not exercised here.
 */
describe('push subscriptions', () => {
        it('serves a VAPID public key shaped like an uncompressed P-256 point', async () => {
                const { status, body } = await call(null, '/notifications/vapid-public-key');
                expect(status).toBe(200);
                expect(body.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
                const raw = Buffer.from(body.publicKey, 'base64url');
                expect(raw).toHaveLength(65);
                expect(raw[0]).toBe(4);
        });

        it('keeps the same key across calls', async () => {
                const first = await call(null, '/notifications/vapid-public-key');
                const second = await call(null, '/notifications/vapid-public-key');
                expect(second.body.publicKey).toBe(first.body.publicKey);
        });

        it('needs a session to subscribe', async () => {
                const { status } = await call(null, '/notifications/subscribe', {
                        method: 'POST',
                        body: { endpoint: 'https://push.example/one' }
                });
                expect(status).toBe(401);
        });

        it('stores a subscription and drops it by endpoint', async () => {
                const { token } = await signup();
                const endpoint = `https://push.example/${Date.now()}`;
                const subscribed = await call(token, '/notifications/subscribe', {
                        method: 'POST',
                        body: { endpoint, keys: { p256dh: 'p', auth: 'a' } }
                });
                expect(subscribed.status).toBe(200);
                expect(subscribed.body.success).toBe(true);

                const removed = await call(
                        token,
                        `/notifications/unsubscribe?endpoint=${encodeURIComponent(endpoint)}`,
                        { method: 'DELETE' }
                );
                expect(removed.status).toBe(200);
                expect(removed.body.success).toBe(true);
        });

        it('rejects a subscription without an endpoint', async () => {
                const { token } = await signup();
                const { status, body } = await call(token, '/notifications/subscribe', {
                        method: 'POST',
                        body: {}
                });
                expect(status).toBe(400);
                expect(body.success).toBe(false);
        });
});
