// Plats préparés / batch cooking (chantier 14, 17 déc. 2026)
// « J'ai préparé N portions » : le plat garde ses macros pour UNE portion et un stock de portions (table prepared_meals).
// Chargé par recettes.html (création depuis une recette) et calories.html (liste « 🍱 Mes plats préparés »,
// création depuis « Mes repas » ou des aliments, « Manger une portion »).

const PREP_KEEP_DAYS = 3;   // au-delà : rappel doux (conservation au frigo 3-4 jours)

function prepMealTypeNow(){
  const h = new Date().getHours();
  return h < 11 ? "petit-dejeuner" : h < 15 ? "dejeuner" : h < 18 ? "collation" : "diner";
}
const PREP_MEAL_LABEL = { "petit-dejeuner": "petit-déjeuner", dejeuner: "déjeuner", collation: "collation", diner: "dîner" };
const prepFmt = n => { const s = String(Math.round(n * 10) / 10); return window.i18nLang === "en" ? s : s.replace(".", ","); };
const prepNum = v => parseFloat(String(v || "").replace(",", ".")) || 0;
const prepId = () => (crypto.randomUUID ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));

// Demande le nombre de portions préparées (1 à 50). Renvoie null si annulé.
// Restes d'une recette (recipe-portions.js) : autre question, de 0,5 à « max » portions.
async function preparedAskPortions(def, question, max){
  const min = max ? 0.5 : 1, top = max || 50;
  let v = await appPrompt(question || t("Combien de portions as-tu préparées ?"), max ? prepFmt(def) : String(def || 4));
  while (v !== null && v !== undefined){
    const n = Math.round(prepNum(v) * 2) / 2;
    if (n >= min && n <= top) return n;
    v = await appPrompt(t("Indique un nombre de portions entre {a} et {b}.", { a: prepFmt(min), b: prepFmt(top) }), max ? prepFmt(def) : String(def || 4));
  }
  return null;
}

// Enregistre un plat préparé. per = valeurs pour UNE portion : { kcal, p, g, l, w }
async function preparedCreate(name, source, portions, per, nameEn){
  const { error } = await supabaseClient.from("prepared_meals").insert({
    id: prepId(), user_id: currentUser.id,
    name: String(name).slice(0, 120), name_en: nameEn ? String(nameEn).slice(0, 120) : null, source, portions_total: portions, portions_left: portions,
    calories: Math.max(0, Math.round(per.kcal || 0)),
    protein_g: Math.round((per.p || 0) * 10) / 10, carbs_g: Math.round((per.g || 0) * 10) / 10, fat_g: Math.round((per.l || 0) * 10) / 10,
    weight_g: per.w ? Math.round(per.w) : null,
    prepared_on: window.dayViewKey ? dayViewKey() : localISODate(), // Nutrition : jour affiché (day-view.js)
  });
  return error;
}

/* ---------------- Nutrition : liste « 🍱 Mes plats préparés » ---------------- */
let PREPARED = [];

async function loadPrepared(){
  const el = document.getElementById("prepared-list");
  if (!el) return;
  const { data } = await supabaseClient.from("prepared_meals").select("*")
    .eq("user_id", currentUser.id).gt("portions_left", 0).order("prepared_on", { ascending: true });
  PREPARED = data || [];
  renderPrepared();
}

function prepAgeDays(d){
  const a = new Date(d + "T12:00:00"), b = new Date(localISODate() + "T12:00:00");
  return Math.max(0, Math.round((b - a) / 86400000));
}

function renderPrepared(){
  const el = document.getElementById("prepared-list");
  if (!el) return;
  if (!PREPARED.length){
    el.innerHTML = `<div class="empty-state">${t("Tu cuisines pour plusieurs jours ? Enregistre ton plat et son nombre de portions : tu n'auras plus qu'à appuyer sur « Manger une portion ».")}</div>`;
    return;
  }
  el.innerHTML = PREPARED.map(p => {
    const age = prepAgeDays(p.prepared_on);
    const when = age === 0 ? t("préparé aujourd'hui") : age === 1 ? t("préparé hier") : t("préparé il y a {n} jours", { n: age });
    const left = +p.portions_left, total = +p.portions_total;
    const stock = t(left > 1 ? "{a} portions sur {b}" : "{a} portion sur {b}", { a: prepFmt(left), b: prepFmt(total) });
    const name = window.i18nLang === "en" && p.name_en ? p.name_en : p.name;
    const warn = age > 4 ? `<div class="prep-warn">${t("⏰ Plus de 4 jours au frigo : vérifie qu'il est encore bon avant de le manger.")}</div>`
      : age >= PREP_KEEP_DAYS ? `<div class="prep-warn soft">${t("⏰ À finir dans les prochains jours (ou à congeler).")}</div>` : "";
    return `<div class="recipe-row prep-row">
      <div class="recipe-icon">🍱</div>
      <div class="recipe-body">
        <div class="recipe-name" translate="no">${escHtml(name)}</div>
        <div class="recipe-meta">${stock} · ${when}</div>
        <div class="recipe-meta">${t("1 portion")}${p.weight_g ? " ≈ " + p.weight_g + " g" : ""} · ${formatEnergy(p.calories)} · ${Math.round(p.protein_g)}g P · ${Math.round(p.carbs_g)}g G · ${Math.round(p.fat_g)}g L</div>
        ${warn}
      </div>
      <div class="recipe-actions">
        <button type="button" class="prep-eat-btn" onclick="eatPrepared('${p.id}')">${t("Manger une portion")}</button>
        <button type="button" class="icon-btn danger" onclick="deletePrepared('${p.id}')" title="${t("Supprimer")}" aria-label="${t("Supprimer")}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
    </div>`;
  }).join("");
}

