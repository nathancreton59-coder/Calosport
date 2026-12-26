// Test des graphiques (charts.js) : pesées irrégulières, objectif, lecture au doigt, clavier, graphique caché puis montré, tailles d'écran.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/courbes-check.js   (SHOT_DIR=dossier : captures)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const W = [["2026-08-21", 69.5], ["2026-09-05", 69.5], ["2026-09-28", 71.1], ["2026-10-12", 69.1], ["2026-11-02", 71], ["2026-12-10", 73], ["2026-12-20", 71.3], ["2026-12-25", 72.7]];
db.weight_logs = W.map(([d, kg], i) => ({ id: "77777777-0000-4000-8000-00000000000" + i, user_id: UID, weight_kg: kg, logged_at: d + "T08:00:00+01:00" })).reverse(); // la page demande les plus récentes d'abord
db.profiles = [{ ...db.profiles[0], target_weight_kg: 74, calorie_goal: 2300, weight_kg: 72.7, sex: "homme", age: 30 }];
db.meals = Array.from({ length: 7 }, (_, i) => ({ id: "66666666-0000-4000-8000-00000000000" + i, user_id: UID, name: "Repas", meal_type: "diner", calories: [1800, 2350, 0, 2700, 2100, 1500, 1090][i], protein_g: 0, carbs_g: 0, fat_g: 0, weight_g: 100, logged_at: `2026-12-${19 + i}T12:00:00+01:00` }));
(async () => {
  const browser = await chromium.launch(), errors = [];
  await Promise.all([{ w: 390 }, { w: 360, dark: true, lang: "en" }, { w: 1280 }].map(async o => {
    const tag = `[${o.w}${o.dark ? " sombre" : ""}]`;
    const ctx = await browser.newContext({ viewport: { width: o.w, height: 844 }, hasTouch: o.w < 1000, locale: "fr-FR", timezoneId: "Europe/Paris", colorScheme: o.dark ? "dark" : "light", serviceWorkers: "block" });
    await ctx.route(SB + "/**", r => api(r)); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, o]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", o.lang || "fr"); localStorage.setItem("calosport-theme-resolved", o.dark ? "dark" : "light"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify({ ...session(360000), expires_at: 1900000000 }), o]);
    const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message)); await page.clock.install({ time: "2026-12-25T20:00:00+01:00" });
    await page.goto(BASE + "progress.html"); await page.waitForSelector("#weight-chart svg"); await page.waitForTimeout(1500);
    const chart = page.locator("#weight-chart cal-chart"), val = () => chart.locator(".cc-val").textContent();
    const m = await chart.evaluate(e => ({ w: e.clientWidth, svg: +e.querySelector("svg").getAttribute("width"), x: e._g.pts.map(p => p[0]), y: e._g.pts.map(p => p[1]), top: e._g.top, base: e._g.base,
      out: [...e.querySelectorAll("text")].filter(t => { const b = t.getBBox(); return b.x < -1 || b.x + b.width > e.clientWidth + 1; }).map(t => t.textContent),
      over: [...e.querySelectorAll("svg > text")].filter(t => t.getAttribute("y") > e._g.base + 10).some((t, i, a) => i && a[i - 1].getBBox().x + a[i - 1].getBBox().width > t.getBBox().x) }));
    ok(m.w === m.svg, `${tag} dessiné à la taille réelle (${m.w})`);
    ok(!m.out.length && !m.over, `${tag} textes entiers, dates sans chevauchement ${m.out}`);
    const d = m.x.slice(1).map((v, i) => v - m.x[i]);
    ok(d[4] > 5 * d[6], `${tag} espacement selon les vraies dates`);
    ok(m.y.every(v => v >= m.top - 1 && v <= m.base + 1), `${tag} points dans le cadre`);
    ok(/72[.,]7/.test(await val()), `${tag} dernière valeur affichée : ${await val()}`);
    ok(await chart.locator(".cc-goal").count() === 1, `${tag} objectif proche tracé`);
    // La courbe ne dépasse pas les vraies valeurs
    ok(await chart.evaluate(e => { const p = e.querySelector(".cc-line"), n = p.getTotalLength(), ys = e._g.pts.map(q => q[1]), lo = Math.min(...ys) - .6, hi = Math.max(...ys) + .6; for (let i = 0; i <= 300; i++){ const y = p.getPointAtLength(n * i / 300).y; if (y < lo || y > hi) return false; } return true; }), `${tag} courbe fidèle aux valeurs`);
    await chart.scrollIntoViewIfNeeded(); if (process.env.SHOT_DIR) await page.locator(".card:has(#weight-chart)").first().screenshot({ path: `${process.env.SHOT_DIR}/courbe-${o.w}.png` });
    const b = await chart.boundingBox(); if (o.w < 1000) await page.touchscreen.tap(b.x + m.x[5], b.y + 100); else await page.mouse.move(b.x + m.x[5], b.y + 100);
    ok(/73.*10\/12/.test(await val()), `${tag} valeur et date au doigt : ${await val()}`);
    await chart.focus(); await page.keyboard.press("ArrowLeft"); ok(/^71 .*02\/11/.test(await val()), `${tag} flèches du clavier`);
    // Objectif lointain : pas de ligne ; caché puis montré : dessiné
    await page.evaluate(() => { targetWeightKg = 95; drawWeightChart(); }); ok(!(await chart.locator(".cc-goal").count()), `${tag} objectif lointain non tracé`);
    await page.evaluate(() => { const w = document.getElementById("weight-chart"); w.style.display = "none"; drawWeightChart(); }); ok(!(await page.locator("#weight-chart svg").count()), `${tag} caché : rien à dessiner`);
    await page.evaluate(() => { document.getElementById("weight-chart").style.display = ""; }); await page.waitForTimeout(200); ok(await page.locator("#weight-chart svg").count() === 1, `${tag} montré : dessiné`);
    await page.evaluate(() => pageTabShow("habitudes")); await page.waitForTimeout(200);
    ok(await page.locator("#cal-chart .cc-bar").count() === 6, `${tag} barres des calories`);
    if (process.env.SHOT_DIR) await page.locator("#cal-chart").screenshot({ path: `${process.env.SHOT_DIR}/barres-${o.w}.png` });
    await page.evaluate(() => pageTabShow("corps"));
    for (const n of [1, 2]) ok(await page.evaluate(n => { weightLogsCache = weightLogsCache.slice(0, n); drawWeightChart(); return !/NaN|undefined/.test(document.getElementById("weight-chart").innerHTML) && !!document.querySelector("#weight-chart .cc-val"); }, n), `${tag} ${n} pesée(s)`);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag} pas de débordement`);
    await ctx.close();
  }));
  ok(!errors.length, "aucune erreur " + errors.join(" | "));
  await browser.close(); process.exit(fails ? 1 : 0);
})();
