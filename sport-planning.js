// Calosport — page Sport : bibliothèque d'exercices, favoris, formulaire de séance
// (séries prévues, superset / circuit / dropset) et enregistrement de la séance.

const DAY_LABELS = window.i18nLang === "en" ? ["M", "T", "W", "T", "F", "S", "S"] : ["L", "M", "M", "J", "V", "S", "D"];
let activeWorkoutId = null;
let exoRowCount = 0;
let EXERCISE_LIBRARY = [];

async function loadExerciseLibrary(){
  const { data } = await supabaseClient
    .from("exercise_library").select("*")
    .order("muscle_group", { ascending: true })
    .order("name", { ascending: true });
  EXERCISE_LIBRARY = data || [];
  if (window.i18nNamesFromRows) i18nNamesFromRows(EXERCISE_LIBRARY); // noms anglais des exercices communs (name_en)

  // Favoris (si la table n'existe pas encore, on continue simplement sans favoris)
  const { data: favs } = await supabaseClient.from("favorite_exercises").select("exercise_library_id");
  FAVORITE_EXERCISE_IDS = new Set((favs || []).map(f => f.exercise_library_id));
}

let FAVORITE_EXERCISE_IDS = new Set();

function refreshFavButtons(){
  document.querySelectorAll("#exo-rows .exo-row").forEach(row => {
    syncExoPick(row);
    const btn = row.querySelector(".exo-fav");
    if (!btn) return;
    const isFav = FAVORITE_EXERCISE_IDS.has(row.querySelector(".exo-select").value);
    btn.classList.toggle("active", isFav);
    btn.textContent = isFav ? "★" : "☆";
    btn.title = isFav ? "Retirer des favoris" : "Ajouter aux favoris";
  });
  refreshExoLastLines();
}

async function toggleFavoriteExercise(btn){
  const row = btn.closest(".exo-row");
  const libId = row.querySelector(".exo-select").value;
  if (!libId || libId === "__custom__"){
    appAlert("Choisis d'abord un exercice dans la liste. Un nouvel exercice pourra être mis en favori une fois la séance enregistrée.");
    return;
  }
  await toggleFavoriteById(libId);
}

async function toggleFavoriteById(libId){
  if (FAVORITE_EXERCISE_IDS.has(libId)){
    const { error } = await supabaseClient.from("favorite_exercises").delete()
      .eq("user_id", currentUser.id).eq("exercise_library_id", libId);
    if (error){ alert("Erreur : " + error.message); return; }
    FAVORITE_EXERCISE_IDS.delete(libId);
  } else {
    const { error } = await supabaseClient.from("favorite_exercises")
      .insert({ user_id: currentUser.id, exercise_library_id: libId });
    if (error){ alert("Impossible d'ajouter le favori : " + error.message); return; }
    FAVORITE_EXERCISE_IDS.add(libId);
  }
  // Le groupe « Favoris » des listes déroulantes change : on les reconstruit en gardant les choix en cours
  document.querySelectorAll("#exo-rows .exo-select").forEach(sel => {
    const current = sel.value;
    sel.innerHTML = exerciseSelectOptionsHtml();
    sel.value = current;
  });
  refreshFavButtons();
}

// Muscles proposés quand on crée un exercice (mêmes noms que les exercices communs)
const MUSCLE_GROUPS = ["Pectoraux", "Dos", "Épaules", "Biceps", "Triceps", "Avant-bras", "Abdominaux",
  "Jambes", "Quadriceps", "Ischios", "Fessiers", "Mollets", "Cardio", "Autre"];

function muscleOptionsHtml(selected){
  const list = selected && !MUSCLE_GROUPS.includes(selected) ? [selected, ...MUSCLE_GROUPS] : MUSCLE_GROUPS;
  return `<option value="" disabled ${selected ? "" : "selected"}>Muscle travaillé…</option>` +
    list.map(m => `<option value="${escHtml(m)}" ${m === selected ? "selected" : ""}>${escHtml(m)}</option>`).join("");
}

// Affiche (ou cache) le nom et le muscle d'un nouvel exercice dans une ligne
function setCustomExo(row, show, name, muscle){
  const input = row.querySelector(".exo-custom-input");
  const muscleSel = row.querySelector(".exo-muscle-select");
  input.style.display = show ? "block" : "none";
  muscleSel.style.display = show ? "block" : "none";
  if (name !== undefined) input.value = name;
  if (muscle !== undefined) muscleSel.innerHTML = muscleOptionsHtml(muscle);
}

function exerciseSelectOptionsHtml(){
  const groups = Object.create(null);
  EXERCISE_LIBRARY.forEach(ex => {
    const g = ex.muscle_group || "Autre";
    if (!groups[g]) groups[g] = [];
    groups[g].push(ex);
  });
  let html = `<option value="" disabled selected>Choisir un exercice…</option>`;
  const favorites = EXERCISE_LIBRARY
    .filter(ex => FAVORITE_EXERCISE_IDS.has(ex.id))
    .sort((a, b) => libName(a).localeCompare(libName(b), "fr"));
  if (favorites.length){
    html += `<optgroup label="⭐ Favoris">`;
    favorites.forEach(ex => { html += `<option value="${escHtml(ex.id)}">${escHtml(libName(ex))}</option>`; });
    html += `</optgroup>`;
  }
  Object.keys(groups).forEach(g => {
    html += `<optgroup label="${escHtml(g)}">`;
    groups[g].forEach(ex => { html += `<option value="${escHtml(ex.id)}">${escHtml(libName(ex))}</option>`; });
    html += `</optgroup>`;
  });
  html += `<option value="__custom__">➕ Créer un nouvel exercice…</option>`;
  return html;
}

// Note libre de la séance (champ « Note » du formulaire)
function setWorkoutNotes(text){
  const el = document.getElementById("w-notes");
  if (!el) return;
  el.value = text || "";
  el.dataset.had = text ? "1" : "";
}

function openWorkoutModal(){
  document.getElementById("workout-modal-title").textContent = "Nouvelle séance";
  document.getElementById("workout-modal-submit").textContent = "Créer la séance";
  document.getElementById("w-id").value = "";
  document.getElementById("w-completed").checked = false;
  // Semaine de décharge acceptée (deload.js) : nouvelle séance cochée « décharge »
  document.getElementById("w-deload").checked = typeof deloadActive === "function" && !!deloadActive();
  setWorkoutNotes("");
  if (typeof fvForm === "function") fvForm(false); // friend-view.js
  document.getElementById("workout-modal-overlay").classList.add("open");
  const today = new Date();
  document.getElementById("w-date").value = localDateKey(today);
  document.getElementById("w-time").value = today.toTimeString().slice(0,5);
  if (document.getElementById("exo-rows").children.length === 0){
    addExoRow(); addExoRow();
  }
  renderUsualSlotHint();
}

