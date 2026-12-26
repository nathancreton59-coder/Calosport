// Ouverture rapide : pages affichées depuis l'appareil (sw.js), mise à jour dès l'écran suivant, départ sans attendre le profil (auth-guard.js),
// dictionnaire anglais chargé seulement en anglais. Petit serveur local à lui (8793), pages à 300 ms.
// Lancer : node tests/simulation/ouverture-check.js
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { SB, UID, db, api, session } = require("./fake-api.js");
const ROOT = path.join(__dirname, "..", ".."), B = "http://localhost:8793/", TOKEN = "sb-chudgiyvesnjftggbpyx-auth-token";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
let release = 1, broken = false, down = false; const asked = [];
const server = http.createServer((q, r) => setTimeout(() => {
  if (down) return r.destroy();
  const p = q.url.split("?")[0] === "/" ? "/index.html" : q.url.split("?")[0]; asked.push(q.url);
  if (p === "/neuf.js"){ r.writeHead(broken ? 500 : 200, { "Content-Type": "text/javascript", Date: new Date().toUTCString() }); return r.end("window.neuf=" + release); }
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (!e && release > 1 && p.endsWith(".html")) d = d.toString().replace("</head>", `<script src="neuf.js?v=${release}"></script><meta name="v" content="${release}"></head>`);
    r.writeHead(e ? 404 : 200, { "Content-Type": TYPES[path.extname(p)] || "text/plain", Date: new Date().toUTCString() }); r.end(e ? "" : d); });
}, /\.html|\/$|\/\?/.test(q.url) ? 300 : 15)).listen(8793);
(async () => {
  const b = await chromium.launch(), errors = [];
  const device = async (lang, sw) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: sw ? "allow" : "block" });
    await c.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, [TOKEN, JSON.stringify(session(360000)), lang]);
    c.reads = []; await c.route(SB + "/**", async r => { const u = r.request().url(); c.reads.push([Date.now(), u]); await new Promise(f => setTimeout(f, c.slow || 60)); await api(r).catch(() => {}); });
    const p = await c.newPage(); p.on("pageerror", e => errors.push(e.message)); return { c, p }; };
  const v = p => p.evaluate(() => [(document.querySelector("meta[name=v]") || {}).content || "1", window.neuf || 0].join("/"));
  try {
    const { c, p } = await device("fr", true);
    await p.goto(B + "index.html"); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40000 });
    ok(!await p.evaluate(() => performance.getEntriesByType("resource").some(r => /(i18n|names)-en\.js/.test(r.name))), "en français : dictionnaire anglais pas chargé");
    ok(await p.evaluate(async () => { for (const k of await caches.keys()) if (await (await caches.open(k)).match("i18n-en.js", { ignoreSearch: true })) return true; }), "mais gardé pour le hors ligne");
    const go = async u => { const t = Date.now(); await p.goto(B + u, { waitUntil: "commit" }); const d = Date.now() - t; await p.waitForTimeout(2500); return d; };
    let d = await go("index.html"); ok(d < 280, `page affichée depuis l'appareil (${d} ms, serveur à 300 ms)`);
    release = 2; await go("index.html"); ok(await v(p) === "1/0", "mise à jour publiée : la page s'ouvre d'abord avec la copie");
    d = await go("calories.html?tab=raccourcis"); ok(await v(p) === "2/2" && d < 280, "écran suivant : nouvelle version, déjà sur l'appareil " + await v(p));
    await go("index.html"); ok(await v(p) === "2/2", "accueil aussi à jour");
    release = 3; broken = true; await go("index.html"); await go("sport.html"); ok(await v(p) === "2/2", "mise à jour incomplète (fichier en panne) : ancienne version gardée entière");
    broken = false; await go("index.html"); await go("sport.html"); ok(await v(p) === "3/3", "réparée : prise à l'essai suivant");
    down = true; await go("progress.html"); ok(/Progression/.test(await p.title()), "sans réseau : page ouverte"); down = false; await c.close();

    // Départ sans attendre le profil
    const D = await device("fr"); const wait = ms => D.p.waitForTimeout(ms);
    const order = async () => { D.c.reads.length = 0; await D.p.goto(B + "index.html"); await wait(2200); const f = re => (D.c.reads.find(x => re.test(x[1])) || [0])[0]; return f(/\/meals/) - f(/health_consent_at/); };
    D.c.slow = 400; ok(await order() >= 380, "premier passage : rien de lu avant la réponse sur l'accord santé");
    ok(await order() < 200, "passages suivants : les données partent tout de suite");
    db.meals.push({ id: "77777777-7777-4777-8777-777777777777", user_id: UID, name: "Riz", calories: 640, meal_type: "dejeuner", logged_at: new Date().toISOString() });
    await order(); D.c.slow = 1500; await D.p.goto(B + "index.html"); await wait(300); ok(/640/.test(await D.p.textContent("#cal-value")), "calories du jour montrées avant la réponse du serveur");
    db.meals.pop(); await wait(6000); ok(/^0/.test(await D.p.textContent("#cal-value")), "puis corrigées par le serveur"); D.c.slow = 400;
    ok(await D.p.evaluate(async () => { await signOutDevice(); return !Object.keys(localStorage).some(k => /^calosport-(home|units)-/.test(k)); }), "effacées à la déconnexion");
    await D.p.evaluate(([k, s]) => localStorage.setItem(k, s), [TOKEN, JSON.stringify(session(360000))]); await order();
    db.profiles[0].weight_unit = "lb"; await D.p.goto(B + "progress.html").catch(() => {}); await wait(3500); ok(await D.p.waitForFunction(() => window.userUnits && window.userUnits.weight === "lb", null, { timeout: 9000 }).then(() => true, () => false), "unité changée ailleurs : reprise toute seule");
    const nav = await D.p.evaluate(() => performance.getEntriesByType("navigation")[0].type); await wait(1500); ok(nav === "reload" && !D.c.closed, "une seule relecture"); db.profiles[0].weight_unit = "kg";
    db.profiles[0].health_consent_at = null; await D.p.goto(B + "index.html"); await wait(2500); ok(/consent\.html/.test(D.p.url()), "accord retiré ailleurs : écran d'accord"); await D.c.close();
    db.profiles[0].health_consent_at = "2026-12-01T00:00:00Z";
    const E = await device("en"); await E.p.goto(B + "index.html"); await E.p.waitForTimeout(2500); ok(/Home/.test(await E.p.title()) && await E.p.evaluate(() => !!window.NAMES_EN && t("Réglages") === "Settings"), "en anglais : dictionnaires chargés"); await E.c.close();
    ok(!errors.length, "aucune erreur " + errors.slice(0, 3).join(" ; "));
  } finally { await b.close(); server.close(); server.closeAllConnections(); }
  console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
