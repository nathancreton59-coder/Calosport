// Robot de simulation : chaque profil fait un parcours dans la vraie appli (servie en local),
// branchée sur la fausse base. Relève erreurs, affichages cassés, lenteurs, textes « NaN »…
const { chromium } = require("playwright");
const fs = require("fs");
const P = require("./personas.js");
const DIR = __dirname;
const OUT = DIR + "/resultats";
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || "http://localhost:8765/";
const SCHEMA = JSON.parse(fs.readFileSync(DIR + "/schema.json", "utf8"));
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", JSON.stringify(SCHEMA));
const WORKERS = Number(process.env.WORKERS || 4);
const ONLY = process.env.ONLY ? process.env.ONLY.split(",").flatMap(r => { const [a, b] = r.split("-").map(Number); return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); }) : null;
const out = fs.createWriteStream(OUT + "/findings.jsonl", { flags: ONLY ? "w" : "a" });
const progressFile = OUT + "/progress.txt";

const DENY = /supprimer mon compte|supprimer définitivement|déconnexion|se déconnecter|me déconnecter|retirer mon accord|scanner|scan|photo|partager|installer|notification d'essai|exporter|télécharger|google|setAppLang|langue|language|delete my account|delete permanently|log out|withdraw my consent|install|test notification|export|download|share/i;
const EDGE_NUMBERS = ["0", "-5", "1", "72.5", "99999", "", "1e3", "12,5"];
const EDGE_TEXT = ["Poulet", "<img src=x onerror=alert(1)>", "é".repeat(120), "🍕 Pizza", "  ", "Pâtes à la carbonara"];

function journey(p){
  if (p.fresh) return ["login.html", "consent.html", "onboarding.html", "index.html", "calories.html"];
  const pages = ["index.html"];
  if (p.food) pages.push("calories.html");
  if (p.sport) pages.push("sport.html");
  pages.push(p.food && p.sport ? "progress.html" : p.food ? "objectifs.html" : "calendar.html");
  const extra = ["settings.html", "social.html", "library.html", "monthly-report.html", "calendar.html", "objectifs.html", "progress.html"];
  pages.push(extra[p.idx % extra.length]);
  if (p.type === "intensif" || p.type === "sportif_confirme") pages.push("monthly-report.html");
  if (p.food && p.idx % 3 === 0) pages.push("recettes.html");   // plan de la semaine + liste de courses (chantier 7)
  return [...new Set(pages)];
}

async function pageChecks(page, p, url, rec){
  const r = await page.evaluate(() => {
    const vis = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    const text = document.body ? document.body.innerText : "";
    const bad = [];
    for (const w of ["NaN", "undefined", "Infinity", "[object Object]"]) if (new RegExp("(^|[^a-zA-Z])" + w.replace(/[[\]]/g, "\\$&") + "([^a-zA-Z]|$)").test(text)) {
      const line = text.split("\n").find(l => l.includes(w)) || ""; bad.push(`${w} : « ${line.trim().slice(0, 90)} »`);
    }
    if (/(^|\s)null(\s|$)/.test(text)) { const line = text.split("\n").find(l => /(^|\s)null(\s|$)/.test(l)) || ""; bad.push(`null : « ${line.trim().slice(0, 90)} »`); }
    const de = document.documentElement;
    const overflow = de.scrollWidth - innerWidth;
    let wide = null;
    if (overflow > 4){ for (const el of document.querySelectorAll("body *")){ if (!vis(el)) continue; const b = el.getBoundingClientRect(); if (b.right > innerWidth + 4 && getComputedStyle(el).position !== "fixed"){ wide = (el.id ? "#" + el.id : "." + (el.className && el.className.baseVal === undefined ? String(el.className).split(" ")[0] : el.tagName.toLowerCase())); break; } } }
    let small = 0, smallEx = null;
    for (const el of document.querySelectorAll("button, a[href], [onclick], input, select")){
      if (!vis(el)) continue; const b = el.getBoundingClientRect();
      if ((b.width < 30 || b.height < 30) && el.type !== "checkbox" && el.type !== "radio" && b.width > 0){ small++; if (!smallEx) smallEx = (el.innerText || el.getAttribute("aria-label") || el.title || el.className || el.tagName).toString().trim().slice(0, 40); }
    }
    const iconOnly = [...document.querySelectorAll("button")].filter(b => vis(b) && b.checkVisibility() && !b.innerText.trim() && !b.getAttribute("aria-label") && !b.title).length;
    const clickDivs = [...document.querySelectorAll("div[onclick], span[onclick]")].filter(vis).length;
    const imgsBroken = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).length;
    return { bad, overflow, wide, small, smallEx, iconOnly, clickDivs, imgsBroken, path: location.pathname.split("/").pop(), sim: (window.__simLog || []).splice(0) };
  });
  const where = url;
  for (const b of r.bad) rec("texte-cassé", where, b);
  if (r.overflow > 4 && p.device.w < 1000) rec("débordement", where, `La page dépasse l'écran de ${r.overflow}px (élément : ${r.wide})`);
  if (r.small > 0 && p.device.mobile) rec("petit-bouton", where, `${r.small} zone(s) cliquable(s) < 30px (ex. « ${r.smallEx} »)`, true);
  if (r.iconOnly) rec("accessibilité", where, `${r.iconOnly} bouton(s) sans texte ni étiquette pour lecteur d'écran`, true);
  if (r.clickDivs) rec("accessibilité", where, `${r.clickDivs} élément(s) cliquable(s) non-bouton (inutilisables au clavier)`, true);
  if (r.imgsBroken) rec("image-cassée", where, `${r.imgsBroken} image(s) non chargée(s)`);
  for (const s of r.sim) rec(s.kind, where, s.msg);
  return r.path;
}

