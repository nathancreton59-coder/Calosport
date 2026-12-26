// ---------- « Il te manque des protéines » (chantier 12) ----------
// Carte affichée le soir sur l'accueil et dans Nutrition quand les protéines du jour sont nettement
// sous l'objectif : « Il te manque X g de protéines » + 2-3 idées (aliments riches en protéines mangés
// souvent ces 30 derniers jours, sinon aliments communs), ajoutées en un appui au repas de l'heure.
// La notification « protein » de send-reminders suit les mêmes règles (sans chiffre dans le texte).
// Utilisation : proteinGapRender(élément, { user, onAdded, force, fold })   fold : idées repliées (accueil, page-tabs.js)

const PROTEIN_GAP_MIN_G = 20;        // écart minimum pour parler de « manque »
const PROTEIN_GAP_SHARE = 0.8;       // moins de 80 % de l'objectif
const PROTEIN_GAP_HOUR = 19;         // heure d'affichage par défaut (comme le rappel intelligent)
// Aliments communs proposés si la personne n'a pas assez d'aliments riches en protéines à elle
const PROTEIN_GAP_COMMON = ["Skyr nature", "Fromage blanc 0%", "Thon au naturel égoutté", "Blanc de poulet cuit",
  "Jambon de dinde", "Shaker protéiné (whey + eau)"];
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
    .select("protein_goal_g, notif_settings").eq("id", user.id).single());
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

  const ideas = await proteinGapIdeas(user.id, gap);
  if (!ideas.length) return;
  window._proteinGapIdeas = ideas;
  window._proteinGapOpts = opts;

  const name = (f) => window.libName ? libName(f) : f.name;
  const amount = (it) => it.units
    ? `${it.units} × ${escHtml(window.unitEn ? unitEn(it.unitLabel) : it.unitLabel)}`
    : `${it.grams} g`;
  const fold = opts.fold ? `<details class="pg-more fold" data-keep="accueil-proteines"${pageFoldOpen("accueil-proteines") ? " open" : ""}><summary><div>${t("Quelques idées pour finir la journée")}</div></summary>` : "";
  el.innerHTML = `<div class="protein-gap">
    <div class="pg-head">
      <div class="pg-title">${t("Il te manque {n} g de protéines", { n: gap })}</div>
      <button type="button" class="pg-close btn-reset" onclick="proteinGapHide()" aria-label="${t("Masquer pour aujourd'hui")}">✕</button>
    </div>
    ${fold || `<div class="pg-sub">${t("Quelques idées pour finir la journée :")}</div>`}
    <div class="pg-list">${ideas.map((it, i) => `<div class="pg-item">
      <div class="pg-item-body">
        <div class="pg-item-name" translate="no">${escHtml(name(it.food))}</div>
        <div class="pg-item-meta">${amount(it)} · +${Math.round(it.protein)} g ${t("prot.")} · ${Math.round(it.kcal)} kcal</div>
      </div>
      <button type="button" class="pg-add" onclick="proteinGapAdd(${i}, this)">${t("+ Ajouter")}</button>
    </div>`).join("")}</div>${fold && "</details>"}
  </div>`;
  el._pgUser = user;
}

async function proteinGapIdeas(userId, gap){
  // à partir de minuit (pas de l'heure exacte) : même requête toute la journée, donc gardée en copie pour le hors ligne
  const since = new Date(startOfToday().getTime() - 30 * 24 * 3600 * 1000).toISOString();
  const { data: history } = await supabaseClient.from("meals").select("food_library_id")
    .eq("user_id", userId).not("food_library_id", "is", null).gte("logged_at", since).limit(1000);
  const freq = {};
  (history || []).forEach(m => { freq[m.food_library_id] = (freq[m.food_library_id] || 0) + 1; });
  const ids = Object.keys(freq);
  let foods = [];
  if (ids.length){
    const { data } = await supabaseClient.from("food_library").select("*").in("id", ids.slice(0, 300));
    foods = (data || []).filter(proteinGapRich).sort((a, b) => freq[b.id] - freq[a.id]);
  }
  foods = foods.slice(0, 3);
  if (foods.length < 3){
    const { data } = await supabaseClient.from("food_library").select("*").is("user_id", null).in("name", PROTEIN_GAP_COMMON);
    const have = new Set(foods.map(f => f.id));
    const common = (data || []).filter(f => !have.has(f.id) && proteinGapRich(f))
      .sort((a, b) => PROTEIN_GAP_COMMON.indexOf(a.name) - PROTEIN_GAP_COMMON.indexOf(b.name));
    foods = foods.concat(common).slice(0, 3);
  }
  return foods.map(f => {
    const p = proteinGapPortion(f, gap);
    return { food: f, ...p,
      protein: (Number(f.protein_per_100g) || 0) * p.grams / 100,
      kcal: (Number(f.calories_per_100g) || 0) * p.grams / 100 };
  });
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
