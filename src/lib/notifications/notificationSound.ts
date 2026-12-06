'use client';

export const dynamic = 'force-dynamic';

// src/lib/notifications/notificationSound.ts

/**
 * Joue un son de notification + vibration selon la priorité.
 * Fonctionne sur téléphone et PC (selon support navigateur).
 */


// GDP_NOTIFICATION_AUDIO_V1

type GdpSoundPriority =
  'low' | 'normal' | 'high' | 'urgent';

let gdpAudioContext: AudioContext | null = null;

let gdpAudioPending: GdpSoundPriority | null = null;

let gdpLastSound = 0;

function gdpGetAudioContext(): AudioContext | null {

  if (typeof window === 'undefined') return null;

  const AudioClass =
    window.AudioContext ||
    (window as any).webkitAudioContext;

  if (!AudioClass) return null;

  if (
    !gdpAudioContext ||
    gdpAudioContext.state === 'closed'
  ) {

    gdpAudioContext = new AudioClass();
  }

  return gdpAudioContext;
}

export async function unlockNotificationAudio() {

  try {

    const context = gdpGetAudioContext();

    if (!context) return false;

    if (context.state !== 'running') {

      await context.resume();
    }

    if (context.state === 'running') {

      if (gdpAudioPending) {

        const pending = gdpAudioPending;

        gdpAudioPending = null;

        gdpPlayNotificationSound(pending);
      }

      return true;
    }

    return false;

  } catch (error) {

    console.warn(
      '[GDP AUDIO] Activation impossible',
      error
    );

    return false;
  }
}

function gdpPlayNotificationSound(
  priority: GdpSoundPriority = 'normal'
) {

  try {

    const context = gdpGetAudioContext();

    if (!context) return;

    if (context.state !== 'running') {

      gdpAudioPending = priority;

      return;
    }

    const now = Date.now();

    // Eviter plusieurs sons simultanes.

    if (now - gdpLastSound < 800) return;

    gdpLastSound = now;

    const patterns: Record<
      GdpSoundPriority,
      number[]
    > = {

      low: [660, 880],

      normal: [660, 880, 1046],

      high: [880, 1100, 1320, 1100],

      urgent: [
        880, 1320, 880,
        1320, 1046, 1568
      ]
    };

    const notes = patterns[priority] ||
      patterns.normal;

    const volume =
      priority === 'urgent' ? 0.45 :
      priority === 'high' ? 0.35 :
      priority === 'low' ? 0.18 : 0.28;

    const start = context.currentTime + 0.03;

    notes.forEach((frequency, index) => {

      const oscillator =
        context.createOscillator();

      const gain =
        context.createGain();

      oscillator.type = 'sine';

      oscillator.frequency.value =
        frequency;

      oscillator.connect(gain);

      gain.connect(context.destination);

      const time = start + index * 0.19;

      gain.gain.setValueAtTime(
        0.001, time
      );

      gain.gain.linearRampToValueAtTime(
        volume, time + 0.025
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001, time + 0.24
      );

      oscillator.start(time);

      oscillator.stop(time + 0.26);

      oscillator.onended = () => {

        oscillator.disconnect();

        gain.disconnect();
      };
    });

    console.info(
      '[GDP AUDIO] Notification jouee :',
      priority
    );

  } catch (error) {

    console.warn(
      '[GDP AUDIO] Lecture impossible',
      error
    );
  }
}

export function playNotificationFeedback(
  priority: GdpSoundPriority = 'normal'
) {

  try {

    const context = gdpGetAudioContext();

    if (context?.state === 'running') {

      gdpPlayNotificationSound(priority);

    } else {

      gdpAudioPending = priority;

      void unlockNotificationAudio();
    }

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {

      if (priority === 'urgent') {

        navigator.vibrate([
          180, 100, 180, 100, 180
        ]);

      } else if (priority === 'high') {

        navigator.vibrate([
          150, 80, 150
        ]);

      } else {

        navigator.vibrate(100);
      }
    }

  } catch (error) {

    console.warn(
      '[GDP AUDIO] Feedback impossible',
      error
    );
  }
}

export async function testNotificationSound() {

  const ready =
    await unlockNotificationAudio();

  if (!ready) {

    console.warn(
      '[GDP AUDIO] Cliquez dans la page pour activer le son.'
    );

    return false;
  }

  gdpLastSound = 0;

  gdpPlayNotificationSound('high');

  return true;
}

// Activation lors de la premiere interaction.

if (typeof window !== 'undefined') {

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

  // Commande de test utilisable dans F12.

  (window as any).gdpTestNotificationSound =
    testNotificationSound;

  (window as any).gdpNotificationAudioStatus =
    () => gdpAudioContext?.state || 'inactive';
}



/**
 * Demande la permission pour les notifications navigateur.
 * À appeler au premier clic utilisateur (obligatoire).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) {
    console.warn('⚠️ Notifications navigateur non supportées');
    return false;
  }

  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;

  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

/**
 * Affiche une notification native du navigateur / OS.
 */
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

  // Auto-close après 8s
  setTimeout(() => notif.close(), 8000);
}