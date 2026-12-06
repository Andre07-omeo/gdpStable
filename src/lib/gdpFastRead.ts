
'use client';
import { gdpCapturePanels, gdpPanelCaptureTicket } from '@/lib/gdpPanelSnapshots';


// GDP_FAST_READ_V1121

const allowed = new Set([

    '/api/panneaux',

    '/api/commercials/panneaux',

    '/api/commercials/catalogue-photos',

    '/api/map-panneaux',

    '/api/admin/stats',

    '/api/comptable/stats'
]);

type PendingRead = {

    promise: Promise<Response>;

    controller: AbortController;
};

const pending = new Map<
    string,
    PendingRead
>();

let generation = 0;
let sessionChanging = false;

let channel: BroadcastChannel | null = null;

function resetReads() {

    generation++;

    for (const entry of pending.values()) {

        entry.controller.abort();
    }

    pending.clear();
}

if (typeof window !== 'undefined') {

    window.addEventListener(
        'storage',
        resetReads
    );

    window.addEventListener(
        'pagehide',
        resetReads
    );

    try {

        channel = new BroadcastChannel(
            'GDP_FAST_READ_V1121'
        );

        channel.onmessage = () => resetReads();

    } catch {}
}

export function gdpBeginSessionChange() {

    sessionChanging = true;

    resetReads();

    channel?.postMessage('reset');
}

export function gdpEndSessionChange() {

    resetReads();

    sessionChanging = false;

    channel?.postMessage('reset');
}

export async function gdpFastRead(

    input: string | URL | Request,

    init?: RequestInit

): Promise<Response> {

    if (typeof window === 'undefined') {

        return fetch(input, init);
    }

    if (

        input instanceof Request ||

        init?.signal ||

        init?.headers ||

        init?.body ||

        init?.cache === 'no-store' ||

        init?.cache === 'reload' ||

        init?.credentials === 'omit'

    ) {

        return fetch(input, init);
    }

    const url = new URL(

        String(input),

        window.location.origin
    );

    const method = String(

        init?.method || 'GET'

    ).toUpperCase();

    if (

        method !== 'GET' ||

        url.origin !== window.location.origin ||

        !allowed.has(url.pathname)

    ) {

        return fetch(input, init);
    }

    if (sessionChanging) {

        throw new DOMException(
            'Session en cours de modification',
            'AbortError'
        );
    }

    const currentGeneration = generation;

    const key = JSON.stringify([

        generation,

        url.pathname,

        url.search,

        init?.credentials || 'same-origin',

        init?.mode || '',

        init?.redirect || '',

        init?.cache || '',

        init?.referrer || '',

        init?.referrerPolicy || '',

        init?.integrity || '',

        init?.keepalive || false
    ]);

    function assertSession() {

        if (

            currentGeneration !== generation ||

            sessionChanging

        ) {

            throw new DOMException(

                'Session modifiee',

                'AbortError'
            );
        }
    }

    const existing = pending.get(key);

    if (existing) {

        console.debug(

            '[GDP FAST READ] SHARED',

            url.pathname
        );

        const response = await existing.promise;

        assertSession();

        return response.clone();
    }

    const controller = new AbortController();

    const captureTicket = gdpPanelCaptureTicket();

    const promise = fetch(input, {

        ...init,

        signal: controller.signal,

        cache: 'no-store'

    }).then(response => {

        if (currentGeneration === generation) {

            void gdpCapturePanels(input, response, captureTicket);
        }

        return response;
    });

    const entry = {

        promise,

        controller
    };

    pending.set(key, entry);

    try {

        const response = await promise;

        assertSession();

        return response.clone();

    } finally {

        if (pending.get(key) === entry) {

            pending.delete(key);
        }
    }
}
