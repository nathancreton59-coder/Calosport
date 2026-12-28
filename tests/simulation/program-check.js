// Contrôle du générateur de programme (chantier 25, program-generator.js) avec la fausse base :
// 4 questions, programme affiché pour chaque matériel, séances planifiées (nombre, jours, décharge),
// « Utiliser » ouvre le formulaire, traduction anglaise, pas de débordement sur téléphone.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/program-check.js
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";

const CASES = [
  { lang: "fr", w: 390, mobile: true, goal: 0, days: 3, equip: 0, level: 1, weeks: 6 },
  { lang: "fr", w: 1280, goal: 2, days: 5, equip: 2, level: 0, weeks: 4 },
  { lang: "en", w: 390, mobile: true, goal: 1, days: 4, equip: 1, level: 2, weeks: 8 },
  { lang: "fr", w: 360, mobile: true, goal: 3, days: 6, equip: 0, level: 0, weeks: 6 },
  { lang: "en", w: 1280, goal: 0, days: 2, equip: 2, level: 2, weeks: 4 },
];

(async () => {
  const p = P.all().find(x => !x.fresh && x.type === "intensif");
  const browser = await chromium.launch();
  let ok = 0; const problems = [];
  const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };

  for (const c of CASES){
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.mobile ? 800 : 800 }, hasTouch: !!c.mobile, isMobile: !!c.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
    const db = P.buildDb(p);
    (db.profiles || []).forEach(x => { x.tutorial_done_at = new Date().toISOString(); });
    await ctx.addInitScript(({ s, lang }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", lang); }, { s: JSON.stringify(db), lang: c.lang });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    const tag = `[${c.lang} ${c.w}px ${c.days}j]`;

    await page.goto(BASE + "sport.html?tab=programmes", { waitUntil: "load" });
    await page.waitForTimeout(1500);
    await page.locator(".programs-btn").first().click();
    await page.waitForSelector("#programs-overlay.open .pg-choice", { timeout: 5000 }).catch(() => {});
    check(await page.locator("#programs-overlay.open").count(), tag + " générateur non ouvert");
    check(await page.locator(".pg-main-btn[disabled]").count(), tag + " bouton actif sans réponses");
    const groups = page.locator(".pg-grid, .pg-row");
    await groups.nth(0).locator(".pg-choice").nth(c.goal).click();
    await page.locator(".pg-row").first().locator(".pg-choice").nth(c.days - 2).click();
    await page.locator(".pg-grid-3").nth(0).locator(".pg-choice").nth(c.equip).click();
    await page.locator(".pg-grid-3").nth(1).locator(".pg-choice").nth(c.level).click();
    await page.locator(".pg-main-btn").click();
    await page.waitForSelector(".prog-day", { timeout: 4000 }).catch(() => {});
    const nDays = await page.locator("#programs-body .prog-day").count();
    check(nDays >= 2 && nDays <= 6, tag + " séances du programme : " + nDays);
    const nExo = await page.locator("#programs-body .prog-day").evaluateAll(els => els.map(e => e.querySelectorAll(".prog-exo").length));
    check(nExo.every(n => n >= 2 && n <= 8), tag + " exercices par séance : " + nExo);
    const txt = await page.locator("#programs-body").innerText();
    check(!/NaN|undefined|null/.test(txt), tag + " texte cassé");
    if (c.lang === "en") check(/Schedule \d+ workouts/.test(txt) && !/Placer dans mon calendrier|Jours d'entraînement/.test(txt), tag + " non traduit : " + txt.slice(0, 200).replace(/\s+/g, " "));
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll("#programs-body *")].some(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === "visible" && e.clientWidth > 0 && e.children.length === 0));
    check(!over, tag + " débordement");
    const small = await page.locator("#programs-body .pg-choice").evaluateAll(els => els.filter(e => e.getBoundingClientRect().height < 43).length);
    check(!small, tag + " boutons trop petits : " + small);

    // durée + planification
    await page.locator(".pg-plan .pg-row").nth(1).locator(".pg-choice").nth([4, 6, 8].indexOf(c.weeks)).click();
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem("simdb")).workouts.length);
    await page.locator("#pg-plan-btn").click();
    await page.locator("dialog.app-dialog[open] button.ok").click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
    const added = d.workouts.slice(before);
    check(added.length === c.days * c.weeks, tag + ` séances planifiées : ${added.length} au lieu de ${c.days * c.weeks}`);
    check(added.every(w => !w.completed && new Date(w.scheduled_at) >= new Date(new Date().toDateString())), tag + " séance terminée ou dans le passé");
    const deload = added.filter(w => w.is_deload).length;
    check(deload === (c.weeks >= 6 ? c.days : 0), tag + " semaines de décharge : " + deload);
    const ids = new Set(added.map(w => w.id));
    const ex = d.exercises.filter(e => ids.has(e.workout_id));
    check(ex.length >= added.length * 2 && ex.every(e => e.exercise_library_id), tag + " exercices planifiés : " + ex.length);
    const exIds = new Set(ex.map(e => e.id));
    const sets = d.workout_sets.filter(s => exIds.has(s.exercise_id));
    check(sets.length >= ex.length && sets.every(s => s.weight_kg == null && !s.completed), tag + " séries planifiées : " + sets.length);
    const wd = new Set(added.map(w => new Date(w.scheduled_at).getDay()));
    check(wd.size === c.days, tag + " jours de la semaine : " + [...wd]);
    check(!(await page.locator("#programs-overlay.open").count()), tag + " fenêtre pas fermée après planification");

    // « Utiliser » : formulaire pré-rempli
    check(await page.locator("#sport-seance").isVisible(), tag + " retour sur « Ma séance » après la planification");
    await page.locator("#sport-tab-programmes").click();
    await page.locator(".programs-btn").first().click();
    await page.locator(".pg-main-btn").click();
    await page.locator(".prog-day-add:not(.try)").first().click();
    await page.waitForTimeout(600);
    const rows = await page.locator("#exo-rows .exo-row").count();
    check(rows >= 2, tag + " formulaire non rempli : " + rows);
    const nm = await page.locator("#w-name").inputValue().catch(() => "");
    check(/Prog\./.test(nm), tag + " nom de séance : " + nm);
    check(!errs.length, tag + " erreurs JS : " + errs.join(" | "));
    await ctx.close();
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
