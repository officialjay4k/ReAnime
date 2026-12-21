self.addEventListener('push', function(event) {
    if (event.data) {
        try {
            const data = event.data.json();
            const options = {
                body: data.body || 'You have a new notification.',
                icon: '/apple-touch-icon.png',
                badge: '/favicon-32x32.png',
                data: {
                    url: data.url || '/'
                }
            };
            event.waitUntil(
                self.registration.showNotification(data.title || 'Re:ANIME', options)
            );
        } catch (err) {
            console.error('Failed to parse push data:', err);
        }
    }
});

self.addEventListener('notificationclick', function(event) {
    event.notification.close();
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
            const urlToOpen = event.notification.data.url;
            for (let i = 0; i < clientList.length; i++) {
                const client = clientList[i];
                if (client.url === urlToOpen && 'focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(urlToOpen);
            }
        })
    );
});

// A store for the content-hashed build output only. `/assets/immutable/*`
// (appDir is 'assets' in svelte.config.js) is versioned by filename, so a
// stored copy can never be stale. API calls and images go straight to the
// network, and so does every page: a page load is only answered from here when
// the network gave no answer at all (see "the page for an address that stopped
// answering").
const CACHE_VERSION = 'project-r-immutable-v1';

function isImmutableAsset(url) {
    if (url.origin !== self.location.origin) return false;
    return url.pathname.startsWith('/assets/immutable/');
}

// The worker answers for a build file ONLY when it already holds it. A file it
// does not hold is left to the browser, exactly as if there were no worker, so
// the worker never stands between a page and the network for it.
//
// It used to fetch such a file itself and hand it on. When the worker's own
// request failed while the browser's would have worked, the page lost its
// scripts and fell to the error screen. Now a missing file costs nothing: the
// browser loads it, and the worker takes its copy a few seconds later out of
// the browser's own cache (the server marks these files as never changing), so
// no file is downloaded twice and the next visit is answered from here.
const held = new Set();   // addresses of the build files held; read once as the worker starts
const wanted = new Set(); // seen on a page, not held yet
const TAKE_AFTER_MS = 4000;
let takeTimer = null;

caches.open(CACHE_VERSION).then(function (cache) {
    return cache.keys();
}).then(function (keys) {
    keys.forEach(function (request) { held.add(request.url); });
}).catch(function () {});

function heldBuildFile(event, href) {
    return caches.open(CACHE_VERSION).then(function (cache) {
        return cache.match(href, { ignoreVary: true });
    }).catch(function () {
        return undefined;
    }).then(function (hit) {
        if (hit) return hit;
        // The browser dropped it from the store: not held any more.
        held.delete(href);
        return fetch(event.request);
    });
}

function takeBuildFiles(list) {
    return caches.open(CACHE_VERSION).then(function (cache) {
        return Promise.all(list.map(function (href) {
            if (held.has(href)) return;
            // 'force-cache' reads the browser's own copy, which the page's
            // request has just left there. Only a browser that kept none asks
            // the network again.
            return fetch(new Request(href, { cache: 'force-cache' })).then(function (res) {
                if (!res || !res.ok || res.type !== 'basic' || res.redirected) return;
                // A server that answers every path with a page of its own must
                // never get that page stored as a build file.
                const type = (res.headers.get('content-type') || '').toLowerCase();
                if (type.indexOf('text/html') !== -1) return;
                return cache.put(href, res).then(function () { held.add(href); });
            }).catch(function () {});
        }));
    }).catch(function () {});
}

// One timer for everything a page asks for in the same few seconds. Returns a
// promise for the first of a batch (the event keeps the worker alive on it),
// nothing for the rest.
function takeLater(href) {
    if (held.has(href) || wanted.has(href)) return null;
    wanted.add(href);
    if (takeTimer) return null;
    return new Promise(function (resolve) {
        takeTimer = setTimeout(function () {
            takeTimer = null;
            const batch = Array.from(wanted);
            wanted.clear();
            takeBuildFiles(batch).then(resolve, resolve);
        }, TAKE_AFTER_MS);
    });
}

// ── The page for an address that stopped answering ──────────────────────────
// When a page load fails on the network itself (the name no longer resolves,
// the connection is reset or refused, the device is offline), the visitor gets
// /offline.html from this cache in place of the browser's error page. It lists
// the site's other addresses and checks which of them answer. An answer of any
// kind from the server, an error page included, is passed on untouched, so a
// slow or failing origin never brings this page up.
//
// The list of addresses is /mirrors.json (built from SITE_DOMAINS on the
// server; none is written here). A copy is taken on install and renewed every
// few hours while the site works, so a new address reaches a browser before
// the day it is needed. It is only ever taken from this same address.
const OFFLINE_CACHE = 'project-r-offline-v1';
const OFFLINE_URL = '/offline.html';
const MIRRORS_URL = '/mirrors.json';
const OFFLINE_FILES = [OFFLINE_URL, '/logo-256.webp', '/fonts/inter-latin-wght-normal.woff2'];
// Text that only our own offline page holds: a copy is kept only if it has it.
const OFFLINE_SIGN = 'name="project-r-offline"';
const OFFLINE_STAMP = '/__offline-kit-stamp';
const OFFLINE_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const OFFLINE_LOOK_EVERY_MS = 10 * 60 * 1000;
let offlineLookedAt = 0; // for this worker's lifetime only

