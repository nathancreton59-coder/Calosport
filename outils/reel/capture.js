// Filme l'application image par image (30 i/s, temps figé puis avancé à la main) → OUT/<plan>/0000.jpg + taps.json
// node capture.js <dossier de sortie> [plan]   (plans : frigo, mange, anneau, seance, corps)
const fs = require("fs"), path = require("path");
const { open, db } = require("./demo");
const OUT = process.argv[2], only = process.argv[3];
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
async function film(name, page){
  const dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let n = 0; const taps = [];
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  // Une image : on avance les minuteries de 33 ms et chaque animation CSS d'autant, puis photo
  const frame = async (k = 1, each) => { for (let i = 0; i < k; i++){ if (each) await each(k === 1 ? 1 : i / (k - 1));
    await page.clock.runFor(n % 3 === 0 ? 34 : 33);
    await page.evaluate(() => document.getAnimations().forEach(a => { try { if (a.__t === undefined){ a.__t = 0; a.pause(); } a.__t += 1000 / 30; const end = a.effect.getComputedTiming().endTime; if (a.__t >= end) a.finish(); else a.currentTime = a.__t; } catch (e) {} }));
    await page.screenshot({ path: path.join(dir, String(n).padStart(4, "0") + ".jpg"), type: "jpeg", quality: 93 }); n++; } };
  const tap = async sel => { const b = await page.locator(sel).first().boundingBox(); if (!b) throw new Error("introuvable : " + sel);
    taps.push({ f: n, x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }); await page.evaluate(s => document.querySelector(s).click(), sel); };
  const end = extra => { fs.writeFileSync(path.join(dir, "taps.json"), JSON.stringify({ n, taps, h: page.viewportSize().height, ...extra })); console.log(name, n, "images"); };
  return { frame, tap, end, pos: () => n };
}
const top = (page, sel, off) => page.evaluate(([s, o]) => document.querySelector(s).getBoundingClientRect().top + scrollY - o, [sel, off]);
const go = (page, y) => page.evaluate(y => scrollTo(0, y), y);
async function seanceEnCours(h){
  const o = await open("sport.html?start=1", { h }); await o.page.getByText("Passer", { exact: true }).first().click(); await o.page.waitForTimeout(1200); return o;
}
const PLANS = {
  async frigo(){   // 4,5 s : 3 ingrédients cochés, défilement, plat trouvé, ouverture de la recette
    const { browser, page } = await open("recettes.html?tab=frigo");
    const y0 = await top(page, '[data-k="oignon"]', 95); await go(page, y0);
    const f = await film("frigo", page);
    await f.frame(12); await f.tap('[data-k="oignon"]'); await f.frame(1);
    // l'en-tête grandit quand on coche : on garde les puces à la même place
    const keep = async () => go(page, await top(page, '[data-k="oignon"]', 95));
    await f.frame(14, keep); await f.tap('[data-k="pomme_de_terre"]'); await f.frame(15, keep);
    await f.tap('[data-k="oeuf"]'); await f.frame(15, keep);
    const a = await page.evaluate(() => scrollY), b = await top(page, ".fr-title", 24);
    await f.frame(20, t => go(page, a + (b - a) * ease(t)));
    await f.frame(53); await f.tap(".fr-open"); await f.frame(75); f.end(); await browser.close();
  },
  async mange(){   // « J'ai mangé ça »
    const { browser, page } = await open("recettes.html?tab=frigo");
    await page.evaluate(() => { ["oignon", "pomme_de_terre", "oeuf"].forEach(k => frigoToggle(k)); openRecipe("tortilla-espagnole"); });
    await page.waitForTimeout(700); await page.evaluate(() => { const b = document.querySelector("#rec-eat-btn"); let p = b.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; p.scrollTop += b.getBoundingClientRect().top - 330; });
    const f = await film("mange", page); await f.frame(15); await f.tap("#rec-eat-btn"); await page.waitForTimeout(400); await f.frame(36); f.end(); await browser.close();
  },
  async anneau(){
    db.meals.push({ ...db.meals[0], id: "a9999999-0000-4000-8000-000000000001", name: "Tortilla espagnole (omelette aux pommes de terre) (1 part)", meal_type: "diner", calories: 346, protein_g: 17, carbs_g: 32, fat_g: 16, logged_at: "2027-01-19T18:12:00.000Z", weight_g: 290 });
    const { browser, page } = await open("calories.html"); await go(page, 195);
    const f = await film("anneau", page); await f.frame(45); f.end(); await browser.close();
  },
  async seance(){
    const { browser, page } = await open("sport.html?start=1");
    await page.getByText("Passer", { exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.evaluate(() => { const r = document.querySelector("#set-row-0"); r.scrollIntoView({ block: "center" }); }); await page.waitForTimeout(300);
    const f = await film("seance", page); await f.frame(15); await f.tap("#set-row-0 .set-validate"); await f.frame(75); f.end(); await browser.close();
  },
  // --- Reel « sport » (REEL=sport) ---
  async memoire(){   // dernière fois, proposition du jour, puis disques à mettre
    const { browser, page } = await seanceEnCours(1000);
    const f = await film("memoire", page); const rect = {};
    for (const [k, s] of [["avant", ".live-suggest-prev, #live-last, .live-last"], ["conseil", "#live-suggest"], ["outils", ".live-tools"]]) rect[k] = await page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, s);
    await f.frame(15); await f.tap(".live-tools summary"); await page.evaluate(() => { document.querySelector(".live-tools").open = true; }); await f.frame(20);
    f.end({ rect }); await browser.close();
  },
  async record(){
    const { browser, page } = await seanceEnCours(1000);
    const f = await film("record", page); await f.frame(15); await f.tap("#set-row-0 .set-validate"); await f.frame(92); f.end(); await browser.close();
  },
  async horsligne(){   // vraie coupure du réseau, puis série validée
    const { browser, page } = await seanceEnCours(500);
    await page.context().setOffline(true); await page.locator(".set-validate").first().click(); await page.waitForTimeout(3600); await page.evaluate(() => skipRest()); await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelector("#set-row-0").scrollIntoView({ block: "start" })); await page.waitForTimeout(200);
    const f = await film("horsligne", page); await f.frame(8); await f.tap("#set-row-1 .set-validate"); await f.frame(1); f.end(); await browser.close();
  },
  async corps(){
    const { browser, page } = await open("sport.html"); await go(page, await top(page, ".bm-wrap", 85));
    const f = await film("corps", page); await f.frame(2); f.end(); await browser.close();
  },
};
(async () => { for (const k of only ? [only] : Object.keys(PLANS)) await PLANS[k](); })().catch(e => { console.error(e); process.exit(1); });
