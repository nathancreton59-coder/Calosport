// Calosport — service worker (application installable + notifications).
//
// Cache : « réseau d'abord ». On charge toujours la version en ligne (les mises à jour
// arrivent donc tout de suite) ; la copie en cache ne sert que si le réseau est coupé.
// Seuls les fichiers du site sont mis en cache, jamais les appels à Supabase ni à Open Food Facts.

const CACHE = "calosport-v6";
const SHELL = [
  "index.html", "calories.html", "sport.html", "progress.html", "objectifs.html", "calendar.html",
  "library.html", "social.html", "monthly-report.html", "settings.html", "login.html",
  "config.js", "auth-guard.js", "pwa.js", "nutrition-calc.js", "legal-texts.js",
  "vendor/supabase.js", "vendor/fonts.css", "calosport-icon-192.png", "manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  // cache: "no-cache" : on redemande toujours au site si le fichier a changé (sinon le navigateur
  // peut servir une ancienne feuille de style avec une nouvelle page)
  const fresh = req.mode === "navigate"
    ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" })
    : fetch(req, { cache: "no-cache" });
  event.respondWith(
    fresh
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});

// ---------- notifications ----------
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(data.title || "Calosport", {
      body: data.body || "",
      icon: "calosport-icon-192.png",
      badge: "calosport-badge-96.png", // forme blanche sur fond transparent (barre d'état Android)
      tag: data.tag || "calosport",
      data: { url: data.url || "index.html" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data && event.notification.data.url || "index.html", self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) { w.navigate(url); return w.focus(); }
      }
      return self.clients.openWindow(url);
    })
  );
});
