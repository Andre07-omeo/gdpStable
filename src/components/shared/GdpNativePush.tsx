'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

// GDP_PUSH_CLIENT_V3

const pendingSubscriptions =
    new Map<string, Promise<void>>();

function wait(milliseconds: number) {

    return new Promise<void>(
        resolve => setTimeout(resolve, milliseconds)
    );
}

async function fetchWithRetry(
    url: string,
    options: RequestInit
): Promise<Response> {

    for (let attempt = 0; attempt < 4; attempt++) {

        try {

            const response = await fetch(url, {
                ...options,
                signal: AbortSignal.timeout(15000)
            });

            if (
                response.ok ||
                ![408, 429, 500, 502, 503, 504]
                    .includes(response.status) ||
                attempt === 3
            ) {

                return response;
            }

            await response.body?.cancel().catch(() => {});

        } catch (error) {

            if (attempt === 3) {
                throw error;
            }
        }

        await wait(500 * Math.pow(2, attempt));
    }

    throw new Error('Serveur Push indisponible.');
}

function decodeKey(value: string): Uint8Array<ArrayBuffer> {

  const padded =
    value + '='.repeat((4 - value.length % 4) % 4);

  const raw = atob(
    padded.replace(/-/g, '+').replace(/_/g, '/')
  );

  const bytes = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }

  return bytes;
}

export default function GdpNativePush() {

  const { user } = useAuth();

  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const userId = user?.id;

  async function subscribe(askPermission: boolean) {

    if (!userId) return;

    if (
        !window.isSecureContext ||
        !('Notification' in window) ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window)
    ) {

        throw new Error(
            'Notifications non disponibles sur cet appareil.'
        );
    }

    const key = String(userId);

    // La permission doit etre demandee
    // depuis une action volontaire de l'utilisateur.

    if (
        askPermission &&
        Notification.permission !== 'granted'
    ) {

        const permission =
            await Notification.requestPermission();

        if (permission !== 'granted') {

            throw new Error(
                'Autorisez les notifications dans votre navigateur.'
            );
        }
    }

    let pending = pendingSubscriptions.get(key);

    if (!pending) {

        const operation = async () => {

            await subscribeDevice(false);
        };

        const locks = navigator.locks;

        const task: Promise<void> = (async () => {

            if (locks && typeof locks.request === 'function') {

                await locks.request(
                    'gdp-native-push-subscription',
                    async () => {
                        await operation();
                    }
                );

            } else {

                await operation();
            }

        })().finally(() => {

            pendingSubscriptions.delete(key);

        });

        pendingSubscriptions.set(key, task);

        pending = task;
    }

    await pending;

    setVisible(false);
    setMessage('');
  }

  async function subscribeDevice(askPermission: boolean) {

    if (
      !window.isSecureContext ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      throw new Error(
        'Utilisez HTTPS ou installez GDP sur votre appareil.'
      );
    }

    const permission = askPermission
      ? await Notification.requestPermission()
      : Notification.permission;

    if (permission !== 'granted') {
      throw new Error(
        'Autorisez les notifications dans votre navigateur.'
      );
    }

    const response = await fetchWithRetry('/api/push/subscribe', {
      cache: 'no-store',
      credentials: 'same-origin'
    });

    if (!response.ok) {
      throw new Error('Session ou configuration indisponible.');
    }

    const config = await response.json();

    if (!config.publicKey) {
      throw new Error('Cle publique VAPID manquante.');
    }

    const registration = await Promise.race([

      navigator.serviceWorker.ready,

      wait(20000).then(() => {

        throw new Error(
          'Service Worker indisponible. Actualisez GDP.'
        );
      })

    ]);

    let subscription =
      await registration.pushManager.getSubscription();

    if (!subscription) {

      try {

        subscription =
          await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeKey(config.publicKey)
          });

      } catch (error) {

        subscription =
          await registration.pushManager.getSubscription();

        if (!subscription) {
          throw error;
        }
      }
    }

    const saved = await fetchWithRetry('/api/push/subscribe', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(subscription.toJSON())
    });

    if (!saved.ok) {

      const result = await saved.json();

      throw new Error(
        result.error || 'Enregistrement impossible.'
      );
    }

  }

  useEffect(() => {

    if (!userId) {
      setVisible(false);
      return;
    }

    if (
      !('Notification' in window) ||
      !('PushManager' in window)
    ) return;

    setVisible(true);

    let disposed = false;

    const synchronize = () => {

      if (
        disposed ||
        !navigator.onLine ||
        Notification.permission !== 'granted'
      ) return;

      subscribe(false).catch(error => {

        if (disposed) return;

        setMessage(String(error.message));
        setVisible(true);
      });
    };

    synchronize();

    window.addEventListener(
      'online',
      synchronize
    );

    return () => {

      disposed = true;

      window.removeEventListener(
        'online',
        synchronize
      );
    };

  }, [userId]);

  if (!userId || !visible) return null;

  
    // GDP_PUSH_PERMISSION_PERSIST_V1

    // Ne pas redemander une autorisation deja accordee.
    // La souscription et sa verification restent actives.

    if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
    ) {
        return null;
    }

return (
    <div
      className="fixed bottom-3 right-3 left-3 sm:left-auto sm:max-w-sm z-[9999] bg-white border border-blue-200 rounded-xl shadow-xl p-3"
    >
      <div className="font-bold text-sm text-blue-800">
        Notifications GDP
      </div>

      <p className="mt-1 text-xs text-slate-600">
        Recevez les nouvelles reservations et les
        modifications meme en arriere-plan.
      </p>

      {message && (
        <p className="mt-2 text-xs text-red-600">
          {message}
        </p>
      )}

      <div className="flex gap-2 mt-3">

        <button
          type="button"
          disabled={busy}
          onClick={async () => {

            setBusy(true);

            try {
              await subscribe(true);
            } catch (error: any) {
              setMessage(error.message);
            } finally {
              setBusy(false);
            }
          }}
          className="flex-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          {busy ? 'Activation...' : 'Activer les notifications'}
        </button>

        <button
          type="button"
          onClick={() => setVisible(false)}
          className="rounded-lg px-3 py-2 text-xs text-slate-600"
        >
          Plus tard
        </button>

      </div>
    </div>
  );
}