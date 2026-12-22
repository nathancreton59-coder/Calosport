// Repas habituels (chantier 13) : un repas enregistré (« Mes repas ») ou un aliment marqué comme habituel
// pour certains jours et un moment de la journée (table recurring_meals, schema_v43).
// Il est PROPOSÉ dans le bon repas de Nutrition : « ✓ Je l'ai mangé » l'ajoute au journal, « Pas aujourd'hui » le masque
// jusqu'à demain. Jamais d'ajout automatique sans appui.
// Utilise les variables de calories.html : currentUser, TODAYS_MEALS, RECIPES, FAVORITE_MEALS, MEAL_GROUPS.

let RECURRING = [];
let REC_EDIT = null;       // ligne en cours de modification (null = création)
let REC_SOURCES = [];      // choix proposés dans « Quoi ? »
let REC_DAYS = new Set();  // jours cochés (0 = dimanche … 6 = samedi)

const REC_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // affichage du lundi au dimanche
function recDayNames(){
  return window.i18nLang === "en"
    ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    : ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
}
function recToday(){ return localISODate(new Date()); }
function recGroupLabel(key){ return (MEAL_GROUPS.find(g => g.key === key) || MEAL_GROUPS[3]).label; }

async function loadRecurring(){
  const { data, error } = await supabaseClient.from("recurring_meals").select("*")
    .eq("user_id", currentUser.id).order("created_at", { ascending: true });
  RECURRING = error ? [] : (data || []);
  renderRecurringList();
  renderMeals(TODAYS_MEALS);
}

// Contenu d'un repas habituel : les aliments du repas enregistré, ou l'aliment lui-même
function recItems(r){
  if (r.recipe_id){
    const rec = RECIPES.find(x => x.id === r.recipe_id);
    return rec ? rec.items : null; // repas enregistré introuvable (pas encore chargé)
  }
  return [{ food_library_id: r.food_library_id, name: r.name, weight_g: r.weight_g, calories: r.calories,
            protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g }];
}
function recName(r){
  const rec = r.recipe_id && RECIPES.find(x => x.id === r.recipe_id);
  return rec ? recipeDisplayName(rec) : mealDisplayName(r.name);
}
function recKcal(r){
  const items = recItems(r) || [];
  return items.reduce((s, i) => s + (i.calories || 0), 0);
}
function recDaysLabel(days){
  const d = (days || []).map(Number);
  if (d.length >= 7) return t("Tous les jours");
  if (d.length === 5 && [1, 2, 3, 4, 5].every(x => d.includes(x))) return t("En semaine");
  if (d.length === 2 && d.includes(0) && d.includes(6)) return t("Le week-end");
  const names = recDayNames();
  return REC_DAY_ORDER.filter(x => d.includes(x)).map(x => names[x]).join(", ");
}

