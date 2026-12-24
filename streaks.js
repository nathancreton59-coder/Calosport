// Séries (chantier 4) : jours d'affilée avec au moins un repas noté, semaines d'affilée
// avec au moins une séance terminée. Chargé par l'accueil (index) et Progression.
// Aucune table en plus : calculé depuis meals / workouts ; les paliers donnent de l'XP
// (xp_events, source « meal_streak_N » / « week_streak_N », clé = début de la série :
// la contrainte unique empêche de gagner deux fois le même palier pour la même série).

const MEAL_STREAK_STEPS = [
  { n: 3, xp: 10 }, { n: 7, xp: 25 }, { n: 14, xp: 40 }, { n: 30, xp: 80 },
  { n: 60, xp: 120 }, { n: 100, xp: 200 }, { n: 200, xp: 300 }, { n: 365, xp: 500 },
];
const WEEK_STREAK_STEPS = [
  { n: 2, xp: 20 }, { n: 4, xp: 40 }, { n: 8, xp: 70 }, { n: 12, xp: 100 }, { n: 26, xp: 200 }, { n: 52, xp: 400 },
];

// Lundi (AAAA-MM-JJ, heure locale) de la semaine d'une date
function streakWeekKey(d){
  d = new Date(d); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return localISODate(d);
}

// Lit une colonne de date par paquets de 1 000 (limite de Supabase), du plus récent au plus ancien
async function streakFetchDates(table, col, userId, extra){
  const out = [];
  for (let page = 0; page < 5; page++){
    let q = supabaseClient.from(table).select(col).eq("user_id", userId);
    if (extra) q = extra(q);
    const { data, error } = await q.order(col, { ascending: false }).range(page * 1000, page * 1000 + 999);
    if (error || !data) break;
    data.forEach(r => { if (r[col]) out.push(r[col]); });
    if (data.length < 1000) break;
  }
  return out;
}

// Série en cours et meilleure série pour un ensemble de clés (jours ou semaines).
// La période en cours compte si elle est faite ; sinon la série court encore depuis la précédente.
// Mode pause (pause.js) : une période en pause sans activité ne casse pas la série et ne compte pas
// (isPaused(clé) → true) ; une période en pause avec activité compte normalement.
function streakRun(keys, currentKey, prevKey, isPaused){
  const prevActive = k => {
    let p = prevKey(k), guard = 0;
    while (isPaused && !keys.has(p) && isPaused(p) && guard++ < 400) p = prevKey(p);
    return p;
  };
  let cur = 0, start = null;
  let k = keys.has(currentKey) ? currentKey : prevActive(currentKey);
  while (keys.has(k)){ cur++; start = k; k = prevActive(k); }
  let best = 0, run = 0, last = null;
  [...keys].sort().forEach(x => {
    run = (last && prevActive(x) === last) ? run + 1 : 1;
    if (run > best) best = run;
    last = x;
  });
  return { cur, best: Math.max(best, cur), start };
}
const streakPrevDay = k => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() - 1); return localISODate(d); };
const streakPrevWeek = k => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() - 7); return localISODate(d); };

async function computeStreaks(userId, profile){
  const [mealDates, workoutDates] = await Promise.all([
    streakFetchDates("meals", "logged_at", userId),
    streakFetchDates("workouts", "scheduled_at", userId, q => q.eq("completed", true)),
  ]);
  const hasPause = typeof loadPausePeriods === "function";
  if (hasPause) await loadPausePeriods(userId, profile || undefined);
  const days = new Set(mealDates.map(d => localISODate(new Date(d))));
  const weeks = new Set(workoutDates.map(d => streakWeekKey(d)));
  const meal = streakRun(days, localISODate(), streakPrevDay, hasPause ? pauseIsDay : null);
  const week = streakRun(weeks, streakWeekKey(new Date()), streakPrevWeek, hasPause ? pauseIsWeek : null);
  return {
    paused: hasPause && !!pauseCurrent(),
    mealCur: meal.cur, mealBest: meal.best, mealStart: meal.start, mealToday: days.has(localISODate()),
    weekCur: week.cur, weekBest: week.best, weekStart: week.start, weekThis: weeks.has(streakWeekKey(new Date())),
  };
}

// Paliers déjà gagnés depuis le début de la série en cours (ensemble de sources) ; null si illisible.
// La clé d'un palier est le début de la série : noter un repas oublié la veille de ce début (chantier 57) ou effacer
// son premier jour changerait la clé et redonnerait tous les paliers. Une série gagnée ne se regagne qu'après une vraie coupure.
async function streakPaidSince(startKey, sources){
  const { data, error } = await supabaseClient.from("xp_events").select("source, created_at")
    .eq("user_id", currentUser.id).in("source", sources).gte("created_at", new Date(startKey + "T00:00:00").toISOString());
  return error ? null : new Set((data || []).map(e => e.source));
}

