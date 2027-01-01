// ---------- « Il te manque des protéines » (chantier 12) ----------
// Carte affichée le soir sur l'accueil et dans Nutrition quand les protéines du jour sont nettement
// sous l'objectif : « Il te manque X g de protéines » + 2-3 idées, ajoutées en un appui au repas de l'heure.
// Les idées changent chaque jour (et avec « Autres idées ») : au plus 2 aliments riches en protéines notés ces
// 30 derniers jours + des aliments communs pas encore mangés, jamais deux de la même famille si possible.
// La notification « protein » de send-reminders suit les mêmes règles (sans chiffre dans le texte).
// Utilisation : proteinGapRender(élément, { user, onAdded, force, fold })   fold : idées repliées (accueil, page-tabs.js)

const PROTEIN_GAP_MIN_G = 20;        // écart minimum pour parler de « manque »
const PROTEIN_GAP_SHARE = 0.8;       // moins de 80 % de l'objectif
const PROTEIN_GAP_HOUR = 19;         // heure d'affichage par défaut (comme le rappel intelligent)
// Aliments communs proposés : nom exact → famille, puis régimes / allergies (profiles.diet_prefs) qui l'excluent.
// L'ordre compte : les familles alternent pour varier d'un jour à l'autre.
const PROTEIN_GAP_COMMON = {
  "Skyr nature": ["laitage", "lactose"],
  "Thon au naturel égoutté": ["poisson", "poisson vegetarien"],
  "Blanc de poulet cuit": ["volaille", "vegetarien"],
  "Œuf dur": ["oeuf", "oeuf"],
  "Tofu": ["vegetal", ""],
  "Steak de bœuf grillé": ["viande", "vegetarien"],
  "Crevettes cuites": ["poisson", "poisson vegetarien"],
  "Cottage cheese": ["laitage", "lactose"],
  "Dinde (blanc) cuite": ["volaille", "vegetarien"],
  "Edamame": ["vegetal", ""],
  "Filet mignon de porc cuit": ["viande", "porc vegetarien"],
  "Shaker protéiné (whey + eau)": ["poudre", "lactose"],
  "Saumon fumé": ["poisson", "poisson vegetarien"],
  "Fromage blanc 0%": ["laitage", "lactose"],
  "Aiguillettes de poulet cuites": ["volaille", "vegetarien"],
  "Seitan": ["vegetal", "gluten"],
  "Rôti de bœuf": ["viande", "vegetarien"],
  "Cabillaud cuit": ["poisson", "poisson vegetarien"],
  "Yaourt grec nature": ["laitage", "lactose"],
  "Jambon de dinde": ["volaille", "vegetarien"],
  "Tempeh": ["vegetal", ""],
  "Veau (escalope) cuit": ["viande", "vegetarien"],
  "Sardines à l'huile": ["poisson", "poisson vegetarien"],
  "Jambon blanc": ["viande", "porc vegetarien"],
  "Steak végétal (soja)": ["vegetal", "gluten oeuf"],
  "Truite cuite": ["poisson", "poisson vegetarien"],
};
// Famille d'un aliment de la personne, reconnue au nom (à défaut : l'aliment est sa propre famille)
const PROTEIN_GAP_FAMILIES = [
  ["poudre", /whey|isolat|cas[eé]ine|shaker|gainer/i],
  ["laitage", /skyr|yaourt|yogh?urt|fromage|cottage|petit.suisse|lait\b|mozzarella|parmesan|edam\b|mimolette/i],
  ["vegetal", /tofu|tempeh|seitan|edamame|soja|v[eé]g[eé]tal|lentille/i],
  ["poisson", /thon|saumon|cabillaud|colin|merlu|lieu|sardine|maquereau|truite|crevette|moules|poisson|dorade|sole\b|bar cuit|surimi|jacques/i],
  ["volaille", /poulet|dinde|volaille|canard|chicken/i],
  ["viande", /b(œ|oe)uf|steak|veau|porc|jambon|agneau|hach[eé]|bacon|entrec[oô]te|lapin/i],
  ["oeuf", /(œ|oe)uf|omelette/i],
  ["poudre", /prot[eé]in|protein/i],
];
const PROTEIN_GAP_EXCLUDE = /(sauce|bouillon|ketchup|mayo|moutarde|vinaigrette|pesto|huile|beurre|condiment|épice|epice)/i;

