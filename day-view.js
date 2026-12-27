// Jours passés (chantier 57). Chargé par calories.html juste après auth-guard.js.
// Un seul « jour affiché » pour toute la page Nutrition (repas, totaux, boissons, eau, compléments) :
// barre « ‹ jour › » + calendrier, bandeau collé en haut quand ce n'est pas aujourd'hui, adresse calories.html?jour=AAAA-MM-JJ.
// Tout ajout passe par dayRow() : aujourd'hui rien ne change (heure mise par la base ou par offline.js) ; un jour passé,
// logged_at est fixé ce jour-là à l'heure habituelle du repas, en heure locale.
// Le jour choisi n'est jamais gardé : retour à aujourd'hui à la réouverture, après minuit ou après 30 min en arrière-plan.

const DAY_MIN = "2015-01-01";
const DAY_AWAY_MS = 30 * 60 * 1000;
const DAY_MEAL_TIME = { "petit-dejeuner": [8, 0], dejeuner: [12, 30], gouter: [16, 30], collation: [16, 0], diner: [20, 0] };
let DAY_KEY = null;                  // jour passé affiché, null = aujourd'hui
let DAY_SHOWN_ON = localISODate();   // date du jour au dernier affichage (pour repérer minuit)
let DAY_MEAL = "diner";              // repas des ajouts en un appui (boisson, plat préparé, repas enregistré)
let DAY_WATER = [];
let DAY_WATER_GOAL = 2000;
const DAY_UNSEEN = new Set();        // jours impossibles à relire hors ligne

function dayParts(key){ return key.split("-").map(Number); }
function dayLocal(key, h = 0, mi = 0){ const [y, m, d] = dayParts(key); return new Date(y, m - 1, d, h, mi, 0, 0); }

// Date stricte AAAA-MM-JJ, qui existe, jamais dans le futur ; sinon null
function dayValid(key){
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  return localISODate(dayLocal(key)) === key && key >= DAY_MIN && key <= localISODate() ? key : null;
}
function dayShift(key, n){ const [y, m, d] = dayParts(key); return localISODate(new Date(y, m - 1, d + n)); }

function dayIsPast(){ return DAY_KEY !== null; }
function dayViewKey(){ return DAY_KEY || localISODate(); }
function dayStart(){ return dayIsPast() ? dayLocal(DAY_KEY) : startOfToday(); }
function dayEnd(){
  if (!dayIsPast()) return endOfToday();
  const d = dayLocal(DAY_KEY); d.setHours(23, 59, 59, 999); return d;
}

// Heure d'un ajout sur un jour passé (null aujourd'hui). Une seconde de plus par aliment déjà noté : l'ordre est gardé.
function dayStamp(mealType, i = 0){
  if (!dayIsPast()) return null;
  const [h, mi] = DAY_MEAL_TIME[mealType] || DAY_MEAL_TIME.collation;
  const n = (typeof TODAYS_MEALS !== "undefined" ? TODAYS_MEALS : []).filter(m => m.meal_type === mealType).length;
  return new Date(dayLocal(DAY_KEY, h, mi).getTime() + (n + i) * 1000).toISOString();
}
function dayRow(row, i = 0){
  const at = dayStamp(row.meal_type, i);
  return at ? { ...row, logged_at: at } : row;
}
// Repas d'un ajout en un appui : celui de l'heure aujourd'hui, celui choisi dans le bandeau un jour passé
function dayMealType(nowType){ return dayIsPast() ? DAY_MEAL : nowType; }

function dayLabel(key, long){
  const today = localISODate();
  const opts = long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" };
  if (key.slice(0, 4) !== today.slice(0, 4)) opts.year = "numeric";
  const date = dayLocal(key, 12).toLocaleDateString("fr-FR", opts);
  if (key === today) return t("Aujourd'hui");
  if (key === dayShift(today, -1)) return long ? `${t("Hier")}, ${date}` : t("Hier");
  return date;
}

