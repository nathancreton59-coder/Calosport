// « Remplacer » propose des exercices proches (exo-match.js), et les dips sont trouvés sous Pectoraux et sous Triceps.
// Lancer : serveur local port 8765, puis node tests/simulation/remplacer-check.js (LISTE=1 : tout afficher ; PART=calcul|ecran)
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const read = f => fs.readFileSync(path.join(__dirname, "../..", f), "utf8");
let bad = 0; const ok = (c, m) => { if (!c || !process.env.LISTE) console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };
const w = {}; new Function("window", read("names-en.js"))(w);
// Exercices communs d'avant la grande bibliothèque : [nom, muscle, matériel], comme en base
const OLD = `Crunch|Abdominaux|Poids du corps;Gainage (planche)|Abdominaux|Poids du corps;Relevé de jambes|Abdominaux|Poids du corps;Curl biceps barre|Biceps|Barre;Curl biceps haltères|Biceps|Haltères;Curl marteau|Biceps|Haltères;Rowing barre|Dos|Barre;Rowing haltère|Dos|Haltère;Tirage horizontal|Dos|Machine;Tirage vertical|Dos|Machine;Tractions|Dos|Poids du corps;Développé épaules haltères|Épaules|Haltères;Développé militaire|Épaules|Barre;Élévations frontales|Épaules|Haltères;Élévations latérales|Épaules|Haltères;Oiseau haltères|Épaules|Haltères;Leg curl|Ischios|Machine;Soulevé de terre roumain|Ischios|Barre;Fentes|Jambes|Haltères;Presse à cuisses|Jambes|Machine;Squat|Jambes|Barre;Squat gobelet|Jambes|Haltère;Soulevé de terre|Jambes / Dos|Barre;Mollets debout|Mollets|Machine;Développé couché|Pectoraux|Barre;Développé couché haltères|Pectoraux|Haltères;Développé incliné haltères|Pectoraux|Haltères;Écarté couché haltères|Pectoraux|Haltères;Pompes|Pectoraux|Poids du corps;Dips|Pectoraux / Triceps|Poids du corps;Extension des jambes|Quadriceps|Machine;Barre au front|Triceps|Barre;Extension triceps haltère|Triceps|Haltère;Extensions triceps poulie|Triceps|Poulie;Rameur|Cardio|Machine;Vélo|Cardio|Machine;Course à pied|Cardio|Aucun;Corde à sauter|Cardio|Corde`.split(";").map(l => l.split("|"));
const LIB = OLD.concat(JSON.parse(read("outils/donnees/bibliotheque.json")).exercises.map(e => [e[0], e[2], e[3]]))
  .map(([name, muscle_group, equipment]) => ({ id: crypto.randomUUID(), user_id: null, name, name_en: w.NAMES_EN.exercises[name], muscle_group, equipment }));
const norm = s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const M = new Function("normalizeExoName", read("exercise-search.js") + read("exo-match.js") + ";return { closeExercises, exoFamily, muscleParts: exoMuscles };")(norm);
const top = (name, n = 6, o = {}) => { const e = LIB.find(x => x.name === name) || o.self; return M.closeExercises(o.lib || LIB, name, { muscle: e.muscle_group, equipment: e.equipment, ...o }).slice(0, n); };

function calcul(){
  if (process.env.LISTE){
    LIB.filter(e => e.muscle_group !== "Cardio" || M.exoFamily(e.name)).forEach(e => console.log(e.muscle_group + " | " + e.name + " (" + M.exoFamily(e.name) + ") → " + top(e.name, 5).map(x => x.name).join(" ; ")));
  }
  const none = LIB.filter(e => e.muscle_group !== "Cardio" && !M.exoFamily(e.name)).map(e => e.name);
  ok(none.length <= 2, "chaque exercice de musculation a une famille (sans : " + (none.join(", ") || "aucun") + ")");
  // Les 3 premières propositions doivent toutes correspondre
  const want = { "Squat": /squat|presse/i, "Développé couché": /développé|pompes/i, "Tractions": /traction|tirage vertical/i, "Rowing barre": /rowing|tirage horizontal/i, "Élévations latérales": /latérales/i, "Curl biceps barre": /curl/i,
    "Extensions triceps poulie": /triceps|barre au front/i, "Leg curl": /leg curl/i, "Soulevé de terre": /soulevé de terre|rack pull/i, "Hip thrust barre": /hip thrust|pont/i, "Mollets debout": /mollets/i, "Dips": /dips/i, "Crunch": /crunch|sit-up/i, "Fentes": /fentes|bulgare|step/i, "Développé militaire": /développé (épaules|militaire|arnold)/i, "Face pull": /oiseau|face pull|en y/i, "Shrugs barre": /shrugs/i, "Adducteurs machine": /adduc|copenhagen|latérales/i, "Rameur": /vélo|tapis|escalier/i, "Extension des jambes": /extension|chaise|sissy|nordic/i };
  for (const n in want){ const l = top(n, 3).map(e => e.name); ok(l.length === 3 && l.every(x => want[n].test(x)), n + " → " + l.join(" ; ")); }
  // Partout : les 3 premières travaillent un muscle de l'exercice, ou un muscle voisin admis
  const near = [["Pectoraux", "Triceps"], ["Jambes", "Quadriceps"], ["Jambes", "Fessiers"], ["Ischios", "Dos"], ["Ischios", "Jambes"], ["Ischios", "Fessiers"], ["Dos", "Épaules"], ["Biceps", "Avant-bras"], ["Dos", "Avant-bras"], ["Dos", "Fessiers"], ["Dos", "Jambes"], ["Dos", "Pectoraux"], ["Cardio", "Abdominaux"], ["Abdominaux", "Épaules"]];
  const okPair = (a, b) => M.muscleParts(a).some(x => M.muscleParts(b).some(y => x === y || near.some(p => p.includes(x) && p.includes(y))));
  const wrong = LIB.flatMap(e => top(e.name, 3).filter(x => !okPair(e.muscle_group, x.muscle_group)).map(x => e.name + " → " + x.name));
  ok(!wrong.length, "aucun mauvais groupe dans les 3 premières (" + LIB.length + " exercices) " + wrong.slice(0, 5).join(" ; "));
  const short = LIB.filter(e => top(e.name, 3).length < 3).map(e => e.name);
  ok(!short.length, "toujours au moins 3 idées " + short.join(" ; "));
  // Exercice perso : le muscle choisi l'emporte, favoris et déjà faits devant, exclus absents
  const mine = { id: "m", user_id: "u", name: "Squat du bureau", muscle_group: "Biceps", equipment: null };
  ok(top(mine.name, 3, { self: mine }).every(e => e.muscle_group === "Biceps"), "exercice perso : le muscle choisi l'emporte sur le nom");
  const fav = LIB.find(e => e.name === "Belt squat");
  ok(top("Squat", 1, { favs: new Set([fav.id]) })[0] === fav, "favori du même mouvement en premier");
  ok(top("Extension triceps corde", 9).some(e => e.name === "Dips"), "« Autres idées » : Dips vite proposé pour les triceps");
  ok(!top("Squat", 99, { exclude: new Set(["presse a cuisses"]) }).some(e => e.name === "Presse à cuisses"), "exercice déjà dans la séance écarté");
}

