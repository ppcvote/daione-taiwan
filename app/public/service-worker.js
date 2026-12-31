/* Kill-switch for any older install that registered /service-worker.js.
   Current builds register /sw.js. This worker claims the page, drops itself,
   and reloads so the page can install the current worker. It does not open
   IndexedDB or delete offline packs. */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    await self.registration.unregister();
    await Promise.all(windows.map((client) => client.navigate(client.url)));
  })());
});
