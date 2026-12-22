// Pseudo ou texte piégé d'un autre utilisateur (« script dans le pseudo ») : rien ne doit s'exécuter.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/xss-check.js
const { chromium } = require("playwright");
const { BASE, SB, UID, today, db, writes, RPC, api, session } = require("./fake-api");

const BAD = `x" onmouseover="window.__hack=1" title="<img src=x onerror='window.__hack=1'>`;
const now = new Date().toISOString(), W = "77777777-7777-4777-8777-777777777777";
const person = { id: W, user_id: W, friend_id: W, username: BAD, full_name: BAD, xp_total: 10, weekly_xp: 10, xp: 10 };
Object.assign(RPC, {
  search_users_by_username: [{ ...person, id: "88888888-8888-4888-8888-888888888888" }],
  get_friends_list: ["incoming", "outgoing", "accepted"].map((d, i) => ({ ...person, friendship_id: W.slice(0, -1) + i, status: d === "accepted" ? "accepted" : "pending", direction: d, is_incoming_request: d === "incoming" })),
  get_friends_weekly_xp: [person],
  get_feed: [{ ...person, workout_id: W, scheduled_at: now, muscle_groups: BAD, exercise_names: BAD, volume_kg: 1 }],
  get_workout_comments: [{ ...person, body: BAD, created_at: now }],
  get_shared_workouts: [{ id: W, kind: "program", title: BAD, sender_name: BAD, created_at: now, payload: { days: [{ name: BAD, exercises: [{ name: BAD, sets: [{ reps: 5 }] }] }] } }],
  get_shared_recipes: [{ id: W, title: BAD, sender_name: BAD, created_at: now, payload: { nom: BAD, parts: 1, items: [{ name: BAD, weight_g: 1 }], steps: [BAD] } }],
  get_my_challenges: [{ id: W, challenge_id: W, title: BAD, metric: "xp", start_date: now.slice(0, 10), end_date: now.slice(0, 10), creator_name: BAD, status: "accepted", my_status: "accepted", participants: [] }],
  get_shopping_share: { share: null, invitations: [{ share_id: W, owner_name: BAD }] },
});
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const bye = setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 55000); bye.unref();
  await Promise.all(["social.html", "social.html?tab=defis", "recettes.html", "sport.html", "calories.html"].map(async p => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s]) => localStorage.setItem(k, s), ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
    const page = await ctx.newPage(); await page.goto(BASE + p); await page.waitForTimeout(3000);
    let seen = "";
    const collect = async () => { seen += await page.evaluate(() => document.body.innerText); };
    await collect();
    if (p === "social.html"){
      await page.evaluate(w => toggleComments(w), W); await page.waitForTimeout(500); await collect();
      await page.evaluate(() => switchSocialTab("amis")); await page.waitForTimeout(800); await collect();
      await page.locator("#search-input").fill("abc"); await page.locator("#search-input").press("Enter"); await page.waitForTimeout(1200);
      const n = await page.locator("[data-u]").count(); ok(n === 1, "recherche d'amis : le pseudo piégé est affiché");
      ok(await page.locator("[data-u]").first().getAttribute("data-u") === "abc", "recherche d'amis : la demande part avec le texte tapé");
      await page.evaluate(() => switchSocialTab("classement")).catch(() => {}); await page.waitForTimeout(800); await collect();
    }
    const r = await page.evaluate(() => ({ hack: !!window.__hack,
      attr: [...document.querySelectorAll("*")].filter(e => (e.getAttribute("onmouseover") || "").includes("__hack") || (e.getAttribute("onerror") || "").includes("__hack")).map(e => e.outerHTML.slice(0, 120)) }));
    ok(!r.hack && !r.attr.length, `${p} : aucun code injecté ${r.attr.join(" ")}`);
    console.log(`     ${p} : texte piégé affiché ${seen.split("__hack").length - 1} fois`);
    await ctx.close();
  }));
  // Séance piégée copiée depuis un ami, puis pages qui la réaffichent
  const IMG = "<img src onerror=__hack=1>", ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
  RPC.get_shared_workouts = [{ id: W, kind: "workout", title: "x", sender_name: "x", created_at: now, payload: { days: [{ name: "Copie", type: IMG, exercises: [
    { name: '"><img src=x onerror="window.__hack=1">', muscle: IMG, sets: [{ reps: 5, kg: 50 }] }, { name: "constructor", muscle: "constructor", sets: [{ reps: 5, kg: 50 }] }, { name: "__proto__", muscle: "__proto__", sets: [{ reps: 5, kg: 50 }] }] }] } }];
  await ctx.route(SB + "/**", api);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.addInitScript(([k, s]) => localStorage.setItem(k, s), ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message)); pg.on("dialog", d => d.accept());
  await pg.goto(BASE + "social.html"); await pg.waitForTimeout(2000);
  await pg.evaluate(id => { swCopy(id, -1, document.querySelector(".sw-card .accept")); }, W); await pg.waitForTimeout(2000);
  const copied = db.workouts.find(w => w.name === "Copie");
  ok(!!copied && copied.workout_type === "Force", "séance piégée copiée, type remplacé par un texte simple");
  // Ligne déjà copiée avant la correction : on remet le texte piégé en base
  if (copied){ copied.workout_type = IMG; copied.scheduled_at = today.toISOString(); db.exercise_library.filter(x => x.user_id).forEach(x => { x.muscle_group = x.name === "constructor" || x.name === "__proto__" ? x.name : IMG; x.equipment = IMG; }); }
  db.workouts = copied ? [copied] : [];
  await pg.goto(BASE + "sport.html"); await pg.waitForTimeout(2500);
  ok(!(await pg.evaluate(() => window.__hack)), "Sport : rien d'exécuté");
  ok(!(await pg.evaluate(() => { const s = document.createElement("div"); s.innerHTML = "<select>" + exerciseSelectOptionsHtml() + "</select>"; return !!s.querySelector("img"); })), "menu d'exercices : rien d'injecté");
  // Le questionnaire « forme du jour » peut s'afficher avant : on le passe
  await pg.evaluate(() => { window.__err = ""; launchLiveSession().catch(e => { window.__err = e.message; }); });
  await pg.waitForTimeout(1500);
  await pg.locator('[data-act="skip"]').click({ timeout: 3000 }).catch(() => {});
  await pg.waitForTimeout(1500);
  const started = await pg.evaluate(() => window.__err || document.getElementById("live-overlay").classList.contains("open"));
  ok(started === true, "séance avec « constructor » et « __proto__ » : démarre (" + started + ")");
  if (copied){ copied.completed = true; db.workout_sets.forEach(s => { s.completed = true; s.completed_at = now; }); }
  for (const p of ["progress.html", "library.html", "monthly-report.html"]){
    await pg.goto(BASE + p); await pg.waitForTimeout(2200);
    if (p === "library.html") await pg.evaluate(() => { [...document.querySelectorAll("button")].filter(b => /xercice/.test(b.textContent)).forEach(b => b.click()); }), await pg.waitForTimeout(600);
    ok(!(await pg.evaluate(() => window.__hack || !!document.querySelector("img[src=''],img[src=x]"))), p + " : rien d'exécuté");
  }
  ok(!errs.length, "aucune erreur JS " + errs.slice(0, 3).join(" | "));
  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