function proteinGapToday(){ return localISODate(new Date()); }
function proteinGapHiddenKey(uid){ return `calosport-protein-hide-${uid}`; }

// Heure à partir de laquelle la carte s'affiche : celle du rappel « protein » s'il est réglé à une heure précise
function proteinGapStartHour(profile){
  const s = profile && profile.notif_settings;
  if (s && s.mode === "custom" && s.hours && Number.isFinite(Number(s.hours.protein)) && s.hours.protein != null) return Number(s.hours.protein);
  return PROTEIN_GAP_HOUR;
}

// Riche en protéines : au moins 8 g / 100 g et au moins 30 % des calories venant des protéines
function proteinGapRich(f){
  const p = Number(f.protein_per_100g) || 0, k = Number(f.calories_per_100g) || 0;
  return p >= 8 && k > 0 && p * 4 >= 0.3 * k && !PROTEIN_GAP_EXCLUDE.test(f.name || "");
}

// Portion proposée : de quoi couvrir l'écart (au plus ~35 g de protéines par idée), en unités si l'aliment en a
function proteinGapPortion(f, gap){
  const perG = (Number(f.protein_per_100g) || 0) / 100;
  const kcalG = (Number(f.calories_per_100g) || 0) / 100;
  const needG = Math.min(gap, 35) / perG;
  const unitG = Number(f.unit_g) || 0;
  // laitages légers / poudres / viandes et poissons, et au plus ~350 kcal par idée
  const maxG = Math.floor(Math.min(kcalG < 0.8 ? 300 : perG > 0.6 ? 60 : 180, kcalG > 0 ? 350 / kcalG : 300) / 10) * 10;
  if (unitG > 0){
    const maxUnits = Math.max(1, Math.min(4, Math.floor(maxG / unitG)));
    const n = Math.min(maxUnits, Math.max(1, Math.round(needG / unitG)));
    return { grams: n * unitG, units: n, unitLabel: f.unit_label };
  }
  const grams = Math.min(maxG, Math.max(50, Math.round(needG / 10) * 10));
  return { grams, units: 0 };
}

async function proteinGapRender(el, opts = {}){
  try { await proteinGapRenderInner(el, opts); } catch (e) { console.warn("protein-gap", e); }
}
async function proteinGapRenderInner(el, opts){
  if (!el) return;
  const user = opts.user;
  el.innerHTML = "";
  if (!user) return;
  try {
    if (localStorage.getItem(proteinGapHiddenKey(user.id)) === proteinGapToday() && !opts.force) return;
  } catch (e) {}

  // opts.profile : lecture du profil déjà lancée par l'accueil
  const { data: profile } = await (opts.profile || supabaseClient.from("profiles")
    .select("protein_goal_g, notif_settings, diet_prefs").eq("id", user.id).single());
  const goal = Number(profile && profile.protein_goal_g) || 0;
  if (!goal) return;
  if (!opts.force && new Date().getHours() < proteinGapStartHour(profile)) return;

  const { data: todayMeals } = await supabaseClient.from("meals").select("protein_g")
    .eq("user_id", user.id)
    .gte("logged_at", startOfToday().toISOString())
    .lte("logged_at", endOfToday().toISOString());
  if (!todayMeals || !todayMeals.length) return;           // rien noté aujourd'hui : on ne devine pas
  const eaten = todayMeals.reduce((s, m) => s + (Number(m.protein_g) || 0), 0);
  const gap = Math.round(goal - eaten);
  if (gap < PROTEIN_GAP_MIN_G || eaten >= goal * PROTEIN_GAP_SHARE) return;

  const sets = await proteinGapSets(user.id, profile.diet_prefs || []);
  if (!sets.length) return;
  window._proteinGapOpts = opts;

  const fold = opts.fold ? `<details class="pg-more fold" data-keep="accueil-proteines"${pageFoldOpen("accueil-proteines") ? " open" : ""}><summary><div>${t("Quelques idées pour finir la journée")}</div></summary>` : "";
  el.innerHTML = `<div class="protein-gap">
    <div class="pg-head">
      <div class="pg-title">${t("Il te manque {n} g de protéines", { n: gap })}</div>
      <button type="button" class="pg-close btn-reset" onclick="proteinGapHide()" aria-label="${t("Masquer pour aujourd'hui")}">✕</button>
    </div>
    ${fold || `<div class="pg-sub">${t("Quelques idées pour finir la journée :")}</div>`}
    <div class="pg-list"></div>
    ${sets.length > 1 ? `<button type="button" class="pg-other btn-reset" onclick="proteinGapOther(this)">${t("🔄 Autres idées")}</button>` : ""}${fold && "</details>"}
  </div>`;
  el._pgUser = user;
  el._pgSets = sets;
  el._pgGap = gap;
  proteinGapShow(el);
}

