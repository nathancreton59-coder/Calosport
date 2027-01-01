// « Programme de course » (Calosport+) : 0 à 5 km ou 5 à 10 km, 8 semaines × 3 séances placées dans le calendrier. Chargé par sport.html après program-generator.js et interval-timer.js.
//
// Une séance = une séance normale avec un seul exercice « Course à pied » (durée en secondes) et le détail en note : historique, report, recalcul
// (program-adapt.js) et hors ligne marchent sans rien de plus. Le chrono guidé retrouve ses étapes d'après le NOM (rpgOf) : ne pas changer sa forme.
// Plans écrits pour Calosport : progression lente, une semaine plus légère au milieu du 10 km. Arriver au bout n'est jamais une question de vitesse.

// r = course, w = marche, e = course facile, f = course plus rapide ; [fois, [étape, secondes], [étape, secondes]]
const RPG_PLANS = {
  5: { weeks: [
    [[8, ["r", 60], ["w", 120]]], [[8, ["r", 90], ["w", 120]]], [[6, ["r", 180], ["w", 120]]], [[5, ["r", 240], ["w", 120]]],
    [[4, ["r", 360], ["w", 120]]], [[3, ["r", 540], ["w", 120]]], [[2, ["r", 840], ["w", 120]]], [[1, ["r", 1500]]] ],
    special: { "7.3": [[1, ["r", 1200]]], "8.2": [[1, ["r", 1680]]], "8.3": [[1, ["r", 2100]]] } },
  10: { sessions: [
    [[[1, ["e", 1800]]], [[6, ["f", 60], ["e", 120]]], [[1, ["e", 2100]]]],
    [[[1, ["e", 1800]]], [[8, ["f", 60], ["e", 120]]], [[1, ["e", 2400]]]],
    [[[1, ["e", 2100]]], [[5, ["f", 180], ["e", 120]]], [[1, ["e", 2700]]]],
    [[[1, ["e", 1500]]], [[6, ["f", 60], ["e", 120]]], [[1, ["e", 2100]]]],
    [[[1, ["e", 2100]]], [[6, ["f", 180], ["e", 120]]], [[1, ["e", 3000]]]],
    [[[1, ["e", 2400]]], [[4, ["f", 300], ["e", 120]]], [[1, ["e", 3300]]]],
    [[[1, ["e", 2400]]], [[3, ["f", 480], ["e", 150]]], [[1, ["e", 3600]]]],
    [[[1, ["e", 1800]]], [[5, ["f", 60], ["e", 120]]], [[1, ["e", 4200]]]] ] },
};
const RPG_WEEKS = 8, RPG_PER = 3;
const RPG_LABEL = { r: "Course", w: "Marche", e: "Course facile", f: "Plus vite" };

// Blocs d'une séance (semaine et séance à partir de 1)
function rpgBlocks(goal, week, n){
  const p = RPG_PLANS[goal]; if (!p || week < 1 || week > RPG_WEEKS || n < 1 || n > RPG_PER) return null;
  return goal === 5 ? p.special[week + "." + n] || p.weeks[week - 1] : p.sessions[week - 1][n - 1];
}
// Étapes du chrono : échauffement, blocs (pas de récupération après le dernier), retour au calme
function rpgSteps(goal, week, n){
  const b = rpgBlocks(goal, week, n); if (!b) return null;
  const out = [{ k: "warm", sec: 300 }], easy = goal === 5 ? "w" : "e";
  b.forEach(([times, a, rest]) => { for (let i = 1; i <= times; i++){ out.push({ k: a[0], sec: a[1], round: i }); if (rest && i < times) out.push({ k: rest[0], sec: rest[1], round: i }); } });
  out.push({ k: "cool", sec: 300, easy });
  return out;
}
const rpgSec = s => s.reduce((n, x) => n + x.sec, 0);
const rpgTime = s => s % 60 ? (s < 60 ? t("{n} s", { n: s }) : Math.floor(s / 60) + " min " + s % 60) : t("{n} min", { n: s / 60 });
function rpgText(goal, week, n){
  const b = rpgBlocks(goal, week, n), one = ([k, s]) => `${rpgTime(s)} ${t({ r: "de course", w: "de marche", e: "de course facile", f: "plus vite" }[k])}`;
  return b.map(([times, a, rest]) => times === 1 ? one(a) : `${times} × ${one(a)}${rest ? " + " + one(rest) : ""}`).join(", ");
}
const rpgName = (goal, week, n) => `Course ${goal} km${PA_SEP}S${week} · séance ${n}`;
function rpgOf(w){ const m = /^Course (5|10) km — S(\d) · séance (\d)/.exec((w && w.name) || ""); return m && rpgBlocks(+m[1], +m[2], +m[3]) ? { goal: +m[1], week: +m[2], n: +m[3] } : null; }

