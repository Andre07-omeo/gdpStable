
'use client';

import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';

export default function GdpActivityTracker() {

    const { user } = useAuth();

    const userId = user?.id_user ?? user?.id;

    useEffect(() => {

        if (!userId) return;

        let lastInteraction = 0;
        let lastSentInteraction = 0;
        let lastSignal = 0;

        let running = false;
        let disposed = false;

        const controller = new AbortController();

        async function sendSignal() {

            if (
                disposed ||
                running ||
                document.visibilityState !== 'visible'
            ) return;

            const now = Date.now();

            const hasInteraction =
                lastInteraction > lastSentInteraction &&
                now - lastInteraction <= 15000;

            if (
                hasInteraction &&
                now - lastSignal < 5000
            ) return;

            if (
                !hasInteraction &&
                now - lastSignal < 20000
            ) return;

            const interactionTime = lastInteraction;

            running = true;

            try {

                const response = await fetch(
                    '/api/audit/presence',
                    {
                        method: 'POST',
                        credentials: 'same-origin',
                        cache: 'no-store',
                        signal: controller.signal,

                        headers: hasInteraction
                            ? {'x-gdp-interaction':'1'}
                            : {}
                    }
                );

                if (response.ok) {

                    lastSignal = Date.now();

                    if (hasInteraction) {

                        lastSentInteraction =
                            interactionTime;
                    }
                }

            } catch {

                // Ne jamais bloquer le dashboard.

            } finally {

                running = false;
            }
        }

        function registerInteraction(event: Event) {

            if (
                !event.isTrusted ||
                document.visibilityState !== 'visible'
            ) return;

            lastInteraction = Date.now();

            void sendSignal();
        }

        const events = [
            'pointerdown',
            'keydown',
            'wheel',
            'touchstart',
            'input'
        ];

        for (const event of events) {

            window.addEventListener(
                event,
                registerInteraction,
                {
                    passive:true,
                    capture:true
                }
            );
        }

        void sendSignal();

        const timer = window.setInterval(
            sendSignal,
            5000
        );

        document.addEventListener(
            'visibilitychange',
            sendSignal
        );

        return () => {

            disposed = true;

            controller.abort();

            window.clearInterval(timer);

            for (const event of events) {

                window.removeEventListener(
                    event,
                    registerInteraction,
                    true
                );
            }

            document.removeEventListener(
                'visibilitychange',
                sendSignal
            );
        };

    }, [userId]);

    return null;
}
