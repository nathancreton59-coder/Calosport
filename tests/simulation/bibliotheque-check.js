// Grande bibliothèque commune (schema_v88) : vraie migration dans un Postgres jetable, puis recherche d'aliments
// (Nutrition, recette perso, recherche partout) et choix d'exercice avec toute la liste, en français et en anglais.
// Lancer : serveur local port 8765, puis node tests/simulation/bibliotheque-check.js (PART=base|ecran pour une partie)
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { execFileSync, spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };
const text = read("outils/donnees/bibliotheque.json"), lib = JSON.parse(text), PART = process.env.PART;

function base(){
  const bins = fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().map(v => `/usr/lib/postgresql/${v}/bin`) : [];
  if (!bins.length){ ok(false, "PostgreSQL absent"); return; }
  const BIN = bins.pop(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "biblio-")), data = dir + "/d", root = process.getuid() === 0;
  fs.chmodSync(dir, 0o777);
  const as = (c, a) => root ? execFileSync("setpriv", ["--reuid=postgres", "--regid=postgres", "--clear-groups", c, ...a], { stdio: "ignore", cwd: dir }) : execFileSync(c, a, { stdio: "ignore", cwd: dir });
  try {
    as(BIN + "/initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8"]);
    as(BIN + "/pg_ctl", ["-D", data, "-o", `-c listen_addresses='' -k ${dir}`, "-l", dir + "/log", "-w", "start"]);
    const run = input => spawnSync(BIN + "/psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1"], { input, encoding: "utf8" });
    const sql = s => { const r = run(s); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
    sql(`create schema net; create table net._http_response (id bigint, status_code int, content text, created timestamptz default now());
      create table food_library (id uuid primary key default gen_random_uuid(), user_id uuid, name text not null check (char_length(name) <= 300), calories_per_100g numeric not null, protein_per_100g numeric not null, carbs_per_100g numeric not null, fat_per_100g numeric not null, name_en text check (char_length(name_en) <= 300));
      create table exercise_library (id uuid primary key default gen_random_uuid(), user_id uuid, name text not null check (char_length(name) <= 200), name_en text, muscle_group text check (char_length(muscle_group) <= 60), equipment text);
      insert into food_library (user_id, name, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g) values (null, 'abondance', 1, 1, 1, 1), (gen_random_uuid(), 'Burrata', 2, 2, 2, 2);
      insert into exercise_library (user_id, name) values (gen_random_uuid(), 'Face pull');`);
    const mig = read("supabase/migrations/schema_v88.sql");
    ok(run(mig).status !== 0 && sql("select count(*) from food_library") === "2", "fichier pas encore reçu : refus, rien d'ajouté");
    sql(`insert into net._http_response values (1, 200, $q$${text}$q$)`);
    sql(mig);
    ok(sql("select count(*) from food_library where source = 'ciqual'") === String(lib.foods.length - 1), "aliments ajoutés, celui déjà commun laissé tel quel");
    ok(sql("select calories_per_100g from food_library where name = 'abondance'") === "1", "aliment existant inchangé");
    ok(sql("select count(*) from food_library where name = 'Burrata'") === "2", "un aliment perso du même nom ne bloque pas l'aliment commun");
    ok(sql("select count(*) from exercise_library where user_id is null") === String(lib.exercises.length), "exercices ajoutés");
    sql(mig); ok(sql("select count(*) from food_library") === String(lib.foods.length + 1), "relancée : aucun doublon");
    // schema_v89 : portions
    const pt = read("outils/donnees/portions.json"), P = JSON.parse(pt), mig9 = read("supabase/migrations/schema_v89.sql");
    sql(`alter table food_library add unit_label text check (char_length(unit_label) <= 40), add unit_label_en text, add unit_g numeric check (unit_g > 0 and unit_g <= 5000);
      update food_library set unit_label = 'ma part', unit_g = 7 where name = 'Gouda au cumin';`);
    ok(run(mig9).status !== 0, "portions pas encore reçues : refus");
    sql(`insert into net._http_response values (2, 200, $q$${pt}$q$)`); sql(mig9);
    ok(sql("select count(*) from food_library where unit_g > 0 and unit_label_en is not null") === String(Object.keys(P.f).filter(n => n !== "Abondance").length - 1), "portions ajoutées (" + Object.keys(P.f).length + ")");
    ok(sql("select unit_label || ' ' || unit_g from food_library where name = 'Gouda au cumin'") === "ma part 7", "unité déjà choisie gardée");
    ok(sql("select count(*) from food_library where unit_g is not null and (user_id is not null or source is distinct from 'ciqual')") === "0", "aliments perso et anciens aliments communs non touchés");
  } finally { try { as(BIN + "/pg_ctl", ["-D", data, "-m", "immediate", "stop"]); } catch (e){} fs.rmSync(dir, { recursive: true, force: true }); }
}

