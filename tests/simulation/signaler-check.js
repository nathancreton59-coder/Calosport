// « Signaler » (chantier 88), côté appli : Réglages, aide, recherche, Social (personne, commentaire, bloquée), blocage, hors ligne,
// refus du serveur, pannes, texte piégé, clavier, anglais, largeurs, thèmes, texte agrandi, export.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/signaler-check.js
// (parties en même temps ; une seule : PART=reglages|social|horsligne|affichage ; SHOT=dossier : captures). Serveur et mail : signaler-base-check.js
const fs = require("fs"), { spawn } = require("child_process");
const PARTS = ["reglages", "social", "horsligne", "affichage"], PART = process.env.PART;
if (!PART){
  Promise.all(PARTS.map(p => new Promise(r => { let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: p } }); c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", code => { console.log(`--- ${p}\n${out}`); r(code); }); })))
    .then(l => process.exit(l.some(Boolean) ? 1 : 0));
  return;
}
const { chromium } = require("playwright");
const { BASE, SB, UID, api, session, RPC } = require("./fake-api");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const EVIL = `Zoé <img src=x onerror="window.__xss=1">'`;
const F = "aaaaaaaa-0000-4000-8000-000000000001", G = "aaaaaaaa-0000-4000-8000-000000000002", W = "bbbbbbbb-0000-4000-8000-000000000001";
RPC.get_friends_list = [{ friendship_id: "f1", friend_id: F, username: "lea", full_name: "Léa Martin", status: "accepted", xp_total: 900 }, { friendship_id: "f2", friend_id: G, username: null, full_name: EVIL, status: "pending", is_incoming_request: true }];
RPC.get_blocked_users = [{ user_id: G, name: "Tom", username: "tom", blocked_at: "2026-12-20T10:00:00Z" }];
RPC.get_feed = [{ workout_id: W, user_id: F, username: "lea", full_name: "Léa Martin", scheduled_at: new Date().toISOString(), muscle_groups: "Dos", exercise_names: "Rowing", volume_kg: 100, reactions_count: 0, comments_count: 3 }];
RPC.get_workout_comments = [{ id: "c1", user_id: null, username: "zoe", full_name: "Zoé", body: `Nul ${EVIL}`, created_at: "2026-12-20T10:00:00Z" }, { id: "c2", user_id: UID, username: "test", full_name: "Moi", body: "Merci", created_at: "2026-12-20T10:00:00Z" }];
RPC.search_users_by_username = [{ id: F, username: "max", full_name: "Max" }];
RPC.get_my_reports = [{ id: "r1", kind: "bug", message: "mon message" }];

(async () => {
  const browser = await chromium.launch(), errors = [];
  let calls = [], answer = () => ({ ok: true });      // réponse : objet, { status, body } ou "coupure"
  async function open(url, { w = 390, h = 800, lang, theme = "light", size, sw = "block", mode } = {}){
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", serviceWorkers: sw, isMobile: w < 700, hasTouch: w < 700, acceptDownloads: true });
    await ctx.route(SB + "/**", async route => {
      if (!/rpc\/send_report/.test(route.request().url()) || route.request().method() !== "POST") return api(route);
      const a = JSON.parse(route.request().postData()); calls.push(a); const r = answer(a);
      if (r === "coupure") return route.abort("failed");
      return route.fulfill({ status: r.status || 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(r.status ? r.body : r) });
    });
    await ctx.addInitScript(o => { localStorage.setItem("calosport-theme-resolved", o.theme); localStorage.setItem("calosport-theme-pref", o.theme); if (o.lang) localStorage.setItem("calosport-lang", o.lang); if (o.mode) localStorage.setItem("calosport-app-mode", o.mode);
      if (o.size) localStorage.setItem("calosport-text-size", o.size); if (!sessionStorage.getItem("s")){ sessionStorage.setItem("s", "1"); localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", o.s); } }, { theme, lang, size, mode, s: JSON.stringify(session(3600)) });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on("pageerror", e => errors.push(url + " : " + e.message));
    page.on("console", m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE + url); await page.waitForTimeout(1300);
    return { ctx, page };
  }
  const box = (p) => p.locator("#report-overlay.open"), text = (p) => p.locator("#report-overlay .rep-sheet").innerText();
  const send = async (p) => { await p.click("#rep-send"); await p.waitForTimeout(350); };
  const row = '[onclick="openReport()"]', fold = (p) => p.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; }));

  if (PART === "reglages"){
    let { ctx, page } = await open("settings.html"); await fold(page);
    await page.locator(row).focus(); await page.keyboard.press("Enter");
    ok(await box(page).count() === 1 && !(await page.isChecked("#rep-reply")), "la fenêtre s'ouvre ; « réponse par mail » décochée");
    await send(page); ok(!calls.length && /Choisis d'abord/.test(await text(page)), "sans type : rien ne part");
    await page.check('[name=rep-kind][value=bug]', { force: true }); await page.fill("#rep-msg", " a "); await send(page);
    ok(!calls.length && /quelques mots/.test(await text(page)), "message trop court : rien ne part");
    await page.fill("#rep-msg", "Le minuteur\ns'arrête"); await page.locator("#rep-page").click({ force: true }); await page.waitForTimeout(200);
    await page.locator(".pk-opt", { hasText: "Sport" }).click();
    ok(await page.inputValue("#rep-page") === "sport.html" && /Page : Sport/.test(await text(page)), "page concernée choisie, informations techniques montrées");
    await page.keyboard.press("Escape"); ok(!(await box(page).count()) && await page.evaluate(() => document.activeElement.getAttribute("onclick")) === "openReport()", "Échap ferme et rend la main au bouton");
    await page.click(row); ok(await page.inputValue("#rep-msg") === "Le minuteur\ns'arrête" && await page.isChecked("[value=bug]"), "rouverte : le texte commencé est toujours là");
    for (let k = 0; k < 12; k++) await page.keyboard.press("Tab");
    ok(await page.evaluate(() => !!document.activeElement.closest("#report-overlay")), "clavier : on reste dans la fenêtre");
    await page.selectOption("#rep-page", "sport.html"); await page.evaluate(() => { document.querySelector("#rep-send").click(); document.querySelector("#rep-send").click(); }); await page.waitForTimeout(400);
    let a = calls[0];
    ok(calls.length === 1 && a.p_kind === "bug" && a.p_message === "Le minuteur\ns'arrête" && a.p_wants_reply === false && !a.p_user_id && !a.p_block && /^[0-9a-f-]{36}$/.test(a.p_id), "deux appuis de suite : un seul envoi, rien de plus que ce qui est écrit");
    ok(/^Version : \w+ · Page : Sport · Navigateur : [^·]+ · \w+ · Écran : \d+ × \d+ · Langue : français$/.test(a.p_tech), "informations techniques : " + a.p_tech);
    ok(/Message envoyé/.test(await text(page)) && !/adresse/.test(await text(page)), "confirmation claire"); await page.click("#rep-close");
    calls = []; await page.click(row); ok(await page.inputValue("#rep-msg") === "", "envoyé : la fenêtre repart vide");
    await page.check('[value=idea]', { force: true }); ok(!(await page.locator("#rep-bug").isVisible()), "une idée : pas d'informations techniques");
    await page.fill("#rep-msg", "Un mode piscine"); await page.check("#rep-reply"); await send(page);
    ok(calls[0].p_tech === null && calls[0].p_wants_reply === true && /test@example\.com/.test(await text(page)), "réponse demandée : l'adresse est rappelée");
    await page.click("#rep-close"); await page.click(row); await page.check('[value=person]', { force: true }); ok(/ouvre Social/.test(await text(page)), "une personne : le chemin par Social est indiqué");
    for (const [r, want, name] of [[{ ok: false, code: "limit", error: "Tu as déjà envoyé 5 messages en 24 heures. Réessaie demain." }, /5 messages/, "limite du jour"], [{ status: 404, body: { code: "PGRST202", message: "x" } }, /contact@calosport\.fr/, "fonction absente"], [{ status: 500, body: { message: "x" } }, /contact@calosport\.fr/, "serveur en panne"]]){
      answer = () => r; await page.fill("#rep-msg", "Texte à garder"); await send(page);
      ok(want.test(await text(page)) && await page.inputValue("#rep-msg") === "Texte à garder", name + " : c'est dit, le texte reste");
    }
    ok(decodeURIComponent(await page.locator("#rep-err a").getAttribute("href")).endsWith("body=Texte à garder"), "panne : le mail proposé reprend le message");
    const dl = page.waitForEvent("download", { timeout: 15000 }); await page.keyboard.press("Escape"); await page.evaluate(() => { exportAllData(); });
    ok(JSON.parse(fs.readFileSync(await (await dl).path(), "utf8")).reports[0].message === "mon message", "export : mes messages y sont");
    await page.goto(BASE + "calories.html"); await page.waitForTimeout(1000); await page.evaluate(() => openSearch()); await page.fill("#srch-input", "signaler"); await page.waitForTimeout(500);
    await page.locator(".srch-opt", { hasText: "Signaler un problème" }).click(); await page.waitForSelector("#report-overlay.open", { timeout: 9000 }).catch(() => {});
    ok(await box(page).count() === 1, "recherche partout : ouvre la fenêtre");
    await page.check('[value=bug]', { force: true }); ok(await page.inputValue("#rep-page") === "calories.html", "la page d'où l'on vient est déjà choisie");
    await ctx.close();
  }

  if (PART === "social"){
    let { ctx, page } = await open("social.html");
    await page.evaluate(w => toggleComments(w), W); await page.waitForTimeout(400);
    ok(await page.locator(".comment-report").count() === 1, "commentaires : « Signaler » sur celui des autres, pas sur le mien");
    await page.click(".comment-report");
    ok((await text(page)).includes("Nul " + EVIL) && /ne saura pas/.test(await text(page)) && !(await page.locator("[name=rep-kind]").count()) && !(await page.isChecked("#rep-block")), "le commentaire est repris ; bloquer est proposé, décoché");
    await page.fill("#rep-msg", "Insulte"); await send(page);
    ok(calls[0].p_kind === "person" && calls[0].p_comment_id === "c1" && calls[0].p_user_id === null && calls[0].p_block === false && calls[0].p_tech === null && !JSON.stringify(calls[0]).includes("Nul"), "le numéro du commentaire part, pas sa copie (le serveur la relit)");
    await page.click("#rep-close"); calls = [];
    await page.evaluate(() => switchSocialTab("amis")); await page.waitForTimeout(300);
    ok(await page.locator('#friends-list [onclick="reportUser(this)"]').count() === 1 && await page.locator('#incoming-list [onclick="reportUser(this)"]').count() === 1, "ami et demande reçue : « Signaler »");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/amis-390.png", fullPage: true });
    await page.click('#incoming-list [onclick="reportUser(this)"]'); ok((await text(page)).includes(EVIL), "nom piégé affiché tel quel"); await page.keyboard.press("Escape");
    let refreshed = 0; page.on("request", r => { if (/rpc\/get_blocked_users/.test(r.url()) && r.method() === "POST") refreshed++; });
    answer = () => ({ ok: true, blocked: true });
    await page.click('#friends-list [onclick="reportUser(this)"]'); await page.fill("#rep-msg", "Messages déplacés"); await page.check("#rep-block"); await send(page);
    ok(calls[0].p_user_id === F && calls[0].p_block === true && calls.length === 1 && /est bloquée/.test(await text(page)) && refreshed === 1, "signaler et bloquer : une seule demande, la page se remet à jour"); await page.click("#rep-close");
    answer = () => ({ ok: true, blocked: false }); await page.click('#friends-list [onclick="reportUser(this)"]'); await page.fill("#rep-msg", "Encore"); await page.check("#rep-block"); await send(page);
    ok(/n'a pas pu être bloquée/.test(await text(page)) && /Message envoyé/.test(await text(page)), "blocage raté : c'est dit"); await page.click("#rep-close"); calls = [];
    RPC.get_friends_list = []; await page.evaluate(() => loadFriends());
    await page.fill("#search-input", "max"); await page.press("#search-input", "Enter"); await page.waitForTimeout(400); await page.click('#search-results [onclick="reportUser(this)"]'); await page.fill("#rep-msg", "Faux compte"); await send(page);
    ok(calls[0].p_query === "max" && calls[0].p_user_id === F, "résultat de recherche : le pseudo tapé accompagne la demande"); await page.click("#rep-close");
    await page.locator("#blocked-title").click(); await page.click('#blocked-list [onclick="reportUser(this)"]');
    ok(!(await page.locator("#rep-block").count()), "personne déjà bloquée : on peut la signaler, sans reproposer le blocage");
    ok(!(await page.evaluate(() => window.__xss)), "aucun texte piégé exécuté"); await ctx.close();
  }

  if (PART === "horsligne"){
    let { ctx, page } = await open("settings.html"); await fold(page); const until = async (n) => { for (let k = 0; k < 40 && calls.length < n; k++) await page.waitForTimeout(150); await page.waitForTimeout(400); };
    await ctx.setOffline(true); await page.click(row); await page.check("[value=other]", { force: true }); await page.fill("#rep-msg", "Écrit sans réseau"); await send(page);
    ok(!calls.length && /gardé sur cet appareil/.test(await text(page)) && await page.evaluate(() => offlinePendingCount()) === 1, "hors ligne : gardé, et c'est dit"); await page.click("#rep-close");
    await ctx.setOffline(false); await until(1);
    ok(calls.length === 1 && calls[0].p_message === "Écrit sans réseau" && await page.evaluate(() => offlinePendingCount()) === 0, "au retour du réseau : envoyé une fois"); calls = [];
    let n = 0; answer = () => ++n === 1 ? "coupure" : { ok: true, already: true };
    await page.click(row); await page.check("[value=other]", { force: true }); await page.fill("#rep-msg", "Coupure en route"); await send(page); ok(/gardé/.test(await text(page)), "coupure pendant l'envoi : gardé"); await page.click("#rep-close");
    await page.evaluate(() => offlineFlush()); await until(2);
    ok(calls.length === 2 && calls[0].p_id === calls[1].p_id, "renvoyé avec le même numéro : pas de doublon"); calls = [];
    await page.waitForTimeout(500); answer = () => ({ ok: false, code: "limit", error: "Tu as déjà envoyé 5 messages en 24 heures. Réessaie demain." });
    await ctx.setOffline(true); await page.click(row); await page.check("[value=idea]", { force: true }); await page.fill("#rep-msg", "Refusé plus tard"); await page.check("#rep-reply"); await send(page); await page.click("#rep-close");
    await ctx.setOffline(false); await until(1); await page.reload(); await page.waitForTimeout(1300); await fold(page); await page.click(row); await page.waitForTimeout(300);
    ok(await page.inputValue("#rep-msg") === "Refusé plus tard" && await page.isChecked("[value=idea]") && await page.isChecked("#rep-reply") && /5 messages en 24 heures/.test(await text(page)), "refusé par le serveur : le message est rendu avec la raison, même après rechargement");
    answer = () => ({ ok: true }); await send(page); await page.click("#rep-close"); await page.reload(); await page.waitForTimeout(1300); await fold(page); await page.click(row); await page.waitForTimeout(300);
    ok(await page.inputValue("#rep-msg") === "" && !/n'est pas parti/.test(await text(page)), "renvoyé : il ne revient plus"); calls = [];
    answer = () => ({ status: 503, body: { message: "x" } }); await page.keyboard.press("Escape"); await ctx.setOffline(true); await page.click(row); await page.check("[value=other]", { force: true }); await page.fill("#rep-msg", "Serveur en panne"); await send(page); await page.click("#rep-close"); await ctx.setOffline(false); await until(1);
    ok(calls.length >= 1 && await page.evaluate(() => offlinePendingCount()) === 1, "serveur en panne au retour : toujours en attente");
    await page.evaluate(() => offlineClearAll()); ok(!(await page.evaluate(() => offlineReports.list())).length, "déconnexion : plus rien sur l'appareil");
    await ctx.close();
  }

  if (PART === "affichage"){
    const FR = /[^\n]*(?:[éèêàçùœ]|\b(?:le|les|des|une|dans|pour|est|tu)\b)[^\n]*/g;
    let { ctx, page } = await open("settings.html", { lang: "en" }); await fold(page); let all = await page.locator(row).innerText();
    await page.click(row); for (const k of ["bug", "person"]){ await page.check(`[value=${k}]`, { force: true }); all += await text(page); }
    await page.fill("#rep-msg", "Hello there"); await page.check("#rep-reply"); await page.check("[value=bug]", { force: true }); await send(page); all += await text(page);
    ok(!all.match(FR) && /Report a problem/.test(all) && /reply will arrive/.test(all), "anglais : plus un mot de français " + (all.match(FR) || []).slice(0, 4).join(" | ")); ok(/Langue : anglais$/.test(calls[0].p_tech) && calls[0].p_lang === "en", "anglais : informations techniques en français pour l'éditeur"); await ctx.close();
    ({ ctx, page } = await open("social.html", { lang: "en" })); await page.evaluate(() => switchSocialTab("amis")); await page.waitForTimeout(300); await page.click('#friends-list [onclick="reportUser(this)"]'); all = (await text(page)).replace("Léa Martin", "");
    ok(!all.match(FR) && /Also block/.test(all), "anglais, une personne " + (all.match(FR) || []).join(" | ")); await ctx.close();
    for (const theme of ["light", "dark"]){ require("./fake-api").db.profiles[0].theme_preference = theme; await Promise.all([320, 390, 768, 1280].map(async w => { for (const size of [null, "xlarge"]) for (const where of ["settings", "social"]){
      const { ctx, page } = await open(where + ".html", { w, theme, size });
      if (where === "settings"){ await fold(page); await page.click(row); await page.check("[value=bug]", { force: true }); }
      else { await page.evaluate(w => toggleComments(w), W); await page.waitForTimeout(300); await page.evaluate(() => switchSocialTab("amis")); await page.waitForTimeout(300); await page.click('#friends-list [onclick="reportUser(this)"]'); }
      const r = await page.evaluate(() => { const s = document.querySelector(".rep-sheet"), b = s.getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, in: s.scrollWidth - s.clientWidth, out: b.top < 0 || b.bottom > innerHeight + 1, small: [...s.querySelectorAll("button, select, .rep-check, .rep-kind")].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).length }; });
      await page.locator("#rep-send").scrollIntoViewIfNeeded(); const seen = await page.locator("#rep-send").evaluate(e => { const b = e.getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0; });
      if (process.env.SHOT){ await page.evaluate(() => { document.querySelector(".rep-sheet").scrollTop = 0; }); await page.screenshot({ path: `${process.env.SHOT}/${where}-${w}-${theme}-${size || "normal"}.png` }); }
      ok(r.over <= 0 && r.in <= 0 && !r.out && !r.small && seen, `${where}, ${w} px, ${theme}, ${size || "normal"} : rien ne déborde ${JSON.stringify(r)}`); await ctx.close();
    } })); }
  }
  ok(!errors.length, "aucune erreur " + [...new Set(errors)].join(" | "));
  await browser.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon."); process.exit(fails ? 1 : 0);
})().catch(e => { console.log("ÉCHEC " + e.stack); process.exit(1); });
