
'use client';

import { useEffect } from 'react';

// GDP_V12_SYNC

export function useGdpReconnect(
    refresh: () => unknown
) {

    useEffect(() => {

        let disposed = false;
        let running = false;
        let pending = false;

        let timer:
            ReturnType<typeof setTimeout> |
            undefined;

        async function execute() {

            if (
                disposed ||
                running ||
                !navigator.onLine ||
                document.visibilityState !== 'visible'
            ) return;

            pending = false;
            running = true;

            try {

                await refresh();

            } catch {

                // Gestion des erreurs conservee
                // dans chaque composant.

            } finally {

                running = false;

                if (pending && !disposed) {

                    schedule();
                }
            }
        }

        function schedule() {

            if (disposed) return;

            pending = true;

            if (timer) clearTimeout(timer);

            timer = setTimeout(
                () => void execute(),
                1000
            );
        }

        function onVisibility() {

            if (
                pending &&
                document.visibilityState === 'visible'
            ) {

                schedule();
            }
        }

        window.addEventListener(
            'online',
            schedule
        );

        document.addEventListener(
            'visibilitychange',
            onVisibility
        );

        return () => {

            disposed = true;

            if (timer) clearTimeout(timer);

            window.removeEventListener(
                'online',
                schedule
            );

            document.removeEventListener(
                'visibilitychange',
                onVisibility
            );
        };

    }, [refresh]);
}
