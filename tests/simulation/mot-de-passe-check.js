// Mot de passe oublié (chantier 30) : demande du lien, lien du mail, nouveau mot de passe, validation d'adresse.
// Vrai supabase-js, faux serveur : aucun mail réel, aucun compte réel.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/mot-de-passe-check.js
//   PART=demande|lien|apres|adresse|affichage pour une seule partie ; SHOTS=dossier pour des captures
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { BASE, SB, UID, db, api, session } = require("./fake-api");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", OTHER = "99999999-9999-4999-8999-999999999999";
const TOKEN = "pkce_" + "a1b2c3d4".repeat(7), MAIL = "test@example.com", GOOD = "Abcdefgh123!x";
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
const ERR = (s, code, message = code) => ({ s, b: { code, error_code: code, message, msg: message } });
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const PART = process.env.PART, part = async (n, f) => { if (!PART || PART === n) await f(); };

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 400000).unref();
  // Un appareil neuf ; A = réponses du faux serveur, calls = ce qu'il a reçu
  const device = async ({ lang = "fr", theme = "light", width = 390, signed = null, answers = {}, size = null, clock = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block", locale: "fr-FR" });
    const A = { ...answers }, calls = [], logs = [], urls = [];
    await ctx.route(SB + "/**", async r => {
      const q = r.request(), u = new URL(q.url()), m = q.method();
      if (m === "OPTIONS") return r.fulfill({ status: 200, headers: H });
      const json = a => a === "net" ? r.abort("internetdisconnected") : r.fulfill({ status: a.s, contentType: "application/json", headers: H, body: a.b === null ? "" : JSON.stringify(a.b) });
      const rec = (name, extra) => calls.push({ name, body: q.postDataJSON && q.postData() ? q.postDataJSON() : null, auth: q.headers()["authorization"], ...extra });
      const recovery = { ...session(3600), access_token: "recup", refresh_token: "recup-r" };
      if (u.pathname.endsWith("/recover")){ rec("recover", { redirect: u.searchParams.get("redirect_to") }); return json(A.recover || { s: 200, b: {} }); }
      if (u.pathname.endsWith("/verify")){ rec("verify"); return json(A.verify || { s: 200, b: recovery }); }
      if (u.pathname.endsWith("/user") && m === "PUT"){ rec("update"); return json(A.update || { s: 200, b: recovery.user }); }
      if (u.pathname.endsWith("/logout")){ rec("logout", { scope: u.searchParams.get("scope") }); return json(A.logout || { s: 204, b: null }); }
      if (u.pathname.endsWith("/token") && u.search.includes("password")) rec("password");
      if (u.pathname.endsWith("/token") && u.search.includes("pkce")) rec("exchange");
      if (u.pathname.endsWith("/push_subscriptions") && m === "DELETE"){ rec("push", { q: u.search }); return json(A.push || { s: 204, b: null }); }
      return api(r);
    });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    ctx.on("request", q => urls.push(q.url()));
    const p = await ctx.newPage(), errs = [];
    p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { logs.push(m.text()); if (/Content Security Policy/.test(m.text())) errs.push(m.text()); });
    if (clock) await p.clock.install();
    await p.goto(BASE + "calosport-icon.svg");
    await p.evaluate(([k, s, lang, theme, size]) => {
      localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-theme-resolved", theme);
      if (size) localStorage.setItem("calosport-text-size", size); if (s) localStorage.setItem(k, s);
    }, [KEY, signed ? JSON.stringify({ ...session(3600), user: { ...session(3600).user, id: signed } }) : null, lang, theme, size]);
    const D = { ctx, p, A, calls, errs, logs, urls };
    D.open = async f => { await p.goto(BASE + f); await p.waitForTimeout(500); };
    D.n = name => calls.filter(c => c.name === name).length;
    D.see = id => p.locator(id).isVisible();
    D.txt = id => p.locator(id).innerText();
    D.wait = ms => p.waitForTimeout(ms || 500);
    D.ask = async mail => { await p.fill("#email", mail); await p.click("#ask-btn"); await D.wait(); };
    D.save = async (a, b = a) => { await p.fill("#pw", a); await p.fill("#pw2", b); await p.click("#save-btn"); await D.wait(900); };
    // Le jeton et la session du lien ne doivent se trouver nulle part
    D.leak = async () => {
      const kept = await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.documentElement.outerHTML, document.cookie]));
      return [TOKEN, "recup"].filter(x => kept.includes(x) || logs.join().includes(x) || urls.join().includes(x));
    };
    D.end = async label => { ok(!errs.length, label + " : aucune erreur " + errs.join(" | ")); await ctx.close(); };
    return D;
  };
  const LINK = "mot-de-passe.html#jeton=" + TOKEN;

  await part("demande", async () => {
    const D = await device(); await D.open("login.html?connexion=1");
    ok(await D.see("#forgot"), "lien visible à la connexion"); await D.p.evaluate(() => switchTab("signup")); ok(!(await D.see("#forgot")), "caché à l'inscription");
    await D.p.evaluate(() => switchTab("login")); await D.p.fill("#email", MAIL); await D.p.click("#forgot a"); await D.p.waitForURL(/mot-de-passe/); await D.wait();
    ok(await D.p.inputValue("#email") === MAIL, "adresse déjà tapée reprise"); ok(!D.n("recover"), "rien n'est envoyé sans appui");
    await D.p.press("#email", "Enter"); await D.wait();
    ok(D.n("recover") === 1 && D.calls[0].body.email === MAIL && !D.calls[0].redirect, "une demande (au clavier), sans adresse de retour");
    ok(D.calls[0].body.code_challenge && !/code-verifier/.test(await D.p.evaluate(() => JSON.stringify({ ...localStorage }))), "aucune clé d'ouverture de session gardée sur l'appareil");
    const normal = await D.txt("#sent"); ok(/Si un compte/.test(normal) && await D.p.locator("#again-btn").isDisabled(), "écran neutre, renvoi bloqué 1 min");
    await D.p.click("text=Changer d'adresse"); await D.ask(MAIL.toUpperCase()); ok(D.n("recover") === 1 && await D.see("#sent"), "même adresse redemandée tout de suite : pas de 2e envoi");
    await D.p.click("text=Changer d'adresse"); await D.ask("autre@example.com"); ok(D.n("recover") === 2, "autre adresse : envoi"); await D.end("demande");
    // Rien ne doit révéler qu'un compte existe
    const strip = s => s.replace(/\d+ s\)/, "s)");
    for (const [a, label] of [[ERR(429, "over_email_send_rate_limit"), "déjà demandé il y a moins d'une minute"], [ERR(500, "unexpected_failure", "Error sending recovery email"), "envoi raté"], [ERR(400, "user_not_found"), "refus inconnu"]]){
      const E = await device({ answers: { recover: a } }); await E.open("mot-de-passe.html"); await E.ask(MAIL);
      ok(await E.see("#sent") && strip(await E.txt("#sent")) === strip(normal), label + " : même écran"); await E.end(label);
    }
    for (const [a, re, label] of [[ERR(429, "over_request_rate_limit"), /Trop de demandes/, "trop de demandes"], [ERR(503, "x"), /ne répond pas/, "service en panne"], ["net", /connexion internet/, "réseau coupé"], [ERR(400, "validation_failed"), /pas valable/, "adresse refusée"]]){
      const E = await device({ answers: { recover: a } }); await E.open("mot-de-passe.html"); await E.ask(MAIL);
      ok(re.test(await E.txt("#ask-msg")) && await E.see("#ask"), label + " : dit clairement"); await E.end(label);
    }
    const O = await device(); await O.open("mot-de-passe.html"); await O.ctx.setOffline(true); await O.ask(MAIL); ok(/connexion internet/.test(await O.txt("#ask-msg")) && !O.n("recover"), "hors ligne : message"); await O.end("hors ligne");
    const C = await device({ clock: true }); await C.p.goto(BASE + "mot-de-passe.html"); await C.p.fill("#email", MAIL); await C.p.click("#ask-btn"); await C.p.locator("#sent").waitFor();
    await C.p.clock.runFor(61000); ok(await C.p.locator("#again-btn").isEnabled() && await C.txt("#again-btn") === "Renvoyer le mail", "renvoi possible après 1 min");
    await C.p.click("#again-btn"); await C.p.locator("#sent-msg.ok").waitFor({ timeout: 5000 }); ok(C.n("recover") === 2, "mail renvoyé"); await C.end("renvoi");
  });

  await part("lien", async () => {
    const D = await device(); await D.open(LINK);
    ok(await D.see("#choose") && !D.calls.length, "page ouverte (robot) : lien pas utilisé"); ok(D.p.url() === BASE + "mot-de-passe.html", "jeton retiré de l'adresse");
    await D.save("court"); ok(/12 caractères/.test(await D.txt("#save-msg")), "règles du mot de passe"); await D.save(GOOD, GOOD + "y"); ok(/ne correspondent pas/.test(await D.txt("#save-msg")) && !D.calls.length, "fautes de frappe : lien toujours intact");
    await D.p.check("#pw-show"); ok(await D.p.getAttribute("#pw", "type") === "text", "afficher le mot de passe");
    await D.ctx.setOffline(true); await D.save(GOOD); ok(/connexion internet/.test(await D.txt("#save-msg")), "hors ligne : on peut réessayer"); await D.ctx.setOffline(false);
    D.A.verify = ERR(429, "over_request_rate_limit"); await D.save(GOOD); ok(/Trop de demandes/.test(await D.txt("#save-msg")), "trop d'essais : lien gardé"); D.A.verify = null;
    D.A.update = ERR(422, "same_password"); await D.save(GOOD); ok(/déjà ton mot de passe/.test(await D.txt("#save-msg")), "même mot de passe qu'avant");
    ok(D.calls.find(c => c.name === "verify").body.token_hash === TOKEN && D.calls.find(c => c.name === "verify").body.type === "recovery", "bon jeton, bon type"); ok(!(await D.leak()).length, "session du lien et jeton nulle part " + await D.leak());
    // Lien accepté mais mot de passe pas changé : les autres pages restent fermées
    const Q = await D.ctx.newPage(); for (const f of ["index.html", "settings.html", "progress.html"]){ await Q.goto(BASE + f); await Q.waitForURL(/login|bienvenue/, { timeout: 6000 }).catch(() => {}); ok(/login|bienvenue/.test(Q.url()), f + " : pas ouverte par la session du lien"); } await Q.close();
    const v = D.n("verify"); D.A.update = { s: 422, b: { code: "weak_password", message: "weak", weak_password: { reasons: ["pwned"] } } }; await D.save(GOOD); ok(/trop faible/.test(await D.txt("#save-msg")), "refus du serveur : trop faible");
    D.A.update = null; await D.save(GOOD); ok(await D.see("#done") && D.n("verify") === v, "nouvel essai réussi sans réutiliser le lien"); ok(D.calls.filter(c => c.name === "update").every(c => c.auth === "Bearer recup"), "changement fait avec la session du lien");
    ok(!(await D.leak()).length, "toujours rien gardé"); await D.p.click("#done-btn"); await D.p.waitForURL(/login/); await D.wait(); ok(await D.p.inputValue("#email") === MAIL, "retour à la connexion, adresse remplie"); await D.end("lien");

    for (const [a, label] of [[ERR(403, "otp_expired"), "lien expiré ou déjà servi"], [ERR(400, "bad_jwt"), "lien refusé"]]){
      const E = await device({ answers: { verify: a } }); await E.open(LINK); await E.save(GOOD); ok(await E.see("#ask") && /expiré/.test(await E.txt("#ask-why")), label + " : demander un nouveau lien"); ok(!E.n("update"), label + " : rien changé"); await E.end(label); }
    { const E = await device({ answers: { update: ERR(403, "session_not_found") } }); await E.open(LINK); await E.save(GOOD); ok(await E.see("#ask"), "session du lien fermée : demander un nouveau lien"); await E.end("session fermée"); }
    for (const [f, label] of [["mot-de-passe.html?code=abc", "ancien modèle de mail"], ["mot-de-passe.html#access_token=x&type=recovery", "jeton direct"], ["mot-de-passe.html#jeton=<img src=x>", "lien abîmé"], ["mot-de-passe.html#error=access_denied&error_code=otp_expired", "erreur"]]){
      const E = await device(); await E.open(f); ok(await E.see("#ask-why") && E.p.url() === BASE + "mot-de-passe.html" && !E.calls.length, label + " : message, adresse nettoyée, aucune session"); await E.end(label); }
    { const E = await device(); await E.open("mot-de-passe.html"); await E.p.evaluate(t => { location.hash = "jeton=" + t; }, TOKEN); await E.wait(); ok(await E.see("#choose"), "lien ouvert dans la page déjà affichée");
      await E.p.reload(); await E.wait(); ok(await E.see("#ask") && !(await E.see("#ask-why")), "page rechargée : jeton oublié, on peut redemander"); await E.end("page déjà ouverte"); }
  });

  await part("apres", async () => {
    const names = D => D.calls.map(c => c.name + (c.scope ? ":" + c.scope : "")).join();
    { const D = await device(); await D.open(LINK); await D.save(GOOD); const push = D.calls.find(c => c.name === "push");
      ok(/verify,update,push,logout:global/.test(names(D)) && push.q.includes(UID) && !D.n("password"), "autres appareils déconnectés, rappels coupés (" + names(D) + ")"); ok(/déconnectés/.test(await D.txt("#done-more")), "dit à l'écran");
      ok(!(await D.p.evaluate(k => localStorage.getItem(k), KEY)), "cet appareil n'est pas connecté tout seul"); await D.end("appareil neuf"); }
    { const D = await device(); await D.open(LINK); await D.p.uncheck("#close-others"); await D.save(GOOD); ok(!D.n("push") && D.calls.filter(c => c.name === "logout").every(c => c.scope === "local") && !(await D.see("#done-more")), "case décochée : seule la session du lien est fermée"); await D.end("case décochée"); }
    { const D = await device({ answers: { logout: ERR(403, "refus") } }); await D.open(LINK); await D.save(GOOD); ok(/n'ont pas pu/.test(await D.txt("#done-more")) && /changé/.test(await D.txt("#done-text")), "déconnexion refusée : pas de fausse réussite"); await D.end("refus"); }
    { const D = await device({ answers: { push: ERR(500, "x") } }); await D.open(LINK); await D.save(GOOD); ok(/rappels n'ont pas pu/.test(await D.txt("#done-more")), "rappels non coupés : dit"); await D.end("rappels"); }
    { const D = await device({ signed: UID }); await D.open(LINK); ok(await D.see("#choose"), "déjà connecté ici : le lien marche quand même"); await D.save(GOOD); const i = names(D);
      ok(i.indexOf("password") > i.indexOf("logout:global"), "même compte ici : vraie connexion avec le nouveau mot de passe"); const s = await D.p.evaluate(k => localStorage.getItem(k), KEY); ok(s && !/recup/.test(s), "session gardée = celle du mot de passe, pas celle du lien");
      await D.p.click("#done-btn"); await D.p.waitForURL(/index/); await D.end("même compte"); }
    { const D = await device({ signed: OTHER }); await D.open(LINK); await D.save(GOOD); ok(/Un autre compte/.test(await D.txt("#done-text")) && !D.n("password"), "autre compte ouvert ici : expliqué, pas touché");
      ok((await D.p.evaluate(k => localStorage.getItem(k), KEY)).includes(OTHER), "session de l'autre compte gardée"); await D.end("autre compte"); }
  });

  await part("adresse", async () => {
    const L = "login.html#confirmation=" + TOKEN;
    { const D = await device(); await D.open(L); ok(await D.see("#confirm-box") && !D.n("verify") && D.p.url() === BASE + "login.html", "validation : rien au chargement, adresse nettoyée"); await D.p.click("#confirm-btn"); await D.wait();
      ok(D.calls[0].body.type === "email" && /confirmée/.test(await D.txt("#msg")) && !(await D.see("#confirm-box")), "validée à l'appui"); ok(!(await D.leak()).length && /login/.test(D.p.url()) && await D.p.inputValue("#email") === MAIL, "pas de session gardée, adresse remplie"); await D.end("validation"); }
    { const D = await device({ answers: { verify: ERR(403, "otp_expired") } }); await D.open(L); await D.p.click("#confirm-btn"); await D.wait(); ok(/expiré/.test(await D.txt("#msg")), "validation déjà faite ou expirée"); await D.end("validation expirée"); }
    { const D = await device({ answers: { verify: "net" } }); await D.open(L); await D.p.click("#confirm-btn"); await D.wait(); ok(/internet/.test(await D.txt("#msg")) && await D.see("#confirm-box"), "réseau coupé : bouton gardé"); await D.end("validation sans réseau"); }
    { const D = await device(); await D.open("login.html?connexion=1"); ok(!(await D.see("#confirm-box")), "connexion normale : pas de bandeau"); await D.end("connexion"); }
    // Les modèles de mail visent bien ces deux pages
    const mail = f => fs.readFileSync(path.join(__dirname, "../../docs/emails", f), "utf8").split("-->").slice(1).join("-->");
    const site = "https://calosport.fr/";
    ok(mail("mot-de-passe-oublie.html").split(site + "mot-de-passe.html#jeton={{ .TokenHash }}").length === 4 && !/ConfirmationURL/.test(mail("mot-de-passe-oublie.html")), "mail mot de passe : bon lien (bouton + secours)");
    ok(mail("confirmation-inscription-v2.html").split(site + "login.html#confirmation={{ .TokenHash }}").length === 4 && !/ConfirmationURL/.test(mail("confirmation-inscription-v2.html")), "mail d'inscription proposé : bon lien");
  });

  await part("affichage", async () => {
    for (const [width, lang, theme, size] of [[320, "fr", "light", null], [320, "en", "dark", "xlarge"], [320, "fr", "light", "xlarge"], [390, "en", "light", null], [820, "fr", "dark", null], [1440, "en", "dark", null]]){
      const D = await device({ width, lang, theme, size }), name = [width, lang, theme, size || ""].join("-");
      const look = async step => {
        const bad = await D.p.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1 && "débordement", ...[...document.querySelectorAll(".auth-card *")].filter(e => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName),
          ...[...document.querySelectorAll(".submit-btn")].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => "petit " + e.id)].filter(Boolean));
        const text = await D.p.evaluate(() => { const c = document.querySelector(".auth-card").cloneNode(true); document.body.append(c); c.querySelectorAll(".lang-switch").forEach(e => e.remove()); const t = c.innerText; c.remove(); return t; });
        ok(!bad.length && (lang === "fr" || !/[éèàç]|mot de passe|lien\b/i.test(text)), `${name} ${step} ${bad.slice(0, 4)}${lang === "en" ? " (anglais complet)" : ""}`);
        if (process.env.SHOTS) await D.p.screenshot({ path: `${process.env.SHOTS}/${step}-${name}.png`, fullPage: true });
      };
      await D.open("login.html?connexion=1"); await look("connexion"); await D.open("login.html#confirmation=" + TOKEN); await D.p.reload(); await D.p.evaluate(t => { location.hash = "confirmation=" + t; }, TOKEN); await D.wait(); await look("valider");
      await D.open("mot-de-passe.html"); await look("demande"); await D.ask("une.adresse.vraiment.tres.longue.pour.un.petit.telephone@exemple-de-domaine.fr"); await look("envoye");
      await D.open("calosport-icon.svg"); await D.open(LINK); await D.save("court"); await look("choisir"); await D.save(GOOD); await look("fait");
      await D.open("calosport-icon.svg"); await D.open("mot-de-passe.html?code=x"); await look("expire"); await D.end(name);
    }
    // Tout au clavier
    const K = await device(); await K.open(LINK); ok(await K.p.evaluate(() => document.activeElement.id) === "pw", "champ prêt à la frappe");
    await K.p.keyboard.type(GOOD); await K.p.keyboard.press("Tab"); await K.p.keyboard.type(GOOD); await K.p.keyboard.press("Enter"); await K.wait(900);
    ok(await K.see("#done") && await K.p.evaluate(() => document.activeElement.id) === "title", "enregistré au clavier, résultat annoncé"); await K.p.keyboard.press("Tab"); ok(await K.p.evaluate(() => document.activeElement.id) === "done-btn", "bouton suivant atteint"); await K.end("clavier");
  });

  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
