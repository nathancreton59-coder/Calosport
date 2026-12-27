// Calosport — plan de repas de la semaine et liste de courses (page Recettes, chantier 7, 15 déc. 2026).
// Données : table meal_plans (une ligne par utilisateur : plan jsonb + shopping jsonb), copie de secours dans localStorage.
// Utilise ALL(), perPortion(), openRecipe(), fmtTime() de recettes.html et NUTRI de recettes-data.js.

// Repas du plan : clé, libellé, part de l'objectif du jour, catégories de recettes possibles, parts min / max
const PLAN_SLOTS = [
  ["petit-dej", "🌅 Petit-déjeuner", 0.25, ["petit-dej"], 0.5, 2],
  ["dejeuner", "☀️ Déjeuner", 0.35, ["plat"], 0.5, 3],
  ["collation", "🍎 Collation", 0.10, ["collation", "dessert"], 0.5, 2],
  ["diner", "🌙 Dîner", 0.30, ["plat"], 0.5, 3],
];
const JOURS = window.i18nLang === "en" ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];

// Rayons du magasin (ordre d'affichage) et rayon de chaque ingrédient des recettes Calosport
const RAYONS = ["🥦 Fruits et légumes", "🥩 Viandes, poissons, œufs", "🧀 Crèmerie", "🍞 Pain et céréales", "🥫 Épicerie", "🥤 Boissons", "📝 Autres"];
const RAYON_OF = {};
[["🥦 Fruits et légumes", "banane fruits_rouges avocat oignon carotte patate_douce brocoli poivron salade tomate concombre courgette pomme_de_terre epinards pomme haricots_verts champignons aubergine potiron endive poireau chou_fleur chou petits_pois asperges betterave mangue orange citron kiwi poire peche fraises ananas ail dattes fenouil celeri_rave navet chou_bruxelles abricot melon pasteque cerises"],
 ["🥩 Viandes, poissons, œufs", "oeuf blanc_oeuf poulet boeuf_5 saumon cabillaud thon dinde jambon boeuf_braise crevettes truite porc_filet boeuf_steak agneau veau lieu_noir moules lardons"],
 ["🧀 Crèmerie", "lait skyr feta parmesan emmental mozzarella_light fromage_blanc yaourt_grec cottage tofu creme_legere houmous ricotta chevre beurre petit_suisse"],
 ["🍞 Pain et céréales", "avoine pain_complet tortilla pain_burger pain_mie_complet galette_riz pain_epices boudoirs pain_pita galette_sarrasin"],
 ["🥤 Boissons", "biere"],
].forEach(([r, keys]) => keys.split(" ").forEach(k => { RAYON_OF[k] = r; }));

