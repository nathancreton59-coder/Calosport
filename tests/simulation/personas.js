// Génère 1 000 profils d'utilisateurs simulés + leur historique de données (fausse base).
const ref = require("./ref.json");
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const between = (a, b) => a + rnd() * (b - a);
const int = (a, b) => Math.floor(between(a, b + 1));
const chance = (p) => rnd() < p;
// Identifiants uniques (un compteur) : le générateur pseudo-aléatoire ci-dessus produisait des doublons.
let uidN = 0;
const uuid = () => "00000000-0000-4000-8000-" + (++uidN).toString(16).padStart(12, "0");

const TYPES = [
  // nom, part, âge, poids, objectif, activité, nutrition?, sport?, séances/sem, jours d'historique
  { key: "debutant",           label: "Débutant complet",                  n: 170, age: [18, 45], bmi: [19, 30], goal: ["maintien", "seche", "prise_masse"], act: ["sedentaire", "leger"], food: 0.8, sport: 0.6, perWeek: [1, 3], days: [0, 20] },
  { key: "reprise",            label: "Reprise de forme après une pause",  n: 140, age: [25, 55], bmi: [22, 32], goal: ["seche", "maintien"], act: ["leger", "modere"], food: 0.7, sport: 0.8, perWeek: [2, 3], days: [3, 60] },
  { key: "perte_poids",        label: "Perte de poids (surpoids/obésité)", n: 140, age: [20, 65], bmi: [27, 45], goal: ["seche"], act: ["sedentaire", "leger"], food: 0.95, sport: 0.4, perWeek: [0, 3], days: [5, 120] },
  { key: "prise_masse",        label: "Prise de masse musculaire",         n: 100, age: [17, 35], bmi: [18, 24], goal: ["prise_masse"], act: ["modere", "eleve"], food: 0.9, sport: 0.95, perWeek: [3, 5], days: [10, 200] },
  { key: "sportif_confirme",   label: "Sportif de longue date",            n: 120, age: [22, 50], bmi: [21, 27], goal: ["maintien", "seche", "prise_masse"], act: ["eleve", "tres_eleve"], food: 0.6, sport: 1, perWeek: [4, 6], days: [60, 365] },
  { key: "endurance",          label: "Coureur / sport d'endurance",       n: 60,  age: [25, 55], bmi: [19, 24], goal: ["maintien", "seche"], act: ["eleve", "tres_eleve"], food: 0.5, sport: 1, perWeek: [3, 6], days: [30, 200] },
  { key: "ado",                label: "Adolescent (15-17 ans)",            n: 40,  age: [15, 17], bmi: [17, 25], goal: ["prise_masse", "seche", "maintien"], act: ["modere", "eleve"], food: 0.6, sport: 0.9, perWeek: [2, 5], days: [0, 40] },
  { key: "senior",             label: "Senior (60-82 ans)",                n: 60,  age: [60, 82], bmi: [22, 31], goal: ["maintien", "seche"], act: ["sedentaire", "leger"], food: 0.8, sport: 0.5, perWeek: [1, 3], days: [0, 90] },
  { key: "nutrition_seule",    label: "Suit seulement son alimentation",   n: 60,  age: [20, 60], bmi: [20, 35], goal: ["seche", "maintien"], act: ["sedentaire", "leger"], food: 1, sport: 0, perWeek: [0, 0], days: [5, 150] },
  { key: "sport_seul",         label: "Suit seulement ses séances",        n: 40,  age: [18, 45], bmi: [20, 27], goal: ["maintien"], act: ["modere", "eleve"], food: 0, sport: 1, perWeek: [3, 5], days: [10, 150] },
  { key: "intensif",           label: "Utilisateur très intensif (1 an de données)", n: 20, age: [22, 40], bmi: [21, 26], goal: ["prise_masse", "seche"], act: ["eleve"], food: 1, sport: 1, perWeek: [5, 6], days: [300, 365] },
  { key: "revenant",           label: "Revient après des semaines d'absence", n: 30, age: [20, 50], bmi: [21, 30], goal: ["maintien", "seche"], act: ["leger"], food: 0.7, sport: 0.6, perWeek: [1, 3], days: [40, 120], gap: true },
  { key: "extreme",            label: "Valeurs extrêmes (très petit/grand, très léger/lourd)", n: 20, age: [15, 95], bmi: [14, 60], goal: ["seche", "prise_masse", "maintien"], act: ["sedentaire", "tres_eleve"], food: 0.8, sport: 0.5, perWeek: [0, 7], days: [0, 30] },
  { key: "nouveau",            label: "Nouvel inscrit (inscription + profil)", n: 60, age: [16, 70], bmi: [18, 38], goal: ["seche", "maintien", "prise_masse"], act: ["sedentaire", "leger", "modere", "eleve"], food: 0.7, sport: 0.6, perWeek: [0, 0], days: [0, 0], fresh: true },
];
const DEVICES = [
  { key: "iPhone SE",            w: 375, h: 667, mobile: true, p: 0.14 },
  { key: "iPhone 14",            w: 390, h: 844, mobile: true, p: 0.24 },
  { key: "Pixel 7",              w: 412, h: 915, mobile: true, p: 0.18 },
  { key: "Galaxy S8 (petit)",    w: 360, h: 740, mobile: true, p: 0.10 },
  { key: "Galaxy Fold (plié)",   w: 280, h: 653, mobile: true, p: 0.03 },
  { key: "iPad",                 w: 820, h: 1180, mobile: true, p: 0.07 },
  { key: "PC portable",          w: 1366, h: 768, mobile: false, p: 0.15 },
  { key: "Grand écran",          w: 1920, h: 1080, mobile: false, p: 0.05 },
  { key: "Téléphone « version ordinateur »", w: 980, h: 2100, mobile: false, touch: true, screen: { width: 412, height: 915 }, p: 0.04 },
];
const pickDevice = () => { let r = rnd(), acc = 0; for (const d of DEVICES){ acc += d.p; if (r < acc) return d; } return DEVICES[1]; };
const FIRST = ["Léa", "Hugo", "Inès", "Lucas", "Chloé", "Nathan", "Manon", "Yanis", "Camille", "Mohamed", "Sarah", "Théo", "Emma", "Karim", "Julie", "Antoine", "Aïcha", "Jean-Pierre", "Marie-Thérèse", "Zoé"];
const WEIRD_NAMES = ["<b>Bob</b>", "Émilie-Anne de la Fontaine-Saint-Exupéry", "🏋️ Max", "O'Connor", "", "   ", "李雷", "Ñandú", "x".repeat(80)];
const MEAL_TYPES = ["Petit-déjeuner", "Déjeuner", "Dîner", "Collation"];
const commonFoods = ref.food;