// ---------- création ----------
async function rpgOpen(){
  if (plusLocked("running")) return plusAsk("running");
  const a = { goal: 5, days: RPG_PER, weeks: RPG_WEEKS, weekdays: PG_DEFAULT_DAYS[3].slice(), start: "now", time: "18:00" };
  const d = pdOpen("", t("Programme de course"), { full: true });
  let cur = null, saving = false;
  rsQuick(rsPlanned(), null).then(l => { cur = (l || []).filter(w => rpgOf(w) && rsDayKey(w.scheduled_at) >= localISODate()).length; if (cur && d.open) draw(); });
  const draw = () => {
    const ok = a.weekdays.length === RPG_PER, dates = ok ? pgDates(a) : [], top = d.scrollTop, details = d.querySelector("details[open]");
    const f = x => x.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    d.innerHTML = `${pdX()}<h2>🏃 ${t("Programme de course")}</h2><p class="sub">${t("8 semaines, 3 séances par semaine, avec un chrono qui te guide.")}</p>
      <h3>${t("Ton objectif")}</h3>${pdChips("goal", [[5, t("De 0 à 5 km"), t("Tu débutes ou tu reprends")], [10, t("De 5 à 10 km"), t("Tu cours déjà 30 min sans t'arrêter")]], a.goal, t("Ton objectif"))}
      <h3>${t("Tes 3 jours")}</h3><div class="pd-chips rpg-days" role="group" aria-label="${escHtml(t("Tes 3 jours"))}">${PG_WEEKDAYS.map((x, i) => `<button type="button" class="pd-chip" data-day="${i}" aria-pressed="${a.weekdays.includes(i)}"><b>${pgDayLabel(i)}</b></button>`).join("")}</div>
      ${ok ? (rpgTight(a.weekdays) ? `<p class="sub">${t("Laisse si possible un jour de repos entre deux séances.")}</p>` : "") : `<div class="pd-note warn">${t("Choisis exactement {n} jours d'entraînement.", { n: RPG_PER })}</div>`}
      <h3>${t("Début")}</h3>${pdChips("start", [["now", t("Cette semaine")], ["next", t("Lundi prochain")]], a.start, t("Début"))}
      <label class="f"><span>${t("Heure")}</span><input type="time" data-time value="${a.time}"></label>
      <details${details ? " open" : ""}><summary>${t("Voir les 24 séances")}</summary><ul class="pd-list">${Array.from({ length: RPG_WEEKS }, (_, w) => [1, 2, 3].map(n => `<li><span>${t("Semaine {a}, séance {b}", { a: w + 1, b: n })}<small>${escHtml(rpgText(a.goal, w + 1, n))}</small></span><b>${Math.round(rpgSec(rpgSteps(a.goal, w + 1, n)) / 60)} min</b></li>`).join("")).join("")}</ul></details>
      <div class="pd-note">${t("Cours assez lentement pour pouvoir parler. Une semaine trop dure ? Refais-la. Si tu as un problème de santé, ou une douleur qui ne passe pas, vois d'abord un médecin.")}</div>
      ${cur ? `<div class="pd-note warn">${t("Tu as déjà {n} séances d'un programme de course dans ton calendrier. Celui-ci s'ajoutera à côté.", { n: cur })}</div>` : ""}
      <div class="pd-act"><button type="button" class="pd-btn ok" data-ok ${ok ? "" : "disabled"}>${ok ? t("Planifier du {x} au {y}", { x: f(dates[0]), y: f(dates[dates.length - 1]) }) : t("Planifier")}</button></div>`;
    d.scrollTop = top;
    d.querySelector("[data-time]").onchange = e => { if (e.target.value){ a.time = e.target.value; } };
  };
  d.addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b || saving) return;
    const s = b.dataset;
    if (s.goal) a.goal = +s.goal; else if (s.start) a.start = s.start;
    else if (s.day){ const i = +s.day; a.weekdays = a.weekdays.includes(i) ? a.weekdays.filter(x => x !== i) : [...a.weekdays, i].sort(); }
    else if ("ok" in s){
      saving = true; b.disabled = true; b.textContent = t("Enregistrement…");
      let ids; try { ids = await rpgPlan(a); } catch (x){ console.error("Programme de course", x); }
      saving = false;
      if (!ids){ draw(); return appAlert(t("Le programme n'a pas pu être planifié. Vérifie ta connexion puis réessaie : rien n'a été ajouté.")); }
      d.close(); pageTabShow("seance"); await loadSport();
      undoableAdd({ label: t("{n} séances de course ajoutées", { n: ids.length }), refresh: loadSport, undo: () => supabaseClient.from("workouts").delete().in("id", ids) });
      return;
    } else return;
    draw(); const k = s.goal ? `[data-goal="${s.goal}"]` : s.start ? `[data-start="${s.start}"]` : `[data-day="${s.day}"]`; d.querySelector(k).focus({ preventScroll: true });
  });
  draw();
}
const rpgTight = l => l.some((x, i) => (l[(i + 1) % l.length] - x + 7) % 7 === 1);
// Tout ou rien : si un envoi échoue, les séances créées sont retirées. Rend les identifiants.
async function rpgPlan(a){
  let lib = findLibraryExercise(PROGRAM_EXERCISES.run);
  if (!lib){
    const { data, error } = await supabaseClient.from("exercise_library").insert({ user_id: currentUser.id, name: PROGRAM_EXERCISES.run.name, muscle_group: "Cardio" }).select().single();
    if (error) throw error;
    lib = data; EXERCISE_LIBRARY.push(lib);
  }
  const workouts = [], exercises = [], sets = [];
  pgDates(a).forEach((at, i) => {
    const week = Math.floor(i / RPG_PER) + 1, n = i % RPG_PER + 1, sec = rpgSec(rpgSteps(a.goal, week, n)), wid = crypto.randomUUID(), eid = crypto.randomUUID();
    workouts.push({ id: wid, user_id: currentUser.id, name: rpgName(a.goal, week, n), workout_type: "Cardio", duration_min: Math.round(sec / 60), scheduled_at: at.toISOString(), completed: false, is_deload: false, notes: t("Échauffement 5 min, puis {x}, et 5 min de retour au calme.", { x: rpgText(a.goal, week, n) }) });
    exercises.push({ id: eid, workout_id: wid, exercise_library_id: lib.id, name: lib.name, sets: 1, reps: null, rest_seconds: 60, position: 0, done: false });
    sets.push({ exercise_id: eid, set_number: 1, is_warmup: false, weight_kg: null, reps: null, duration_sec: sec, completed: false, completed_at: null });
  });
  const ids = workouts.map(w => w.id);
  for (const [table, rows] of [["workouts", workouts], ["exercises", exercises], ["workout_sets", sets]]){
    const { error } = await supabaseClient.from(table).insert(rows);
    if (error){ await supabaseClient.from("workouts").delete().in("id", ids); throw error; }
  }
  return ids;
}

