
'use client';

// GDP_GLOBAL_CACHE_V111

const DATABASE = 'GDP_GLOBAL_REFERENCE_V11';
const STORE = 'reference_data';
const VERSION = 1;

const DAY = 86400000;

type Entry = {

    key: string;
    body: string;
    savedAt: number;
};

let databasePromise:
    Promise<IDBDatabase> | null = null;

const pending = new Map<
    string,
    Promise<Response>
>();

const epochs = new Map<string, number>();

const allowed = new Set([

    '/api/type-face',

    '/api/superviseurs/localisation/pays',

    '/api/superviseurs/localisation/provinces',

    '/api/superviseurs/localisation/villes',

    '/api/superviseurs/localisation/communes',

    '/api/superviseurs/localisation/districts'
]);

function openDatabase(): Promise<IDBDatabase> {

    if (typeof indexedDB === 'undefined') {

        return Promise.reject(
            new Error('IndexedDB unavailable')
        );
    }

    if (databasePromise) {
        return databasePromise;
    }

    databasePromise = new Promise<IDBDatabase>(
        (resolve,reject) => {

            const request = indexedDB.open(
                DATABASE,
                VERSION
            );

            request.onupgradeneeded = () => {

                const db = request.result;

                if (!db.objectStoreNames.contains(STORE)) {

                    db.createObjectStore(
                        STORE,
                        { keyPath: 'key' }
                    );
                }
            };

            request.onsuccess = () => {

                const db = request.result;

                db.onversionchange = () => {

                    db.close();

                    databasePromise = null;
                };

                resolve(db);
            };

            request.onerror = () => {

                databasePromise = null;

                reject(request.error);
            };

            request.onblocked = () => {

                databasePromise = null;

                reject(
                    new Error('IndexedDB blocked')
                );
            };
        }
    );

    return databasePromise;
}

async function readCache(
    key: string
): Promise<Entry | null> {

    try {

        const db = await openDatabase();

        return await new Promise(
            (resolve,reject) => {

                const tx = db.transaction(
                    STORE,
                    'readonly'
                );

                const request = tx
                    .objectStore(STORE)
                    .get(key);

                request.onsuccess = () =>
                    resolve(request.result || null);

                request.onerror = () =>
                    reject(request.error);
            }
        );

    } catch {

        return null;
    }
}

async function writeCache(
    entry: Entry
): Promise<void> {

    try {

        const db = await openDatabase();

        await new Promise<void>(
            (resolve,reject) => {

                const tx = db.transaction(
                    STORE,
                    'readwrite'
                );

                tx.objectStore(STORE).put(entry);

                tx.oncomplete = () => resolve();

                tx.onerror = () => reject(tx.error);

                tx.onabort = () => reject(tx.error);
            }
        );

    } catch {

        // Cache facultatif.
    }
}

async function clearCache(): Promise<void> {

    try {

        const db = await openDatabase();

        await new Promise<void>(
            (resolve,reject) => {

                const tx = db.transaction(
                    STORE,
                    'readwrite'
                );

                tx.objectStore(STORE).clear();

                tx.oncomplete = () => resolve();

                tx.onerror = () => reject(tx.error);

                tx.onabort = () => reject(tx.error);
            }
        );

    } catch {}
}

let generation = 0;

let channel: BroadcastChannel | null = null;

if (typeof window !== 'undefined') {

    try {

        channel = new BroadcastChannel(
            'GDP_CACHE_EVENTS_V11'
        );

        channel.onmessage = event => {

            if (event.data === 'invalidate') {

                generation++;

                pending.clear();

                void clearCache();
            }
        };

    } catch {}
}

export async function gdpInvalidateCache() {

    generation++;

    pending.clear();

    channel?.postMessage('invalidate');

    await clearCache();
}

// ==========================================
// 2. VERIFICATION REELLE DE LA SESSION
// ==========================================

let verifying:
    Promise<string | null> | null = null;

async function verifiedScope():

    Promise<string | null> {

    if (verifying) return verifying;

    const operation = (async () => {

        try {

            const response = await fetch(
                '/api/auth/me',
                {

                    credentials: 'include',

                    cache: 'no-store'
                }
            );

            if (!response.ok) return null;

            const payload = await response.json();

            const user = payload?.user ?? payload;

            const id = Number(
                user?.id_user ?? user?.id
            );

            if (

                !Number.isSafeInteger(id) ||

                id <= 0 ||

                Number(user?.actif) !== 1

            ) return null;

            return JSON.stringify([

                id,

                String(user.profil || ''),

                String(user.zone_travail || '')

            ]);

        } catch {

            return null;
        }
    })();

    verifying = operation;

    try {

        return await operation;

    } finally {

        if (verifying === operation) {

            verifying = null;
        }
    }
}

// ==========================================
// 3. LECTURES AUTORISEES
// ==========================================

export async function gdpGlobalFetch(

    input: string | URL | Request,

    init?: RequestInit

): Promise<Response> {

    if (typeof window === 'undefined') {

        return fetch(input, init);
    }

    // Ne jamais modifier les requetes Request
    // ou celles avec un signal d'annulation.

    if (

        input instanceof Request ||

        init?.signal

    ) {

        return fetch(input, init);
    }

    const url = new URL(
        String(input),
        window.location.origin
    );

    const method = (
        init?.method || 'GET'
    ).toUpperCase();

    if (
        url.origin !== window.location.origin
    ) {

        return fetch(input, init);
    }

    // Toutes les ecritures restent cote serveur.

    if (method !== 'GET') {

        const response = await fetch(input, init);

        if (

            response.ok &&

            (

                url.pathname.startsWith(
                    '/api/superviseurs/localisation/'
                ) ||

                url.pathname === '/api/type-face'

            )

        ) {

            await gdpInvalidateCache();
        }

        return response;
    }

    if (!allowed.has(url.pathname)) {

        return fetch(input, init);
    }

    if (

        init?.headers ||

        init?.credentials === 'omit' ||

        init?.cache === 'no-store' ||

        init?.cache === 'reload'

    ) {

        return fetch(input, init);
    }

    const currentGeneration = generation;

    const scope = await verifiedScope();

    if (

        !scope ||

        currentGeneration !== generation

    ) {

        return fetch(input, init);
    }

    const key = JSON.stringify([

        scope,

        url.pathname,

        url.search

    ]);

    const cached = await readCache(key);

    if (

        cached &&

        currentGeneration === generation &&

        Date.now() >= cached.savedAt &&

        Date.now() - cached.savedAt < DAY

    ) {

        return new Response(
            cached.body,
            {

                status: 200,

                headers: {

                    'Content-Type':
                        'application/json',

                    'X-GDP-Cache': 'HIT'
                }
            }
        );
    }

    const existing = pending.get(key);

    if (existing) {

        return (await existing).clone();
    }

    const operation = (async () => {

        const response = await fetch(input, {

            ...init,

            credentials: 'include',

            cache: 'no-store'
        });

        if (!response.ok) return response;

        try {

            const body = await response.clone().text();

            const data = JSON.parse(body);

            const rows =

                Array.isArray(data)

                    ? data

                    : Array.isArray(data?.data)

                        ? data.data

                        : null;

            if (

                rows &&

                data?.success !== false &&

                body.length < 500000 &&

                currentGeneration === generation

            ) {

                await writeCache({

                    key,

                    body,

                    savedAt: Date.now()
                });
            }

        } catch {}

        return response;

    })();

    pending.set(key, operation);

    try {

        return (await operation).clone();

    } finally {

        if (pending.get(key) === operation) {

            pending.delete(key);
        }
    }
}
