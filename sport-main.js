// Calosport — page Sport : séance du jour, barres de la semaine, détail d'une séance,
// historique récent, chargement de la page. À charger en dernier : il lance la page.

function endOfWeek(){
  const d = startOfWeek();
  d.setDate(d.getDate() + 7);
  d.setMilliseconds(-1);
  return d;
}

let currentWorkout = null;
let currentWorkoutExercises = [];
let currentWorkoutBlocks = {}; // { blockId: { type, rounds, rest, letter } }

async function deleteWorkout(workoutId){
  const completed = !(currentWorkout && currentWorkout.id === workoutId); // la séance du jour n'est pas terminée, celles de l'historique oui
  await undoableDelete({ table: "workouts", id: workoutId, label: "Séance supprimée",
    confirm: { always: true, text: workoutDeleteText(completed) }, refresh: loadSport });
}

async function deleteExercise(exerciseId){
  await undoableDelete({ table: "exercises", id: exerciseId, label: "Exercice supprimé",
    confirm: { text: "Supprimer cet exercice de la séance ?", setsText: "Supprimer cet exercice et ses séries déjà faites ?" }, refresh: loadSport });
}
window.addEventListener("calosport-restored", () => { loadSport(); }); // undo.js

async function renderTodayWorkout(user){
  // Toutes les séances du jour : la première, sauf si une séance précise est demandée (reprise, reschedule.js)
  const { data: todayList } = await supabaseClient
    .from("workouts").select("*")
    .eq("user_id", user.id)
    .eq("completed", false)
    .gte("scheduled_at", startOfToday().toISOString())
    .lte("scheduled_at", endOfToday().toISOString())
    .order("scheduled_at", { ascending: true });
  const todays = (todayList || []).find(w => w.id === window.sportWantedId) || (todayList || [])[0] || null;

  const heroContainer = document.getElementById("workout-hero-container");
  const exoContainer = document.getElementById("exo-list");

  if (!todays){
    currentWorkout = null; currentWorkoutExercises = [];
    heroContainer.innerHTML = `
      <div class="workout-hero">
        <div class="eyebrow">Aujourd'hui</div>
        <div class="title">Aucune séance planifiée</div>
        <div class="meta">Crée-en une avec « Nouvelle séance », ou relance une séance récente.</div>
        <div id="repeat-suggestions"></div>
      </div>`;
    exoContainer.innerHTML = "";
    renderRepeatSuggestions();
    return;
  }

  const time = todays.scheduled_at ? new Date(todays.scheduled_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";

  const { data: exercises } = await supabaseClient
    .from("exercises").select("*")
    .eq("workout_id", todays.id)
    .order("position", { ascending: true });

  currentWorkout = todays;
  currentWorkoutExercises = exercises || [];
  // Historique des exercices du jour lu dès maintenant (en arrière-plan) : il est ainsi gardé en copie
  // pour la séance à la salle sans réseau (poids proposés, bouton d'échauffement, records).
  if (navigator.onLine !== false) currentWorkoutExercises.forEach(e => { if (e && e.name) loadExerciseHistory(e.name); });
  currentWorkoutBlocks = {};
  if (currentWorkoutExercises.some(e => e.block_id)){
    const { data: blocks } = await supabaseClient
      .from("workout_blocks").select("*").eq("workout_id", todays.id).order("position", { ascending: true });
    (blocks || []).forEach((b, i) => {
      currentWorkoutBlocks[b.id] = {
        type: b.block_type, rounds: b.rounds, rest: b.rest_between_rounds ?? 90, letter: String.fromCharCode(65 + i)
      };
    });
  }

  heroContainer.innerHTML = `
    <div class="workout-hero">
      <div class="hero-top">
      <div class="eyebrow">${escHtml(todays.workout_type || "Séance")}</div>
      <div class="hero-actions">
      <button class="hero-duplicate" onclick="duplicateWorkout('${todays.id}')" title="Dupliquer la séance">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      </button>
      <button class="hero-edit" onclick="editWorkout('${todays.id}')" title="Modifier la séance">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z"/></svg>
      </button>
      <button class="hero-delete" onclick="deleteWorkout('${todays.id}')" title="Supprimer la séance">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
      </button>
      </div>
      </div>
      <div class="title">${escHtml(todays.name)}</div>
      <div class="meta">${time} · ${todays.duration_min || "?"} min · ${currentWorkoutExercises.length} exercices</div>
      ${todays.notes ? `<div class="hero-notes">📝 ${escHtml(todays.notes)}</div>` : ""}
      <button class="start-btn" onclick="launchLiveSession()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        Démarrer la séance
      </button>
      <button type="button" class="rs-hero-btn" id="short-btn" onclick="ssOpen()">⏳ J'ai peu de temps<span class="plus-tag plus-free-only" role="img" aria-label="Calosport+">✦</span></button>
      <button type="button" class="rs-hero-btn" onclick="rsOpen('${todays.id}')">📅 Reporter la séance</button>
    </div>`;

  exoContainer.innerHTML = "";
  currentWorkoutExercises.forEach((ex, i) => {
    const el = document.createElement("div");
    el.className = "exo-item";
    const blk = ex.block_id ? currentWorkoutBlocks[ex.block_id] : null;
    const detail = blk
      ? `<span class="exo-block-tag ${blk.type}">🔗 ${blockLabel(blk)}</span> · ${blk.rounds} tour${blk.rounds > 1 ? "s" : ""} × ${ex.reps || "?"} reps · ${blk.rest}s entre les tours`
      : `${ex.sets || "?"} séries × ${ex.reps || "?"} reps · ${ex.rest_seconds || 90}s repos`;
    el.innerHTML = `
      <div class="exo-num">${String(i + 1).padStart(2, "0")}</div>
      <div class="exo-meta">
        <div class="exo-name">${escHtml(ex.name)}</div>
        <div class="exo-detail">${detail}</div>
      </div>
      <button class="exo-delete" onclick="deleteExercise('${ex.id}')" title="Supprimer l'exercice">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
      </button>`;
    exoContainer.appendChild(el);
  });
}

function renderWeekBars(workouts){
  const weekStart = startOfWeek();
  const totals = [0,0,0,0,0,0,0]; // minutes par jour, lundi -> dimanche
  workouts.forEach(w => {
    if (!w.completed || !w.scheduled_at) return;
    const d = new Date(w.scheduled_at);
    const dayIdx = Math.floor((d - weekStart) / 86400000);
    if (dayIdx >= 0 && dayIdx < 7) totals[dayIdx] += (w.duration_min || 0);
  });

  const max = Math.max(60, ...totals);
  const todayIdx = Math.floor((new Date() - weekStart) / 86400000);
  const container = document.getElementById("week-bars");
  container.innerHTML = "";
  totals.forEach((min, i) => {
    const isToday = i === todayIdx;
    const pct = Math.min(100, (min / max) * 100);
    const col = document.createElement("div");
    col.className = "bar-col" + (isToday ? " today" : "");
    col.innerHTML = `<div class="bar-track"><div class="bar-fill" style="height:${pct}%"></div></div><div class="d">${DAY_LABELS[i]}</div>`;
    container.appendChild(col);
  });

  const totalMin = totals.reduce((s, m) => s + m, 0);
  document.getElementById("week-total").textContent = `${Math.floor(totalMin / 60)}h ${totalMin % 60} min`;
}

async function viewWorkoutDetail(workoutId){
  const overlay = document.getElementById("detail-overlay");
  const body = document.getElementById("detail-body");
  body.innerHTML = `<div class="detail-empty">Chargement…</div>`;
  overlay.classList.add("open");

  const { data: workout } = await supabaseClient.from("workouts").select("*").eq("id", workoutId).single();
  const { data: exercises } = await supabaseClient
    .from("exercises").select("*").eq("workout_id", workoutId).order("position", { ascending: true });

  const redoBtn = `<button type="button" class="share-workout-btn" onclick="rdOpen('${workoutId}')">🔁 Refaire cette séance</button>`; // redo-workout.js
  const hideBtn = workout && workout.completed && typeof fvButton === "function" ? fvButton(workout, "share-workout-btn") : ""; // friend-view.js
  if (!workout || !exercises || !exercises.length){
    document.getElementById("detail-title").textContent = workout ? workout.name : "Séance";
    body.innerHTML = (workout && workout.notes ? `<div class="detail-notes"><span>📝 Note</span>${escHtml(workout.notes)}</div>` : "")
      + `<div class="detail-empty">Aucun exercice enregistré pour cette séance.</div>` + (workout ? redoBtn + hideBtn : "");
    return;
  }

  const exerciseIds = exercises.map(e => e.id);
  const { data: sets } = await supabaseClient
    .from("workout_sets").select("*").in("exercise_id", exerciseIds).order("set_number", { ascending: true });

  // Records personnels : poids max jamais loggé, par nom d'exercice (toutes séances confondues)
  const { data: allSets } = await supabaseClient
    .from("workout_sets")
    .select("weight_kg, exercises!inner(name, workouts!inner(user_id))")
    .eq("exercises.workouts.user_id", currentUser.id);

  const recordsByName = Object.create(null);
  (allSets || []).forEach(s => {
    const name = s.exercises?.name;
    if (!name || s.weight_kg == null) return;
    if (!recordsByName[name] || s.weight_kg > recordsByName[name]) recordsByName[name] = s.weight_kg;
  });

  document.getElementById("detail-title").textContent = workout.name;

  let totalVolume = 0, totalSets = 0;
  const recordNames = new Set();
  let html = `<div class="detail-summary">
    <div class="item"><div class="v">${workout.duration_min || "?"}</div><div class="k">Minutes</div></div>
    <div class="item"><div class="v">${workout.calories_burned ? Math.round(kcalToDisplayEnergy(workout.calories_burned)) : "?"}</div><div class="k">${energyUnitLabel()} brûlées</div></div>
    <div class="item"><div class="v" id="detail-volume">—</div><div class="k">Volume total (${weightUnitLabel()})</div></div>
  </div>`;
  if (workout.notes) html += `<div class="detail-notes"><span>📝 Note</span>${escHtml(workout.notes)}</div>`;

  exercises.forEach(ex => {
    const exoSets = (sets || []).filter(s => s.exercise_id === ex.id);
    html += `<div class="detail-exo"><div class="detail-exo-name">${escHtml(ex.name)}<button type="button" class="detail-hist-link" data-name="${histEsc(ex.name)}" onclick="openExerciseHistory(this.dataset.name)">Historique ›</button></div>${guideButtonHtml(ex.name, ex.exercise_library_id)}`;
    if (!exoSets.length){
      html += `<div class="detail-empty" style="padding:8px 0;">Pas de série loggée en mode live.</div>`;
    } else {
      exoSets.forEach(s => {
        const isRecord = s.weight_kg != null && recordsByName[ex.name] === s.weight_kg && s.weight_kg > 0;
        if (isRecord) recordNames.add(ex.name);
        if (s.weight_kg != null && s.reps != null) totalVolume += s.weight_kg * s.reps;
        totalSets++;
        html += `<div class="detail-set-row">
          <div class="detail-set-num">#${s.set_number}</div>
          <div class="detail-set-val">${(s.distance_km != null || s.duration_sec != null)
            ? `${cardioSetText(s.distance_km, s.duration_sec)}${paceText(s.distance_km, s.duration_sec) ? ` <small>${paceText(s.distance_km, s.duration_sec)}</small>` : ""}`
            : `${s.weight_kg != null ? kgToDisplayWeight(s.weight_kg).toFixed(1) + " " + weightUnitLabel() : "—"} × ${s.reps != null ? s.reps + " reps" : "—"}`}</div>
          ${isRecord ? '<div class="detail-set-record">🏆 Record</div>' : ''}
        </div>`;
      });
    }
    html += `</div>`;
  });

  // Données pour l'image à partager (share-card.js), sans les échauffements
  shareDetailData = {
    name: workout.name,
    date: new Date(workout.scheduled_at || workout.created_at),
    durationMin: workout.duration_min || null,
    exercises: exercises.map(ex => ({
      name: ex.name,
      sets: (sets || []).filter(s => s.exercise_id === ex.id && !s.is_warmup)
        .map(s => ({ kg: s.weight_kg, reps: s.reps, km: s.distance_km ?? null, sec: s.duration_sec ?? null }))
    })),
    records: [...recordNames]
  };
  html += redoBtn + `<button type="button" class="share-workout-btn rd-next" onclick="shareDetailWorkout()">📸 Partager en image</button>`;
  // Envoyer la séance à un ami (shared-workouts.js, chantier 29)
  if (typeof swWorkoutPayload === "function"){
    const sw = swWorkoutPayload(workout, exercises, sets);
    swDetailData = { title: workout.name || "Séance", payload: sw.payload, hasWeights: sw.hasWeights };
    html += `<button type="button" class="share-workout-btn sw-share-btn" onclick="swShareDetail()">👥 Envoyer à un ami</button>`;
  }

  body.innerHTML = html + hideBtn;
  const volEl = document.getElementById("detail-volume");
  if (volEl) volEl.textContent = totalSets ? Math.round(kgToDisplayWeight(totalVolume)).toLocaleString("fr-FR") : "—";
}

function closeDetailOverlay(){
  document.getElementById("detail-overlay").classList.remove("open");
}

function renderHistory(workouts){
  const completed = workouts
    .filter(w => w.completed)
    .sort((a, b) => new Date(b.scheduled_at || b.created_at) - new Date(a.scheduled_at || a.created_at))
    .slice(0, 5);

  rdPrefetch(completed.map(w => w.id)); // refaire sans réseau (redo-workout.js), même si rien n'est encore fait cette semaine
  const container = document.getElementById("history-list");
  if (!completed.length){
    container.innerHTML = `<div class="history-item"><div class="history-meta"><div class="history-name">Pas encore de séance terminée</div></div></div>`;
    return;
  }
  container.innerHTML = "";
  completed.forEach(w => {
    const date = w.scheduled_at ? new Date(w.scheduled_at).toLocaleDateString("fr-FR", { weekday: "long" }) : "";
    const el = document.createElement("div");
    el.className = "history-item";
    el.style.cursor = "pointer";
    el.onclick = () => viewWorkoutDetail(w.id);
    el.innerHTML = `
      <div class="history-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="stroke: var(--volt)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="9" width="2.3" height="6" rx="1"/><rect x="4.3" y="7" width="2" height="10" rx="1"/><line x1="7.3" y1="12" x2="16.7" y2="12"/><rect x="17.7" y="7" width="2" height="10" rx="1"/><rect x="20.2" y="9" width="2.3" height="6" rx="1"/></svg></div>
      <div class="history-meta">
        <div class="history-name">${escHtml(w.name)}</div>
        <div class="history-date">${date}</div>
      </div>
      <div class="history-dur">${w.duration_min || "?"} min</div>
      <div class="history-actions">
        <button class="history-duplicate" onclick="event.stopPropagation(); rdOpen('${w.id}')" title="Refaire cette séance">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>
        </button>
        <button class="history-duplicate" onclick="event.stopPropagation(); duplicateWorkout('${w.id}')" title="Dupliquer et modifier">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        </button>
        <button class="history-edit" onclick="event.stopPropagation(); editWorkout('${w.id}')" title="Modifier">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z"/></svg>
        </button>
        <button class="history-delete" onclick="event.stopPropagation(); deleteWorkout('${w.id}')" title="Supprimer">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>`;
    container.appendChild(el);
  });
}

async function loadSport(){
  const user = await requireAuth();
  if (!user) return;
  if (typeof readinessLoadLight === "function") readinessLoadLight(); // séances allégées (readiness.js)
  if (typeof runZonesLoad === "function") runZonesLoad(user); // zones de course (run-zones.js)

  document.getElementById("sport-date").textContent =
    new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  const { data: profile } = await supabaseClient
    .from("profiles").select("*").eq("id", user.id).single();
  burnWeightKg = profile?.weight_kg || null;   // calories estimées (burn-estimate.js)
  flexFromProfile(profile);
  const weeklyGoal = profile?.weekly_workout_goal || 4;

  const { data: weekWorkouts } = await supabaseClient
    .from("workouts").select("*")
    .eq("user_id", user.id)
    .gte("scheduled_at", startOfWeek().toISOString())
    .lte("scheduled_at", endOfWeek().toISOString());

  const list = weekWorkouts || [];
  renderWeekBars(list);
  const completedCount = list.filter(w => w.completed).length;
  document.getElementById("completed-count").textContent = `${completedCount}/${weeklyGoal}`;
  document.getElementById("completed-label").textContent =
    completedCount >= weeklyGoal ? "Objectif atteint 🎉" : "Séances complétées";
  const totalBurnedKcal = list.filter(w => w.completed).reduce((s, w) => s + (w.calories_burned || 0), 0);
  document.getElementById("burned-total").textContent = Math.round(kcalToDisplayEnergy(totalBurnedKcal)).toLocaleString("fr-FR");
  document.getElementById("burned-label").textContent = `${energyUnitLabel()} brûlées`;
  renderHistory(list);

  await renderTodayWorkout(user);
  if (typeof painLoad === "function") await painLoad(user); // douleurs en cours (pain.js)
  if (typeof machineNotesLoad === "function") await machineNotesLoad(user); // réglages des machines (machine-notes.js)
  if (typeof strengthGoalsLoad === "function") strengthGoalsLoad(user); // objectifs de force (strength-goals.js)
  if (typeof ftLoad === "function") ftLoad(user); // tests de forme (fitness-tests.js), après les douleurs
  renderRecovery(user);
  renderDeloadCard(user);
  paRender(); mbTab(); // programme recalculé, équilibre des muscles (program-adapt.js, muscle-balance.js)
  rsRenderMissed(user); // séance manquée à reporter (reschedule.js)
}

// ---------- carte du corps + récupération musculaire ----------
// Séries de la semaine par muscle (carte) et dernière séance de chaque muscle (< 48 h = en récupération)
async function renderRecovery(user){
  const container = document.getElementById("recovery-card");
  if (!container) return;

  const since = new Date();
  since.setDate(since.getDate() - 14);
  const { data: workouts } = await supabaseClient
    .from("workouts").select("id, scheduled_at")
    .eq("user_id", user.id).eq("completed", true)
    .gte("scheduled_at", since.toISOString());
  const list = workouts || [];

  let exo = [];
  if (list.length){
    const { data: exercises } = await supabaseClient
      .from("exercises").select("id, workout_id, exercise_library_id, name")
      .in("workout_id", list.map(w => w.id));
    exo = exercises || [];
  }
  const libIds = [...new Set(exo.map(e => e.exercise_library_id).filter(Boolean))];
  const muscleById = {};
  if (libIds.length){
    const { data: lib } = await supabaseClient
      .from("exercise_library").select("id, muscle_group").in("id", libIds);
    (lib || []).forEach(l => { if (l.muscle_group) muscleById[l.id] = l.muscle_group; });
  }
  const muscleOf = e => muscleById[e.exercise_library_id] || muscleOfExercise(e.name) || "";

  // séries faites (hors échauffement) sur les 7 derniers jours (pas vide le lundi matin)
  const weekStart = new Date(Date.now() - 7 * 86400000);
  const weekIds = new Set(list.filter(w => new Date(w.scheduled_at) >= weekStart).map(w => w.id));
  const weekExo = exo.filter(e => weekIds.has(e.workout_id));
  const setsByExo = {};
  if (weekExo.length){
    const { data: sets } = await supabaseClient
      .from("workout_sets").select("exercise_id")
      .in("exercise_id", weekExo.map(e => e.id))
      .eq("completed", true).eq("is_warmup", false);
    (sets || []).forEach(s => { setsByExo[s.exercise_id] = (setsByExo[s.exercise_id] || 0) + 1; });
  }

  const dateByWorkout = {};
  list.forEach(w => { dateByWorkout[w.id] = new Date(w.scheduled_at); });
  const now = new Date();
  const stats = Object.create(null); // { muscle: { sets, hours } } (liste)
  const mapStats = Object.create(null); // pareil, muscles composés séparés (carte)
  exo.forEach(e => {
    const muscle = muscleOf(e);
    const d = dateByWorkout[e.workout_id];
    if (!muscle || !d) return;
    const st = stats[muscle] || (stats[muscle] = { sets: 0, hours: Infinity });
    st.hours = Math.min(st.hours, Math.max(0, (now - d) / 3600000));
    st.sets += setsByExo[e.id] || 0;
    // pour la carte : « Jambes / Dos » compte pour Jambes et pour Dos
    muscle.split("/").map(m => m.trim()).filter(Boolean).forEach(m => {
      const ms = mapStats[m] || (mapStats[m] = { sets: 0, hours: Infinity });
      ms.hours = Math.min(ms.hours, st.hours);
      ms.sets += setsByExo[e.id] || 0;
    });
  });

  const rows = Object.entries(stats)
    .map(([muscle, s]) => ({ muscle, hours: s.hours, sets: s.sets }))
    .sort((a, b) => a.hours - b.hours);

  const statusOf = h => h < 48
    ? { label: "En récupération", cls: "flame" }
    : h < 72 ? { label: "Presque prêt", cls: "volt" } : { label: "Prêt", cls: "lime" };

  const row = r => {
    const s = statusOf(r.hours);
    const ago = r.hours < 24
      ? `il y a ${Math.max(1, Math.round(r.hours))} h`
      : `il y a ${Math.floor(r.hours / 24)} j`;
    const setsTxt = r.sets ? `${r.sets} série${r.sets > 1 ? "s" : ""} · ` : "";
    return `<div class="recovery-row">
      <div class="recovery-name">${escHtml(r.muscle)}<span class="recovery-ago">${setsTxt}${ago}</span></div>
      <span class="recovery-badge ${s.cls}">${s.label}</span>
    </div>`;
  };
  // En haut : seulement les muscles encore fatigués (< 48 h) ; carte du corps et liste entière dans « Voir la carte du corps »
  const tired = rows.filter(r => r.hours < 48);
  const wasOpen = !!container.querySelector("#body-map[open]");
  container.innerHTML = `
    ${tired.length
      ? `<div class="recovery-title">Encore en récupération</div>
        <div class="recovery-chips">${tired.map(r => `<span class="recovery-badge flame">${escHtml(r.muscle)}</span>`).join("")}</div>`
      : `<p class="bm-empty">${rows.length ? "Tous tes muscles sont prêts 💪" : "Termine une séance pour voir tes muscles se colorer."}</p>`}
    <details class="fold" id="body-map"${wasOpen ? " open" : ""}>
      <summary><span>Voir la carte du corps</span></summary>
      <div class="recovery-title">Carte du corps · 7 derniers jours</div>
      ${bodyMapHtml(mapStats)}
      ${rows.map(row).join("")}
    </details>
    ${typeof painCardHtml === "function" ? painCardHtml() : ""}`;
}

(async function init(){
  await loadExerciseLibrary();
  await loadSport();
  if (typeof duoInit === "function") duoInit(); // séance à deux en direct (duo.js)
  document.getElementById("w-calories-label").textContent = `${energyUnitLabel()} brûlées estimées`;
  const params = new URLSearchParams(window.location.search);
  const editId = params.get("edit");
  if (editId) await editWorkout(editId);
  // Séance déjà commencée à reprendre (reschedule.js, depuis l'accueil ou le calendrier)
  const resumeId = params.get("resume");
  if (resumeId){
    history.replaceState(null, "", "sport.html");
    await rsLaunch(resumeId);
  }
  // Depuis le Calendrier : refaire une séance passée (redo-workout.js)
  if (params.has("refaire")){
    history.replaceState(null, "", "sport.html");
    rdOpen(params.get("refaire"));
  }
  // Depuis le Calendrier : séance oubliée d'un jour passé (chantier 57)
  if (params.has("seance")){
    history.replaceState(null, "", "sport.html");
    openPastWorkoutModal(params.get("seance"));
  }
  // Depuis la carte « Souplesse » de l'accueil (flex-goal.js)
  if (params.has("etirements")){
    history.replaceState(null, "", "sport.html");
    openMobility();
  }
  // Raccourci de l'icône « Démarrer ma séance » : lance la séance du jour, sinon ouvre la création
  if (params.get("start") === "1"){
    history.replaceState(null, "", "sport.html");
    if (currentWorkout) launchLiveSession(); else openWorkoutModal();
  }
})();
