
'use client';

// GDP_SESSION_READ_V113

let generation = 0;

let pending: {
    promise: Promise<Response>;
    controller: AbortController;
} | null = null;

let channel: BroadcastChannel | null = null;

function invalidate() {

    generation++;

    pending?.controller.abort();

    pending = null;
}

if (typeof window !== 'undefined') {

    window.addEventListener('pagehide', invalidate);

    window.addEventListener('storage', event => {
        if (event.key === 'user' || event.key === null) {
            invalidate();
        }
    });

    try {

        channel = new BroadcastChannel(
            'GDP_SESSION_READ_V113'
        );

        channel.onmessage = invalidate;

    } catch {}
}

export function gdpInvalidateSessionRead() {

    invalidate();

    channel?.postMessage('invalidate');
}

export async function gdpReadSession(
    force = false
): Promise<Response> {

    if (force) invalidate();

    const currentGeneration = generation;

    if (pending) {

        const response = await pending.promise;

        if (generation !== currentGeneration) {

            throw new DOMException(
                'Session modifiee',
                'AbortError'
            );
        }

        return response.clone();
    }

    const controller = new AbortController();

    const promise = fetch('/api/auth/me', {

        credentials: 'include',

        cache: 'no-store',

        signal: controller.signal

    });

    const entry = { promise, controller };

    pending = entry;

    try {

        const response = await promise;

        if (generation !== currentGeneration) {

            throw new DOMException(
                'Session modifiee',
                'AbortError'
            );
        }

        return response.clone();

    } finally {

        if (pending === entry) {
            pending = null;
        }
    }
}
