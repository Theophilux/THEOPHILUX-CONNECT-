import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Bridge path-based deep links (e.g. /home, /profile/123) into HashRouter so
// browser refreshes never hit a missing page on static/Cloud Run hosting.
if (typeof window !== 'undefined') {
  const { pathname, search, hash } = window.location;
  const isAuthHashCallback =
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    hash.includes('type=recovery');

  if (!isAuthHashCallback && pathname && pathname !== '/' && (!hash || !hash.startsWith('#/'))) {
    window.history.replaceState(null, '', `/#${pathname}${search}`);
  }

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          const notifyUpdate = (worker: ServiceWorker | null) => {
            if (!worker) return;
            window.dispatchEvent(new CustomEvent('tc:sw-update', { detail: { worker } }));
          };

          if (registration.waiting) {
            notifyUpdate(registration.waiting);
          }

          registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                notifyUpdate(installing);
              }
            });
          });
        })
        .catch(() => {});

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