// ---------- barre et bandeau ----------
function dayRender(){
  const key = dayViewKey(), past = dayIsPast();
  document.documentElement.classList.toggle("day-past", past);
  const lbl = document.getElementById("day-label");
  if (!lbl) return;
  lbl.textContent = dayLabel(key, false);
  const input = document.getElementById("day-input");
  input.max = localISODate(); input.min = DAY_MIN; input.value = key;
  document.getElementById("day-next").disabled = !past;
  document.getElementById("day-prev").disabled = key <= DAY_MIN;
  document.getElementById("supp-day-title").textContent = past ? t("Prises de ce jour-là") : t("Aujourd'hui");
  document.getElementById("drinks-intro").textContent = past
    ? t("Un appui sur une boisson puis sur la taille : elle est ajoutée au repas choisi en haut de la page (valeurs moyennes).")
    : t("Un appui sur une boisson puis sur la taille : elle est ajoutée au repas de l'heure (valeurs moyennes).");
  const box = document.getElementById("day-banner");
  box.hidden = !past;
  if (!past){ box.innerHTML = ""; return; }
  const onSuivi = pageTabCurrent() !== "supplements";
  const opts = [["petit-dejeuner", "Petit-déjeuner"], ["dejeuner", "Déjeuner"], ["gouter", "Goûter"], ["diner", "Dîner"], ["collation", "Collation"]];
  box.innerHTML = `
    <div class="db-row">
      <div class="db-text">📅 <b class="notranslate">${escHtml(dayLabel(key, true))}</b><span>${t("Tes ajouts vont sur ce jour-là.")}</span></div>
      <button type="button" class="db-today" onclick="dayGo(null)">${t("Revenir à aujourd'hui")}</button>
    </div>
    ${onSuivi ? `<label class="db-meal">${t("Boissons et plats vont dans :")}
      <select id="day-meal" onchange="DAY_MEAL = this.value">${opts.map(([k, l]) => `<option value="${k}" ${k === DAY_MEAL ? "selected" : ""}>${t(l)}</option>`).join("")}</select></label>` : ""}
    ${DAY_UNSEEN.has(key) ? `<div class="db-warn">${t("📴 Hors ligne : ce jour n'est pas gardé sur ton téléphone, ce que tu avais déjà noté n'est pas affiché. Tes repas et ton eau ajoutés maintenant seront bien envoyés.")}</div>` : ""}`;
}

// Hors ligne, un jour jamais lu : offline.js ne rend que les ajouts en attente (réponse incomplète, sans erreur)
let dayPartial = false;
window.addEventListener("calosport-partial-read", e => {
  const at = e.detail.params.getAll("logged_at");
  if (e.detail.table === "meals" && at.includes("gte." + dayStart().toISOString()) && at.includes("lte." + dayEnd().toISOString())) dayPartial = true;
});

// Résultat de la lecture des repas du jour : prévient si le jour n'a pas pu être relu
function dayReadResult(key, failed){
  const partial = dayPartial;
  dayPartial = false;
  if (failed || partial) DAY_UNSEEN.add(key);
  else if (navigator.onLine !== false) DAY_UNSEEN.delete(key);
  dayRender();
}

async function dayGo(key){
  const k = key === null ? null : dayValid(key);
  if (key !== null && !k){ dayRender(); return; }
  DAY_KEY = k === localISODate() ? null : k;
  DAY_SHOWN_ON = localISODate();
  dayAway = false;
  dayRender();
  ["suggest-results", "protein-gap"].forEach(id => { document.getElementById(id).innerHTML = ""; });
  ["drinks-msg", "prepared-msg", "day-water-msg"].forEach(id => { document.getElementById(id).textContent = ""; });
  if (!currentUser) return;                 // page encore en cours d'ouverture : init lira ce jour
  await Promise.all([loadCalories(), loadSupplements()]);
}
function dayMove(n){ dayGo(dayShift(dayViewKey(), n)); }
function dayPick(input){ dayGo(input.value); }
function dayOpenPicker(input){ try { input.showPicker(); } catch (e) {} }

