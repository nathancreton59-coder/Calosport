// Méthode de communication, côté écrans : résultat du calculateur repris à l'inscription, case des mails, réglage, page de désinscription,
// proposition des rappels après le premier repas ou la première séance. Fausse API, aucun compte réel.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/methode-check.js (PART=calcul|mails|rappels, SHOTS=dossier)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
const SHOTS = process.env.SHOTS, P0 = JSON.parse(JSON.stringify(db.profiles[0]));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const calls = []; let news = { on: false }, newsKnown = true, stopStatus = 200;
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = (p, n, o) => SHOTS ? p.screenshot({ path: `${SHOTS}/${n}.png`, ...o }) : null;
async function open(b, path, { w = 390, lang = "fr", profile = {}, logged = true, init, meta } = {}){
  db.profiles[0] = { ...P0, app_mode: "both", ...profile };
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: "block" });
  await ctx.addInitScript(([s, lang, logged]) => { if (logged){ localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s)); localStorage.setItem("calosport-entry-ok", "1"); } localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-install-later", JSON.stringify({ n: 9, until: 9e15 })); }, [{ ...session(3600), user: { ...session(3600).user, user_metadata: { ...session(3600).user.user_metadata, ...meta } } }, lang, logged]);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await ctx.route(SB + "/**", async r => {
    const u = r.request().url(), m = r.request().method(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const f = u.match(/rpc\/(get_news_mail|set_news_mail)/);
    if (f && m === "POST"){ const body = r.request().postData() || ""; calls.push([f[1], body]);
      if (!newsKnown) return r.fulfill({ status: 404, headers: cors, contentType: "application/json", body: '{"code":"PGRST202","message":"absente"}' });
      if (f[1] === "set_news_mail") news = { on: JSON.parse(body).p_on }; return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(news) }); }
    if (/functions\/v1\/send-mails/.test(u)){ calls.push([m, u]); return r.fulfill({ status: stopStatus, headers: cors, body: "ok" }); }
    return api(r);
  });
  await p.goto(BASE + path); await p.waitForTimeout(1500); return p;
}
async function calcul(b){
  const p = await open(b, "calculateur-calories.html", { logged: false, w: 360 });
  await p.fill("#weight", "68,5"); await p.fill("#height", "172"); await p.fill("#age", "31"); await p.selectOption("#activity", "leger").catch(() => p.evaluate(() => document.getElementById("activity").value = "leger"));
  await p.check('input[name="g"][value="seche"]', { force: true }); await p.click("#calc button"); await p.waitForTimeout(300);
  const kcal = (await p.innerText("#r-kcal")).replace(/\D/g, "");
  ok(await p.evaluate(() => localStorage.getItem("calosport-calc")) === null, "calculer n'enregistre rien");
  ok(await wide(p) <= 0, "360 px : rien ne dépasse"); if (SHOTS) await p.locator("#result").screenshot({ path: SHOTS + "/calcul.png" });
  await p.click("#r-keep"); await p.waitForTimeout(800);
  const kept = await p.evaluate(() => localStorage.getItem("calosport-calc"));
  ok(!!kept && /login\.html/.test(p.url()), "« Garder ce résultat » : gardé sur l'appareil, ouvre l'inscription"); 
  const put = k => `localStorage.setItem("calosport-calc", ${JSON.stringify(k)})`; await p.context().close();
  const q = await open(b, "onboarding.html", { profile: { onboarding_completed: false }, init: `if (!sessionStorage.x){ sessionStorage.x = 1; ${put(kept)} }` });
  ok(await q.inputValue("#weight") === "68.5" && await q.inputValue("#age") === "31" && await q.inputValue("#activity-level") === "leger" && await q.getAttribute("#pill-seche", "aria-pressed") === "true", "inscription préremplie");
  ok((await q.innerText("#prev-calories")).replace(/\D/g, "") === kcal, `même objectif que le calculateur (${kcal} kcal)`);
  await shot(q, "inscription-preremplie", { fullPage: true });
  await q.click("#submit-btn"); await q.waitForTimeout(900);
  ok(await q.evaluate(() => localStorage.getItem("calosport-calc")) === null && db.profiles[0].weight_kg === 68.5, "effacé une fois l'inscription enregistrée"); await q.context().close();
  const old = JSON.stringify({ ...JSON.parse(kept), at: Date.now() - 25 * 3600e3 });
  const o = await open(b, "bienvenue.html", { logged: false, init: `if (!sessionStorage.x){ sessionStorage.x = 1; ${put(old)} }` });
  ok(await o.evaluate(() => localStorage.getItem("calosport-calc")) === null, "effacé après 24 heures, sur n'importe quelle page"); await o.context().close();
  const x = await open(b, "onboarding.html", { profile: { onboarding_completed: false }, init: put('{"weight":"<b>","at":' + Date.now() + "}") });
  ok(await x.inputValue("#weight") === "" && !x.errs.length, "valeurs abîmées ignorées"); await x.context().close();
  const r = await open(b, "calcul-1rm.html", { logged: false }); ok(await r.locator('#result a[href="login.html?inscription=1"]').count() === 1, "1RM : invitation sous le résultat"); await r.context().close();
}
async function mails(b){
  for (const [w, lang] of [[320, "fr"], [390, "en"]]){
    news = { on: false }; calls.length = 0;
    const p = await open(b, "onboarding.html", { w, lang, profile: { onboarding_completed: false } }), n = `[${w} ${lang}] `;
    ok(await p.isVisible("#news-wrap") && !(await p.isChecked("#news-mail")) && await wide(p) <= 0, n + "case visible, jamais cochée d'avance");
    if (lang === "en") ok(!/[éèêç]/.test(await p.innerText("#news-wrap")), n + "traduite"); if (SHOTS) await p.locator("#news-wrap").screenshot({ path: `${SHOTS}/case-${lang}.png` });
    await p.fill("#weight", "60"); await p.fill("#height", "165"); await p.fill("#age", "24"); if (w === 390) await p.check("#news-mail");
    await p.click("#submit-btn"); await p.waitForTimeout(900);
    const set = calls.filter(c => c[0] === "set_news_mail");
    ok(w === 390 ? set.length === 1 && /onboarding/.test(set[0][1]) : !set.length, n + (w === 390 ? "cochée : inscrite" : "pas cochée : rien d'envoyé")); ok(!p.errs.length, n + "aucune erreur " + p.errs); await p.context().close();
  }
  for (const [state, want, m] of [[{ on: false }, true, "cochée en créant le compte : reprise"], [{ on: false, stopped_at: "2026-12-30" }, false, "désinscrit depuis : pas recochée"]]){
    news = state; calls.length = 0; const p = await open(b, "onboarding.html", { meta: { news_mail: true }, profile: { onboarding_completed: false } });
    ok(await p.isChecked("#news-mail") === want, m);
    if (want){ await p.uncheck("#news-mail"); await p.fill("#weight", "60"); await p.fill("#height", "165"); await p.fill("#age", "24"); await p.click("#submit-btn"); await p.waitForTimeout(900); ok(!calls.some(c => c[0] === "set_news_mail"), "décochée ensuite : pas inscrite"); }
    await p.context().close(); }
  newsKnown = false; let p = await open(b, "onboarding.html", { profile: { onboarding_completed: false } }); ok(!(await p.isVisible("#news-wrap")), "base pas encore à jour : case masquée"); await p.context().close(); newsKnown = true;
  news = { on: true }; p = await open(b, "settings.html"); await p.evaluate(() => document.getElementById("news-wrap").closest("details").open = true);
  ok(await p.isVisible("#news-wrap") && await p.isChecked("#news-mail"), "Réglages : choix affiché"); await p.locator("#news-wrap .slider").click(); await p.waitForTimeout(300); ok(news.on === false, "Réglages : coupé en un appui");
  newsKnown = false; await p.locator("#news-wrap .slider").click(); await p.waitForTimeout(500); ok(!(await p.isChecked("#news-mail")), "échec : la case revient à sa vraie valeur"); newsKnown = true;
  await shot(p, "reglages-mails"); ok(!p.errs.length, "Réglages : aucune erreur " + p.errs); await p.context().close();
  for (const lang of ["fr", "en"]){
    calls.length = 0; p = await open(b, "desabonnement.html#" + UID, { logged: false, lang, w: 320 });
    ok(!calls.length && !p.url().includes(UID), `[${lang}] désinscription : rien au chargement, jeton retiré de l'adresse`);
    stopStatus = 500; await p.click("#go"); await p.waitForTimeout(400); ok(await p.isEnabled("#go"), `[${lang}] panne : on peut réessayer`);
    stopStatus = 200; await p.click("#go"); await p.waitForTimeout(400); const txt = await p.innerText("main");
    ok(calls.at(-1)[0] === "POST" && calls.at(-1)[1].endsWith("u=" + UID) && !(await p.isVisible("#go")) && (lang === "en" ? /Done/.test(txt) && !/[éèêç]/.test(txt) : /C'est fait/.test(txt)), `[${lang}] désinscrit`);
    ok(await wide(p) <= 0 && !p.errs.length, `[${lang}] rien ne dépasse, aucune erreur ${p.errs}`); await shot(p, "desabonnement-" + lang); await p.context().close();
  }
  p = await open(b, "desabonnement.html", { logged: false }); ok(!(await p.isVisible("#go")) && /incomplet/.test(await p.innerText("main")), "lien incomplet : expliqué"); await p.context().close();
}
// Le navigateur de test n'a pas de vrai service de notifications : autorisation et abonnement simulés
const PUSH = `Object.defineProperty(Notification, "permission", { get: () => window.__perm || "default" });
addEventListener("DOMContentLoaded", () => { pushSupported = () => true; pushCurrentSubscription = async () => null; pushEnable = async () => { window.__on = (window.__on || 0) + 1; }; });`;
async function rappels(b){
  const pop = p => p.locator("#steps-pop"), meal = p => p.evaluate(uid => supabaseClient.from("meals").insert({ user_id: uid, food_name: "Pomme", calories: 50, meal_type: "gouter", logged_at: new Date().toISOString() }), UID);
  db.meals = []; let p = await open(b, "calories.html", { init: PUSH }); ok(!(await pop(p).count()), "rien avant d'avoir noté quelque chose");
  await meal(p); await p.waitForTimeout(4500);
  ok(await pop(p).count() === 1 && /Premier repas/.test(await pop(p).innerText()) && await wide(p) <= 0, "premier repas : rappels proposés"); ok(await p.evaluate(() => !window.__on), "aucune autorisation demandée sans appui");
  await shot(p, "rappels-proposes"); await p.click("#steps-pop .no"); await meal(p); await p.waitForTimeout(4500); ok(!(await pop(p).count()), "« Pas maintenant » : pas reproposé"); ok(!p.errs.length, "Nutrition : aucune erreur " + p.errs); await p.context().close();
  const ask = (n, days) => `localStorage.setItem("calosport-rappels-ask-${UID}", JSON.stringify({ n: ${n}, at: Date.now() - ${days} * 864e5 }));`;
  for (const [n, d, want, m] of [[1, 3, 0, "3 jours après : rien"], [1, 8, 1, "8 jours après : reproposé une fois"], [2, 60, 0, "plus jamais ensuite"]]){ p = await open(b, "index.html", { init: PUSH + ask(n, d) }); await p.waitForTimeout(7500); ok(await pop(p).count() === want, "accueil, " + m); 
    if (want){ await p.click("#steps-pop .ok"); await p.waitForTimeout(400); ok(await p.evaluate(() => window.__on) === 1 && db.profiles[0].notifications_enabled === true, "« Me prévenir » : activé"); } await p.context().close(); }
  p = await open(b, "index.html", { init: PUSH + 'window.__perm = "denied";' }); await p.waitForTimeout(7500); ok(!(await pop(p).count()), "notifications refusées : rien"); await p.context().close();
  db.meals = []; db.workouts[0].completed = true; p = await open(b, "sport.html", { lang: "en", init: PUSH }); await p.evaluate(() => { awardXp("workout_completed", "x", 1); }); await p.waitForTimeout(4500);
  ok(await pop(p).count() === 1 && /First workout/.test(await pop(p).innerText()) && !/[éèêç]/.test(await pop(p).innerText()), "première séance : proposés, en anglais aussi"); ok(!p.errs.length, "Sport : aucune erreur " + p.errs); await p.context().close();
}
(async () => { const b = await chromium.launch(), parts = { calcul, mails, rappels };
  for (const [n, f] of Object.entries(parts)) if (!process.env.PART || process.env.PART === n) await f(b).catch(e => ok(false, n + " : " + e.message));
  await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0); })();
