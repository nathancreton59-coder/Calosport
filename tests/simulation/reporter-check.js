// Test de « Reporter une séance » (chantier 53, reschedule.js) : vrai code, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/reporter-check.js
// Chaque scénario tourne dans son propre processus (sa propre base), tous en même temps. SHOT_DIR=… pour des captures.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");

let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const at = (days, h = 18, m = 30) => { const d = new Date(); d.setHours(h, m, 0, 0); d.setDate(d.getDate() + days); return d; };
const key = d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const wid = n => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const exo = n => `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, "0")}`;
// list : [n°, nom, jours, options]
function setWorkouts(list){
  db.workouts = list.map(([n, name, days, o]) => ({ id: wid(n), user_id: UID, name, workout_type: "Force", duration_min: 45, scheduled_at: at(days).toISOString(), created_at: at(-20).toISOString(), completed: false, is_deload: false, notes: null, ...o }));
  db.exercises = list.map(([n]) => ({ id: exo(n), workout_id: wid(n), name: "Développé couché", sets: 3, reps: 10, rest_seconds: 60, position: 0, exercise_library_id: null }));
  db.workout_sets = [];
}
const W = n => db.workouts.find(w => w.id === wid(n));
const isAt = (n, days) => +new Date(W(n).scheduled_at) === +at(days);

let failAfter = Infinity; // nombre de modifications acceptées avant une panne du serveur
const patched = [];
async function route(r){
  const req = r.request(), u = new URL(req.url());
  if (u.pathname.endsWith("/workouts")){
    const o = u.searchParams.get("order") || "";
    if (o.startsWith("scheduled_at")) db.workouts.sort((a, b) => (new Date(a.scheduled_at) - new Date(b.scheduled_at)) * (/desc/.test(o) ? -1 : 1));
    if (req.method() === "PATCH"){
      if (failAfter <= 0) return r.fulfill({ status: 500, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"message":"panne"}' });
      failAfter--; patched.push({ id: u.searchParams.get("id"), body: JSON.parse(req.postData()), completed: u.searchParams.get("completed") });
    }
  }
  return api(r);
}

let browser; const errors = [];
async function open(lang = "fr", opts = {}){
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", serviceWorkers: opts.sw ? "allow" : "block", ...opts.ctx });
  await ctx.route(SB + "/**", route);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.addInitScript(([k, s, l, th]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); },
    ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, opts.theme || "light"]);
  db.profiles[0].theme_preference = opts.theme || "light";
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::|Reporter une séance|Hors ligne/.test(m.text())) errors.push(m.text()); });
  return page;
}
const idle = page => page.waitForLoadState("networkidle").then(() => page.waitForTimeout(400));
const go = async (page, p) => { await page.goto(BASE + p); await idle(page); };
const dlg = page => page.locator("dialog.rs-dialog");
const text = async loc => (await loc.innerText()).replace(/\s+/g, " ").trim();
const openDlg = async (page, btn) => { await page.locator(btn).click(); await dlg(page).waitFor({ timeout: 5000 }); };
const confirm = async page => { await dlg(page).locator("[data-a=go]").click(); await page.locator(".rs-toast").waitFor({ timeout: 8000 }); await idle(page); };
const shot = async (page, n) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); };
const fits = async (page, what) => {
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll("dialog.rs-dialog")].every(d => d.scrollWidth <= d.clientWidth + 1)), what + " : pas de débordement à 390 px");
};
const FRENCH = /séance|jour\b|jours|Reporter|Demain|suite|Annuler|manquée|reprendre|laisser/i;

