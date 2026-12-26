// Filme l'application image par image (30 i/s, temps figé puis avancé à la main) → OUT/<plan>/0000.jpg + taps.json
// node capture.js <dossier de sortie> [plan]   (plans : frigo, mange, anneau, seance, corps)
const fs = require("fs"), path = require("path");
const { open, db, TODAY } = require("./demo");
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
  const tap = async (sel, clic = true) => { const b = await page.locator(sel).first().boundingBox(); if (!b) throw new Error("introuvable : " + sel);
    taps.push({ f: n, x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }); if (clic) await page.evaluate(s => document.querySelector(s).click(), sel); };
  const end = extra => { fs.writeFileSync(path.join(dir, "taps.json"), JSON.stringify({ n, taps, h: page.viewportSize().height, ...extra })); console.log(name, n, "images"); };
  return { frame, tap, end, pos: () => n };
}
const top = (page, sel, off) => page.evaluate(([s, o]) => document.querySelector(s).getBoundingClientRect().top + scrollY - o, [sel, off]);
const go = (page, y) => page.evaluate(y => scrollTo(0, y), y);
async function seanceEnCours(h){
  const o = await open("sport.html?start=1", { h }); await o.page.getByText("Passer", { exact: true }).first().click(); await o.page.waitForTimeout(1200); return o;
}
const cadre = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
async function frigoCourgette(jours){
  const o = await open("recettes.html?tab=frigo", { h: 1000 });
  await o.page.evaluate(n => { ["dinde", "poivron", "courgette", "oignon", "pomme_de_terre"].forEach(k => frigoToggle(k)); if (n) fdSet("courgette", fdIn(n)); }, jours); await o.page.waitForTimeout(500); return o;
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
  // --- Reels « courgette », « quiz », « squats », « match » ---
  async dates(){
    const { browser, page } = await frigoCourgette(); await page.evaluate(() => fdOpen("courgette")); await page.waitForTimeout(600); await page.evaluate(() => document.activeElement.blur());
    const rect = await cadre(page, '.fd-food.open'); const f = await film("dates", page); await f.frame(24); await f.tap('.fd-food.open [data-n="1"]'); await f.frame(1); await page.evaluate(() => document.activeElement.blur()); await f.frame(30); f.end({ rect }); await browser.close();
  },
  async premier(){
    const { browser, page } = await frigoCourgette(1); await page.evaluate(() => document.querySelector("#fr-first").scrollIntoView()); await page.evaluate(() => scrollBy(0, -20)); await page.waitForTimeout(700);
    const rect = await cadre(page, ".fd-box"); const f = await film("premier", page); await f.frame(1); f.end({ rect }); await browser.close();
  },
  async poelee(){
    const { browser, page } = await frigoCourgette(1); await go(page, await top(page, ".fr-title", 24));
    await page.waitForTimeout(500); const rect = await cadre(page, ".fr-card"); const f = await film("poelee", page); await f.frame(1); f.end({ rect }); await browser.close();
  },
  async liste(){
    const { browser, page } = await open("recettes.html", { h: 900 }); await page.evaluate(() => scrollTo(0, 230)); const f = await film("liste", page); await f.frame(75, t => go(page, 230 + 900 * ease(t))); f.end({ total: await page.evaluate(() => RECIPES.length) }); await browser.close();
  },
  async tempo(){
    const { browser, page } = await seanceEnCours(900); await page.evaluate(() => { localStorage.setItem("calosport-rest-sound", "muet"); tempoOpen(); tempoPreset("explosif"); tempoStart(); }); await page.waitForTimeout(300);
    const f = await film("tempo", page); await page.clock.runFor(5000); await f.frame(75); f.end(); await browser.close();
  },
  async jour(){
    const { browser, page } = await open("sport.html", { h: 900 }); await page.evaluate(() => [...document.querySelectorAll("button")].find(b => /Démarrer la séance/.test(b.textContent)).id = "reel-go"); await go(page, await top(page, "#reel-go", 150));
    const f = await film("jour", page); await f.frame(30); await f.tap("#reel-go", false); await f.frame(1); f.end(); await browser.close();
  },
  async serie(){ Object.assign(TODAY, { completed: true, calories_burned: 320 }); db.workout_sets.filter(s => db.exercises.some(e => e.id === s.exercise_id && e.workout_id === TODAY.id)).forEach(s => { s.completed = true; });   // séance du jour terminée
    db.workouts.sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));   // la fausse base ne trie pas : la plus récente d'abord
    const { browser, page } = await open("index.html", { h: 900 }); const f = await film("serie", page); await f.frame(1); f.end(); await browser.close(); },
  // --- Reels « resolution », « roulette », « docu », « sms », « beat » ---
  async questions(){
    const { browser, page } = await open("sport.html", { h: 1000 }); await page.evaluate(() => openProgramGenerator()); await page.waitForTimeout(700);
    const f = await film("questions", page); await f.frame(14);
    for (const s of ["'goal', 'fitness'", "'days', 3", "'equip', 'gym'", "'level', 'beginner'"]){ await f.tap(`.pg-choice[onclick*="${s}"]`); await f.frame(20); }
    await f.tap(".pg-main-btn"); await page.evaluate(() => { const b = document.getElementById("programs-body"); b.scrollTop = 0; }); await f.frame(75); f.end(); await browser.close();
  },
  async reporter(){
    const { browser, page } = await open("sport.html", { h: 1000 });
    const b = async (re, id) => page.evaluate(([re, id]) => { [...document.querySelectorAll("button")].filter(b => b.offsetParent).find(b => new RegExp(re).test(b.textContent.trim())).id = id; }, [re, id]);
    await b("Reporter la séance", "reel-r"); await page.evaluate(() => document.getElementById("reel-r").click()); await page.waitForTimeout(1200); await b("^Demain", "reel-d"); await b("^Reporter$", "reel-ok");
    const f = await film("reporter", page); await f.frame(20); await f.tap("#reel-d"); await f.frame(20); const nu = await page.locator("#reel-ok").count(); if (!nu) await b("^Reporter$", "reel-ok"); await f.tap("#reel-ok"); await page.waitForTimeout(500); await f.frame(40); f.end(); await browser.close();
  },
  async occupee(){
    const { browser, page } = await seanceEnCours(1000); await page.evaluate(() => [...document.querySelectorAll("button")].find(b => /Machine occupée/.test(b.textContent)).id = "reel-m");
    const f = await film("occupee", page); await f.frame(20); await f.tap("#reel-m"); await f.frame(50); f.end(); await browser.close();
  },
  async etirer(){
    const { browser, page } = await open("sport.html", { h: 1000 }); await page.evaluate(() => { mobOverlay(); mobOpenRoutine("bas"); }); await page.waitForTimeout(700); const f = await film("etirer", page); await f.frame(1); f.end(); await browser.close();
  },
  async muscles(){
    const { browser, page } = await open("sport.html", { h: 1000 }); await go(page, await top(page, ".bm-wrap", 85)); await page.waitForTimeout(400);
    const rect = await page.evaluate(() => { const e = [...document.querySelectorAll("*")].filter(e => /^Jambes/.test(e.textContent.trim()) && /En récupération/.test(e.textContent) && e.getBoundingClientRect().height < 70).at(-1).getBoundingClientRect(); return { x: e.x, y: e.y, w: e.width, h: e.height }; });
    const f = await film("muscles", page); await f.frame(1); f.end({ rect }); await browser.close();
  },
  async semaine(){
    const { browser, page } = await open("recettes.html?tab=plan", { h: 1000 }); await page.evaluate(() => [...document.querySelectorAll("#tab-plan button")].find(b => /Créer mon plan/.test(b.textContent)).id = "reel-p");
    const f = await film("semaine", page); await f.frame(15); await f.tap("#reel-p"); await page.waitForTimeout(500); await f.frame(20); await f.frame(50, t => go(page, 500 * ease(t)));
    f.end({ plats: await page.evaluate(() => RECIPES.filter(r => r.cat === "plat").map(r => { const m = recipePerPortion(r); return { e: r.emoji, n: r.nom.replace(/ \(.*\)/, ""), k: m.kcal, p: m.p, t: r.temps }; })) }); await browser.close();
  },
  async omelette(){
    const { browser, page } = await open("recettes.html", { h: 1000 }); await page.evaluate(() => openRecipe("omelette-epinards")); await page.waitForTimeout(700); const f = await film("omelette", page); await f.frame(1); f.end(); await browser.close();
  },
  async creatine(){   // Reel « oubli » : onglet Compléments, on coche la prise du jour
    db.supplement_logs = []; db.user_supplements = [{ id: "ab000000-0000-4000-8000-000000000001", user_id: db.profiles[0].id, name: "Créatine", dosage: "5 g", times: ["18:00"], notes: null, active: true, created_at: "2026-12-01T08:00:00Z", stock_pot: 300, stock_qty: 205, stock_dose: 5, stock_unit: "g", stock_since: "2027-01-19T08:00:00Z" }];
    const { browser, page } = await open("calories.html?tab=supplements", { h: 1000 }); await page.evaluate(() => { document.querySelector('[onclick^="toggleDose"]').id = "reel-dose"; });
    const f = await film("creatine", page); await f.frame(24); await f.tap("#reel-dose"); await page.waitForTimeout(500); await f.frame(50); f.end(); await browser.close();
  },
  // --- Troisième série : crime, disques, journee, bananes ---
  async yaourt(){
    const { browser, page } = await open("recettes.html", { h: 900 }); await page.evaluate(() => openRecipe("yaourt-grec-noix")); await page.waitForTimeout(700);
    await page.evaluate(() => { const b = document.querySelector("#rec-eat-btn"); let p = b.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop += b.getBoundingClientRect().top - 330; }); await page.waitForTimeout(300);
    const f = await film("yaourt", page); await f.frame(20); await f.tap("#rec-eat-btn"); await page.waitForTimeout(400); await f.frame(30); f.end(); await browser.close();
  },
  async barre(){
    const { browser, page } = await seanceEnCours(1000); await page.evaluate(() => { document.querySelector(".live-tools").open = true; }); await page.waitForTimeout(200);
    const rect = await cadre(page, ".live-tools"); const f = await film("barre", page); await f.frame(1); f.end({ rect }); await browser.close();
  },
  async recup(){   // carte « Récupération » dépliée
    const { browser, page } = await open("sport.html", { h: 1000 }); await page.evaluate(() => { const d = document.querySelector(".bm-wrap").closest("details"); if (d) d.open = true; }); await page.waitForTimeout(400);
    await page.evaluate(() => { const e = [...document.querySelectorAll("*")].filter(e => /^Encore en récupération/.test(e.textContent.trim())).at(-1); scrollTo(0, e.getBoundingClientRect().top + scrollY - 60); }); await page.waitForTimeout(700);
    const f = await film("recup", page); await f.frame(1); f.end(); await browser.close();
  },
  async etapes(){   // Nutrition après chaque repas : 0, petit-déj, déjeuner, goûter, dîner
    const tous = [...db.meals, { ...db.meals[0], id: "a9999999-0000-4000-8000-000000000001", name: "Omelette épinards et feta (1 part)", meal_type: "diner", calories: 374, protein_g: 28, carbs_g: 3, fat_g: 28, logged_at: "2027-01-19T18:12:00.000Z" }];
    const dir = path.join(OUT, "etapes"); fs.mkdirSync(dir, { recursive: true }); let rect;
    for (let i = 0; i < 5; i++){ db.meals = tous.slice(0, i); const { browser, page } = await open("calories.html", { h: 1000 }); await page.waitForTimeout(700); rect = await page.evaluate(() => { const e = [...document.querySelectorAll("*")].filter(e => /kcal restantes/.test(e.textContent)).at(-1).getBoundingClientRect(); return { x: e.x, y: e.y, w: e.width, h: e.height }; });
      await page.screenshot({ path: path.join(dir, `000${i}.jpg`), type: "jpeg", quality: 93 }); await browser.close(); }
    fs.writeFileSync(path.join(dir, "taps.json"), JSON.stringify({ n: 5, taps: [], h: 1000, rect })); console.log("etapes 5 images");
  },
  async corps(){
    const { browser, page } = await open("sport.html"); await go(page, await top(page, ".bm-wrap", 85));
    const f = await film("corps", page); await f.frame(2); f.end(); await browser.close();
  },
};
(async () => { for (const k of only ? [only] : Object.keys(PLANS)) await PLANS[k](); })().catch(e => { console.error(e); process.exit(1); });
