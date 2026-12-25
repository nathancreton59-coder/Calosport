// Boissons et alcool (chantier 48, 19 déc. 2026)
// Chargé par calories.html (après prepared.js) : carte « 🥤 Boissons » dans Nutrition → Suivi.
// Un appui sur une boisson puis sur une taille ajoute UNE ligne dans « meals » au repas de l'heure
// (calories + glucides, sans aliment de la bibliothèque, weight_g = volume en ml ≈ g) : marche hors ligne
// comme l'⚡ Ajout rapide (file d'envoi d'offline.js). Pas de nouvelle table ni de migration.
// Le nom enregistré est en français, ex. « Bière (pinte 50 cl) » : il sert à reconnaître la boisson
// pour le bilan de la semaine (calories bues, nombre de verres d'alcool) et à la traduire à l'affichage.
// Valeurs moyennes pour 100 ml (tables Ciqual, arrondies) ; ton neutre, aucun conseil médical.

const DRINKS = [
  // kcal et glucides (g) pour 100 ml ; alc = boisson alcoolisée (comptée dans « verres d'alcool »)
  // Boissons avec caféine : teneurs dans caffeine.js (chantier 67)
  { id: "expresso", emoji: "☕", fr: "Expresso",          en: "Espresso",          kcal: 2,   carbs: 0,   alc: false, sizes: ["tasse6", "double12"] },
  { id: "cafe",    emoji: "☕", fr: "Café filtre",        en: "Filter coffee",     kcal: 2,   carbs: 0,   alc: false, sizes: ["tasse20", "mug30"] },
  { id: "deca",    emoji: "☕", fr: "Décaféiné",          en: "Decaf coffee",      kcal: 2,   carbs: 0,   alc: false, sizes: ["tasse6", "tasse20", "mug30"] },
  { id: "the",     emoji: "🍵", fr: "Thé",                en: "Tea",               kcal: 1,   carbs: 0.2, alc: false, sizes: ["tasse20", "mug30"] },
  { id: "cola",    emoji: "🥤", fr: "Cola",               en: "Cola",              kcal: 42,  carbs: 10.6, alc: false, sizes: ["verre25", "canette", "bouteille"] },
  { id: "cola0",   emoji: "🥤", fr: "Cola sans sucre",    en: "Sugar-free cola",   kcal: 1,   carbs: 0,   alc: false, sizes: ["verre25", "canette", "bouteille"] },
  { id: "biere",   emoji: "🍺", fr: "Bière",              en: "Beer",              kcal: 43,  carbs: 3.6, alc: true,  sizes: ["demi", "canette", "pinte"] },
  { id: "biere0",  emoji: "🍺", fr: "Bière sans alcool",  en: "Alcohol-free beer", kcal: 22,  carbs: 4.8, alc: false, sizes: ["demi", "canette", "pinte"] },
  { id: "vinr",    emoji: "🍷", fr: "Vin rouge",          en: "Red wine",          kcal: 70,  carbs: 0.6, alc: true,  sizes: ["verre", "grandverre"] },
  { id: "vinb",    emoji: "🥂", fr: "Vin blanc",          en: "White wine",        kcal: 70,  carbs: 1,   alc: true,  sizes: ["verre", "grandverre"] },
  { id: "rose",    emoji: "🍷", fr: "Vin rosé",           en: "Rosé wine",         kcal: 70,  carbs: 1.5, alc: true,  sizes: ["verre", "grandverre"] },
  { id: "champ",   emoji: "🍾", fr: "Champagne",          en: "Champagne",         kcal: 75,  carbs: 1.5, alc: true,  sizes: ["flute", "coupe"] },
  { id: "cidre",   emoji: "🍏", fr: "Cidre",              en: "Cider",             kcal: 38,  carbs: 3.8, alc: true,  sizes: ["bolee", "canette"] },
  { id: "cocktail", emoji: "🍹", fr: "Cocktail",          en: "Cocktail",          kcal: 85,  carbs: 9,   alc: true,  sizes: ["cocktail", "grandcocktail"] },
  { id: "cocktail0", emoji: "🍹", fr: "Cocktail sans alcool", en: "Alcohol-free cocktail", kcal: 50, carbs: 12, alc: false, sizes: ["cocktail", "grandcocktail"] },
  { id: "spirit",  emoji: "🥃", fr: "Spiritueux",         en: "Spirits",           kcal: 230, carbs: 0,   alc: true,  sizes: ["shot", "double"] },
  { id: "soda",    emoji: "🥤", fr: "Soda",               en: "Soda",              kcal: 42,  carbs: 10.6, alc: false, sizes: ["verre25", "canette", "bouteille"] },
  { id: "soda0",   emoji: "🥤", fr: "Soda zéro",          en: "Zero soda",         kcal: 1,   carbs: 0,   alc: false, sizes: ["verre25", "canette", "bouteille"] },
  { id: "jus",     emoji: "🧃", fr: "Jus de fruits",      en: "Fruit juice",       kcal: 45,  carbs: 10,  alc: false, sizes: ["verre20", "verre25"] },
  { id: "energy",  emoji: "⚡", fr: "Boisson énergisante", en: "Energy drink",     kcal: 45,  carbs: 11,  alc: false, sizes: ["canette25", "canette50"] },
];
const DRINK_SIZES = {
  tasse6:        { fr: "tasse 6 cl",          en: "cup 6 cl",             ml: 60 },
  double12:      { fr: "double 12 cl",        en: "double 12 cl",         ml: 120 },
  tasse20:       { fr: "tasse 20 cl",         en: "cup 20 cl",            ml: 200 },
  mug30:         { fr: "mug 30 cl",           en: "mug 30 cl",            ml: 300 },
  demi:          { fr: "demi 25 cl",          en: "half 25 cl",           ml: 250 },
  canette:       { fr: "canette 33 cl",       en: "can 33 cl",            ml: 330 },
  pinte:         { fr: "pinte 50 cl",         en: "pint 50 cl",           ml: 500 },
  verre:         { fr: "verre 12,5 cl",       en: "glass 12.5 cl",        ml: 125 },
  grandverre:    { fr: "grand verre 20 cl",   en: "large glass 20 cl",    ml: 200 },
  flute:         { fr: "flûte 10 cl",         en: "flute 10 cl",          ml: 100 },
  coupe:         { fr: "coupe 12,5 cl",       en: "coupe 12.5 cl",        ml: 125 },
  bolee:         { fr: "bolée 25 cl",         en: "bowl 25 cl",           ml: 250 },
  cocktail:      { fr: "verre 20 cl",         en: "glass 20 cl",          ml: 200 },
  grandcocktail: { fr: "grand verre 30 cl",   en: "large glass 30 cl",    ml: 300 },
  shot:          { fr: "4 cl",                en: "4 cl",                 ml: 40 },
  double:        { fr: "double 8 cl",         en: "double 8 cl",          ml: 80 },
  verre25:       { fr: "verre 25 cl",         en: "glass 25 cl",          ml: 250 },
  bouteille:     { fr: "bouteille 50 cl",     en: "bottle 50 cl",         ml: 500 },
  verre20:       { fr: "verre 20 cl",         en: "glass 20 cl",          ml: 200 },
  canette25:     { fr: "canette 25 cl",       en: "can 25 cl",            ml: 250 },
  canette50:     { fr: "canette 50 cl",       en: "can 50 cl",            ml: 500 },
};