function iso(daysAgo, h = 12, m = 0){ const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(h, m, 0, 0); return d.toISOString(); }
function dateStr(daysAgo){ const d = new Date(); d.setDate(d.getDate() - daysAgo); return d.toLocaleDateString("fr-CA"); }

function buildPersona(type, i){
  const age = int(type.age[0], type.age[1]);
  const sex = chance(0.5) ? "homme" : "femme";
  let height = sex === "homme" ? int(165, 192) : int(152, 178);
  if (type.key === "extreme") height = pick([125, 140, 205, 225]);
  if (age < 16) height -= 8;
  const bmi = between(type.bmi[0], type.bmi[1]);
  const weight = Math.round(bmi * (height / 100) ** 2 * 10) / 10;
  const goal = pick(type.goal);
  const act = pick(type.act);
  const device = pickDevice();
  const id = uuid();
  const weirdName = chance(0.05);
  const p = {
    idx: i, type: type.key, typeLabel: type.label, device, id,
    name: weirdName ? pick(WEIRD_NAMES) : pick(FIRST),
    sex, age, height, weight, goal, act, bmi: Math.round(bmi * 10) / 10,
    units: { weight: chance(0.1) ? "lb" : "kg", energy: chance(0.06) ? "kj" : "kcal", distance: chance(0.05) ? "mi" : "km" },
    theme: pick(["dark", "dark", "light", "auto"]),
    zoom: chance(0.05) ? 1.4 : 1,                      // texte agrandi (malvoyant)
    fresh: !!type.fresh, food: rnd() < type.food, sport: rnd() < type.sport,
    perWeek: int(type.perWeek[0], type.perWeek[1]), days: int(type.days[0], type.days[1]), gap: !!type.gap,
  };
  return p;
}

function plan(p){
  // reproduit computeNutritionPlan (nutrition-calc.js)
  const ACT = { sedentaire: 1.2, leger: 1.375, modere: 1.65, eleve: 1.725, tres_eleve: 1.9 };
  const s = p.sex === "homme" ? 5 : -161;
  const mb = 10 * p.weight + 6.25 * p.height - 5 * p.age + s;
  const tdee = mb * ACT[p.act];
  const adj = p.goal === "seche" ? 550 : p.goal === "prise_masse" ? 300 : 0;
  let cal = p.goal === "seche" ? tdee - adj : p.goal === "prise_masse" ? tdee + adj : tdee;
  cal = Math.max(1200, cal);
  const prot = 2.0 * p.weight, fat = 0.9 * p.weight;
  const carbs = Math.max(0, cal - prot * 4 - fat * 9) / 4;
  return { mb: Math.round(mb), tdee: Math.round(tdee), cal: Math.round(cal), prot: Math.round(prot), fat: Math.round(fat), carbs: Math.round(carbs) };
}

