self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Activitats i Trobades',
    body: 'Hi ha hagut una novetat a l’aplicació.',
    url: '/',
    badgeCount: 1
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch (_) {
    try {
      const txt = event.data && event.data.text();
      if (txt) payload.body = txt;
    } catch (_) {}
  }

  event.waitUntil(
    (async () => {
      if (self.registration && 'setAppBadge' in self.registration && typeof payload.badgeCount === 'number') {
        try {
          if (payload.badgeCount > 0) {
            await self.registration.setAppBadge(payload.badgeCount);
          } else {
            await self.registration.clearAppBadge();
          }
        } catch (_) {}
      }
      await self.registration.showNotification(payload.title || 'Activitats i Trobades', {
        body: payload.body || '',
        icon: '/icon.svg',
        badge: '/icon.svg',
        data: { url: payload.url || '/' }
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