// Séance déjà faite un jour passé (sport.html?seance=AAAA-MM-JJ) : même formulaire, date remplie et « terminée » coché
function openPastWorkoutModal(key){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || "") || localDateKey(new Date(key + "T12:00:00")) !== key || key > localDateKey(new Date())) return;
  openWorkoutModal();
  document.getElementById("workout-modal-title").textContent = "Séance déjà faite";
  document.getElementById("workout-modal-submit").textContent = "Enregistrer la séance";
  document.getElementById("w-date").value = key;
  document.getElementById("w-time").value = "18:00";
  document.getElementById("w-completed").checked = true;
  document.getElementById("w-deload").checked = false;
}

// Date locale au format AAAA-MM-JJ (toISOString donnerait la date UTC, fausse après minuit en France)
function localDateKey(d){
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// ---------- créneau habituel : le jour et l'heure où l'utilisateur s'entraîne le plus souvent ----------
const DAY_NAMES_FR = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];

async function renderUsualSlotHint(){
  const hint = document.getElementById("usual-slot-hint");
  if (!hint) return;
  hint.innerHTML = "";
  if (!currentUser) return;

  const since = new Date();
  since.setDate(since.getDate() - 90);
  const { data } = await supabaseClient
    .from("workouts").select("scheduled_at")
    .eq("user_id", currentUser.id).eq("completed", true)
    .gte("scheduled_at", since.toISOString());

  const counts = {};
  (data || []).forEach(w => {
    if (!w.scheduled_at) return;
    const d = new Date(w.scheduled_at);
    const key = d.getDay() + "-" + d.getHours();
    counts[key] = (counts[key] || 0) + 1;
  });
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  // Il faut au moins deux séances au même créneau pour que ce soit une habitude
  if (!best || best[1] < 2) return;

  const [day, hour] = best[0].split("-").map(Number);
  const hh = String(hour).padStart(2, "0");
  hint.innerHTML = `<button type="button" class="usual-slot-btn" onclick="applyUsualSlot(${day}, ${hour})">
    <span>🕒 Ton créneau habituel : ${DAY_NAMES_FR[day]} vers ${hh}h</span><b>Utiliser</b>
  </button>`;
}

function applyUsualSlot(day, hour){
  // Prochaine date tombant sur ce jour de la semaine (aujourd'hui compris)
  const target = new Date();
  target.setDate(target.getDate() + ((day - target.getDay() + 7) % 7));
  document.getElementById("w-date").value = localDateKey(target);
  document.getElementById("w-time").value = String(hour).padStart(2, "0") + ":00";
}
function closeWorkoutModal(){
  document.getElementById("workout-modal-overlay").classList.remove("open");
  document.getElementById("w-id").value = "";
  document.getElementById("w-name").value = "";
  document.getElementById("w-type").value = "";
  document.getElementById("w-duration").value = "";
  document.getElementById("w-calories").value = "";
  document.getElementById("w-completed").checked = false;
  document.getElementById("w-deload").checked = false;
  document.getElementById("exo-rows").innerHTML = "";
  exoRowCount = 0;
  plannedSetsByRow = {};
  plannedBlocks = {};
  blockCounter = 0;
  cancelBlockGrouping();
}

async function editWorkout(workoutId){
  const hint = document.getElementById("usual-slot-hint");
  if (hint) hint.innerHTML = ""; // le créneau habituel ne sert que pour une nouvelle séance
  const { data: workout, error } = await supabaseClient
    .from("workouts").select("*").eq("id", workoutId).single();
  if (error || !workout){ alert("Impossible de charger cette séance."); return; }

  const { data: exercises } = await supabaseClient
    .from("exercises").select("*").eq("workout_id", workoutId).order("position", { ascending: true });

  document.getElementById("workout-modal-title").textContent = "Modifier la séance";
  document.getElementById("workout-modal-submit").textContent = "Enregistrer les modifications";
  document.getElementById("w-id").value = workout.id;
  document.getElementById("w-name").value = workout.name || "";
  document.getElementById("w-type").value = workout.workout_type || "";
  document.getElementById("w-duration").value = workout.duration_min || "";
  document.getElementById("w-calories").value = workout.calories_burned ? Math.round(kcalToDisplayEnergy(workout.calories_burned)) : "";
  document.getElementById("w-completed").checked = !!workout.completed;
  document.getElementById("w-deload").checked = !!workout.is_deload;
  setWorkoutNotes(workout.notes || "");
  if (typeof fvForm === "function"){ fvNote(workout, "friends_hidden"); fvForm(!!workout.friends_hidden); }
  if (workout.scheduled_at){
    const d = new Date(workout.scheduled_at);
    document.getElementById("w-date").value = localISODate(d);
    document.getElementById("w-time").value = d.toTimeString().slice(0,5);
  }

  document.getElementById("exo-rows").innerHTML = "";
  exoRowCount = 0;
  plannedBlocks = {};
  blockCounter = 0;
  const rowIdByExId = {};
  for (const ex of (exercises || [])){
    addExoRow();
    const id = "exo-row-" + (exoRowCount - 1);
    rowIdByExId[ex.id] = id;
    const row = document.getElementById(id);
    const select = row.querySelector(".exo-select");
    const customInput = row.querySelector(".exo-custom-input");
    if (ex.exercise_library_id && EXERCISE_LIBRARY.some(e => e.id === ex.exercise_library_id)){
      select.value = ex.exercise_library_id;
    } else {
      select.value = "__custom__";
      setCustomExo(row, true, ex.name || "");
    }

    const { data: existingSets } = await supabaseClient
      .from("workout_sets").select("*").eq("exercise_id", ex.id).order("set_number", { ascending: true });

    const plan = plannedSetsByRow[id];
    plan.rest = ex.rest_seconds || 90;
    const warmupSets = (existingSets || []).filter(s => s.is_warmup);
    const workingSets = (existingSets || []).filter(s => !s.is_warmup);
    const cardioOf = s => ({ dur: s.duration_sec != null ? Math.round(s.duration_sec / 6) / 10 : "", dist: s.distance_km ?? "" });
    if (warmupSets.length) plan.warmup = warmupSets.map(s => ({ reps: s.reps ?? "", weight: s.weight_kg ?? "", ...cardioOf(s) }));
    if (workingSets.length) plan.working = workingSets.map((s, i) => ({ reps: s.reps ?? "", weight: s.weight_kg ?? "", ...cardioOf(s), noRestBefore: i > 0 && !!s.no_rest_before }));

    const restInput = row.querySelector(".ecp-rest-row input");
    if (restInput) restInput.value = plan.rest;

    renderPlannedSetRows(id, true);
    renderPlannedSetRows(id, false);
    if (warmupSets.length){
      document.getElementById("warmup-table-" + id).style.display = "block";
      document.getElementById("warmup-toggle-" + id).textContent = "Masquer";
    }
  }
  if (!(exercises || []).length){ addExoRow(); addExoRow(); }

  // Reconstruction des groupes superset / circuit
  if ((exercises || []).some(e => e.block_id)){
    const { data: blocks } = await supabaseClient
      .from("workout_blocks").select("*").eq("workout_id", workoutId).order("position", { ascending: true });
    (blocks || []).forEach(b => {
      const rowIds = exercises
        .filter(e => e.block_id === b.id)
        .sort((x, y) => (x.block_order ?? 0) - (y.block_order ?? 0))
        .map(e => rowIdByExId[e.id]);
      if (rowIds.length >= 2){
        plannedBlocks["blk-" + (blockCounter++)] = { type: b.block_type, rest: b.rest_between_rounds ?? 90, rowIds };
      }
    });
  }
  renderAllBlockBadges();
  refreshFavButtons();

  document.getElementById("workout-modal-overlay").classList.add("open");
}

