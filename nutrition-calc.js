// Calcul des besoins nutritionnels — formule de Mifflin-St Jeor
// Partagé entre onboarding.html et objectifs.html (et vérifié par tests/simulation/calc.js)

const ACTIVITY_FACTORS = {
  sedentaire: 1.2,
  leger: 1.375,
  modere: 1.55,
  eleve: 1.725,
  tres_eleve: 1.9,
};

// Exemple affiché sous le choix du niveau (inscription, page Objectifs)
const ACTIVITY_HELP = {
  sedentaire: "Exemple : tu restes assis presque toute la journée et tu ne fais pas de sport.",
  leger: "Exemple : une ou deux séances de danse, de yoga ou de course par semaine. Ou pas de sport, mais beaucoup de marche chaque jour.",
  modere: "Exemple : trois à cinq vraies séances par semaine, avec un travail ou des études plutôt assis.",
  eleve: "Exemple : du sport presque tous les jours, mais un travail ou des études plutôt assis.",
  tres_eleve: "Exemple : du sport tous les jours, et en plus un métier physique (chantier, manutention, service en salle).",
};
function showActivityHelp(){
  const box = document.getElementById("activity-help"), sel = document.getElementById("activity-level");
  if (!box || !sel) return;
  const txt = ACTIVITY_HELP[sel.value] || "";
  if (box.dataset.k === sel.value) return;
  box.dataset.k = sel.value;
  box.innerHTML = "";
  [txt, "Tes pas sont compris dans ce niveau. Tu hésites entre deux ? Prends le plus bas."].forEach(x => { const d = document.createElement("div"); d.textContent = x; box.appendChild(d); });
}

// Sèche : déficit entre 15 et 20 % de la dépense du jour, jamais plus de 700 kcal.
// (Un déficit fixe de 550 kcal représentait jusqu'à 40 % des besoins d'un petit gabarit.)
const SECHE_PCT_MIN = 0.15, SECHE_PCT_MAX = 0.20, SECHE_MAX_KCAL = 700;
const SECHE_DEFAULT = 550; // valeur de départ du curseur avant que la dépense soit connue

// Prise de masse : surplus selon l'intensité choisie. Avant 18 ans, seulement « propre ».
const PDM_RANGES = {
  propre:    { min: 150, max: 250, default: 200, label: "Prise de muscle douce" },
  classique: { min: 250, max: 350, default: 300, label: "Prise de muscle normale" },
  agressive: { min: 350, max: 500, default: 400, label: "Prise de muscle rapide" },
};

// Garde-fous
const CALORIE_FLOOR = { femme: 1200, homme: 1500 };
const CARBS_MIN_G = 100;          // plancher de glucides par jour
const PROTEIN_MAX_PER_KG = 2.2;   // plafond de protéines (g par kg de poids de référence)
const FAT_MIN_PER_KG = 0.6;       // on peut descendre les lipides jusque-là pour garder des glucides
const PROTEIN_MIN_PER_KG = 1.6;   // puis les protéines jusque-là
const BMI_REF_MAX = 25;           // au-delà, protéines et lipides sont calculés sur un poids « sain »
const CALORIE_UNUSUAL = 4500;     // au-delà, on demande de vérifier taille et poids

const round10 = (x) => Math.round(x / 10) * 10;

// Bornes du curseur de sèche pour une dépense donnée (kcal/jour)
function secheRange(tdee){
  const max = Math.min(SECHE_MAX_KCAL, round10(tdee * SECHE_PCT_MAX));
  const min = Math.min(max, round10(tdee * SECHE_PCT_MIN));
  return { min, max, default: max };
}

// Ce que le profil n'autorise pas (moins de 18 ans, maigreur)
function goalRestrictions({ age, weight, height }){
  const bmi = weight && height ? weight / Math.pow(height / 100, 2) : null;
  const minor = age != null && age < 18;
  const underweight = bmi != null && bmi < 18.5;
  let secheBlocked = null;
  if (minor) secheBlocked = "Avant 18 ans, on ne propose pas de perte de poids : ton corps grandit encore. Garder ton poids ou prendre un peu de muscle est plus adapté.";
  else if (underweight) secheBlocked = "Ton poids est déjà bas pour ta taille : une perte de poids n'est pas conseillée. Si tu veux perdre du poids, parles-en d'abord à un médecin.";
  return { bmi, minor, underweight, secheBlocked, massIntensities: minor ? ["propre"] : Object.keys(PDM_RANGES) };
}