async function monkey(page, p, url, rec, n){
  for (let k = 0; k < n; k++){
    const target = await page.evaluateHandle(({ deny, k }) => {
      const vis = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 2 && b.height > 2 && s.visibility !== "hidden" && s.display !== "none" && !el.disabled && b.bottom > 0 && b.top < innerHeight * 3; };
      const els = [...document.querySelectorAll("button, [onclick], .pill, .toggle-btn, .tab, .chip, input, select, label.switch")]
        .filter(el => vis(el) && !new RegExp(deny, "i").test((el.innerText || "") + " " + (el.getAttribute("onclick") || "") + " " + (el.title || "") + " " + (el.getAttribute("aria-label") || "")) && !el.closest(".bottom-nav, .sidebar, .sidebar-nav") && el.type !== "file");
      if (!els.length) return null;
      return els[Math.floor(Math.random() * els.length)];
    }, { deny: DENY.source, k });
    const el = target.asElement(); if (!el) break;
    try {
      const tag = await el.evaluate(e => e.tagName + "|" + (e.type || ""));
      if (tag.startsWith("INPUT|number")) await el.fill(EDGE_NUMBERS[Math.floor(Math.random() * EDGE_NUMBERS.length)], { timeout: 800 });
      else if (tag.startsWith("INPUT|text") || tag.startsWith("INPUT|search") || tag === "INPUT|" || tag.startsWith("TEXTAREA")) await el.fill(EDGE_TEXT[Math.floor(Math.random() * EDGE_TEXT.length)], { timeout: 800 });
      else if (tag.startsWith("INPUT|range")) await el.evaluate(e => { e.value = e.max || 1; e.dispatchEvent(new Event("input", { bubbles: true })); });
      else if (tag.startsWith("SELECT")) await el.evaluate(e => { if (e.options.length){ e.selectedIndex = Math.floor(Math.random() * e.options.length); e.dispatchEvent(new Event("change", { bubbles: true })); } });
      else if (tag.startsWith("INPUT|date") || tag.startsWith("INPUT|time")) continue;
      else await el.click({ timeout: 800, force: false });
    } catch (e) { /* élément recouvert ou parti : normal en navigation aléatoire */ }
    await page.waitForTimeout(120);
    if (!page.url().includes(url)) { await page.goto(BASE + url, { waitUntil: "load" }).catch(() => {}); await page.waitForTimeout(400); }
  }
}

