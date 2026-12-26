// Compléments : une quantité par horaire, un seul stock, regroupement du même complément noté plusieurs fois (schema_v86).
// Vrai code de la page Nutrition, fausse API. Lancer : python3 -m http.server 8765, puis node tests/simulation/complements-check.js [SHOT_DIR=…]
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
const DAY = 864e5, now = Date.now(), iso = ms => new Date(ms).toISOString(), sid = n => `88888888-8888-4888-8888-88888888888${n}`;
let fails = 0, downRpc = false; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const supp = (n, name, dosage, times, x = {}) => ({ id: sid(n), user_id: UID, name, dosage, times, notes: null, active: true, created_at: iso(now - 30 * DAY), stock_pot: null, stock_qty: null, stock_dose: null, stock_unit: null, stock_since: null, ...x });
const localDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, TODAY = localDay(new Date());
function reset(){   // le cas réel : même complément noté trois fois, stock sur une seule ligne
  const st = (qty, dose, pot) => ({ stock_pot: pot, stock_qty: qty, stock_dose: dose, stock_unit: "gelules", stock_since: iso(now - 2 * DAY) });
  db.user_supplements = [supp(1, "Collagène+Magnésium", "2 gélules", ["12:00"], st(156, 8, 240)), supp(2, "Collagène+Magnésium", "2 gélules", ["16:00"]), supp(3, "Collagène+Magnésium", "4 gélules", ["06:30"]),
    supp(4, "Créatine", "6g", ["18:00"]), supp(5, "Omega 3", "3 gélules", ["12:00"], { notes: "Prendre pendant le repas" }), supp(6, "Suprem Whey", "30g", ["06:30"], { notes: "Prendre avec du Lait" }),
    supp(7, "ZMB6", "2 gélules", ["21:30"], { ...st(306, 2, 320), notes: "Prendre avant le sommeil" }), supp(8, "Sirop", "1 cuillère", ["09:00"]), supp(9, "Magnésium", "300 mg", ["08:00"]), supp(0, "magnesium", "1 gélule", ["20:00"])];
  db.supplement_logs = [{ id: "l1", user_id: UID, supplement_id: sid(3), log_date: TODAY, scheduled_time: "06:30", taken_at: iso(now - 1000) }, { id: "l2", user_id: UID, supplement_id: sid(2), log_date: "2026-01-02", scheduled_time: "16:00", taken_at: iso(now - 90 * DAY) }];
}
function merge(b){   // même résultat que merge_supplements (schema_v86, testée à part dans une vraie base)
  const s = db.user_supplements.find(x => x.id === b.p_keep);
  Object.assign(s, { name: b.p_name, dosage: b.p_dosage, notes: b.p_notes, times: b.p_times, time_doses: b.p_time_doses, dose_unit: b.p_dose_unit, stock_pot: b.p_stock_pot, stock_qty: b.p_stock_qty, stock_dose: b.p_stock_dose, stock_unit: b.p_stock_unit, stock_since: b.p_stock_qty == null ? null : iso(Date.now()) });
  db.supplement_logs.forEach(l => { if (b.p_others.includes(l.supplement_id)) l.supplement_id = b.p_keep; });
  db.user_supplements = db.user_supplements.filter(x => !b.p_others.includes(x.id));
}
(async () => {
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 100000).unref();
  const browser = await chromium.launch(), errs = [];
  const run = async (lang, width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 850 }, serviceWorkers: "block", locale: lang === "fr" ? "fr-FR" : "en-US", deviceScaleFactor: process.env.SHOT_DIR ? 2 : 1 });
    await ctx.route(SB + "/**", async r => {
      const u = r.request().url();
      if (r.request().method() === "POST" && u.includes("/rpc/merge_supplements")){
        if (downRpc) return r.fulfill({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"message":"Complément introuvable"}' });
        merge(JSON.parse(r.request().postData()));
      }
      await api(r); (db.supplement_logs || []).forEach(l => { l.taken_at = l.taken_at || iso(Date.now()); });
    });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(lang + " " + e.message));
    await p.goto(BASE + "calosport-icon.svg");
    await p.evaluate(([s, u, l]) => { localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", s); localStorage.setItem("calosport-entry-ok", u); localStorage.setItem("calosport-lang", l); }, [JSON.stringify(session(36000)), UID, lang]);
    await p.goto(BASE + "calories.html?tab=supplements"); await p.waitForSelector("#supp-my-list .supp-row"); await p.waitForTimeout(700);
    p.txt = async s => (await p.locator(s).first().innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    p.row = async n => (await p.txt(`#supp-my-list .supp-row:has-text("${n}")`)).replace("💊 ", "");
    p.shot = async n => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}-${lang}-${width}.png` }); };
    p.wide = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll("#supp-overlay.open .modal-sheet, #supp-groups")].every(e => e.scrollWidth <= e.clientWidth + 1));
    p.save = async () => { await p.locator("#supp-overlay .modal-btn.save").click(); await p.waitForTimeout(700); };
    return p;
  };
  reset();
  { const p = await run("fr", 390);
    ok(/^Créatine · 6 g 18:00/.test(await p.row("Créatine")), "ancien complément : quantité lue dans le texte : " + await p.row("Créatine"));
    ok(/Sirop · 1 cuillère/.test(await p.row("Sirop")), "ancien texte libre qu'on ne sait pas lire : gardé tel quel");
    ok(/Reste 156 gélules · ≈ 19 jours/.test(await p.row("Collagène")), "avant regroupement : stock inchangé");
    ok(await p.locator(".supp-group").count() === 1 && /« Collagène\+Magnésium » est noté 3 fois/.test(await p.txt(".supp-group")), "regroupement proposé une seule fois (pas pour deux magnésiums d'unités différentes)");
    await p.locator(".supp-group").scrollIntoViewIfNeeded(); await p.shot("1-proposition");
    await p.locator(".supp-group-yes").click(); await p.waitForTimeout(400);
    const rows = await p.evaluate(() => [...document.querySelectorAll("#times-list .time-row")].map(r => [...r.querySelectorAll("input")].map(i => i.value).join("=")));
    ok(rows.join(" | ") === "06:30=4 | 12:00=2 | 16:00=2" && /Horaires et quantités \(gélules\)/.test(await p.txt("#supp-overlay .modal-sheet")), "formulaire prérempli : " + rows.join(" | "));
    ok(await p.locator("#supp-stock-on").isChecked() && await p.inputValue("#supp-stock-left") === "156" && await p.inputValue("#supp-stock-pot") === "240", "stock repris : pot 240, reste 156");
    ok(await p.wide(), "390 px : rien ne dépasse"); await p.shot("2-formulaire");
    ok(db.user_supplements.length === 10, "rien n'est changé avant « Enregistrer »");
    downRpc = true; await p.save(); ok(/introuvable/.test(await p.txt("#supp-msg")) && db.user_supplements.length === 10, "refus du serveur : message, rien de perdu"); downRpc = false;
    await p.save();
    const s = db.user_supplements.find(x => x.id === sid(1));
    ok(db.user_supplements.length === 8 && s.times.join() === "06:30,12:00,16:00" && JSON.stringify(s.time_doses) === '{"06:30":4,"12:00":2,"16:00":2}' && s.dose_unit === "gelules" && s.dosage === null, "un seul complément enregistré, une quantité par horaire");
    ok(/06:30 4 gélules 12:00 2 gélules 16:00 2 gélules/.test(await p.row("Collagène")) && /Reste 156 gélules · ≈ 19 jours/.test(await p.row("Collagène")), "affichage : " + await p.row("Collagène"));
    ok(await p.locator(".supp-group").count() === 0, "la proposition disparaît");
    ok(await p.locator('.dose-check.done[data-time="06:30"]').count() === 1, "la prise de 06:30 déjà cochée le reste");
    const tick = async (time, name) => { await p.locator(".time-group", { hasText: time }).locator(".dose-row", { hasText: name }).locator(".dose-check").click(); await p.waitForTimeout(500); };
    await tick("12:00", "Collagène"); ok(/Reste 154 gélules/.test(await p.row("Collagène")), "prise de midi cochée : −2");
    await tick("06:30", "Collagène"); await tick("06:30", "Collagène"); ok(/Reste 150 gélules · ≈ 18 jours/.test(await p.row("Collagène")), "prise du matin cochée : −4, même stock : " + await p.row("Collagène"));
    await tick("12:00", "Collagène"); ok(/Reste 152 gélules/.test(await p.row("Collagène")), "prise décochée : +2");
    ok(/Collagène\+Magnésium 4 gélules/.test((await p.locator(".time-group", { hasText: "06:30" }).innerText()).replace(/\s+/g, " ")), "tableau du jour : la quantité de chaque prise");
    await p.locator("#supp-my-list").scrollIntoViewIfNeeded(); await p.shot("3-resultat");

    // Modifier : ajouter un horaire, contrôles du formulaire
    const edit = async n => { await p.locator("#supp-my-list .supp-row", { hasText: n }).locator("button[title='Modifier']").click(); await p.waitForTimeout(300); };
    await edit("Collagène"); await p.locator(".add-time-link").click();
    const last = p.locator("#times-list .time-row").last();
    ok(await last.locator("input[type=time]").inputValue() === "08:00" && await last.locator(".time-qty").inputValue() === "2", "nouvelle prise : horaire libre, même quantité");
    await last.locator("input[type=time]").fill("12:00"); await p.save(); ok(/même horaire/.test(await p.txt("#supp-msg")), "deux prises au même horaire : refusé");
    await last.locator("input[type=time]").fill("20:00"); await last.locator(".time-qty").fill(""); await p.save(); ok(/quantité de chaque prise/.test(await p.txt("#supp-msg")), "quantité manquante avec un stock : refusé");
    await last.locator(".time-qty").fill("-1"); await p.save(); ok(/plus grand que 0/.test(await p.txt("#supp-msg")), "quantité négative : refusée");
    await last.locator(".time-qty").fill("1.5"); await p.save(); ok(s.time_doses["20:00"] === 1.5 && s.stock_qty === 152 && /20:00 1,5 gélule /.test(await p.row("Collagène") + " "), "4e prise ajoutée : " + await p.row("Collagène"));
    await edit("Sirop"); ok(await p.locator("#supp-dosage-field").isVisible() && await p.inputValue("#supp-dosage") === "1 cuillère", "ancien texte libre : encore modifiable");
    await p.save(); const si = db.user_supplements.find(x => x.id === sid(8)); ok(si.dosage === "1 cuillère" && si.time_doses === null && si.dose_unit === null, "enregistré sans rien perdre");
    await edit("Créatine"); ok(await p.locator("#supp-dosage-field").isHidden() && await p.inputValue("#supp-unit") === "g" && await p.inputValue(".time-qty") === "6", "ancien « 6g » : devient 6 et g");
    await p.save(); const cr = db.user_supplements.find(x => x.id === sid(4)); ok(cr.time_doses["18:00"] === 6 && cr.dose_unit === "g" && cr.dosage === null, "enregistré en quantité");

    // Nouveau complément en plusieurs prises
    await p.locator("button.add-meal-header-btn", { hasText: "Ajouter un complément" }).click(); await p.waitForTimeout(300);
    ok(await p.locator("#supp-merge-hint").isHidden() && await p.locator("#times-list .time-row").count() === 1, "nouveau complément : formulaire vide");
    await p.fill("#supp-name", "Spiruline"); await p.fill(".time-qty", "3"); await p.locator(".add-time-link").click(); await p.locator(".add-time-link").click(); await p.save();
    const n = db.user_supplements.find(x => x.name === "Spiruline"); ok(n && JSON.stringify(n.time_doses) === '{"08:00":3,"12:00":3,"16:00":3}', "trois prises en trois appuis");
    ok(/^Spiruline · 3 gélules 08:00 · 12:00 · 16:00/.test((await p.row("Spiruline"))), "même quantité partout : affichée une seule fois : " + await p.row("Spiruline"));
    await p.context().close(); }

  reset(); db.user_supplements.forEach(s => { if (s.name.startsWith("Coll")) s.name = '<img src=x onerror="window.__hack=1">'; });
  { const p = await run("en", 320);
    ok(await p.wide() && /is listed 3 times/.test(await p.txt(".supp-group")) && !(await p.evaluate(() => window.__hack)) && await p.locator("#supp-groups img, #supp-my-list img").count() === 0, "anglais, 320 px : traduit, nom piégé affiché comme du texte");
    await p.locator(".supp-group-yes").click(); await p.waitForTimeout(400);
    const f = await p.txt("#supp-overlay .modal-sheet"); ok(/Merge into one supplement/.test(f) && /Times and amounts/.test(f) && /capsules/.test(f) && !/[éèà]/.test(f.replace(/<img.*?>/g, "")), "formulaire en anglais : " + f.slice(0, 160)); ok(await p.wide(), "320 px : rien ne dépasse"); await p.shot("4-formulaire");
    await p.locator("#supp-overlay .cancel").click(); await p.locator(".supp-group-no").click();
    ok(await p.locator(".supp-group").count() === 0, "« Laisser comme ça » : la proposition disparaît");
    await p.reload(); await p.waitForSelector("#supp-my-list .supp-row"); await p.waitForTimeout(600);
    ok(await p.locator(".supp-group").count() === 0 && db.user_supplements.length === 10, "et ne revient pas, rien n'est changé"); await p.context().close(); }
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  await browser.close(); console.log(fails ? fails + " échec(s)" : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