async function duplicateWorkout(workoutId){
  await editWorkout(workoutId);
  // On repart du même contenu, mais comme une nouvelle séance (pas une modification)
  document.getElementById("w-id").value = "";
  setWorkoutNotes(""); // la note reste attachée à la séance d'origine
  document.getElementById("workout-modal-title").textContent = "Dupliquer la séance";
  document.getElementById("workout-modal-submit").textContent = "Créer la séance";
  // La séance d'origine compte maintenant comme « dernière fois » : progression proposée à partir d'elle
  document.querySelectorAll("#exo-rows .exo-last").forEach(el => { el.dataset.name = ""; });
  refreshExoLastLines();
  const today = new Date();
  document.getElementById("w-date").value = localISODate(today);
  document.getElementById("w-time").value = today.toTimeString().slice(0, 5);
}

let plannedSetsByRow = {}; // { rowId: { rest: 90, warmup: [{reps,weight}], working: [{reps,weight}] } }

// Colonnes cardio d'une série prévue (durée saisie en minutes, gardée en secondes)
function cardioCols(s){
  const dur = s.dur != null && s.dur !== "" ? parseFloat(String(s.dur).replace(",", ".")) : NaN;
  const dist = s.dist != null && s.dist !== "" ? parseFloat(String(s.dist).replace(",", ".")) : NaN;
  return { duration_sec: isNaN(dur) ? null : Math.round(dur * 60), distance_km: isNaN(dist) ? null : dist };
}

function defaultPlanForRow(){
  return {
    rest: 90,
    warmup: [],
    working: [{ reps: "", weight: "", dur: "", dist: "" }, { reps: "", weight: "", dur: "", dist: "" }, { reps: "", weight: "", dur: "", dist: "" }],
    warmupVisible: true,
  };
}

function onExoSelectChange(selectEl){
  const row = selectEl.closest(".exo-row");
  delete row.dataset.muscle; // choix manuel : on oublie le groupe musculaire proposé par un programme
  setCustomExo(row, selectEl.value === "__custom__");
  refreshFavButtons();
  renderPlannedSetRows(row.id, true);
  renderPlannedSetRows(row.id, false);
}

// Cardio (course, vélo, rameur…) : on prévoit une durée et une distance au lieu de reps × kg
function rowIsCardio(id){
  const row = document.getElementById(id);
  if (!row) return false;
  const sel = row.querySelector(".exo-select");
  if (sel && sel.value === "__custom__") return row.querySelector(".exo-muscle-select").value === "Cardio";
  const lib = sel ? EXERCISE_LIBRARY.find(e => e.id === sel.value) : null;
  return lib ? lib.muscle_group === "Cardio" : row.dataset.muscle === "Cardio";
}
function onExoMuscleChange(el){
  const row = el.closest(".exo-row");
  renderPlannedSetRows(row.id, true);
  renderPlannedSetRows(row.id, false);
}

function addExoRow(){
  const id = "exo-row-" + (exoRowCount++);
  plannedSetsByRow[id] = defaultPlanForRow();
  const row = document.createElement("div");
  row.className = "exo-row";
  row.id = id;
  row.innerHTML = `
    <div class="block-badge" id="block-badge-${id}"></div>
    <div class="exo-row-top">
      <input type="checkbox" class="exo-select-check" title="Cocher pour grouper en superset / circuit">
      <select class="exo-select" hidden onchange="onExoSelectChange(this)">${exerciseSelectOptionsHtml()}</select>
      <button type="button" class="exo-pick" onclick="openExoPicker('${id}')">
        <span class="exo-pick-ic" aria-hidden="true">+</span>
        <span class="exo-pick-txt"><span class="exo-pick-name">Choisir un exercice…</span><span class="exo-pick-sub"></span></span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <input type="text" class="exo-custom-input" placeholder="Nom du nouvel exercice" aria-label="Nom du nouvel exercice" onchange="refreshFavButtons()">
      <select class="exo-muscle-select" aria-label="Muscle travaillé" onchange="onExoMuscleChange(this)">${muscleOptionsHtml("")}</select>
      <button type="button" class="exo-fav" onclick="toggleFavoriteExercise(this)" title="Ajouter aux favoris">☆</button>
      <button aria-label="Retirer cet exercice" type="button" class="exo-remove" onclick="removeExoRow('${id}')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>
    <button aria-label="Voir l'historique de cet exercice" type="button" class="exo-last btn-reset btn-block" onclick="openExerciseHistory(this.dataset.name)"></button>
    <button type="button" class="exo-config-toggle btn-reset btn-block" onclick="toggleExoConfig('${id}')">
      <span id="exo-summary-${id}">3 séries efficaces · 90s repos</span>
      <svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <div class="exo-config-panel" id="exo-config-${id}">
      <div class="ecp-rest-row">
        <label>Repos entre séries</label>
        <input type="number" min="0" step="5" value="90" onchange="setRest('${id}', this.value)">
        <span style="font-size:11.5px; color:var(--text-muted);">sec</span>
      </div>

      <div class="ecp-section">
        <div class="ecp-section-head">
          <div class="ecp-section-title">Séries d'échauffement</div>
          <button type="button" class="ecp-toggle-visibility" onclick="toggleWarmupVisibility('${id}')" id="warmup-toggle-${id}">Afficher</button>
        </div>
        <div id="warmup-table-${id}" style="display:none;">
          <div class="ecp-table-head"><div>Série</div><div class="h-a">Reps</div><div class="h-b">Kg</div><div></div><div></div></div>
          <div id="warmup-rows-${id}"></div>
          <button type="button" class="ecp-add-set" onclick="addPlannedSet('${id}', true)">+ Ajouter une série d'échauffement</button>
        </div>
      </div>

      <div class="ecp-section">
        <div class="ecp-section-head"><div class="ecp-section-title">Séries efficaces</div></div>
        <div class="ecp-table-head"><div>Série</div><div class="h-a">Reps</div><div class="h-b">Kg</div><div></div><div></div></div>
        <div id="working-rows-${id}"></div>
        <div class="ecp-hint">⚡ = dropset : la série s'enchaîne sans repos après la précédente</div>
        <button type="button" class="ecp-add-set" onclick="addPlannedSet('${id}', false)">+ Ajouter une série</button>
      </div>
    </div>`;
  document.getElementById("exo-rows").appendChild(row);
  renderPlannedSetRows(id, true);
  renderPlannedSetRows(id, false);
}