// ---------- pendant la séance : chrono guidé (interval-timer.js, it.fixed) ----------
function rpgLiveHtml(exo){
  const r = rpgOf(live.workout); if (!r || !exo.cardio) return "";
  return `<div class="pdc rpg-live" translate="no"><div class="pdc-t">🏃 ${t("Semaine {a}, séance {b}", { a: r.week, b: r.n })}</div><p>${escHtml(rpgText(r.goal, r.week, r.n))}</p><button type="button" class="pd-btn ok" onclick="rpgStart()">${t("Lancer le chrono guidé")}</button></div>`;
}
function rpgStart(){
  const r = rpgOf(live.workout); if (!r) return;
  const steps = rpgSteps(r.goal, r.week, r.n), main = steps.filter(s => s.round && (s.k === "r" || s.k === "f" || steps.length === 3));
  openIntervalTimer(true);
  Object.assign(it, { mode: "perso", title: t("Semaine {a}, séance {b}", { a: r.week, b: r.n }), rounds: main.length > 1 ? main.length : 0, intro: rpgText(r.goal, r.week, r.n),
    fixed: steps.map(s => ({ kind: s.k === "r" || s.k === "f" || (s.k === "e" && steps.length === 3) ? "work" : "rest", dur: s.sec, round: main.length > 1 && s.round || 0,
      label: s.k === "warm" ? t("Échauffement : marche ou trottine") : s.k === "cool" ? t("Retour au calme : marche") : t(RPG_LABEL[s.k]) })) });
  itRenderSetup();
}