async function targeted(page, p, url, rec){
  try {
    if (url === "login.html"){
      await page.click("#tab-signup"); await page.fill("#full_name", String(p.name)); await page.fill("#email", `sim${p.idx}@exemple.test`);
      await page.fill("#password", p.idx % 3 ? "MotDePasse12!" : "motdepasse123"); await page.check("#accept-terms");
      await page.click("#submit-btn"); await page.waitForTimeout(300);
      const msg = (await page.textContent("#msg")) || "";
      if (p.idx % 3 === 0){
        if (!/manque|caractères/.test(msg)) rec("logique", url, "Mot de passe faible accepté à l'inscription");
        await page.fill("#password", "MotDePasse12!"); await page.click("#submit-btn"); await page.waitForTimeout(300);   // il corrige et réessaie
      }
    }
    if (url === "consent.html"){
      await page.check("#consent-health"); await page.check("#consent-terms"); await page.click("#consent-accept"); await page.waitForTimeout(500);
    }
    if (url === "onboarding.html"){
      if (p.sex === "femme") await page.click("#pill-femme").catch(() => {});
      await page.fill("#weight", String(p.weight)); await page.fill("#height", String(p.height)); await page.fill("#age", String(p.age));
      await page.selectOption("#activity-level", p.act).catch(() => {});
      await page.click(p.goal === "seche" ? "#pill-seche" : p.goal === "prise_masse" ? "#pill-masse" : "#pill-maintien").catch(() => {});
      await page.waitForTimeout(200);
      const prev = await page.evaluate(() => ({ cal: document.getElementById("prev-calories").innerText, carbs: document.getElementById("prev-carbs").innerText, prot: document.getElementById("prev-protein").innerText }));
      rec("calcul", url, `objectif ${prev.cal} | prot ${prev.prot} | gluc ${prev.carbs}`, true, { persona: p });
      await page.click("#submit-btn"); await page.waitForTimeout(600);
      // Écran « Merci d'avoir rejoint Calosport » (merci.js, chantier 45) : vérifié puis « C'est parti ! »
      if (await page.waitForSelector("#merci-go", { timeout: 1500 }).catch(() => null)){
        await page.click("#merci-go").catch(e => rec("parcours", url, "Bouton « C'est parti ! » de l'écran Merci : " + String(e.message).slice(0, 80)));
        await page.waitForTimeout(600);
      }
      if (page.url().includes("onboarding")) rec("parcours", url, "Bloqué sur la page de profil après « Enregistrer mes objectifs » : " + ((await page.textContent("#msg").catch(() => "")) || "").slice(0, 80));
    }
    if (url === "index.html"){
      // La question « Ajuster ton objectif calorique ? » (Accepter / Refuser) arrive après le chargement : le robot y répond
      if (await page.waitForSelector("dialog.app-dialog[open]", { timeout: 1500 }).catch(() => null)) await closeAppDialogs(page, url, rec, p.idx % 2 === 0);
      // Bilan « Ta semaine en 30 secondes » (weekly-bilan.js) : ouvert, vérifié, fermé
      if (await page.$(".wr-bilan")){
        await page.evaluate(() => pageReveal(document.querySelector(".wr-bilan")));
        await page.click(".wr-bilan");
        if (!await page.waitForSelector("#bilan-overlay .bilan-row", { timeout: 4000 }).catch(() => null)) rec("parcours", url, "Bilan de la semaine : rien ne s'affiche");
        await pageChecks(page, p, url, rec);
        await page.click("#bilan-overlay .bilan-close");
        await page.waitForTimeout(150);
      }
      if (await page.$(".quick-fab")){ await page.click(".quick-fab"); await page.waitForTimeout(150); await page.click(".quick-item:has-text('+250')").catch(() => {}); await page.waitForTimeout(300); }
      await page.evaluate(() => { const d = document.getElementById("water-more"); if (d) d.open = true; }).catch(() => {});
      if (await page.locator("#water-custom-input").isVisible().catch(() => false)){ await page.fill("#water-custom-input", String(p.idx % 2 ? 330 : 4000)); await page.click(".water-custom-btn").catch(() => {}); await page.waitForTimeout(200); }   // bloc d'eau caché en « carnet de sport » seul (chantier 46)
    }
    if (url === "calories.html" && p.food !== false){
      await page.click("#add-meal-header-btn"); await page.waitForTimeout(200);
      const q = ["poulet", "riz", "sauce samourai", "pates", "banane", "kebab", "yaourt", "xyzinconnu"][p.idx % 8];
      await page.fill("#food-search", q); await page.waitForTimeout(200);
      const n = await page.$$eval("#food-results .food-result-item:not(.create-new)", els => els.length);
      if (!n && q !== "xyzinconnu") rec("recherche", url, `Aucun résultat pour « ${q} »`);
      if (n){ await page.click("#food-results .food-result-item:not(.create-new)"); await page.fill("#m-weight", String([150, 0, 2500, 80][p.idx % 4])).catch(() => {}); await page.waitForTimeout(150); await page.click("#submit-meal-btn").catch(() => {}); await page.waitForTimeout(400); }
      // Plat préparé (chantier 14) : 1 profil sur 2 prépare un plat de 3 portions puis en mange une
      if (p.idx % 2 === 0 && await page.$("button[onclick='openPrepareModal()']")){
        await page.click("#tab-raccourcis-btn");
        await page.click("button[onclick='openPrepareModal()']"); await page.waitForTimeout(150);
        await page.fill("#prep-name", ["Poulet riz", "", "Chili 🌶️ <b>maison</b>"][p.idx % 3]);
        await page.fill("#prep-portions", "3");
        await page.fill("#prep-search", "riz"); await page.waitForTimeout(150);
        await page.click("#prep-results .prep-food").catch(() => {}); await page.waitForTimeout(100);
        await page.click("#prep-save-btn"); await page.waitForTimeout(500);
        const stillOpen = await page.$eval("#prep-overlay", el => el.classList.contains("open"));
        if (stillOpen){
          if (p.idx % 3 !== 1) rec("parcours", url, "Plat préparé : la fenêtre reste ouverte après « Enregistrer » : " + await page.textContent("#prep-form-msg"));
          await page.click("#prep-overlay .modal-btn.cancel");
        } else {
          await page.click("#prepared-list .prep-eat-btn"); await page.waitForTimeout(700);
          const meta = await page.textContent("#prepared-list .recipe-meta").catch(() => "");
          if (!/2 portions sur 3|2 of 3 servings/.test(meta)) rec("parcours", url, "Plat préparé : stock pas mis à jour après « Manger une portion » : " + meta.slice(0, 60));
        }
      }
    }
    if (url === "recettes.html"){
      // Plan de 7 jours → liste de courses → un article coché, gardé après rechargement
      await page.click("#tabbtn-plan"); await page.waitForTimeout(150);
      await page.click("button[onclick='newPlan()']"); await page.waitForTimeout(300);
      await closeAppDialogs(page, url, rec);
      const days = await page.$$eval("#mp-days .mp-day", els => els.length);
      if (days !== 7) rec("parcours", url, `Plan de la semaine : ${days} jour(s) au lieu de 7`);
      await page.click("button[onclick*='changeMeal(0']").catch(() => {}); await page.waitForTimeout(150);
      await page.click("#mp-shop-btn"); await page.waitForTimeout(300);
      await closeAppDialogs(page, url, rec);
      const items = await page.$$eval("#sh-list .sh-item", els => els.length);
      if (!items) rec("parcours", url, "Liste de courses vide après « Faire ma liste de courses »");
      else {
        await page.click("#sh-list .sh-check input"); await page.waitForTimeout(900);
        await page.goto(BASE + "recettes.html?tab=courses", { waitUntil: "load" }); await page.waitForTimeout(900);
        if (!await page.$("#sh-list .sh-item.done")) rec("parcours", url, "Liste de courses : l'article coché n'est pas gardé après rechargement");
      }
    }
    if (url === "progress.html" && await page.$("#weight-input")){
      await page.fill("#weight-input", String([p.weight, 0, -3, 999][p.idx % 4])); await page.click("button[onclick='logWeight()']").catch(() => {}); await page.waitForTimeout(400);
    }
    if (url === "sport.html" && await page.$("button[onclick='openWorkoutModal()']")){
      await page.click("button[onclick='openWorkoutModal()']"); await page.waitForTimeout(200);
      await page.fill("#w-name", ["Push", "", "Séance du matin 💪"][p.idx % 3]).catch(() => {});
      await page.click("button[onclick='addExoRow()']").catch(() => {}); await page.waitForTimeout(150);
      await page.click("#workout-modal-submit").catch(() => {}); await page.waitForTimeout(500);
    }
  } catch (e) { rec("parcours", url, "Étape impossible : " + e.message.split("\n").slice(0, 3).join(" ").slice(0, 300)); }
}