function toggleExoConfig(id){
  document.getElementById("exo-config-" + id).classList.toggle("open");
  document.querySelector(`#${id} .exo-config-toggle`).classList.toggle("open");
}

function toggleWarmupVisibility(id){
  const table = document.getElementById("warmup-table-" + id);
  const btn = document.getElementById("warmup-toggle-" + id);
  const nowVisible = table.style.display === "none";
  table.style.display = nowVisible ? "block" : "none";
  btn.textContent = nowVisible ? "Masquer" : "Afficher";
}

function setRest(id, value){
  plannedSetsByRow[id].rest = parseInt(value) || 90;
  updateExoSummary(id);
}

function addPlannedSet(id, isWarmup){
  const plan = plannedSetsByRow[id];
  (isWarmup ? plan.warmup : plan.working).push({ reps: "", weight: "" });
  if (isWarmup && plan.warmup.length === 1){
    document.getElementById("warmup-table-" + id).style.display = "block";
    document.getElementById("warmup-toggle-" + id).textContent = "Masquer";
  }
  renderPlannedSetRows(id, isWarmup);
  updateExoSummary(id);
  renderAllBlockBadges();
}

function removePlannedSet(id, isWarmup, index){
  const plan = plannedSetsByRow[id];
  (isWarmup ? plan.warmup : plan.working).splice(index, 1);
  if (!isWarmup && plan.working[0]) plan.working[0].noRestBefore = false;
  renderPlannedSetRows(id, isWarmup);
  updateExoSummary(id);
  renderAllBlockBadges();
}

// ---------- SUPERSET / CIRCUIT / DROPSET (planification) ----------
let plannedBlocks = {}; // { bid: { type: 'superset'|'circuit', rest: 90, rowIds: [...] } }
let blockCounter = 0;

function blockLabel(b){ return (b.type === "circuit" ? "Circuit " : "Superset ") + (b.letter || ""); }
function rowBlockId(rowId){
  return Object.keys(plannedBlocks).find(bid => plannedBlocks[bid].rowIds.includes(rowId)) || null;
}
// Un "tour" = une série efficace + ses éventuels dropsets enchaînés
function plannedRoundCount(rowId){
  const p = plannedSetsByRow[rowId];
  return p ? p.working.filter(s => !s.noRestBefore).length : 0;
}

function removeExoRow(id){
  const bid = rowBlockId(id);
  if (bid){
    const b = plannedBlocks[bid];
    b.rowIds = b.rowIds.filter(r => r !== id);
    if (b.rowIds.length < 2) delete plannedBlocks[bid];
  }
  delete plannedSetsByRow[id];
  document.getElementById(id).remove();
  renderAllBlockBadges();
}

function toggleDropset(id, index){
  const s = plannedSetsByRow[id].working[index];
  if (!s || index === 0) return;
  s.noRestBefore = !s.noRestBefore;
  renderPlannedSetRows(id, false);
  renderAllBlockBadges();
}

function selectedRowsForGrouping(){
  return Array.from(document.querySelectorAll("#exo-rows .exo-row"))
    .filter(r => r.querySelector(".exo-select-check").checked);
}

function openBlockGrouping(){
  const rows = selectedRowsForGrouping();
  if (rows.length < 2){
    alert("Coche au moins 2 exercices (case à gauche de chaque exercice) pour les grouper.");
    return;
  }
  if (rows.some(r => rowBlockId(r.id))){
    alert("Un des exercices cochés fait déjà partie d'un groupe. Dissocie-le d'abord.");
    return;
  }
  document.getElementById("block-type").value = rows.length === 2 ? "superset" : "circuit";
  document.getElementById("block-rounds").value = Math.max(1, ...rows.map(r => plannedRoundCount(r.id)));
  document.getElementById("block-count-lbl").textContent = `${rows.length} exercices cochés`;
  document.getElementById("block-config-panel").classList.add("open");
}

function cancelBlockGrouping(){
  document.getElementById("block-config-panel").classList.remove("open");
}

function confirmBlockGrouping(){
  const rows = selectedRowsForGrouping().filter(r => !rowBlockId(r.id));
  if (rows.length < 2){ cancelBlockGrouping(); return; }
  const type = document.getElementById("block-type").value === "circuit" ? "circuit" : "superset";
  const rounds = Math.max(1, parseInt(document.getElementById("block-rounds").value) || 3);
  const restVal = parseInt(document.getElementById("block-rest").value);
  const rest = isNaN(restVal) ? 90 : Math.max(0, restVal);

  // Les exercices d'un groupe se suivent dans la séance
  let anchor = rows[0];
  rows.slice(1).forEach(r => { anchor.after(r); anchor = r; });

  rows.forEach(r => {
    const plan = plannedSetsByRow[r.id];
    // On aligne le nombre de séries efficaces sur le nombre de tours
    while (plannedRoundCount(r.id) < rounds){
      const last = plan.working[plan.working.length - 1] || { reps: "", weight: "" };
      plan.working.push({ reps: last.reps, weight: last.weight });
    }
    while (plannedRoundCount(r.id) > rounds && plan.working.length > 1){
      const last = plan.working[plan.working.length - 1];
      if (last.reps !== "" || last.weight !== "") break; // on ne supprime jamais une série déjà remplie
      plan.working.pop();
    }
    renderPlannedSetRows(r.id, false);
    r.querySelector(".exo-select-check").checked = false;
  });

  plannedBlocks["blk-" + (blockCounter++)] = { type, rest, rowIds: rows.map(r => r.id) };
  cancelBlockGrouping();
  renderAllBlockBadges();
}

function ungroupBlock(bid){
  delete plannedBlocks[bid];
  renderAllBlockBadges();
}

