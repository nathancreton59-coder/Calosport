// « Me déconnecter partout » (chantier 83) : deux appareils (deux contextes), vrai supabase-js, sessions et jetons gérés par un faux serveur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/deconnexion-check.js (SHOTS=dossier pour des captures)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, RPC, api, session } = require("./fake-api");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", OTHER = "99999999-9999-4999-8999-999999999999";
Object.assign(RPC, { get_shopping_share: { share: null, invitations: [] } });
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const live = new Set(), calls = [], shopOps = [], sentMeals = [];
let provider = "email", logoutStatus = 0, pushFails = false, tokenMode = "", seq = 0;
(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 240000).unref();
  const user = () => ({ ...session(3600).user, identities: [{ provider }] });
  // Un appareil = un contexte avec sa session (jetons « ac-X » / « rf-X »)
  const device = async (name, { expIn = 3600, life = 3600, lang = "fr", theme = "light", push = false, width = 390 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block", locale: "fr-FR" });
    const D = { ctx, name, down: false, errs: [] };
    live.add(name);
    const make = (n, e, l) => ({ ...session(e), expires_in: l, access_token: "ac-" + n, refresh_token: "rf-" + n, user: user() });
    await ctx.route(SB + "/**", async r => {
      const q = r.request(), u = q.url(), m = q.method();
      const json = (s, b) => r.fulfill({ status: s, contentType: "application/json", headers: H, body: JSON.stringify(b) });
      if (D.down) return r.abort("internetdisconnected");
      if (m === "OPTIONS") return json(200, {});
      const who = (q.headers()["authorization"] || "").replace("Bearer ac-", "").split("+")[0];
      if (u.includes("grant_type=password")){ live.add(name); return json(200, make(name, 3600, 3600)); }
      if (u.includes("grant_type=refresh_token")){
        calls.push(name + ":refresh");
        const n = q.postDataJSON().refresh_token.replace("rf-", "").split("+")[0];
        if (tokenMode === "500") return json(500, { message: "panne" });
        if (tokenMode === "html") return r.fulfill({ status: 403, contentType: "text/html", headers: H, body: "<html>wifi</html>" });
        if (!live.has(n)) return json(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token: Refresh Token Not Found" });
        return json(200, make(n + "+" + ++seq, 3600, 3600));
      }
      if (u.includes("/logout")){
        const scope = new URL(u).searchParams.get("scope"); calls.push(name + ":logout:" + scope);
        if (logoutStatus) return json(logoutStatus, { message: "refus" });
        if (scope === "local") live.delete(who); else for (const x of [...live]) if (scope === "global" || x !== who) live.delete(x);
        return r.fulfill({ status: 204, headers: H });
      }
      if (u.endsWith("/auth/v1/user")) return json(200, user());
      if (u.includes("push_subscriptions") && m === "DELETE"){ calls.push(name + ":push"); if (pushFails) return json(500, { message: "panne" }); }
      if (u.includes("rpc/shopping_share_apply")){ shopOps.push(...q.postDataJSON().p_ops); return json(200, { items: [], version: 2 }); }
      if (u.includes("/rest/v1/meals") && m === "POST") sentMeals.push(name);
      return api(r);
    });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    if (push) await ctx.addInitScript(e => { window.addEventListener("DOMContentLoaded", () => { window.pushCurrentSubscription = async () => ({ endpoint: e, unsubscribe: async () => true }); }); }, "https://push/" + name);
    const page = D.page = await ctx.newPage();
    page.on("pageerror", e => D.errs.push(e.message));
    await page.goto(BASE + "calosport-icon.svg");
    await page.evaluate(([k, s, u, lang]) => {
      localStorage.setItem(k, s); localStorage.setItem("calosport-lang", lang);
      localStorage.setItem("calosport-diet-" + u, "[]"); localStorage.setItem("calosport-courses-" + u, "{}");
    }, [KEY, JSON.stringify(make(name, expIn, life)), UID, lang]);
    db.profiles[0].theme_preference = theme;
    D.open = async f => { await page.goto(BASE + f).catch(() => {}); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(1500); };
    D.expire = s => page.evaluate(([k, s]) => { const v = JSON.parse(localStorage.getItem(k)); v.expires_at = Math.floor(Date.now() / 1000) + s; localStorage.setItem(k, JSON.stringify(v)); }, [KEY, s]);
    D.state = () => page.evaluate(async ([k, u]) => {
      const reads = await new Promise(res => { const r = indexedDB.open("calosport-offline", 1); r.onsuccess = () => { const c = r.result.transaction("reads").objectStore("reads").count(); c.onsuccess = () => { r.result.close(); res(c.result); }; }; });
      return { signed: !!localStorage.getItem(k), diet: localStorage.getItem("calosport-diet-" + u) !== null, courses: localStorage.getItem("calosport-courses-" + u) !== null, shop: localStorage.getItem("calosport-shopshare-" + u), reads, pending: (window.offlinePendingCount ? await offlinePendingCount() : 0), url: location.pathname };
    }, [KEY, UID]);
    D.dialog = () => page.locator(".app-dialog p").innerText({ timeout: 6000 }).catch(() => "");
    D.yes = async () => { await page.locator(".app-dialog .ok").click(); await page.waitForTimeout(900); };
    D.choose = async id => { await page.evaluate(() => openSignoutAll()); await page.click(id); };
    D.meal = () => page.evaluate(u => supabaseClient.from("meals").insert({ user_id: u, name: "Riz", calories: 100, meal_type: "Déjeuner" }).then(r => r.error), UID);
    return D;
  };
  const subs = () => (db.push_subscriptions || []).map(s => s.endpoint.split("/").pop()).sort().join();
  const resetSubs = () => { db.push_subscriptions = ["A", "B", "C"].map(n => ({ id: n, user_id: UID, endpoint: "https://push/" + n })).concat({ id: "X", user_id: OTHER, endpoint: "https://push/X" }); };

  // 1. Mes autres appareils
  resetSubs();
  const B = await device("B"); await B.open("index.html"); ok((await B.state()).reads > 0, "appareil B : des copies existent");
  const A = await device("A", { push: true, life: 1800 }); await A.open("settings.html");
  await A.page.click("#signout-all-row"); await A.page.waitForTimeout(500);
  ok(/30 minutes/.test(await A.page.locator("#so-delay").innerText()), "délai affiché = durée réelle du jeton");
  ok(await A.page.locator("#so-tip-password").isVisible() && !(await A.page.locator("#so-tip-google").isVisible()), "compte avec mot de passe : bon conseil");
  await A.page.click("#so-others"); ok(/autres appareils/.test(await A.dialog()) && live.has("B"), "confirmation demandée, rien avant"); await A.yes();
  ok(!live.has("B") && live.has("A"), "B fermé sur le serveur, A gardé"); ok(subs() === "A,X", "rappels : le mien et ceux d'un autre compte gardés (" + subs() + ")");
  ok(/C'est fait.*mot de passe/.test(await A.dialog()), "message de fin"); ok((await A.state()).signed && /settings/.test(A.page.url()), "A reste connecté");

  // 2. Sur B : coupure, panne, portail wifi = rien d'effacé ; refus = effacé
  B.down = true; await B.expire(-600); await B.ctx.setOffline(true); await B.page.waitForTimeout(500);
  ok(await B.meal() === null && (await B.state()).pending === 1, "B hors ligne : repas gardé en attente");
  let s = await B.state(); ok(s.signed && s.reads > 0 && s.diet, "B hors ligne, session expirée : tout est gardé");
  await B.ctx.setOffline(false); B.down = false; await B.page.waitForURL(/login/, { timeout: 15000 }).catch(() => {}); await B.page.waitForTimeout(1500);
  s = await B.state(); ok(/login/.test(s.url) && !s.signed, "B de retour en ligne : retour à la connexion"); ok(!s.reads && !s.diet && !s.courses, "copies de B effacées");
  ok(s.pending === 1, "repas en attente gardé, pas perdu"); const msg = await B.page.locator("#msg").innerText(); ok(/déconnecté/.test(msg) && /attendent/.test(msg), "message clair : " + msg.replace(/\n/g, " "));
  if (process.env.SHOTS) await B.page.screenshot({ path: process.env.SHOTS + "/login.png" });
  await B.page.fill("#email", "t@example.com"); await B.page.fill("#password", "x"); await B.page.click("#submit-btn"); await B.page.waitForURL(/index/);
  for (let i = 0; i < 40 && (await B.state().catch(() => ({ pending: 1 }))).pending; i++) await B.page.waitForTimeout(500); // machine chargée : on attend l'envoi…
  await B.page.waitForTimeout(3000);                                                                                     // … puis un éventuel deuxième
  s = await B.state(); const nB = sentMeals.filter(x => x === "B").length; ok(s.pending === 0 && nB === 1, `reconnexion : repas envoyé une seule fois (envois ${nB}, en attente ${s.pending})`); ok(!B.errs.length, "B sans erreur " + B.errs.join("|")); await B.ctx.close();

  for (const [mode, label] of [["500", "serveur en panne"], ["html", "portail wifi"]]){
    const C = await device("C"); await C.open("index.html"); await C.expire(30); tokenMode = mode;
    await C.page.evaluate(() => supabaseClient.auth.refreshSession().catch(() => {})); await C.page.waitForTimeout(600);
    s = await C.state(); ok(s.signed && s.diet && s.reads > 0, label + " : rien d'effacé"); tokenMode = ""; await C.ctx.close(); }

  // Refus alors que l'accès marche encore : les saisies partent avant la fermeture ; liste partagée gardée
  { const C = await device("C"); await C.open("index.html"); await C.page.evaluate(u => localStorage.setItem("calosport-shopshare-" + u, JSON.stringify({ share: { id: "L1", items: [{ n: "Lait" }] }, invitations: [], pending: [{ id: "op1", op: "check" }] })), UID);
    C.down = true; await C.meal(); C.down = false; const before = sentMeals.length; live.delete("C"); await C.expire(60);
    await C.page.evaluate(() => { supabaseClient.auth.refreshSession(); }); await C.page.waitForURL(/login/, { timeout: 15000 }).catch(() => {}); await C.page.waitForTimeout(1200);
    s = await C.state(); ok(!s.signed && s.pending === 0 && sentMeals.length === before + 1, "accès encore valable : saisie envoyée avant la fermeture");
    ok(s.shop && !/Lait/.test(s.shop) && /op1/.test(s.shop), "liste partagée : copie effacée, modification en attente gardée");
    ok(/attendent/.test(await C.page.locator("#msg").innerText()), "modification en attente annoncée");
    live.add("C"); RPC.get_shopping_share = { share: { id: "L1", role: "owner", items: [], version: 1, members: [] }, invitations: [] };
    await C.page.fill("#email", "t@example.com"); await C.page.fill("#password", "x"); await C.page.click("#submit-btn"); await C.page.waitForURL(/index/); await C.open("recettes.html?tab=courses"); await C.page.waitForTimeout(1500);
    ok(shopOps.filter(o => o.id === "op1").length === 1, "modification envoyée à la reconnexion"); RPC.get_shopping_share = { share: null, invitations: [] }; await C.ctx.close(); }

  // Jeton déjà renouvelé par un autre onglet : ne rien effacer
  { const C = await device("C"); await C.open("index.html");
    await C.page.evaluate(() => offlineFetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: "rf-ancien" }) })); await C.page.waitForTimeout(500);
    s = await C.state(); ok(s.signed && s.diet, "refus d'un ancien jeton (autre onglet) : ignoré"); await C.ctx.close(); }

  // 3. Erreurs annoncées
  await A.open("settings.html"); live.add("B"); resetSubs();
  await A.ctx.setOffline(true); await A.choose("#so-others"); ok(/Pas de connexion/.test(await A.dialog()) && live.has("B"), "hors ligne : message clair"); await A.yes(); await A.ctx.setOffline(false);
  logoutStatus = 403; await A.choose("#so-others"); await A.yes(); ok(/n'ont pas pu être déconnectés/.test(await A.dialog()) && subs() === "A,B,C,X", "refus du serveur : pas de fausse réussite"); await A.yes(); logoutStatus = 0;
  pushFails = true; await A.choose("#so-others"); await A.yes(); ok(/rappels n'ont pas pu/.test(await A.dialog()), "rappels non coupés : dit clairement"); await A.yes(); pushFails = false;

  // 4. Déconnexion simple : cet appareil seulement
  live.add("B"); { const C = await device("C"); await C.open("settings.html"); await C.page.evaluate(() => { logout(); }); await C.page.waitForURL(/bienvenue/); await C.page.waitForTimeout(800);
    ok(!live.has("C") && live.has("B") && live.has("A"), "« Déconnexion » : cette session seulement"); ok(!/déconnecté/.test(await C.page.locator("body").innerText()), "pas de message de fermeture à distance"); await C.ctx.close(); }

  // 5. Tout déconnecter
  resetSubs(); await A.open("settings.html"); await A.choose("#so-all"); await A.yes(); await A.page.waitForURL(/bienvenue/, { timeout: 9000 }).catch(() => {}); await A.page.waitForTimeout(800);
  s = await A.state(); ok(!live.size, "toutes les sessions fermées " + [...live]); ok(/bienvenue/.test(s.url) && !s.signed && !s.diet && !s.reads, "cet appareil : effacé et déconnecté"); ok(subs() === "X", "tous mes rappels coupés, pas ceux d'un autre compte (" + subs() + ")"); ok(!A.errs.length, "A sans erreur " + A.errs.join("|")); await A.ctx.close();

  // 6. Google, anglais, affichage
  provider = "google"; for (const [lang, theme, width] of [["fr", "light", 390], ["en", "dark", 390], ["fr", "dark", 1280]]){
    const G = await device("G", { lang, theme, width }); await G.open("settings.html"); if (process.env.SHOTS) await G.page.screenshot({ path: `${process.env.SHOTS}/page-${lang}-${theme}-${width}.png` });
    await G.page.evaluate(() => openSignoutAll()); await G.page.waitForTimeout(500);
    const txt = await G.page.locator("#signout-all-overlay").innerText();
    ok(/Google/.test(txt) && !/mot de passe :|Change your password/.test(txt) && !(await G.page.locator("#so-password-btn").isVisible()), `compte Google (${lang}) : bon conseil`);
    if (lang === "en") ok(!/[éèà]|appareil/.test(txt), "anglais complet");
    ok(await G.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".so-btn")].every(b => !b.offsetHeight || b.offsetHeight >= 44)), `pas de débordement, boutons assez grands (${width}px)`);
    if (process.env.SHOTS) await G.page.screenshot({ path: `${process.env.SHOTS}/modal-${lang}-${theme}-${width}.png` });
    await G.ctx.close(); }

  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
