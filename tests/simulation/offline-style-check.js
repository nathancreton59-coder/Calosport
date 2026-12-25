// Hors ligne après une mise à jour : la page doit prendre SON fichier de style (pas le plus ancien en cache),
// et une boisson notée un jour / une semaine jamais ouverts avec du réseau doit être comptée tout de suite.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/offline-style-check.js
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765/";
const SB = "https://chudgiyvesnjftggbpyx.supabase.co", UID = "11111111-1111-4111-8111-111111111111", KEY = "sb-chudgiyvesnjftggbpyx-auth-token";
const now = Math.floor(Date.now() / 1000);
const session = { access_token: "tok", refresh_token: "ref", token_type: "bearer", expires_in: 36000, expires_at: now + 36000,
  user: { id: UID, aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
const profile = { id: UID, username: "test", onboarding_completed: true, health_consent_at: "2026-12-01T00:00:00Z", tutorial_done_at: "2026-12-01T00:00:00Z", weight_unit: "kg", energy_unit: "kcal",
  distance_unit: "km", theme_preference: "light", daily_calorie_goal: 2200, protein_goal_g: 150, carbs_goal_g: 250, fat_goal_g: 70, weekly_workout_goal: 3, weight_kg: 75, height_cm: 178, sex: "male",
  birth_date: "1995-01-01", goal: "maintain", activity_level: "moderate", notif_settings: {} };
let meals = [], fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
async function api(route){
  const q = route.request(), u = new URL(q.url()), one = /pgrst\.object/.test(q.headers().accept || "");
  const send = (b, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: b === null ? "" : JSON.stringify(b) });
  if (q.method() === "OPTIONS") return send(null);
  if (u.pathname.startsWith("/auth/")) return send(u.pathname.endsWith("/user") ? session.user : session);
  const t = u.pathname.split("/").pop();
  if (t === "meals" && q.method() === "POST"){ const b = JSON.parse(q.postData()); for (const r of [].concat(b)) if (!meals.some(m => m.id === r.id)) meals.push(r); return send(null, 201); }
  if (t === "meals"){ const g = u.searchParams.getAll("logged_at").find(x => x.startsWith("gte.")); return send(meals.filter(m => !g || Date.parse(m.logged_at) >= Date.parse(g.slice(4)))); }
  if (t === "profiles") return send(one ? profile : [profile]);
  return one ? send({ code: "PGRST116", message: "0 rows" }, 406) : send([]);
}
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
  await ctx.route(SB + "/**", api);
  await ctx.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(session)]);
  const page = await ctx.newPage();
  await page.goto(BASE + "calories.html"); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000);
  // Ancienne version du style placée AVANT la version actuelle, comme après plusieurs mises à jour
  await page.evaluate(async () => {
    const c = await caches.open((await caches.keys())[0]);
    for (const k of await c.keys()) if (k.url.includes("/calories.css")) await c.delete(k);
    await c.put("calories.css?v=ancien", new Response("body{color:red}", { headers: { "content-type": "text/css" } }));
  });
  await page.goto(BASE + "calories.html?tab=suivi"); await page.waitForTimeout(3000);
  // Copies de lectures d'un autre jour : aucune copie des repas d'aujourd'hui ni de la semaine
  await page.evaluate(() => new Promise(res => { const r = indexedDB.open("calosport-offline"); r.onsuccess = () => { const s = r.result.transaction("reads", "readwrite").objectStore("reads"); s.getAllKeys().onsuccess = e => { e.target.result.filter(k => k.includes("/meals")).forEach(k => s.delete(k)); s.transaction.oncomplete = res; }; }; }));
  await ctx.setOffline(true);
  await page.goto(BASE + "calories.html?tab=raccourcis"); await page.waitForTimeout(3000);
  const st = await page.locator(".drink-chip").first().evaluate(e => getComputedStyle(e).borderRadius);
  ok(st === "999px", "hors ligne : boutons des boissons avec leur style (" + st + ")");
  await page.click('.drink-chip[data-drink="biere"]'); await page.click('.drink-size[data-size="demi"]'); await page.waitForTimeout(1500);
  const week = () => page.locator("#drinks-week").innerText();
  ok(/1 boisson/.test(await week()), "hors ligne : boisson comptée (" + await week() + ")");
  ok((await page.locator("#meals-container").innerText()).includes("Bière (demi 25 cl)"), "hors ligne : boisson dans les repas");
  if (process.env.SHOT_DIR){ await page.locator("#drinks-card").scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOT_DIR + "/offline-drinks.png" }); }
  await page.evaluate(() => { document.getElementById("drinks-week").textContent = "?"; });
  await ctx.setOffline(false); await page.waitForTimeout(4000);
  ok(meals.length === 1, "retour du réseau : envoyée une fois (" + meals.length + ")");
  ok(/1 boisson/.test(await week()), "retour du réseau : page relue (" + await week() + ")");
  await browser.close(); console.log(fails ? fails + " ÉCHEC(S)" : "TOUT OK"); process.exit(fails ? 1 : 0);
})();