function renderAllBlockBadges(){
  const rows = Array.from(document.querySelectorAll("#exo-rows .exo-row"));
  const firstIdx = bid => rows.findIndex(r => plannedBlocks[bid].rowIds.includes(r.id));
  Object.keys(plannedBlocks)
    .sort((a, b) => firstIdx(a) - firstIdx(b))
    .forEach((bid, i) => { plannedBlocks[bid].letter = String.fromCharCode(65 + i); });

  rows.forEach(r => {
    const badge = document.getElementById("block-badge-" + r.id);
    if (!badge) return;
    const bid = rowBlockId(r.id);
    r.classList.toggle("in-block", !!bid);
    if (!bid){ badge.className = "block-badge"; badge.innerHTML = ""; return; }
    const b = plannedBlocks[bid];
    const rounds = Math.max(1, ...b.rowIds.map(id => plannedRoundCount(id)));
    badge.className = "block-badge show " + b.type;
    badge.innerHTML = `<span>🔗 ${blockLabel(b)} · ${b.rowIds.indexOf(r.id) + 1}/${b.rowIds.length} · ${rounds} tour${rounds > 1 ? "s" : ""} · ${b.rest}s entre les tours</span>
      <button type="button" onclick="ungroupBlock('${bid}')">Dissocier</button>`;
  });
}

function updatePlannedSetField(id, isWarmup, index, field, value){
  plannedSetsByRow[id][isWarmup ? "warmup" : "working"][index][field] = value;
  if (field === "reps" || field === "weight") updateExoSummary(id);
}

function renderPlannedSetRows(id, isWarmup){
  const plan = plannedSetsByRow[id];
  const list = isWarmup ? plan.warmup : plan.working;
  const container = document.getElementById((isWarmup ? "warmup-rows-" : "working-rows-") + id);
  container.innerHTML = "";
  const cardio = rowIsCardio(id);
  const table = container.parentElement;
  if (table){
    const ha = table.querySelector(".h-a"), hb = table.querySelector(".h-b");
    if (ha) ha.textContent = cardio ? "Min" : "Reps";
    if (hb) hb.textContent = cardio ? "Km" : "Kg";
  }
  list.forEach((s, i) => {
    const row = document.createElement("div");
    row.className = "ecp-set-row";
    const inputs = cardio ? `
      <input type="number" min="0" step="any" inputmode="decimal" placeholder="30" value="${s.dur ?? ""}" aria-label="Durée en minutes"
             onchange="updatePlannedSetField('${id}', ${isWarmup}, ${i}, 'dur', this.value)">
      <input type="number" min="0" step="any" inputmode="decimal" placeholder="5" value="${s.dist ?? ""}" aria-label="Distance en km"
             onchange="updatePlannedSetField('${id}', ${isWarmup}, ${i}, 'dist', this.value)">` : `
      <input type="number" min="0" inputmode="numeric" placeholder="10" value="${s.reps}"
             onchange="updatePlannedSetField('${id}', ${isWarmup}, ${i}, 'reps', this.value)">
      <input type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="${s.weight}"
             onchange="updatePlannedSetField('${id}', ${isWarmup}, ${i}, 'weight', this.value)">`;
    row.innerHTML = `
      <div class="ecp-set-num">${i + 1}</div>${inputs}
      ${(!isWarmup && i > 0)
        ? `<button type="button" class="dropset-toggle ${s.noRestBefore ? "active" : ""}" title="Dropset : enchaîner cette série sans repos après la précédente" onclick="toggleDropset('${id}', ${i})">⚡</button>`
        : `<div></div>`}
      <button aria-label="Retirer cette série" type="button" class="ecp-set-remove" onclick="removePlannedSet('${id}', ${isWarmup}, ${i})">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>`;
    container.appendChild(row);
  });
  updateExoSummary(id);
}

function updateExoSummary(id){
  const el = document.getElementById("exo-summary-" + id);
  if (!el) return;
  const plan = plannedSetsByRow[id];
  const warmupTxt = plan.warmup.length ? `${plan.warmup.length} échauffement + ` : "";
  const drops = plan.working.filter(s => s.noRestBefore).length;
  el.textContent = `${warmupTxt}${plan.working.length} série${plan.working.length > 1 ? "s" : ""} efficace${plan.working.length > 1 ? "s" : ""} · ${plan.rest}s repos${drops ? ` · ⚡ ${drops} dropset` : ""}`;
}

// Empêche un double envoi et affiche toujours un message en cas de souci
// (avant : une erreur imprévue laissait le bouton sans effet, sans rien dire)
let workoutSubmitting = false;
async function submitWorkout(e){
  e.preventDefault();
  if (workoutSubmitting) return;
  const btn = document.getElementById("workout-modal-submit");
  const btnLabel = btn.textContent;
  workoutSubmitting = true;
  btn.disabled = true;
  btn.textContent = "Enregistrement…";
  try {
    await saveWorkoutForm();
  } catch (err){
    console.error(err);
    appAlert("La séance n'a pas pu être enregistrée : " + (err && err.message ? err.message : err) + ". Vérifie ta connexion puis réessaie : ce que tu as saisi est toujours là.");
  } finally {
    workoutSubmitting = false;
    btn.disabled = false;
    btn.textContent = btnLabel;
  }
}

