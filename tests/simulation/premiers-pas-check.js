// Inscription claire, niveaux d'activité expliqués, rappels marche / arrêt, « Ajouter la nutrition » (retours de testeurs, 28 déc.)
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/premiers-pas-check.js (PART=grise|inscription|reglages|menu|pas, SHOTS=dossier pour les images)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
const SHOTS = process.env.SHOTS;
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const P0 = JSON.parse(JSON.stringify(db.profiles[0]));

async function open(b, { w = 390, lang = "fr", theme = "light", mode, profile = {}, size } = {}, path){
  db.profiles[0] = { ...P0, theme_preference: theme, app_mode: mode || "both", ...profile };
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: w < 800, serviceWorkers: "block" });
  await ctx.addInitScript(([s, lang, theme, mode, size]) => { localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s)); localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-theme", theme); if (!localStorage.getItem("calosport-app-mode")) localStorage.setItem("calosport-app-mode", mode || "both"); if (size) localStorage.setItem("calosport-text-size", size); }, [session(3600), lang, theme, mode, size]);
  const p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", e => p.errs.push(e.message));
  await p.route(SB + "/**", api); await p.goto(BASE + path); await p.waitForTimeout(1500);
  return p;
}
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = (p, n, o) => SHOTS ? p.screenshot({ path: `${SHOTS}/${n}.png`, ...o }) : null;

// Choix grisé : la raison est écrite juste à côté (inscription et Objectifs)
async function grise(b){
  for (const [page, w, lang, theme, mode, size] of [["onboarding", 320, "fr", "light", "both", "xlarge"], ["onboarding", 390, "fr", "light", "both"], ["onboarding", 390, "en", "dark", "both"], ["onboarding", 390, "fr", "light", "sport"], ["onboarding", 1280, "fr", "dark", "both"],
    ["objectifs", 320, "fr", "light", "both"], ["objectifs", 390, "en", "dark", "both"], ["objectifs", 1280, "fr", "light", "both"]]){
    const p = await open(b, { w, lang, theme, mode, size, profile: page === "onboarding" ? { onboarding_completed: false, health_consent_at: "2026-12-01T00:00:00Z" } : {} }, page + ".html"), n = `[${page} ${w} ${lang} ${mode}${size ? " " + size : ""}]`;
    const why = async id => await p.isVisible("#" + id) ? p.innerText("#" + id) : "", on = () => p.evaluate(() => ["seche", "maintien", "masse"].filter(k => document.getElementById("pill-" + k).classList.contains("active")).join());
    if (mode === "sport") await p.click("#usage-sport");
    await p.fill("#weight", "60"); await p.fill("#height", "165"); await p.fill("#age", "24"); await p.click("#pill-seche"); await p.waitForTimeout(100);
    ok(await why("seche-why") === "" && await on() === "seche", `${n} 24 ans : choix possible, aucun message`);
    await p.fill("#age", "1"); await p.waitForTimeout(60); ok(await why("seche-why") === "", `${n} âge en cours de saisie : pas de message`);
    await p.fill("#age", "16"); await p.waitForTimeout(120);
    ok((lang === "en" ? /^Under 18/ : /^Avant 18 ans/).test(await why("seche-why")) && await on() === "maintien" && !(await p.isVisible("#seche-field")), `${n} 16 ans : raison écrite`);
    const gap = await p.evaluate(() => { const a = document.getElementById("pill-seche").getBoundingClientRect(), c = document.getElementById("seche-why").getBoundingClientRect(); return c.top - a.bottom; });
    ok(gap >= 0 && gap < 130 && await wide(p) <= 0 && await p.locator("#plan-warnings").evaluateAll(e => e.every(x => x.style.display === "none")), `${n} à côté du choix (${Math.round(gap)} px), une seule fois, rien ne dépasse`);
    await p.locator("#seche-why").scrollIntoViewIfNeeded(); await shot(p, `grise-${page}-${w}-${lang}-${mode}`);
    if (mode === "both"){ await p.click("#pill-masse"); await p.waitForTimeout(100); ok((lang === "en" ? /gentle pace/ : /rythme doux/).test(await why("masse-why")), `${n} rythmes grisés expliqués`); await p.click("#pill-seche"); }
    await p.fill("#age", "24"); await p.waitForTimeout(100); ok(await why("seche-why") === "" && await on() === "seche", `${n} âge corrigé : message retiré, choix rendu`);
    await p.fill("#weight", "45"); await p.waitForTimeout(100); ok((lang === "en" ? /already low/ : /déjà bas/).test(await why("seche-why")), `${n} poids déjà bas : raison écrite`);
    ok(!p.errs.length, `${n} aucune erreur ${p.errs}`); await p.context().close();
  }
}

