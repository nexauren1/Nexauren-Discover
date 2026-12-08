/* Generated with the public Firebase Web configuration during deployment. */
importScripts(
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js"
);

const firebaseConfig = __FIREBASE_CONFIG__;
const firebaseMessagingConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.messagingSenderId &&
  firebaseConfig.appId
);

if (firebaseMessagingConfigured) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage(payload => {
    const data = payload?.data || {};
    const title = String(data.title || "Nexauren Discover").slice(0, 80);
    const body = String(data.body || "Há uma nova atualização no Discover.").slice(0, 240);
    const link = String(data.link || "/");
    let safeLink = "/";
    try {
      const parsed = new URL(link, self.location.origin);
      if (parsed.origin === self.location.origin) safeLink = parsed.pathname + parsed.search + parsed.hash;
    } catch {}

    return self.registration.showNotification(title, {
      body,
      icon: "/icons/Icon-192.png",
      badge: "/icons/Icon-192.png",
      tag: String(data.notificationId || "nexauren-discover"),
      data: { link: safeLink },
      renotify: false
    });
  });
}

self.addEventListener("notificationclick", event => {
  event.notification.close();
  let target = "/";
  try {
    const parsed = new URL(String(event.notification.data?.link || "/"), self.location.origin);
    if (parsed.origin === self.location.origin) target = parsed.href;
  } catch {}

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
