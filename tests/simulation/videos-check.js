// Âge minimum réel, scanner chargé à la demande (en ligne et hors ligne), champs nommés. Serveur local sur 8765.
const { chromium } = require("playwright"), fs = require("fs"), P = require("./personas.js");
const BASE = process.env.BASE || "http://localhost:8765/";
const MOCK = fs.readFileSync(__dirname + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(__dirname + "/schema.json", "utf8"));
let bad = 0; const ok = (c, t) => { console.log((c ? "OK   " : "ÉCHEC ") + t); if (!c) bad++; };
(async () => {
  const b = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const p = P.all().find(x => !x.fresh && x.food && x.sport), db = P.buildDb(p);
  db.profiles.forEach(x => { x.tutorial_done_at = new Date().toISOString(); });
  const open = async (page, lang = "fr") => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", serviceWorkers: "block", permissions: ["camera"] });
    await c.addInitScript(([s, l]) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", l); }, [JSON.stringify(db), lang]);
    await c.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const g = await c.newPage(); g.reqs = []; g.on("request", r => g.reqs.push(r.url())); g.on("pageerror", e => ok(false, page + " : " + e.message));
    await g.goto(BASE + page); await g.waitForTimeout(3000); return g;
  };
  const ages = async lang => {
    const g = await open("objectifs.html", lang), save = async a => { await g.fill("#age", a); await g.evaluate(() => saveSettings()); await g.waitForTimeout(900); return g.evaluate(() => JSON.parse(localStorage.getItem("simdb")).profiles[0].age); };
    const before = await save("30"); ok(before === 30, lang + " : 30 ans enregistré");
    for (const a of ["14", "1"]) ok(await save(a) === 30 && /15/.test(await g.innerText("#msg")), `${lang} : ${a} ans refusé, « ${await g.innerText("#msg")} »`);
    ok(await save("15") === 15, lang + " : 15 ans accepté"); await g.context().close();
  };
  const scan = async () => {
    const g = await open("calories.html"), n = () => g.reqs.filter(u => /html5-qrcode/.test(u)).length;
    ok(n() === 0, "scanner : pas téléchargé à l'ouverture de Nutrition");
    await g.evaluate(() => openScanner()); await g.waitForTimeout(2500);
    ok(n() === 1 && await g.locator("#scanner-video video").count() === 1, "scanner : chargé au premier appui, caméra affichée");
    await g.evaluate(() => closeScanner()); await g.waitForTimeout(500); await g.evaluate(() => openScanner()); await g.waitForTimeout(1500);
    ok(n() === 1 && await g.locator("#scanner-video video").count() === 1, "scanner : rouvert sans retélécharger"); await g.context().close();
    const h = await open("calories.html"); await h.context().route(/html5-qrcode/, r => r.abort()); await h.evaluate(() => openScanner()); await h.waitForTimeout(500);
    ok(/indisponible/.test(await h.innerText("#scanner-status")), "scanner : message clair si le fichier manque"); await h.evaluate(() => closeScanner());
    await h.context().unroute(/html5-qrcode/); await h.evaluate(() => openScanner()); await h.waitForTimeout(2000); ok(await h.locator("#scanner-video video").count() === 1, "scanner : marche au nouvel essai"); await h.context().close();
  };
  const sw = async () => {   // vrai service worker : lecteur et polices gardés sur l'appareil
    const c = await b.newContext(), g = await c.newPage(); await g.goto(BASE + "login.html?connexion=1"); await g.evaluate(() => navigator.serviceWorker.ready); await g.waitForFunction(async () => (await caches.match("vendor/html5-qrcode.min.js")) && (await caches.match("vendor/fonts/work-sans-latin-400-normal.woff2")), null, { timeout: 30000, polling: 500 }).catch(() => {});
    const has = await g.evaluate(async () => { const r = await caches.match("vendor/html5-qrcode.min.js"); return !!r && (await r.text()).length; });
    ok(has > 300000, "hors ligne : lecteur de codes-barres gardé (" + has + ")"); await c.setOffline(true);
    ok(await g.evaluate(async () => (await fetch("vendor/html5-qrcode.min.js")).ok && (await fetch("vendor/fonts/work-sans-latin-400-normal.woff2")).ok), "hors ligne : lecteur et police servis"); await c.close();
  };
  const names = async () => { for (const pg of ["settings.html", "objectifs.html"]) { const g = await open(pg);
    const no = await g.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]):not([hidden]),select")].filter(e => !e.labels?.length || !(e.getAttribute("aria-label") || [...e.labels].some(l => l.textContent.trim()))).filter(e => !e.getAttribute("aria-label") && !e.placeholder).map(e => e.id || e.outerHTML.slice(0, 60)));
    ok(!no.length, pg + " : chaque champ a un nom " + no); await g.context().close(); } };
  await Promise.all([ages("fr"), ages("en"), scan(), sw(), names()]); await b.close(); console.log(bad ? bad + " échec(s)" : "Tout est bon"); process.exit(bad ? 1 : 0);
})();
