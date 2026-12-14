// Calosport — service worker (application installable + notifications).
//
// Cache : « réseau d'abord ». On charge toujours la version en ligne (les mises à jour
// arrivent donc tout de suite) ; la copie en cache ne sert que si le réseau est coupé.
// Seuls les fichiers du site sont mis en cache, jamais les appels à Supabase ni à Open Food Facts.

const CACHE = "calosport-v9";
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

// Minuteur de repos de la page Sport : quand la page passe en arrière-plan pendant un repos, elle demande
// une notification à l'heure de fin. Le navigateur peut arrêter le service worker au bout de quelques minutes :
// pour un repos normal (≤ 5 min) c'est suffisant. « rest-cancel » annule (repos passé, page revenue).
let restTimer = null, restDone = null;
self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "rest-cancel" || msg.type === "rest-timer") {
    if (restTimer) clearTimeout(restTimer);
    restTimer = null;
    if (restDone) { restDone(); restDone = null; }
  }
  if (msg.type !== "rest-timer") return;
  const delay = Math.max(0, Math.min((msg.at || 0) - Date.now(), 10 * 60 * 1000));
  event.waitUntil(new Promise((resolve) => {
    restDone = resolve;
    restTimer = setTimeout(() => {
      restTimer = null; restDone = null;
      self.registration.showNotification(String(msg.title || "Repos terminé"), {
        body: String(msg.body || ""),
        icon: "calosport-icon-192.png",
        badge: "calosport-badge-96.png",
        tag: "calosport-rest",
        renotify: true,
        vibrate: [250, 120, 250, 120, 400],
        data: { url: "sport.html" },
      }).then(resolve, resolve);
    }, delay);
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data && event.notification.data.url || "index.html", self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      // Repos terminé : on revient simplement sur la page (la recharger couperait la séance en cours)
      if (event.notification.tag === "calosport-rest") {
        const w = wins.find((c) => c.url.includes("sport.html")) || wins[0];
        if (w && "focus" in w) return w.focus();
      }
      for (const w of wins) {
        if ("focus" in w) { w.navigate(url); return w.focus(); }
      }
      return self.clients.openWindow(url);
    })
  );
});
