
/* GDP_SERVICE_WORKER_V121 */

const CACHE_VERSION = 'v12.1';

const CACHE_NAME =
    'gestion-panneaux-public-' + CACHE_VERSION;

const PUBLIC_ASSETS = new Set(
    ["/icons/apple-touch-icon-114x114.png","/icons/apple-touch-icon-120x120.png","/icons/apple-touch-icon-144x144.png","/icons/apple-touch-icon-152x152.png","/icons/apple-touch-icon-180x180.png","/icons/apple-touch-icon-57x57.png","/icons/apple-touch-icon-60x60.png","/icons/apple-touch-icon-72x72.png","/icons/apple-touch-icon-76x76.png","/icons/favicon-16x16.png","/icons/favicon-32x32.png","/icons/icon-128x128.png","/icons/icon-144x144.png","/icons/icon-152x152.png","/icons/icon-16x16.png","/icons/icon-192x192.png","/icons/icon-32x32.png","/icons/icon-384x384.png","/icons/icon-48x48.png","/icons/icon-512x512.png","/icons/icon-72x72.png","/icons/icon-96x96.png","/icons/maskable-192x192.png","/icons/maskable-512x512.png","/icons/panneau-marker.svg","/icons/source-512.png","/icons/user-location.svg","/manifest.webmanifest","/favicon.ico"]
);

const OFFLINE_HTML =
    "\n<!DOCTYPE html>\n<html lang=\"fr\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\"\ncontent=\"width=device-width,initial-scale=1\">\n<title>GDP - Hors connexion</title>\n<style>\n*{box-sizing:border-box}\nbody{\nmargin:0;\nmin-height:100vh;\ndisplay:grid;\nplace-items:center;\npadding:16px;\nfont-family:Arial,sans-serif;\nbackground:#eff6ff;\ncolor:#172554\n}\nmain{\nwidth:100%;\nmax-width:460px;\nbackground:white;\npadding:32px;\nborder:1px solid #dbeafe;\nborder-radius:18px;\ntext-align:center\n}\np{line-height:1.6;color:#475569}\na{\ndisplay:inline-block;\nbackground:#1d4ed8;\ncolor:white;\npadding:14px 24px;\nborder-radius:10px;\ntext-decoration:none\n}\n</style>\n</head>\n<body>\n<main>\n<h1>Gestion Panneaux Pro</h1>\n<p>Le serveur est actuellement inaccessible.</p>\n<p>Les operations commerciales necessitent\nune connexion securisee.</p>\n<a href=\"/login\">Reessayer</a>\n<p>GDP - Dispromalt</p>\n</main>\n</body>\n</html>\n";

const MAX_ENTRIES = 120;
const MAX_BYTES = 2 * 1024 * 1024;

async function openCache() {

    try {

        return await caches.open(CACHE_NAME);

    } catch {

        return null;
    }
}

async function publicAsset(request) {

    const cache = await openCache();

    try {

        const response = await fetch(request, {
            credentials: 'omit',
            cache: 'default'
        });

        if (
            response.status === 404 ||
            response.status === 410
        ) {

            await cache?.delete(request);

            return response;
        }

        const control =
            response.headers.get('cache-control') || '';

        const type =
            response.headers.get('content-type') || '';

        const length = Number(
            response.headers.get('content-length')
        );

        if (
            cache &&
            response.ok &&
            !response.redirected &&
            !/private|no-store|no-cache/i.test(control) &&
            length > 0 &&
            length <= MAX_BYTES &&
            (
                type.startsWith('image/') ||
                type.includes('manifest+json') ||
                type.includes('application/json')
            )
        ) {

            try {

                await cache.put(
                    request,
                    response.clone()
                );

                const keys = await cache.keys();

                for (
                    const key of keys.slice(
                        0,
                        Math.max(
                            0,
                            keys.length - MAX_ENTRIES
                        )
                    )
                ) {

                    await cache.delete(key);
                }

            } catch {}
        }

        return response;

    } catch {

        try {

            const cached = await cache?.match(request);

            if (cached) return cached;

        } catch {}

        return new Response('', {
            status: 503
        });
    }
}

async function navigation(request) {

    try {

        return await fetch(request, {
            cache: 'no-store'
        });

    } catch {

        return new Response(OFFLINE_HTML, {
            status: 503,
            headers: {
                'Content-Type':
                    'text/html; charset=utf-8',
                'Cache-Control': 'no-store'
            }
        });
    }
}

self.addEventListener('install', event => {

    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {

    event.waitUntil((async () => {

        try {

            const keys = await caches.keys();

            await Promise.all(
                keys.filter(key =>
                    key.startsWith('gestion-panneaux-') &&
                    key !== CACHE_NAME
                ).map(key => caches.delete(key))
            );

        } catch {}

        await self.clients.claim();

        const clients = await self.clients.matchAll();

        for (const client of clients) {

            client.postMessage({
                type: 'NEW_VERSION_AVAILABLE',
                version: CACHE_VERSION
            });
        }

    })());
});

self.addEventListener('fetch', event => {

    const request = event.request;

    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) return;

    if (
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/uploads/') ||
        request.headers.has('range')
    ) return;

    if (request.mode === 'navigate') {

        event.respondWith(navigation(request));

        return;
    }

    if (
        !url.search &&
        PUBLIC_ASSETS.has(url.pathname)
    ) {

        event.respondWith(publicAsset(request));
    }
});

self.addEventListener('message', event => {

    if (event.data?.type === 'SKIP_WAITING') {

        self.skipWaiting();
    }

    if (event.data?.type === 'GET_VERSION') {

        event.source?.postMessage({
            type: 'NEW_VERSION_AVAILABLE',
            version: CACHE_VERSION
        });
    }
});

// GDP_NATIVE_PUSH_V2

self.addEventListener('push', event => {

    let payload = {};

    try {
        payload = event.data ? event.data.json() : {};
    } catch {}

    event.waitUntil(
        self.registration.showNotification(
            payload.title || 'GDP - Dispromalt',
            {
                body: payload.body || 'Nouvelle notification GDP',
                icon: '/favicon.ico',
                badge: '/favicon.ico',
                tag: 'gdp-' + (payload.id || Date.now()),
                vibrate: [300, 150, 300, 150, 500],
                silent: false,
                data: {
                    gdpNative: true
                }
            }
        )
    );
});

self.addEventListener('notificationclick', event => {

    if (!event.notification.data?.gdpNative) return;

    event.notification.close();

    event.waitUntil((async () => {

        const windows = await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true
        });

        for (const client of windows) {

            if (new URL(client.url).origin === self.location.origin) {
                await client.focus();
                return;
            }
        }

        await self.clients.openWindow('/');

    })());
});
