
'use client';

import React, { useEffect } from 'react';

export default function OfficialInvoiceLayout({
  children
}: {
  children: React.ReactNode
}) {

  useEffect(() => {

    const key = 'gdp_official_autoprint';

    let pending: any;

    try {

      pending = JSON.parse(
        sessionStorage.getItem(key) || 'null'
      );

    } catch {
      return;
    }

    if (!pending) return;

    if (
      Date.now() - Number(pending.createdAt) >
      120000
    ) {

      sessionStorage.removeItem(key);
      return;
    }

    let timer: number | undefined;

    const attempt = () => {

      if (!sessionStorage.getItem(key)) return;

      const button =
        document.querySelector<HTMLButtonElement>(
          'button.btn-save-mode'
        );

      const sheet =
        document.querySelector('.sheet');

      if (!button || button.disabled || !sheet) {
        return;
      }

      if (
        !button.textContent?.includes(
          'Enregistrer & Imprimer'
        )
      ) {
        return;
      }

      if (sheet.textContent?.includes('Chargement...')) {
        return;
      }

      sessionStorage.removeItem(key);

      if (timer !== undefined) {
        window.clearInterval(timer);
      }

      observer.disconnect();

      // Utiliser exclusivement le bouton et la
      // logique d'impression deja presents.
      button.click();
    };

    const observer = new MutationObserver(attempt);

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true
    });

    timer = window.setInterval(attempt, 300);

    const timeout = window.setTimeout(() => {

      sessionStorage.removeItem(key);
      observer.disconnect();

      if (timer !== undefined) {
        window.clearInterval(timer);
      }

    }, 20000);

    attempt();

    return () => {

      observer.disconnect();
      window.clearTimeout(timeout);

      if (timer !== undefined) {
        window.clearInterval(timer);
      }
    };

  }, []);

  return <>{children}</>;
}
