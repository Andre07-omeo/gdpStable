
'use client';
import { displayGdpNotification } from '@/lib/notifications/gdpVisualNotification';

// GDP_GLOBAL_NOTIFICATION_SOUND_V2

import { useEffect } from 'react';

import { usePathname } from 'next/navigation';

import {
  playNotificationFeedback,
  unlockNotificationAudio,
  testNotificationSound
} from '@/lib/notifications/notificationSound';

type NotificationItem = {
  id?: number | string;
  id_notification?: number | string;
  type?: string;
  priority?: string;
  est_lu?: boolean | number | string;
  is_read?: boolean | number | string;
  read?: boolean | number | string;
};

function extractNotifications(
  value: any
): NotificationItem[] | null {

  if (Array.isArray(value)) {
    return value;
  }

  if (!value || typeof value !== 'object') {
    return null;
  }

  if (value.success === false) return null;

  for (const key of [
    'notifications',
    'data',
    'items',
    'results'
  ]) {

    if (value[key] !== undefined) {

      const result =
        extractNotifications(value[key]);

      if (result !== null) return result;
    }
  }

  return null;
}

function getId(
  item: NotificationItem
): number {

  return Number(
    item.id_notification ?? item.id ?? 0
  );
}

function isUnread(
  item: NotificationItem
): boolean {

  const read =
    (item as any).isRead ?? item.est_lu ??
    item.is_read ??
    item.read ??
    false;

  return ![
    true, 1, '1', 'true'
  ].includes(read);
}

export default function GdpGlobalNotificationSound() {

  const pathname = usePathname();

  const active =
    pathname.startsWith('/dashboard');

  useEffect(() => {

    if (!active) return;

    let disposed = false;
    let loading = false;
    let initialized = false;

    let lastId = 0;

    let checks = 0;

    let lastStatus = 'initialisation';

    let lastError = '';

    let lastReceived = 0;

    const controller = new AbortController();

    async function checkNotifications() {

      if (disposed || loading) return;

      loading = true;

      try {

        const response = await fetch(
          '/api/commercials/notifications',
          {
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal
          }
        );

        if (disposed) return;

        lastStatus = 'HTTP ' + response.status;

        if (
          response.status === 401 ||
          response.status === 403
        ) {

          initialized = false;
          lastId = 0;

          return;
        }

        if (!response.ok) {
          throw new Error(
            'HTTP ' + response.status
          );
        }

        const json = await response.json();

        if (disposed) return;

        const notifications =
          extractNotifications(json);

        if (notifications === null) {

          throw new Error(
            'Format API non reconnu'
          );
        }

        const valid = notifications.filter(
          item =>
            Number.isSafeInteger(getId(item)) &&
            getId(item) > 0
        );

        const highest = valid.reduce(
          (max, item) =>
            Math.max(max, getId(item)),
          0
        );

        checks++;

        lastError = '';

        if (!initialized) {

          lastId = highest;

          initialized = true;

          console.info(
            '[GDP NOTIF] Surveillance active',
            'Dernier ID :',
            lastId
          );

          return;
        }

        const fresh = valid.filter(
          item =>
            getId(item) > lastId &&
            isUnread(item)
        );

        // GDP_VISUAL_NOTIFICATION_V81

        for (const item of fresh) {

          void displayGdpNotification(item);

        }


        lastId = Math.max(
          lastId,
          highest
        );

        if (fresh.length > 0) {

          lastReceived = Date.now();

          const urgent = fresh.some(
            item =>
              item.priority === 'urgent'
          );

          const important = fresh.some(
            item =>
              item.priority === 'high' ||
              /reservation|validation|annulation/i.test(
                item.type || ''
              )
          );

          console.info(
            '[GDP NOTIF] Nouvelles notifications :',
            fresh.length
          );

          playNotificationFeedback(
            urgent ? 'urgent' :
            important ? 'high' :
            'normal'
          );
        }

      } catch (error: any) {

        if (!disposed) {

          lastError =
            error.message || 'Erreur reseau';

          console.warn(
            '[GDP NOTIF]',
            lastError
          );
        }

      } finally {

        loading = false;
      }
    }

    const activate = () => {

      void unlockNotificationAudio();
    };

    window.addEventListener(
      'pointerdown',
      activate,
      { passive: true }
    );

    window.addEventListener(
      'keydown',
      activate
    );

    window.addEventListener(
      'focus',
      checkNotifications
    );

    window.addEventListener(
      'online',
      checkNotifications
    );

    document.addEventListener(
      'visibilitychange',
      checkNotifications
    );

    const timer = window.setInterval(
      checkNotifications,
      5000
    );

    (window as any).gdpNotificationMonitor = () => ({

      actif: !disposed,

      verification: '5 secondes',

      initialized,

      checks,

      lastId,

      lastStatus,

      lastError,

      lastReceived: lastReceived
        ? new Date(lastReceived).toISOString()
        : null

    });

    (window as any).gdpTestGlobalSound =
      testNotificationSound;

    void checkNotifications();

    return () => {

      disposed = true;

      controller.abort();

      window.clearInterval(timer);

      window.removeEventListener(
        'pointerdown',
        activate
      );

      window.removeEventListener(
        'keydown',
        activate
      );

      window.removeEventListener(
        'focus',
        checkNotifications
      );

      window.removeEventListener(
        'online',
        checkNotifications
      );

      document.removeEventListener(
        'visibilitychange',
        checkNotifications
      );

      delete (window as any).gdpNotificationMonitor;

      delete (window as any).gdpTestGlobalSound;
    };

  }, [active]);

  return null;
}