async function inscription(b){
  for (const [w, lang, theme] of [[320, "fr", "light"], [390, "fr", "light"], [390, "en", "dark"], [1280, "fr", "dark"]]){
    const p = await open(b, { w, lang, theme, profile: { onboarding_completed: false, health_consent_at: "2026-12-01T00:00:00Z" } }, "onboarding.html"), n = `[${w} ${lang}]`;
    ok(await p.locator(".choice").count() === 6 && await wide(p) <= 0, `${n} six choix expliqués, rien ne dépasse`);
    const txt = await p.locator("body").innerText();
    ok(lang === "en" ? !/[éèêç]/.test(await p.locator(".grid > div").first().innerText()) : /Perdre du poids/.test(txt) && /La partie nutrition est cachée/.test(txt), `${n} textes`);
    const help = () => p.locator("#activity-help").innerText();
    const seen = new Set();
    for (const v of ["sedentaire", "leger", "modere", "eleve", "tres_eleve"]){ await p.evaluate(v => { const s = document.getElementById("activity-level"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, v); await p.waitForTimeout(60); seen.add(await help()); }
    ok(seen.size === 5 && [...seen].every(x => lang === "en" ? /^Example/.test(x) : /^Exemple/.test(x)), `${n} un exemple différent par niveau d'activité`);
    await p.evaluate(() => { const s = document.getElementById("activity-level"); s.value = "modere"; s.dispatchEvent(new Event("change", { bubbles: true })); });
    await p.fill("#weight", "60"); await p.fill("#height", "165"); await p.fill("#age", "24");
    await p.click("#pill-seche"); await p.waitForTimeout(100);
    ok(await p.getAttribute("#pill-seche", "aria-pressed") === "true" && await p.getAttribute("#pill-maintien", "aria-pressed") === "false" && await p.isVisible("#seche-field"), `${n} « Perdre du poids » choisi`);
    await shot(p, `inscription-${w}-${lang}-${theme}`, { fullPage: true });
    await p.fill("#age", "16"); await p.waitForTimeout(100);
    ok(await p.evaluate(() => document.getElementById("pill-seche").classList.contains("disabled") && document.getElementById("pill-maintien").classList.contains("active")), `${n} 16 ans : perte de poids refusée`);
    await p.fill("#age", "24"); await p.click("#pill-masse"); await p.click("#usage-sport"); await p.waitForTimeout(100);
    ok(await p.getAttribute("#usage-sport", "aria-pressed") === "true" && !(await p.isVisible("#masse-field")), `${n} carnet de sport : pas de réglage de calories`);
    // rythme « doux » gardé après le passage à 16 ans : +200 kcal
    await p.click("#usage-both"); await p.click("#submit-btn"); await p.waitForTimeout(700);
    const r = db.profiles[0]; ok(r.onboarding_completed && r.goal === "prise_masse" && r.activity_level === "modere" && r.app_mode === "both" && r.calorie_goal === Math.round((600 + 1031.25 - 120 + 5) * 1.55 + 200), `${n} enregistré : ${r.goal}, ${r.activity_level}, ${r.calorie_goal} kcal`);
    ok(!p.errs.length, `${n} aucune erreur ${p.errs}`); await p.context().close();
  }
}
async function reglages(b){
  for (const [w, lang, theme] of [[320, "fr", "light"], [390, "en", "dark"]]){
    const p = await open(b, { w, lang, theme }, "settings.html"), n = `[réglages ${w} ${lang}]`;
    await p.evaluate(() => document.getElementById("notif-reminders").closest("details").open = true); await p.waitForTimeout(300);
    ok(await p.locator("#notif-reminders select").count() === 0 && await p.locator("#notif-reminders input[type=checkbox]").count() === 11, `${n} rappels intelligents : un bouton par rappel, pas de menu`);
    const flip = k => p.locator(`#notif-row-${k} .slider`).click().then(() => p.waitForTimeout(250)), hours = () => db.profiles[0].notif_settings.hours;
    await flip("water"); ok(hours().water === null && !(await p.isChecked("#notif-on-water")), `${n} eau coupée en un appui`);
    await flip("water"); ok(hours().water === 16, `${n} rallumée, même heure`);
    await p.locator("#notif-smart + .slider").click(); await p.waitForTimeout(250);
    ok(await p.locator("#notif-reminders select").count() === 9, `${n} heures choisies : menu de l'heure à côté du bouton`);
    await p.selectOption("#notif-hour-water", "11"); await p.waitForTimeout(250); await flip("water");
    ok(hours().water === null && !(await p.locator("#notif-hour-water").count()), `${n} coupé : l'heure disparaît`);
    await flip("water"); ok(hours().water === 11, `${n} rallumé : 11 h gardé`);
    await p.focus("#notif-on-dinner"); await p.keyboard.press("Space"); await p.waitForTimeout(250);
    ok(hours().dinner === null && await p.evaluate(() => document.activeElement.id) === "notif-on-dinner", `${n} au clavier : on reste sur le bouton`);
    ok(await wide(p) <= 0 && !p.errs.length, `${n} rien ne dépasse, aucune erreur ${p.errs}`);
    if (lang === "en") ok(!/[éèêç]/.test(await p.locator("#notif-reminders").innerText()), `${n} tout en anglais`);
    if (SHOTS) await p.locator("#notif-reminders").screenshot({ path: `${SHOTS}/rappels-${w}-${theme}.png` });
    await p.context().close();
  }
}
async function menu(b){
  for (const [mode, other] of [["sport", "nut"], ["nutrition", "sport"], ["both", null]]){
    const p = await open(b, { mode, theme: "dark" }, "index.html");
    await p.evaluate(() => openMoreMenu()); await p.waitForTimeout(400);
    const vis = await p.evaluate(() => [...document.querySelectorAll(".more-add")].filter(e => e.getClientRects().length).map(e => e.className.match(/add-(\w+)/)[1]).join());
    ok(vis === (other || ""), `[menu ${mode}] bouton proposé : ${vis || "aucun"}`);
    await shot(p, `menu-${mode}`);
    if (other){
      await p.click(".add-" + other); await p.waitForTimeout(1500);
      ok(/settings\.html#usage/.test(p.url()) && await p.isVisible("#app-mode-pref"), `[menu ${mode}] Réglages ouverts sur « Mon usage »`);
      await p.selectOption("#app-mode-pref", "both"); await p.waitForTimeout(400);
      ok(db.profiles[0].app_mode === "both" && await p.evaluate(() => !document.documentElement.className.includes("mode-")), `[menu ${mode}] « Les deux » : tout revient`);
      await p.evaluate(m => { setAppMode(m); location.hash = ""; document.getElementById("usage").open = false; openMoreMenu(); }, mode); await p.waitForTimeout(300);
      await p.click(".add-" + other); await p.waitForTimeout(400);
      ok(await p.evaluate(() => document.getElementById("usage").open && !document.getElementById("more-overlay").classList.contains("open")), `[menu ${mode}] aussi depuis les Réglages`);
    }
    ok(!p.errs.length, `[menu ${mode}] aucune erreur ${p.errs}`); await p.context().close();
  }
}
async function pas(b){
  for (const mode of ["both", "sport"]){
    const p = await open(b, { mode, profile: { steps_enabled: true, steps_goal: 8000 } }, "index.html");
    await p.evaluate(() => { document.querySelector(".steps-card").open = true; }); await p.waitForTimeout(200);
    ok(await p.isVisible(".steps-why") === (mode === "both") && await p.isVisible("#steps-input"), `[pas ${mode}] explication ${mode === "both" ? "visible" : "cachée (pas de calories)"}`);
    if (mode === "both" && SHOTS) await p.locator("#block-steps").screenshot({ path: SHOTS + "/pas.png" });
    await p.context().close();
  }
  const p = await open(b, { w: 320, profile: { sex: "femme", age: 24, activity_level: "leger", goal: "maintien", calorie_goal: 1800 } }, "objectifs.html");
  ok(/une ou deux séances/.test(await p.locator("#activity-help").innerText()) && await wide(p) <= 0, "[objectifs 320] exemple du niveau enregistré, rien ne dépasse");
  ok(db.profiles[0].calorie_goal === 1800, "[objectifs] ouvrir la page ne change pas l'objectif enregistré");
  await shot(p, "objectifs-320", { fullPage: true }); ok(!p.errs.length, "[objectifs] aucune erreur " + p.errs); await p.context().close();
}
(async () => {
  const b = await chromium.launch(), parts = { grise, inscription, reglages, menu, pas };
  for (const [k, f] of Object.entries(parts)) if (!process.env.PART || process.env.PART === k) await f(b);
  await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon."); process.exit(fails ? 1 : 0);
})();
