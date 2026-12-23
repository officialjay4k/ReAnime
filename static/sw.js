/**
 * CloudHub's service worker: enough to install, nothing that can serve a stale page.
 *
 * The rules it keeps:
 * - A navigation is network-first, always. SvelteKit ships a new build under a new
 *   asset hash, so a cached document would ask for files that no longer exist. The
 *   only document ever served from cache is the offline page, and only when the
 *   network is gone.
 * - Only immutable build assets, fonts and cosmetics are cached. Their URLs carry a
 *   content hash or never change, so a hit is always the right bytes.
 * - `/api/*` is never cached: a personalised answer stored against a URL is a
 *   privacy bug, and the app already sends its own cache headers.
 * - Media is never cached. Ranged requests (206) and anything that looks like a
 *   playlist or segment go straight to the network, because a partial response
 *   stored whole breaks playback.
 */
const VERSION = 'v1';
const STATIC_CACHE = `reanime-static-${VERSION}`;
const OFFLINE_URL = '/offline.html';

const PRECACHE = [OFFLINE_URL, '/favicon.ico', '/icon-192.png', '/icon-512.png'];

const CACHEABLE = [/^\/_app\/immutable\//, /^\/fonts\//, /^\/cosmetics\//, /^\/guides\//];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(STATIC_CACHE)
			.then((cache) => cache.addAll(PRECACHE))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key)))
			)
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (url.pathname.startsWith('/api/')) return;

	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request).catch(async () => {
				const cached = await caches.match(OFFLINE_URL);
				return cached ?? new Response('Offline', { status: 503, statusText: 'Offline' });
			})
		);
		return;
	}

	if (!CACHEABLE.some((pattern) => pattern.test(url.pathname))) return;

	event.respondWith(
		caches.match(request).then((cached) => {
			if (cached) return cached;
			return fetch(request).then((response) => {
				if (response.ok && response.status === 200) {
					const copy = response.clone();
					caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
				}
				return response;
			});
		})
	);
});

/* ------------------------------------------------------------------ push --
 * A push payload is the shape the site's own notifications use: a title, a
 * body and the path to open. Anything else still gets a notification, because
 * a silent push would make the switch a lie.
 */
self.addEventListener('push', (event) => {
        let payload = { title: 'CloudHub', body: 'You have a new notification.', url: '/notifications' };
        try {
                if (event.data) payload = { ...payload, ...event.data.json() };
        } catch {
                if (event.data) payload.body = event.data.text();
        }
        event.waitUntil(
                self.registration.showNotification(payload.title, {
                        body: payload.body,
                        icon: '/icon-192.png',
                        badge: '/favicon-32x32.png',
                        data: { url: payload.url }
                })
        );
});

self.addEventListener('notificationclick', (event) => {
        event.notification.close();
        const target = new URL(event.notification.data?.url ?? '/notifications', self.location.origin).href;
        event.waitUntil(
                self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
                        for (const client of windows) {
                                if (client.url === target && 'focus' in client) return client.focus();
                        }
                        return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
                })
        );
});