async function saveWorkoutForm(){
  const editId = document.getElementById("w-id").value;
  const name = document.getElementById("w-name").value.trim();
  const type = document.getElementById("w-type").value.trim();
  const duration = parseInt(document.getElementById("w-duration").value) || null;
  const caloriesInput = parseInt(document.getElementById("w-calories").value) || null;
  const calories = caloriesInput != null ? Math.round(displayEnergyToKcal(caloriesInput)) : null;
  const date = document.getElementById("w-date").value;
  const time = document.getElementById("w-time").value;
  const when = new Date(`${date}T${time || "12:00"}`);
  if (!date || isNaN(when)){ appAlert("Indique une date valide pour la séance."); return; }
  const scheduledAt = when.toISOString();
  const isDeload = document.getElementById("w-deload").checked;
  const isCompleted = document.getElementById("w-completed").checked;
  const notesEl = document.getElementById("w-notes");
  const notes = notesEl.value.trim().slice(0, 1000);
  // La note n'est envoyée que si elle existe ou existait (séance modifiée) : rien ne change pour les autres
  const notesField = (notes || notesEl.dataset.had === "1") ? { notes: notes || null } : {};
  if (typeof fvField === "function") Object.assign(notesField, fvField("w-hidden")); // cachée à mes amis (friend-view.js)

  let workout;
  let oldExerciseIds = [], oldBlockIds = [];
  if (editId){
    const { data, error } = await supabaseClient
      .from("workouts")
      .update({ name, workout_type: type || null, duration_min: duration, calories_burned: calories, scheduled_at: scheduledAt, is_deload: isDeload, completed: isCompleted, ...notesField })
      .eq("id", editId)
      .select().single();
    if (error){ appAlert("Erreur : " + error.message); return; }
    workout = data;
    // On repart des exercices actuels du formulaire. Les anciens ne sont supprimés
    // qu'une fois les nouveaux bien enregistrés (sinon une coupure réseau vidait la séance).
    const [{ data: oldEx }, { data: oldBlocks }] = await Promise.all([
      supabaseClient.from("exercises").select("id").eq("workout_id", editId),
      supabaseClient.from("workout_blocks").select("id").eq("workout_id", editId),
    ]);
    oldExerciseIds = (oldEx || []).map(x => x.id);
    oldBlockIds = (oldBlocks || []).map(x => x.id);
  } else {
    const { data, error } = await supabaseClient
      .from("workouts")
      .insert({
        user_id: currentUser.id,
        name, workout_type: type || null,
        duration_min: duration, calories_burned: calories,
        scheduled_at: scheduledAt, completed: isCompleted, is_deload: isDeload, ...notesField
      })
      .select().single();
    if (error){ alert("Erreur : " + error.message); return; }
    workout = data;
  }

  const exoRows = Array.from(document.querySelectorAll(".exo-row"));
  const exercisesToInsert = [];
  const rowIdByIndex = [];

  for (const row of exoRows){
    const rowId = row.id;
    const plan = plannedSetsByRow[rowId];
    const select = row.querySelector(".exo-select");
    const customInput = row.querySelector(".exo-custom-input");

    let libraryId = null;
    let exName = "";

    if (select.value === "__custom__"){
      exName = customInput.value.trim();
      if (!exName) continue;
      // Un exercice du même nom existe déjà : on le réutilise au lieu d'en créer un double
      // Nom déjà dans la bibliothèque (en français, ou nom anglais d'un exercice commun) : on le réutilise
      const same = EXERCISE_LIBRARY.find(e => e.name.trim().toLowerCase() === exName.toLowerCase())
        || (window.i18nLang === "en" && EXERCISE_LIBRARY.find(e => !e.user_id && e.name_en && e.name_en.trim().toLowerCase() === exName.toLowerCase()));
      if (same){ libraryId = same.id; exName = same.name; }
      else {
      const { data: newLib, error: libErr } = await supabaseClient
        .from("exercise_library")
        .insert({ user_id: currentUser.id, name: exName, muscle_group: row.querySelector(".exo-muscle-select").value || row.dataset.muscle || "Autre" })
        .select().single();
      if (libErr){ alert("Erreur création exercice : " + libErr.message); continue; }
      libraryId = newLib.id;
      EXERCISE_LIBRARY.push(newLib);
      }
    } else if (select.value){
      libraryId = select.value;
      const found = EXERCISE_LIBRARY.find(e => e.id === libraryId);
      exName = found ? found.name : "Exercice";
    } else {
      continue;
    }

    const workingCount = plan.working.filter(s => s.reps || s.weight).length || plan.working.length;
    const firstWorking = plan.working[0] || {};

    exercisesToInsert.push({
      workout_id: workout.id,
      exercise_library_id: libraryId,
      name: exName,
      sets: workingCount || null,
      reps: firstWorking.reps ? parseInt(firstWorking.reps) : null,
      rest_seconds: plan.rest || 90,
      position: exercisesToInsert.length,
      done: false
    });
    rowIdByIndex.push(rowId);
  }

  // Groupes superset / circuit : on crée d'abord les blocs, puis on y rattache les exercices
  let anyBlock = false;
  const blockDefs = Object.values(plannedBlocks)
    .map(b => ({ b, idxs: b.rowIds.map(r => rowIdByIndex.indexOf(r)).filter(i => i >= 0).sort((x, y) => x - y) }))
    .filter(x => x.idxs.length >= 2)
    .sort((x, y) => x.idxs[0] - y.idxs[0]);
  for (let bi = 0; bi < blockDefs.length; bi++){
    const { b, idxs } = blockDefs[bi];
    const rounds = Math.max(1, ...b.rowIds.map(r => plannedRoundCount(r)));
    const { data: blockRow, error: blockErr } = await supabaseClient
      .from("workout_blocks")
      .insert({ workout_id: workout.id, block_type: b.type, rounds, rest_between_rounds: b.rest, position: bi })
      .select().single();
    if (blockErr){
      alert("Groupe superset/circuit non enregistré (schema_v21.sql a-t-il bien été exécuté dans Supabase ?) : " + blockErr.message);
      break;
    }
    anyBlock = true;
    idxs.forEach((exIdx, order) => {
      exercisesToInsert[exIdx].block_id = blockRow.id;
      exercisesToInsert[exIdx].block_order = order;
    });
  }
  if (anyBlock){
    exercisesToInsert.forEach(ex => {
      if (!("block_id" in ex)){ ex.block_id = null; ex.block_order = null; }
    });
  }

  if (exercisesToInsert.length){
    const { data: insertedExercises, error: exoError } = await supabaseClient
      .from("exercises").insert(exercisesToInsert).select();
    if (exoError){
      if (!editId) await supabaseClient.from("workouts").delete().eq("id", workout.id);
      throw new Error("exercices non enregistrés (" + exoError.message + ")");
    } else {
      const setsToInsert = [];
      insertedExercises.forEach((ex, idx) => {
        const plan = plannedSetsByRow[rowIdByIndex[idx]];
        if (!plan) return;
        plan.warmup.forEach((s, i) => {
          setsToInsert.push({
            exercise_id: ex.id, set_number: i + 1, is_warmup: true,
            weight_kg: s.weight !== "" ? parseFloat(s.weight) : null,
            reps: s.reps !== "" ? parseInt(s.reps) : null,
            ...cardioCols(s),
            completed: isCompleted,
            completed_at: isCompleted ? scheduledAt : null,
            no_rest_before: false
          });
        });
        plan.working.forEach((s, i) => {
          setsToInsert.push({
            exercise_id: ex.id, set_number: i + 1, is_warmup: false,
            weight_kg: s.weight !== "" ? parseFloat(s.weight) : null,
            reps: s.reps !== "" ? parseInt(s.reps) : null,
            ...cardioCols(s),
            completed: isCompleted,
            completed_at: isCompleted ? scheduledAt : null,
            no_rest_before: i > 0 && !!s.noRestBefore
          });
        });
      });
      // Sans cardio, on n'envoie pas les colonnes de schema_v34
      if (!setsToInsert.some(s => s.distance_km != null || s.duration_sec != null)) setsToInsert.forEach(s => { delete s.distance_km; delete s.duration_sec; });
      // Sans dropset, on n'envoie pas la colonne (la séance reste compatible même sans schema_v21)
      if (!setsToInsert.some(s => s.no_rest_before)) setsToInsert.forEach(s => { delete s.no_rest_before; });
      if (setsToInsert.length){
        const { error: setsError } = await supabaseClient.from("workout_sets").insert(setsToInsert);
        if (setsError){
          // On retire les exercices tout juste ajoutés : l'ancienne version de la séance reste intacte
          await supabaseClient.from("exercises").delete().in("id", insertedExercises.map(x => x.id));
          if (!editId) await supabaseClient.from("workouts").delete().eq("id", workout.id);
          throw new Error("séries non enregistrées (" + setsError.message + ")");
        }
      }
    }
  }

  EXO_LAST_DONE = null; // les « récents » du menu d'exercices seront recalculés
  // Tout est bien enregistré : on retire l'ancienne version des exercices
  if (oldExerciseIds.length) await supabaseClient.from("exercises").delete().in("id", oldExerciseIds);
  if (oldBlockIds.length) await supabaseClient.from("workout_blocks").delete().in("id", oldBlockIds);

  // XP : séance d'aujourd'hui ou de la veille ; remplir un passé plus ancien n'en donne pas (chantier 57)
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  if (isCompleted && localDateKey(when) >= localDateKey(yesterday)){
    awardXp("workout_completed", workout.id, 50);
  }

  closeWorkoutModal();
  pageTabShow("seance"); // on voit la séance qui vient d'être enregistrée
  loadSport();
}


