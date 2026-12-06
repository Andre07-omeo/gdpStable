'use client';

export type GdpVisualItem = {
  id?: string | number;
  id_notification?: string | number;
  type?: string;
  title?: string;
  titre?: string;
  message?: string;
  lien?: string | null;
};

const seen = new Map<string,number>();

function safeLink(value: unknown) {
  if (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes(String.fromCharCode(92))
  ) {
    return value;
  }

  return null;
}

export async function enableGdpNativeNotifications() {

  if (
    typeof window === 'undefined' ||
    !('Notification' in window)
  ) return false;

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission === 'denied') {
    return false;
  }

  return (
    await Notification.requestPermission()
  ) === 'granted';
}

export async function displayGdpNotification(
  item: GdpVisualItem
) {

  if (typeof window === 'undefined') return;

  const id = String(
    item.id_notification ??
    item.id ??
    Date.now()
  );

  const now = Date.now();

  for (const [key,time] of seen) {
    if (now-time > 3600000) {
      seen.delete(key);
    }
  }

  if (seen.has(id)) return;

  seen.set(id,now);

  const detail = {
    id,
    type: String(item.type || 'info'),
    title: String(
      item.title ||
      item.titre ||
      'Notification GDP'
    ).slice(0,180),

    message: String(
      item.message || 'Une nouvelle activite a ete enregistree.'
    ).slice(0,1500),

    lien: safeLink(item.lien)
  };

  // Notification visuelle interne.
  window.dispatchEvent(
    new CustomEvent(
      'gdp:visual-notification',
      {detail}
    )
  );

  // Notification native du systeme.
  if (
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) return;

  const options: NotificationOptions = {
    body: detail.message.slice(0,250),
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: 'gdp-notification-' + id,
    silent: true,
    data: {
      url: detail.lien || '/dashboard'
    }
  };

  try {

    const notification = new Notification(
      detail.title,
      options
    );

    notification.onclick = () => {
      window.focus();

      if (detail.lien) {
        window.location.assign(detail.lien);
      }

      notification.close();
    };

  } catch {

    // Android et navigateurs mobiles.
    try {

      if ('serviceWorker' in navigator) {

        const registration =
          await navigator.serviceWorker.getRegistration();

        if (registration?.active) {

          await registration.showNotification(
            detail.title,
            options
          );
        }
      }

    } catch(error) {

      console.warn(
        '[GDP NOTIFICATION] Affichage natif indisponible',
        error
      );
    }
  }
}