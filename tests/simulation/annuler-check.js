// Test « Annuler une suppression » (chantier 52, undo.js) : vrai supabase.js, fausse API en mémoire (aucune vraie base).
// Quatre parties indépendantes, lancées en même temps (PART=1 à 4 pour une seule).
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/annuler-check.js  (SHOTS=dossier pour les captures)
const { spawn } = require("child_process");
const PART = Number(process.env.PART || 0);
if (!PART){
  Promise.all([1, 2, 3, 4].map(n => new Promise(res => {
    let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: String(n) } });
    c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", code => { console.log(out); res(code); });
  }))).then(codes => { const bad = codes.filter(c => c !== 0).length; console.log(bad ? `=== ${bad} PARTIE(S) EN ÉCHEC` : "=== LES 4 PARTIES SONT OK"); process.exit(bad ? 1 : 0); });
  return;
}
const { chromium } = require("playwright");
const { BASE, SB, UID, today, db, api, session } = require("./fake-api.js");
const id = (n) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;
const at = (d) => { const x = new Date(today); x.setDate(x.getDate() + d); return x.toISOString(); };
const W1 = id(1), W2 = id(2), W3 = id(3);

function seed(){
  db.workouts = [
    { id: W1, user_id: UID, name: "Pecs du jour", workout_type: "Force", duration_min: 60, calories_burned: null, scheduled_at: at(0), completed: false, created_at: at(-1), is_deload: false, notes: "Note <b>1</b>" },
    { id: W2, user_id: UID, name: "Jambes faites", workout_type: null, duration_min: 45, calories_burned: 300, scheduled_at: new Date(Date.now() - 60000).toISOString(), completed: true, created_at: at(-2), is_deload: true, notes: null },
    { id: W3, user_id: UID, name: "Dos prévu", workout_type: null, duration_min: 30, calories_burned: null, scheduled_at: at(1), completed: false, created_at: at(-1), is_deload: false, notes: null },
  ];
  db.workout_blocks = [{ id: id(10), workout_id: W1, block_type: "superset", rounds: 3, rest_between_rounds: 90, position: 0 },
    { id: id(11), workout_id: W2, block_type: "circuit", rounds: 2, rest_between_rounds: 60, position: 1 }];
  const ex = (n, w, name, pos, block) => ({ id: id(n), workout_id: w, name, sets: 3, reps: 10, position: pos, done: false, exercise_library_id: null, rest_seconds: 60, block_id: block || null, block_order: block ? pos : null });
  db.exercises = [ex(20, W1, "Développé couché", 0, id(10)), ex(21, W1, "Tirage", 1, id(10)), ex(22, W1, "Dips", 2), ex(23, W2, "Squat", 0, id(11)), ex(24, W2, "Fentes", 1, id(11)), ex(25, W3, "Rowing", 0)];
  const st = (n, e, k) => ({ id: id(n), exercise_id: e, set_number: k, weight_kg: 62.5, reps: 8, completed: true, completed_at: at(-1), is_warmup: k === 1, rpe: 8, no_rest_before: false, distance_km: null, duration_sec: null });
  db.workout_sets = [st(30, id(21), 1), st(31, id(23), 1), st(32, id(23), 2), st(33, id(24), 1)];
  db.readiness_logs = [{ id: id(40), user_id: UID, workout_id: W2, logged_at: at(-1), sleep: 3, energy: 3, soreness: 3, lightened: null }];
  db.workout_comments = [{ id: id(50), workout_id: W2, user_id: UID, body: "Bravo", created_at: at(-1) }];
  db.meals = [["Riz blanc cuit", 200], ["Poulet <img src=x>", 150], ["Pomme", 120]].map(([name, g], i) => ({ id: id(60 + i), user_id: UID, name, meal_type: "dejeuner", calories: 260 + i, protein_g: 5.4, carbs_g: 56, fat_g: 0.6, logged_at: new Date(Date.now() - (i + 1) * 60000).toISOString(), food_library_id: i ? null : "44444444-4444-4444-8444-444444444444", weight_g: g }));
}
const TABLES = ["workouts", "workout_blocks", "exercises", "workout_sets", "readiness_logs", "meals"];
const stable = (r) => JSON.stringify(Object.keys(r).sort().map(k => [k, r[k]]));
const snap = () => JSON.stringify(TABLES.map(t => (db[t] || []).map(stable).sort()));
const PARENT = { workout_blocks: ["workouts", "workout_id"], exercises: ["workouts", "workout_id"], workout_sets: ["exercises", "exercise_id"], workout_comments: ["workouts", "workout_id"] };
// Ce que la vraie base fait seule : effacements en cascade
function cascade(){
  const has = (t, i) => (db[t] || []).some(x => x.id === i);
  for (const t of ["workout_blocks", "exercises", "workout_comments", "workout_sets"]) db[t] = (db[t] || []).filter(r => has(PARENT[t][0], r[PARENT[t][1]]));
  db.readiness_logs.forEach(r => { if (r.workout_id && !has("workouts", r.workout_id)) r.workout_id = null; });
}
let refuse = null, dead = false, loseDelete = false, noCopy = null; const log = [];
async function server(route){
  const req = route.request(), u = new URL(req.url()), m = req.method(), t = u.pathname.split("/").pop();
  if (dead) return route.abort("failed");
  if (u.pathname.startsWith("/rest/v1/") && !u.pathname.includes("/rpc/") && m !== "OPTIONS"){
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };
    if (m !== "GET" && m !== "HEAD") log.push(m + " " + t);
    if (refuse === t && m === "POST") return route.fulfill({ status: 403, headers: cors, contentType: "application/json", body: '{"message":"refusé"}' });
    if (m === "GET" && /count=exact/.test(req.headers()["prefer"] || "")){
      if (noCopy === t) return route.fulfill({ status: 403, headers: cors, contentType: "application/json", body: '{"message":"illisible"}' });
      const [col, v] = [...u.searchParams].find(([k]) => ["id", "exercise_id", "workout_id"].includes(k)) || [];
      if (col){
        const ids = v.replace(/^\w+\.\(?|\)$/g, "").split(",").map(x => x.replace(/"/g, ""));
        const all = (db[t] || []).filter(r => ids.includes(r[col])).sort((a, b) => a.id < b.id ? -1 : 1);
        const off = +(u.searchParams.get("offset") || 0), page = all.slice(off, off + Math.min(1000, +(u.searchParams.get("limit") || 1000)));
        const cols = u.searchParams.get("select");
        return route.fulfill({ status: 200, contentType: "application/json", headers: { ...cors, "content-range": `${page.length ? off + "-" + (off + page.length - 1) : "*"}/${all.length}` }, body: JSON.stringify(cols === "*" ? page : page.map(r => ({ id: r.id }))) });
      }
    }
    if (m === "POST" && PARENT[t]){
      const rows = [].concat(JSON.parse(req.postData()));
      if (rows.some(r => !db[PARENT[t][0]].some(x => x.id === r[PARENT[t][1]]))) return route.fulfill({ status: 409, headers: cors, contentType: "application/json", body: '{"code":"23503"}' });
    }
    if (m === "DELETE" && loseDelete){ loseDelete = false; const i = u.searchParams.get("id").slice(3); db[t] = db[t].filter(r => r.id !== i); cascade(); return route.abort("failed"); }
  }
  await api(route);
  if (m === "DELETE") cascade();
}

let fails = 0; const ok = (c, msg) => { console.log((c ? "OK    " : "ÉCHEC ") + msg); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const errors = [];
  async function open(opts = {}){
    const ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 844 }, locale: "fr-FR", hasTouch: !opts.w, colorScheme: opts.dark ? "dark" : "light" });
    await ctx.route(SB + "/**", server);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, dark, lang]) => { if (location.protocol === "about:") return; if (!localStorage.getItem(k)) localStorage.setItem(k, s); if (lang) localStorage.setItem("calosport-lang", lang); if (dark){ localStorage.setItem("calosport-theme-pref", "dark"); localStorage.setItem("calosport-theme-resolved", "dark"); } },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), !!opts.dark, opts.lang || ""]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(page.url().split("/").pop() + " : " + e.message));
    return { ctx, page };
  }
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  const go = async (p, u) => { await p.goto(BASE + u); await p.waitForTimeout(2500); };
  const msg = (p) => p.evaluate(() => { const b = document.getElementById("undo-bar"); return b && !b.classList.contains("off") ? b.querySelector(".undo-msg").textContent : ""; });
  const waitMsg = (p, re) => p.waitForFunction(r => { const b = document.getElementById("undo-bar"); return b && !b.classList.contains("off") && new RegExp(r).test(b.querySelector(".undo-msg").textContent); }, re, { timeout: 12000 }).then(() => true, () => false);
  const undo = (p) => p.click("#undo-bar .undo-btn");
  const dialog = (p) => p.locator("dialog.app-dialog[open]").count();
  const yes = async (p) => { const d = p.locator("dialog.app-dialog[open]"); await d.waitFor({ timeout: 8000 }); const t = await d.locator("p").innerText(); await d.locator("button.ok").click(); return t; };
  const empty = async (p) => { for (let i = 0; i < 60 && await p.evaluate(() => offlinePendingCount()); i++) await p.waitForTimeout(250); return p.evaluate(() => offlinePendingCount()); };
  const DEL = (i) => `.food-delete[onclick*="${id(i)}"]`;

  const { ctx, page } = await open();
  let before;
  if (PART === 1){
  console.log("— En ligne : aliment"); seed(); before = snap();
  await go(page, "calories.html");
  await page.click(DEL(60));
  ok(await waitMsg(page, "^Aliment supprimé$") && !await dialog(page), "bandeau, sans question");
  ok(!db.meals.some(m => m.id === id(60)), "supprimé tout de suite sur le serveur");
  await page.waitForTimeout(500); await shot(page, "aliment-clair");
  const geo = await page.evaluate(() => { const b = document.getElementById("undo-bar").getBoundingClientRect(), n = document.querySelector(".bottom-nav").getBoundingClientRect(), k = document.querySelector("#undo-bar .undo-btn").getBoundingClientRect(); return { above: b.bottom <= n.top, inside: b.left >= 0 && b.right <= innerWidth, h: k.height, role: document.querySelector("#undo-bar .undo-msg").getAttribute("role") }; });
  ok(geo.above && geo.inside && geo.h >= 44 && geo.role === "status", "au-dessus de la barre du bas, bouton ≥ 44 px, role=status " + JSON.stringify(geo));
  await undo(page);
  ok(await waitMsg(page, "remis en place") && snap() === before, "Annuler : ligne identique");
  await page.waitForTimeout(800);
  ok(await page.locator(DEL(60)).count() === 1, "aliment de nouveau affiché");
  ok(!/De retour en ligne/.test(await page.evaluate(() => { const b = document.getElementById("offline-banner"); return b && !b.hidden ? b.textContent : ""; })), "pas de faux message « de retour en ligne »");

  await page.waitForTimeout(4500); await page.mouse.move(5, 5);
  await page.click(DEL(60)); await waitMsg(page, "^Aliment supprimé$"); await page.mouse.move(5, 5);
  await page.waitForTimeout(4300); const still = await msg(page); await page.waitForTimeout(1600);
  ok(still && !await msg(page), "bandeau visible 5 secondes puis fermé");
  ok(!db.meals.some(m => m.id === id(60)), "sans Annuler : bien supprimé");

  console.log("— Deux suppressions à la suite"); seed(); await go(page, "calories.html");
  await page.click(DEL(60)); await waitMsg(page, "^Aliment supprimé$"); await page.waitForTimeout(600);
  await page.click(DEL(61)); await page.waitForTimeout(1200); await undo(page); await waitMsg(page, "remis en place");
  ok(db.meals.map(m => m.id).sort().join() === [id(61), id(62)].join(), "seule la dernière revient, la première reste supprimée");

  console.log("— Clavier"); seed(); await go(page, "calories.html");
  await page.focus(DEL(60)); await page.keyboard.press("Enter"); await waitMsg(page, "^Aliment supprimé$");
  ok(await page.evaluate(() => document.activeElement.className === "undo-btn"), "le bouton Annuler reçoit le curseur du clavier");
  await page.keyboard.press("Enter");
  ok(await waitMsg(page, "remis en place") && db.meals.length === 3, "Entrée annule la suppression");

  console.log("— Plus de 1 000 séries"); seed();
  for (let i = 0; i < 1203; i++) db.workout_sets.push({ ...db.workout_sets[1], id: id(100000 + i), set_number: i });
  before = snap(); await go(page, "sport.html");
  await page.click(`.history-delete[onclick*="${W2}"]`); await yes(page); await waitMsg(page, "^Séance supprimée$");
  ok(db.workout_sets.length === 1, "tout supprimé"); await undo(page);
  ok(await waitMsg(page, "remis en place") && snap() === before, "1 206 séries remises, aucune ne manque");

  console.log("— Copie illisible"); seed(); noCopy = "workout_sets"; await go(page, "sport.html");
  await page.click(`.exo-delete[onclick*="${id(22)}"]`); await yes(page); await page.waitForTimeout(1500);
  ok(!db.exercises.some(e => e.id === id(22)) && !await msg(page), "question posée, supprimé, pas d'Annuler proposé"); noCopy = null;

  }
  if (PART === 2){
  console.log("— En ligne : exercice et séances"); seed(); before = snap(); await go(page, "sport.html");
  await page.click(`.exo-delete[onclick*="${id(22)}"]`);
  ok(await waitMsg(page, "^Exercice supprimé$") && !await dialog(page), "exercice sans série : pas de question");
  await undo(page); ok(await waitMsg(page, "remis en place") && snap() === before, "exercice remis à l'identique");
  await page.waitForTimeout(800);
  await page.click(`.exo-delete[onclick*="${id(21)}"]`);
  ok(/séries déjà faites/.test(await yes(page)), "exercice avec une série faite : question posée");
  await waitMsg(page, "^Exercice supprimé$"); ok(!db.workout_sets.some(s => s.id === id(30)), "exercice et série supprimés");
  await undo(page); ok(await waitMsg(page, "remis en place") && snap() === before, "exercice (dans son bloc) et série remis à l'identique");
  await page.waitForTimeout(800);
  await page.click(".hero-delete"); ok(!/amis/.test(await yes(page)), "séance prévue : question simple");
  await waitMsg(page, "^Séance supprimée$");
  ok(!db.exercises.some(e => e.workout_id === W1) && !db.workout_blocks.some(b => b.workout_id === W1), "séance, blocs, exercices supprimés");
  await undo(page); ok(await waitMsg(page, "remis en place") && snap() === before, "séance avec blocs et séries remise à l'identique");
  await page.waitForTimeout(800);
  await page.click(`.history-delete[onclick*="${W2}"]`);
  ok(/réactions et commentaires de tes amis seront perdus, même si tu annules/.test(await yes(page)), "séance terminée : la question dit ce qui ne reviendra pas");
  await waitMsg(page, "^Séance supprimée$"); await undo(page);
  ok(await waitMsg(page, "remis en place") && snap() === before, "séance terminée remise à l'identique, lien avec la forme du jour compris");
  ok(db.workout_comments.length === 0, "(les commentaires, eux, sont perdus comme annoncé)");

  console.log("— Calendrier et accueil"); seed(); before = snap(); await go(page, "calendar.html");
  await page.locator(".cal-day.is-today").click(); await page.click(`.dw-btn.danger[onclick*="${W1}"]`); await yes(page);
  await waitMsg(page, "^Séance supprimée$"); await page.waitForTimeout(800); await shot(page, "calendrier-clair");
  await undo(page); ok(await waitMsg(page, "remis en place") && snap() === before, "calendrier : séance remise");
  await page.waitForTimeout(800); ok(await page.locator(`.dw-btn.danger[onclick*="${W1}"]`).count() === 1, "calendrier : fenêtre du jour à jour");
  await go(page, "index.html"); const next = await page.evaluate(() => window.nextWorkoutId);
  await page.click("#next-workout-delete"); await yes(page); await waitMsg(page, "^Séance supprimée$");
  ok(!db.workouts.some(w => w.id === next), "accueil : supprimée"); await page.waitForTimeout(800); await shot(page, "accueil-clair");
  await undo(page); ok(await waitMsg(page, "remis en place") && snap() === before, "accueil : séance remise");

  }
  if (PART === 3){
  console.log("— Remise en place refusée par le serveur"); seed(); before = snap(); await go(page, "sport.html");
  await page.click(".hero-delete"); await yes(page); await waitMsg(page, "^Séance supprimée$");
  refuse = "exercises"; await undo(page);
  ok(await waitMsg(page, "pas terminée"), "l'échec est dit, avec Réessayer"); await page.waitForTimeout(300); await shot(page, "echec-clair");
  await undo(page); ok(await waitMsg(page, "pas marché"), "nouvel échec : toujours possible de réessayer");
  await go(page, "index.html"); ok(await waitMsg(page, "pas terminée"), "page quittée : la copie est gardée, Réessayer revient");
  refuse = null; await undo(page);
  ok(await waitMsg(page, "remis en place") && snap() === before, "Réessayer : tout est remis à l'identique");
  await go(page, "sport.html"); await page.click(".hero-delete"); await yes(page); await waitMsg(page, "^Séance supprimée$");
  refuse = "exercises"; await undo(page); await waitMsg(page, "pas terminée"); await page.click("#undo-bar .undo-drop"); await yes(page); await page.waitForTimeout(1500);
  ok(!db.workouts.some(w => w.id === W1) && !await msg(page), "Abandonner : rien ne reste à moitié remis"); refuse = null;

  console.log("— Réseau coupé au mauvais moment"); seed(); before = snap(); await go(page, "calories.html");
  loseDelete = true; await page.click(DEL(60)); await waitMsg(page, "^Aliment supprimé$");
  ok(!db.meals.some(m => m.id === id(60)), "suppression faite, réponse perdue"); await undo(page); await page.waitForTimeout(1000);
  await page.evaluate(() => offlineFlush()); ok(await empty(page) === 0 && snap() === before, "Annuler : remis à l'identique après renvoi");
  await go(page, "sport.html"); await page.click(".hero-delete"); await yes(page); await waitMsg(page, "^Séance supprimée$");
  dead = true; await undo(page);
  ok(await waitMsg(page, "dès le retour du réseau"), "réseau mort au moment d'annuler : c'est noté");
  ok(!db.workouts.some(w => w.id === W1), "rien d'à moitié remis sur le serveur"); await page.goto("about:blank"); dead = false;
  await go(page, "index.html"); ok(await empty(page) === 0 && snap() === before, "page fermée puis rouverte : remise en place terminée");
  await go(page, "calories.html"); dead = true; await page.click(DEL(61)); await waitMsg(page, "^Aliment supprimé$"); dead = false;
  ok(db.meals.length === 3, "serveur injoignable : suppression retenue"); await undo(page); await waitMsg(page, "remis en place");
  await page.evaluate(() => offlineFlush()); ok(await empty(page) === 0 && snap() === before && !log.slice(-1)[0].startsWith("DELETE meals") , "Annuler : rien n'a bougé");

  }
  if (PART === 4){
  console.log("— Hors ligne"); seed(); before = snap();
  await page.goto(BASE + "index.html"); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForTimeout(1500);
  for (const p of ["calories.html", "sport.html"]) await go(page, p);
  await ctx.setOffline(true); log.length = 0; await go(page, "calories.html");
  await page.click(DEL(60)); ok(await waitMsg(page, "^Aliment supprimé$"), "aliment : bandeau hors ligne"); await page.waitForTimeout(600); await shot(page, "hors-ligne-clair");
  ok(await page.locator(DEL(60)).count() === 0, "aliment retiré de la liste");
  const over = await page.evaluate(() => { const a = document.getElementById("undo-bar").getBoundingClientRect(), b = document.getElementById("offline-banner").getBoundingClientRect(); return a.bottom <= b.top; });
  ok(over, "les deux bandeaux ne se chevauchent pas");
  await undo(page); ok(await waitMsg(page, "remis en place"), "annulé hors ligne"); await page.waitForTimeout(600);
  ok(await page.locator(DEL(60)).count() === 1 && await page.evaluate(() => offlinePendingCount()) === 0, "aliment réaffiché, plus rien à envoyer");
  await go(page, "sport.html"); await page.click(".hero-delete"); await yes(page); await waitMsg(page, "^Séance supprimée$"); await undo(page); await waitMsg(page, "remis en place"); await page.waitForTimeout(800);
  ok(await page.locator(".exo-item").count() === 3, "séance réaffichée hors ligne avec ses exercices");
  await page.click(`.exo-delete[onclick*="${id(22)}"]`); await yes(page); await waitMsg(page, "^Exercice supprimé$"); await undo(page); await waitMsg(page, "remis en place");
  await ctx.setOffline(false); await page.waitForTimeout(2500);
  ok(await empty(page) === 0 && snap() === before && !log.some(l => l.startsWith("DELETE")), "retour du réseau : état de départ, aucune suppression partie");
  // Hors ligne sans annuler, puis page quittée pendant le bandeau
  await ctx.setOffline(true); await go(page, "calories.html"); await page.click(DEL(60)); await waitMsg(page, "^Aliment supprimé$"); await go(page, "sport.html");
  await ctx.setOffline(false); await page.waitForTimeout(1500);
  ok(await empty(page) === 0 && !db.meals.some(m => m.id === id(60)) && db.meals.length === 2, "page quittée sans annuler : la suppression part au retour du réseau");
  // Deux à la suite hors ligne, réseau revenu pendant le bandeau
  await go(page, "calories.html"); await ctx.setOffline(true); await page.click(DEL(61)); await waitMsg(page, "^Aliment supprimé$"); await page.waitForTimeout(500);
  await page.click(DEL(62)); await page.waitForTimeout(700); await ctx.setOffline(false); await page.waitForTimeout(1200);
  ok(await page.locator(DEL(62)).count() === 0, "réseau revenu pendant le bandeau : l'aliment ne réapparaît pas tout seul");
  await undo(page); await waitMsg(page, "remis en place"); await empty(page);
  ok(db.meals.map(m => m.id).join() === id(62), "première supprimée, seconde gardée");
  }
  await ctx.close();

  if (PART === 1){
  console.log("— Thème sombre, ordinateur, anglais"); seed(); db.profiles[0].theme_preference = "dark";
  const d = await open({ dark: true }); await go(d.page, "calories.html"); await d.page.click(DEL(60)); await waitMsg(d.page, "supprimé"); await d.page.waitForTimeout(500); await shot(d.page, "aliment-sombre");
  const dk = await d.page.evaluate(() => { const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }; const s = getComputedStyle(document.getElementById("undo-bar")); const a = lum(s.backgroundColor), b = lum(s.color); return { dark: lum(getComputedStyle(document.body).backgroundColor) < 0.1, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) }; });
  ok(dk.dark && dk.ratio >= 4.5, "thème sombre : bandeau lisible (contraste " + dk.ratio.toFixed(1) + ")");
  db.profiles[0].theme_preference = "light"; await d.ctx.close();
  seed(); const e = await open({ w: 1280, h: 800, lang: "en" }); await go(e.page, "sport.html"); await e.page.click(`.exo-delete[onclick*="${id(22)}"]`);
  ok(await waitMsg(e.page, "^Exercise deleted$") && await e.page.locator("#undo-bar .undo-btn").innerText() === "Undo", "anglais : « Exercise deleted · Undo »"); await e.page.waitForTimeout(500); await shot(e.page, "ordinateur-anglais");
  await undo(e.page); ok(await waitMsg(e.page, "It's back"), "anglais : message de retour"); await e.page.waitForTimeout(800);
  await e.page.click(`.history-delete[onclick*="${W2}"]`); ok(/friends' reactions and comments will be lost/.test(await yes(e.page)), "anglais : question traduite"); await e.ctx.close();
  }

  console.log("\nErreurs JS : " + (errors.length ? "\n  " + [...new Set(errors)].join("\n  ") : "aucune")); if (errors.length) fails++;
  console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTOUT OK");
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
