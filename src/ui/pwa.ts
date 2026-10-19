// Registers the service worker (production builds only) and offers updates without interrupting play.

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  // the new version took over after the player accepted the update: reload into it
  // (not on the very first install, when the worker simply claims the open page)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        const offer = () => {
          if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(() => reg.waiting?.postMessage('skip-waiting'));
        };
        offer();
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed') offer();
          });
        });
      })
      .catch(() => {
        /* offline support is optional: the app still works without it */
      });
  });
}

export function showUpdateBanner(apply: () => void): void {
  if (document.querySelector('.update-banner')) return;
  const banner = document.createElement('div');
  banner.className = 'update-banner';
  banner.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = 'A new version is available.';
  const button = document.createElement('button');
  button.className = 'btn';
  button.textContent = 'Reload';
  button.addEventListener('click', () => {
    button.disabled = true;
    apply();
  });
  const later = document.createElement('button');
  later.className = 'btn';
  later.textContent = 'Later';
  later.addEventListener('click', () => banner.remove());
  banner.append(text, button, later);
  document.body.append(banner);
}
