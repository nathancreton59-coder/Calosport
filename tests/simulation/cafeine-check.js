// Test de « Caféine du jour » (chantier 67) : vraie page Nutrition, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/cafeine-check.js (PART=1 à 8 pour une seule partie, SHOT_DIR=dossier pour des captures)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
// Horloge de la page fixée : aujourd'hui 21 h (les heures ne dépendent pas du moment du test)
const at = (h, mi = 0, day = 0) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(h, mi, 0, 0); return d; };
const iso = (...a) => at(...a).toISOString();
let n = 0;
const meal = (name, ml, when, extra = {}) => ({ id: `77777777-7777-4777-8777-${String(++n).padStart(12, "0")}`, user_id: UID, name, meal_type: "collation", calories: 2, protein_g: 0, carbs_g: 0, fat_g: 0, weight_g: ml, food_library_id: null, logged_at: when, ...extra });
const nights = (h, count = 4) => Array.from({ length: count }, (_, i) => ({ id: "s" + i, user_id: UID, sleep_date: iso(12, 0, -i).slice(0, 10), bedtime: iso(h, 0, -i - 1), duration_min: 480 }));

const COUNT = 8;
if (!process.env.PART){ // sans PART : toutes les parties, 4 à la fois, chacune avec sa fausse base
  const { execFile } = require("child_process");
  const todo = Array.from({ length: COUNT }, (_, i) => i + 1); let bad = 0;
  const worker = async () => { while (todo.length){ const p = todo.shift();
    await new Promise(r => execFile(process.execPath, [__filename], { env: { ...process.env, PART: p } }, (e, out, err) => { if (e) bad++; console.log(`--- partie ${p}\n${out}${err}`.trim()); r(); })); } };
  Promise.all([1, 2, 3, 4].map(worker)).then(() => { console.log(bad ? `${bad} partie(s) en échec` : "Tout est OK"); process.exit(bad ? 1 : 0); });
} else (async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open({ lang = "fr", meals = [], sleep = [], url = "calories.html", mode, theme = "light", width = 390, hour = 21 }){
    db.meals = meals; db.sleep_logs = sleep; writes.length = 0;
    db.profiles[0].theme_preference = theme;
    if (mode) db.profiles[0].app_mode = mode; else delete db.profiles[0].app_mode;
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", deviceScaleFactor: 1 });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, m, th]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l);
      localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th);
      if (m) localStorage.setItem("calosport-app-mode", m); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(86400)), lang, mode || "", theme]);
    const page = await ctx.newPage();
    await page.clock.install({ time: at(hour) });
    await page.clock.resume();
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE + url); await page.waitForTimeout(2500);
    if (/calories/.test(url) || !url) await page.evaluate(() => { if (window.pageTabShow) pageTabShow("raccourcis"); });
    return { ctx, page };
  }
  const card = p => p.locator("#caffeine-card");
  const txt = (p, id) => p.locator(id).innerText();
  const add = async (p, d, s) => { await p.evaluate(() => { pageTabShow("raccourcis"); drinksShowAll(); }); await p.locator(`.drink-chip[data-drink="${d}"]`).click(); await p.locator(`.drink-size[data-size="${s}"]`).click(); await p.waitForTimeout(1300); };
  const shot = async (p, name) => { if (process.env.SHOT_DIR) { await card(p).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.SHOT_DIR}/caf-${name}.png` }); } };

  const PARTS = [
  async () => { // rien sans caféine, puis ajout en un appui, tailles, décaféiné
    const { ctx, page } = await open({ meals: [meal("Bière (pinte 50 cl)", 500, iso(12)), meal("Soda (canette 33 cl)", 330, iso(13))] });
    ok(!(await card(page).isVisible()), "aucune boisson caféinée : pas de carte");
    const before = writes.length; // l'ouverture de la page recopie la langue dans le profil
    await add(page, "deca", "tasse20");
    ok(!(await card(page).isVisible()), "décaféiné seul : pas de carte");
    await add(page, "expresso", "tasse6");
    ok(/≈ 80 mg/.test(await txt(page, "#caf-mg")), "expresso 80 + décaféiné 3, arrondi à 5 mg près → " + await txt(page, "#caf-mg"));
    ok(/Expresso \(tasse 6 cl\), notée à 21:0\d/.test(await txt(page, "#caf-last")), "heure : " + await txt(page, "#caf-last"));
    await add(page, "deca", "tasse6");
    ok(/Expresso/.test(await txt(page, "#caf-last")), "un décaféiné ensuite n'est pas la dernière boisson caféinée");
    const other = writes.slice(before).filter(w => w.table !== "meals");
    ok(!other.length && db.meals.length === 5, "rien d'enregistré en plus des boissons " + JSON.stringify(other));
    ok(!(await page.locator("#caf-sleep").isVisible()), "aucune nuit notée : pas de rappel sommeil");
    // masquer / réafficher, gardé au rechargement
    await page.locator("#caf-hide").click();
    ok(await page.locator("#caf-show").isVisible() && !(await page.locator("#caf-mg").count()), "masquée, lien pour réafficher");
    await page.reload(); await page.waitForTimeout(2500);
    ok(await page.locator("#caf-show").isVisible(), "toujours masquée après rechargement");
    await page.locator("#caf-show").click();
    ok(await page.locator("#caf-mg").isVisible(), "réaffichée");
    // hors ligne
    await ctx.setOffline(true);
    await add(page, "cafe", "mug30");
    ok(/≈ 2(15|20) mg/.test(await txt(page, "#caf-mg")), "hors ligne, café filtre 30 cl ajouté : " + await txt(page, "#caf-mg"));
    ok(/Café filtre \(mug 30 cl\)/.test(await txt(page, "#caf-last")), "hors ligne : dernière boisson à jour");
    await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event("online"))); await page.waitForTimeout(3000);
    ok(db.meals.filter(m => m.name === "Café filtre (mug 30 cl)").length === 1, "retour du réseau : envoyé une fois");
    ok(/≈ 2(15|20) mg/.test(await txt(page, "#caf-mg")), "même total après l'envoi");
    await ctx.close();
  },
  async () => { // aliments communs, repère 400 mg, sommeil
    const meals = [meal("Café noir", 300, iso(8)), meal("Cappuccino", 150, iso(10)), meal("Thé sans sucre", 200, iso(11)), meal("Boisson énergisante (canette 50 cl)", 500, iso(18, 30))];
    const { ctx, page } = await open({ meals, sleep: nights(23) });
    ok((await txt(page, "#caf-mg")) === "≈ 420 mg", "aliments communs comptés : " + await txt(page, "#caf-mg"));
    ok(await page.locator("#caf-over").isVisible(), "au-dessus de 400 mg : repère rappelé");
    ok(/vers 23:00/.test(await txt(page, "#caf-sleep")), "sommeil : " + await txt(page, "#caf-sleep"));
    await shot(page, "clair");
    await page.locator(".caf-more summary").click(); await shot(page, "details");
    ok(/200 mg par jour pendant la grossesse/.test(await txt(page, ".caf-more")), "repères et sources dans « D'où viennent ces chiffres ? »");
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "pas de débordement");
    await ctx.close();
  },
  async () => {
  for (const [label, meals, sleep] of [
    ["café du matin", [meal("Expresso (tasse 6 cl)", 60, iso(9))], nights(23)],
    ["thé le soir (peu de caféine)", [meal("Thé (tasse 20 cl)", 200, iso(20))], nights(23)],
    ["deux nuits notées seulement", [meal("Expresso (tasse 6 cl)", 60, iso(20))], nights(23, 2)],
  ]){
    const { ctx, page } = await open({ meals, sleep });
    ok(await card(page).isVisible() && !(await page.locator("#caf-sleep").isVisible()) && !(await page.locator("#caf-over").count()), `${label} : carte sans rappel`);
    await ctx.close();
  }
  },
  async () => { // coucher après minuit
    const { ctx, page } = await open({ meals: [meal("Expresso (tasse 6 cl)", 60, iso(20))], sleep: nights(1) });
    ok(/vers 01:00/.test(await txt(page, "#caf-sleep")), "coucher à 1 h : rappel pour un café à 20 h");
    await ctx.close();
  },
  async () => { // repas recopié en bloc : heure de la copie, pas du café
    const t0 = at(20).getTime();
    const { ctx, page } = await open({ meals: [meal("Expresso (tasse 6 cl)", 60, new Date(t0).toISOString()), meal("Croissant", 60, new Date(t0 + 1).toISOString())], sleep: nights(23) });
    ok(await card(page).isVisible() && !(await page.locator("#caf-last").count()) && !(await page.locator("#caf-sleep").isVisible()), "lignes recopiées en bloc : total sans heure ni rappel");
    await ctx.close();
  },
  async () => { // jour passé
    const y = at(12, 0, -1), key = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
    const { ctx, page } = await open({ meals: [meal("Expresso (double 12 cl)", 120, iso(20, 0, -1)), meal("Expresso (tasse 6 cl)", 60, iso(9))], sleep: nights(23), url: "calories.html?jour=" + key });
    ok((await txt(page, "#caf-mg")) === "≈ 160 mg", "jour passé : caféine de ce jour-là " + await txt(page, "#caf-mg"));
    ok(!(await page.locator("#caf-last").count()) && !(await page.locator("#caf-sleep").isVisible()), "jour passé : aucune heure, aucun rappel");
    await page.evaluate(() => dayGo(null)); await page.waitForTimeout(1500);
    ok((await txt(page, "#caf-mg")) === "≈ 80 mg" && await page.locator("#caf-last").isVisible(), "retour à aujourd'hui");
    await ctx.close();
  },
  async () => { // anglais, sombre, petit écran
    const { ctx, page } = await open({ lang: "en", theme: "dark", width: 320, meals: [meal("Expresso (tasse 6 cl)", 60, iso(20))], sleep: nights(23) });
    const s = await txt(page, "#caffeine-card");
    ok(/Caffeine for the day/i.test(s) && /Last drink with caffeine: Espresso \(cup 6 cl\), logged at/.test(s) && /You often go to bed around/.test(s) && !/[éèà]/.test(s), "anglais : " + s.replace(/\s+/g, " "));
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "320 px : pas de débordement");
    await shot(page, "sombre-en");
    await ctx.close();
  },
  async () => { // carnet de sport seul
    const { ctx, page } = await open({ mode: "sport", meals: [meal("Expresso (tasse 6 cl)", 60, iso(9))] });
    ok(!(await card(page).isVisible()), "carnet de sport seul : carte cachée");
    await ctx.close();
  },
  ];
  await PARTS[+process.env.PART - 1]();
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