// Numéro de la série d'idées affichée : le jour + le nombre d'appuis sur « Autres idées » (gardé sur l'appareil)
function proteinGapMoreKey(uid){ return `calosport-protein-more-${uid}`; }
function proteinGapMore(uid){ try { return Number(localStorage.getItem(proteinGapMoreKey(uid))) || 0; } catch (e) { return 0; } }
function proteinGapDayNumber(){ const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }

// Dessine les idées du moment dans la carte
function proteinGapShow(el){
  const sets = el._pgSets, gap = el._pgGap;
  const ideas = sets[(proteinGapDayNumber() + proteinGapMore(el._pgUser.id) + (el._pgExtra || 0)) % sets.length].map(f => {
    const p = proteinGapPortion(f, gap);
    return { food: f, ...p,
      protein: (Number(f.protein_per_100g) || 0) * p.grams / 100,
      kcal: (Number(f.calories_per_100g) || 0) * p.grams / 100 };
  });
  window._proteinGapIdeas = ideas;
  const name = (f) => window.libName ? libName(f) : f.name;
  const amount = (it) => it.units
    ? `${it.units} × ${escHtml(window.unitEn ? unitEn(it.unitLabel) : it.unitLabel)}`
    : `${it.grams} g`;
  el.querySelector(".pg-list").innerHTML = ideas.map((it, i) => `<div class="pg-item">
      <div class="pg-item-body">
        <div class="pg-item-name" translate="no">${escHtml(name(it.food))}</div>
        <div class="pg-item-meta">${amount(it)} · +${Math.round(it.protein)} g ${t("prot.")} · ${Math.round(it.kcal)} kcal</div>
      </div>
      <button type="button" class="pg-add" onclick="proteinGapAdd(${i}, this)">${t("+ Ajouter")}</button>
    </div>`).join("");
}

function proteinGapOther(btn){
  const el = btn.closest(".protein-gap").parentElement;
  const n = proteinGapMore(el._pgUser.id) + 1;
  try { localStorage.setItem(proteinGapMoreKey(el._pgUser.id), String(n)); }
  catch (e) { el._pgExtra = (el._pgExtra || 0) + 1; } // stockage refusé : on avance seulement à l'écran
  proteinGapShow(el);
}

function proteinGapFamily(f){
  if (f.user_id == null && PROTEIN_GAP_COMMON[f.name]) return PROTEIN_GAP_COMMON[f.name][0];
  const hit = PROTEIN_GAP_FAMILIES.find(([, re]) => re.test(f.name || ""));
  return hit ? hit[0] : "id:" + f.id;
}

