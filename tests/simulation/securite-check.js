// Sécurité côté appli : déconnexion complète, accord santé, suppression de compte, code ami, commentaires, cadres, règles CSP.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/securite-check.js
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, RPC, api, session } = require("./fake-api");
const W = "77777777-7777-4777-8777-777777777777", OTHER = "99999999-9999-4999-8999-999999999999";
const now = new Date().toISOString();
Object.assign(RPC, {
  my_friend_code: "K7P4-X92M", delete_workout_comment: true, delete_user: null, send_friend_request: { ok: true },
  search_users_by_username: [{ id: "88888888-8888-4888-8888-888888888888", username: null, full_name: "Léa" }],
  get_friends_list: [{ friendship_id: W, friend_id: OTHER, username: null, full_name: "Léa", xp_total: null, status: "pending", is_incoming_request: true }],
  get_feed: [{ workout_id: W, user_id: UID, full_name: "Moi", scheduled_at: now, muscle_groups: "Dos", exercise_names: "Rowing", volume_kg: 1, comments_count: 1 }],
  get_workout_comments: [{ id: W, user_id: OTHER, full_name: "Léa", body: "Bravo", created_at: now }],
  get_my_challenges: [], get_shared_workouts: [], get_shared_recipes: [], get_shopping_share: { share: null, invitations: [] },
});
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token";
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
let badPassword = false, profileDown = false, signOutFails = false; const csp = [];
(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 100000).unref();
  const open = async (path, { signed = true, uid = UID } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block", locale: "fr-FR", permissions: ["clipboard-read", "clipboard-write"] });
    await ctx.route(SB + "/**", async r => {
      const u = r.request().url(), m = r.request().method();
      if (m !== "OPTIONS" && badPassword && u.includes("grant_type=password")) return r.fulfill({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"code":"invalid_credentials","message":"Invalid login credentials"}' });
      if (m !== "OPTIONS" && signOutFails && u.includes("/logout")) return r.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" }, body: "{}" });
      if (m === "GET" && profileDown && u.includes("select=health_consent_at")) return r.fulfill({ status: 503, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: '{"message":"en panne"}' });
      if (m === "GET" && u.endsWith("/auth/v1/user")) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ ...session(3600).user, identities: [{ provider: "email" }] }) });
      if (u.includes("/storage/v1/")) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: "[]" });
      return api(r);
    });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    const page = await ctx.newPage(); page.errs = [];
    page.on("pageerror", e => page.errs.push(e.message));
    page.on("console", m => { if (/Content Security Policy|Refused to/.test(m.text())) csp.push(path + " : " + m.text().slice(0, 200)); });
    if (signed){ await page.goto(BASE + "calosport-icon.svg"); const s = session(3600); s.user.id = uid; await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(s)]); }
    await page.goto(BASE + path); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(1800);
    return page;
  };
  const keys = p => p.evaluate(() => Object.keys(localStorage).filter(k => /diet|shopshare|pause|auth-token$/.test(k)));

  // Toutes les pages, règles CSP comprises
  for (const f of ["index", "calories", "sport", "progress", "recettes", "calendar", "library", "objectifs", "settings", "monthly-report", "legal", "onboarding"]){
    const p = await open(f + ".html"); const t = await p.evaluate(() => document.body.innerText.trim().length);
    ok(t > 50 && !p.errs.length, `${f} : s'affiche sans erreur ${p.errs[0] || ""}`); await p.context().close();
  }

  // Code ami, demande, commentaire
  { const p = await open("social.html"); await p.evaluate(() => switchSocialTab("amis")); await p.waitForTimeout(400);
    ok(await p.locator("#friend-code").innerText() === "K7P4-X92M", "code ami affiché");
    await p.getByRole("button", { name: "Copier", exact: true }).click(); ok(await p.evaluate(() => navigator.clipboard.readText()) === "K7P4-X92M", "code ami copié");
    const inc = await p.locator("#incoming-list").innerText(); ok(inc.includes("Léa") && !/null|Niv\./.test(inc), "demande reçue sans pseudo : prénom seul");
    await p.fill("#search-input", "abcd-efgh"); await p.press("#search-input", "Enter"); await p.waitForTimeout(600);
    const res = await p.locator("#search-results").innerText(); ok(res.includes("Léa") && !/null/.test(res), "personne trouvée par son code");
    const req = p.waitForRequest(/send_friend_request/); await p.locator("#search-results .add").click(); ok((await req).postDataJSON().p_username === "abcd-efgh", "demande envoyée avec le code tapé");
    RPC.my_friend_code = "N3WC-9DE2"; await p.getByRole("button", { name: "Nouveau code" }).click(); await p.locator(".app-dialog .ok").click(); await p.waitForTimeout(500);
    ok(await p.locator("#friend-code").innerText() === "N3WC-9DE2", "nouveau code");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    await p.evaluate(w => { switchSocialTab("fil"); toggleComments(w); }, W).catch(() => {}); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector(".comment-del").click()); await p.locator(".app-dialog .ok").click(); await p.waitForTimeout(500);
    ok(writes.some(w => w.table === "delete_workout_comment") && await p.evaluate(w => document.getElementById("comment-count-" + w).textContent, W) === "0", "commentaire supprimé par le propriétaire");
    ok(!p.errs.length, "Social sans erreur " + p.errs.join(" | ")); await p.context().close(); }

  // Déconnexion, même si le serveur répond mal
  signOutFails = true;
  { const p = await open("settings.html"); await p.evaluate(u => { localStorage.setItem("calosport-diet-" + u, "x"); localStorage.setItem("calosport-shopshare-" + u, "x"); localStorage.setItem("calosport-lang", "fr"); logout(); }, UID);
    await p.waitForURL(/bienvenue\.html/, { timeout: 8000 }); await p.waitForTimeout(600);
    ok(!(await keys(p)).length && await p.evaluate(() => localStorage.getItem("calosport-lang")) === "fr", "déconnexion : plus rien de personnel sur l'appareil " + await keys(p)); await p.context().close(); }
  signOutFails = false;

  // Autre compte sur le même appareil
  { const p = await open("legal.html"); await p.goto(BASE + "index.html"); await p.waitForTimeout(1500);
    await p.evaluate(([k, s, u]) => { localStorage.setItem("calosport-diet-" + u, "ancien"); localStorage.setItem("calosport-diet-" + s.user.id, "nouveau"); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, { ...session(3600), user: { ...session(3600).user, id: OTHER } }, UID]);
    db.profiles.push({ ...db.profiles[0], id: OTHER }); await p.goto(BASE + "legal.html"); await p.goto(BASE + "index.html"); await p.waitForTimeout(1500);
    const k = await keys(p); ok(!k.includes("calosport-diet-" + UID) && k.includes("calosport-diet-" + OTHER), "autre compte : données de l'ancien effacées, celles du nouveau gardées"); await p.context().close(); }

  // Accord santé
  profileDown = true;
  { const p = await open("index.html"); ok(/vérifier ton accord/.test(await p.locator(".app-dialog").innerText().catch(() => "")), "accord illisible et inconnu : message, page bloquée");
    await p.evaluate(u => localStorage.setItem("calosport-consent-ok-" + u, "1"), UID); await p.reload(); await p.waitForTimeout(1500);
    ok(await p.locator(".app-dialog").count() === 0, "accord déjà vu sur l'appareil : la page s'ouvre"); await p.goto(BASE + "consent.html"); await p.waitForTimeout(900);
    ok(/consent/.test(p.url()), "écran d'accord : pas sauté en cas d'erreur"); await p.context().close(); }
  profileDown = false;

  // Suppression de compte : plus aucune clé (ni valeur) au nom du compte sur l'appareil
  const mark = (p) => p.evaluate(u => { for (const k of ["prix", "frigo", "gen-program", "badges-seen", "souvenir", "cycle"]) localStorage.setItem("calosport-" + k + "-" + u, "{}"); localStorage.setItem("calosport-entry-ok", u); }, UID);
  const left = (p) => p.evaluate(u => Object.keys(localStorage).filter(k => k.startsWith("calosport-") && (k + localStorage.getItem(k)).includes(u)), UID);
  { const p = await open("settings.html"); await mark(p); await p.evaluate(() => openDeleteAccountModal()); await p.waitForTimeout(500);
    ok(await p.locator("#delete-password-field").isVisible(), "suppression : mot de passe demandé");
    await p.fill("#delete-confirm-input", "SUPPRIMER"); await p.fill("#delete-password-input", "faux"); badPassword = true; await p.click("#delete-confirm-btn"); await p.waitForTimeout(900);
    ok(/incorrect/.test(await p.locator(".app-dialog").innerText()) && !writes.some(w => w.table === "delete_user"), "mauvais mot de passe : rien n'est effacé");
    await p.locator(".app-dialog .ok").click(); badPassword = false; await p.fill("#delete-password-input", "bon"); await p.click("#delete-confirm-btn"); await p.waitForURL(/bienvenue\.html/, { timeout: 8000 });
    ok(writes.some(w => w.table === "delete_user"), "bon mot de passe : compte effacé"); ok(!(await left(p)).length, "compte supprimé : plus aucune trace sur l'appareil " + await left(p)); await p.context().close(); }
  { const p = await open("consent.html?x=1"); await p.goto(BASE + "calosport-icon.svg"); await mark(p); const before = db.profiles[0].health_consent_at; db.profiles[0].health_consent_at = null;
    await p.goto(BASE + "consent.html"); await p.waitForTimeout(1200); await p.evaluate(() => { deleteAccountFromConsent(); }); await p.waitForTimeout(500);
    await p.locator(".app-dialog .ok, .app-dialog .danger").first().click(); await p.waitForTimeout(500); await p.locator(".app-dialog input").fill("bon"); await p.locator(".app-dialog .ok").click();
    await p.waitForURL(/bienvenue\.html/, { timeout: 8000 }); ok(!(await left(p)).length, "compte supprimé depuis l'écran d'accord : plus aucune trace " + await left(p)); db.profiles[0].health_consent_at = before; await p.context().close(); }

  // Page de connexion : le texte d'un lien fabriqué n'est jamais affiché
  { const msg = async q => { const p = await open("login.html" + (q || "?connexion=1"), { signed: false }); const t = await p.locator("#msg").innerText(); await p.context().close(); return t; };
    ok(/Google impossible/.test(await msg("?error=x&error_description=Appelle+le+0600000000")), "lien piégé : texte non repris");
    ok(/annulée/.test(await msg("?error=access_denied")), "Google annulé"); ok(/expiré/.test(await msg("#error=access_denied&error_code=otp_expired")), "lien expiré");
    ok(/confirmée/.test(await msg("?code=abc")), "e-mail confirmé depuis un autre appareil : " + await msg("?code=abc")); }

  // Cadre d'un autre site
  { const p = await open("legal.html", { signed: false }); const q = await p.context().newPage(); await q.goto(BASE + "calosport-icon-32.png");
    await q.evaluate(b => { document.body.innerHTML = `<iframe src="${b}login.html" width="300" height="300"></iframe>`; }, BASE); await q.waitForTimeout(1500);
    const fr = q.frames().find(f => /login/.test(f.url())); ok(fr && await fr.evaluate(() => getComputedStyle(document.documentElement).display) === "none", "dans un cadre : page masquée"); await p.context().close(); }

  ok(!csp.length, "aucun blocage par les règles CSP " + [...new Set(csp)].slice(0, 4).join("\n     "));
  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