async function screen(){
  const { chromium } = require("playwright");
  const F = require("./fake-api.js"), { db, BASE, SB, api, session } = F;
  const w = {}; new Function("window", read("names-en.js"))(w);
  const P = JSON.parse(read("outils/donnees/portions.json")), unit = n => P.u[P.f[n]] || [null, null, null];
  const newF = new Set(lib.foods.map(f => f[0])), newE = new Set(lib.exercises.map(e => e[0]));
  const id = () => crypto.randomUUID(), num = { calories_per_100g: 150, protein_per_100g: 10, carbs_per_100g: 10, fat_per_100g: 5 };
  db.food_library = Object.keys(w.NAMES_EN.foods).filter(n => !newF.has(n)).map(name => ({ id: id(), user_id: null, name, name_en: w.NAMES_EN.foods[name], ...num, source: null }))
    .concat(lib.foods.map(f => ({ id: id(), user_id: null, name: f[0], name_en: f[1], calories_per_100g: f[2], protein_per_100g: f[3], carbs_per_100g: f[4], fat_per_100g: f[5], source: "ciqual", unit_label: unit(f[0])[0], unit_label_en: unit(f[0])[1], unit_g: unit(f[0])[2] })));
  db.exercise_library = Object.keys(w.NAMES_EN.exercises).filter(n => !newE.has(n)).map(name => ({ id: id(), user_id: null, name, name_en: w.NAMES_EN.exercises[name], muscle_group: "Jambes", equipment: "Barre" }))
    .concat(lib.exercises.map(e => ({ id: id(), user_id: null, name: e[0], name_en: e[1], muscle_group: e[2], equipment: e[3] })));
  const browser = await chromium.launch();
  await Promise.all(["fr", "en"].map(async lang => {
    const L = m => lang.toUpperCase() + " " + m;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: "block", timezoneId: "Europe/Paris" });
    await ctx.addInitScript(([k, s, l]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-" + new URL(SB).hostname.split(".")[0] + "-auth-token", JSON.stringify(session(3600)), lang]);
    await ctx.route(SB + "/**", api);
    const errors = [], open = async url => { const p = await ctx.newPage(); p.on("pageerror", e => errors.push(url + " " + e.message)); await p.goto(BASE + url); return p; };

    const p = await open("calories.html");
    await p.waitForFunction(() => FOOD_LIBRARY.length > 0, null, { timeout: 30000 });
    ok(await p.evaluate(() => FOOD_LIBRARY.length) === db.food_library.length, L("les " + db.food_library.length + " aliments sont chargés"));
    const top = q => p.evaluate(q => { const t = performance.now(), r = searchFoods(q); return { ms: performance.now() - t, n: r.length, l: r.slice(0, 5).map(f => (f.source || "courant") + " " + f.name) }; }, q);
    for (const q of lang === "fr" ? ["poulet", "riz", "oeuf", "pomme", "banane"] : ["chicken", "rice", "egg", "apple"]){
      const r = await top(q); console.log("      ", q, r.n, Math.round(r.ms) + " ms", r.l.join(" / "));
      ok(r.l[0].startsWith("courant") && r.n > 5 && r.ms < 400, L(`« ${q} » : aliments courants d'abord`));
    }
    await p.evaluate(() => openModal()); await p.fill("#food-search", "burrata");
    await p.locator("#food-results .food-result-item").first().click();
    ok(await p.locator("#selected-food-source").innerText() === (lang === "fr" ? "Source : Anses, table Ciqual 2025" : "Source: Anses, 2025 Ciqual table"), L("source affichée"));
    ok(await p.locator("#unit-row-sub").innerText() === "1 portion = 30 g" && await p.inputValue("#m-weight") === "30", L("portion toute prête : 1 portion = 30 g, préremplie (lu : " + (await p.locator("#unit-row-sub").innerText()) + ", " + (await p.inputValue("#m-weight")) + ", " + (await p.locator("#selected-food-name, .selected-food").first().innerText().catch(() => "")) + ")"));
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/aliment-" + lang + ".png" });

    const r = await open("recettes.html");
    await r.waitForFunction(() => typeof openRecipeForm === "function" && typeof currentUser !== "undefined" && currentUser);
    await r.evaluate(() => openRecipeForm()); await r.waitForTimeout(1500);
    await r.fill("#rf-food", lang === "fr" ? "boeuf hache" : "chicken"); await r.waitForTimeout(200);
    const rf = await r.locator("#rf-results b").allInnerTexts(); console.log("       recette :", rf.slice(0, 4).join(" / "));
    ok(rf.length > 3 && db.food_library.some(f => !f.source && (f.name === rf[0] || f.name_en === rf[0])), L("recette perso : aliments courants d'abord"));

    const s = await open("sport.html");
    await s.waitForFunction(() => EXERCISE_LIBRARY.length > 400, null, { timeout: 30000 });
    const cols = await s.evaluate(() => Object.values(PROGRAM_EXERCISES).map(d => d.name + " → " + (findLibraryExercise(d) || {}).name));
    console.log("       programmes :", cols.join(", "));
    await s.evaluate(() => { openWorkoutModal(); openExoPicker(document.querySelector("#exo-rows .exo-row").id); });
    const pick = async q => { await s.fill("#exo-picker-q", q); await s.waitForTimeout(150); return s.locator("#exo-picker-list .xp-nm").allInnerTexts(); };
    ok((await pick("squat"))[0] === "Squat", L("« squat » : le squat d'abord"));
    ok((await pick(lang === "fr" ? "élastique" : "band")).length > 10, L("recherche par matériel"));
    ok((await pick(lang === "fr" ? "natation" : "swimming")).length >= 4, L("natation trouvée"));
    ok(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), L("pas de débordement"));
    if (process.env.SHOT){ await pick("squat"); await s.screenshot({ path: process.env.SHOT + "/exos-" + lang + ".png" }); }
    ok(await s.evaluate(() => gymKind("Développé incliné barre") === "barre" && gymKind("Développé couché Smith machine") === "machine" && gymKind("Pompes à genoux") === null && gymKind("Curl incliné haltères") === "halteres" && repExerciseType("Tractions lestées") === "corps" && repExerciseType("Natation") === "cardio"), L("matériel reconnu (arrondi des charges, records)"));

    await s.evaluate(() => { closeExoPicker(); openSearch(); }); await s.waitForTimeout(1500);
    await s.keyboard.type(lang === "fr" ? "poulet" : "chicken"); await s.waitForTimeout(600);
    const found = await s.evaluate(() => (document.querySelector("dialog.srch, .srch:not(style)") || {}).innerText || "");
    console.log("       recherche partout :", found.replace(/\n+/g, " / ").slice(0, 300));
    const firstFood = await s.evaluate(names => { const t = (document.querySelector("dialog.srch, .srch:not(style)") || {}).innerText || ""; return t.split("\n").map(x => x.trim()).find(x => names.includes(x)) || ""; }, db.food_library.map(f => lang === "fr" ? f.name : f.name_en));
    ok(db.food_library.some(f => !f.source && (f.name === firstFood || f.name_en === firstFood)), L("recherche partout : aliments courants d'abord (" + firstFood + ")"));
    ok(!errors.length, L("aucune erreur de page " + errors.join(" ; ")));
    await ctx.close();
  }));
  await browser.close();
}
(async () => { if (PART !== "ecran") base(); if (PART !== "base") await screen(); console.log(bad ? bad + " échec(s)" : "Tout est bon"); process.exit(bad ? 1 : 0); })();
