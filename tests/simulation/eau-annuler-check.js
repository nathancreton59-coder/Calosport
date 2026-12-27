// « Annuler le dernier ajout » d'eau : bouton éloigné de « Ajouter », et « Remettre » si on l'a touché par erreur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/eau-annuler-check.js
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const errors = [];
  const total = () => (db.water_logs || []).reduce((s, w) => s + w.amount_ml, 0);
  const run = async (lang, width) => {
    db.water_logs = [];
    const ctx = await b.newContext({ viewport: { width, height: 844 }, hasTouch: true, serviceWorkers: "block", locale: "fr-FR" });
    await ctx.route(SB + "/**", api);
    await ctx.addInitScript(([k, s, l]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message));
    await p.goto(BASE + "index.html"); await p.waitForTimeout(3000); await p.keyboard.press("Escape");
    for (const ml of [250, 500, 330]) await p.evaluate(n => addWater(n), ml);
    await p.evaluate(() => { document.getElementById("water-more").open = true; });
    const add = await p.locator(".water-custom-btn").boundingBox(), un = await p.locator("#water-undo").boundingBox();
    ok(un.x + un.width <= add.x || un.y >= add.y + add.height + 20, `${lang} ${width} : annuler n'est pas sous « Ajouter »`);
    if (process.env.SHOT) await p.locator("#block-water").screenshot({ path: `${process.env.SHOT}/eau-${lang}-${width}.png` });
    for (let i = 0; i < 3; i++){ await p.locator("#water-undo").click(); await p.waitForTimeout(400); }
    ok(total() === 0 && await p.locator("#water-undo").isDisabled(), "trois appuis : tout est retiré");
    const txt = await p.locator("#undo-bar .undo-msg").innerText(), btn = await p.locator("#undo-bar .undo-btn").innerText();
    ok(txt === (lang === "en" ? "1080 ml removed" : "1080 ml retirés") && btn === (lang === "en" ? "Put back" : "Remettre"), `bandeau : ${txt} · ${btn}`);
    await p.locator("#undo-bar .undo-btn").click(); await p.waitForTimeout(700);
    ok(total() === 1080 && db.water_logs.length === 3 && db.water_logs.every(w => w.user_id === UID), "« Remettre » : les trois quantités reviennent");
    ok((await p.locator("#water-total").innerText()).startsWith("1.08 L"), "total affiché à jour");
    await p.evaluate(() => { undoLastWater(); undoLastWater(); undoLastWater(); }); await p.waitForTimeout(600);
    ok(db.water_logs.length === 2, "double appui très rapide : une seule quantité retirée");
    await p.waitForTimeout(6000); await p.locator("#water-undo").click(); await p.waitForTimeout(400);
    ok(!/^8\d\d/.test(await p.locator("#undo-bar .undo-msg").innerText()), "bandeau fermé : on repart de zéro");
    await p.waitForTimeout(6000);
    // sans réseau
    const n = db.water_logs.length;
    await ctx.setOffline(true); await p.waitForTimeout(300);
    await p.locator("#water-undo").click(); await p.waitForTimeout(500);
    await p.locator("#undo-bar .undo-btn").click(); await p.waitForTimeout(700);
    const shown = await p.locator("#water-total").innerText();
    await ctx.setOffline(false); await p.waitForTimeout(3000);
    ok(db.water_logs.length === n && shown.startsWith((total() / 1000).toFixed(2)), "hors ligne : retiré, remis, rien de perdu ni en double (" + shown + ")");
    await ctx.close();
  };
  await run("fr", 390); await run("fr", 320); await run("en", 390);
  ok(!errors.length, "aucune erreur " + errors.join(" | "));
  await b.close(); console.log(fails ? fails + " ÉCHEC(S)" : "Tout est OK"); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
