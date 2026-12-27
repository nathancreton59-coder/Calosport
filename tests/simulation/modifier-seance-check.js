// Modifier la séance en cours (live-edit.js) : ajouter, supprimer, corriger une série ; ajouter ou supprimer un exercice. Vrai code, fausse API.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/modifier-seance-check.js   (PART=series|exos|fin|affichage, SHOTS=dossier)
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const { BASE, SB, UID, today, db, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const id = (p, n) => `${String(p).repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`, WID = id("a", 1), BLK = id("c", 1);
const setup = (names, { block, virtual, drop } = {}) => {
  db.workouts = [{ id: WID, user_id: UID, name: "Jambes", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }];
  db.exercises = []; db.workout_sets = []; db.workout_blocks = block ? [{ id: BLK, workout_id: WID, block_type: "superset", rounds: 3, rest_between_rounds: 60, position: 0 }] : [];
  names.forEach((name, n) => { const e = { id: id("b", n + 1), workout_id: WID, name, sets: 3, reps: 10, rest_seconds: 60, position: n, exercise_library_id: null, block_id: block && n < 2 ? BLK : null, block_order: block && n < 2 ? n : null }; db.exercises.push(e);
    if (!virtual) for (let i = 1; i <= 3; i++) db.workout_sets.push({ id: id("d", n * 10 + i), exercise_id: e.id, set_number: i, weight_kg: 50, reps: 10, completed: false, is_warmup: false, no_rest_before: !!drop && i > 1, rpe: null }); });
};
db.exercise_library = ["Presse à cuisses", "Leg curl", "Squat", "Fentes"].map((name, n) => ({ id: id("e", n + 1), user_id: null, name, name_en: ["Leg press", "Leg curl", "Squat", "Lunges"][n], muscle_group: "Jambes" }));
const rows = (n = 1) => db.workout_sets.filter(s => s.exercise_id === id("b", n)).sort((a, b) => a.set_number - b.set_number);
const seen = (n = 1) => rows(n).map(s => `${s.set_number}:${s.weight_kg}×${s.reps}${s.completed ? "✓" : ""}`).join(" ");

(async () => {
  if (!process.env.PART){   // chaque partie dans son processus (sa propre base)
    const codes = await Promise.all(["series", "exos", "fin", "affichage"].map(p => new Promise(r => { const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: p } }); let o = ""; c.stdout.on("data", d => o += d); c.stderr.on("data", d => o += d); c.on("close", k => { console.log("--- " + p + "\n" + o.trim()); r(k); }); })));
    const bad = codes.filter(Boolean).length; console.log(bad ? bad + " partie(s) en échec" : "Tout est bon"); process.exit(bad ? 1 : 0);
  }
  const b = await chromium.launch(), errors = [];
  const open = async ({ lang = "fr", theme = "light", w = 390, size } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" }); db.profiles[0].theme_preference = theme;
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => { if (!r.request().url().startsWith(SB)) return r.abort(); await new Promise(f => setTimeout(f, ctx.lat || 10)); return ctx.cut ? r.abort("internetdisconnected") : api(r); });
    await ctx.addInitScript(([k, s, l, th, z]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); if (z) localStorage.setItem("calosport-text-size", z); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(36000)), lang, theme, size]);
    const p = await ctx.newPage(); p.ctx = ctx; p.on("pageerror", e => errors.push(e.message)); return p; };
  const launch = async p => { await p.goto(BASE + "sport.html"); await p.waitForFunction(() => typeof currentWorkout !== "undefined" && currentWorkout && currentWorkoutExercises.length && EXERCISE_LIBRARY.length); await p.waitForTimeout(400);
    await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.waitForTimeout(200); };
  const idle = async p => { await p.evaluate(() => live && live.editQ); await p.waitForTimeout(150); };
  const btn = (p, t) => p.locator("#live-body button:visible", { hasText: t }).first().click();
  const yes = p => p.locator(".app-dialog[open] .ok").click();
  const undo = async p => { await p.locator(".undo-btn").click(); await p.waitForTimeout(500); };
  const val = async (p, i) => { await p.locator("#set-row-" + i + " .set-validate").click(); await p.waitForTimeout(60); await p.evaluate(() => { if (live.phase === "rest") skipRest(); }); };
  const names = p => p.evaluate(() => live.exercises.map(e => e.name).join(",") + " @" + live.exercises[live.currentExoIndex].name);
  const A = "Presse à cuisses", B = "Leg curl", C = "Squat";
  const PART = process.env.PART; let p;

  if (PART === "series"){
    setup([A, B]); p = await open(); await launch(p);
    await p.fill("#set-row-0 .set-weight", "62.5"); await btn(p, "Ajouter une série"); await idle(p);
    ok(seen() === "1:50×10 2:50×10 3:50×10 4:50×10" && await p.inputValue("#set-row-0 .set-weight") === "62.5" && db.exercises[0].sets === 4, "série ajoutée, saisie en cours gardée : " + seen());
    await val(p, 0); await idle(p); ok(/^1:62.5×10✓/.test(seen()), "série 1 validée");
    await btn(p, "Modifier les séries"); await p.locator("#set-row-1 .le-ic.del").click(); await idle(p);
    ok(seen() === "1:62.5×10✓ 2:50×10 3:50×10" && db.exercises[0].sets === 3, "série 2 supprimée, numéros refaits : " + seen());
    await undo(p); await idle(p); ok(rows().length === 4 && seen().startsWith("1:62.5×10✓ 2:50"), "Annuler : remise " + seen());
    await p.locator("#set-row-0 .le-ic.del").click(); ok(await p.locator(".app-dialog[open]").count() === 1, "série déjà faite : confirmation"); await p.locator(".app-dialog[open] button:not(.ok)").first().click(); ok(rows().length === 4, "refusée : rien ne change");
    await p.locator("#set-row-0 .le-ic").first().click(); await idle(p); ok(!rows()[0].completed && rows()[0].completed_at === null && await p.locator("#set-row-0 .set-weight").isEnabled(), "Corriger : la série redevient modifiable");
    await p.fill("#set-row-0 .set-weight", "60"); await val(p, 0); await idle(p); ok(/^1:60×10✓/.test(seen()) && rows().length === 4, "corrigée et validée, sans double : " + seen());
    // ajout puis validation immédiate, réseau lent : une seule ligne
    p.ctx.lat = 400; await btn(p, "Ajouter une série"); await p.evaluate(() => { validateSet(4); }); await p.waitForTimeout(3500); await idle(p); p.ctx.lat = 10;
    ok(rows().length === 5 && rows()[4].completed, "ajoutée et validée aussitôt : une seule ligne " + seen()); await p.evaluate(() => { if (live.phase === "rest") skipRest(); });
    await launch(p); ok(await p.locator(".set-row").count() === 5 && await p.locator(".set-row.done").count() === 2, "après rechargement : même séance"); await p.context().close();
    // séries jamais enregistrées, échauffement ajouté
    setup([C], { virtual: true }); p = await open(); await launch(p); await btn(p, "Ajouter une série"); await idle(p); await launch(p); ok(rows().length === 4 && await p.locator(".set-row").count() === 4, "séance sans séries enregistrées : les 4 sont gardées " + rows().length); await p.context().close();
    setup([C]); p = await open(); await launch(p); await btn(p, "Ajouter l'échauffement"); const warm = await p.locator(".set-row").count() - 3; await btn(p, "Ajouter une série"); await btn(p, "Modifier les séries"); await p.locator("#set-row-0 .le-ic.del").click(); await idle(p);
    ok(warm > 1 && rows().filter(s => s.is_warmup).map(s => s.set_number).join() === Array.from({ length: warm - 1 }, (_, i) => i + 1).join() && rows().filter(s => !s.is_warmup).length === 4, "échauffement : numérotation à part"); await p.context().close();
    // dropset : la première série ne peut pas en être un
    setup([C], { drop: true }); p = await open(); await launch(p); await btn(p, "Modifier les séries"); await p.locator("#set-row-0 .le-ic.del").click(); await idle(p); ok(rows().length === 2 && !rows()[0].no_rest_before && rows()[1].no_rest_before, "dropset : première série redevenue normale"); await undo(p); await idle(p); ok(rows().map(s => +!!s.no_rest_before).join("") === "011", "Annuler : dropsets remis"); await p.context().close();
    // hors ligne
    setup([A, B]); p = await open(); await launch(p); p.ctx.cut = true; await p.ctx.setOffline(true); await btn(p, "Ajouter une série"); await p.waitForTimeout(500); await btn(p, "Modifier les séries"); await p.locator("#set-row-0 .le-ic.del").click(); await p.waitForTimeout(700); await btn(p, "Terminé"); await val(p, 2); await p.waitForTimeout(400);
    ok(await p.locator(".app-dialog[open]").count() === 0 && rows().length === 3, "hors ligne : pas d'erreur, rien d'envoyé"); p.ctx.cut = false; await p.ctx.setOffline(false); await p.waitForTimeout(4000);
    ok(rows().length === 3 && seen() === "1:50×10 2:50×10 3:50×10✓", "retour du réseau : tout est envoyé une fois " + seen()); await p.context().close();
  }
  if (PART === "exos"){
    db.workouts = []; setup([A, B]); p = await open(); await launch(p);
    await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-add").click(); await p.waitForTimeout(200);
    const top = await p.evaluate(() => { const e = document.querySelector("#exo-picker-q"), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + 20, r.y + 10)); }); ok(top, "choix d'exercice affiché au-dessus de la séance");
    await p.fill("#exo-picker-q", "squat"); await p.locator("#exo-picker-list [data-id]").first().click(); await p.waitForTimeout(500); await idle(p);
    ok(await names(p) === `${A},${B},${C} @${A}`, "ajouté à la fin, on reste où on était : " + await names(p)); const added = db.exercises.find(e => e.name === C);
    ok(added && added.position === 2 && added.sets === 3 && db.workout_sets.filter(s => s.exercise_id === added.id).length === 3, "enregistré avec 3 séries");
    await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-go", { hasText: C }).click(); ok(/@Squat$/.test(await names(p)), "toucher un exercice : on y va");
    await val(p, 0); await idle(p); await btn(p, "Ajouter ou supprimer un exercice"); ok(/Séries faites : 1 sur 3/.test(await p.locator("#le-dialog .on").innerText()), "avancement affiché"); await p.locator("#le-dialog .on .le-ic.del").click(); await p.waitForTimeout(500);
    ok(/déjà faites/.test(await p.locator(".app-dialog[open]").innerText()), "séries déjà faites : la question le dit"); await yes(p); await p.waitForTimeout(700); ok(await names(p) === `${A},${B} @${B}` && !db.exercises.some(e => e.name === C), "supprimé : " + await names(p));
    await undo(p); ok(await names(p) === `${A},${B},${C} @${B}` && db.workout_sets.filter(s => s.exercise_id === added.id && s.completed).length === 1, "Annuler : exercice et séries remis " + await names(p));
    // premier exercice supprimé pendant qu'on est sur le deuxième, temps gardé
    await p.evaluate(() => { live.exoMs[1] = 60000; }); await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-ic.del").first().click(); await p.waitForTimeout(400); await yes(p); await p.waitForTimeout(600);
    ok(await names(p) === `${B},${C} @${B}` && await p.evaluate(() => liveExoMs(0) >= 60000), "le temps suit son exercice"); await launch(p); ok((await names(p)).startsWith(`${B},${C}`), "après rechargement : même liste"); await p.context().close();
    // nouvel exercice créé
    setup([A]); p = await open(); await launch(p); await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-ic.del").click(); await p.waitForTimeout(300); ok(/seul exercice/.test(await p.locator(".app-dialog[open]").innerText()), "dernier exercice : pas supprimable"); await yes(p);
    await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-add").click(); await p.fill("#exo-picker-q", "Pistol <b>x</b>"); await p.locator("[data-m='Jambes']").click(); await p.locator("[data-create]").click(); await p.waitForTimeout(700); await idle(p);
    ok(db.exercises.some(e => e.name === "Pistol <b>x</b>") && await p.locator("#live-body b:text-is('x')").count() === 0, "exercice créé et ajouté, nom protégé"); await p.context().close();
    // superset : un membre supprimé, puis pendant le repos
    setup([A, B, C], { block: true }); p = await open(); await launch(p); await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-ic.del").nth(1).click(); await p.waitForTimeout(400); await yes(p); await p.waitForTimeout(600); ok(await p.locator(".block-live-banner").count() === 0, "superset à un seul exercice : plus de bandeau"); await undo(p); ok(await p.locator(".block-live-banner").count() === 1, "Annuler : superset remis"); await p.context().close();
    setup([A, B, C]); p = await open(); await launch(p); await p.evaluate(() => { live.exercises[0].loggedSets.length = 1; validateSet(0); }); await p.waitForTimeout(200); await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-ic.del").nth(1).click(); await p.waitForTimeout(400); await yes(p); await p.waitForTimeout(600);
    ok(/Ensuite : Squat/.test(await p.locator("#live-body").innerText()), "repos : l'exercice qui arrivait est supprimé, le suivant prend sa place"); await p.evaluate(() => skipRest()); ok(/@Squat$/.test(await names(p)), "puis on y arrive"); await p.context().close();
  }
  if (PART === "fin"){
    setup([A, B]); p = await open(); await launch(p); for (let i = 0; i < 2; i++) await val(p, i); await p.locator("#set-row-2 .set-validate").click(); await p.waitForTimeout(200);
    ok(await p.locator(".le-more .le-add").isVisible(), "repos après la dernière série : « Encore une série »"); await p.locator(".le-more .le-add").click(); await idle(p); ok(/@Presse/.test(await names(p)) && await p.locator(".set-row").count() === 4 && rows().length === 4, "retour sur l'exercice, 4e série prête");
    await val(p, 3); ok(/@Leg curl/.test(await names(p)), "puis exercice suivant"); for (let i = 0; i < 3; i++) await val(p, i); await p.waitForTimeout(300);
    ok(await p.locator(".live-summary").count() === 1, "écran de fin"); await p.locator(".le-more .le-add").click(); await idle(p); ok(await p.evaluate(() => live.phase === "log" && live.endTime === null) && rows(2).length === 4, "encore une série depuis l'écran de fin"); await val(p, 3); await p.waitForTimeout(200);
    await btn(p, "Ajouter ou supprimer un exercice"); await p.locator("#le-dialog .le-add").click(); await p.fill("#exo-picker-q", "fentes"); await p.locator("#exo-picker-list [data-id]").first().click(); await p.waitForTimeout(500); ok(/@Fentes$/.test(await names(p)) && await p.evaluate(() => live.phase === "log"), "exercice ajouté depuis l'écran de fin : on y va");
    await p.evaluate(() => goToSummary()); await p.locator("#live-footer .live-next-btn").click(); await p.waitForTimeout(600); ok(db.workouts[0].completed && db.workout_sets.filter(s => s.completed).length === 8, "séance terminée, 8 séries faites"); await p.context().close();
  }
  if (PART === "affichage") for (const o of [{ w: 320 }, { w: 390, theme: "dark" }, { w: 320, size: "xlarge" }, { w: 1280 }, { w: 390, lang: "en" }]){
    setup([A, "Développé militaire haltères assis sur banc incliné"]); p = await open(o); await launch(p); await val(p, 0);
    const n = Object.values(o).join("-"), shot = async s => { const bad = await p.evaluate(() => [document.documentElement.scrollWidth > innerWidth && "déborde", ...[...document.querySelectorAll("#live-body *, #le-dialog[open] *")].filter(e => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className), ...[...document.querySelectorAll(".le-btn, .le-ic, .le-go")].filter(e => e.offsetHeight && e.offsetHeight < 43.5).map(e => "petit " + e.className)].filter(Boolean));
      const txt = o.lang === "en" ? await p.evaluate(() => [...document.querySelectorAll(".le-bar, .le-exos, #le-dialog[open], .le-more")].map(e => e.innerText).join("\n")) : ""; ok(!bad.length && !/série|exercice\b|Touche|Ajouter|Fermer|Modifier/i.test(txt), `${n} ${s} ${bad.slice(0, 3)} ${/série|exercice\b|Touche|Ajouter|Fermer|Modifier/i.exec(txt) || ""}`);
      if (process.env.SHOTS){ if (s !== "liste") await p.evaluate(() => { const e = document.querySelector("#live-body .le-bar, #live-body .le-more"); if (e) e.scrollIntoView({ block: "end" }); }); await p.screenshot({ path: `${process.env.SHOTS}/${n}-${s}.png` }); } };
    await shot("seance"); await p.evaluate(() => leToggle()); await shot("modifier"); await p.evaluate(() => { leToggle(); leOpenExos(); }); await shot("liste"); await p.evaluate(() => { leDialog().close(); validateSet(1); }); await p.evaluate(() => { skipRest(); validateSet(2); }); await shot("repos"); await p.context().close();
  }
  ok(!errors.length, "aucune erreur " + [...new Set(errors)].slice(0, 3).join(" ; ")); await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
