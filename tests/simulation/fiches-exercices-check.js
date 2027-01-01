// Fiches « Comment faire ? » (exercise-guide.js, exercise-guide-data.js, exercise-guide-draw.js) : vrai code de la page Sport, fausse API.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/fiches-exercices-check.js
// PART=donnees|usage|horsligne|affichage pour une seule partie ; captures d'écran si SHOTS=<dossier>.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { BASE, SB, UID, today, db, api, session } = require("./fake-api.js");
const PARTS = (process.env.PART || "donnees,usage,horsligne,affichage").split(","), SHOTS = process.env.SHOTS;
const read = f => fs.readFileSync(path.join(__dirname, "../..", f), "utf8");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const id = (p, n) => `${p.repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`, WID = id("a", 1);

const win = {}; for (const f of ["names-en.js", "exercise-guide-data.js", "exercise-guide-draw.js"]) new Function("window", read(f))(win);
const GUIDE = win.EXO_GUIDE, NAMES = Object.keys(GUIDE), COMMON = win.NAMES_EN.exercises;
const NOT_IN_BASE = ["Curl barre", "Extension triceps poulie", "Leg extension"];   // noms de programmes, absents de la bibliothèque

// Bibliothèque commune complète, plus deux exercices créés par la personne (dont un au nom d'une fiche)
db.exercise_library = Object.keys(COMMON).filter(n => !NOT_IN_BASE.includes(n) && n !== "Crunch")
  .map((name, n) => ({ id: id("e", n + 1), user_id: null, name, name_en: COMMON[name], muscle_group: "Jambes", equipment: "Barre" }))
  .concat([{ id: id("f", 1), user_id: UID, name: "Crunch", muscle_group: "Abdominaux" }, { id: id("f", 2), user_id: UID, name: "Mon exercice à moi", muscle_group: "Dos" }]);
const lib = n => db.exercise_library.find(e => e.name === n);
const setup = (names) => {
  db.workouts = [{ id: WID, user_id: UID, name: "Séance test", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }];
  db.exercises = names.map((name, n) => ({ id: id("b", n + 1), workout_id: WID, name, sets: 2, reps: 10, rest_seconds: 60, position: n, exercise_library_id: (lib(name) || {}).id || null }));
  db.workout_sets = db.exercises.flatMap((e, n) => [1, 2].map(i => ({ id: id("d", n * 10 + i), exercise_id: e.id, set_number: i, weight_kg: 50, reps: 10, completed: false, is_warmup: false, no_rest_before: false, rpe: null })));
};

function donnees(){
  ok(NAMES.length >= 60, `${NAMES.length} fiches`);
  const src = read("exercise-guide.js"), names = eval(src.match(/const GUIDE_NAMES = (\[[\s\S]*?\]);/)[1]), alias = eval("(" + src.match(/const GUIDE_ALIAS = (\{.*?\});/)[1] + ")");
  ok(names.length === new Set(names).size && [...names].sort().join() === [...NAMES].sort().join(), "la liste des boutons et les fiches ont les mêmes noms");
  const unknown = NAMES.filter(n => !COMMON[n] || NOT_IN_BASE.includes(n));
  ok(!unknown.length, "chaque nom existe dans la bibliothèque commune" + (unknown.length ? " : " + unknown : ""));
  ok(Object.values(alias).every(n => GUIDE[n]) && Object.keys(alias).every(n => COMMON[n] && !GUIDE[n]), "les autres noms des programmes mènent à une fiche");
  const bad = [];
  for (const n of NAMES){
    const { fr, en } = GUIDE[n], str = s => typeof s === "string" && s.trim() === s && s.length >= 3;
    for (const [l, g] of [["fr", fr], ["en", en]]){
      if (!g || g.length !== 6 || ![g[0], g[1], g[2]].every(str) || ![...g[3], ...g[4]].every(str) || typeof g[5] !== "string"){ bad.push(`${n} (${l}) incomplète`); continue; }
      if (g[3].length < 2 || g[3].length > 4) bad.push(`${n} (${l}) : ${g[3].length} étapes`);
      if (g[4].length < 1 || g[4].length > 2) bad.push(`${n} (${l}) : ${g[4].length} erreurs`);
      const all = g.flat(), long = all.filter(s => s.length > 230); if (long.length) bad.push(`${n} (${l}) : texte trop long`);
      if (all.some(s => s && !/[.!?]$/.test(s) && s !== g[1])) bad.push(`${n} (${l}) : phrase sans point`);
    }
    if (fr && en && (fr[3].length !== en[3].length || fr[4].length !== en[4].length || !fr[5] !== !en[5])) bad.push(`${n} : français et anglais différents`);
    if (en && /[àâêèîôûœç]/i.test(en.flat().join(" "))) bad.push(`${n} : français dans l'anglais`);
  }
  ok(!bad.length, "fiches complètes en français et en anglais" + (bad.length ? "\n        " + bad.join("\n        ") : ""));
  const without = NAMES.filter(n => !win.exoDrawing(n)); ok(!without.length, "chaque fiche a ses dessins" + (without.length ? " : " + without : ""));
  ok(win.EXO_DRAWINGS.every(n => GUIDE[n] && win.exoDrawing(n).length === 2 && !/NaN|undefined/.test(win.exoDrawing(n).join(""))), `${win.EXO_DRAWINGS.length} dessins, chacun avec départ et arrivée`);
  ok(win.exoDrawing("constructor") === null, "exercice sans dessin : rien");
}

