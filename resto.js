// « Je mange au resto » (Calosport+) : réserver des calories pour un repas du jour, les autres repas s'adaptent. Chargé par calories.html après protein-gap.js.
//
// Garde-fous : on ne demande jamais de sauter un repas ni de descendre sous RS_KEEP de la part habituelle ;
// dépasser un peu est présenté comme normal. Avant 18 ans ou avec un IMC sous 18,5 : aucun repas n'est réduit.
// Rien n'est enregistré sur le compte : localStorage calosport-resto-<id> = { day, meal, kcal }, oublié le lendemain ou quand le repas est noté.

const RS_KEEP = 0.75;
const RS_SIZES = [["leger", 700], ["normal", 1000], ["copieux", 1300]];
let rsToday = null;                                    // dernier état de la page : { goal, eaten, profile }

const rsYoung = p => { const b = p && p.weight_kg && p.height_cm ? p.weight_kg / (p.height_cm / 100) ** 2 : null; return !!p && ((p.age && p.age < 18) || (b && b < 18.5)); };
// eaten = { type de repas: calories }, hour = heure du moment. Rend { meals: [{ key, kcal, usual }], total, over }
function restoPlan({ goal, eaten, hour, meal, kcal, protect }){
  const others = SUGGEST_SLOTS.filter(s => s.key !== meal && s.end > hour && !eaten[s.key]);
  const done = Object.values(eaten).reduce((n, v) => n + v, 0), shares = others.reduce((n, s) => n + s.share, 0);
  const left = goal - done - kcal;
  const meals = others.map(s => {
    const usual = goal * s.share / 100;
    return { key: s.key, usual: Math.round(usual), kcal: Math.round((protect ? usual : Math.min(usual, Math.max(usual * RS_KEEP, left * s.share / shares))) / 10) * 10 };
  });
  const total = done + kcal + meals.reduce((n, m) => n + m.kcal, 0);
  return { meals, total, over: Math.max(0, Math.round((total - goal) / 10) * 10) };
}

// Réservation encore valable : aujourd'hui, repas pas encore noté
function rsGet(){
  const r = pdRead("resto");
  if (!r || plusLocked("resto")) return null;
  if (r.day !== localISODate() || !(r.kcal >= 200 && r.kcal <= 5000) || (rsToday && rsToday.eaten[r.meal])){ pdWrite("resto", null); return null; }
  return r;
}
const rsPlan = r => restoPlan({ ...rsToday, hour: new Date().getHours(), protect: rsYoung(rsToday.profile), ...r });
// Suggestions de repas : cible du repas de l'heure quand des calories sont réservées (mealTarget de calories.html)
function restoTarget(key){
  const r = rsToday && rsGet(); if (!r) return null;
  if (key === r.meal) return r.kcal;
  const m = rsPlan(r).meals.find(x => x.key === key);
  return m ? m.kcal : null;
}

