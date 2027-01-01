// Idées de la carte « Il te manque des protéines » (protein-gap.js) : elles changent chaque jour et avec « Autres idées ».
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/proteines-idees-check.js   (SHOTS=dossier : captures)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const uid = n => `99999999-0000-4000-8000-${String(n).padStart(12, "0")}`;
const COMMON = { "Skyr nature": [60, 10.5, "pot", 150], "Thon au naturel égoutté": [116, 26], "Blanc de poulet cuit": [165, 31], "Œuf dur": [145, 12.5, "œuf", 50], "Tofu": [76, 8],
  "Steak de bœuf grillé": [180, 28], "Crevettes cuites": [99, 24], "Cottage cheese": [98, 11], "Dinde (blanc) cuite": [135, 29], "Edamame": [120, 11], "Filet mignon de porc cuit": [160, 29],
  "Shaker protéiné (whey + eau)": [40, 8, "shaker", 330], "Saumon fumé": [180, 22, "tranche", 25], "Fromage blanc 0%": [47, 8], "Seitan": [120, 25], "Tempeh": [190, 19], "Jambon blanc": [107, 18, "tranche", 45] };
const OWN = { "Clear Whey Isolate": [364, 82], "Supreme Whey Protein": [366, 74], "Boeuf haché 15% MG": [215, 19] };
let n = 1;
const food = ([name, [k, p, u, g]], user_id) => ({ id: uid(n++), user_id, name, calories_per_100g: k, protein_per_100g: p, carbs_per_100g: 2, fat_per_100g: 2, unit_label: u || null, unit_g: g || null });
const common = Object.entries(COMMON).map(e => food(e, null)), own = Object.entries(OWN).map(e => food(e, UID));
function seed(mine, diet){
  db.food_library = [...common, ...own]; db.meals = []; db.profiles[0].diet_prefs = diet;
  const add = (f, d) => db.meals.push({ id: uid(n++), user_id: UID, name: f ? f.name : "Pain", food_library_id: f ? f.id : null, calories: 200, protein_g: 10, carbs_g: 5, fat_g: 5, meal_type: "diner", logged_at: d.toISOString() });
  const now = new Date(DAY0); now.setHours(0, 30); for (let d = 0; d < 3; d++) add(null, new Date(now.getTime() + d * 864e5));
  if (mine) own.forEach((f, i) => { for (let d = 1; d <= 9 - i; d++) add(f, new Date(now.getTime() - d * 864e5)); });
}
const DAY0 = new Date(); DAY0.setHours(20, 0, 0, 0);
const isPowder = x => /whey|shaker/i.test(x);
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const open = async (day, o = {}) => {
    const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block", deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
    if (!o.ctx){
      await ctx.route(SB + "/**", r => api(r).catch(() => {}));
      await ctx.addInitScript(([k, s, l, id]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-lang-synced", id + ":" + l); localStorage.setItem("calosport-fold-accueil-proteines", "1"); },
        ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600 * 24 * 30)), o.lang || "fr", UID]);
    }
    const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
    await page.clock.setFixedTime(new Date(DAY0.getTime() + day * 864e5));
    await page.goto(BASE + (o.url || "index.html")); await page.waitForSelector(".protein-gap .pg-item", { state: "attached", timeout: 9000 });
    await page.evaluate(() => { const d = document.querySelector(".pg-more"); if (d) d.open = true; });
    return { ctx, page };
  };
  const names = p => p.$$eval(".pg-item-name", e => e.map(x => x.textContent));
  const other = async p => { await p.locator(".pg-other").click(); return names(p); };
  const common0 = (a, b) => a.filter(x => b.includes(x)).length;

  seed(true, []);
  let { ctx, page } = await open(0); const d0 = await names(page); console.log("      ", d0.join(" | "));
  const own0 = d0.filter(x => OWN[x]).length;
  ok(d0.length === 3 && d0.filter(isPowder).length <= 1, "3 idées, une seule poudre au plus");
  ok(own0 >= 1 && own0 <= 2, "mélange de mes aliments et de nouveautés");
  if (process.env.SHOTS) await page.locator("#protein-gap").screenshot({ path: process.env.SHOTS + "/proteines.png" });
  await page.close(); ({ page } = await open(1, { ctx })); const d1 = await names(page); console.log("      ", d1.join(" | "));
  ok(common0(d0, d1) === 0, "le lendemain : 3 autres idées");
  await page.close(); ({ page } = await open(0, { ctx })); ok(String(await names(page)) === String(d0), "même jour : mêmes idées en revenant");
  const seen = [d0]; for (let i = 0; i < 5; i++) seen.push(await other(page));
  ok(seen.every((s, i) => s.length === 3 && (!i || common0(s, seen[i - 1]) === 0)) && new Set(seen.flat()).size >= 12, `« Autres idées » × 5 : ${new Set(seen.flat()).size} aliments différents`);
  const before = db.meals.length, want = (await names(page))[1]; await page.locator(".pg-add").nth(1).click(); await page.waitForTimeout(600);
  ok(db.meals.length === before + 1 && db.meals.at(-1).name === want, "« + Ajouter » ajoute bien l'aliment affiché");
  await page.close(); ({ page } = await open(0, { ctx, url: "calories.html?protein=1" })); ok(String(await names(page)) === String(seen[5]), "Nutrition : mêmes idées que l'accueil");
  const box = await page.locator(".pg-other").boundingBox(); ok(box.height >= 44 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "bouton assez grand, rien ne dépasse");
  await ctx.close();

  seed(false, ["vegetarien", "lactose"]); ({ ctx, page } = await open(0));
  const veg = [await names(page)]; for (let i = 0; i < 6; i++) veg.push(await other(page));
  const set = [...new Set(veg.flat())]; console.log("      ", set.join(" | "));
  ok(set.every(x => ["Œuf dur", "Tofu", "Edamame", "Seitan", "Tempeh"].includes(x)) && veg[0].length >= 2, "végétarien sans lactose : seulement des aliments permis");
  await ctx.close();
  seed(false, []); ({ ctx, page } = await open(0, { lang: "en", w: 320 }));
  ok(/Other ideas/.test(await page.textContent(".pg-other")) && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "anglais, petit écran"); await ctx.close();
  ok(!errors.length, "aucune erreur JS " + errors.slice(0, 3).join(" ; "));
  await browser.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
