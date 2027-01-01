// Calosport — service worker (application installable + notifications).
//
// Cache : « copie d'abord », pages comprises, pour que l'appli s'ouvre sans attendre le réseau. À chaque ouverture, la page est
// relue en arrière-plan : si elle a changé, toutes les pages et leurs nouveaux fichiers sont repris, et la mise à jour
// apparaît à l'écran suivant. Copie de plus de 7 jours ou absente : « réseau d'abord », comme avant.
// Seuls les fichiers du site sont mis en cache ici. Les données Supabase sont gardées à part par offline.js
// (IndexedDB, effacées à la déconnexion) ; jamais Open Food Facts.

const CACHE = "calosport-v16-rapide";
// Pages ouvrables sans réseau (mode hors ligne à la salle). À l'installation, chaque page est lue et
// tous les fichiers du site qu'elle charge (scripts, styles, polices, images) sont aussi mis en cache :
// un nouveau fichier .js ajouté à une page est donc pris en compte sans toucher à cette liste.
const PAGES = [
  "index.html", "calories.html", "sport.html", "recettes.html", "progress.html", "objectifs.html", "calendar.html",
  "library.html", "social.html", "monthly-report.html", "settings.html", "login.html", "mot-de-passe.html", "consent.html",
  "onboarding.html", "plus.html", "legal.html", "aide.html", "bienvenue.html",
];
const SHELL = [
  "./", ...PAGES, "offline.js", "config.js", "auth-guard.js", "pwa.js", "nutrition-calc.js", "legal-texts.js",
  "vendor/supabase.js", "vendor/fonts.css", "vendor/html5-qrcode.min.js", "calosport-icon-192.png", "calosport-icon-192.png?v=4", "calosport-badge-96.png?v=4", "manifest.webmanifest",
];
const NAV_TIMEOUT_MS = 6000; // réseau trop lent à la salle : on affiche la copie au bout de 6 s

// Fichiers du site chargés par une page (même nom, avec ?v=)
const pageAssets = (html) => [...html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|png|svg|webmanifest)(?:\?[^"]*)?)"/g)].map((m) => m[1]);

async function precache(){
  const c = await caches.open(CACHE);
  await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
  // Fichiers chargés par chaque page (même nom, avec ?v= : la recherche ignore ce paramètre)
  const assets = new Set();
  for (const p of PAGES){
    try {
      const res = await c.match(p);
      if (!res) continue;
      const html = await res.text();
      for (const a of pageAssets(html)) assets.add(a);
    } catch (e) {}
  }
  try {
    const fres = await c.match("vendor/fonts.css");
    if (fres) for (const m of (await fres.text()).matchAll(/url\(([^)]+\.woff2)\)/g)) assets.add("vendor/" + m[1].replace(/^["']|["']$/g, ""));
  } catch (e) {}
  await Promise.all([...assets].map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Une page est rangée sans ses paramètres (?tab=…) : une seule copie, toujours la dernière.
const pageKey = (url) => { const u = new URL(url); u.search = ""; u.hash = ""; return u.href; };
// Copie d'un fichier : d'abord la version exacte demandée par la page (?v=…), sinon la plus récente.
// (match + ignoreSearch rend la plus ANCIENNE : page récente avec un vieux style, vu hors ligne le 21 déc. 2026)
async function findCopy(req){
  const c = await caches.open(CACHE);
  if (req.mode === "navigate") return c.match(pageKey(req.url));
  const exact = await c.match(req);
  if (exact) return exact;
  const all = await c.matchAll(req, { ignoreSearch: true });
  return all[all.length - 1];
}
async function fromCache(req){
  return (await findCopy(req))
    || (req.mode === "navigate" ? (await (await caches.open(CACHE)).match("index.html")) : undefined)
    || Response.error();
}

const RECHECK_MS = 3600000;
// cache: "no-cache" : on redemande au site si le fichier a changé (sinon le navigateur
// peut servir une ancienne feuille de style avec une nouvelle page)
// redirect: "manual" : si le site change d'adresse, c'est le navigateur qui suit la redirection
// (une page déjà redirigée, rendue d'ici, est refusée par le navigateur : appli installée bloquée)
function fetchFresh(event){
  const req = event.request;
  return (req.mode === "navigate"
    ? fetch(req.url, { cache: "no-cache", credentials: "same-origin", redirect: "manual" })
    : fetch(req, { cache: "no-cache" })
  ).then((res) => {
    if (res.ok){ const copy = res.clone(); event.waitUntil(caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? pageKey(req.url) : req, copy)).catch(() => {})); }
    return res;
  });
}
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  // Fichier numéroté (?v=…) déjà en copie : servi tout de suite, sans attendre le réseau. Un nouveau contenu a toujours
  // un nouveau numéro ; la copie est quand même vérifiée en arrière-plan, une fois par heure au plus.
  const asset = new URL(req.url);   // vendor/ (bibliothèques, polices) : ne change presque jamais, même règle
  if (req.mode !== "navigate" && (asset.searchParams.has("v") || asset.pathname.includes("/vendor/"))){
    event.respondWith(caches.open(CACHE).then((c) => c.match(req)).catch(() => null).then((hit) => {
      if (!hit) return fetchFresh(event).catch(() => fromCache(req));
      if (!(Date.now() - Date.parse(hit.headers.get("date")) < RECHECK_MS)) event.waitUntil(fetchFresh(event).catch(() => {}));
      return hit;
    }));
    return;
  }
  if (req.mode !== "navigate"){
    event.respondWith(fetchFresh(event).catch(() => fromCache(req)));
    return;
  }
  event.respondWith(findCopy(req).catch(() => null).then((copy) => {
    if (!copy || !(Date.now() - Date.parse(copy.headers.get("date")) < PAGE_MAX_MS)) return networkPage(event);
    event.waitUntil(refreshPage(event, copy.clone()).catch(() => {}));
    return copy;
  }));
});