// ---------- MENU DE CHOIX D'EXERCICE (fenêtre aux couleurs de l'appli) ----------
// La liste déroulante d'origine reste cachée dans chaque ligne : elle garde la valeur choisie
// (le reste du code continue de la lire). Ce menu ne fait que la remplir joliment.
let pickerRowId = null;
let pickerFilter = "Récents";
let pickerNewMuscle = "";
let EXO_LAST_DONE = null; // { nom en minuscules : Date de la dernière séance faite }

const pickerNorm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Libellé du bouton d'une ligne : nom de l'exercice + son muscle
function syncExoPick(row){
  const btn = row.querySelector(".exo-pick");
  if (!btn) return;
  const val = row.querySelector(".exo-select").value;
  const nameEl = btn.querySelector(".exo-pick-name");
  const subEl = btn.querySelector(".exo-pick-sub");
  const ic = btn.querySelector(".exo-pick-ic");
  const ex = val && val !== "__custom__" ? EXERCISE_LIBRARY.find(e => e.id === val) : null;
  btn.classList.toggle("empty", !val);
  if (ex){
    nameEl.textContent = libName(ex);
    subEl.textContent = ex.muscle_group || "";
    ic.textContent = muscleAbbr(ex.muscle_group);
  } else if (val === "__custom__"){
    nameEl.textContent = (row.querySelector(".exo-custom-input").value || "").trim() || "Nouvel exercice";
    subEl.textContent = "Nouvel exercice";
    ic.textContent = "+";
  } else {
    nameEl.textContent = "Choisir un exercice…";
    subEl.textContent = "";
    ic.textContent = "+";
  }
}

function muscleAbbr(m){
  if (!m) return "•";
  return m.normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 3).toUpperCase();
}

// Date de la dernière séance faite pour chaque exercice (une seule requête, gardée en mémoire)
async function loadExoLastDone(){
  if (EXO_LAST_DONE) return EXO_LAST_DONE;
  const { data } = await supabaseClient
    .from("exercises")
    .select("name, workouts!inner(scheduled_at, completed, user_id)")
    .eq("workouts.user_id", currentUser.id)
    .eq("workouts.completed", true);
  const map = {};
  (data || []).forEach(e => {
    const d = e.workouts && e.workouts.scheduled_at ? new Date(e.workouts.scheduled_at) : null;
    const k = pickerNorm(e.name);
    if (d && (!map[k] || d > map[k])) map[k] = d;
  });
  EXO_LAST_DONE = map;
  return map;
}

// Un exercice par nom (les doublons d'un même nom ne s'affichent qu'une fois, le tien en priorité)
function pickerLibrary(){
  const byName = Object.create(null);
  EXERCISE_LIBRARY.forEach(ex => {
    const k = pickerNorm(ex.name);
    if (!byName[k] || (!byName[k].user_id && ex.user_id) || FAVORITE_EXERCISE_IDS.has(ex.id)) byName[k] = ex;
  });
  return Object.values(byName);
}

// onPick = { lib(id), create(nom, muscle) } : choix rendu à l'appelant (séance en cours, live-edit.js) au lieu d'une ligne du formulaire
let pickerOnPick = null;
function openExoPicker(rowId, onPick){
  pickerRowId = rowId;
  pickerOnPick = onPick || null;
  pickerNewMuscle = "";
  const q = document.getElementById("exo-picker-q");
  q.value = "";
  pickerFilter = EXO_LAST_DONE && !Object.keys(EXO_LAST_DONE).length ? "Tous" : "Récents";
  document.getElementById("exo-picker-overlay").classList.add("open");
  drawExoPicker();
  loadExoLastDone().then(() => {
    if (!EXO_LAST_DONE || !Object.keys(EXO_LAST_DONE).length){ if (pickerFilter === "Récents") pickerFilter = "Tous"; }
    drawExoPicker();
  });
  // Sur ordinateur, on peut taper tout de suite ; sur téléphone on évite d'ouvrir le clavier d'office
  if (window.matchMedia("(hover: hover)").matches) setTimeout(() => q.focus(), 50);
}

function closeExoPicker(){
  document.getElementById("exo-picker-overlay").classList.remove("open");
  pickerRowId = null; pickerOnPick = null;
}

