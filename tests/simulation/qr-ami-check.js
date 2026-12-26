// QR code du code ami (chantier 76) avec la fausse API : image relue par un vrai décodeur (toutes les tailles), lien ouvert connecté,
// sans être connecté (connexion et inscription), mon code, déjà ami, demandes en cours, introuvable, lien piégé, hors ligne, déconnexion.
// Le décodeur n'est pas dans le dépôt : npm i jsqr@1.4.0 dans un dossier à part, puis (serveur : python3 -m http.server 8765 à la racine)
//   JSQR=/chemin/node_modules/jsqr node tests/simulation/qr-ami-check.js   (SHOTS=dossier : captures)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, RPC, api, session } = require("./fake-api");
const jsQR = (m => m.default || m)(require(process.env.JSQR || "jsqr"));
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", LINK = "calosport-ami-link", MINE = "calosport-friend-code-" + UID;
const LEA = { id: "ami-lea", username: "lea", full_name: "Léa" };
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
Object.assign(RPC, { my_friend_code: "K7P4-X92M", get_friends_list: [], send_friend_request: { ok: true }, search_users_by_username: [LEA] });
// PART=affichage|connecte|connexion|inscription|horsligne : une seule partie (elles peuvent tourner en même temps)
const part = n => !process.env.PART || process.env.PART === n;
let lastQuery = null;

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 240000).unref();
  const open = async ({ logged = true, lang = "fr", theme = "light", width = 390, height = 844, sw = "block" } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: sw, locale: "fr-FR" });
    const D = { ctx, down: false, errs: [], ext: [] };
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url();
      if (D.down) return r.abort("internetdisconnected");
      if (!u.startsWith(SB)){ D.ext.push(u); return r.abort(); }
      if (u.includes("search_users_by_username") && r.request().method() === "POST") lastQuery = r.request().postDataJSON().p_query;
      return api(r);
    });
    db.profiles[0].theme_preference = theme;
    await ctx.addInitScript(({ k, s, lang, theme }) => {
      if (location.protocol === "about:" || localStorage.getItem("t-init")) return; localStorage.setItem("t-init", "1");
      if (s) localStorage.setItem(k, s);
      localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-theme-pref", theme); localStorage.setItem("calosport-theme-resolved", theme);
    }, { k: KEY, s: logged ? JSON.stringify(session(3600)) : null, lang, theme });
    const p = D.p = await ctx.newPage();
    p.on("pageerror", e => D.errs.push(e.message.slice(0, 200)));
    p.on("console", m => { if (/Content Security Policy/i.test(m.text())) D.errs.push(m.text().slice(0, 200)); });
    D.go = async (path, ms = 1500) => { await p.goto("about:blank"); await p.goto(BASE + path, { waitUntil: "load" }); await p.waitForTimeout(ms); };
    D.ls = k => p.evaluate(k => localStorage.getItem(k), k);
    D.res = () => p.locator("#search-results").innerText();
    D.shot = async n => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
    return D;
  };
  const requests = () => writes.filter(w => w.table === "send_friend_request").length;
  const searches = () => writes.filter(w => w.table === "search_users_by_username").length;
  // Relecture par le décodeur : pixels du canvas, puis capture réelle de l'écran
  const readCanvas = async p => { const i = await p.evaluate(() => { const c = document.querySelector(".qr-dialog canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height); return { w: c.width, h: c.height, d: Array.from(d.data) }; });
    const r = jsQR(Uint8ClampedArray.from(i.d), i.w, i.h, { inversionAttempts: "dontInvert" }); return r && r.data; };
  const readScreen = async p => { const png = (await p.screenshot()).toString("base64");
    const i = await p.evaluate(async b => { const im = new Image(); im.src = "data:image/png;base64," + b; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: Array.from(g.getImageData(0, 0, c.width, c.height).data) }; }, png);
    const r = jsQR(Uint8ClampedArray.from(i.d), i.w, i.h, { inversionAttempts: "dontInvert" }); return r && r.data; };

  // ---------- affichage du QR code ----------
  if (part("affichage")) for (const v of [{ lang: "fr", theme: "light" }, { lang: "en", theme: "dark" }, { lang: "fr", theme: "dark", width: 1280, height: 800 }, { lang: "fr", theme: "light", width: 320, height: 480 }]){
    const D = await open(v), p = D.p, tag = `[${v.lang} ${v.theme} ${v.width || 390}] `;
    await D.go("social.html"); await p.evaluate(() => switchSocialTab("amis"));
    await D.shot(`carte-${v.lang}-${v.theme}-${v.width || 390}`);
    await p.locator("#friend-code-qr").click(); await p.waitForTimeout(400);
    const want = BASE + "social.html#ami=K7P4-X92M";
    ok(await readCanvas(p) === want, tag + "image relue par le décodeur");
    ok(await readScreen(p) === want, tag + "capture de l'écran relue par le décodeur");
    const st = await p.evaluate(() => { const c = document.querySelector(".qr-dialog canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, r = c.getBoundingClientRect(), dl = c.parentNode.getBoundingClientRect(); let other = 0; for (let i = 0; i < d.length; i += 4) if (!((d[i] === 0 || d[i] === 255) && d[i] === d[i + 1] && d[i] === d[i + 2] && d[i + 3] === 255)) other++;
      return { other, corner: d[0], w: r.width, h: r.height, over: document.documentElement.scrollWidth - innerWidth, inside: dl.left >= 0 && dl.right <= innerWidth && dl.top >= 0 && dl.bottom <= innerHeight, text: c.parentNode.innerText }; });
    ok(st.other === 0 && st.corner === 255, tag + "seulement du noir et du blanc, marge blanche");
    ok(st.w >= 180 && Math.abs(st.w - st.h) < 1.5 && st.over <= 1 && st.inside, tag + "carré, sans débordement " + JSON.stringify([st.w, st.h, st.over, st.inside]));
    ok(st.text.includes("K7P4-X92M") && (v.lang === "en" ? /My QR code[\s\S]*camera[\s\S]*Close/ : /Mon QR code[\s\S]*appareil photo[\s\S]*Fermer/).test(st.text), tag + "textes");
    await D.shot(`qr-${v.lang}-${v.theme}-${v.width || 390}`);
    await p.keyboard.press("Escape"); ok(!(await p.locator(".qr-dialog").isVisible()), tag + "fermé avec Échap");
    if (v.width === 1280){
      // Toutes les versions (1 à 10) et tous les masques possibles, relus un par un
      const texts = [...Array(213)].map((_, i) => ("Calosport é#" + i + "/").repeat(20)).map((s, i) => { let o = ""; for (const c of s){ if (Buffer.byteLength(o + c) > i + 1) break; o += c; } return o; });
      const bad = [];
      for (const s of texts){
        const m = await p.evaluate(s => qrMatrix(s), s), n = m.length + 8, px = 4, W = n * px, d = new Uint8ClampedArray(W * W * 4).fill(255);
        m.forEach((row, y) => row.forEach((on, x) => { if (on) for (let a = 0; a < px; a++) for (let b = 0; b < px; b++){ const k = (((y + 4) * px + a) * W + (x + 4) * px + b) * 4; d[k] = d[k + 1] = d[k + 2] = 0; } }));
        const r = jsQR(d, W, W, { inversionAttempts: "dontInvert" }); if (!r || r.data !== s) bad.push(Buffer.byteLength(s));
      }
      ok(!bad.length, `213 textes de 1 à 213 octets relus${bad.length ? " ; ratés : " + bad.join(",") : ""}`);
      ok(await p.evaluate(() => { try { qrMatrix("x".repeat(214)); return false; } catch (e){ return true; } }), "texte trop long refusé");
      // Nouveau code
      RPC.my_friend_code = "N3WC-9DE2"; await p.getByRole("button", { name: "Nouveau code" }).click(); await p.locator(".app-dialog .ok").click(); await p.waitForTimeout(500);
      await p.locator("#friend-code-qr").click(); await p.waitForTimeout(200);
      ok(await readCanvas(p) === BASE + "social.html#ami=N3WC-9DE2" && await D.ls(MINE) === "N3WC-9DE2", "nouveau code : QR code et copie à jour");
      RPC.my_friend_code = "K7P4-X92M";
    }
    ok(!D.errs.length && !D.ext.length, tag + "ni erreur ni service extérieur " + D.errs.concat(D.ext).join(" | "));
    await D.ctx.close();
  }

  // ---------- lien ouvert en étant connecté ----------
  if (part("connecte")){
    const D = await open(), p = D.p; let n = requests();
    await D.go("social.html#ami=abcd-efgh");
    ok(p.url() === BASE + "social.html", "code retiré de l'adresse : " + p.url());
    ok(await p.locator("#social-panel-amis").isVisible() && await p.inputValue("#search-input") === "ABCD-EFGH" && lastQuery === "ABCD-EFGH", "onglet Amis, code rempli et cherché");
    ok((await D.res()).includes("Léa") && requests() === n, "personne montrée, aucune demande envoyée toute seule");
    ok(await D.ls(LINK) === null, "code oublié une fois utilisé");
    await D.shot("lien-personne");
    await p.locator("#search-results .pbtn.add").click(); await p.waitForTimeout(400);
    ok(requests() === n + 1, "demande envoyée par l'appui sur « Ajouter »");
    const s = searches(); await p.reload(); await p.waitForTimeout(1200);
    ok(searches() === s && !(await p.locator("#social-panel-amis").isVisible()), "recharger ne rejoue pas le lien");
    // Page déjà ouverte : même onglet, nouveau lien
    await p.evaluate(() => { location.hash = "#ami=WXYZ-2345"; }); await p.waitForTimeout(600);
    ok(lastQuery === "WXYZ-2345" && p.url() === BASE + "social.html", "lien ouvert sur la page déjà affichée");

    // Mon propre code
    const s2 = searches(); await D.go("social.html#ami=K7P4-X92M");
    ok(/ton propre code/.test(await D.res()) && searches() === s2 && await D.ls(LINK) === null, "mon propre code"); await D.shot("lien-mon-code");

    // Liens existants
    for (const [f, re, name] of [[{ status: "accepted" }, /Vous êtes déjà amis/, "déjà ami"], [{ status: "pending", is_incoming_request: true }, /accepte-la ci-dessous/, "demande déjà reçue"], [{ status: "pending", is_incoming_request: false }, /Demande déjà envoyée/, "demande déjà envoyée"]]){
      RPC.get_friends_list = [{ friendship_id: "f1", friend_id: "ami-lea", username: "lea", full_name: "Léa", xp_total: 10, ...f }];
      await D.go("social.html#ami=ABCDEFGH");
      ok(re.test(await D.res()) && await p.locator("#search-results .pbtn.add").count() === 0, name); await D.shot("lien-" + name.replace(/ /g, "-"));
    }
    RPC.get_friends_list = [];

    // Bloquée ou introuvable : le serveur répond pareil (schema_v75), l'écran aussi, comme pour une recherche à la main
    RPC.search_users_by_username = [];
    await D.go("social.html#ami=ABCD-EFGH"); const viaLink = await D.res();
    await p.fill("#search-input", "ABCD-EFGH"); await p.press("#search-input", "Enter"); await p.waitForTimeout(300);
    ok(/Personne avec ce code/.test(viaLink) && viaLink === await D.res() && await D.ls(LINK) === null, "bloquée ou introuvable : même message"); 
    RPC.search_users_by_username = [LEA];

    // Liens piégés ou abîmés : rien n'est cherché, rien n'est affiché de leur contenu
    for (const bad of ["<img src=x onerror=window.__x=1>", "%3Cimg%20src%3Dx%20onerror%3Dwindow.__x%3D1%3E", "%E0%A4%A", "", "ABCD-EFG0", "lea", "@lea", "ABCD-EFGHJ", "A".repeat(5000), "ABCD-EFGH&access_token=x"]){
      const s3 = searches(); await D.go("social.html#ami=" + bad, 1100);
      const txt = await D.res();
      ok(/n'est pas valable/.test(txt) && !/img|lea|AAAA/.test(txt) && searches() === s3 && p.url() === BASE + "social.html" && !(await p.evaluate(() => window.__x)) && await D.ls(LINK) === null, "lien refusé : " + bad.slice(0, 40));
    }
    ok(!D.errs.length, "aucune erreur " + D.errs.join(" | "));

    // Déconnexion : mon code et un code en attente sont effacés
    ok(await D.ls(MINE) === "K7P4-X92M", "mon code gardé sur l'appareil");
    await p.evaluate(k => localStorage.setItem(k, JSON.stringify({ code: "ABCD-EFGH", at: Date.now() })), LINK);
    await p.evaluate(() => logout()); await p.waitForURL("**/bienvenue.html"); await p.waitForTimeout(500);
    ok(await D.ls(MINE) === null && await D.ls(LINK) === null, "déconnexion : codes effacés");
    await D.ctx.close();
  }

  // ---------- pas connecté : connexion ----------
  if (part("connexion")) for (const lang of ["fr", "en"]){
    const D = await open({ logged: false, lang, theme: lang === "en" ? "dark" : "light" }), p = D.p;
    await D.go("social.html#ami=ABCD-EFGH"); await p.waitForURL("**/login.html"); await p.waitForTimeout(500);
    const note = await p.locator("#friend-link-note").innerText();
    ok(note.includes("ABCD-EFGH") && (lang === "en" ? /saved: sign in/ : /gardé : connecte-toi/).test(note), "connexion : code annoncé (" + lang + ")"); await D.shot("connexion-" + lang);
    await p.fill("#email", "test@example.com"); await p.fill("#password", "Motdepasse-123"); await p.click("#submit-btn");
    await p.waitForURL("**/social.html"); await p.waitForTimeout(1500);
    ok((await D.res()).includes("Léa") && await D.ls(LINK) === null, "après la connexion : personne montrée, code oublié (" + lang + ") " + JSON.stringify([await D.res(), await D.ls(LINK)]));
    await D.go("login.html?connexion=1", 800); ok(/index\.html$/.test(p.url()), "ensuite, connexion → accueil comme avant");
    ok(!D.errs.length, "aucune erreur " + D.errs.join(" | "));
    await D.ctx.close();
  }

  // ---------- nouveau compte : accord santé puis questions du début ----------
  if (part("inscription")){
    const D = await open({ logged: false }), p = D.p, prof = db.profiles[0], keep = { ...prof };
    Object.assign(prof, { health_consent_at: null, onboarding_completed: false });
    await D.go("social.html#ami=ABCD-EFGH"); await p.waitForURL("**/login.html"); await p.waitForTimeout(400);
    await p.evaluate(({ k, s }) => localStorage.setItem(k, s), { k: KEY, s: JSON.stringify(session(3600)) });   // e-mail confirmé
    await D.go("index.html"); await p.waitForURL("**/consent.html"); await p.waitForTimeout(500);
    await p.check("#consent-health"); await p.check("#consent-terms"); await p.click("#consent-accept");
    await p.waitForURL("**/onboarding.html"); await p.waitForTimeout(1000);
    ok(!!(await D.ls(LINK)), "code gardé pendant l'accord et les questions");
    await p.evaluate(() => { currentUser && 0; showMerciThenGo(friendLinkNext("index.html")); }); prof.onboarding_completed = true;
    await p.waitForTimeout(600); if (await p.locator("#merci-go").count()) await p.click("#merci-go");
    await p.waitForURL("**/social.html"); await p.waitForTimeout(1500);
    ok((await D.res()).includes("Léa") && await D.ls(LINK) === null, "après l'inscription : personne montrée, code oublié");
    // Code trop ancien
    await p.evaluate(k => localStorage.setItem(k, JSON.stringify({ code: "ABCD-EFGH", at: Date.now() - 25 * 3600000 })), LINK);
    const s = searches(); await D.go("social.html"); ok(searches() === s && await D.ls(LINK) === null, "code de plus de 24 h oublié");
    ok(!D.errs.length, "aucune erreur " + D.errs.join(" | "));
    Object.assign(prof, keep); await D.ctx.close();
  }

  // ---------- hors ligne ----------
  if (part("horsligne")){
    const D = await open({ sw: "allow" }), p = D.p;
    await D.go("social.html", 4000); D.down = true; await D.ctx.setOffline(true);
    await p.reload(); await p.waitForTimeout(2500);
    await p.evaluate(() => switchSocialTab("amis")); await p.locator("#friend-code-qr").click(); await p.waitForTimeout(300);
    ok(await readCanvas(p) === BASE + "social.html#ami=K7P4-X92M", "hors ligne : page rechargée, QR code affiché");
    await p.keyboard.press("Escape");
    await p.evaluate(() => { location.hash = "#ami=ABCD-EFGH"; }); await p.waitForTimeout(1500);
    ok(/Pas de réseau/.test(await D.res()) && !!(await D.ls(LINK)), "hors ligne : lien gardé"); await D.shot("hors-ligne");
    D.down = false; await D.ctx.setOffline(false); await p.waitForTimeout(500);
    await p.getByRole("button", { name: "Rechercher" }).click(); await p.waitForTimeout(1000);
    ok((await D.res()).includes("Léa") && await D.ls(LINK) === null, "retour du réseau : personne montrée, code oublié");
    await D.ctx.close();
  }
  await browser.close();
  console.log(fails ? `${fails} ÉCHEC(S)` : "TOUT EST OK");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