async function ecran(){
  const { chromium } = require("playwright");
  const F = require("./fake-api.js"), { db, BASE, SB, api, session } = F;
  db.exercise_library = LIB;
  const browser = await chromium.launch();
  await Promise.all([["fr", 320], ["en", 390]].map(async ([lang, width]) => {
    const L = m => lang.toUpperCase() + " " + m;
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: "block", timezoneId: "Europe/Paris" });
    await ctx.addInitScript(([k, s, l]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-" + new URL(SB).hostname.split(".")[0] + "-auth-token", JSON.stringify(session(3600)), lang]);
    await ctx.route(SB + "/**", api);
    const p = await ctx.newPage(), errors = []; p.on("pageerror", e => errors.push(e.message));
    await p.goto(BASE + "sport.html");
    await p.waitForFunction(() => EXERCISE_LIBRARY.length > 400, null, { timeout: 30000 });
    await p.evaluate(() => { openWorkoutModal(); openExoPicker(document.querySelector("#exo-rows .exo-row").id); }); await p.waitForTimeout(500);
    const names = () => p.locator("#exo-picker-list .xp-nm").allInnerTexts();
    for (const m of ["Pectoraux", "Triceps"]){ await p.locator(`#exo-picker-filters [data-f="${m}"]`).click(); ok((await names()).includes("Dips"), L("onglet " + m + " : Dips présent")); }
    await p.locator('#exo-picker-filters [data-f="Dos"]').click(); ok((await names()).includes(lang === "fr" ? "Soulevé de terre" : "Deadlift"), L("onglet Dos : soulevé de terre présent"));
    ok(await p.locator('#exo-picker-filters [data-f*="/"]').count() === 0, L("plus d'onglet double"));
    for (const q of ["dips", "Dip ", "dips parallèle"]){ await p.fill("#exo-picker-q", q); await p.waitForTimeout(100); ok((await names())[0] === "Dips", L(`« ${q} » : Dips en premier`)); }
    await p.evaluate(() => closeExoPicker());
    const box = await p.evaluate(() => {
      closeWorkoutModal(); live = { exercises: [{ name: "Squat", libId: null, loggedSets: [] }], replaceOffset: 0 };
      const d = document.createElement("div"); d.id = "essai"; d.style.cssText = "position:fixed;inset:0;z-index:99999;background:var(--bg,#fff);padding:16px"; d.innerHTML = replacePanelHtml(live.exercises[0]); document.body.append(d); return true; });
    await p.waitForTimeout(400);
    const txt = await p.locator("#essai").innerText(); console.log("       " + txt.replace(/\n+/g, " / "));
    ok(box && await p.locator("#essai .replace-sub").count() === 3 && !/(du même mouvement|Autres idées)/.test(lang === "en" ? txt : ""), L("panneau Remplacer : 3 idées, traduit"));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), L("pas de débordement"));
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/remplacer-" + lang + ".png" });
    ok(!errors.length, L("aucune erreur " + errors.join(" ; ")));
    await ctx.close();
  }));
  await browser.close();
}
(async () => { if (process.env.PART !== "ecran") calcul(); if (process.env.PART !== "calcul") await ecran(); console.log(bad ? bad + " échec(s)" : "Tout est bon"); process.exit(bad ? 1 : 0); })();
