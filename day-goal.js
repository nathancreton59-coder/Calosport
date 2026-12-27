// Calories selon le jour (chantier 23) : option de la page Objectifs (`profiles.calorie_cycling`, désactivée par défaut).
// Jour de séance = au moins une séance prévue ou faite ce jour-là (`workouts.scheduled_at`, heure locale).
// Objectif plus haut les jours de séance, plus bas les jours de repos, même moyenne sur la semaine si l'on fait
// le nombre de séances visé (`profiles.weekly_workout_goal`). Protéines et lipides fixes : seuls les glucides bougent.
// Réservé à Calosport+ (plus.js) : sans lui, le réglage est gardé en base mais l'objectif habituel s'applique tous les jours.

// Écarts selon le nombre n de séances par semaine : +10 % au plus les jours de séance, −10 % au plus les jours de repos,
// avec n × hausse = (7 − n) × baisse (ex. 3 séances : +10 % / −7,5 % ; 5 séances : +4 % / −10 %). 0 ou ≥ 7 séances : rien.
function calorieCyclingPct(n){
  n = Math.round(Number(n) || 0);
  if (n < 1 || n > 6) return null;
  const up = Math.min(0.10, 0.10 * (7 - n) / n);
  return { up, down: n * up / (7 - n) };
}

const DAY_GOAL_FLOOR = { femme: 1200, homme: 1500 };

// Objectif d'un jour. isTraining : true = jour de séance, false = repos. Renvoie { kcal, protein, carbs, fat, type }
// où type vaut "seance", "repos" ou null (option coupée : objectif habituel).
function dayGoalFor(profile, isTraining){
  const p = profile || {};
  const base = {
    kcal: p.calorie_goal ?? 2400, protein: p.protein_goal_g ?? 120,
    carbs: p.carbs_goal_g ?? 160, fat: p.fat_goal_g ?? 70, type: null, base: p.calorie_goal ?? 2400
  };
  const pct = p.calorie_cycling && !plusLocked("daycal") ? calorieCyclingPct(p.weekly_workout_goal || 4) : null;
  if (!pct || !p.calorie_goal) return base;
  let kcal = Math.round(base.kcal * (isTraining ? 1 + pct.up : 1 - pct.down) / 10) * 10;
  const floor = DAY_GOAL_FLOOR[p.sex] || DAY_GOAL_FLOOR.femme;
  if (!isTraining && base.kcal >= floor) kcal = Math.max(floor, kcal);
  const carbs = Math.max(0, Math.round(base.carbs + (kcal - base.kcal) / 4));
  return { ...base, kcal, carbs, type: isTraining ? "seance" : "repos" };
}

// Dates (AAAA-MM-JJ, heure locale) des jours avec une séance, à partir de lignes `workouts` ({ scheduled_at }).
function trainingDaySet(workouts){
  const s = new Set();
  (workouts || []).forEach(w => { if (w && w.scheduled_at) s.add(localISODate(new Date(w.scheduled_at))); });
  return s;
}

// Objectif du jour `date` (Date ou AAAA-MM-JJ, aujourd'hui par défaut) : va chercher les séances de ce jour si l'option est active.
async function loadDayGoal(profile, date){
  if (!profile || !profile.calorie_cycling || plusLocked("daycal")) return dayGoalFor(profile, false);
  const d = date ? (date instanceof Date ? new Date(date) : new Date(date + "T00:00:00")) : new Date();
  d.setHours(0, 0, 0, 0);
  const e = new Date(d); e.setDate(e.getDate() + 1);
  let training = false;
  try {
    const { data } = await supabaseClient.from("workouts").select("scheduled_at").eq("user_id", profile.id || currentUser.id)
      .gte("scheduled_at", d.toISOString()).lt("scheduled_at", e.toISOString()).limit(5);
    training = (data || []).length > 0;
  } catch (err){ /* sans réseau ni copie : jour de repos */ }
  return dayGoalFor(profile, training);
}

// Petite étiquette à afficher à côté de l'objectif (texte vide si l'option est coupée).
function dayGoalTag(g){
  if (!g || !g.type) return "";
  return g.type === "seance" ? t("🏋️ Jour de séance") : t("😴 Jour de repos");
}
