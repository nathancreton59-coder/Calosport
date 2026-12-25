// Test des étirements et de la mobilité (chantier 59) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/etirements-check.js
// SHOTS=dossier : enregistre aussi des captures d'écran.
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const KEY = "calosport-mobility-" + UID;
const day = n => { const d = new Date(Date.now() + n * 86400000); return d.toLocaleDateString("sv-SE"); };
db.pain_reports = [];

(async () => {
  const b = await chromium.launch();
  const open = async (lang, theme, sw) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: sw || "block", locale: "fr-FR" });
    await ctx.route(SB + "/**", api);
    await ctx.addInitScript(([k, s, lang, theme]) => {
      localStorage.setItem(k, s); localStorage.setItem("calosport-lang", lang);
      localStorage.setItem("calosport-theme-pref", theme); localStorage.setItem("calosport-theme-resolved", theme);
      window.__held = 0; window.__locks = [];
      Object.defineProperty(navigator, "wakeLock", { value: { request: async () => {
        const l = { released: false, release: async () => { if (!l.released){ l.released = true; window.__held--; } } };
        window.__held++; window.__locks.push(l); return l;
      } } });
    }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, theme]);
    const p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
    db.profiles[0].theme_preference = theme;
    await p.goto(BASE + "sport.html?tab=programmes"); await p.waitForTimeout(2500);
    return p;
  };
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  const wide = p => p.evaluate(() => { const o = document.getElementById("mob-overlay"); return Math.max(document.documentElement.scrollWidth, o ? o.scrollWidth : 0) > innerWidth; });
  const txt = (p, s) => p.locator(s).innerText();
  // Fait comme si l'étape en cours était finie
  const endStep = async p => { await p.evaluate(() => { mob.segEndAt = Date.now(); mobTick(); }); };
  const saved = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || "[]"), KEY);

  const p = await open("fr", "light");
  // ---------- contenu ----------
  const c = await p.evaluate(() => ({
    n: MOB_ROUTINES.length,
    dur: MOB_ROUTINES.map(r => [r.id, mobSeconds(r.moves)]),
    unknown: MOB_ROUTINES.flatMap(r => r.moves).filter(m => !MOB_MOVES[m]),
    unused: Object.keys(MOB_MOVES).filter(m => !MOB_ROUTINES.some(r => r.moves.includes(m))),
    zones: Object.values(MOB_MOVES).flatMap(m => m.z).filter(z => !painZoneOf(z)),
    empty: Object.values(MOB_MOVES).filter(m => !m.n || !m.d || !(m.s > 0)).length }));
  ok(c.n === 6, "6 routines");
  ok(c.dur.every(([, s]) => s >= 300 && s <= 600), "durées de 5 à 10 min : " + c.dur.map(([i, s]) => i + " " + s + " s").join(", "));
  ok(!c.unknown.length && !c.unused.length && !c.empty, "chaque mouvement existe, est utilisé et a nom, explication et durée");
  ok(!c.zones.length, "zones identiques à celles des douleurs signalées");

  // ---------- parcours normal ----------
  await p.locator("button.programs-btn", { hasText: "Étirements et mobilité" }).click();
  ok(await p.locator(".mob-routine").count() === 6 && !(await wide(p)), "liste ouverte, sans débordement à 390 px"); await shot(p, "liste-clair");
  await p.locator('.mob-routine[data-r="bas"]').click();
  ok(await p.locator(".mob-list li").count() === 6 && /jamais de douleur/.test(await txt(p, "#mob-overlay")), "détail : 6 mouvements et conseil de prudence"); await shot(p, "detail-clair");
  const before = writes.length;
  await p.locator(".mob-go").click(); await p.waitForTimeout(300);
  ok(await txt(p, "#mob-name") === "Avant de la cuisse" && await txt(p, "#mob-phase") === "Installe-toi" && /Avant de la hanche/.test(await txt(p, "#mob-next")), "chrono : mouvement en cours et suivant");
  ok(await p.evaluate(() => window.__held) === 1, "écran gardé allumé");
  await endStep(p); ok(await txt(p, "#mob-phase") === "Premier côté", "premier côté"); await shot(p, "chrono-clair");
  await endStep(p); ok(await txt(p, "#mob-phase") === "Change de côté", "changement de côté");
  await endStep(p); ok(await txt(p, "#mob-phase") === "Deuxième côté", "deuxième côté");
  await p.locator("#mob-pause").click(); const t1 = await txt(p, "#mob-time"); await p.waitForTimeout(1500);
  ok(await txt(p, "#mob-time") === t1 && /Reprendre/.test(await txt(p, "#mob-pause")), "pause : le temps ne bouge plus");
  await p.locator("#mob-pause").click(); await p.waitForTimeout(1500); ok(await txt(p, "#mob-time") !== t1, "reprise");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); window.__locks.forEach(l => l.release()); document.dispatchEvent(new Event("visibilitychange")); });
  ok(await p.evaluate(() => mob.paused), "appli quittée : pause automatique");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await p.waitForTimeout(100);
  ok(await p.evaluate(() => window.__held) === 1, "retour : écran de nouveau gardé allumé");
  await p.locator("#mob-pause").click();
  await p.getByRole("button", { name: "Passer" }).click(); ok(await txt(p, "#mob-name") === "Avant de la hanche", "passer : mouvement suivant");
  for (let i = 0; i < 40 && await p.evaluate(() => mob.running); i++) await endStep(p);
  ok(/Routine terminée/.test(await txt(p, "#mob-overlay")) && /ce mois-ci : 1/.test(await txt(p, "#mob-overlay")), "routine terminée, comptée une fois"); await shot(p, "fin-clair");
  ok(await p.evaluate(() => window.__held) === 0, "écran normal à la fin");
  const log = await saved(p); ok(log.length === 1 && log[0].r === "bas" && log[0].d === day(0), "compteur gardé sur l'appareil");
  const sent = writes.slice(before).filter(w => w.table !== "duo_state") // lecture régulière de la page (séance à deux)
    .map(w => w.method + " " + w.table);
  ok(!sent.length, "rien envoyé au serveur : ni séance, ni série, ni XP " + sent.join(", "));
  await p.locator(".mob-close").click();
  ok(await p.evaluate(() => !document.getElementById("mob-overlay").classList.contains("open") && document.body.style.overflow === ""), "fermeture : la page défile de nouveau");

  // ---------- routine passée ou arrêtée ----------
  await p.evaluate(() => { openMobility(); mobOpenRoutine("dos"); mobStart(); for (let i = 0; i < 7; i++) mobSkip(); });
  ok(/n'est pas comptée/.test(await txt(p, "#mob-overlay")) && (await saved(p)).length === 1, "tout passé : pas comptée");
  await p.evaluate(async () => { window.appConfirm = async () => true; mobStart(); await mobConfirmStop(); }); await p.waitForTimeout(100);
  ok(await p.evaluate(() => mob === null && window.__held === 0) && (await saved(p)).length === 1, "arrêtée en route : pas comptée, écran normal");

  // ---------- choix selon les muscles ----------
  const pick = await p.evaluate(() => [["Pectoraux", "Triceps"], ["Quadriceps", "Mollets"], ["Dos", "Dos", "Biceps"], ["Pectoraux", "Jambes"], ["Cardio"], [""]].map(m => mobPick(m).id).join());
  ok(pick === "haut,bas,dos,entier,bas,entier", "routine conseillée selon les muscles : " + pick);
  await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.waitForTimeout(400);
  await p.evaluate(() => goToSummary());
  ok(await p.locator(".mob-suggest").count() === 0, "aucune série faite : rien n'est proposé");
  await p.evaluate(() => { live.exercises[0].loggedSets[0].completed = true; renderLiveBody(); });
  ok(/Haut du corps/.test(await txt(p, ".mob-suggest")), "fin de séance : haut du corps proposé après le développé couché");
  await p.locator(".mob-suggest").scrollIntoViewIfNeeded(); await shot(p, "fin-seance-clair");
  await p.locator("#summary-duration").fill("47");
  await p.locator(".mob-suggest").click(); await p.locator(".mob-go").click(); await p.waitForTimeout(200);
  for (let i = 0; i < 40 && await p.evaluate(() => mob.running); i++) await endStep(p);
  ok(/enregistrer ta séance/.test(await txt(p, "#mob-overlay")), "rappel d'enregistrer la séance");
  await p.locator(".mob-close").click(); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.getElementById("live-overlay").classList.contains("open") && window.__held === 1 && document.getElementById("summary-duration").value === "47"), "retour à la séance : saisie gardée, écran toujours allumé");
  await p.evaluate(() => finishWorkout()); await p.waitForTimeout(800);
  ok(db.workouts.length === 1 && db.workouts[0].duration_min === 47, "une seule séance enregistrée, durée non faussée");
  ok(await p.evaluate(() => window.__held) === 0, "séance enregistrée : écran normal");
  ok(!p.errs.length, "aucune erreur " + p.errs.join(" | "));

  // ---------- douleurs ----------
  db.pain_reports = [{ id: "66666666-6666-4666-8666-666666666666", user_id: UID, zone: "Genou", intensity: 2, start_date: day(-1), end_date: day(5) }];
  const q = await open("fr", "dark");
  await q.evaluate(() => openMobility());
  ok(await q.locator('.mob-routine[data-r="bas"]').isDisabled(), "genou douloureux : routine du bas du corps non proposée"); await shot(q, "liste-douleur-sombre");
  await q.locator('.mob-routine[data-r="entier"]').click();
  ok(/Mouvements retirés : \d.*Genou/.test(await txt(q, ".mob-pain")), "mouvements retirés annoncés"); await shot(q, "detail-douleur-sombre");
  ok(await q.evaluate(() => MOB_ROUTINES.every(r => mobSafeMoves(r).every(m => !MOB_MOVES[m].z.includes("Genou")))), "aucun mouvement ne sollicite la zone");
  ok(await q.evaluate(() => mobPick(["Quadriceps"]).id) === "entier", "après les jambes : autre routine conseillée");
  ok(await q.evaluate(() => { PAIN_ACTIVE = PAIN_ZONES.map(z => ({ zone: z.zone, intensity: 1 })); return mobPick(["Quadriceps"]); }) === null, "tout est douloureux : rien n'est proposé");
  await q.evaluate(() => { PAIN_ACTIVE = []; mobOpenRoutine("avant"); mobStart(); }); await endStep(q); await shot(q, "chrono-sombre");
  ok(await txt(q, "#mob-phase") === "En mouvement", "avant la séance : mouvement actif");
  ok(!q.errs.length, "aucune erreur " + q.errs.join(" | "));
  db.pain_reports = [];

  // ---------- anglais ----------
  const e = await open("en", "light");
  const FR = /[éèêàçù]|\b(le|la|les|une|des|avec|doucement|séance)\b/i;
  const left = [];
  const scan = async w => { await e.waitForTimeout(80); (await txt(e, "#mob-overlay")).split("\n").forEach(l => { if (FR.test(l)) left.push(w + " : " + l); }); };
  await e.locator("button.programs-btn", { hasText: "Stretching and mobility" }).click(); await scan("liste"); await shot(e, "liste-en");
  for (const id of await e.evaluate(() => MOB_ROUTINES.map(r => r.id))){ await e.evaluate(id => mobOpenRoutine(id), id); await scan(id); }
  await e.evaluate(() => mobStart()); await endStep(e); await scan("chrono");
  await e.evaluate(() => { while (mob.running) mobSkip(); }); await scan("fin");
  ok(!left.length, "tout est en anglais " + left.slice(0, 4).join(" | "));
  ok(!e.errs.length, "aucune erreur " + e.errs.join(" | "));

  // ---------- petit écran et hors ligne ----------
  const o = await open("fr", "light", "allow");
  await o.evaluate(() => navigator.serviceWorker.ready); await o.waitForTimeout(6000);
  await o.context().route(SB + "/**", r => r.abort()); await o.context().setOffline(true);
  await o.reload(); await o.waitForTimeout(3500);
  await o.setViewportSize({ width: 320, height: 568 });
  await o.locator("button.programs-btn", { hasText: "Étirements et mobilité" }).click();
  await o.locator('.mob-routine[data-r="soir"]').click(); await o.locator(".mob-go").click(); await endStep(o);
  ok(await txt(o, "#mob-name") === "Dos rond, dos creux" && await txt(o, "#mob-phase") === "En mouvement", "sans réseau : page rechargée et routine lancée");
  await o.locator("#mob-pause").scrollIntoViewIfNeeded(); await o.evaluate(() => { const v = document.getElementById("mob-overlay"); v.scrollTop = v.scrollHeight; });
  const box = await o.locator("#mob-pause").boundingBox(), ban = await o.locator("#offline-banner").boundingBox();
  ok(box && ban && box.y + box.height <= ban.y, "bandeau hors ligne : ne cache pas les boutons");
  ok(!(await wide(o)), "pas de débordement à 320 px"); await shot(o, "chrono-320");
  for (let i = 0; i < 40 && await o.evaluate(() => mob.running); i++) await endStep(o);
  ok((await saved(o)).length === 1, "sans réseau : routine comptée");

  await b.close(); console.log(fails ? fails + " ÉCHEC(S)" : "Tout est OK"); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