// Propositions du jour dans un repas (appelée par renderMeals de calories.html)
function renderRecurringProposals(groupEl, groupKey){
  // Jour passé (day-view.js) : proposé pour ce jour de la semaine s'il n'est pas déjà noté dans ce repas ; ni « Pas aujourd'hui »
  // ni date enregistrée (done_on ne retient qu'une date : l'écraser ferait reproposer le repas d'aujourd'hui)
  const past = dayIsPast(), today = dayViewKey(), dow = dayStart().getDay();
  // Aujourd'hui aussi : après « Recopier tout hier », le repas habituel est déjà noté, le proposer le ferait compter deux fois
  const already = r => recItems(r).every(it => TODAYS_MEALS.some(m => m.meal_type === groupKey && m.name === it.name));
  RECURRING.filter(r => r.meal_type === groupKey && (r.days || []).map(Number).includes(dow)
      && r.done_on !== today && r.skipped_on !== today && recItems(r) && !already(r))
    .forEach(r => {
      const el = document.createElement("div");
      el.className = "recurring-proposal";
      const n = recItems(r).length;
      el.innerHTML = `
        <div class="rp-meta">
          <div class="rp-tag">🔁 ${t("Habituel")}</div>
          <div class="rp-name" translate="no">${escHtml(recName(r))}</div>
          <div class="rp-detail">${r.recipe_id ? t(n > 1 ? "{n} aliments" : "{n} aliment", { n }) + " · " : (r.weight_g ? r.weight_g + " g · " : "")}${formatEnergy(recKcal(r))}</div>
        </div>
        <div class="rp-actions">
          <button type="button" class="rp-eat" onclick="eatRecurring('${r.id}', this)">✓ Je l'ai mangé</button>
          ${past ? "" : `<button type="button" class="rp-skip" onclick="skipRecurring('${r.id}', this)">Pas aujourd'hui</button>`}
        </div>`;
      groupEl.appendChild(el);
    });
}

async function eatRecurring(id, btn){
  const r = RECURRING.find(x => x.id === id);
  const items = r && recItems(r);
  if (!items || !items.length) return;
  if (btn) btn.disabled = true;
  const past = dayIsPast();
  const { error } = await supabaseClient.from("meals").insert(items.map((it, i) => dayRow({
    user_id: currentUser.id, food_library_id: it.food_library_id || null, name: it.name,
    weight_g: it.weight_g || 0, meal_type: r.meal_type, calories: it.calories || 0,
    protein_g: it.protein_g || 0, carbs_g: it.carbs_g || 0, fat_g: it.fat_g || 0,
  }, i)));
  if (error){ if (btn) btn.disabled = false; appAlert(t("Erreur : {e}", { e: error.message })); return; }
  if (!past){
    r.done_on = recToday();
    await supabaseClient.from("recurring_meals").update({ done_on: r.done_on }).eq("id", id).eq("user_id", currentUser.id);
  }
  await loadCalories();
}

async function skipRecurring(id, btn){
  const r = RECURRING.find(x => x.id === id);
  if (!r) return;
  if (btn) btn.disabled = true;
  r.skipped_on = recToday();
  renderMeals(TODAYS_MEALS);
  await supabaseClient.from("recurring_meals").update({ skipped_on: r.skipped_on }).eq("id", id).eq("user_id", currentUser.id);
}

// Liste « 🔁 Repas habituels »
function renderRecurringList(){
  const el = document.getElementById("recurring-list");
  if (!el) return;
  if (!RECURRING.length){
    el.innerHTML = `<div class="empty-state">${t("Aucun repas habituel. Appuie sur 🔁 à côté d'un de « Mes repas », ou sur « + Ajouter un repas habituel ».")}</div>`;
    return;
  }
  el.innerHTML = RECURRING.map(r => `
    <div class="recipe-row">
      <div class="recipe-icon">🔁</div>
      <div class="recipe-body">
        <div class="recipe-name" translate="no">${escHtml(recName(r))}</div>
        <div class="recipe-meta"><span>${recGroupLabel(r.meal_type)}</span> · <span translate="no">${escHtml(recDaysLabel(r.days))}</span> · ${formatEnergy(recKcal(r))}</div>
      </div>
      <div class="recipe-actions">
        <button class="icon-btn" onclick="openRecurringModal({ id: '${r.id}' })" title="Modifier" aria-label="Modifier">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </button>
        <button class="icon-btn danger" onclick="deleteRecurring('${r.id}')" title="Supprimer" aria-label="Supprimer">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
    </div>`).join("");
}

// ---------- fenêtre d'ajout / modification ----------
function recValidType(k){ return MEAL_GROUPS.some(g => g.key === k) ? k : null; }
function recMealTypeNow(){
  const h = new Date().getHours();
  return h < 11 ? "petit-dejeuner" : h < 15 ? "dejeuner" : h < 18 ? "collation" : "diner";
}

function renderRecDays(){
  const names = recDayNames();
  document.getElementById("rec-days").innerHTML = REC_DAY_ORDER.map(d =>
    `<button type="button" class="rec-day ${REC_DAYS.has(d) ? "on" : ""}" aria-pressed="${REC_DAYS.has(d)}" onclick="toggleRecDay(${d})">${names[d]}</button>`).join("");
}
function toggleRecDay(d){ REC_DAYS.has(d) ? REC_DAYS.delete(d) : REC_DAYS.add(d); renderRecDays(); }
function setRecurringAllDays(){ REC_DAYS = new Set([0, 1, 2, 3, 4, 5, 6]); renderRecDays(); }

// Choix possibles : Mes repas, favoris, aliments notés aujourd'hui (sans doublon)
function buildRecSources(){
  const list = [], seen = new Set();
  RECIPES.forEach(r => list.push({ key: "r:" + r.id, group: "Mes repas", label: `${recipeDisplayName(r)} · ${formatEnergy(r.totals.cal)}`, recipe_id: r.id, name: r.name }));
  const addFood = (m, group) => {
    const k = (m.food_library_id || m.name) + "|" + m.weight_g;
    if (seen.has(k)) return; seen.add(k);
    list.push({ key: "f:" + list.length, group, label: `${mealDisplayName(m.name)} · ${m.weight_g ? m.weight_g + " g · " : ""}${formatEnergy(m.calories || 0)}`,
      food: { food_library_id: m.food_library_id || null, name: m.name, weight_g: m.weight_g || 0, calories: m.calories || 0,
              protein_g: m.protein_g || 0, carbs_g: m.carbs_g || 0, fat_g: m.fat_g || 0 }, meal_type: m.meal_type });
  };
  FAVORITE_MEALS.forEach(f => addFood(f, "Favoris"));
  TODAYS_MEALS.forEach(m => addFood(m, dayIsPast() ? "Aliments notés ce jour-là" : "Aliments notés aujourd'hui"));
  return list;
}

function openRecurringModal(opts = {}){
  const msg = document.getElementById("rec-msg");
  msg.textContent = "";
  REC_EDIT = opts.id ? RECURRING.find(x => x.id === opts.id) : null;
  const srcField = document.getElementById("rec-source-field"), nameField = document.getElementById("rec-name-field");
  document.getElementById("rec-title").textContent = t(REC_EDIT ? "Modifier le repas habituel" : "Repas habituel");
  if (REC_EDIT){
    srcField.style.display = "none"; nameField.style.display = "";
    document.getElementById("rec-name").textContent = recName(REC_EDIT);
    document.getElementById("rec-type").value = REC_EDIT.meal_type;
    REC_DAYS = new Set((REC_EDIT.days || []).map(Number));
  } else {
    srcField.style.display = ""; nameField.style.display = "none";
    REC_SOURCES = buildRecSources();
    const sel = document.getElementById("rec-source");
    if (!REC_SOURCES.length){
      sel.innerHTML = `<option value="">${escHtml(t("Rien à proposer pour l'instant"))}</option>`;
      msg.textContent = t("Enregistre d'abord un repas (« Mes repas »), mets un aliment en favori ⭐ ou note un aliment aujourd'hui.");
    } else {
      const groups = [...new Set(REC_SOURCES.map(s => s.group))];
      sel.innerHTML = groups.map(g => `<optgroup label="${escHtml(t(g))}">` +
        REC_SOURCES.filter(s => s.group === g).map(s => `<option value="${s.key}" translate="no">${escHtml(s.label)}</option>`).join("") +
        `</optgroup>`).join("");
    }
    const pre = opts.recipeId ? REC_SOURCES.find(s => s.recipe_id === opts.recipeId) : null;
    if (pre) sel.value = pre.key;
    sel.onchange = () => { const s = REC_SOURCES.find(x => x.key === sel.value); if (s && recValidType(s.meal_type)) document.getElementById("rec-type").value = s.meal_type; };
    const first = REC_SOURCES.find(x => x.key === sel.value);
    document.getElementById("rec-type").value = (first && recValidType(first.meal_type)) || recMealTypeNow();
    REC_DAYS = new Set([0, 1, 2, 3, 4, 5, 6]);
  }
  renderRecDays();
  document.getElementById("rec-save-btn").disabled = !REC_EDIT && !REC_SOURCES.length;
  document.getElementById("recurring-overlay").classList.add("open");
}
function closeRecurringModal(){ document.getElementById("recurring-overlay").classList.remove("open"); }

async function saveRecurring(){
  const msg = document.getElementById("rec-msg");
  const days = [...REC_DAYS].sort();
  if (!days.length){ msg.textContent = t("Choisis au moins un jour."); return; }
  const meal_type = recValidType(document.getElementById("rec-type").value) || recMealTypeNow();
  const btn = document.getElementById("rec-save-btn");
  btn.disabled = true;
  let error;
  if (REC_EDIT){
    ({ error } = await supabaseClient.from("recurring_meals").update({ meal_type, days }).eq("id", REC_EDIT.id).eq("user_id", currentUser.id));
  } else {
    const s = REC_SOURCES.find(x => x.key === document.getElementById("rec-source").value);
    if (!s){ btn.disabled = false; return; }
    const row = s.recipe_id
      ? { user_id: currentUser.id, recipe_id: s.recipe_id, name: String(s.name || "Repas").slice(0, 120), meal_type, days }
      : Object.assign({ user_id: currentUser.id, meal_type, days }, s.food, { name: String(s.food.name).slice(0, 120) });
    ({ error } = await supabaseClient.from("recurring_meals").insert(row));
  }
  btn.disabled = false;
  if (error){ msg.textContent = t("Erreur : {e}", { e: error.message }); return; }
  closeRecurringModal();
  await loadRecurring();
}

async function deleteRecurring(id){
  if (!await appConfirm(t("Ne plus proposer ce repas habituel ?"), { ok: t("Supprimer"), danger: true })) return;
  const { error } = await supabaseClient.from("recurring_meals").delete().eq("id", id).eq("user_id", currentUser.id);
  if (error){ appAlert(t("Erreur : {e}", { e: error.message })); return; }
  await loadRecurring();
}