// Aliments de la personne (own, du plus noté au moins noté) et aliments communs → 28 séries de 3 idées,
// une par jour. Deux séries qui se suivent n'ont aucune idée en commun, sauf s'il y a trop peu d'aliments.
function proteinGapBuild(own, common, n = 28){
  const fam = proteinGapFamily;
  // mes aliments, par paires de familles différentes
  const left = own.slice(), pairs = [];
  while (left.length){
    const a = left.shift();
    const j = left.findIndex(f => fam(f) !== fam(a));
    pairs.push(j < 0 ? [a] : [a, left.splice(j, 1)[0]]);
  }
  // une seule paire : elle reviendrait tous les jours, on alterne avec un jour d'aliments communs
  if (pairs.length < 2 && common.length >= 3) pairs.push([]);
  if (!pairs.length) return [];
  const sets = [];
  let queue = common.slice(), last = [];
  for (let k = 0; k < n; k++){
    const set = pairs[k % pairs.length].slice();
    for (const strict of [true, false]){       // d'abord des familles différentes, sinon ce qui reste
      while (set.length < 3){
        const fits = f => !set.includes(f) && !last.includes(f) && (!strict || !set.some(s => fam(s) === fam(f)));
        let j = queue.findIndex(fits);
        if (j < 0){                             // file épuisée : on repart pour un tour
          const again = common.filter(f => !queue.includes(f));
          j = again.findIndex(fits);
          if (j < 0) break;
          queue = queue.concat(again); j = queue.indexOf(again[j]);
        }
        set.push(queue.splice(j, 1)[0]);
      }
    }
    if (!set.length) break;
    sets.push(set); last = set;
  }
  return sets;
}

async function proteinGapSets(userId, diet){
  // de minuit il y a 30 jours à minuit ce matin : mêmes idées toute la journée, et copie utilisable hors ligne
  const since = new Date(startOfToday().getTime() - 30 * 24 * 3600 * 1000).toISOString();
  const { data: history } = await supabaseClient.from("meals").select("food_library_id")
    .eq("user_id", userId).not("food_library_id", "is", null).gte("logged_at", since)
    .lt("logged_at", startOfToday().toISOString()).limit(1000);
  const freq = {};
  (history || []).forEach(m => { freq[m.food_library_id] = (freq[m.food_library_id] || 0) + 1; });
  const ids = Object.keys(freq).sort((a, b) => freq[b] - freq[a] || (a < b ? -1 : 1));
  const [mine, shared] = await Promise.all([
    ids.length ? supabaseClient.from("food_library").select("*").in("id", ids.slice(0, 300)) : { data: [] },
    supabaseClient.from("food_library").select("*").is("user_id", null).in("name", Object.keys(PROTEIN_GAP_COMMON)),
  ]);
  const own = (mine.data || []).filter(proteinGapRich).sort((a, b) => ids.indexOf(String(a.id)) - ids.indexOf(String(b.id))).slice(0, 12);
  const powder = own.some(f => proteinGapFamily(f) === "poudre"); // a déjà sa whey : pas le shaker générique
  const order = Object.keys(PROTEIN_GAP_COMMON);
  const common = (shared.data || []).filter(f => !freq[f.id] && proteinGapRich(f)
      && !PROTEIN_GAP_COMMON[f.name][1].split(" ").some(x => x && diet.includes(x))
      && !(powder && proteinGapFamily(f) === "poudre"))
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  return proteinGapBuild(own, common);
}

async function proteinGapAdd(i, btn){
  const it = (window._proteinGapIdeas || [])[i];
  if (!it) return;
  const user = await requireAuth();
  if (!user) return;
  btn.disabled = true;
  const f = it.food, r = it.grams / 100;
  const { error } = await supabaseClient.from("meals").insert({
    user_id: user.id,
    food_library_id: f.id,
    name: f.name,
    weight_g: it.grams,
    meal_type: mealTypeNow(),
    calories: Math.round((Number(f.calories_per_100g) || 0) * r),
    protein_g: Math.round((Number(f.protein_per_100g) || 0) * r * 10) / 10,
    carbs_g: Math.round((Number(f.carbs_per_100g) || 0) * r * 10) / 10,
    fat_g: Math.round((Number(f.fat_per_100g) || 0) * r * 10) / 10,
  });
  if (error){ btn.disabled = false; appAlert(t("Erreur : {e}", { e: error.message })); return; }
  btn.textContent = t("Ajouté ✓");
  const opts = window._proteinGapOpts || {};
  if (typeof opts.onAdded === "function") await opts.onAdded();
}

function proteinGapHide(){
  const el = document.querySelector(".protein-gap");
  const host = el && el.parentElement;
  if (host && host._pgUser){
    try { localStorage.setItem(proteinGapHiddenKey(host._pgUser.id), proteinGapToday()); } catch (e) {}
  }
  if (el) el.remove();
}
