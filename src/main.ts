import { mountApp } from './ui/app';
import './ui/styles.css';

mountApp(document.querySelector<HTMLDivElement>('#app')!);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then(() => navigator.serviceWorker.ready)
      .then(() => window.dispatchEvent(new Event('offline-status-changed')))
      .catch(() => window.dispatchEvent(new Event('offline-status-changed')));
  });
}