function computeNutritionPlan({ sex, weight, height, age, activityLevel, goal, goalAdjustment, proteinPerKg, fatPerKg, targetWeight }){
  const s = sex === "homme" ? 5 : -161;
  const mb = 10 * weight + 6.25 * height - 5 * age + s;
  const factor = ACTIVITY_FACTORS[activityLevel] || 1.2;
  const tdee = mb * factor;
  const rules = goalRestrictions({ age, weight, height });
  const warnings = [];

  // Objectif réellement appliqué
  let effectiveGoal = goal;
  if (goal === "seche" && rules.secheBlocked){ effectiveGoal = "maintien"; warnings.push(rules.secheBlocked); }

  let adjustment = 0;
  if (effectiveGoal === "seche"){
    const r = secheRange(tdee);
    adjustment = Math.min(r.max, Math.max(r.min, goalAdjustment || r.default));
  } else if (effectiveGoal === "prise_masse"){
    const maxSurplus = rules.minor ? PDM_RANGES.propre.max : PDM_RANGES.agressive.max;
    adjustment = Math.min(maxSurplus, Math.max(PDM_RANGES.propre.min, goalAdjustment || PDM_RANGES.classique.default));
    if (rules.minor && (goalAdjustment || 0) > maxSurplus) warnings.push(`Avant 18 ans, le surplus est limité à ${maxSurplus} kcal par jour (rythme doux).`);
  }

  let calorieGoal = tdee;
  if (effectiveGoal === "seche") calorieGoal = tdee - adjustment;
  else if (effectiveGoal === "prise_masse") calorieGoal = tdee + adjustment;
  const floor = CALORIE_FLOOR[sex] || CALORIE_FLOOR.femme;
  if (calorieGoal < floor){
    calorieGoal = floor;
    if (effectiveGoal === "seche") warnings.push(`Ton objectif est remonté à ${floor} kcal, le minimum conseillé : en dessous, les besoins de base ne sont plus couverts.`);
  }
  if (calorieGoal > CALORIE_UNUSUAL) warnings.push("Objectif inhabituellement élevé : vérifie ta taille, ton poids et ton niveau d'activité.");

  // Poids de référence pour protéines et lipides : poids visé s'il est renseigné,
  // jamais au-delà du poids correspondant à un IMC de 25 (sinon protéines et lipides
  // explosent chez les personnes en surpoids et il ne reste plus rien pour les glucides).
  const hM = height / 100;
  let refWeight = targetWeight > 30 && targetWeight < 300 ? targetWeight : weight;
  refWeight = Math.min(refWeight, BMI_REF_MAX * hM * hM);

  let pPerKg = Math.min(proteinPerKg || 2.0, PROTEIN_MAX_PER_KG);
  let fPerKg = fatPerKg || 0.9;
  const carbsLeft = () => (calorieGoal - pPerKg * refWeight * 4 - fPerKg * refWeight * 9) / 4;
  // Garder au moins 100 g de glucides : baisser d'abord les lipides, puis les protéines
  if (carbsLeft() < CARBS_MIN_G && fPerKg > FAT_MIN_PER_KG){
    const missingKcal = (CARBS_MIN_G - carbsLeft()) * 4;
    fPerKg = Math.max(FAT_MIN_PER_KG, fPerKg - missingKcal / 9 / refWeight);
  }
  if (carbsLeft() < CARBS_MIN_G && pPerKg > PROTEIN_MIN_PER_KG){
    const missingKcal = (CARBS_MIN_G - carbsLeft()) * 4;
    pPerKg = Math.max(PROTEIN_MIN_PER_KG, pPerKg - missingKcal / 4 / refWeight);
  }

  const proteinG = pPerKg * refWeight;
  const fatG = fPerKg * refWeight;
  const carbsG = Math.max(0, carbsLeft());

  return {
    mb: Math.round(mb),
    tdee: Math.round(tdee),
    calorieGoal: Math.round(calorieGoal),
    proteinG: Math.round(proteinG),
    fatG: Math.round(fatG),
    carbsG: Math.round(carbsG),
    goal: effectiveGoal,
    adjustment: Math.round(adjustment),
    refWeight: Math.round(refWeight * 10) / 10,
    bmi: rules.bmi ? Math.round(rules.bmi * 10) / 10 : null,
    age,
    minor: rules.minor,
    secheBlocked: rules.secheBlocked,
    warnings,
  };
}

