// Mises à jour (app-update.js + sw.js) : appli gardée ouverte, ouverture, saisie ou séance en cours, bouton des Réglages, pas de boucle.
// Petit serveur à lui (8794) : « release » change le numéro ?v= de toutes les pages. Lancer : node tests/simulation/miseajour-check.js
const http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const { SB, db, api, session } = require("./fake-api.js");
const ROOT = path.join(__dirname, "..", ".."), B = "http://localhost:8794/", TOKEN = "sb-chudgiyvesnjftggbpyx-auth-token";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
let release = "r1", down = false;
const server = http.createServer((q, r) => { if (down) return r.destroy(); const p = q.url.split("?")[0] === "/" ? "/index.html" : q.url.split("?")[0];
  fs.readFile(path.join(ROOT, p), (e, d) => { if (!e && p.endsWith(".html")) d = d.toString().replace(/\?v=\w+"/g, `?v=${release}"`);
    r.writeHead(e ? 404 : 200, { "Content-Type": TYPES[path.extname(p)] || "text/plain", Date: new Date().toUTCString() }); r.end(e ? "" : d); }); }).listen(8794);
(async () => {
  const b = await chromium.launch(), errors = [];
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris" });
  // __away(min) : l'appli passe en arrière-plan, puis on y revient « min » minutes plus tard
  await c.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", "fr"); sessionStorage.setItem("n", +(sessionStorage.getItem("n") || 0) + 1);
    let hid = false, skew = 0; const now = Date.now.bind(Date); Date.now = () => now() + skew; Object.defineProperty(document, "hidden", { get: () => hid });
    window.__away = min => { hid = true; document.dispatchEvent(new Event("visibilitychange")); skew += min * 60000; hid = false; document.dispatchEvent(new Event("visibilitychange")); }; }, [TOKEN, JSON.stringify(session(3600000))]);
  await c.route(SB + "/**", r => api(r).catch(() => {}));
  const p = await c.newPage(); p.on("pageerror", e => errors.push(e.message));
  const v = () => p.evaluate(() => (document.querySelector("script[src*='app-update']").src.match(/v=(\w+)/) || [])[1]).catch(() => "?"), n = () => p.evaluate(() => +sessionStorage.getItem("n"));
  const until = async (want, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms){ if (await v() === want) return true; await p.waitForTimeout(200); } return false; };
  const barOn = () => p.locator("#update-bar").count(), go = async u => { await p.goto(B + u); await p.waitForTimeout(900); };
  try {
    await go("index.html"); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40000 }); await p.waitForTimeout(2500); await go("index.html"); await p.waitForTimeout(2500);
    ok(await v() === "r1" && !await barOn(), "à jour : rien ne s'affiche");
    release = "r2"; await p.evaluate(() => __away(60)); ok(await until("r2"), "appli restée ouverte, retour après une heure : mise à jour toute seule"); await p.waitForTimeout(2500); let k = await n(); await p.waitForTimeout(2500); ok(await n() === k, "un seul rechargement");
    release = "r3"; await p.goto(B + "index.html"); ok(await until("r3"), "ouverture : mise à jour toute seule, sans attendre l'écran suivant"); await p.waitForTimeout(1500);
    // quelque chose est en cours : bandeau, jamais de rechargement seul
    await go("calories.html"); await p.locator("body").click({ position: { x: 5, y: 300 } }); release = "r4"; await p.evaluate(() => { Date.now = (f => () => f() + 0)(Date.now); }); k = await n();
    await p.evaluate(() => { const i = document.createElement("input"); i.id = "zz"; document.body.append(i); i.value = "a"; i.dispatchEvent(new Event("input", { bubbles: true })); i.remove(); __away(60); }); await p.waitForSelector("#update-bar", { timeout: 12000 }).catch(() => {});
    ok(await barOn() === 1 && await n() === k && await v() === "r3", "saisie en cours : bandeau, page pas rechargée"); ok(await p.evaluate(() => { const r = document.querySelector("#update-bar"), q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && [...r.querySelectorAll("button")].every(b => b.offsetHeight >= 44); }), "bandeau : tient dans l'écran");
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/maj.png" });
    await p.locator("#update-bar .ok").click(); ok(await until("r4"), "« Mettre à jour » : nouvelle version"); await p.waitForTimeout(1200);
    // séance en cours : rien du tout, puis après
    await go("sport.html"); await p.waitForFunction(() => currentWorkoutExercises.length); await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); release = "r5"; k = await n(); await p.evaluate(() => __away(60)); await p.waitForTimeout(5000);
    ok(await n() === k && !await barOn() && await p.locator("#live-overlay.open").count() === 1, "séance en cours : ni rechargement ni bandeau");
    await go("index.html"); ok(await until("r5"), "écran suivant : à jour"); await p.waitForTimeout(1500);
    // adresse avec une action : proposer seulement
    release = "r6"; await p.goto(B + "calories.html?add=1"); await p.waitForTimeout(4000); ok(await v() === "r5", "adresse avec une action : pas de rechargement seul"); await go("index.html"); await until("r6");
    // Réglages
    await go("settings.html"); await p.evaluate(() => checkForUpdate()); ok(/dernière version. V\d+\.\d+\.\d+$/.test(await p.textContent("#app-version")), "Réglages : « " + await p.textContent("#app-version") + " »");
    release = "r7"; await p.evaluate(() => { checkForUpdate(); }); ok(await until("r7"), "Réglages : mise à jour trouvée et appliquée"); await p.waitForTimeout(1000);
    down = true; await p.evaluate(() => checkForUpdate()); ok(/Impossible de vérifier/.test(await p.textContent("#app-version")), "sans réseau : message clair"); down = false;
    ok(!errors.length, "aucune erreur " + [...new Set(errors)].slice(0, 3).join(" ; "));
  } finally { await b.close(); server.close(); server.closeAllConnections(); }
  console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