// Noms affichés dans la liste (sinon : la clé sans « _ »)
const ING_NAME = {
  oeuf: "Œufs", blanc_oeuf: "Blancs d'œufs", beurre_cacahuete: "Beurre de cacahuète", epinards: "Épinards frais", huile: "Huile d'olive",
  fruits_rouges: "Fruits rouges", pain_complet: "Pain complet", lait: "Lait demi-écrémé", lait_coco_leger: "Lait de coco léger",
  tomates_concassees: "Tomates concassées", pates: "Pâtes", boeuf_5: "Bœuf haché 5 %", patate_douce: "Patates douces",
  haricots_rouges: "Haricots rouges", mais: "Maïs", pois_chiches: "Pois chiches", lentilles_corail: "Lentilles corail",
  pain_burger: "Pains à burger", sauce_soja: "Sauce soja", mozzarella_light: "Mozzarella light", pomme_de_terre: "Pommes de terre",
  chocolat_noir: "Chocolat noir", fromage_blanc: "Fromage blanc 0 %", chia: "Graines de chia", yaourt_grec: "Yaourt grec",
  noix: "Noix", galette_riz: "Galettes de riz", cottage: "Cottage cheese", haricots_verts: "Haricots verts", maizena: "Maïzena",
  potiron: "Potiron ou butternut", pain_mie_complet: "Pain de mie complet", endive: "Endives", boeuf_braise: "Bœuf à braiser",
  biere: "Bière brune", pain_epices: "Pain d'épices", boudoirs: "Biscuits boudoirs", cacao: "Cacao non sucré", whey: "Whey",
  creme_legere: "Crème légère", haricots_blancs: "Haricots blancs", banane: "Bananes", avocat: "Avocats", pomme: "Pommes",
  oignon: "Oignons", carotte: "Carottes", tomate: "Tomates", poivron: "Poivrons", courgette: "Courgettes", aubergine: "Aubergines",
  concombre: "Concombres", champignons: "Champignons", brocoli: "Brocolis", avoine: "Flocons d'avoine", riz: "Riz",
  crevettes: "Crevettes cuites décortiquées", truite: "Truite", maquereau: "Maquereau en boîte",
  sardine: "Sardines en boîte", porc_filet: "Filet mignon de porc", boeuf_steak: "Rumsteck",
  lentilles_vertes: "Lentilles vertes", poireau: "Poireaux", chou_fleur: "Chou-fleur", chou: "Chou blanc",
  petits_pois: "Petits pois surgelés", asperges: "Asperges vertes", betterave: "Betterave cuite", mangue: "Mangue",
  orange: "Oranges", citron: "Citrons", kiwi: "Kiwis", poire: "Poires", peche: "Pêches", fraises: "Fraises",
  ananas: "Ananas", ail: "Ail", boulgour: "Boulgour", vermicelles_riz: "Vermicelles de riz", farine: "Farine de blé",
  polenta: "Polenta", pain_pita: "Pains pita", gnocchis: "Gnocchis", ricotta: "Ricotta", chevre: "Bûche de chèvre",
  beurre: "Beurre doux", boisson_soja: "Boisson au soja nature", compote: "Compote de pommes sans sucre ajouté",
  dattes: "Dattes", raisins_secs: "Raisins secs", noisettes: "Noisettes", cajou: "Noix de cajou",
  tahini: "Tahini (purée de sésame)", moutarde: "Moutarde", coco_rape: "Noix de coco râpée",
  agneau: "Gigot d'agneau", veau: "Veau", lieu_noir: "Lieu noir", moules: "Moules cuites décortiquées",
  lardons: "Lardons nature", farine_sarrasin: "Farine de sarrasin", galette_sarrasin: "Galettes de sarrasin",
  riz_complet: "Riz complet", pates_completes: "Pâtes complètes", fenouil: "Fenouil", celeri_rave: "Céleri-rave",
  navet: "Navets", chou_bruxelles: "Choux de Bruxelles", olives: "Olives noires", abricot: "Abricots", melon: "Melon",
  pasteque: "Pastèque", cerises: "Cerises", pruneaux: "Pruneaux dénoyautés", graines_courge: "Graines de courge",
  petit_suisse: "Petits-suisses",
};
// Liquides (en ml) et poids moyen d'une pièce (pour afficher « ≈ 3 »)
const ING_ML = new Set(["lait", "boisson_soja", "lait_coco_leger", "biere", "sauce_soja"]);
const ING_PIECE = { oeuf: 55, banane: 120, avocat: 140, pomme: 150, oignon: 100, poivron: 150, courgette: 250, concombre: 300, aubergine: 250, tomate: 120, carotte: 100, patate_douce: 200, abricot: 40, petit_suisse: 60,
  poire: 150, orange: 150, kiwi: 75, peche: 130, citron: 60, poireau: 150, ail: 5 };
const SKIP_ING = new Set(["eau"]);   // on n'achète pas l'eau du robinet

let MP = { plan: null, shopping: [] };   // plan : { start, veg, days: [{ "petit-dej": { id, portions } , … }] }
let mpProfile = null, mpLoaded = false, mpSaveTimer = null;
const mpLocalKey = () => "calosport-courses-" + (currentUser ? currentUser.id : "x");