// Donne l'XP des paliers atteints par les séries en cours. Renvoie les paliers tout juste gagnés.
async function awardStreakSteps(s){
  const won = [];
  const none = new Set();
  const paid = async (prefix, steps, cur, start) => {
    const src = steps.filter(st => cur >= st.n).map(st => prefix + st.n);
    return src.length && start ? streakPaidSince(start, src) : none;
  };
  const [mealPaid, weekPaid] = await Promise.all([
    paid("meal_streak_", MEAL_STREAK_STEPS, s.mealCur, s.mealStart),
    paid("week_streak_", WEEK_STREAK_STEPS, s.weekCur, s.weekStart),
  ]);
  for (const st of MEAL_STREAK_STEPS){
    if (s.mealCur >= st.n && s.mealStart && mealPaid && !mealPaid.has("meal_streak_" + st.n) && await awardXp("meal_streak_" + st.n, s.mealStart, st.xp)) won.push({ kind: "meal", ...st });
  }
  for (const st of WEEK_STREAK_STEPS){
    if (s.weekCur >= st.n && s.weekStart && weekPaid && !weekPaid.has("week_streak_" + st.n) && await awardXp("week_streak_" + st.n, s.weekStart, st.xp)) won.push({ kind: "week", ...st });
  }
  return won;
}

// Confettis (désactivés si « réduire les animations ») ; style dans le .css de la page (.confetti-box)
function streakConfetti(){
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "confetti-box"; box.setAttribute("aria-hidden", "true");
  const colors = ["var(--volt)", "var(--flame)", "var(--lime)", "var(--gold)"];
  for (let i = 0; i < 28; i++){
    const c = document.createElement("i");
    c.style.left = (Math.random() * 100) + "%";
    c.style.background = colors[i % colors.length];
    c.style.animationDelay = (Math.random() * 0.4) + "s";
    c.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
    box.appendChild(c);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}

// Célébration : confettis + bandeau en haut de l'écran qui ne bloque rien (disparaît seul après
// 7 s, bouton ✕, lu par le lecteur d'écran). Attend la fin du tuto ; les célébrations passent l'une après l'autre.
let celebrateQueue = Promise.resolve();
function celebrate(message){
  celebrateQueue = celebrateQueue.then(async () => {
    if (window.tutoFinished) await window.tutoFinished;
    streakConfetti();
    const el = document.createElement("div");
    el.className = "celebrate-banner"; el.setAttribute("role", "status");
    const lines = String(message).split("\n").filter(Boolean);
    el.innerHTML = `<div class="cb-text"><b>${escHtml(lines[0])}</b>${lines.slice(1).map(l => `<span>${escHtml(l)}</span>`).join("")}</div>
      <button type="button" class="cb-close" aria-label="Fermer">✕</button>`;
    document.body.appendChild(el);
    await new Promise(done => {
      const close = () => { if (!el.isConnected) return; el.remove(); done(); };
      el.querySelector(".cb-close").addEventListener("click", close);
      setTimeout(close, 7000);
    });
  }).catch(() => {});
  return celebrateQueue;
}

function streakStepMessage(won){
  const xp = won.reduce((t, w) => t + w.xp, 0);
  const top = kind => won.filter(w => w.kind === kind).pop();
  const meal = top("meal"), week = top("week");
  const lines = [];
  if (meal) lines.push(`🔥 ${meal.n} jours d'affilée avec tes repas notés !`);
  if (week) lines.push(`🏋️ ${week.n} semaines d'affilée avec au moins une séance !`);
  return `${lines.join("\n")}\n\nBravo, tu gagnes ${xp} XP. Continue comme ça.`;
}

// Pastilles de séries (accueil)
function streakChipsHtml(s){
  // only-nut / only-sport : pastille masquée selon le choix de l'usage (app-mode.js)
  const chip = (icon, n, unit, alive, hint) =>
    `<span class="streak-chip ${n ? "" : "off"} ${icon === "🔥" ? "only-nut" : "only-sport"}" title="${hint}">${icon} <b>${n}</b> ${unit}${alive ? "" : " · à prolonger aujourd'hui"}</span>`;
  const d = s.mealCur, w = s.weekCur;
  if (s.paused) return chip("🔥", d, d > 1 ? "jours de repas notés" : "jour de repas noté", true, "Série protégée pendant la pause")
    + chip("🏋️", w, w > 1 ? "semaines avec séance" : "semaine avec séance", true, "Série protégée pendant la pause");
  return chip("🔥", d, d > 1 ? "jours de repas notés" : "jour de repas noté", s.mealToday || !d,
              `Meilleure série : ${s.mealBest} jour${s.mealBest > 1 ? "s" : ""}`)
       + chip("🏋️", w, w > 1 ? "semaines avec séance" : "semaine avec séance", s.weekThis || !w,
              `Meilleure série : ${s.weekBest} semaine${s.weekBest > 1 ? "s" : ""}`).replace("à prolonger aujourd'hui", "à prolonger cette semaine");
}
