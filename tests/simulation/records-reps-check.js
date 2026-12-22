// Records par nombre de répétitions (chantier 61) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/records-reps-check.js
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api");
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const DAY = 86400000, BAD = `Curl <img src=x onerror="window.__hack=1">`;
db.workouts = []; db.exercises = []; db.workout_sets = []; db.strength_goals = [];
db.exercise_library = [["Développé couché", "Pectoraux", "Barre"], ["Tractions", "Dos", "Poids du corps"], ["Pompes", "Pectoraux", "Poids du corps"],
  ["Rameur", "Cardio", "Rameur"], ["Squat", "Jambes", "Barre"], ["Presse", "Jambes", "Machine"]]
  .map(([name, muscle_group, equipment], i) => ({ id: "55555555-5555-4555-8555-55555555555" + i, user_id: null, name, muscle_group, equipment }));
let n = 0, sid = 0;
const id = (p, k) => `${p}-${p.slice(0, 4)}-4${p.slice(0, 3)}-8${p.slice(0, 3)}-${String(k).padStart(12, "0")}`;
const daysAgo = d => new Date(Date.now() - d * DAY);
function add(d, name, sets, extra){ // sets : [charge, reps]
  n++; const at = daysAgo(d).toISOString();
  db.workouts.push({ id: id("22222222", n), user_id: UID, name: "S" + n, scheduled_at: at, created_at: at, completed: true, is_deload: false });
  db.exercises.push({ id: id("33333333", n), workout_id: id("22222222", n), name, position: 0 });
  sets.forEach(([weight_kg, reps], i) => db.workout_sets.push({ id: id("44444444", ++sid), exercise_id: id("33333333", n), set_number: i + 1, weight_kg, reps, completed: true, is_warmup: false, ...extra }));
}
add(20, "Développé couché", [[80, 8], [90, 3], [null, 30]]);
add(10, "développé  couché", [[80, 5], [70, 10]]);                       // même exercice, autre écriture
add(5, "Développé couché", [[200, 12]], { is_warmup: true });            // échauffement : ignoré
add(5, "Développé couché", [[210, 12]], { completed: false });           // non validée : ignorée
add(9, "Tractions", [[10, 5], [null, 11], [0, 9]]);
add(8, "Pompes", [[null, 25], [null, 20]]);
add(7, "Rameur", [[20, 15]]);
add(6, "Presse", [[null, 12]]);                                          // charge oubliée : aucun record
add(4, BAD, [[12, 10]]);
for (let i = 0; i < 230; i++) add(300 - i, "Squat", Array(5).fill([60, 6]));
add(2, "Squat", [[142.5, 1]]);                                           // au-delà des 1 000 premières lignes