function buildDb(p){
  const pl = plan(p);
  const db = { __session: { id: p.id, email: `sim${p.idx}@exemple.test`, created_at: iso(p.days) } };
  db.food_library = ref.food.map(f => ({ ...f, user_id: null }));
  db.exercise_library = ref.ex.map(e => ({ ...e, user_id: null }));
  db.profiles = [{
    id: p.id, full_name: p.name, sex: p.sex, age: p.age, height_cm: p.height, weight_kg: p.weight,
    activity_level: p.act, goal: p.goal, goal_adjustment_kcal: p.goal === "seche" ? 550 : p.goal === "prise_masse" ? 300 : 0,
    protein_per_kg: 2.0, fat_per_kg: 0.9, calorie_goal: pl.cal, protein_goal_g: pl.prot, carbs_goal_g: pl.carbs, fat_goal_g: pl.fat,
    water_goal_ml: pick([1500, 2000, 2500, 3000, 3500]), weekly_workout_goal: Math.max(1, p.perWeek || 3), sleep_goal_hours: pick([7, 7.5, 8, 9]),
    weight_unit: p.units.weight, energy_unit: p.units.energy, distance_unit: p.units.distance, theme_preference: p.theme,
    onboarding_completed: !p.fresh, health_consent_at: p.fresh ? null : iso(p.days), terms_accepted_at: p.fresh ? null : iso(p.days),
    notifications_enabled: true, xp_total: p.days * int(5, 40), username: chance(0.4) ? `${String(p.name).replace(/[^a-z]/gi, "").toLowerCase() || "user"}${p.idx}` : null,
    target_weight_kg: chance(0.5) ? Math.round(p.weight * (p.goal === "seche" ? 0.9 : p.goal === "prise_masse" ? 1.06 : 1)) : null, created_at: iso(p.days),
  }];
  if (p.fresh){ delete db.__session; db.__pending = { id: p.id, email: `sim${p.idx}@exemple.test` }; db.profiles = []; return db; }
  const T = (k) => (db[k] = db[k] || []);
  const lib = ref.ex;
  let w = p.weight;
  for (let d = p.days; d >= 0; d--){
    if (p.gap && d > 3 && d < 40) continue;                    // absence de plusieurs semaines
    const active = d === 0 || chance(0.85);
    if (!active) continue;
    if (p.food){
      for (const mt of MEAL_TYPES){
        if (mt === "Collation" && chance(0.5)) continue;
        if (d === 0 && mt === "Dîner") continue;
        const items = int(1, p.type === "intensif" ? 5 : 3);
        for (let k = 0; k < items; k++){
          const f = pick(commonFoods); const g = pick([30, 50, 80, 100, 120, 150, 200, 250]);
          T("meals").push({ id: uuid(), user_id: p.id, name: f.name, meal_type: mt, food_library_id: f.id, weight_g: g,
            calories: Math.round(f.calories_per_100g * g / 100), protein_g: +(f.protein_per_100g * g / 100).toFixed(1), carbs_g: +(f.carbs_per_100g * g / 100).toFixed(1), fat_g: +(f.fat_per_100g * g / 100).toFixed(1),
            logged_at: iso(d, mt === "Petit-déjeuner" ? 8 : mt === "Déjeuner" ? 12 : mt === "Dîner" ? 20 : 16, int(0, 59)) });
        }
      }
      for (let k = 0; k < int(2, 8); k++) T("water_logs").push({ id: uuid(), user_id: p.id, amount_ml: pick([250, 250, 500, 330]), logged_at: iso(d, int(8, 21)) });
    }
    if (d % pick([1, 2, 3, 7]) === 0 && chance(0.6)){
      w += (p.goal === "seche" ? -0.08 : p.goal === "prise_masse" ? 0.04 : 0) * pick([1, 2, 3]) + between(-0.3, 0.3);
      T("weight_logs").push({ id: uuid(), user_id: p.id, weight_kg: Math.round(w * 10) / 10, logged_at: iso(d, 7, 30) });
    }
    if (chance(0.5)) T("sleep_logs").push({ id: uuid(), user_id: p.id, sleep_date: dateStr(d), bedtime: iso(d + 1, 23), wake_time: iso(d, 7), duration_min: int(300, 560), quality: int(1, 5), created_at: iso(d, 7) });
    if (p.sport && p.perWeek && chance(p.perWeek / 7)){
      const wid = uuid(); const done = d > 0 || chance(0.5);
      T("workouts").push({ id: wid, user_id: p.id, name: pick(["Push", "Pull", "Legs", "Full body", "Haut du corps", "Bas du corps", "Course", "Séance du " + dateStr(d)]), workout_type: pick(["musculation", "cardio", "musculation"]), duration_min: int(25, 95), calories_burned: int(150, 700), scheduled_at: iso(d, int(7, 20)), completed: done, created_at: iso(d, 6), is_deload: chance(0.05) });
      const nEx = int(3, 7);
      for (let e = 0; e < nEx; e++){
        const ex = pick(lib); const eid = uuid();
        T("exercises").push({ id: eid, workout_id: wid, name: ex.name, sets: 3, reps: 10, position: e, done, exercise_library_id: ex.id, rest_seconds: pick([60, 90, 120]), block_id: null, block_order: null });
        for (let s = 1; s <= int(2, 5); s++) T("workout_sets").push({ id: uuid(), exercise_id: eid, set_number: s, weight_kg: pick([0, 10, 20, 40, 60, 80, 100, 140]), reps: int(4, 15), completed: done, completed_at: done ? iso(d, 18) : null, is_warmup: s === 1 && chance(0.3), rpe: chance(0.4) ? int(6, 10) : null, no_rest_before: false });
      }
      if (done) T("xp_events").push({ id: uuid(), user_id: p.id, source: "workout", related_key: wid, amount: 50, created_at: iso(d, 19) });
    }
    if (chance(0.03)) T("body_measurements").push({ id: uuid(), user_id: p.id, measure_type: pick(["taille", "bras", "cuisse", "poitrine", "hanches"]), value: int(30, 110), measured_at: iso(d, 8) });
  }
  if (chance(0.3)) T("user_supplements").push({ id: uuid(), user_id: p.id, name: pick(["Créatine", "Whey", "Vitamine D", "Oméga 3"]), dosage: "5 g", times: ["08:00"], notes: null, active: true, created_at: iso(10) });
  if (chance(0.4)){
    db.__friends = [];
    for (let k = 0; k < int(1, 6); k++) db.__friends.push({ friendship_id: uuid(), friend_id: uuid(), username: "ami" + k, full_name: pick(FIRST), xp_total: int(0, 5000), status: chance(0.8) ? "accepted" : "pending", is_incoming_request: chance(0.5), created_at: iso(int(1, 60)), weekly_xp: int(0, 900) });
    db.__feed = db.__friends.filter(f => f.status === "accepted").map(f => ({ workout_id: uuid(), user_id: f.friend_id, username: f.username, full_name: f.full_name, scheduled_at: iso(int(0, 6)), duration_min: int(30, 90), calories_burned: int(200, 600), muscle_groups: "Pectoraux, Triceps", exercise_names: "Développé couché, Dips", volume_kg: int(1000, 12000), records_count: int(0, 2), reactions_count: int(0, 5), my_reaction: chance(0.3), comments_count: int(0, 3) }));
  }
  // défis entre amis (chantier 6) : une invitation, un défi en cours, un défi terminé
  const acc = (db.__friends || []).filter(f => f.status === "accepted");
  if (acc.length && chance(0.7)){
    const ds = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const mk = (title, metric, a, b, meStatus, mine) => ({ id: uuid(), creator_id: mine ? p.id : acc[0].friend_id, title, metric, start_date: ds(a), end_date: ds(b),
      parts: [{ user_id: p.id, status: meStatus }, ...acc.map((f, i) => ({ user_id: f.friend_id, status: i === 0 || chance(0.6) ? "accepted" : "invited" }))] });
    db.__challenges = [
      mk("Le plus de séances", "workouts", -3, 3, "accepted", true),
      mk(pick(["Défi eau 💧", "<b>Hydratation</b>", "é".repeat(60)]), "water_ml", 0, 13, "invited", false),
      mk("Défi de novembre", pick(["meal_days", "xp"]), -40, -10, "accepted", false)
    ];
  }
  return db;
}

// SCALE multiplie le nombre de profils de chaque type (1 = 1 060 profils, 10 = 10 600)
function all(){
  const scale = Number(process.env.SCALE || 1);
  const out = []; let i = 0;
  for (const t of TYPES) for (let k = 0; k < Math.round(t.n * scale); k++) out.push(buildPersona(t, i++));
  return out;
}
module.exports = { all, buildDb, plan, TYPES, DEVICES };
if (require.main === module){
  const ps = all(); console.log(ps.length, "profils");
  const c = {}; for (const p of ps) c[p.device.key] = (c[p.device.key] || 0) + 1; console.log(c);
}