function refreshOfflineKit() {
    return caches.open(OFFLINE_CACHE).then(function (cache) {
        const files = OFFLINE_FILES.map(function (path) {
            // 'no-cache' asks the server whether the copy is still current: a
            // 304 for a file the browser already holds, not a second download.
            return fetch(new Request(path, { cache: 'no-cache' })).then(function (res) {
                return kitFileIsGood(path, res).then(function (good) {
                    if (good) return cache.put(path, res);
                });
            });
        });
        const list = fetch(new Request(MIRRORS_URL, { cache: 'no-cache' })).then(function (res) {
            if (!res || !res.ok) return;
            return res.clone().json().then(function (data) {
                // An empty list (the setting missing on one server) never
                // replaces a list that is already held.
                if (data && Array.isArray(data.domains) && data.domains.length) {
                    return cache.put(MIRRORS_URL, res);
                }
            });
        });
        const all = files.concat(list).map(function (p) { return p.catch(function () {}); });
        return Promise.all(all).then(function () {
            return cache.match(OFFLINE_URL);
        }).then(function (page) {
            // Without the page itself nothing is ready: look again next time.
            if (page) return cache.put(OFFLINE_STAMP, new Response(String(Date.now())));
        });
    });
}

// A server that answers every path with a page of its own (a parked address)
// must never get that page stored as ours: the offline page has to be our
// page, and a logo or a font has to be anything but a page.
function kitFileIsGood(path, res) {
    if (!res || !res.ok || res.redirected) return Promise.resolve(false);
    const type = (res.headers.get('content-type') || '').toLowerCase();
    const isPage = type.indexOf('text/html') !== -1;
    if (path !== OFFLINE_URL) return Promise.resolve(!isPage);
    if (!isPage) return Promise.resolve(false);
    return res.clone().text().then(function (html) {
        return html.indexOf(OFFLINE_SIGN) !== -1;
    }, function () { return false; });
}

function refreshOfflineKitIfOld() {
    const now = Date.now();
    if (now - offlineLookedAt < OFFLINE_LOOK_EVERY_MS) return Promise.resolve();
    offlineLookedAt = now;
    return caches.open(OFFLINE_CACHE).then(function (cache) {
        return cache.match(OFFLINE_STAMP);
    }).then(function (stamp) {
        return stamp ? stamp.text() : '0';
    }).then(function (taken) {
        if (now - Number(taken) < OFFLINE_MAX_AGE_MS) return;
        return refreshOfflineKit();
    }).catch(function () {});
}

// `reason` is told to the page as an attribute on its root: 'taken' when the
// address answered with somebody else's page, so the page does not go back by
// itself just because the address answers.
function offlinePage(reason) {
    return caches.open(OFFLINE_CACHE).then(function (cache) {
        return cache.match(OFFLINE_URL);
    }).then(function (hit) {
        if (!hit) return null;
        return hit.text().then(function (html) {
            if (reason) html = html.replace('<html ', '<html data-reason="' + reason + '" ');
            return new Response(html, {
                status: 200,
                headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
            });
        });
    }).catch(function () { return null; });
}

// ── Is the answer really ours? ──────────────────────────────────────────────
// A suspended or seized domain can still answer: with a parking page, a
// banner, or a redirect to one. The browser takes that for the site. So each
// page load that got an answer is looked at, and our offline page is shown in
// its place ONLY on proof that somebody else is answering:
//
//   1. Our own pages carry the SITE_MARK header (hooks.server.ts). With it the
//      answer passes at once, and this is the whole check on a normal day.
//   2. Without it, only two kinds of answer can be somebody else's page: a
//      page that loaded (200, html) or a redirect. Errors, files, Cloudflare's
//      challenge all pass untouched.
//   3. For those two the address itself is asked for /mirrors.json. Proof is a
//      plain 200 that is neither marked nor our list. Our list, a marked
//      answer, an error, a challenge, no answer or a slow one all mean "pass".
//
// Every doubt is settled in favour of showing the answer the network gave: a
// visitor must never be told the site is unreachable when it is not. Any fault
// in this check passes the answer on as well.
const SITE_MARK = 'x-pr-site';
const OURS_FOR_MS = 10 * 60 * 1000;
const ASK_PATIENCE_MS = 4000;
let oursUntil = 0; // for this worker's lifetime only