// ---------- retour automatique à aujourd'hui ----------
let dayHiddenAt = 0, dayAway = false;
function dayCheck(){
  const newDay = localISODate() !== DAY_SHOWN_ON;
  if (!newDay && !(dayAway && dayIsPast())) return;
  // Une fenêtre est ouverte : on attend, pour qu'une saisie commencée ne change pas de jour
  if (document.querySelector('[id$="overlay"].open, dialog[open]')) return;
  dayGo(null);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden){ dayHiddenAt = Date.now(); return; }
  if (dayHiddenAt && Date.now() - dayHiddenAt > DAY_AWAY_MS) dayAway = true;
  dayCheck();
});
window.addEventListener("pageshow", e => { if (e.persisted){ dayAway = true; dayCheck(); } });
setInterval(() => { if (!document.hidden) dayCheck(); }, 30000);

// Adresse calories.html?jour=AAAA-MM-JJ : lue une fois puis retirée (recharger la page ramène à aujourd'hui)
(function(){
  const p = new URLSearchParams(location.search);
  if (!p.has("jour")) return;
  const k = dayValid(p.get("jour"));
  if (k && k !== localISODate()) DAY_KEY = k;
  p.delete("jour");
  const rest = p.toString();
  history.replaceState(null, "", "calories.html" + (rest ? "?" + rest : ""));
})();

// ---------- 💧 eau d'un jour passé (aujourd'hui : carte Hydratation de l'accueil) ----------
async function dayWaterLoad(){
  if (!dayIsPast() || !currentUser) return;
  const key = DAY_KEY;
  const { data } = await supabaseClient.from("water_logs").select("id, amount_ml, logged_at")
    .eq("user_id", currentUser.id).gte("logged_at", dayStart().toISOString()).lte("logged_at", dayEnd().toISOString())
    .order("logged_at", { ascending: true });
  if (key !== DAY_KEY) return;
  DAY_WATER = (data || []).slice().sort((a, b) => new Date(a.logged_at) - new Date(b.logged_at));
  const total = DAY_WATER.reduce((s, w) => s + (w.amount_ml || 0), 0);
  document.getElementById("day-water-total").textContent = `${(total / 1000).toFixed(2)} L / ${(DAY_WATER_GOAL / 1000).toFixed(1)} L`;
  document.getElementById("day-water-bar").style.width = Math.max(0, Math.min(100, total / DAY_WATER_GOAL * 100)) + "%";
  document.getElementById("day-water-undo").disabled = !DAY_WATER.length;
}

let dayWaterBusy = false;
async function dayWaterAdd(ml){
  if (!dayIsPast() || !currentUser || dayWaterBusy) return;
  dayWaterBusy = true;
  try {
    // À midi, ou juste après la dernière quantité notée : « Annuler » retire ainsi toujours le dernier ajout
    const last = DAY_WATER.length ? new Date(DAY_WATER[DAY_WATER.length - 1].logged_at).getTime() + 1000 : 0;
    const at = Math.min(Math.max(dayLocal(DAY_KEY, 12).getTime(), last), dayEnd().getTime());
    const { error } = await supabaseClient.from("water_logs")
      .insert({ user_id: currentUser.id, amount_ml: ml, logged_at: new Date(at).toISOString() });
    document.getElementById("day-water-msg").textContent = error ? t("Erreur : {e}", { e: error.message }) : t("+{n} ml ajoutés ✓", { n: ml });
    await dayWaterLoad();
  } finally { dayWaterBusy = false; }
}
async function dayWaterCustom(){
  const input = document.getElementById("day-water-input");
  const ml = Math.round(Number(String(input.value).replace(",", ".")));
  if (!ml || ml < 10 || ml > 3000){
    document.getElementById("day-water-msg").textContent = t("Indique une quantité entre 10 et 3000 ml.");
    input.focus(); return;
  }
  input.value = "";
  await dayWaterAdd(ml);
}
async function dayWaterUndo(){
  const last = DAY_WATER[DAY_WATER.length - 1];
  if (!last || dayWaterBusy) return;
  dayWaterBusy = true;
  try {
    const { error } = await supabaseClient.from("water_logs").delete().eq("id", last.id);
    document.getElementById("day-water-msg").textContent = error ? t("Erreur : {e}", { e: error.message }) : "";
    if (!error) waterRemoved({ id: last.id, user_id: currentUser.id, amount_ml: last.amount_ml, logged_at: last.logged_at }, dayWaterLoad); // undo.js : « Remettre »
    await dayWaterLoad();
  } finally { dayWaterBusy = false; }
}