const scenarios = {
  // Calculs purs : heure locale gardée aux deux changements d'heure, dates finales absolues
  async dates(){
    setWorkouts([[1, "Push", 0]]);
    const page = await open("fr", { ctx: { timezoneId: "Europe/Paris" } }); await go(page, "sport.html");
    const r = await page.evaluate(() => {
      const w = (id, iso) => ({ id, name: id, scheduled_at: iso });
      const oct = w("a", "2026-10-24T16:30:00.000Z"); // samedi 18:30 (été)
      const mar = w("b", "2027-03-27T17:30:00.000Z"); // samedi 18:30 (hiver)
      const list = [w("avant", "2026-10-20T16:30:00Z"), oct, w("c", "2026-10-26T06:00:00Z"), w("d", "2026-10-30T17:30:00Z")];
      return { oct: rsPlan(oct, "2026-10-25", false, [oct]), mar: rsPlan(mar, "2027-03-28", false, [mar]), suite: rsPlan(oct, "2026-10-26", true, list),
        back: rsPlan(oct, "2026-10-23", true, list), same: rsPlan(oct, "2026-10-24", true, list), diff: rsDayDiff("2026-10-24", "2026-10-26"), year: rsAddDays("2026-12-31", 1) };
    });
    ok(r.oct[0].to === "2026-10-25T17:30:00.000Z", "passage à l'heure d'hiver : 18:30 reste 18:30");
    ok(r.mar[0].to === "2027-03-28T16:30:00.000Z", "passage à l'heure d'été : 18:30 reste 18:30");
    ok(r.suite.map(x => x.id + x.to).join() === "a2026-10-26T17:30:00.000Z,c2026-10-28T06:00:00.000Z,d2026-11-01T17:30:00.000Z", "toute la suite : même nombre de jours, séance d'avant pas touchée");
    ok(r.back.length === 1, "séance avancée : la suite ne bouge pas");
    ok(!r.same.length && r.diff === 2 && r.year === "2027-01-01", "même jour : rien ; écarts et fin d'année");
  },

  // Séance du jour → demain, jour occupé, un autre jour
  async jour(){
    setWorkouts([[1, "Push du " + at(0).toLocaleDateString("fr-FR"), 0], [2, "Dos", 1], [3, "Jambes finies", 0, { completed: true }], [4, "Programme", 9]]);
    const page = await open(); await go(page, "sport.html");
    await openDlg(page, ".rs-hero-btn:not(#short-btn)");
    ok(await dlg(page).locator("[data-a=go]").isDisabled(), "rien de choisi : bouton inactif");
    ok(await dlg(page).locator(".rs-chip").count() === 2, "séance du jour : Demain / Un autre jour");
    await dlg(page).locator(".rs-chip").first().click();
    const info = await text(dlg(page));
    ok(/déjà une séance ce jour-là : « Dos »/.test(info), "jour occupé : prévenu");
    ok(/date écrite dans le nom/.test(info), "date dans le nom : prévenu");
    ok(!(await dlg(page).locator("[data-a=go]").isDisabled()), "jour occupé : on laisse choisir");
    await fits(page, "fenêtre"); await shot(page, "jour-occupe");
    ok(await dlg(page).locator("button").evaluateAll(l => l.every(b => b.getBoundingClientRect().height >= 44)), "boutons de la fenêtre ≥ 44 px");
    await dlg(page).locator("[data-day=pick]").click();
    ok(await dlg(page).locator("[data-a=go]").isDisabled(), "autre jour sans date : inactif");
    await dlg(page).locator("input[type=date]").fill(key(at(-1)));
    ok(await dlg(page).locator("[data-a=go]").isDisabled(), "date passée refusée");
    await dlg(page).locator("input[type=date]").fill(key(at(3)));
    ok(!/déjà une séance/.test(await text(dlg(page))), "jour libre : pas d'avertissement");
    const before = JSON.stringify(db.workouts.filter(w => w.id !== wid(1)));
    await confirm(page);
    ok(isAt(1, 3), "séance à J+3, même heure");
    ok(patched.length === 1 && Object.keys(patched[0].body).join() === "scheduled_at" && patched[0].completed === "eq.false", "une seule écriture, date seulement, jamais une séance terminée");
    ok(/^Push du/.test(W(1).name) && JSON.stringify(db.workouts.filter(w => w.id !== wid(1))) === before, "nom et autres séances inchangés");
    ok(/Aucune séance planifiée/.test(await text(page.locator("#workout-hero-container"))), "plus de séance du jour");
    // Terminée entre-temps (autre appareil)
    setWorkouts([[1, "Push", 0]]); await page.evaluate(() => loadSport());
    await openDlg(page, ".rs-hero-btn:not(#short-btn)"); await dlg(page).locator(".rs-chip").first().click();
    W(1).completed = true;
    await dlg(page).locator("[data-a=go]").click(); await page.locator(".app-dialog").waitFor();
    ok(/déjà été terminée/.test(await text(page.locator(".app-dialog"))) && isAt(1, 0), "terminée entre-temps : date inchangée, message clair");
  },

  // Toute la suite, puis panne au milieu et reprise sans double décalage
  async suite(){
    const set = () => setWorkouts([[1, "A", 0], [2, "B", 2], [3, "C", 4, { is_deload: true }], [4, "D", 7], [5, "Finie", 0, { completed: true }], [6, "Vieille", -12]]);
    set();
    const page = await open(); await go(page, "sport.html");
    await openDlg(page, ".rs-hero-btn:not(#short-btn)");
    ok(/Les 3 séances prévues après/.test(await text(dlg(page))), "nombre de séances suivantes affiché");
    await dlg(page).locator(".rs-shift input").check();
    await dlg(page).locator(".rs-chip").first().click();
    const info = await text(dlg(page));
    const last = at(8).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    ok(info.includes("4 séances vont bouger de 1 jour") && info.includes("la dernière le " + last), "avant de confirmer : combien et jusqu'à quand");
    ok(/décharge restent allégées/.test(info), "séance de décharge signalée");
    ok(/Décaler 4 séances/.test(info), "bouton « Décaler 4 séances »");
    await fits(page, "décaler la suite"); await shot(page, "suite");
    await confirm(page);
    ok(isAt(1, 1) && isAt(2, 3) && isAt(3, 5) && isAt(4, 8), "toutes décalées d'un jour");
    ok(isAt(5, 0) && isAt(6, -12) && W(3).is_deload, "terminée et ancienne pas touchées, décharge gardée");

    set(); await page.evaluate(() => loadSport()); await idle(page);
    failAfter = 2;
    await openDlg(page, ".rs-hero-btn:not(#short-btn)");
    await dlg(page).locator(".rs-shift input").check(); await dlg(page).locator(".rs-chip").first().click();
    await dlg(page).locator("[data-a=go]").click();
    await page.getByText("Ton dernier décalage s'est arrêté en route").waitFor({ timeout: 10000 });
    ok(isAt(1, 1) && isAt(2, 3) && isAt(3, 4) && isAt(4, 7), "panne au milieu : 2 séances sur 4 déplacées");
    await shot(page, "interrompu");
    await go(page, "sport.html");
    ok(/Décalage à finir/.test(await text(page.locator("#missed-card"))), "après rechargement : carte « Décalage à finir »");
    failAfter = 1; await page.locator("#missed-card .rs-btn.ok").click(); await page.locator(".app-dialog").waitFor();
    await page.locator(".app-dialog button").click();
    ok(isAt(3, 5) && isAt(4, 7), "deuxième panne : une de plus");
    failAfter = Infinity;
    W(4).scheduled_at = at(20).toISOString(); // changée à la main entre-temps
    await page.locator("#missed-card .rs-btn.ok").click(); await page.locator(".rs-toast").waitFor(); await idle(page);
    ok(isAt(1, 1) && isAt(2, 3) && isAt(3, 5), "repris : aucune séance décalée deux fois");
    ok(isAt(4, 20), "séance changée à la main entre-temps : laissée");
    ok(!(await page.locator("#missed-card").innerText()).trim(), "carte retirée");
  },

  // Carte « séance manquée »
  async manquee(){
    setWorkouts([[1, "Vieille", -9], [2, "Push", -4], [3, "Dos <b>x</b>", -2]]);
    const page = await open(); await go(page, "sport.html");
    const card = page.locator("#missed-card");
    ok(/Séance manquée : Dos <b>x<\/b>/.test(await text(card)), "dernière séance manquée affichée (nom protégé)");
    await fits(page, "page Sport"); await shot(page, "manquee");
    await card.locator(".rs-btn.ok").click(); await dlg(page).waitFor();
    ok(await dlg(page).locator(".rs-chip").count() === 3, "séance manquée : Aujourd'hui / Demain / Un autre jour");
    await dlg(page).locator(".rs-chip").first().click(); await confirm(page);
    ok(isAt(3, 0) && isAt(2, -4), "manquée remise à aujourd'hui");
    ok(/Dos/.test(await text(page.locator("#workout-hero-container"))), "elle devient la séance du jour");
    const n = db.workouts.length;
    ok(/Push/.test(await text(card)), "puis la précédente (moins de 7 jours)");
    await card.getByText("La laisser").click(); await go(page, "sport.html");
    ok(!(await card.innerText()).trim() && db.workouts.length === n && isAt(2, -4), "« La laisser » : masquée après rechargement, rien supprimé");
    setWorkouts([[4, "Push", -3], [5, "Push", -1, { completed: true }]]); await go(page, "sport.html");
    ok(!(await card.innerText()).trim(), "refaite depuis : pas de carte");
    setWorkouts([[6, "Push", -8]]); await go(page, "sport.html");
    ok(!(await card.innerText()).trim(), "plus de 7 jours : pas de carte");
    setWorkouts([[7, "Push", -3]]);
    db.profiles[0].pause_periods = [{ start: key(at(-1)), end: key(at(3)) }]; await go(page, "sport.html");
    ok(!(await card.innerText()).trim(), "mode pause : pas de carte");
    db.profiles[0].pause_periods = []; db.profiles[0].app_mode = "nutrition"; await go(page, "sport.html");
    ok(!(await card.isVisible()), "calories seules : carte masquée");
  },

  // Séance commencée : reprendre, ou reporter en gardant les séries
  async commencee(){
    const started = () => { db.workout_sets = [{ id: exo(90), exercise_id: exo(1), set_number: 1, weight_kg: 60, reps: 10, completed: true, is_warmup: false }, { id: exo(91), exercise_id: exo(1), set_number: 2, weight_kg: 60, reps: 10, completed: false, is_warmup: false }]; };
    setWorkouts([[1, "Push", -1], [2, "Autre", 0, { scheduled_at: at(0, 6).toISOString() }]]); started();
    const page = await open(); await go(page, "sport.html");
    ok(/Séance à finir : Push/.test(await text(page.locator("#missed-card"))) && /1 série déjà faite/.test(await text(page.locator("#missed-card"))), "carte : séance à finir");
    await page.locator("#missed-card .rs-btn.ok").click(); await dlg(page).waitFor();
    await shot(page, "commencee");
    await dlg(page).locator("[data-a=resume]").click(); await page.locator("#live-overlay.open").waitFor({ timeout: 10000 });
    ok(await page.evaluate(() => live.workout.name === "Push" && live.exercises[0].loggedSets[0].completed), "reprise : la bonne séance, série déjà faite gardée");
    ok(isAt(1, 0), "reprise : séance remise à aujourd'hui");
    // Depuis l'accueil
    setWorkouts([[2, "Autre", 0, { scheduled_at: at(0, 6).toISOString() }], [1, "Push", 0]]); started(); W(2).completed = true;
    await go(page, "index.html"); await openDlg(page, "#next-workout-move");
    await dlg(page).locator("[data-a=resume]").click(); await page.locator("#live-overlay.open").waitFor({ timeout: 15000 });
    ok(await page.evaluate(() => live.workout.name === "Push"), "reprise depuis l'accueil");
    await go(page, "sport.html"); await openDlg(page, ".rs-hero-btn:not(#short-btn)"); await dlg(page).locator("[data-a=move]").click();
    await dlg(page).locator(".rs-chip").first().click(); await confirm(page);
    ok(isAt(1, 1) && db.workout_sets.length === 2 && db.workout_sets[0].completed, "reportée quand même : séries gardées");
  },

  // Accueil et Calendrier
  async accueil(){
    setWorkouts([[1, "Push", 0], [2, "Dos", 2]]);
    const page = await open(); await go(page, "index.html");
    await page.locator("#block-workout").scrollIntoViewIfNeeded(); await fits(page, "accueil"); await shot(page, "accueil");
    await openDlg(page, "#next-workout-move"); await dlg(page).locator("[data-day=pick]").click();
    await dlg(page).locator("input[type=date]").fill(key(at(4))); await confirm(page);
    ok(isAt(1, 4) && await text(page.locator("#next-workout-title")) === "Dos", "accueil : la séance suivante prend la place");
    await openDlg(page, "#next-workout-move");
    ok(/Le lendemain/.test(await text(dlg(page))), "séance future : « Le lendemain »");
    await dlg(page).locator(".rs-chip").first().click(); await confirm(page);
    ok(isAt(2, 3), "séance future : un jour plus tard que prévu");
    setWorkouts([[1, "Push", 0], [2, "Faite", 0, { completed: true }]]); await go(page, "calendar.html");
    await page.locator(".cal-day.is-today").click();
    ok(await page.locator(".rs-day-btn").count() === 1, "calendrier : bouton seulement sur la séance planifiée");
    await fits(page, "calendrier"); await shot(page, "calendrier");
    await openDlg(page, ".rs-day-btn"); await dlg(page).locator(".rs-chip").first().click(); await confirm(page);
    ok(isAt(1, 1), "calendrier : reportée à demain");
    ok(!(await page.locator("#day-overlay.open").count()), "calendrier : jour refermé et mois relu");
    db.workouts = []; await go(page, "index.html");
    ok(!(await page.locator("#next-workout-move").isVisible()), "accueil sans séance : pas de bouton");
  },

  // Sans réseau : écritures gardées, affichage à la nouvelle date, un seul envoi
  async horsligne(){
    setWorkouts([[1, "Push", 0], [2, "Dos", 1], [3, "Jambes", 2]]);
    const page = await open("fr", { sw: true }); const ctx = page.context();
    await go(page, "sport.html"); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000);
    await go(page, "calendar.html"); await go(page, "index.html"); await go(page, "sport.html");
    await ctx.setOffline(true);
    const load = async p => { await page.goto(BASE + p); await page.waitForTimeout(2500); };
    await load("sport.html");
    await openDlg(page, ".rs-hero-btn:not(#short-btn)"); await dlg(page).locator(".rs-shift input").check();
    await dlg(page).locator(".rs-chip").first().click(); await dlg(page).locator("[data-a=go]").click();
    await page.locator(".rs-toast").waitFor(); await page.waitForTimeout(1200);
    ok(isAt(1, 0) && await page.evaluate(() => offlinePendingCount()) === 3, "hors ligne : 3 écritures en attente, rien envoyé");
    ok(/Aucune séance planifiée/.test(await text(page.locator("#workout-hero-container"))), "hors ligne : la séance du jour a disparu d'aujourd'hui");
    await load("index.html");
    const meta = await text(page.locator("#next-workout-meta"));
    ok(await text(page.locator("#next-workout-title")) === "Push" && meta.startsWith(at(1).toLocaleDateString("fr-FR", { weekday: "short" })), "hors ligne : prochaine séance de l'accueil à sa nouvelle date (" + meta + ")");
    // Une deuxième fois, toujours hors ligne : Push passe derrière Dos
    await openDlg(page, "#next-workout-move"); await dlg(page).locator("[data-day=pick]").click();
    await dlg(page).locator("input[type=date]").fill(key(at(5))); await dlg(page).locator("[data-a=go]").click();
    await page.locator(".rs-toast").waitFor(); await page.waitForTimeout(1500);
    ok(await text(page.locator("#next-workout-title")) === "Dos", "hors ligne : la suivante remonte sur l'accueil");
    await load("calendar.html");
    const days = await page.evaluate(() => monthWorkouts.map(w => w.name + localISODate(new Date(w.scheduled_at))));
    const month = d => key(d).slice(0, 7) === key(at(0)).slice(0, 7);
    const want = [["Dos", 2], ["Jambes", 3], ["Push", 5]].filter(x => month(at(x[1]))).map(x => x[0] + key(at(x[1])));
    ok(days.join() === want.join(), "hors ligne : calendrier à jour (" + days.join(", ") + ")");
    await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event("online")));
    for (let i = 0; i < 40 && await page.evaluate(() => offlinePendingCount()); i++) await page.waitForTimeout(250);
    ok(isAt(1, 5) && isAt(2, 2) && isAt(3, 3), "retour du réseau : bonnes dates en base");
    ok(patched.length === 4, "4 écritures envoyées, une seule fois chacune (" + patched.length + ")");
  },

  // Un jour jamais ouvert avec du réseau, une séance créée puis reportée hors ligne : règles d'offline.js
  async copies(){
    setWorkouts([[1, "Push", 0], [2, "Dos", 0, { scheduled_at: at(0, 20).toISOString() }]]);
    const page = await open(); await go(page, "sport.html"); await go(page, "calendar.html");
    await page.context().setOffline(true);
    const r = await page.evaluate(async ([a, b, today, tomorrow]) => {
      const list = (q) => q.then(x => (x.data || []).map(w => w.name).join());
      const all = () => supabaseClient.from("workouts").select("id, name, scheduled_at, completed, is_deload").eq("user_id", currentUser.id).eq("completed", false).order("scheduled_at", { ascending: false }).limit(500);
      const { data: c } = await supabaseClient.from("workouts").insert({ user_id: currentUser.id, name: "Neuve", scheduled_at: today, completed: false }).select().single();
      await supabaseClient.from("workouts").update({ scheduled_at: tomorrow }).eq("id", c.id);
      const first = await list(all());
      await supabaseClient.from("workouts").update({ completed: true }).eq("id", b);
      const second = await list(all());
      await supabaseClient.from("workouts").delete().eq("id", c.id);
      return { first, second, third: await list(all()) };
    }, [wid(1), wid(2), at(0).toISOString(), at(1).toISOString()]);
    ok(r.first === "Neuve,Dos,Push", "créée puis reportée hors ligne : dans l'ordre (" + r.first + ")");
    ok(r.second === "Neuve,Push", "terminée hors ligne : retirée des séances à faire (" + r.second + ")");
    ok(r.third === "Push", "supprimée hors ligne : retirée (" + r.third + ")");
  },

  // Anglais, thème sombre
  async anglais(){
    setWorkouts([[1, "Push", 0], [2, "Dos", 1], [3, "Jambes", 2], [4, "Bras", -1]]);
    const page = await open("en", { theme: "dark" }); await go(page, "sport.html");
    const card = await text(page.locator("#missed-card"));
    ok(!FRENCH.test(card) && /Missed workout: Bras|Missed workout : Bras/.test(card), "[en] carte : " + card);
    ok(/Move this workout/.test(await text(page.locator(".rs-hero-btn:not(#short-btn)"))), "[en] bouton de la séance du jour");
    await openDlg(page, ".rs-hero-btn:not(#short-btn)"); await dlg(page).locator(".rs-shift input").check(); await dlg(page).locator(".rs-chip").first().click();
    const d = (await text(dlg(page))).replace("Jambes", "");
    ok(!FRENCH.test(d) && /3 workouts will move by 1 day/.test(d), "[en] fenêtre : " + d);
    await fits(page, "[en] fenêtre"); await shot(page, "en-sombre");
    await dlg(page).locator(".rs-shift input").uncheck();
    ok(/already have a workout/.test(await text(dlg(page))), "[en] jour occupé");
    await confirm(page); ok(isAt(1, 1), "[en] reportée");
    await go(page, "calendar.html"); await page.locator(".cal-day.is-today").click(); await go(page, "index.html"); await shot(page, "en-accueil");
    ok(/^Move$/.test(await text(page.locator("#next-workout-move"))), "[en] bouton de l'accueil");
  },
};

(async () => {
  const one = process.argv[2];
  if (!one){ // tous les scénarios, 3 à la fois
    const names = Object.keys(scenarios); let bad = 0, total = 0;
    const next = async () => { for (let n; (n = names.shift());) await new Promise(res => {
      const p = spawn(process.execPath, [__filename, n]); let out = "";
      p.stdout.on("data", x => out += x); p.stderr.on("data", x => out += x);
      p.on("close", code => { console.log(`--- ${n}\n${out.trim()}`); total += (out.match(/^OK /gm) || []).length; if (code) bad++; res(); });
    }); };
    await Promise.all([next(), next(), next()]);
    console.log(bad ? `\n${bad} scénario(s) en échec` : `\nTout est OK (${total} contrôles)`);
    process.exit(bad ? 1 : 0);
  }
  browser = await chromium.launch();
  try { await scenarios[one](); } catch (e){ ok(false, "arrêt : " + e.message.split("\n").slice(0, 4).join(" ")); }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + [...new Set(errors)].slice(0, 4).join(" | ") : ""));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
