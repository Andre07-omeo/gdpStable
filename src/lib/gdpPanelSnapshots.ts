
'use client';

// GDP_PANEL_SNAPSHOTS_V114

const DB_NAME = 'GDP_PANEL_DATABASE_V114';
const STORE_NAME = 'panel_snapshots';
const DB_VERSION = 1;

const MAX_AGE = 5 * 60 * 1000;
const MAX_ROWS = 5000;

const ALLOWED_ROUTES = new Set([

    '/api/panneaux',

    '/api/commercials/panneaux',

    '/api/map-panneaux',

    '/api/commercials/catalogue-photos'
]);

// Liste blanche stricte.
// Aucune reservation, facture ou donnee client.

const ALLOWED_FIELDS = new Set([

    'id_panneau',

    'nom_panneau',

    'code_panneau',

    'reference',

    'dimension',

    'dimensions',

    'largeur',

    'hauteur',

    'type_panneau',

    'id_type_face',

    'nombre_faces',

    'latitude',

    'longitude',

    'lat',

    'lng',

    'adresse',

    'troncon',

    'commune',

    'nom_commune',

    'ville',

    'nom_ville',

    'province',

    'nom_province'
]);

type TechnicalPanel = Record<
    string,
    string | number | boolean | null
>;

type Snapshot = {

    key: string;

    rows: TechnicalPanel[];

    savedAt: number;
};

let databasePromise:
    Promise<IDBDatabase> | null = null;

let generation = 0;

let verifiedScope: string | null = null;

let channel: BroadcastChannel | null = null;

// Activation volontaire par appareil.
// Les donnees techniques restent des donnees
// internes a l'entreprise.

export function gdpPanelCacheEnabled(): boolean { return false; }

function openDatabase(): Promise<IDBDatabase> {

    if (typeof indexedDB === 'undefined') {

        return Promise.reject(
            new Error('IndexedDB indisponible')
        );
    }

    if (databasePromise) return databasePromise;

    databasePromise = new Promise<IDBDatabase>(
        (resolve, reject) => {

            const request = indexedDB.open(
                DB_NAME,
                DB_VERSION
            );

            request.onupgradeneeded = () => {

                const db = request.result;

                if (!db.objectStoreNames.contains(
                    STORE_NAME
                )) {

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
                    new Error('IndexedDB bloquee')
                );
            };
        }
    );

    return databasePromise;
}

function technicalRows(
    payload: any
): TechnicalPanel[] | null {

    if (payload?.success === false) return null;

    const rows = Array.isArray(payload)

        ? payload

        : Array.isArray(payload?.data)

            ? payload.data

            : Array.isArray(payload?.panneaux)

                ? payload.panneaux

                : null;

    if (!rows || rows.length > MAX_ROWS) {

        return null;
    }

    const output: TechnicalPanel[] = [];

    for (const row of rows) {

        if (!row || typeof row !== 'object') {

            continue;
        }

        const panel: TechnicalPanel = {};

        for (const field of ALLOWED_FIELDS) {

            const value = row[field];

            if (

                value === null ||

                typeof value === 'number' ||

                typeof value === 'boolean' ||

                (
                    typeof value === 'string' &&
                    value.length <= 500
                )

            ) {

                panel[field] = value;
            }
        }

        if (

            typeof panel.id_panneau === 'number' ||

            typeof panel.id_panneau === 'string'

        ) {

            output.push(panel);
        }
    }

    if (rows.length && !output.length) {

        return null;
    }

    return output;
}

async function writeSnapshot(
    snapshot: Snapshot,
    expectedGeneration: number
): Promise<void> {

    try {

        const db = await openDatabase();

        if (

            generation !== expectedGeneration ||

            !verifiedScope ||

            !gdpPanelCacheEnabled()

        ) return;

        await new Promise<void>(
            (resolve, reject) => {

                const tx = db.transaction(
                    STORE_NAME,
                    'readwrite'
                );

                tx.objectStore(STORE_NAME)
                    .put(snapshot);

                tx.oncomplete = () => resolve();

                tx.onerror = () => reject(tx.error);

                tx.onabort = () => reject(tx.error);
            }
        );

    } catch {

        // Un echec du cache ne bloque jamais GDP.
    }
}

async function clearSnapshots(): Promise<void> {

    try {

        const db = await openDatabase();

        await new Promise<void>(
            (resolve, reject) => {

                const tx = db.transaction(
                    STORE_NAME,
                    'readwrite'
                );

                tx.objectStore(STORE_NAME).clear();

                tx.oncomplete = () => resolve();

                tx.onerror = () => reject(tx.error);

                tx.onabort = () => reject(tx.error);
            }
        );

    } catch {}
}

export async function gdpClearPanelSnapshots() {

    generation++;

    verifiedScope = null;

    channel?.postMessage('clear');

    await clearSnapshots();
}

export function gdpSetPanelScope(user: {

    id?: number;

    id_user?: number;

    profil?: string;

    id_profil?: number;

    zone_travail?: string;

    niveau?: number;

} | null) {

    generation++;

    const previousScope = verifiedScope;

    const id = Number(
        user?.id_user ?? user?.id
    );

    if (

        !user ||

        !Number.isSafeInteger(id) ||

        id <= 0

    ) {

        verifiedScope = null;

        void clearSnapshots();

        return;
    }

    verifiedScope = JSON.stringify([

        id,

        user.profil || '',

        user.id_profil || 0,

        user.zone_travail || '',

        user.niveau || 0
    ]);

    if (

        previousScope &&

        previousScope !== verifiedScope

    ) {

        void clearSnapshots();
    }
}

if (typeof window !== 'undefined') {

    try {

        channel = new BroadcastChannel(
            'GDP_PANEL_CACHE_V114'
        );

        channel.onmessage = event => {

            if (event.data === 'clear') {

                generation++;

                verifiedScope = null;

                void clearSnapshots();
            }
        };

    } catch {}

    window.addEventListener(
        'storage',
        event => {

            if (

                event.key === 'user' ||

                event.key === null ||

                event.key === 'GDP_TRUSTED_DEVICE_V114'

            ) {

                generation++;

                verifiedScope = null;

                void clearSnapshots();
            }
        }
    );
}

export function gdpPanelCaptureTicket() {
    return generation;
}

export async function gdpCapturePanels(

    input: string | URL | Request,

    response: Response,

    ticket: number

): Promise<void> { return; }

export async function gdpReadPanelSnapshot(

    address: string

): Promise<Snapshot | null> { return null; }


// GDP_LOCAL_CATALOGUE_V115

export async function gdpListPanelSnapshots() { return [] as Snapshot[]; }


// GDP_PRIVATE_CACHE_SUSPENDED_V121

if (typeof window !== 'undefined') {

    try {

        localStorage.removeItem(
            'GDP_TRUSTED_DEVICE_V114'
        );

    } catch {}

    void gdpClearPanelSnapshots();
}
