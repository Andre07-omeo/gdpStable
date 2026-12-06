'use client';

export const dynamic = 'force-dynamic';

// src/lib/notifications/notificationSound.ts


export {
  playNotificationFeedback
} from '@/lib/notifications/notificationSound';


export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;

  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

export function showBrowserNotification(
  title: string,
  body: string,
  options?: {
    icon?: string;
    tag?: string;
    onClick?: () => void;
  }
) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const notif = new Notification(title, {
    body,
    icon: options?.icon || '/favicon.ico',
    tag: options?.tag,
    badge: '/favicon.ico',
  });

  notif.onclick = () => {
    window.focus();
    options?.onClick?.();
    notif.close();
  };

  setTimeout(() => notif.close(), 8000);
}