function ingName(key){ return ING_NAME[key] || (key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ")); }
// Nom affiché d'un article : le nom enregistré reste en français ; en anglais, ingrédient d'une recette Calosport traduit (recettes-data-en.js)
function shName(x){
  if (window.i18nLang === "en" && typeof ING_NAME_EN !== "undefined" && x.k && x.k.startsWith("n:")) return ING_NAME_EN[x.k.slice(2)] || x.n;
  return x.n;
}
const fmtNum = n => fmtDec(Math.round(n * 10) / 10);
function fmtQty(it){
  if (it.g == null) return "";
  const g = it.g;
  if (it.ml) return g >= 1000 ? `${fmtNum(g / 1000)} L` : `${Math.round(g / 10) * 10 || Math.round(g)} ml`;
  let s = g >= 1000 ? `${fmtNum(g / 1000)} kg` : `${g >= 50 ? Math.round(g / 10) * 10 : Math.round(g)} g`;
  if (it.pc) s = `≈ ${Math.max(1, Math.round(g / it.pc))} · ${s}`;
  return s;
}

// ---------- chargement / enregistrement ----------
async function loadMealPlan(){
  const [{ data, error }, prof] = await Promise.all([
    supabaseClient.from("meal_plans").select("plan, shopping").eq("user_id", currentUser.id).maybeSingle(),
    supabaseClient.from("profiles").select("calorie_goal, goal, diet_prefs").eq("id", currentUser.id).maybeSingle(),
  ]);
  mpProfile = prof && prof.data || {};
  if (prof && !prof.error && prof.data && typeof setDietPrefs === "function") setDietPrefs(prof.data.diet_prefs);
  let local = null;
  try { local = JSON.parse(localStorage.getItem(mpLocalKey()) || "null"); } catch (e) {}
  if (!error && data) MP = { plan: data.plan && data.plan.days ? data.plan : null, shopping: Array.isArray(data.shopping) ? data.shopping : [] };
  else if (local) MP = { plan: local.plan || null, shopping: Array.isArray(local.shopping) ? local.shopping : [] };
  mpLoaded = true;
  renderPlan(); renderShopping();
}
// Liste partagée (shopping-share.js, chantier 35) : chaque modification est aussi envoyée à la liste commune
function shopOp(op){ if (typeof shsOp === "function") shsOp(op); }
// Liste personnelle à enregistrer : un membre d'une liste partagée garde la sienne de côté, intacte
function ownShopping(){ return typeof shsOwnShopping === "function" ? shsOwnShopping() : MP.shopping; }
function saveMealPlan(){
  const shopping = ownShopping();
  try { localStorage.setItem(mpLocalKey(), JSON.stringify({ plan: MP.plan, shopping })); } catch (e) {}
  clearTimeout(mpSaveTimer);
  mpSaveTimer = setTimeout(async () => {
    const { error } = await supabaseClient.from("meal_plans").upsert(
      { user_id: currentUser.id, plan: MP.plan || {}, shopping, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    const el = document.getElementById("mp-save-msg");
    if (el) el.textContent = error ? "⚠️ Pas enregistré en ligne (gardé sur cet appareil)." : "";
  }, 700);
}

// ---------- plan de la semaine ----------
function goalTag(){ return mpProfile && mpProfile.goal === "seche" ? "seche" : mpProfile && mpProfile.goal === "prise_masse" ? "masse" : "maintien"; }
function dayGoal(){ return Math.max(1200, +(mpProfile && mpProfile.calorie_goal) || 2200); }

// Préférences du plan : allergies / régimes de Réglages (+ case « Végétarien » du plan)
function planDiet(veg){
  const d = typeof DIET_PREFS !== "undefined" ? DIET_PREFS : [];
  return veg && !d.includes("vegetarien") ? [...d, "vegetarien"] : d;
}
function candidates(slot, veg){
  const diet = planDiet(veg);
  return ALL().filter(r => slot[3].includes(r.cat) && (!diet.length || recipeFitsDiet(r, diet)) && perPortion(r).kcal > 0);
}
// Nombre de parts pour approcher la cible du repas (par demi-part)
function portionsFor(r, slot){
  const target = dayGoal() * slot[2];
  const k = perPortion(r).kcal || 1;
  return Math.min(slot[5], Math.max(slot[4], Math.round(target / k * 2) / 2));
}
// Choisit une recette : la moins utilisée de la semaine, de préférence adaptée à l'objectif, sans le même plat midi et soir
function pickRecipe(slot, used, avoid, veg){
  const list = candidates(slot, veg).filter(r => !avoid.includes(r.id));
  if (!list.length) return null;
  const tag = goalTag();
  const score = r => (used[r.id] || 0) * 3 - (r.tags.includes(tag) ? 1.5 : 0) - (r.own ? 1 : 0) + Math.random() * 2;
  return list.map(r => [score(r), r]).sort((a, b) => a[0] - b[0])[0][1];
}
function generatePlan(){
  const veg = !!document.getElementById("mp-veg")?.checked;
  const used = {}, days = [];
  for (let d = 0; d < 7; d++){
    const day = {}, taken = [];
    for (const slot of PLAN_SLOTS){
      const r = pickRecipe(slot, used, taken, veg);
      if (!r) continue;
      used[r.id] = (used[r.id] || 0) + 1; taken.push(r.id);
      day[slot[0]] = { id: r.id, portions: portionsFor(r, slot) };
    }
    days.push(day);
  }
  MP.plan = { start: localISODate(new Date()), veg, diet: planDiet(veg), days };
  saveMealPlan(); renderPlan();
}
async function newPlan(){
  if (plusLocked("plan")) return plusAsk("plan");
  if (MP.plan && !await appConfirm("Remplacer ton plan actuel par un nouveau plan de 7 jours ?", { ok: "Nouveau plan" })) return;
  generatePlan();
}
function changeMeal(d, key){
  const slot = PLAN_SLOTS.find(s => s[0] === key), day = MP.plan.days[d];
  const used = {};
  MP.plan.days.forEach(x => Object.values(x).forEach(m => { used[m.id] = (used[m.id] || 0) + 1; }));
  const avoid = Object.values(day).map(m => m.id);
  const r = pickRecipe(slot, used, avoid, MP.plan.veg) || pickRecipe(slot, used, day[key] ? [day[key].id] : [], MP.plan.veg);
  if (!r){ appAlert(planDiet(MP.plan.veg).length ? "Pas d'autre recette disponible pour ce repas avec tes préférences (allergies, régime)." : "Pas d'autre recette disponible pour ce repas."); return; }
  day[key] = { id: r.id, portions: portionsFor(r, slot) };
  saveMealPlan(); renderPlan();
}
function removeMeal(d, key){ delete MP.plan.days[d][key]; saveMealPlan(); renderPlan(); }

function renderPlan(){
  const el = document.getElementById("mp-days");
  if (!el) return;
  const head = document.getElementById("mp-head");
  if (!mpLoaded){ el.innerHTML = `<div class="empty-state">Chargement…</div>`; return; }
  const diet = planDiet(MP.plan && MP.plan.veg);
  // Version gratuite (plus.js) : un plan déjà créé reste lisible, sans les outils ; la liste de courses reste gratuite
  const locked = plusLocked("plan");
  document.getElementById("tab-plan").classList.toggle("mp-locked", locked);
  if (locked){
    head.innerHTML = plusLockHtml("plan");
    if (!MP.plan){ el.innerHTML = ""; return; }
  }
  const vb = document.getElementById("mp-veg");
  if (vb && typeof DIET_PREFS !== "undefined" && DIET_PREFS.includes("vegetarien")){ vb.checked = true; vb.disabled = true; }
  if (!locked) head.innerHTML = `Objectif : <b>${formatEnergy(dayGoal())}</b> par jour · réparti 25 % petit-déj, 35 % déjeuner, 10 % collation, 30 % dîner.`
    + (diet.length ? `<div class="mp-diet">🛡️ ${t("Recettes choisies selon tes préférences : {x}.", { x: dietPrefsText(diet) })} <a href="settings.html#diet">${t("Modifier")}</a></div>` : "");
  if (!MP.plan){
    el.innerHTML = `<div class="empty-state">Pas encore de plan. Appuie sur « ✨ Créer mon plan de la semaine » : Calosport choisit des recettes adaptées à ton objectif, avec le bon nombre de parts.</div>`;
    document.getElementById("mp-shop-btn").hidden = true;
    return;
  }
  document.getElementById("mp-shop-btn").hidden = false;
  const vegBox = document.getElementById("mp-veg"); if (vegBox && !vegBox.disabled) vegBox.checked = !!MP.plan.veg;
  const start = new Date(MP.plan.start + "T12:00:00");
  const recipes = ALL();
  el.innerHTML = MP.plan.days.map((day, d) => {
    const date = new Date(start); date.setDate(start.getDate() + d);
    let total = 0;
    const rows = PLAN_SLOTS.map(slot => {
      const m = day[slot[0]];
      const r = m && recipes.find(x => x.id === m.id);
      if (!r) return `<div class="mp-meal empty"><span class="mp-slot">${slot[1]}</span>
        <button type="button" class="mp-mini" onclick="changeMeal(${d}, '${slot[0]}')">+ Ajouter</button></div>`;
      const kcal = Math.round(perPortion(r).kcal * m.portions);
      total += kcal;
      // Plan créé avant de choisir ses préférences : on signale le repas qui ne les respecte pas
      const bad = diet.length && !r.own && !recipeFitsDiet(r, diet) ? `<em class="mp-bad">⚠️ ${t("Contient : {x}", { x: allergenText(r, diet) })}</em>` : "";
      return `<div class="mp-meal"><span class="mp-slot">${slot[1]}</span>
        <button type="button" class="mp-recipe btn-reset" onclick="openRecipe('${escHtml(r.id)}', ${+m.portions || 1})"><span aria-hidden="true">${r.emoji}</span> ${escHtml(r.nom)}
          <small>${fmtDec(m.portions)} part${m.portions > 1 ? "s" : ""} · ${formatEnergy(kcal)}</small>${bad}</button>
        <span class="mp-actions"><button type="button" class="mp-mini" onclick="changeMeal(${d}, '${slot[0]}')" aria-label="Changer ce repas">🔄 Changer</button>
        <button type="button" class="mp-mini" onclick="removeMeal(${d}, '${slot[0]}')" aria-label="Retirer ce repas">✕</button></span></div>`;
    }).join("");
    const pct = Math.round(total / dayGoal() * 100);
    return `<div class="mp-day"><div class="mp-day-head"><b>${JOURS[date.getDay()]} ${date.getDate()}</b>
      <span class="${pct < 85 || pct > 115 ? "warn" : ""}">${formatEnergy(total)} · ${pct} %</span></div>${rows}</div>`;
  }).join("");
}

// ---------- liste de courses ----------
// Ajoute les ingrédients d'une recette (pour « parts » parts) dans la liste, en additionnant les quantités
function addRecipeToList(r, parts){
  const f = parts / (r.parts || 1);
  if (r.own){
    (r.items || []).forEach(i => mergeItem({ k: "f:" + norm(i.name), n: i.name, g: (+i.weight_g || 0) * f, r: "📝 Autres" }));
  } else {
    r.ing.forEach(([key, g]) => {
      if (!key || SKIP_ING.has(key)) return;
      mergeItem({ k: "n:" + key, n: ingName(key), g: g * f, r: RAYON_OF[key] || "🥫 Épicerie", ml: ING_ML.has(key) || undefined, pc: ING_PIECE[key] });
    });
  }
}
function mergeItem(it){
  const cur = MP.shopping.find(x => x.k === it.k && !x.m);
  if (cur){ cur.g = (cur.g || 0) + it.g; cur.c = false; }
  else MP.shopping.push({ ...it, c: false });
  shopOp({ op: "merge", item: { ...it, c: false } });
}
async function planToShopping(){
  if (!MP.plan) return;
  const auto = MP.shopping.filter(x => !x.m);
  if (auto.length && !await appConfirm("Remplacer les ingrédients de ta liste par ceux du plan de la semaine ? Les articles ajoutés à la main sont gardés.", { ok: "Remplacer" })) return;
  MP.shopping = MP.shopping.filter(x => x.m);
  shopOp({ op: "replace_auto", items: [] });
  const recipes = ALL();
  MP.plan.days.forEach(day => Object.values(day).forEach(m => { const r = recipes.find(x => x.id === m.id); if (r) addRecipeToList(r, m.portions); }));
  saveMealPlan(); renderShopping();
  showTab("courses");
}
function addRecipeToShopping(){
  const r = rpCurrent();   // quantités pour le nombre de personnes choisi (recipe-portions.js)
  if (!r) return;
  addRecipeToList(r, r.parts || 1);
  saveMealPlan(); renderShopping();
  const msg = document.getElementById("rec-msg");
  if (msg) msg.textContent = `✓ Ingrédients ajoutés à ta liste de courses (pour ${r.parts} part${r.parts > 1 ? "s" : ""}).`;
}
function addManualItem(){
  const inp = document.getElementById("sh-new");
  const name = inp.value.trim().slice(0, 80);
  if (!name) return;
  const it = { k: "m:" + Date.now() + Math.random().toString(36).slice(2, 6), n: name, g: null, r: "📝 Autres", m: true, c: false };
  MP.shopping.push(it);
  shopOp({ op: "set", item: it });
  inp.value = "";
  saveMealPlan(); renderShopping();
}
function toggleItem(i){ const it = MP.shopping[i]; if (!it) return; it.c = !it.c; shopOp({ op: "check", k: it.k, c: it.c }); saveMealPlan(); renderShopping(); }
function removeItem(i){ const it = MP.shopping[i]; if (!it) return; MP.shopping.splice(i, 1); shopOp({ op: "remove", k: it.k }); saveMealPlan(); renderShopping(); }
function removeChecked(){ MP.shopping = MP.shopping.filter(x => !x.c); shopOp({ op: "remove_checked" }); saveMealPlan(); renderShopping(); }
async function clearShopping(){
  if (!await appConfirm("Vider toute la liste de courses ?", { ok: "Vider", danger: true })) return;
  MP.shopping = []; shopOp({ op: "clear" }); saveMealPlan(); renderShopping();
}

function shoppingText(){
  const lines = [t("🛒 Ma liste de courses (Calosport)")];
  RAYONS.forEach(r => {
    const its = MP.shopping.filter(x => x.r === r && !x.c);
    if (!its.length) return;
    lines.push("", t(r));
    its.forEach(x => lines.push(`- ${shName(x)}${x.g != null ? " : " + fmtQty(x) : ""}`));
  });
  return lines.join("\n");
}
async function shareShopping(){
  const text = shoppingText();
  if (navigator.share){ try { await navigator.share({ title: t("Liste de courses"), text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(text); appAlert("Liste copiée : colle-la dans un message ou une note."); }
  catch (e) { appAlert(text); }
}

function renderShopping(){
  const el = document.getElementById("sh-list");
  if (!el) return;
  const tabCount = document.getElementById("tab-courses-count");
  const left = MP.shopping.filter(x => !x.c).length;
  if (tabCount) tabCount.textContent = left ? ` (${left})` : "";
  if (typeof shsRender === "function") shsRender();
  document.getElementById("sh-tools").hidden = !MP.shopping.length;
  // Prix notés sur cet appareil et total estimé (shopping-prices.js, chantier 69)
  const prices = typeof spLoad === "function" ? spLoad() : null;
  if (prices) spRenderTotal(prices);
  if (!mpLoaded){ el.innerHTML = `<div class="empty-state">Chargement…</div>`; return; }
  if (!MP.shopping.length){
    el.innerHTML = `<div class="empty-state">${plusLocked("plan") ? "Ta liste est vide. Ajoute un article, ou ouvre une recette et appuie sur « 🛒 Ajouter à ma liste de courses »." : "Ta liste est vide. Crée ton plan de la semaine puis « 🛒 Faire ma liste de courses », ou ouvre une recette et appuie sur « 🛒 Ajouter à ma liste »."}</div>`;
    return;
  }
  el.innerHTML = RAYONS.map(r => {
    const its = MP.shopping.map((x, i) => [x, i]).filter(([x]) => x.r === r);
    if (!its.length) return "";
    its.sort((a, b) => (a[0].c - b[0].c) || shName(a[0]).localeCompare(shName(b[0]), window.i18nLang === "en" ? "en" : "fr"));
    return `<div class="sh-rayon">${r}</div>` + its.map(([x, i]) => `<div class="sh-item${x.c ? " done" : ""}">
        <label class="sh-check"><input type="checkbox" ${x.c ? "checked" : ""} onchange="toggleItem(${i})">
          <span class="sh-name">${escHtml(shName(x))}</span><span class="sh-qty">${fmtQty(x)}</span></label>
        ${prices ? spButtonHtml(x, i, prices) : ""}
        <button type="button" class="sh-remove btn-reset" onclick="removeItem(${i})" aria-label="Retirer ${escHtml(shName(x))}">✕</button></div>`).join("");
  }).join("");
}

// ---------- onglets de la page ----------
function showTab(t){
  ["recettes", "frigo", "plan", "courses"].forEach(k => {
    document.getElementById("tab-" + k).hidden = k !== t;
    document.getElementById("tabbtn-" + k).setAttribute("aria-selected", String(k === t));
  });
  try { history.replaceState(null, "", t === "recettes" ? "recettes.html" : "recettes.html?tab=" + t); } catch (e) {}
  if (t === "courses" && typeof shsRefresh === "function") shsRefresh();
}
