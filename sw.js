const CACHE_NAME = 'ubat-pwa-v3';

const APP_FILES = [
    './',
    './index.html',
    './manifest.json',
    './css/style.css',
    './js/app.js',
    './icons/icon-192.png',
    './icons/icon-512.png'
];

// INSTALL
self.addEventListener('install', event => {
    console.log('[PWA] Service Worker V3 installing...');

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_FILES))
            .then(() => self.skipWaiting())
    );
});

// ACTIVATE
self.addEventListener('activate', event => {
    console.log('[PWA] Service Worker V3 activated');

    event.waitUntil(
        caches.keys()
            .then(cacheNames => {
                return Promise.all(
                    cacheNames
                        .filter(name => name !== CACHE_NAME)
                        .map(name => caches.delete(name))
                );
            })
            .then(() => self.clients.claim())
    );
});


// FETCH - OFFLINE SUPPORT
self.addEventListener('fetch', event => {

    if (event.request.method !== 'GET') return;

    // Abaikan permintaan bukan HTTP/HTTPS
    const requestURL = new URL(event.request.url);

    if (
        requestURL.protocol !== 'http:' &&
        requestURL.protocol !== 'https:'
    ) {
        return;
    }

    // Abaikan permintaan daripada domain luar
    if (requestURL.origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        (async () => {

            const cachedResponse = await caches.match(
                event.request
            );

            if (cachedResponse) {
                return cachedResponse;
            }

            try {

                const networkResponse = await fetch(
                    event.request
                );

                if (
                    networkResponse &&
                    networkResponse.status === 200 &&
                    networkResponse.type === 'basic'
                ) {

                    const responseClone =
                        networkResponse.clone();

                    const cache = await caches.open(
                        CACHE_NAME
                    );

                    await cache.put(
                        event.request,
                        responseClone
                    );

                }

                return networkResponse;

            } catch (error) {

    // Fallback hanya untuk permintaan halaman
    if (event.request.mode === 'navigate') {
        return caches.match('./index.html');
    }

    return Response.error();

}

        })()
    );

});



 // RECEIVE MESSAGE FROM INDEX.HTML
self.addEventListener('message', event => {
    if (!event.data || event.data.type !== 'MEDICINE_NOTIFICATION') {
        return;
    }

    const data = event.data;
    event.waitUntil(
        self.registration.showNotification(
            data.title || 'Peringatan Ubat',
            {
                body: data.body || 'Masa untuk mengambil ubat.',
                icon: './icons/icon-192.png',
                badge: './icons/icon-192.png',
                tag: data.tag || 'medicine-reminder',
                renotify: true,
                vibrate: [300, 150, 300, 150, 500],
                requireInteraction: true,
                data: {
                    url: './',
                    medicineId: data.medicineId || null,
                    scheduledTime: data.scheduledTime || null
                },
                actions: [
                    {
                        action: 'taken',
                        title: '✓ Sudah Diambil'
                    },
                    {
                        action: 'open',
                        title: 'Buka Aplikasi'
                    }
                ]
            }
        )
    );
});

// NOTIFICATION CLICK

self.addEventListener('notificationclick', event => {

    event.notification.close();

    const notificationData = event.notification.data || {};
    const targetUrl = notificationData.url || './';

    event.waitUntil(

        clients.matchAll({
            type: 'window',
            includeUncontrolled: true
        })

        .then(clientList => {

            for (const client of clientList) {

                if ('focus' in client) {


    client.postMessage({
        type: 'MEDICINE_NOTIFICATION_CLICK',
        medicineId: notificationData.medicineId || null,
        scheduledTime: notificationData.scheduledTime || null,
        action: event.action
    });

    return client.focus();
}
            }

            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }

        })
    );
});