// Tuto : les profils « nouveau » font le tour complet (une fois), les autres cliquent sur « Passer ».
async function handleTuto(page, p, url, rec){
  const sel = ".tuto-intro, .tuto-bubble";
  if (!await page.waitForSelector(sel, { timeout: 2000 }).then(() => true).catch(() => false)) return;
  if (p.type === "nouveau" && !p.__tutoDone){
    p.__tutoDone = true;
    let ok = false;
    for (let i = 0; i < 25; i++){
      if (await page.locator("#tuto-title", { hasText: "C'est parti" }).count()){ ok = true; break; }
      await page.locator(".tuto-next").first().click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
      await page.waitForSelector(sel, { timeout: 4000 }).catch(() => {});
    }
    if (!ok) rec("tuto", url, `Tour incomplet (bloqué sur ${page.url().split("/").pop()})`);
    await page.locator(".tuto-next").first().click({ timeout: 2000 }).catch(() => {});
    if (!page.url().includes(url)){ await page.goto(BASE + url, { waitUntil: "load" }).catch(() => {}); await page.waitForTimeout(700); }
  } else {
    await page.locator(".tuto-skip").first().click({ timeout: 2000 }).catch(() => {});
  }
  if (await page.locator(sel).count()) rec("tuto", url, "Le tuto ne se ferme pas");
}