// Nom enregistré (français) → { drink, size }
const DRINK_BY_NAME = {};
DRINKS.forEach(d => d.sizes.forEach(k => { DRINK_BY_NAME[`${d.fr} (${DRINK_SIZES[k].fr})`] = { drink: d, size: DRINK_SIZES[k] }; }));

const drinkEn = () => window.i18nLang === "en";
function drinkName(d){ return drinkEn() ? d.en : d.fr; }
function drinkSizeLabel(s){ return drinkEn() ? s.en : s.fr; }
function drinkValues(d, s){
  return { kcal: Math.round(d.kcal * s.ml / 100), carbs: Math.round(d.carbs * s.ml / 10) / 10 };
}

// Nom affiché d'une ligne de repas si c'est une boisson de cette liste (sinon null) ; utilisé par mealDisplayName
function drinkDisplayName(name){
  const m = DRINK_BY_NAME[name];
  if (!m || !drinkEn()) return m ? name : null;
  return `${m.drink.en} (${m.size.en})`;
}


let DRINK_OPEN = null; // id de la boisson dont les tailles sont affichées
let DRINKS_ALL = false; // liste entière demandée (« + N autres »)
const DRINKS_SHORT = 8; // boissons visibles d'abord ; les autres sont à un appui

function drinksCardHtml(){
  const shown = DRINKS_ALL ? DRINKS : DRINKS.slice(0, DRINKS_SHORT);
  const more = DRINKS_ALL ? "" : `<button type="button" class="drink-chip more" id="drinks-more" onclick="drinksShowAll()">${escHtml(t("+ {n} autres boissons", { n: DRINKS.length - DRINKS_SHORT }))}</button>`;
  const chips = shown.map(d =>
    `<button type="button" class="drink-chip${DRINK_OPEN === d.id ? " on" : ""}" data-drink="${d.id}" aria-expanded="${DRINK_OPEN === d.id}" onclick="drinkToggle('${d.id}')"><span aria-hidden="true">${d.emoji}</span> <span translate="no">${escHtml(drinkName(d))}</span></button>`).join("");
  let sizes = "";
  const d = DRINKS.find(x => x.id === DRINK_OPEN);
  if (d){
    sizes = `<div class="drink-sizes" role="group" aria-label="${escHtml(drinkName(d))}">` + d.sizes.map(k => {
      const s = DRINK_SIZES[k], v = drinkValues(d, s);
      return `<button type="button" class="drink-size" data-size="${k}" onclick="drinkAdd('${d.id}','${k}',this)"><span class="ds-lbl" translate="no">${escHtml(drinkSizeLabel(s))}</span><span class="ds-kcal">${formatEnergy(v.kcal)}</span></button>`;
    }).join("") + `</div>`;
  }
  return `<div class="drinks-chips">${chips}${more}</div>${sizes}`;
}