// ---------- modifier un aliment déjà noté (repas, quantité ou calories), aujourd'hui comme un jour passé ----------
let DAY_EDIT = null;
function openMealEdit(id){
  const m = TODAYS_MEALS.find(x => x.id === id);
  if (!m) return;
  DAY_EDIT = m;
  const isDrink = !!(typeof DRINK_BY_NAME !== "undefined" && DRINK_BY_NAME[m.name]); // la taille est dans le nom : on ne la change pas
  const byWeight = +m.weight_g > 0;
  document.getElementById("me-name").textContent = mealDisplayName(m.name);
  document.getElementById("me-type").value = DAY_MEAL_TIME[m.meal_type] ? m.meal_type : "collation";
  document.getElementById("me-qty-field").style.display = isDrink ? "none" : "";
  document.getElementById("me-qty-label").textContent = byWeight ? t("Quantité (g)") : energyUnitLabel();
  document.getElementById("me-qty").value = byWeight ? +m.weight_g : Math.round(kcalToDisplayEnergy(m.calories || 0));
  document.getElementById("me-msg").textContent = "";
  document.getElementById("meal-edit-overlay").classList.add("open");
}
function closeMealEdit(){ document.getElementById("meal-edit-overlay").classList.remove("open"); DAY_EDIT = null; }

async function saveMealEdit(e){
  e.preventDefault();
  const m = DAY_EDIT;
  if (!m) return;
  const patch = {}, msg = document.getElementById("me-msg");
  const type = document.getElementById("me-type").value;
  if (type !== m.meal_type){
    patch.meal_type = type;
    const at = dayStamp(type);
    if (at) patch.logged_at = at;      // jour passé : l'heure suit le repas ; aujourd'hui l'heure réelle est gardée
  }
  if (document.getElementById("me-qty-field").style.display !== "none"){
    const v = parseFloat(document.getElementById("me-qty").value);
    if (+m.weight_g > 0){
      if (!(v > 0 && v <= 20000)){ msg.textContent = t("Indique une quantité valable."); return; }
      if (v !== +m.weight_g){
        const r = v / +m.weight_g, r1 = x => Math.round((Number(x) || 0) * r * 10) / 10;
        Object.assign(patch, { weight_g: v, calories: Math.round((m.calories || 0) * r), protein_g: r1(m.protein_g), carbs_g: r1(m.carbs_g), fat_g: r1(m.fat_g) });
      }
    } else {
      const kcal = Math.round(displayEnergyToKcal(v));
      if (!(kcal > 0 && kcal <= 10000)){ msg.textContent = t("Indique une quantité valable."); return; }
      if (v !== Math.round(kcalToDisplayEnergy(m.calories || 0))) patch.calories = kcal;
    }
  }
  if (!Object.keys(patch).length){ closeMealEdit(); return; }
  const btn = document.getElementById("me-save");
  btn.disabled = true;
  const { error } = await supabaseClient.from("meals").update(patch).eq("id", m.id);
  btn.disabled = false;
  if (error){ msg.textContent = t("Erreur : {e}", { e: error.message }); return; }
  closeMealEdit();
  await loadCalories();
}
