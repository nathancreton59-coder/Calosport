// Contrôle de la liste de courses partagée (chantier 35, shopping-share.js) avec la fausse base :
// propriétaire : inviter un ami accepté (pas les demandes en attente), cocher / ajouter / retirer → modifications envoyées,
// changement fait par l'ami visible après relecture, arrêter le partage → la liste reste ;
// membre : invitation, Rejoindre, sa propre liste jamais modifiée, cocher, hors ligne (modifications gardées puis
// envoyées une seule fois), Quitter → sa liste revient ; mode « carnet de sport » : bloc caché ;
// en français et en anglais, téléphone et ordinateur, sans débordement.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/shopshare-check.js
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";

(async () => {
  const p = P.all().find(x => !x.fresh && x.type === "nutrition") || P.all().find(x => !x.fresh);
  const browser = await chromium.launch();
  let ok = 0; const problems = [];
  const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };

  for (const lang of ["fr", "en"]){
    for (const dev of [{ w: 360, h: 760, mobile: true }, { w: 1280, h: 800 }]){
      const tag = `[${lang} ${dev.w}px]`;
      const newPage = async (extra) => {
        const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: !!dev.mobile, isMobile: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
        const db = P.buildDb(p);
        (db.profiles || []).forEach(x => { x.tutorial_done_at = new Date().toISOString(); x.app_mode = "both"; });
        db.__friends = [
          { friendship_id: "f1", friend_id: "ami-1", username: "lea", full_name: "Léa <b>", status: "accepted", xp_total: 10 },
          { friendship_id: "f2", friend_id: "ami-2", username: "tom", full_name: "Tom", status: "pending", xp_total: 0 }
        ];
        db.meal_plans = [{ user_id: p.id, plan: {}, shopping: [
          { k: "n:oeuf", n: "Œufs", g: 110, r: "🥩 Viandes, poissons, œufs", pc: 55, c: false },
          { k: "m:1", n: "Ma liste à moi", g: null, r: "📝 Autres", m: true, c: false }
        ], updated_at: new Date().toISOString() }];
        extra && extra(db);
        await ctx.addInitScript(({ s, lang }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", lang); }, { s: JSON.stringify(db), lang });
        await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
        await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
        const page = await ctx.newPage();
        page.__errs = []; page.on("pageerror", e => page.__errs.push(e.message.slice(0, 160)));
        await page.goto(BASE + "recettes.html?tab=courses", { waitUntil: "load" });
        await page.waitForFunction(() => typeof SHS !== "undefined" && SHS.loaded, null, { timeout: 8000 }).catch(() => {});
        return { ctx, page };
      };
      const simdb = page => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
      const boxTxt = page => page.locator("#shs-box").innerText().catch(() => "");
      const noOverflow = async (page, where) => {
        const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(w <= 1, `${tag} débordement horizontal ${where} (${w}px)`);
      };
      const closeDialog = page => page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /^(OK|Ok)$/.test(x.innerText.trim())); if (b) b.click(); });
      const confirmDialog = page => page.evaluate(() => { const b = [...document.querySelectorAll(".app-dialog button, .app-modal button, [role=alertdialog] button, [role=dialog] button")].filter(x => x.offsetParent).pop(); if (b) b.click(); });

      // ===== Propriétaire =====
      {
        const { ctx, page } = await newPage();
        const btn = page.locator("#shs-box .shs-start");
        check(await btn.isVisible().catch(() => false), tag + " bouton « Partager avec un ami » absent");
        if (lang === "en") check(/Share with a friend/.test(await btn.innerText().catch(() => "")), tag + " bouton non traduit");
        await btn.click().catch(() => {});
        await page.waitForSelector("#shs-friends .shs-friend", { timeout: 4000 }).catch(() => {});
        check(await page.locator("#shs-friends .shs-friend").count() === 1, tag + " liste des amis (seulement les acceptés)");
        check(/Léa <b>/.test(await page.locator("#shs-friends").innerText().catch(() => "")), tag + " nom de l'ami non protégé");
        check(await page.locator("#shs-go").isDisabled(), tag + " « Inviter » actif sans ami coché");
        await noOverflow(page, "fenêtre d'invitation");
        await page.locator("#shs-friends input").first().check().catch(() => {});
        await page.locator("#shs-go").click().catch(() => {});
        await page.waitForTimeout(700);
        await closeDialog(page);
        let d = await simdb(page);
        check(d.__shopShare && d.__shopShare.role === "owner" && d.__shopShare.items.length === 2, tag + " partage non créé avec la liste : " + JSON.stringify(d.__shopShare || null).slice(0, 200));
        let t = await boxTxt(page);
        check(lang === "fr" ? /Liste partagée avec Léa/.test(t) && /invitation envoyée/.test(t) : /List shared with Léa/.test(t) && /invitation sent/.test(t), tag + " bandeau propriétaire : " + t.replace(/\s+/g, " "));
        // cocher / ajouter / retirer
        await page.locator(".sh-item input[type=checkbox]").first().check().catch(() => {});
        await page.fill("#sh-new", "Café");
        await page.locator("#sh-new").press("Enter");
        await page.waitForTimeout(900);
        d = await simdb(page);
        const ops = (d.__shopOps || []).map(o => o.op);
        check(ops.includes("check") && ops.includes("set"), tag + " modifications non envoyées : " + ops.join(","));
        check((d.__shopShare.items || []).some(x => x.n === "Café") && (d.__shopShare.items || []).some(x => x.c), tag + " liste commune non à jour");
        // l'ami ajoute un article de son côté → visible après relecture
        await page.evaluate(() => supabaseClient.rpc("__sim_shop_friend", { item: { k: "m:ami", n: "Ajouté par Léa", r: "📝 Autres", m: true, c: false } }));
        await page.locator("#shs-box button[aria-label]").first().click().catch(() => {});
        await page.waitForTimeout(600);
        check(/Ajouté par Léa/.test(await page.locator("#sh-list").innerText().catch(() => "")), tag + " changement de l'ami non affiché après relecture");
        check(!/invitation/.test(await boxTxt(page)), tag + " « invitation envoyée » encore affiché après acceptation");
        await noOverflow(page, "liste partagée");
        // retirer un article
        const before = await page.locator(".sh-item").count();
        await page.locator(".sh-remove").last().click().catch(() => {});
        await page.waitForTimeout(800);
        d = await simdb(page);
        check((d.__shopOps || []).some(o => o.op === "remove") && d.__shopShare.items.length === before - 1, tag + " retrait non envoyé");
        // arrêter le partage → la liste reste
        const nItems = d.__shopShare.items.length;
        await page.locator("#shs-box .mp-mini.danger").click().catch(() => {});
        await page.waitForTimeout(300);
        await confirmDialog(page);
        await page.waitForTimeout(800);
        d = await simdb(page);
        check(!d.__shopShare, tag + " partage non arrêté");
        check(await page.locator(".sh-item").count() === nItems, tag + " la liste n'est pas gardée après l'arrêt (" + await page.locator(".sh-item").count() + "/" + nItems + ")");
        check(await page.locator("#shs-box .shs-start").isVisible().catch(() => false), tag + " bouton de partage absent après l'arrêt");
        check(!page.__errs.length, tag + " erreurs JS (propriétaire) : " + page.__errs.join(" | "));
        await ctx.close();
      }

      // ===== Membre =====
      {
        const shared = [{ k: "n:riz", n: "Riz", g: 500, r: "🥫 Épicerie", c: false }, { k: "m:x", n: "Lessive", r: "📝 Autres", m: true, c: false }];
        const { ctx, page } = await newPage(db => { db.__shopInvites = [{ share_id: "share-1", owner_name: "Léa <b>", count: 2, items: shared }]; });
        let t = await boxTxt(page);
        check(lang === "fr" ? /Léa <b> te propose de partager sa liste/.test(t) : /Léa <b> invites you to share their shopping list/.test(t), tag + " invitation non affichée : " + t.replace(/\s+/g, " "));
        await noOverflow(page, "invitation");
        await page.locator("#shs-box .shs-invite button").first().click().catch(() => {});
        await page.waitForTimeout(700);
        let names = await page.locator("#sh-list").innerText().catch(() => "");
        check(/Lessive/.test(names) && !/Ma liste à moi/.test(names), tag + " la liste commune n'est pas affichée après Rejoindre");
        t = await boxTxt(page);
        check(lang === "fr" ? /Liste de Léa <b>/.test(t) : /Léa <b>'s list/.test(t), tag + " bandeau membre : " + t.replace(/\s+/g, " "));
        await page.locator(".sh-item input[type=checkbox]").first().check().catch(() => {});
        await page.waitForTimeout(1200);
        let d = await simdb(page);
        check((d.__shopShare.items || []).some(x => x.c), tag + " coche non envoyée");
        const own = (d.meal_plans || []).find(x => x.user_id === p.id);
        check(own && own.shopping.length === 2 && own.shopping.some(x => x.n === "Ma liste à moi") && !own.shopping.some(x => x.n === "Lessive"), tag + " la liste personnelle du membre a été modifiée : " + JSON.stringify(own && own.shopping).slice(0, 200));
        // hors ligne : coupure du réseau pour les fonctions de la liste partagée
        await page.evaluate(() => { const orig = supabaseClient.rpc.bind(supabaseClient); window.__off = true; supabaseClient.rpc = (n, a) => window.__off && /shopping/.test(n) ? Promise.resolve({ data: null, error: { message: "Failed to fetch" } }) : orig(n, a); });
        await page.fill("#sh-new", "Pommes hors ligne");
        await page.locator("#sh-new").press("Enter");
        await page.waitForTimeout(900);
        check(/Pommes hors ligne/.test(await page.locator("#sh-list").innerText().catch(() => "")), tag + " article ajouté hors ligne non affiché");
        t = await boxTxt(page);
        check(lang === "fr" ? /Hors ligne/.test(t) : /Offline/.test(t), tag + " pas de message hors ligne : " + t.replace(/\s+/g, " "));
        const pend = await page.evaluate(() => JSON.parse(localStorage.getItem("calosport-shopshare-" + currentUser.id) || "{}").pending || []);
        check(pend.length === 1, tag + " modification hors ligne non gardée sur l'appareil (" + pend.length + ")");
        // retour du réseau : envoyée une seule fois, même si on renvoie
        await page.evaluate(() => { window.__off = false; });
        await page.evaluate(() => shsRefresh(true));
        await page.waitForTimeout(500);
        await page.evaluate(ids => supabaseClient.rpc("shopping_share_apply", { p_ops: ids }), pend);
        d = await simdb(page);
        check(d.__shopShare.items.filter(x => x.n === "Pommes hors ligne").length === 1, tag + " article hors ligne absent ou en double après le retour du réseau");
        // quitter → sa liste revient
        await page.locator("#shs-box .mp-mini.danger").click().catch(() => {});
        await page.waitForTimeout(300);
        await confirmDialog(page);
        await page.waitForTimeout(800);
        names = await page.locator("#sh-list").innerText().catch(() => "");
        check(/Ma liste à moi/.test(names) && !/Lessive/.test(names), tag + " la liste personnelle ne revient pas après Quitter");
        check(!page.__errs.length, tag + " erreurs JS (membre) : " + page.__errs.join(" | "));
        await ctx.close();
      }
    }
  }

  // ===== Mode « carnet de sport » : bloc caché =====
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
    const db = P.buildDb(p);
    (db.profiles || []).forEach(x => { x.tutorial_done_at = new Date().toISOString(); x.app_mode = "sport"; });
    await ctx.addInitScript(s => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-app-mode", "sport"); }, JSON.stringify(db));
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + "recettes.html?tab=courses", { waitUntil: "load" });
    await page.waitForTimeout(1500);
    check(!(await page.locator("#shs-box").isVisible().catch(() => false)), "[sport] bloc de partage visible en carnet de sport");
    await ctx.close();
  }

  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
