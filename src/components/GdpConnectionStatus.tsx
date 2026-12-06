
'use client';

import { useEffect, useState } from 'react';

export default function GdpConnectionStatus() {

    const [offline, setOffline] = useState(false);

    useEffect(() => {

        const update = () =>
            setOffline(!navigator.onLine);

        update();

        window.addEventListener('online', update);
        window.addEventListener('offline', update);

        return () => {

            window.removeEventListener(
                'online',
                update
            );

            window.removeEventListener(
                'offline',
                update
            );
        };

    }, []);

    if (!offline) return null;

    return (
        <div
            role="status"
            className="fixed bottom-0 left-0 right-0 z-[100] border-t border-amber-300 bg-amber-100 px-3 py-2 text-center text-xs font-medium text-amber-900 sm:text-sm"
        >
            Connexion indisponible.
            Les operations necessitent le serveur.
        </div>
    );
}
