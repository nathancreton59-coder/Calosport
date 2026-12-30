// Inscription et retour du lien de confirmation (FR / EN), Supabase simulé. Serveur local port 8765.
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765/";
let bad = 0; const ok = (c, m) => { console.log(c ? "OK   " : "ÉCHEC", m); if (!c) bad++; };
(async () => {
  const b = await chromium.launch();
  for (const lang of ["fr", "en"]){
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await ctx.addInitScript(l => localStorage.setItem("calosport-lang", l), lang);
    let answer = null, sent = null, body = null;
    await ctx.route("**/*.supabase.co/**", r => {
      if (r.request().url().includes("/signup")) { sent = r.request().url(); body = r.request().postDataJSON(); }
      return r.fulfill({ status: answer.s, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(answer.b) });
    });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
    const msg = () => p.locator("#msg").innerText();
    const signup = async (news) => {
      await p.goto(BASE + "login.html?connexion=1"); await p.evaluate(() => switchTab("signup"));
      await p.fill("#full_name", "Test"); await p.fill("#email", "test@exemple.fr"); await p.fill("#password", "Abcdefgh123!x"); await p.check("#accept-terms");
      ok(await p.isVisible("#news-check") && !(await p.isChecked("#news-mail")), lang + " : case des mails visible, jamais cochée d'avance");
      if (lang === "en") ok(!/[éèêç]/.test(await p.innerText("#news-check")), "en : case traduite");
      if (news) await p.check("#news-mail");
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/compte-${lang}${news ? "-cochee" : ""}.png`, fullPage: true });
      await p.click("#submit-btn"); await p.waitForTimeout(700);
    };
    answer = { s: 200, b: { id: "1", email: "test@exemple.fr", confirmation_sent_at: "2026-12-24T12:00:00Z" } };
    await signup();
    ok(sent && new URL(sent).searchParams.get("redirect_to") === BASE + "login.html", lang + " : le lien ramène sur login.html");
    ok((await msg()).startsWith(lang === "fr" ? "Compte créé !" : "Account created!"), lang + " : message « Compte créé » visible");
    ok(!("news_mail" in body.data), lang + " : pas cochée, rien de noté");
    ok(!(await p.isVisible("#news-check")), lang + " : case masquée sur « Se connecter »");
    await signup(true); ok(body.data.news_mail === true, lang + " : cochée, choix gardé avec le compte");
    answer = { s: 500, b: { code: 500, error_code: "unexpected_failure", msg: "Error sending confirmation email" } };
    await signup();
    ok((await msg()).startsWith(lang === "fr" ? "Le mail de confirmation" : "The confirmation email"), lang + " : envoi raté expliqué");
    answer = { s: 400, b: { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" } };
    await p.goto(BASE + "login.html?connexion=1"); await p.fill("#email", "a@b.fr"); await p.fill("#password", "x"); await p.click("#submit-btn"); await p.waitForTimeout(700);
    ok((await msg()) === (lang === "fr" ? "E-mail ou mot de passe incorrect." : "Wrong email or password."), lang + " : mauvais mot de passe");
    await p.goto(BASE + "login.html?code=abc"); await p.waitForTimeout(900);
    ok((await msg()).startsWith(lang === "fr" ? "Adresse confirmée" : "Email confirmed"), lang + " : lien ouvert sur un autre appareil");
    await p.goto(BASE + "login.html?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"); await p.waitForTimeout(700);
    ok(/expiré|expired/.test(await msg()), lang + " : lien déjà utilisé");
    ok(!errs.length, lang + " : aucune erreur JavaScript " + errs); await ctx.close();
  }
  await b.close(); console.log(bad ? bad + " échec(s)" : "Tout est bon."); process.exit(bad ? 1 : 0);
})();
