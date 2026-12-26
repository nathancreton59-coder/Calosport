// Bouton « + » de l'accueil : caché en descendant, rendu en remontant, et jamais posé sur la dernière carte.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/bouton-plus-check.js   (SHOT=dossier pour des images)
const { chromium } = require("playwright"), fs = require("fs");
const DIR = __dirname, P = require(DIR + "/personas.js"), BASE = process.env.BASE || "http://localhost:8765/";
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const p = P.all().find(x => !x.fresh && x.food && x.sport && x.type === "intensif"), db = P.buildDb(p);
db.profiles.forEach(x => { x.tutorial_done_at = new Date().toISOString(); x.mood_enabled = true; });
(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all([[412, 850, ""], [320, 640, ""], [412, 850, "xlarge"], [1000, 700, ""]].map(async ([width, height, size]) => {
    const nom = width + (size ? " " + size : ""), ok = (c, t) => { console.log((c ? "OK     " : "ERREUR ") + nom + " : " + t); if (!c) bad++; };
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: width < 769, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
    await ctx.addInitScript(([s, z]) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); if (z) localStorage.setItem("calosport-text-size", z); }, [JSON.stringify(db), size]);
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const g = await ctx.newPage(), errs = []; g.on("pageerror", e => errs.push(e.message));
    await g.goto(BASE + "index.html"); await g.waitForTimeout(3500);
    for (let j = 0; j < 4; j++){ const d = g.locator(".app-dialog[open] button").first(); if (await d.isVisible().catch(() => false)) await d.click().catch(() => {}); await g.waitForTimeout(150); }
    const hidden = () => g.evaluate(() => getComputedStyle(document.querySelector(".quick-fab")).opacity === "0");
    const to = async y => { await g.evaluate(y => scrollTo(0, y), y); await g.waitForTimeout(500); };
    ok(!await hidden(), "visible en haut");
    await to(400); ok(await hidden(), "caché en descendant");
    await to(300); ok(!await hidden(), "revient en remontant");
    await to(1e6); ok(await hidden(), "caché en bas de page");
    if (process.env.SHOT) await g.screenshot({ path: process.env.SHOT + "/plus-" + nom.replace(" ", "-") + ".png" });
    await g.evaluate(() => document.querySelector(".quick-fab").classList.remove("away")); await g.waitForTimeout(400);
    const gap = await g.evaluate(() => { const f = document.querySelector(".quick-fab").getBoundingClientRect();
      const cards = [...document.querySelectorAll(".main-inner > *, .main-inner .card")].map(e => e.getBoundingClientRect()).filter(r => r.height > 0); return Math.round(f.top - Math.max(...cards.map(r => r.bottom))); });
    ok(gap >= 0, "dernière carte dégagée même si le bouton est affiché (" + gap + " px)");
    await to(200); await g.click(".quick-fab"); ok(await g.locator("#quick-overlay.open").count() === 1, "s'ouvre toujours au toucher");
    ok(!errs.length, "aucune erreur JS " + errs.join()); await ctx.close();
  }).map(x => x.catch(e => { bad++; console.log("ERREUR " + e.message.split("\n")[0]); })));
  await b.close(); console.log(bad ? bad + " erreur(s)" : "Tout est OK"); process.exit(bad ? 1 : 0);
})();