function prepMsg(text){
  const m = document.getElementById("prepared-msg");
  if (m) m.textContent = text || "";
}

// Mange une portion (ou ce qu'il reste s'il en reste moins d'une) : ligne dans meals au repas de l'heure, stock − 1
let prepBusy = false;
async function eatPrepared(id){
  const p = PREPARED.find(x => x.id === id);
  if (!p || prepBusy) return;
  prepBusy = true;
  const k = Math.min(1, +p.portions_left);
  const mealType = dayMealType(prepMealTypeNow()); // jour passé : repas choisi (day-view.js)
  const en = window.i18nLang === "en";
  const { error } = await supabaseClient.from("meals").insert(dayRow({
    user_id: currentUser.id,
    // comme « J'ai mangé ça » de la page Recettes : le nom affiché dans la langue choisie
    name: `${en && p.name_en ? p.name_en : p.name} (${prepFmt(k)} ${en ? "serving" : "part"})`,
    meal_type: mealType,
    calories: Math.round(p.calories * k),
    protein_g: Math.round(p.protein_g * k * 10) / 10, carbs_g: Math.round(p.carbs_g * k * 10) / 10, fat_g: Math.round(p.fat_g * k * 10) / 10,
    weight_g: p.weight_g ? Math.round(p.weight_g * k) : null,
  }));
  if (error){ prepBusy = false; appAlert(t("Erreur : {e}", { e: error.message })); return; }
  const left = Math.round((+p.portions_left - k) * 10) / 10;
  // Plat vide : on le supprime ; sinon on enregistre le nouveau stock
  const res = left <= 0
    ? await supabaseClient.from("prepared_meals").delete().eq("id", id)
    : await supabaseClient.from("prepared_meals").update({ portions_left: left }).eq("id", id);
  prepBusy = false;
  const label = t(PREP_MEAL_LABEL[mealType]);
  prepMsg(left <= 0 ? t("✓ Ajouté à ton {x}. Plat terminé !", { x: label })
    : t(left > 1 ? "✓ Ajouté à ton {x}. Il reste {n} portions." : "✓ Ajouté à ton {x}. Il reste {n} portion.", { x: label, n: prepFmt(left) }));
  if (res.error) appAlert(t("Erreur : {e}", { e: res.error.message }));
  await loadPrepared();
  if (typeof loadCalories === "function") loadCalories();
}

async function deletePrepared(id){
  if (!await appConfirm(t("Supprimer ce plat préparé ? Les portions déjà mangées restent dans ton journal."), { ok: t("Supprimer"), danger: true })) return;
  const { error } = await supabaseClient.from("prepared_meals").delete().eq("id", id);
  if (error){ appAlert(t("Erreur : {e}", { e: error.message })); return; }
  prepMsg("");
  await loadPrepared();
}