// Appelé par loadCalories pour aujourd'hui
function restoRender(goal, list, profile){
  const eaten = {};
  list.forEach(m => { const k = SUGGEST_SLOTS.some(s => s.key === m.meal_type) ? m.meal_type : "collation"; eaten[k] = (eaten[k] || 0) + (m.calories || 0); });
  rsToday = { goal, eaten, profile };
  const box = document.getElementById("resto-box"), r = rsGet();
  box.setAttribute("translate", "no");
  const open = rsMeals();
  if (!r){
    box.innerHTML = open.length && goal ? `<div class="pdc rs-box"><div><div class="pdc-t">🍽️ ${t("Resto aujourd'hui ?")}${plusLocked("resto") ? plusTag() : ""}</div><p>${t("Réserve des calories, tes autres repas s'adaptent.")}</p></div>
      <button type="button" class="pd-btn small" onclick="rsOpenResto()">${t("Réserver")}</button></div>` : "";
    return;
  }
  const p = rsPlan(r);
  box.innerHTML = `<div class="pdc"><div class="pdc-t">🍽️ ${t("Resto : {x} réservés", { x: formatEnergy(r.kcal) })}</div><p>${t("Pour ton {x}.", { x: t(MEAL_TYPE_LABEL[r.meal]) })}</p>${rsListHtml(p)}
    <div class="pd-act"><button type="button" class="pd-btn small" onclick="rsOpenResto()">${t("Modifier")}</button><button type="button" class="pd-btn small" onclick="rsCancel()">${t("Annuler la réservation")}</button></div></div>`;
}
const rsMeals = () => { const h = new Date().getHours(); return [["dejeuner", 15], ["diner", 24]].filter(([k, end]) => h < end && !(rsToday && rsToday.eaten[k])).map(x => x[0]); };
function rsListHtml(p){
  const cap = s => s[0].toUpperCase() + s.slice(1);
  return `${p.meals.length ? `<ul class="pd-list">${p.meals.map(m => `<li><span>${escHtml(cap(t(MEAL_TYPE_LABEL[m.key])))}</span><b>≈ ${formatEnergy(m.kcal)}</b></li>`).join("")}</ul>` : ""}
    <div class="pd-note">${p.over > 50 ? t("Tu dépasseras ton objectif d'environ {x}. Un repas au resto, c'est fait pour ça : ne saute aucun repas, ça s'équilibre sur la semaine.", { x: formatEnergy(p.over) })
      : p.meals.length ? t("Tu restes autour de ton objectif du jour, sans sauter de repas.") : t("Profite de ton repas !")}</div>`;
}
function rsCancel(){ pdWrite("resto", null); restoRefresh(); pdToast(t("Réservation annulée.")); }
function restoRefresh(){ restoRender(rsToday.goal, TODAYS_MEALS, rsToday.profile); document.getElementById("suggest-results").innerHTML = ""; }

function rsOpenResto(){
  if (plusLocked("resto")) return plusAsk("resto");
  const cur = rsGet(), meals = rsMeals(); if (!meals.length) return;
  const s = { meal: cur && meals.includes(cur.meal) ? cur.meal : meals[meals.length - 1], kcal: cur ? cur.kcal : 1000 };
  const d = pdOpen("", t("Je mange au resto")), unit = kcalToDisplayEnergy(1000) / 1000;
  const names = { leger: t("Léger"), normal: t("Normal"), copieux: t("Copieux") };
  const plan = () => { d.querySelector("[data-plan]").innerHTML = `<h3>${t("Tes autres repas")}</h3>` + rsListHtml(rsPlan(s)); d.querySelectorAll("[data-size]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.size === s.kcal))); };
  d.innerHTML = `${pdX()}<h2>🍽️ ${t("Je mange au resto")}</h2>
    ${meals.length > 1 ? pdChips("meal", [["dejeuner", t("Ce midi")], ["diner", t("Ce soir")]], s.meal, t("Quel repas ?")) : `<p class="sub">${s.meal === "diner" ? t("Ce soir") : t("Ce midi")}</p>`}
    <h3>${t("Quel genre de repas ?")}</h3>${pdChips("size", RS_SIZES.map(([k, v]) => [v, names[k], formatEnergy(v)]), s.kcal, t("Quel genre de repas ?"))}
    <label class="f"><span>${t("Ou un nombre précis ({x})", { x: energyUnitLabel() })}</span><input type="number" inputmode="numeric" data-kcal min="${Math.ceil(200 * unit)}" max="${Math.floor(5000 * unit)}" value="${Math.round(s.kcal * unit)}"></label>
    <div data-plan></div><div class="pd-act"><button type="button" class="pd-btn ok" data-ok>${t("Réserver")}</button></div>`;
  const input = d.querySelector("[data-kcal]"), ok = d.querySelector("[data-ok]");
  input.addEventListener("input", () => { const v = Math.round(+input.value / unit); ok.disabled = !(v >= 200 && v <= 5000); if (!ok.disabled){ s.kcal = v; plan(); } });
  d.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.meal){ s.meal = b.dataset.meal; d.querySelectorAll("[data-meal]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); plan(); }
    if (b.dataset.size){ s.kcal = +b.dataset.size; input.value = Math.round(s.kcal * unit); ok.disabled = false; plan(); }
    if (b === ok){ pdWrite("resto", { day: localISODate(), ...s }); d.close(); restoRefresh(); pdToast(t("C'est réservé. Bon appétit !")); }
  });
  plan();
}