function drinksShowAll(){
  DRINKS_ALL = true;
  drinksRenderChips();
  const next = document.querySelectorAll("#drinks-body .drink-chip")[DRINKS_SHORT];
  if (next) next.focus({ preventScroll: true });
}

function drinksRenderChips(){
  const el = document.getElementById("drinks-body");
  if (el) el.innerHTML = drinksCardHtml();
}

function drinkToggle(id){
  DRINK_OPEN = DRINK_OPEN === id ? null : id;
  drinksRenderChips();
  const sz = document.querySelector(".drink-sizes");
  if (sz && sz.scrollIntoView) sz.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

async function drinkAdd(drinkId, sizeKey, btn){
  const d = DRINKS.find(x => x.id === drinkId), s = DRINK_SIZES[sizeKey];
  if (!d || !s || typeof currentUser === "undefined" || !currentUser) return;
  if (btn) btn.disabled = true;
  const v = drinkValues(d, s);
  const type = window.dayMealType ? dayMealType(mealTypeNow()) : mealTypeNow(); // jour passé : repas choisi (day-view.js)
  const { error } = await supabaseClient.from("meals").insert(dayRow({
    user_id: currentUser.id,
    food_library_id: null,
    weight_g: s.ml,
    name: `${d.fr} (${s.fr})`,
    meal_type: type,
    calories: v.kcal,
    protein_g: 0,
    carbs_g: v.carbs,
    fat_g: 0,
  }));
  if (btn) btn.disabled = false;
  const msg = document.getElementById("drinks-msg");
  if (error){ if (msg) msg.textContent = t("Erreur : {e}", { e: error.message }); return; }
  DRINK_OPEN = null;
  drinksRenderChips();
  if (msg) msg.textContent = t("Ajouté ✓ ({x})", { x: t(MEAL_TYPE_LABEL[type]) });
  if (typeof loadCalories === "function") await loadCalories();
}

// Lundi 0 h (heure locale) de la semaine du jour affiché
function drinksWeekStart(){
  const d = dayStart(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

// Bilan de la semaine (lundi → aujourd'hui) à partir des repas notés : uniquement les boissons de cette liste
function drinksWeekStats(meals){
  let kcal = 0, count = 0, alc = 0;
  (meals || []).forEach(m => {
    const hit = DRINK_BY_NAME[m.name];
    if (!hit) return;
    count++;
    kcal += Number(m.calories) || 0;
    if (hit.drink.alc) alc++;
  });
  return { kcal, count, alc };
}

async function drinksRender(){
  const box = document.getElementById("drinks-card");
  if (!box || typeof currentUser === "undefined" || !currentUser) return;
  if (window.appModeHas && !appModeHas("nutrition")) return;
  drinksRenderChips();
  const week = document.getElementById("drinks-week");
  if (!week) return;
  const day = dayViewKey(), from = drinksWeekStart(), to = new Date(from);
  to.setDate(to.getDate() + 7);
  let q = supabaseClient.from("meals").select("name, calories, logged_at")
    .eq("user_id", currentUser.id).gte("logged_at", from.toISOString());
  const other = to <= new Date();   // semaine déjà finie
  if (other) q = q.lt("logged_at", to.toISOString());
  const { data } = await q;
  if (day !== dayViewKey()) return; // on a changé de jour entre-temps
  const st = drinksWeekStats(data);
  if (other){
    week.textContent = st.count
      ? t(st.alc ? "Cette semaine-là : {n} boisson(s) notée(s), {x} bues, dont {a} verre(s) d'alcool." : "Cette semaine-là : {n} boisson(s) notée(s), {x} bues.", { n: st.count, x: formatEnergy(st.kcal), a: st.alc })
      : t("Aucune boisson notée cette semaine-là.");
    return;
  }
  week.textContent = st.count
    ? t(st.alc ? "Cette semaine : {n} boisson(s) notée(s), {x} bues, dont {a} verre(s) d'alcool." : "Cette semaine : {n} boisson(s) notée(s), {x} bues.", { n: st.count, x: formatEnergy(st.kcal), a: st.alc })
    : t("Aucune boisson notée cette semaine.");
}