(async () => {
  if (PARTS.includes("donnees")) donnees();
  const b = await chromium.launch(), errors = [];
  const open = async ({ lang = "fr", theme = "light", w = 390, size, sw = "block" } = {}) => {
    db.profiles[0].theme_preference = theme;
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: sw, locale: "fr-FR", timezoneId: "Europe/Paris" });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => !r.request().url().startsWith(SB) || ctx.cut ? r.abort("internetdisconnected") : api(r));
    await ctx.addInitScript(([k, s, l, th, z]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, s);
      localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th);
      if (z) localStorage.setItem("calosport-text-size", z);
    }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(36000)), lang, theme, size]);
    const p = await ctx.newPage(); p.ctx = ctx; p.asked = [];
    p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
    ctx.on("request", r => { if (/exercise-guide-d/.test(r.url())) p.asked.push(r.url()); });
    return p;
  };
  const ready = p => p.waitForFunction(() => typeof currentWorkout !== "undefined" && currentWorkout && currentWorkoutExercises.length && EXERCISE_LIBRARY.length);
  const launch = async p => { await p.goto(BASE + "sport.html"); await ready(p); await p.waitForTimeout(300);
    await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.waitForSelector("#live-overlay.open .live-exo-name"); };
  const sheet = async p => { await p.waitForSelector(".eg-dialog[open] .eg-body h3"); return p.locator(".eg-dialog").innerText(); };
  const closed = async p => { await p.waitForTimeout(120); return await p.locator(".eg-dialog").count() === 0; };

  if (PARTS.includes("usage")){
    setup(["Squat", "Pompes", "Mon exercice à moi"]);
    const p = await open(); await launch(p);
    ok(!p.asked.length, "ouverture de la page et de la séance : textes et dessins pas téléchargés");
    const btn = p.locator("#live-overlay [data-guide]");
    ok(await btn.innerText() === "Comment faire ?", "séance en cours : bouton sous le nom de l'exercice");
    // Saisie gardée
    const inputs = p.locator("#live-overlay .set-row.current input"); await inputs.nth(0).fill("62.5"); await inputs.nth(1).fill("7");
    await p.evaluate(() => { document.querySelector("#live-overlay .set-row").dataset.temoin = "1"; });
    await btn.click(); let txt = await sheet(p);
    ok(["Squat", "Muscles travaillés", "Départ", "Arrivée", "Position de départ", "Le mouvement", "À éviter", "Bon à savoir", GUIDE.Squat.fr[3][0]].every(x => txt.includes(x)), "fiche complète en français");
    ok(await p.locator(".eg-dialog .eg-svg").count() === 2, "deux dessins");
    ok(p.asked.length === 2, "fichiers lus au premier appui");
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    ok(await closed(p) && await p.locator("#live-overlay.open").count() === 1, "Échap ferme la fiche, pas la séance");
    ok(await inputs.nth(0).inputValue() === "62.5" && await inputs.nth(1).inputValue() === "7" && await p.locator("[data-temoin]").count() === 1, "kg et répétitions tapés gardés, écran pas redessiné");
    // Repos
    await p.locator(".set-row.current .set-validate").click(); await p.waitForSelector("#rest-time-display");
    const end = await p.evaluate(() => live.restEndAt);
    await btn.click(); txt = await sheet(p);
    const left = () => p.evaluate(() => live.restRemaining);
    ok(/Repos : /.test(txt), "pendant le repos : temps restant visible dans la fiche");
    const t0 = await left(); await p.waitForTimeout(2200);
    ok(await left() <= t0 - 2 && await p.evaluate(() => live.restEndAt) === end, "le repos continue, même heure de fin");
    await p.evaluate(() => { live.restEndAt = Date.now() + 600; });
    await p.waitForFunction(() => live.phase === "log"); await p.waitForTimeout(400);
    ok(/Repos terminé/.test(await p.locator(".eg-rest").innerText()) && !(await closed(p)), "fin du repos : dite dans la fiche, qui reste ouverte");
    ok(p.asked.length === 2, "fichiers lus une seule fois");
    await p.locator(".eg-close").click(); ok(await closed(p), "✕ ferme la fiche");
    // Repos avant un autre exercice : fiche de celui qui arrive
    await p.locator(".set-row.current .set-validate").click(); await p.waitForSelector("#rest-time-display");
    ok(await btn.getAttribute("data-guide") === "Pompes", "repos avant l'exercice suivant : fiche de celui qui arrive");
    await p.evaluate(() => skipRest()); await p.evaluate(() => skipToNextExercise()); await p.waitForTimeout(150);
    ok(/Mon exercice à moi/.test(await p.locator(".live-exo-name").innerText()) && await btn.count() === 0, "exercice créé par la personne : pas de bouton");
    // Choix d'exercice, par-dessus la séance
    await p.evaluate(() => { window.choisi = []; openExoPicker(null, { lib: x => window.choisi.push(x), create(){} }); });
    await p.waitForTimeout(300); await p.fill("#exo-picker-q", "fentes");
    const item = p.locator(".xp-item", { has: p.locator(".xp-nm", { hasText: /^Fentes$/ }) });
    ok(await item.locator(".eg-pick").getAttribute("aria-label") === "Comment faire : Fentes", "liste : « ? » avec un nom lisible à voix haute");
    await item.locator(".eg-pick").click(); await sheet(p); await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    ok(await closed(p) && await p.locator("#exo-picker-overlay.open").count() === 1 && await p.inputValue("#exo-picker-q") === "fentes" && !(await p.evaluate(() => choisi.length)), "« ? » n'a rien choisi, la liste et la recherche sont restées");
    await p.fill("#exo-picker-q", "Crunch");
    ok(await p.locator(".xp-item", { has: p.locator(".xp-nm", { hasText: /^Crunch$/ }) }).locator(".eg-pick").count() === 0, "exercice personnel au nom d'une fiche : pas de « ? »");
    await p.fill("#exo-picker-q", "fentes"); await item.locator(".xp-pick").click();
    ok(await p.evaluate(() => choisi.length) === 1 && await closed(p), "l'appui sur le nom choisit toujours");
    // Détail d'une séance
    await p.evaluate(id => { document.getElementById("live-overlay").classList.remove("open"); return viewWorkoutDetail(id); }, WID);
    ok((await p.locator("#detail-body [data-guide]").evaluateAll(l => l.map(x => x.dataset.guide))).join() === "Squat,Pompes", "détail d'une séance : un bouton par exercice qui a une fiche");
    await p.locator("#detail-body [data-guide]").nth(1).click(); txt = await sheet(p); ok(/Pompes/.test(txt), "fiche ouverte depuis le détail");
    await p.locator(".eg-close").click();
    // Programmes
    const missing = await p.evaluate(() => Object.values(PROGRAM_EXERCISES).filter(d => { const l = findLibraryExercise(d); return !(l && l.user_id) && !guideFor(l ? l.name : d.name, l && l.id); }).map(d => d.name));
    ok(!missing.length, "tous les exercices des programmes et du générateur ont une fiche" + (missing.length ? " : " + missing : ""));
    ok(await p.evaluate(() => guideFor("Leg extension") === "Extension des jambes" && guideFor("<img src=x>") === ""), "ancien nom d'un programme reconnu, nom inconnu ignoré");
    await p.ctx.close();
    // Panne de chargement, puis « Réessayer »
    const q = await open(); await launch(q); let cut = true;
    await q.route(/exercise-guide-data/, r => cut ? r.abort() : r.continue());
    await q.locator("#live-overlay [data-guide]").click(); await q.waitForSelector(".eg-retry");
    ok(/pas pu se charger/.test(await q.locator(".eg-dialog").innerText()), "fichier illisible : message clair");
    cut = false; await q.locator(".eg-retry").click(); ok(/À éviter/.test(await sheet(q)), "« Réessayer » affiche la fiche"); await q.ctx.close();
    const r = await open(); await launch(r); await r.route(/exercise-guide-draw/, x => x.abort());
    await r.locator("#live-overlay [data-guide]").click(); ok(/À éviter/.test(await sheet(r)) && await r.locator(".eg-svg").count() === 0, "dessins illisibles : la fiche s'affiche sans eux"); await r.ctx.close();
    // Anglais
    const e = await open({ lang: "en" }); await launch(e);
    ok(await e.locator("#live-overlay [data-guide]").innerText() === "How to do it?", "bouton en anglais");
    await e.locator("#live-overlay [data-guide]").click(); txt = await sheet(e);
    ok(["Muscles worked", "Start", "Finish", "Starting position", "The movement", "Avoid", "Good to know", "General tips", GUIDE.Squat.en[2]].every(x => txt.includes(x)) && !/[éèàç]/.test(txt), "fiche entière en anglais");
    if (SHOTS) await e.screenshot({ path: `${SHOTS}/fiche-en.png` });
    await e.ctx.close();
  }

  if (PARTS.includes("horsligne")){
    setup(["Squat"]);
    const p = await open({ sw: "allow" });
    await p.goto(BASE + "sport.html"); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready);
    // Copie faite à l'installation, sans jamais avoir ouvert une fiche
    await p.waitForFunction(async () => { for (const k of await caches.keys()){ const u = (await (await caches.open(k)).keys()).map(r => r.url); if (["data", "draw"].every(x => u.some(y => y.includes("exercise-guide-" + x)))) return true; } return false; }, null, { timeout: 30000, polling: 500 });
    ok(true, "fiches et dessins gardés sur l'appareil à l'installation");
    await p.reload(); await ready(p); await p.waitForTimeout(500);
    p.ctx.cut = true; await p.ctx.setOffline(true);
    await p.reload(); await ready(p); await p.waitForTimeout(300);
    await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); });
    await p.locator("#live-overlay [data-guide]").click();
    ok(/À éviter/.test(await sheet(p)) && await p.locator(".eg-svg").count() === 2, "sans réseau : première ouverture d'une fiche, avec ses dessins");
    await p.ctx.close();
  }

  if (PARTS.includes("affichage")){
    setup(["Développé couché"]);
    const view = async ({ w, theme, size }) => {
      const p = await open({ w, theme, size }), tag = `${w} px ${theme === "light" ? "clair" : "sombre"}${size ? " texte agrandi" : ""}`; await launch(p);
      const over = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      const bh = await p.locator("#live-overlay [data-guide]").evaluate(x => x.getBoundingClientRect().height);
      await p.locator("#live-overlay [data-guide]").click(); await sheet(p);
      const m = await p.evaluate(() => {
        const d = document.querySelector(".eg-dialog"), r = d.getBoundingClientRect(), body = d.querySelector(".eg-body");
        const c = d.querySelector(".eg-close").getBoundingClientRect(), svg = d.querySelector(".eg-svg").getBoundingClientRect();
        return { theme: document.documentElement.dataset.theme, inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, wide: body.scrollWidth > body.clientWidth + 1,
          scroll: body.scrollHeight <= body.clientHeight + 1 || getComputedStyle(body).overflowY === "auto", close: c.width >= 43 && c.right <= r.right, svg: svg.width > 90 && svg.height > 60 };
      });
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/fiche-${w}-${theme}${size ? "-xl" : ""}.png` });
      await p.locator(".eg-body").evaluate(x => { x.scrollTop = x.scrollHeight; });
      const last = await p.evaluate(() => { const a = document.querySelector(".eg-note").getBoundingClientRect(), b = document.querySelector(".eg-dialog").getBoundingClientRect(); return a.bottom <= b.bottom; });
      await p.keyboard.press("Escape");
      if (SHOTS && w === 390 && !size) await p.screenshot({ path: `${SHOTS}/seance-${theme}.png` });
      await p.evaluate(() => { openExoPicker(null, {}); pickerFilter = "Tous"; drawExoPicker(); }); await p.waitForTimeout(400);
      const list = await p.evaluate(() => { const l = document.getElementById("exo-picker-list"), n = l.querySelector(".eg-pick").parentElement.querySelector(".xp-txt").getBoundingClientRect(); return l.scrollWidth <= l.clientWidth + 1 && n.width > 80; });
      if (SHOTS && w <= 390) await p.screenshot({ path: `${SHOTS}/choisir-${w}-${theme}${size ? "-xl" : ""}.png` });
      ok(m.theme === theme && m.inside && !m.wide && m.scroll && m.close && m.svg && last && list && bh >= 36 && !(await over()), tag + " : fiche et liste lisibles, rien ne dépasse" + (m.theme === theme && m.inside && !m.wide && m.close && m.svg && last && list ? "" : " " + JSON.stringify({ ...m, last, list, bh })));
      await p.ctx.close();
    };
    for (const theme of ["light", "dark"]){   // un thème après l'autre (réglage du profil partagé), 4 pages à la fois
      const views = [320, 390, 768, 1280].flatMap(w => [undefined, "xlarge"].map(size => ({ w, theme, size })));
      await Promise.all([1, 2, 3, 4].map(async () => { while (views.length) await view(views.shift()); }));
    }
  }
  ok(!errors.length, "aucune erreur dans la page" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await b.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon"); process.exit(fails ? 1 : 0);
})().catch(e => { console.log("ÉCHEC " + e.stack); process.exit(1); });