// Écrit (ou retire) la raison d'un choix grisé juste après l'élément « after ». Rend vrai si elle est affichée.
function goalWhy(id, after, text, control){
  let el = document.getElementById(id);
  if (!el){
    if (!text) return false;
    el = document.createElement("div");
    el.id = id; el.className = "goal-why"; el.setAttribute("role", "status");
    after.after(el);
  }
  if (el.dataset.fr !== text) el.textContent = text;
  el.dataset.fr = text;                                    // texte français (l'affichage peut être traduit)
  el.hidden = !text;
  if (text) control.setAttribute("aria-describedby", id); else control.removeAttribute("aria-describedby");
  return !!text;
}

// Met à jour le formulaire (inscription, page Objectifs) après un calcul :
// bornes du curseur de sèche, choix interdits, messages d'alerte.
// toDisplay / unit : conversion kcal → unité d'énergie affichée (kcal ou kJ).
function syncGoalControls(plan, toDisplay = (x) => x, unit = "kcal"){
  if (typeof document === "undefined" || !plan) return;
  const $ = (id) => document.getElementById(id);
  const fmt = (k) => Math.round(toDisplay(k)).toLocaleString("fr-FR");

  // Curseur de sèche : 15 à 20 % de la dépense
  const r = secheRange(plan.tdee);
  const range = $("seche-range");
  if (range){
    range.min = r.min; range.max = r.max;
    if (plan.goal === "seche") range.value = plan.adjustment;
    if ($("seche-val")) $("seche-val").textContent = fmt(plan.goal === "seche" ? plan.adjustment : parseInt(range.value));
  }
  if ($("seche-hint")) $("seche-hint").textContent = `Recommandé : 15 à 20 % de ta dépense, soit ${fmt(r.min)} à ${fmt(r.max)} ${unit}/jour. Au-delà, risque de perte de muscle.`;

  // Sèche impossible (moins de 18 ans, maigreur) : le choix est grisé et la raison est écrite juste en dessous.
  // Pas de raison affichée sur une saisie en cours (« 2 » avant « 24 »).
  const pill = $("pill-seche");
  const typing = plan.age < 10 || (plan.bmi != null && plan.bmi < 10);
  let whyShown = false;
  if (pill){
    pill.classList.toggle("disabled", !!plan.secheBlocked);
    whyShown = goalWhy("seche-why", pill.closest(".choice") || pill.parentElement, plan.secheBlocked && !typing ? plan.secheBlocked : "", pill);
    // Le choix affiché est toujours l'objectif appliqué (maintien si la perte de poids est refusée)
    for (const [id, g] of [["pill-seche", "seche"], ["pill-maintien", "maintien"], ["pill-masse", "prise_masse"]]){
      const b = $(id);
      if (!b) continue;
      b.classList.toggle("active", plan.goal === g);
      b.setAttribute("aria-pressed", String(plan.goal === g));
    }
  }
  if ($("seche-field")) $("seche-field").style.display = plan.goal === "seche" ? "block" : "none";

  // Prise de masse : seulement « propre » avant 18 ans
  const sel = $("masse-intensity");
  if (sel){
    for (const o of sel.options) o.disabled = plan.minor && o.value !== "propre";
    goalWhy("masse-why", sel.closest(".field"), plan.minor && !typing ? "Avant 18 ans, seul le rythme doux est proposé : ton corps grandit encore." : "", sel);
    if (plan.minor && sel.value !== "propre"){
      sel.value = "propre";
      const pr = PDM_RANGES.propre, m = $("masse-range");
      if (m){ m.min = pr.min; m.max = pr.max; m.value = Math.min(pr.max, Math.max(pr.min, plan.adjustment || pr.default)); }
      if ($("masse-val") && m) $("masse-val").textContent = fmt(parseInt(m.value));
    }
  }

  // Messages
  let box = $("plan-warnings");
  if (!box && $("prev-fat")){
    box = document.createElement("div");
    box.id = "plan-warnings"; box.className = "plan-warnings"; box.setAttribute("role", "status");
    $("prev-fat").closest(".macro-line").after(box);
  }
  if (box){
    box.innerHTML = "";
    const list = plan.warnings.filter(w => !(whyShown && w === plan.secheBlocked)); // déjà écrit sous le choix grisé
    for (const w of list){ const d = document.createElement("div"); d.textContent = w; box.appendChild(d); }
    box.style.display = list.length ? "block" : "none";
  }
}
