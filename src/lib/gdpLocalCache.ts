
'use client';

// GDP_LOCAL_CACHE_V110

const DB_NAME = 'GDP_LOCAL_DATABASE';
const DB_VERSION = 1;
const STORE_NAME = 'reference_data';

const MAX_AGE = 24 * 60 * 60 * 1000;

interface CacheEntry {

    key: string;
    data: unknown;
    savedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {

    if (typeof indexedDB === 'undefined') {

        return Promise.reject(
            new Error('IndexedDB indisponible')
        );
    }

    if (dbPromise) return dbPromise;

    dbPromise = new Promise<IDBDatabase>(
        (resolve,reject) => {

            const request = indexedDB.open(
                DB_NAME,
                DB_VERSION
            );

            request.onupgradeneeded = () => {

                const db = request.result;

                if (
                    !db.objectStoreNames.contains(
                        STORE_NAME
                    )
                ) {

                    db.createObjectStore(
                        STORE_NAME,
                        { keyPath: 'key' }
                    );
                }
            };

            request.onsuccess = () => {

                const db = request.result;

                db.onversionchange = () => {

                    db.close();
                    dbPromise = null;
                };

                resolve(db);
            };

            request.onerror = () => {

                dbPromise = null;

                reject(request.error);
            };

            request.onblocked = () => {

                dbPromise = null;

                reject(
                    new Error('IndexedDB bloquee')
                );
            };
        }
    );

    return dbPromise;
}

async function readEntry(
    key: string
): Promise<CacheEntry | null> {

    try {

        const db = await openDatabase();

        return await new Promise(
            (resolve,reject) => {

                const tx = db.transaction(
                    STORE_NAME,
                    'readonly'
                );

                const request = tx
                    .objectStore(STORE_NAME)
                    .get(key);

                request.onsuccess = () => {

                    resolve(
                        request.result || null
                    );
                };

                request.onerror = () => {

                    reject(request.error);
                };
            }
        );

    } catch {

        return null;
    }
}

async function writeEntry(
    key: string,
    data: unknown
): Promise<void> {

    try {

        const db = await openDatabase();

        await new Promise<void>(
            (resolve,reject) => {

                const tx = db.transaction(
                    STORE_NAME,
                    'readwrite'
                );

                tx.objectStore(STORE_NAME).put({

                    key,
                    data,
                    savedAt: Date.now()
                });

                tx.oncomplete = () => resolve();

                tx.onerror = () => reject(tx.error);

                tx.onabort = () => reject(tx.error);
            }
        );

    } catch {

        // Le cache ne doit jamais bloquer GDP.
    }
}

async function removeEntry(
    key: string
): Promise<void> {

    try {

        const db = await openDatabase();

        await new Promise<void>(
            (resolve,reject) => {

                const tx = db.transaction(
                    STORE_NAME,
                    'readwrite'
                );

                tx.objectStore(STORE_NAME).delete(key);

                tx.oncomplete = () => resolve();

                tx.onerror = () => reject(tx.error);

                tx.onabort = () => reject(tx.error);
            }
        );

    } catch {}
}

// ==========================================
// 2. VERIFICATION DE SESSION
// ==========================================

let sessionRequest: Promise<string | null> | null = null;

async function getVerifiedScope():

    Promise<string | null> {

    if (sessionRequest) return sessionRequest;

    const pending = (async () => {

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
                Number(user.actif) !== 1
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

    sessionRequest = pending;

    try {

        return await pending;

    } finally {

        if(sessionRequest === pending) {

            sessionRequest = null;
        }
    }
}

// ==========================================
// 3. CACHE DES DONNEES DE REFERENCE
// ==========================================

export async function gdpReferenceFetch(
    url: string
): Promise<Response> {

    // Liste blanche stricte.
    // Aucune autre API n'est mise en cache.

    if(url !== '/api/type-face') {

        return fetch(url);
    }

    const scope = await getVerifiedScope();

    if (!scope) {

        // Le cache ne remplace pas l'autorisation.
        return fetch(url, {
            cache: 'no-store',
            credentials: 'include'
        });
    }

    const key = scope + ':' + url;

    const cached = await readEntry(key);

    if (

        cached &&

        Date.now() >= cached.savedAt &&

        Date.now() - cached.savedAt < MAX_AGE

    ) {

        return new Response(
            JSON.stringify(cached.data),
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

    const response = await fetch(url, {

        cache: 'no-store',

        credentials: 'include'

    });

    if (!response.ok) {

        await removeEntry(key);

        return response;
    }

    try {

        const data = await response.clone().json();

        const rows = Array.isArray(data)

            ? data

            : Array.isArray(data?.data)

                ? data.data

                : null;

        // Ne pas conserver les reponses inattendues,
        // les erreurs ou les donnees excessives.

        if (

            rows &&

            data?.success !== false &&

            JSON.stringify(data).length <= 100000

        ) {

            await writeEntry(key,data);
        }

    } catch {}

    return response;
}

// ==========================================
// 4. MUTUALISER LES REQUETES SIMULTANEES
// ==========================================

const activeRequests = new Map<
    string,
    Promise<Response>
>();

export async function gdpSharedRead(
    url: string
): Promise<Response> {

    // Aucune persistance des panneaux commerciaux.
    // Uniquement les lectures simultanees.

    if(url !== '/api/commercials/panneaux') {

        return fetch(url);
    }

    const existing = activeRequests.get(url);

    if(existing) {

        return (await existing).clone();
    }

    const pending = fetch(url, {

        credentials: 'include',

        cache: 'no-store'

    });

    activeRequests.set(url,pending);

    try {

        return (await pending).clone();

    } finally {

        if(activeRequests.get(url) === pending) {

            activeRequests.delete(url);
        }
    }
}
