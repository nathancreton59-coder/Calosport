// Test des chantiers 55 (écran allumé pendant la séance) et 56 (raccourci d'icône « Boire un verre d'eau »).
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/ecran-eau-check.js
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "fr-FR" });
  await ctx.route(SB + "/**", api);
  await ctx.addInitScript(([k, s]) => {
    localStorage.setItem(k, s);
    window.__held = 0; window.__asked = 0; window.__deny = false; window.__locks = [];
    Object.defineProperty(navigator, "wakeLock", { value: { request: async () => {
      window.__asked++; await new Promise(r => setTimeout(r, 50));
      if (window.__deny) throw new Error("refusé");
      const l = { released: false, release: async () => { if (!l.released){ l.released = true; window.__held--; } } };
      window.__held++; window.__locks.push(l); return l;
    } } });
  }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", e => errors.push(e.message));
  const held = () => p.evaluate(() => window.__held);
  const hide = (h) => p.evaluate(h => { Object.defineProperty(document, "hidden", { value: h, configurable: true }); if (h) window.__locks.forEach(l => l.release()); document.dispatchEvent(new Event("visibilitychange")); }, h);
  await p.goto(BASE + "sport.html"); await p.waitForTimeout(2500);
  ok(await held() === 0, "avant la séance : écran normal");
  await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.waitForTimeout(300);
  ok(await held() === 1, "séance lancée : écran gardé allumé");
  await hide(true); ok(await held() === 0, "appli cachée : verrou rendu");
  await hide(false); await p.waitForTimeout(200); ok(await held() === 1, "retour dans l'appli : verrou redemandé");
  await p.evaluate(() => { window.appConfirm = async () => true; return confirmExitLive(); }); await p.waitForTimeout(500);
  ok(await held() === 0, "séance quittée : écran normal");
  await hide(true); await hide(false); await p.waitForTimeout(200); ok(await held() === 0, "après la séance : rien n'est redemandé");
  await p.evaluate(async () => { liveWakeLock(true); liveWakeLock(false); }); await p.waitForTimeout(300);
  ok(await held() === 0, "séance quittée pendant la demande : rien ne reste allumé");
  await p.evaluate(() => { window.__deny = true; return launchLiveSession(); }); await p.waitForTimeout(800);
  ok(await p.evaluate(() => document.getElementById("live-overlay").classList.contains("open")), "verrou refusé : la séance marche quand même");
  await p.evaluate(async () => { window.__deny = false; await liveWakeLock(true); goToSummary(); await finishWorkout(); }); await p.waitForTimeout(500);
  ok(await held() === 0, "séance terminée : écran normal");

  await p.goto(BASE + "index.html?eau=1"); await p.waitForTimeout(3000);
  ok(db.water_logs.length === 1 && db.water_logs[0].amount_ml === 250 && db.water_logs[0].user_id === UID, "raccourci : 250 ml ajoutés une fois");
  ok(!p.url().includes("eau="), "adresse nettoyée");
  await p.reload(); await p.waitForTimeout(3000);
  ok(db.water_logs.length === 1, "page rechargée : pas de deuxième verre");
  const mf = await (await p.request.get(BASE + "manifest.webmanifest")).json();
  ok(mf.shortcuts.map(s => s.url).join() === "calories.html?add=1,index.html?eau=1,sport.html?start=1,recettes.html", "raccourcis : repas, eau, séance, recettes");
  ok(!errors.length, "aucune erreur " + errors.join(" | "));
  await b.close(); console.log(fails ? fails + " ÉCHEC(S)" : "Tout est OK"); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
