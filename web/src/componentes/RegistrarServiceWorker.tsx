'use client';

/**
 * Registra el service worker, que es lo que hace que la app abra sin internet.
 *
 * Sin esto, abrir el ícono del escritorio en medio del mar muestra la pantalla de
 * "no se puede acceder a este sitio": el navegador va a buscar los archivos al
 * servidor y no hay servidor. Con esto, los archivos ya están guardados en la
 * compu y la app abre igual que cualquier programa instalado.
 */

import { useEffect } from 'react';

export default function RegistrarServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Que no se registre no rompe nada: la app sigue andando con internet.
      // Lo que se pierde es poder abrirla sin señal, y eso ya se ve solo.
    });
  }, []);
  return null;
}
