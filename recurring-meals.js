// Repas habituels (chantier 13) : « Petit-déjeuner contient lait, whey… », pour certains jours.
// Table recurring_meals (schema_v43) : une ligne par aliment ou par repas enregistré (« Mes repas ») ; les lignes du même
// moment et des mêmes jours forment UN repas habituel (recGroups).
// Il est PROPOSÉ dans le bon repas de Nutrition : « ✓ Je l'ai mangé » l'ajoute au journal, « Pas aujourd'hui » le masque
// jusqu'à demain. Jamais d'ajout automatique sans appui.
// Utilise les variables de calories.html : currentUser, TODAYS_MEALS, RECIPES, FAVORITE_MEALS, MEAL_GROUPS.

let RECURRING = [];
let REC_EDIT = null;       // lignes du repas en cours de modification (null = création)
let REC_PICKED = [];       // ce que contient le repas : { recipe } ou { name, g, per100, unit } ; row = ligne déjà enregistrée
let REC_TYPE_TOUCHED = false;
let REC_DAYS = new Set();  // jours cochés (0 = dimanche … 6 = samedi)

const REC_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // affichage du lundi au dimanche
function recDayNames(){
  return window.i18nLang === "en"
    ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    : ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
}
function recToday(){ return localISODate(new Date()); }
function recGroupLabel(key){ return (MEAL_GROUPS.find(g => g.key === key) || MEAL_GROUPS.find(g => g.key === "collation")).label; }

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
const recDaysKey = days => [...new Set((days || []).map(Number))].sort().join("");
function recGroups(rows){
  const map = new Map();
  rows.forEach(r => { const k = r.meal_type + "|" + recDaysKey(r.days); map.has(k) ? map.get(k).push(r) : map.set(k, [r]); });
  const rank = g => { const i = MEAL_GROUPS.findIndex(m => m.key === g[0].meal_type); return i < 0 ? 99 : i; };
  return [...map.values()].sort((x, y) => rank(x) - rank(y));
}
const recGroupOf = id => recGroups(RECURRING).find(g => g.some(r => r.id === id)) || null;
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
  const rows = RECURRING.filter(r => r.meal_type === groupKey && (r.days || []).map(Number).includes(dow)
      && r.done_on !== today && r.skipped_on !== today && recItems(r) && !already(r));
  if (!rows.length) return;
  // Un seul repas proposé, avec tout ce qu'il contient ; un aliment décoché n'est pas ajouté
  const el = document.createElement("div");
  el.className = "recurring-proposal";
  el.innerHTML = `
    <div class="rp-meta">
      <div class="rp-tag">🔁 ${t("Habituel")}</div>
      <div class="rp-items">${rows.map(r => `<label class="rp-item"><input type="checkbox" value="${r.id}" checked onchange="recProposalChanged(this)">
        <span class="rp-name" translate="no">${escHtml(recName(r))}</span><span class="rp-detail">${!r.recipe_id && +r.weight_g ? recWeightLabel(r) + " · " : ""}${formatEnergy(recKcal(r))}</span></label>`).join("")}</div>
      ${rows.length > 1 ? `<div class="rp-total">${t("Total")} : <b>${formatEnergy(rows.reduce((s, r) => s + recKcal(r), 0))}</b></div>` : ""}
    </div>
    <div class="rp-actions">
      <button type="button" class="rp-eat" onclick="eatRecurring(this)">✓ Je l'ai mangé</button>
      ${past ? "" : `<button type="button" class="rp-skip" onclick="skipRecurring(this)">Pas aujourd'hui</button>`}
    </div>`;
  groupEl.appendChild(el);
}
const recWeightLabel = r => fmtNum(+r.weight_g) + " g";

function recProposalRows(node, onlyChecked){
  const ids = [...node.closest(".recurring-proposal").querySelectorAll("input[type=checkbox]")].filter(c => !onlyChecked || c.checked).map(c => c.value);
  return RECURRING.filter(r => ids.includes(r.id));
}
function recProposalChanged(node){
  const box = node.closest(".recurring-proposal"), rows = recProposalRows(node, true), total = box.querySelector(".rp-total b");
  if (total) total.textContent = formatEnergy(rows.reduce((s, r) => s + recKcal(r), 0));
  box.querySelector(".rp-eat").disabled = !rows.length;
}

async function eatRecurring(btn){
  const rows = recProposalRows(btn, true), all = recProposalRows(btn, false);
  const items = rows.flatMap(r => (recItems(r) || []).map(it => ({ it, type: r.meal_type })));
  if (!items.length) return;
  btn.disabled = true;
  const past = dayIsPast();
  const { error } = await supabaseClient.from("meals").insert(items.map(({ it, type }, i) => dayRow({
    user_id: currentUser.id, food_library_id: it.food_library_id || null, name: it.name,
    weight_g: it.weight_g || 0, meal_type: type, calories: it.calories || 0,
    protein_g: it.protein_g || 0, carbs_g: it.carbs_g || 0, fat_g: it.fat_g || 0,
  }, i)));
  if (error){ btn.disabled = false; appAlert(t("Erreur : {e}", { e: error.message })); return; }
  if (!past) await markRecurring(all, "done_on"); // les aliments décochés ne sont pas reproposés aujourd'hui
  await loadCalories();
}

async function markRecurring(rows, col){
  const today = recToday();
  rows.forEach(r => { r[col] = today; });
  await Promise.all(rows.map(r => supabaseClient.from("recurring_meals").update({ [col]: today }).eq("id", r.id).eq("user_id", currentUser.id)));
}

async function skipRecurring(btn){
  const done = markRecurring(recProposalRows(btn, false), "skipped_on");
  renderMeals(TODAYS_MEALS);
  await done;
}

// Liste « 🔁 Repas habituels »
function renderRecurringList(){
  const el = document.getElementById("recurring-list");
  if (!el) return;
  if (!RECURRING.length){
    el.innerHTML = `<div class="empty-state">${t("Aucun repas habituel. Exemple : ton petit-déjeuner avec tout ce qu'il contient, à ajouter ensuite en un appui.")}</div>`;
    return;
  }
  el.innerHTML = recGroups(RECURRING).map(g => `
    <div class="recipe-row">
      <div class="recipe-icon">🔁</div>
      <div class="recipe-body">
        <div class="recipe-name">${recGroupLabel(g[0].meal_type)}</div>
        <div class="recipe-meta"><span translate="no">${escHtml(recDaysLabel(g[0].days))}</span> · ${formatEnergy(g.reduce((s, r) => s + recKcal(r), 0))}</div>
        <ul class="rec-content">${g.map(r => `<li><span translate="no">${escHtml(recName(r))}</span>${!r.recipe_id && +r.weight_g ? ` <small>${recWeightLabel(r)}</small>` : ""}</li>`).join("")}</ul>
      </div>
      <div class="recipe-actions">
        <button class="icon-btn" onclick="openRecurringModal({ id: '${g[0].id}' })" title="Modifier" aria-label="Modifier">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </button>
        <button class="icon-btn danger" onclick="deleteRecurring('${g[0].id}')" title="Supprimer" aria-label="Supprimer">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
    </div>`).join("");
}

// ---------- fenêtre d'ajout / modification ----------
function recValidType(k){ return MEAL_GROUPS.some(g => g.key === k) ? k : null; }

function renderRecDays(){
  const names = recDayNames();
  document.getElementById("rec-days").innerHTML = REC_DAY_ORDER.map(d =>
    `<button type="button" class="rec-day ${REC_DAYS.has(d) ? "on" : ""}" aria-pressed="${REC_DAYS.has(d)}" onclick="toggleRecDay(${d})">${names[d]}</button>`).join("");
}
function toggleRecDay(d){ REC_DAYS.has(d) ? REC_DAYS.delete(d) : REC_DAYS.add(d); renderRecDays(); }
function setRecurringAllDays(){ REC_DAYS = new Set([0, 1, 2, 3, 4, 5, 6]); renderRecDays(); }

// ---- « Quoi ? » : un repas enregistré, ou un ou plusieurs aliments de toute la bibliothèque ----
const recRound = n => Math.round(n * 10) / 10;
function recFromLibrary(f){
  const u = foodUnit(f);
  return { food_library_id: f.id, name: f.name, g: u ? recRound(u.g) : 100, unit: u,
    per100: { calories: +f.calories_per_100g || 0, protein_g: +f.protein_per_100g || 0, carbs_g: +f.carbs_per_100g || 0, fat_g: +f.fat_per_100g || 0 } };
}
// Aliment déjà noté ou favori : même quantité ; sans poids (ajout rapide), les valeurs restent telles quelles
function recFromMeal(m){
  const g = +m.weight_g || 0, k = g ? 100 / g : 1;
  return { food_library_id: m.food_library_id || null, name: m.name, g, noWeight: !g, meal_type: m.meal_type,
    per100: { calories: (+m.calories || 0) * k, protein_g: (+m.protein_g || 0) * k, carbs_g: (+m.carbs_g || 0) * k, fat_g: (+m.fat_g || 0) * k } };
}
function recPickItem(p){
  const k = p.noWeight ? 1 : p.g / 100;
  return { food_library_id: p.food_library_id, name: String(p.name).slice(0, 120), weight_g: p.noWeight ? 0 : p.g,
    calories: Math.round(p.per100.calories * k), protein_g: recRound(p.per100.protein_g * k), carbs_g: recRound(p.per100.carbs_g * k), fat_g: recRound(p.per100.fat_g * k) };
}
const recPickItems = p => p.recipe ? p.recipe.items : [recPickItem(p)];

let REC_CHOICES = []; // choix affichés sous la recherche (l'index sert au bouton)
function renderRecResults(){
  const el = document.getElementById("rec-results"), q = document.getElementById("rec-search").value.trim();
  const nq = normalizeFoodText(q);
  const taken = c => c.recipe ? REC_PICKED.some(p => p.recipe === c.recipe) : REC_PICKED.some(p => !p.recipe && p.food_library_id === c.food_library_id && p.name === c.name);
  const recipes = RECIPES.filter(r => !nq || nq.split(" ").every(w => normalizeFoodText(recipeDisplayName(r) + " " + r.name).includes(w)))
    .map(r => ({ recipe: r, group: "Mes repas" }));
  let foods;
  if (nq) foods = searchFoods(q).slice(0, 20).map(f => Object.assign(recFromLibrary(f), { group: "Aliments" }));
  else {
    const seen = new Set(), once = m => { const k = m.food_library_id || m.name; return !seen.has(k) && seen.add(k); };
    foods = [...FAVORITE_MEALS.filter(once).map(m => Object.assign(recFromMeal(m), { group: "Favoris" })),
      ...TODAYS_MEALS.filter(once).map(m => Object.assign(recFromMeal(m), { group: dayIsPast() ? "Aliments notés ce jour-là" : "Aliments notés aujourd'hui" }))];
  }
  REC_CHOICES = [...recipes, ...foods].filter(c => !taken(c));
  let group = "";
  el.innerHTML = REC_CHOICES.map((c, i) => {
    const head = c.group !== group ? `<div class="rec-res-head">${escHtml(t(c.group))}</div>` : "";
    group = c.group;
    const kcal = c.recipe ? c.recipe.totals.cal : recPickItem(c).calories;
    return head + `<button type="button" class="food-result-item" onclick="pickRec(${i})"><span class="food-result-name" translate="no">${escHtml(c.recipe ? recipeDisplayName(c.recipe) : mealDisplayName(c.name))}</span>` +
      `<span class="food-result-kcal" translate="no">${c.recipe || c.noWeight ? "" : fmtNum(c.g) + " g · "}${formatEnergy(kcal)}</span></button>`;
  }).join("") || (nq ? `<div class="rec-res-head" style="padding-bottom:10px;">${t("Aliment introuvable. Crée-le d'abord avec « Ajouter un aliment ».")}</div>` : "");
}

function pickRec(i){
  const c = REC_CHOICES[i];
  if (!c) return;
  REC_PICKED.push(c);
  // Un favori ou un aliment noté amène son moment de la journée, sauf si on l'a déjà choisi soi-même
  if (REC_PICKED.length === 1 && !REC_TYPE_TOUCHED && recValidType(c.meal_type)) document.getElementById("rec-type").value = c.meal_type;
  document.getElementById("rec-search").value = "";
  renderRecPicked();
}
function unpickRec(i){ REC_PICKED.splice(i, 1); renderRecPicked(); }
function recWeight(i, input){
  const p = REC_PICKED[i], g = parseFloat(String(input.value).replace(",", "."));
  if (p.lib) p.per100 = p.lib; // poids changé : on repart des valeurs exactes de l'aliment
  p.g = g > 0 ? Math.min(recRound(g), 10000) : 0;
  document.getElementById("rec-kcal-" + i).textContent = recPickInfo(p);
  recTotal();
}
function recTotal(){
  const kcal = REC_PICKED.flatMap(recPickItems).reduce((s, x) => s + (x.calories || 0), 0);
  document.getElementById("rec-total").textContent = REC_PICKED.length > 1 ? t("Total") + " : " + formatEnergy(kcal) : "";
}
function recPickInfo(p){
  const kcal = formatEnergy(recPickItems(p).reduce((s, x) => s + (x.calories || 0), 0));
  return p.unit && !p.recipe ? `${kcal} · 1 ${p.unit.label} = ${fmtNum(p.unit.g)} g` : kcal;
}
function renderRecPicked(){
  document.getElementById("rec-picked").innerHTML = REC_PICKED.map((p, i) => {
    const name = escHtml(p.recipe ? recipeDisplayName(p.recipe) : mealDisplayName(p.name));
    return `<div class="rec-pick"><div class="rec-pick-main"><div class="rec-pick-name">${name}</div><div class="rec-pick-kcal" id="rec-kcal-${i}">${escHtml(recPickInfo(p))}</div></div>` +
      (p.recipe || p.noWeight ? "" : `<input type="number" inputmode="decimal" min="1" max="10000" step="any" value="${p.g || ""}" oninput="recWeight(${i}, this)" aria-label="${escHtml(t("Poids en grammes"))} : ${name}"> g`) +
      `<button type="button" class="rec-pick-x" onclick="unpickRec(${i})" aria-label="${escHtml(t("Retirer"))} : ${name}">✕</button></div>`;
  }).join("");
  document.getElementById("rec-search").placeholder = t(REC_PICKED.length ? "Ajouter un autre aliment" : "Chercher un aliment ou un repas");
  document.getElementById("rec-save-btn").disabled = !REC_PICKED.length;
  recTotal();
  document.getElementById("rec-msg").textContent = "";
  renderRecResults();
}

// Ligne déjà enregistrée → élément du repas en cours de modification
function recFromRow(r){
  const recipe = r.recipe_id && RECIPES.find(x => x.id === r.recipe_id);
  if (recipe) return { row: r, recipe };
  const p = recFromMeal(r), f = FOOD_LIBRARY.find(x => x.id === r.food_library_id);
  return Object.assign(p, { row: r, g0: p.g, unit: f ? foodUnit(f) : null, lib: f ? recFromLibrary(f).per100 : null, noWeight: p.noWeight || !!r.recipe_id });
}
function openRecurringModal(opts = {}){
  REC_EDIT = opts.id ? recGroupOf(opts.id) : null;
  document.getElementById("rec-title").textContent = t(REC_EDIT ? "Modifier le repas habituel" : "Repas habituel");
  const pre = opts.recipeId && RECIPES.find(r => r.id === opts.recipeId);
  REC_PICKED = REC_EDIT ? REC_EDIT.map(recFromRow) : pre ? [{ recipe: pre }] : [];
  REC_TYPE_TOUCHED = !!REC_EDIT;
  const type = document.getElementById("rec-type");
  type.onchange = () => { REC_TYPE_TOUCHED = true; };
  type.value = REC_EDIT ? REC_EDIT[0].meal_type : mealTypeNow();
  REC_DAYS = new Set(REC_EDIT ? (REC_EDIT[0].days || []).map(Number) : [0, 1, 2, 3, 4, 5, 6]);
  document.getElementById("rec-search").value = "";
  renderRecPicked();
  renderRecDays();
  document.getElementById("recurring-overlay").classList.add("open");
}
function closeRecurringModal(){ document.getElementById("recurring-overlay").classList.remove("open"); }

async function saveRecurring(){
  const msg = document.getElementById("rec-msg");
  const days = [...REC_DAYS].sort();
  if (!REC_PICKED.length){ msg.textContent = t("Choisis au moins un aliment ou un repas."); return; }
  if (REC_PICKED.some(p => !p.recipe && !p.noWeight && !(p.g > 0))){ msg.textContent = t("Indique le poids de chaque aliment."); return; }
  if (!days.length){ msg.textContent = t("Choisis au moins un jour."); return; }
  const meal_type = recValidType(document.getElementById("rec-type").value) || mealTypeNow();
  const btn = document.getElementById("rec-save-btn");
  btn.disabled = true;
  // Déjà présent dans le même repas habituel : on met à jour sa ligne au lieu d'en créer une deuxième
  const same = RECURRING.filter(r => r.meal_type === meal_type && recDaysKey(r.days) === recDaysKey(days));
  const table = () => supabaseClient.from("recurring_meals"), jobs = [], added = [];
  for (const p of REC_PICKED){
    const content = p.recipe ? { recipe_id: p.recipe.id, name: String(p.recipe.name || "Repas").slice(0, 120) } : recPickItem(p);
    const row = p.row || same.find(r => p.recipe ? r.recipe_id === p.recipe.id : !r.recipe_id && r.food_library_id === content.food_library_id && r.name === content.name);
    if (!row){ added.push({ user_id: currentUser.id, meal_type, days, ...content }); continue; }
    const weightChanged = !p.recipe && !p.noWeight && p.g !== (p.row ? p.g0 : +row.weight_g);
    const moved = row.meal_type !== meal_type || recDaysKey(row.days) !== recDaysKey(days);
    if (weightChanged || moved) jobs.push(() => table().update({ meal_type, days, ...(weightChanged ? content : {}) }).eq("id", row.id).eq("user_id", currentUser.id));
  }
  if (added.length) jobs.unshift(() => table().insert(added));
  // Aliments retirés, en dernier : rien n'est perdu si l'enregistrement échoue avant
  (REC_EDIT || []).filter(r => !REC_PICKED.some(p => p.row === r)).forEach(r => jobs.push(() => table().delete().eq("id", r.id).eq("user_id", currentUser.id)));
  let error = null;
  for (const job of jobs){ ({ error } = await job()); if (error) break; }
  btn.disabled = false;
  if (error){ msg.textContent = t("Erreur : {e}", { e: error.message }); return; }
  closeRecurringModal();
  await loadRecurring();
}

async function deleteRecurring(id){
  const g = recGroupOf(id);
  if (!g || !await appConfirm(t("Ne plus proposer ce repas habituel ?"), { ok: t("Supprimer"), danger: true })) return;
  const { error } = await supabaseClient.from("recurring_meals").delete().in("id", g.map(r => r.id)).eq("user_id", currentUser.id);
  if (error){ appAlert(t("Erreur : {e}", { e: error.message })); return; }
  await loadRecurring();
}