const PAGE_MAX_MS = 7 * 24 * 3600000;
const freshPage = (url) => fetch(url, { cache: "no-cache", credentials: "same-origin", redirect: "manual" });
// Page affichée depuis sa copie : on regarde en arrière-plan si elle a changé
async function refreshPage(event, copy){
  const req = event.request, key = pageKey(req.url), c = await caches.open(CACHE), res = await freshPage(key);
  if (res.type === "opaqueredirect"){   // site déménagé : copie gardée sans date (= réseau d'abord), et la page ouverte suit la redirection
    await c.put(key, new Response(await copy.blob(), { headers: { "content-type": "text/html; charset=utf-8" } }));
    const win = event.resultingClientId && await self.clients.get(event.resultingClientId);
    return win && win.navigate(req.url);
  }
  if (!res.ok) return;
  const [now, before] = await Promise.all([res.clone().text(), copy.text()]);
  if (now === before) return c.put(key, res);                // même page, date rafraîchie
  await updateAll();
}
// Nouvelle version : d'abord les fichiers qui manquent, puis toutes les pages ensemble (jamais une page sans ses fichiers)
let updating = null;
function updateAll(){
  if (!updating) updating = (async () => {
    const c = await caches.open(CACHE), pages = [], assets = new Set();
    await Promise.all(["./", ...PAGES].map(async (p) => {
      const url = new URL(p, self.registration.scope).href, res = await freshPage(url);
      if (!res.ok) throw new Error(p);
      for (const a of pageAssets(await res.clone().text())) assets.add(a);
      pages.push([url, res]);
    }));
    await Promise.all([...assets].map(async (a) => { if (!(await c.match(a))) await c.add(new Request(a, { cache: "no-cache" })); }));
    await Promise.all(pages.map(([url, res]) => c.put(url, res)));
    await tellVersion();
  })().finally(() => { updating = null; });
  return updating;
}

// Mises à jour (app-update.js) : la version est le numéro ?v= des pages. Une page ouverte demande « update-check » (retour dans l'appli
// après une pause, bouton des Réglages) ; chaque nouvelle version prête est annoncée à toutes les pages ouvertes.
const versionOf = (html) => (html.match(/app-update\.js\?v=(\w+)/) || [])[1] || "";
async function tellVersion(to){
  const c = await caches.open(CACHE), res = await c.match("index.html");
  const msg = { type: "app-version", version: res ? versionOf(await res.text()) : "" };
  (to ? [to] : await self.clients.matchAll({ type: "window" })).forEach((w) => w.postMessage(msg));
}
async function checkUpdate(client){
  let ok = false;
  try {
    const c = await caches.open(CACHE), old = await c.match("index.html"), res = await freshPage(new URL("index.html", self.registration.scope).href);
    if (res.ok){ if (!old || await old.text() !== await res.text()) await updateAll(); ok = true; }
  } catch (e) {}
  if (client && !ok) client.postMessage({ type: "app-version", version: "", failed: true });
  else if (client) await tellVersion(client);
}
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "update-check") event.waitUntil(checkUpdate(event.source));
});