const reads = [];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [lang, unit, theme] of [["fr", "kg", "light"], ["en", "lb", "dark"]]){
    db.profiles[0].weight_unit = unit; db.profiles[0].theme_preference = theme; reads.length = 0;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", deviceScaleFactor: 2, serviceWorkers: "block" });
    await ctx.route(SB + "/**", r => { const u = decodeURIComponent(r.request().url()); if (r.request().method() === "GET" && u.includes("/workout_sets?")) reads.push(u); return api(r); });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, th]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, theme]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    // lecture par paquets avec le nom des exercices (celle de deload.js, déjà présente, ne lit que des identifiants)
    const all = () => reads.filter(u => u.includes("offset=") && u.includes("exercises!inner(name")), allReads = () => all().length;
    ok(allReads() === 0, `[${lang}] aucune lecture de toutes les séries avant l'ouverture`);
    await page.evaluate(() => openRecords()); await page.waitForSelector(".rec-item"); await page.waitForTimeout(300);
    ok(allReads() === 2 && all().every(u => u.includes("order=id.asc")), `[${lang}] 1 165 séries lues en 2 paquets, dans un ordre fixe (${allReads()})`);
    await page.evaluate(() => document.querySelectorAll(".rec-reps").forEach(d => d.open = true));
    const card = async i => (await page.locator(".rec-item", { hasText: i }).innerText()).replace(/\s+/g, " ");
    const cells = async i => (await page.locator(".rec-item", { hasText: i }).locator(".rr-cell").allInnerTexts()).map(x => x.replace(/\s+/g, " ").trim());
    const date = d => page.evaluate(x => histShortDate(new Date(x)), daysAgo(d).toISOString());
    if (lang === "fr"){
      const d20 = await date(20), d10 = await date(10);
      const dc = await cells("éveloppé");
      ok(JSON.stringify(dc) === JSON.stringify([`1 rep 90 kg ${d20} série de 3`, `3 reps 90 kg ${d20}`, `5 reps 80 kg ${d10}`, `8 reps 80 kg ${d20}`, `10 reps 70 kg ${d10}`, "12 reps — pas encore fait"]), "développé couché : " + dc.join(" | "));
      const tr = await cells("Tractions"), d9 = await date(9);
      ok(tr[0] === `1 rep +10 kg ${d9} série de 5` && tr[2] === `5 reps +10 kg ${d9}` && tr[3] === `8 reps Sans lest ${d9} série de 9` && tr[4] === `10 reps Sans lest ${d9} série de 11` && /pas encore fait/.test(tr[5]), "tractions : lest puis sans lest : " + tr.join(" | "));
      ok(/Répétitions max au poids du corps : 11/.test(await card("Tractions")), "tractions : 11 répétitions max sans lest");
      const p = await card("Pompes");
      ok(/25 reps/.test(p) && /au poids du corps/.test(p) && await page.locator(".rec-item", { hasText: "Pompes" }).locator("details").count() === 0, "pompes : répétitions max seulement : " + p);
      ok(await page.locator(".rec-item", { hasText: "Rameur" }).locator("details").count() === 0, "cardio : pas de records par répétitions");
      ok(await page.locator(".rec-item", { hasText: "Presse" }).count() === 0, "machine sans charge notée : aucun record inventé");
      const sq = await cells("Squat");
      ok(/142,5 kg/.test(sq[0]) && /60 kg .*série de 6/.test(sq[1]) && /pas encore fait/.test(sq[3]), "squat : série au-delà de 1 000 lignes prise en compte : " + sq.join(" | "));
      ok(!(await page.evaluate(() => window.__hack)) && await page.locator("#records-body img").count() === 0, "nom d'exercice piégé affiché comme du texte");
      await page.fill("#records-search", "pompes"); ok(await page.locator(".rec-item").count() === 1, "recherche : Pompes seule"); await page.fill("#records-search", "");
      // Hors ligne : copie de la dernière ouverture, dit clairement
      ok(await page.locator(".rr-offline").count() === 0, "en ligne : pas de message hors ligne");
      await page.evaluate(() => closeRecords()); await ctx.setOffline(true);
      await page.evaluate(() => openRecords()); await page.waitForTimeout(2000); await page.evaluate(() => document.querySelectorAll(".rec-reps").forEach(d => d.open = true));
      ok(await page.locator(".rr-offline").count() === 1 && (await cells("Squat"))[0].includes("142,5"), "hors ligne : records affichés depuis la copie, avec le message");
      await ctx.setOffline(false);
      await page.evaluate(() => openRecords()); await page.waitForTimeout(1500);
    } else {
      const bp = await cells("Bench press");
      ok(/198[.,]4 lb .*set of 3/.test(bp[0]) && /176[.,]4 lb/.test(bp[2]) && /not done yet/.test(bp[5]), "[en, livres] " + bp.join(" | "));
      const txt = await page.locator("#records-overlay").innerText();
      ok(!/série|pas encore|Répétitions|Meilleur|Sans lest|poids du corps/.test(txt), "[en] pas de français restant");
      ok(/Max reps at bodyweight/.test(txt), "[en] répétitions max traduites");
    }
    await page.evaluate(() => document.querySelectorAll(".rec-reps").forEach(d => d.open = true));
    ok(await page.evaluate(() => { const s = document.querySelector("#records-overlay .modal-sheet"); return s.scrollWidth <= s.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }), `[${lang}] pas de débordement à 390 px`);
    if (process.env.SHOT_DIR) for (const x of [lang === "fr" ? "éveloppé" : "Bench", lang === "fr" ? "Tractions" : "Pull"]){
      await page.locator(".rec-item", { hasText: x }).first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT_DIR}/rec-${lang}-${x}.png` });
    }
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS " + errors.slice(0, 5).join(" | "));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
