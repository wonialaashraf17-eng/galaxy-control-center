self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; }
    catch { data = { body: event.data ? event.data.text() : "" }; }
    await self.registration.showNotification(data.title || "Galaxy alert", {
      body: data.body || "Galaxy has detected an operational issue.",
      icon: "/public/assets/galaxy-icon-192.png",
      badge: "/public/assets/galaxy-badge-96.png",
      tag: data.tag || "galaxy-operational-alert",
      renotify: false,
      data: { url: data.url || "/dashboard.html#monitoring" },
      requireInteraction: data.severity === "critical"
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(event.notification.data?.url || "/dashboard.html#monitoring", self.location.origin);
    if (target.origin !== self.location.origin) return;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