// Page sans copie récente : réseau d'abord, mais copie au bout de NAV_TIMEOUT_MS si le réseau traîne
function networkPage(event){
  const req = event.request, fresh = fetchFresh(event);
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(async () => {
      const c = await findCopy(req);
      if (c && !done){ done = true; resolve(c); }
    }, NAV_TIMEOUT_MS);
    fresh.then((res) => { if (!done){ done = true; clearTimeout(timer); resolve(res); } })
      .catch(async () => { clearTimeout(timer); if (!done){ done = true; resolve(await fromCache(req)); } });
  });
}

// ---------- notifications ----------
// Déjà fait depuis l'envoi ? (rappel arrivé en retard, téléphone en veille) : repères écrits par offline.js (noteDone)
function remindersDone(){
  return new Promise((resolve) => {
    const r = indexedDB.open("calosport-offline");
    r.onupgradeneeded = () => r.transaction.abort(); // base absente : ne pas la créer ici
    r.onerror = () => resolve({});
    r.onsuccess = () => {
      const d = r.result;
      try {
        const g = d.transaction("meta", "readonly").objectStore("meta").get("reminders-done");
        g.onsuccess = () => { d.close(); resolve((g.result && g.result.codes) || {}); };
        g.onerror = () => { d.close(); resolve({}); };
      } catch (e) { d.close(); resolve({}); }
    };
  });
}
async function alreadyDone(data){
  if (!Array.isArray(data.need) || !data.need.length || !data.at) return false;
  // iPhone : une notification reçue mais pas affichée peut faire couper l'abonnement par Apple, on l'affiche toujours
  if (!/Chrome|Firefox/.test(self.navigator.userAgent)) return false;
  const done = await remindersDone().catch(() => ({}));
  return data.need.every((c) => done[c] && (done[c].t > data.at || (done[c].queued && done[c].day === data.day)));
}
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  event.waitUntil(alreadyDone(data).then((skip) => skip ? undefined :
    self.registration.showNotification(data.title || "Calosport", {
      body: data.body || "",
      icon: "calosport-icon-192.png?v=4",
      badge: "calosport-badge-96.png?v=4", // forme blanche sur fond transparent (barre d'état Android)
      tag: data.tag || "calosport",
      data: { url: data.url || "index.html", need: data.need || [] },
    })
  ));
});

// Image des notifications changée : augmenter ?v= de icon / badge ici, dans SHELL, sport-live.js et interval-timer.js
// (sinon les téléphones gardent l’ancienne image), et refaire aussi calosport-badge.svg / -96.png si le logo change.

// Minuteur de repos de la page Sport : quand la page passe en arrière-plan pendant un repos, elle demande
// une notification à l'heure de fin. Le navigateur peut arrêter le service worker au bout de quelques minutes :
// pour un repos normal (≤ 5 min) c'est suffisant. Sert aussi à la fin du chrono d'intervalles (tag calosport-interval). « rest-cancel » annule (repos passé, page revenue).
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
        icon: "calosport-icon-192.png?v=4",
        badge: "calosport-badge-96.png?v=4",
        tag: String(msg.tag || "calosport-rest"), // « calosport-interval » pour le chrono d'intervalles
        renotify: true,
        requireInteraction: true, // reste affichée (et ne se ferme pas seule) jusqu'à ce qu'on la touche
        vibrate: [250, 120, 250, 120, 400],
        data: { url: /^[a-z-]+\.html(\?tab=[a-z]+)?$/.test(msg.url || "") ? msg.url : "sport.html" },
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
      if (event.notification.tag === "calosport-rest" || event.notification.tag === "calosport-interval") {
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