function drawExoPicker(){
  const lib = pickerLibrary();
  const last = EXO_LAST_DONE || {};
  // « Pectoraux / Triceps » se trouve sous Pectoraux et sous Triceps (muscleParts, exo-match.js)
  const groupsOf = e => { const m = muscleParts(e.muscle_group); return m.length ? m : ["Autre"]; };
  const present = new Set(lib.flatMap(groupsOf));
  const muscles = [...MUSCLE_GROUPS.filter(m => present.has(m)), ...[...present].filter(m => !MUSCLE_GROUPS.includes(m)).sort()];
  const filters = ["Récents", "⭐ Favoris", "Tous", ...muscles];
  document.getElementById("exo-picker-filters").innerHTML = filters.map(f =>
    `<button type="button" aria-pressed="${f === pickerFilter}" data-f="${escHtml(f)}">${escHtml(f)}</button>`).join("");

  const raw = document.getElementById("exo-picker-q").value.trim();
  const q = pickerNorm(raw);
  const words = q.split(/\s+/).filter(Boolean);
  let list;
  if (words.length){
    list = lib.filter(e => words.every(w => pickerNorm(e.name + " " + (window.i18nLang === "en" && !e.user_id && e.name_en ? e.name_en + " " : "") + (e.muscle_group || "") + " " + (e.equipment || "") + " " + exoAliases(e.name) + (window.i18nLang === "en" ? " " + t(e.muscle_group || "") : "")).includes(w)));
    // Nom exact, puis noms qui commencent par la recherche, puis les autres
    const rank = e => { const n = pickerNorm(libName(e)); return n === q ? 0 : n.startsWith(q) ? 1 : n.startsWith(words[0]) ? 2 : 3; };
    list.sort((a, b) => rank(a) - rank(b) || libName(a).localeCompare(libName(b), "fr"));
  } else if (pickerFilter === "Récents"){
    list = lib.filter(e => last[pickerNorm(e.name)]).sort((a, b) => last[pickerNorm(b.name)] - last[pickerNorm(a.name)]).slice(0, 15);
  } else if (pickerFilter === "⭐ Favoris"){
    list = lib.filter(e => FAVORITE_EXERCISE_IDS.has(e.id)).sort((a, b) => libName(a).localeCompare(libName(b), "fr"));
  } else if (pickerFilter === "Tous"){
    list = lib.slice().sort((a, b) => (a.muscle_group || "").localeCompare(b.muscle_group || "", "fr") || libName(a).localeCompare(libName(b), "fr"));
  } else {
    list = lib.filter(e => groupsOf(e).includes(pickerFilter)).sort((a, b) => libName(a).localeCompare(libName(b), "fr"));
  }

  const currentVal = pickerRowId ? (document.querySelector(`#${pickerRowId} .exo-select`) || {}).value : "";
  let html = list.map(e => {
    const d = last[pickerNorm(e.name)];
    const isFav = FAVORITE_EXERCISE_IDS.has(e.id);
    return `<div class="xp-item${e.id === currentVal ? " current" : ""}">
      <button type="button" class="xp-pick btn-reset" data-id="${escHtml(e.id)}">
        <span class="xp-ic" aria-hidden="true">${escHtml(muscleAbbr(e.muscle_group))}</span>
        <span class="xp-txt"><span class="xp-nm" translate="no">${escHtml(libName(e))}</span>
        <span class="xp-sub">${escHtml(e.muscle_group || "Autre")}${d ? " · Dernière fois : " + escHtml(histShortDate(d)) : ""}</span></span>
      </button>
      <button type="button" class="xp-star btn-reset" data-fav="${escHtml(e.id)}" aria-pressed="${isFav}" aria-label="${isFav ? "Retirer des favoris" : "Ajouter aux favoris"} : ${escHtml(libName(e))}">${isFav ? "★" : "☆"}</button>
    </div>`;
  }).join("");
  if (!list.length){
    html = `<div class="xp-empty">${words.length ? "Aucun exercice ne correspond."
      : pickerFilter === "⭐ Favoris" ? "Pas encore de favori : touche l'étoile ☆ d'un exercice."
      : pickerFilter === "Récents" ? "Aucun exercice fait pour l'instant." : "Aucun exercice."}</div>`;
  }
  // Créer un exercice à partir de ce qui est tapé (s'il n'existe pas déjà)
  if (raw && !lib.some(e => pickerNorm(e.name) === q || pickerNorm(libName(e)) === q)){
    html += `<div class="xp-create">
      <div class="xp-create-t">+ Créer « ${escHtml(raw)} »</div>
      <div class="xp-sub">Quel muscle travaille-t-il ?</div>
      <div class="xp-musc">${MUSCLE_GROUPS.map(m => `<button type="button" data-m="${escHtml(m)}" aria-pressed="${m === pickerNewMuscle}">${escHtml(m)}</button>`).join("")}</div>
      <button type="button" class="xp-create-btn" data-create="1" ${pickerNewMuscle ? "" : "disabled"}>Ajouter cet exercice</button>
    </div>`;
  } else if (!raw){
    html += `<div class="xp-hint">Ton exercice n'est pas dans la liste ? Tape son nom dans la recherche pour le créer.</div>`;
  }
  document.getElementById("exo-picker-list").innerHTML = html;
}

function pickExercise(libId){
  if (pickerOnPick){ const f = pickerOnPick; closeExoPicker(); f.lib(libId); return; }
  const row = pickerRowId && document.getElementById(pickerRowId);
  if (!row) return closeExoPicker();
  const select = row.querySelector(".exo-select");
  select.value = libId;
  closeExoPicker();
  onExoSelectChange(select);
}

function pickNewExercise(name, muscle){
  if (pickerOnPick){ const f = pickerOnPick; closeExoPicker(); f.create(name, muscle); return; }
  const row = pickerRowId && document.getElementById(pickerRowId);
  if (!row) return closeExoPicker();
  const select = row.querySelector(".exo-select");
  select.value = "__custom__";
  closeExoPicker();
  onExoSelectChange(select);
  setCustomExo(row, true, name, muscle);
  refreshFavButtons();
}

document.addEventListener("DOMContentLoaded", () => {
  const ov = document.getElementById("exo-picker-overlay");
  if (!ov) return;
  ov.addEventListener("click", e => { if (e.target === ov) closeExoPicker(); });
  document.getElementById("exo-picker-q").addEventListener("input", () => { pickerNewMuscle = ""; drawExoPicker(); });
  document.getElementById("exo-picker-filters").addEventListener("click", e => {
    const b = e.target.closest("button[data-f]"); if (!b) return;
    pickerFilter = b.dataset.f;
    document.getElementById("exo-picker-q").value = "";
    drawExoPicker();
  });
  document.getElementById("exo-picker-list").addEventListener("click", async e => {
    const star = e.target.closest("[data-fav]");
    if (star){
      await toggleFavoriteById(star.dataset.fav);
      drawExoPicker();
      return;
    }
    const pick = e.target.closest("[data-id]");
    if (pick){ pickExercise(pick.dataset.id); return; }
    const m = e.target.closest("[data-m]");
    if (m){ pickerNewMuscle = m.dataset.m; drawExoPicker(); return; }
    if (e.target.closest("[data-create]") && pickerNewMuscle){
      pickNewExercise(document.getElementById("exo-picker-q").value.trim(), pickerNewMuscle);
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && ov.classList.contains("open")) closeExoPicker();
  });
});