// Fenêtres de message de l'appli (appAlert de pwa.js) : le robot les lit et appuie sur OK, comme un vrai utilisateur
// accept = false : choisit « Refuser » / « Annuler » quand la fenêtre pose une question
async function closeAppDialogs(page, url, rec, accept = true){
  await page.waitForTimeout(400);
  for (let i = 0; i < 3; i++){
    const d = page.locator("dialog.app-dialog[open]").first();
    if (!await d.count()) return;
    rec("dialogue", url, "message : " + ((await d.innerText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 120), true);
    const cancel = d.locator("button:not(.ok)").first();
    if (!accept && await cancel.count()) await cancel.click({ timeout: 2000 }).catch(() => {});
    else await d.locator("button.ok").click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(200);
  }
}

async function runPersona(browser, p){
  const findings = [];
  const rec = (kind, page, msg, soft = false, extra = {}) => findings.push({ kind, page, msg, soft, type: p.type, device: p.device.key, idx: p.idx, ...("persona" in extra ? { persona: { sex: p.sex, age: p.age, height: p.height, weight: p.weight, goal: p.goal, act: p.act, bmi: p.bmi } } : {}) });
  const d = p.device;
  const ctx = await browser.newContext({
    viewport: { width: d.w, height: d.h }, screen: d.screen || { width: d.w, height: d.h }, hasTouch: !!(d.mobile || d.touch), isMobile: d.mobile && d.w < 700,
    colorScheme: p.theme === "light" ? "light" : "dark", serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris",
  });
  const db = P.buildDb(p);
  await ctx.addInitScript(({ db, zoom }) => {
    if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", db);
    if (zoom !== 1) document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = (zoom * 100) + "%"; });
  }, { db: JSON.stringify(db), zoom: p.zoom });
  await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { if (/fonts\.(googleapis|gstatic)/.test(r.request().url())) return r.abort(); rec("réseau", "-", "Appel externe : " + new URL(r.request().url()).host); return r.abort(); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  let cur = "";
  page.on("pageerror", e => rec("erreur-js", cur, e.message.split("\n")[0].slice(0, 200)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) rec("console", cur, m.text().slice(0, 200)); });
  page.on("dialog", dl => { rec("dialogue", cur, `${dl.type()} : ${dl.message().slice(0, 120)}`, true); dl.accept().catch(() => {}); });
  for (const url of journey(p)){
    cur = url;
    const t0 = Date.now();
    await page.goto(BASE + url, { waitUntil: "load", timeout: 20000 }).catch(e => rec("chargement", url, e.message.slice(0, 100)));
    await page.waitForTimeout(700);
    await handleTuto(page, p, url, rec);
    await closeAppDialogs(page, url, rec);
    const loadMs = Date.now() - t0;
    if (loadMs > 3500) rec("lenteur", url, `Page affichée en ${(loadMs / 1000).toFixed(1)} s`, true);
    const landed = await pageChecks(page, p, url, rec);
    if (landed !== url && !(p.fresh && ["login.html", "consent.html", "onboarding.html"].includes(url))) rec("redirection", url, `Redirigé vers ${landed}`);
    await targeted(page, p, url, rec);
    await pageChecks(page, p, url, rec);
    await monkey(page, p, url, rec, p.type === "intensif" ? 14 : 8);
    await pageChecks(page, p, url, rec);
  }
  await ctx.close();
  return findings;
}

(async () => {
  const personas = P.all().filter(p => ONLY == null || ONLY.includes(p.idx));
  const done = new Set(fs.existsSync(OUT + "/done.txt") && !ONLY ? fs.readFileSync(OUT + "/done.txt", "utf8").split("\n").filter(Boolean).map(Number) : []);
  const todo = personas.filter(p => !done.has(p.idx));
  const browser = await chromium.launch();
  let n = done.size; const t0 = Date.now();
  async function worker(){
    while (todo.length){
      const p = todo.shift();
      let f = [];
      try { f = await Promise.race([runPersona(browser, p), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout 120 s")), 120000))]); }
      catch (e) { f = [{ kind: "robot", page: "-", msg: e.message.slice(0, 120), type: p.type, device: p.device.key, idx: p.idx }]; }
      for (const x of f) out.write(JSON.stringify(x) + "\n");
      if (!ONLY) fs.appendFileSync(OUT + "/done.txt", p.idx + "\n");
      n++; fs.writeFileSync(progressFile, `${n}/${personas.length} profils — ${Math.round((Date.now() - t0) / 1000)} s\n`);
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));
  await browser.close();
  out.end();
})();