function seenAsOurs() {
    oursUntil = Date.now() + OURS_FOR_MS;
}

function hasSiteMark(res) {
    try { return !!res.headers.get(SITE_MARK); } catch (e) { return false; }
}

// true: nothing says otherwise. false: proof that someone else answers here.
function addressIsOurs() {
    const verdict = fetch(new Request(MIRRORS_URL, { cache: 'no-store' })).then(function (res) {
        if (hasSiteMark(res)) { seenAsOurs(); return true; }
        if (res.headers.get('cf-mitigated') || res.status !== 200) return true;
        return res.json().then(function (data) {
            if (data && Array.isArray(data.domains)) { seenAsOurs(); return true; }
            return false;
        }, function () { return false; });
    }, function () { return true; });
    const patience = new Promise(function (resolve) {
        setTimeout(function () { resolve(true); }, ASK_PATIENCE_MS);
    });
    return Promise.race([verdict, patience]);
}

function pageIsOurs(res) {
    if (hasSiteMark(res)) { seenAsOurs(); return Promise.resolve(true); }
    if (res.headers.get('cf-mitigated')) return Promise.resolve(true);
    const type = res.headers.get('content-type') || '';
    const couldBeSomeoneElses = res.type === 'opaqueredirect' || (res.status === 200 && /text\/html/i.test(type));
    if (!couldBeSomeoneElses) return Promise.resolve(true);
    if (Date.now() < oursUntil) return Promise.resolve(true); // seen to be ours a moment ago
    return addressIsOurs();
}

function passOrReplace(event, res) {
    let verdict;
    try { verdict = pageIsOurs(res); } catch (e) { return res; }
    return verdict.then(function (ours) {
        if (ours !== false) {
            // The kit is only ever renewed from an answer that is surely ours.
            if (res.ok && hasSiteMark(res)) event.waitUntil(refreshOfflineKitIfOld());
            return res;
        }
        return offlinePage('taken').then(function (page) { return page || res; });
    }).catch(function () { return res; });
}

// The page asks for its logo and font with `?offline` on the address, and only
// those requests are answered from the kit. The same files asked for by the
// site itself carry no mark and stay on the network, untouched by this worker.
function isOfflineKitFile(url) {
    if (url.origin !== self.location.origin || !url.searchParams.has('offline')) return false;
    return url.pathname !== OFFLINE_URL && OFFLINE_FILES.indexOf(url.pathname) !== -1;
}

function offlineKitFile(event, url) {
    return caches.open(OFFLINE_CACHE).then(function (cache) {
        return cache.match(url.pathname);
    }).then(function (hit) {
        return hit || fetch(event.request);
    });
}

// Every page load takes this one path, so the server sees one request for it:
// the browser's own early request when it made one (navigation preload, which
// starts while this worker is still waking up), a plain fetch otherwise.
function loadPage(event) {
    const topLevel = event.request.destination === 'document';
    return Promise.resolve(event.preloadResponse).then(function (early) {
        return early || fetch(event.request);
    }).then(function (res) {
        // A frame is left alone, as is anything that is not an answer.
        if (!topLevel || !res) return res;
        return passOrReplace(event, res);
    }, function (err) {
        // The network gave nothing. A frame keeps its plain failure.
        if (!topLevel) throw err;
        return offlinePage().then(function (page) {
            if (page) return page;
            throw err;
        });
    });
}

self.addEventListener('install', function (event) {
    // Take over promptly so the new cache version is in charge.
    self.skipWaiting();
    // Never holds the install back: a file that could not be fetched is
    // fetched again after a later page load.
    event.waitUntil(refreshOfflineKit().catch(function () {}));
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys.filter(function (k) { return k !== CACHE_VERSION && k !== OFFLINE_CACHE; }).map(function (k) { return caches.delete(k); })
            );
        }).then(function () {
            if (self.registration.navigationPreload) {
                return self.registration.navigationPreload.enable().catch(function () {});
            }
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function (event) {
    if (event.request.method !== 'GET') return;
    let url;
    try { url = new URL(event.request.url); } catch (e) { return; }

    if (event.request.mode === 'navigate') {
        event.respondWith(loadPage(event));
        return;
    }

    if (isOfflineKitFile(url)) {
        event.respondWith(offlineKitFile(event, url));
        return;
    }

    if (!isImmutableAsset(url)) return; // network as usual, worker not involved

    if (held.has(url.href)) {
        event.respondWith(heldBuildFile(event, url.href));
        return;
    }
    // Not held: no respondWith, the browser loads it itself. Only a note is
    // made, to take a copy afterwards.
    const later = takeLater(url.href);
    if (later) event.waitUntil(later);
});