// Depuis « Mes repas » : un repas enregistré = une portion
async function prepareFromRepas(recipeId){
  const r = (typeof RECIPES !== "undefined" ? RECIPES : []).find(x => x.id === recipeId);
  if (!r) return;
  const n = await preparedAskPortions(4);
  if (!n) return;
  const w = r.items.reduce((a, i) => a + (+i.weight_g || 0), 0);
  const err = await preparedCreate(r.name, "repas", n, { kcal: r.totals.cal, p: r.totals.protein, g: r.totals.carbs, l: r.totals.fat, w }, r.name_en);
  if (err){ appAlert(t("Erreur : {e}", { e: err.message })); return; }
  prepMsg(t("✓ {n} portions ajoutées à tes plats préparés.", { n: prepFmt(n) }));
  await loadPrepared();
  document.getElementById("prepared-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---- Fenêtre « Préparer un plat » à partir d'aliments (poids crus de toute la préparation) ---- */
let prepItems = [];

function openPrepareModal(){
  prepItems = [];
  document.getElementById("prep-name").value = "";
  document.getElementById("prep-portions").value = "4";
  document.getElementById("prep-search").value = "";
  document.getElementById("prep-results").innerHTML = "";
  document.getElementById("prep-form-msg").textContent = "";
  renderPrepItems();
  document.getElementById("prep-overlay").classList.add("open");
}
function closePrepareModal(){ document.getElementById("prep-overlay").classList.remove("open"); }

function prepSearch(){
  const q = document.getElementById("prep-search").value;
  const res = (typeof searchFoods === "function" ? searchFoods(q) : []).slice(0, 8);
  document.getElementById("prep-results").innerHTML = res.map(f =>
    `<button type="button" class="prep-food btn-reset" onclick="prepAddFood('${f.id}')"><span translate="no">${escHtml(foodDisplayName(f))}</span><small>${formatEnergy(f.calories_per_100g)} / 100 g</small></button>`).join("");
}
function prepAddFood(id){
  const f = FOOD_LIBRARY.find(x => x.id === id);
  if (!f) return;
  prepItems.push({ f, grams: f.unit_g ? +f.unit_g : 100 });
  document.getElementById("prep-search").value = "";
  document.getElementById("prep-results").innerHTML = "";
  renderPrepItems();
}
function prepSetGrams(i, v){ prepItems[i].grams = Math.max(0, Math.min(20000, prepNum(v))); renderPrepTotal(); }
function prepRemove(i){ prepItems.splice(i, 1); renderPrepItems(); }
function renderPrepItems(){
  document.getElementById("prep-items").innerHTML = prepItems.length ? prepItems.map((it, i) => `
    <div class="prep-item">
      <span class="prep-item-name" translate="no">${escHtml(foodDisplayName(it.f))}</span>
      <input type="number" min="0" step="any" inputmode="decimal" value="${it.grams}" oninput="prepSetGrams(${i}, this.value)" aria-label="${t("Poids en grammes")}"><span>g</span>
      <button type="button" class="icon-btn danger" onclick="prepRemove(${i})" aria-label="${t("Retirer")}">✕</button>
    </div>`).join("")
    : `<div class="prep-hint">${t("Ajoute les aliments de toute la préparation, avec leur poids cru (ex. 500 g de riz, 800 g de poulet).")}</div>`;
  renderPrepTotal();
}
function prepTotals(){
  return prepItems.reduce((a, it) => {
    const r = it.grams / 100;
    return { kcal: a.kcal + it.f.calories_per_100g * r, p: a.p + it.f.protein_per_100g * r, g: a.g + it.f.carbs_per_100g * r, l: a.l + it.f.fat_per_100g * r, w: a.w + it.grams };
  }, { kcal: 0, p: 0, g: 0, l: 0, w: 0 });
}
function renderPrepTotal(){
  const n = Math.max(0.5, prepNum(document.getElementById("prep-portions").value) || 1);
  const tot = prepTotals();
  document.getElementById("prep-total").textContent = prepItems.length
    ? t("Par portion : {x}", { x: `${formatEnergy(Math.round(tot.kcal / n))} · ${Math.round(tot.p / n)}g P · ${Math.round(tot.g / n)}g G · ${Math.round(tot.l / n)}g L` })
    : "";
}
async function savePrepared(){
  const msg = document.getElementById("prep-form-msg");
  const name = document.getElementById("prep-name").value.trim();
  const n = Math.round(prepNum(document.getElementById("prep-portions").value) * 2) / 2;
  if (!name){ msg.textContent = t("Donne un nom à ton plat."); return; }
  if (!(n >= 1 && n <= 50)){ msg.textContent = t("Indique un nombre de portions entre 1 et 50."); return; }
  if (!prepItems.length || prepItems.every(it => !it.grams)){ msg.textContent = t("Ajoute au moins un aliment."); return; }
  const tot = prepTotals();
  const btn = document.getElementById("prep-save-btn");
  btn.disabled = true;
  const err = await preparedCreate(name, "aliments", n, { kcal: tot.kcal / n, p: tot.p / n, g: tot.g / n, l: tot.l / n, w: 0 }); // poids crus : ce n'est pas le poids dans l'assiette
  btn.disabled = false;
  if (err){ msg.textContent = t("Erreur : {e}", { e: err.message }); return; }
  closePrepareModal();
  prepMsg(t("✓ {n} portions ajoutées à tes plats préparés.", { n: prepFmt(n) }));
  await loadPrepared();
}
