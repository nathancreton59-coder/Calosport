// Entrée de l'appli : sans compte, l'accueil n'est jamais dessiné (gate.js) et la page de bienvenue s'affiche (FR/EN, 7 tailles, tout sur un écran).
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/bienvenue-check.js   (SHOTS=dossier pour les images)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
const TOKEN = "sb-chudgiyvesnjftggbpyx-auth-token", SHOTS = process.env.SHOTS;
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(), errors = [];
  const open = async (o = {}) => {
    const ctx = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block", reducedMotion: "reduce" });
    // Tout moment où une page protégée est réellement visible est noté
    await ctx.exposeFunction("seen", p => ctx.seen.push(p)); ctx.seen = [];
    await ctx.addInitScript(([k, s, ls]) => {
      if (s && !localStorage.getItem("__t")) localStorage.setItem(k, s);
      if (!localStorage.getItem("__t")) for (const [a, v] of Object.entries(ls)) localStorage.setItem(a, v);
      localStorage.setItem("__t", "1");
      const look = () => { const e = document.querySelector(".main-inner, .sidebar, .bottom-nav"); if (e && document.body && getComputedStyle(document.body).visibility === "visible" && getComputedStyle(document.documentElement).display !== "none") window.seen(location.pathname.split("/").pop()); requestAnimationFrame(look); };
      requestAnimationFrame(look);
    }, [TOKEN, o.signed ? JSON.stringify(session(360000)) : null, o.ls || {}]);
    await ctx.route(SB + "/**", async r => { await new Promise(f => setTimeout(f, 400)); await api(r).catch(() => {}); });
    const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message)); return { ctx, page };
  };
  const at = p => new URL(p.url()).pathname.split("/").pop();

  for (const [from, to] of [["", "bienvenue.html"], ["index.html?eau=1", "bienvenue.html"], ["sport.html", "bienvenue.html"], ["settings.html", "bienvenue.html"], ["login.html", "bienvenue.html"], ["login.html?connexion=1", "login.html"], ["login.html?confirme=1", "login.html"], ["social.html#ami=K7P4-X92M", "login.html"]]){
    const { ctx, page } = await open(); await page.goto(BASE + from).catch(() => {}); await page.waitForTimeout(900);
    ok(at(page) === to && !ctx.seen.length, `sans compte, « ${from || "calosport.fr"} » → ${to}, rien d'autre affiché avant (${ctx.seen.length})`);
    if (/ami/.test(from)) ok(await page.locator("#friend-link-note").isVisible(), "code ami gardé");
    await ctx.close();
  }
  { const { ctx, page } = await open({ ls: { "calosport-session-closed": JSON.stringify({ at: Date.now() }) } }); await page.goto(BASE); await page.waitForTimeout(900); ok(at(page) === "login.html", "session fermée à distance → connexion"); await ctx.close(); }
  { const { ctx, page } = await open({ signed: true }); await page.goto(BASE + "bienvenue.html").catch(() => {}); await page.waitForTimeout(2500); ok(at(page) === "index.html" && ctx.seen.length > 0, "déjà connecté : la bienvenue mène à l'accueil");
    ok(await page.evaluate(() => localStorage.getItem("calosport-entry-ok")) === UID, "compte retenu sur l'appareil");
    await page.evaluate(() => { setTimeout(logout, 0); }); await page.waitForURL(/bienvenue|login/, { timeout: 8000 }).catch(() => {}); ok(at(page) === "bienvenue.html", "déconnexion → bienvenue");
    await page.click(".btn.second"); await page.waitForTimeout(700); ok(at(page) === "login.html", "« J'ai déjà un compte » → connexion"); await page.reload(); await page.waitForTimeout(500); ok(at(page) === "login.html", "recharger la connexion : on y reste");
    await page.evaluate(([k, s, u]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-entry-ok", u); }, [TOKEN, JSON.stringify(session(360000)), UID]); await page.goto(BASE + "index.html"); await page.waitForTimeout(1500);
    ctx.seen.length = 0; await page.reload({ waitUntil: "commit" }); await page.waitForTimeout(350); ok(ctx.seen.length > 0, "ouvertures suivantes : accueil affiché sans attendre le serveur"); await ctx.close(); }
  { const keep = db.profiles[0].health_consent_at; db.profiles[0].health_consent_at = null; const { ctx, page } = await open({ signed: true }); await page.goto(BASE + "index.html").catch(() => {}); await page.waitForTimeout(2500);
    ok(at(page) === "consent.html" && !ctx.seen.includes("index.html"), "nouveau compte : accord santé sans voir l'accueil avant"); db.profiles[0].health_consent_at = keep; await ctx.close(); }

  for (const lang of ["fr", "en"]) for (const [w, h] of [[320, 568], [360, 640], [390, 664], [390, 844], [768, 1024], [844, 390], [1280, 720]]) for (const theme of ["dark", "light"]){
    const { ctx, page } = await open({ w, h, ls: { "calosport-lang": lang, "calosport-theme-resolved": theme } });
    await page.goto(BASE + "bienvenue.html"); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, scroll: document.documentElement.scrollHeight - innerHeight,
      small: [...document.querySelectorAll("a,button")].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).length, text: document.body.innerText + document.title }));
    const fr = lang === "en" ? r.text.replace("Français", "").match(/[^\n]*(?:[éèàêç]|\b(?:tes|ton|une|sans|avec|repas|Aide)\b)[^\n]*/g) : null;
    ok(r.over <= 0 && r.scroll <= 0 && !r.small && !fr, `${lang} ${w} × ${h} ${theme} : tout tient sur un écran (${r.scroll}, ${r.over})${fr ? " ; en français : " + fr.join(" | ") : ""}`);
    if (SHOTS && (lang === "fr" || w === 390 && theme === "dark")) await page.screenshot({ path: `${SHOTS}/${lang}-${w}x${h}-${theme}.png`, fullPage: true });
    if (h === 844 && theme === "dark"){ await page.click(".btn.main"); await page.waitForTimeout(700); ok(at(page) === "login.html" && await page.locator("#name-field").isVisible(), lang + " : « Créer mon compte » ouvre l'inscription");
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${lang}-login.png` }); await page.click(".top .name"); await page.waitForTimeout(300); ok(at(page) === "bienvenue.html", "retour à la bienvenue"); }
    await ctx.close();
  }
  // Connexion : tient sur un écran de téléphone, rien ne déborde
  for (const lang of ["fr", "en"]) for (const [w, h, theme] of [[390, 844, "dark"], [390, 844, "light"], [320, 568, "dark"], [768, 1024, "light"], [1280, 800, "light"]]) for (const q of ["connexion", "inscription"]){
    const { ctx, page } = await open({ w, h, ls: { "calosport-lang": lang, "calosport-theme-resolved": theme } }); await page.goto(BASE + "login.html?" + q + "=1"); await page.waitForTimeout(400);
    const [x, y] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    ok(x <= 0 && (y <= 0 || h === 568 || q === "inscription"), `${q} ${lang} ${w} × ${h} ${theme} (${x}, ${y})`);
    if (SHOTS && lang === "fr") await page.screenshot({ path: `${SHOTS}/${q}-${w}-${theme}.png`, fullPage: true }); await ctx.close();
  }
  ok(!errors.length, "aucune erreur " + errors.slice(0, 3).join(" ; "));
  await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
