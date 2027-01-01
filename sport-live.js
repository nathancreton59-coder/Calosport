// Calosport — page Sport : séance en cours (mode live) : pré-remplissage, suggestion de charge,
// ressenti (RPE), chronomètre, validation des séries, repos, écran de fin.

// ---------- MODE LIVE ----------
let live = null;

function formatTime(sec){
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function launchLiveSession(){
  if (!currentWorkoutExercises.length){
    alert("Ajoute au moins un exercice à cette séance avant de la démarrer.");
    return;
  }

  const exercisesData = [];
  for (const ex of currentWorkoutExercises){
    const { data: existingSets } = await supabaseClient
      .from("workout_sets").select("*").eq("exercise_id", ex.id)
      .order("is_warmup", { ascending: false })
      .order("set_number", { ascending: true });

    let loggedSets;
    if (existingSets && existingSets.length){
      loggedSets = existingSets.map(s => ({
        set_number: s.set_number, weight_kg: s.weight_kg, reps: s.reps,
        completed: !!s.completed, dbId: s.id, isWarmup: !!s.is_warmup,
        noRestBefore: !s.is_warmup && !!s.no_rest_before, rpe: s.rpe ?? null,
        distance_km: s.distance_km ?? null, duration_sec: s.duration_sec ?? null
      }));
    } else {
      loggedSets = Array.from({ length: Math.max(ex.sets || 1, 1) }, (_, i) => ({
        set_number: i + 1, weight_kg: null, reps: ex.reps || null, completed: false, dbId: null, isWarmup: false
      }));
    }
    exercisesData.push({
      id: ex.id, name: ex.name, libId: ex.exercise_library_id || null,
      cardio: ex.cardio ?? liveIsCardio(ex.exercise_library_id, ex.name), rest_seconds: ex.rest_seconds || 90, loggedSets,
      blockId: (ex.block_id && currentWorkoutBlocks[ex.block_id]) ? ex.block_id : null,
      blockOrder: ex.block_order ?? 0
    });
  }

  // Forme du jour (readiness.js) : demandée seulement au tout début d'une séance (aucune série validée)
  let readiness = null;
  if (typeof readinessAsk === "function" && !currentWorkout.trial && !exercisesData.some(e => e.loggedSets.some(x => x.completed))){
    readiness = await readinessAsk(currentWorkout);
  }

  // Dernière séance de chaque exercice (hors séance en cours), affichée sous le nom de l'exercice
  const lastByName = Object.create(null), pastByName = Object.create(null);
  await Promise.all(exercisesData.map(async e => {
    const sessions = await loadExerciseHistory(e.name);
    // Les séances en circuit (plus de 8 séries du même exercice) ne servent pas de « dernière fois »
    pastByName[e.name] = sessions.filter(s => s.workoutId !== currentWorkout.id && effSets(s).length <= 8);
    lastByName[e.name] = pastByName[e.name][0] || null;
  }));

  // Records d'avant la séance, par exercice : charge max, 1RM estimé, volume d'une séance
  const priorRecords = Object.create(null), priorE1rm = Object.create(null), priorVolume = Object.create(null);
  exercisesData.forEach(e => {
    const past = pastByName[e.name] || [];
    priorRecords[e.name] = Math.max(0, ...past.map(se => se.topKg || 0));
    priorE1rm[e.name] = Math.max(0, ...past.map(se => se.e1rm || 0));
    priorVolume[e.name] = Math.max(0, ...past.map(se => se.volume || 0));
  });

  // Ordre choisi avec « Machine occupée », s'il y en a un (machine-busy.js)
  const kept = typeof busyRestore === "function" ? busyRestore(currentWorkout, exercisesData) : { exercises: exercisesData, idx: 0, later: [] };

  live = {
    workout: currentWorkout, lastByName,
    exercises: kept.exercises,
    currentExoIndex: kept.idx, postponed: kept.later,
    phase: "log",
    startTime: new Date(), endTime: null,
    exoMs: {}, exoCur: null, exoSince: Date.now(),
    timer: null, restRemaining: 0, restTotal: 0,
    priorRecords, priorE1rm, priorVolume, newRecordAwarded: Object.create(null), recordsBroken: Object.create(null),
    suggestions: Object.create(null), rpeQueue: [], rpeAsked: Object.create(null),
    blocks: currentWorkoutBlocks, nextExoIdx: 0, restLabel: ""
  };

  // Suggestion de charge + pré-remplissage à partir de la dernière séance de chaque exercice.
  // Une série déjà validée, ou une charge que tu as saisie toi-même, n'est jamais modifiée.
  // Semaine de décharge acceptée (deload.js) : la séance du jour passe en décharge
  if (!live.workout.is_deload && !live.workout.completed && typeof deloadActive === "function" && deloadActive()){
    live.workout.is_deload = true;
    supabaseClient.from("workouts").update({ is_deload: true }).eq("id", live.workout.id).then(() => {});
  }
  const isDeload = !!live.workout.is_deload;
  live.exercises.forEach(exo => {
    const last = live.lastByName[exo.name];
    if (!last || !last.sets.length) return;

    const plannedReps = exo.loggedSets.filter(s => !s.isWarmup && s.reps != null).map(s => s.reps);
    // Si tu as déjà prévu plus lourd que la dernière fois, la suggestion n'a plus lieu d'être
    const plannedTop = Math.max(0, ...exo.loggedSets.filter(s => !s.isWarmup && s.weight_kg != null).map(s => s.weight_kg));
    // Progression automatique (reps puis poids) ; semaine de décharge : moins de séries, charge -10 %
    let sug = null;
    if (isDeload){
      sug = deloadProposal(pastByName[exo.name], exo.loggedSets.filter(s => !s.isWarmup).length, exo.name);
      if (sug) live.suggestions[exo.name] = sug;
    } else {
      sug = computeProgression(pastByName[exo.name], muscleOfExercise(exo.name), exo.loggedSets.filter(s => !s.isWarmup).length, exo.name);
      if (sug && plannedTop > sug.topKg + 0.01) sug = null; // tu as déjà prévu plus lourd : pas de conseil
      if (sug) live.suggestions[exo.name] = sug;
    }

    // Séance refaite ou dupliquée : les séries sont la copie exacte de la dernière fois → on les fait progresser
    const work = exo.loggedSets.filter(s => !s.isWarmup);
    const copied = sug && work.every(s => !s.completed && !s.noRestBefore)
      && setsCopyLastSession(work.map(s => ({ reps: s.reps, kg: s.weight_kg })), last);
    let rank = 0; // rang parmi les séries efficaces
    exo.loggedSets.forEach(s => {
      if (s.isWarmup) return;
      const ref = last.sets[Math.min(rank, last.sets.length - 1)];
      const target = sug && sug.sets && sug.sets.length ? sug.sets[Math.min(rank, sug.sets.length - 1)] : null;
      rank++;
      if (s.completed || !ref) return;
      if (copied && target){
        if (target.kg > 0) s.weight_kg = target.kg;
        s.reps = target.reps;
        exo.prefilled = true;
        sug.applied = true;
        return;
      }
      if (s.weight_kg == null && ref.kg != null){
        // La charge proposée (décharge : -10 %), sinon celle de la dernière fois
        s.weight_kg = target && target.kg > 0 ? target.kg : ref.kg;
        exo.prefilled = true;
        if (sug && target) sug.applied = true;
      }
      if (s.reps == null) s.reps = target ? target.reps : ref.reps;
    });
  });

  // Forme basse : séance allégée (-1 série ou -10 % de charge) si tu l'as choisi
  if (readiness && readiness.lighten) readinessApply(live, readiness.lighten);

  // « J'ai peu de temps » (short-session.js)
  if (typeof ssApply === "function") ssApply(live);

  document.getElementById("live-overlay").classList.add("open");
  liveWakeLock(true);
  renderLiveBody();
  startLiveClock();
  if (typeof duoRefresh === "function"){ duoRefresh(); duoSchedule(); } // séance à deux (duo.js)
}

// ---------- écran toujours allumé pendant la séance (chantier 55) ----------
// Le navigateur relâche le verrou dès que la page est cachée : on le redemande au retour.
let liveWake = null, liveWakeOn = false;
async function liveWakeLock(on){
  liveWakeOn = on;
  try {
    if (!on){ const w = liveWake; liveWake = null; if (w) await w.release(); return; }
    if (!("wakeLock" in navigator) || document.hidden || (liveWake && !liveWake.released)) return;
    const w = await navigator.wakeLock.request("screen");
    // séance quittée pendant la demande, ou verrou déjà obtenu par un autre appel : on rend celui-ci
    if (!liveWakeOn || (liveWake && !liveWake.released)) await w.release(); else liveWake = w;
  } catch (e) {} // refusé (batterie faible…) : l'écran s'éteint comme d'habitude
}
document.addEventListener("visibilitychange", () => { if (liveWakeOn && !document.hidden) liveWakeLock(true); });

// Exercice de cardio (groupe « Cardio » de la bibliothèque) : on note durée + distance, l'allure est calculée
function liveIsCardio(libId, name){
  const lib = (typeof EXERCISE_LIBRARY !== "undefined" ? EXERCISE_LIBRARY : []).find(e => e.id === libId);
  return (lib ? lib.muscle_group : muscleOfExercise(name)) === "Cardio";
}

// ---------- suggestion de charge : voir computeProgression() dans sport-history.js ----------
// ---------- disques à mettre et échauffement conseillé ----------
const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
const roundTo = (kg, step) => Math.round(kg / step) * step;

// Disques de chaque côté pour une charge totale (barre et disques de « Ma salle », sinon barre de 20 kg)
function platesPerSide(totalKg, barKg, platesKg){
  const g = typeof gymGear === "function" ? gymGear() : null;
  if (barKg == null) barKg = g ? g.bar : 20;
  const list = platesKg || (g ? g.plates : PLATES_KG);
  let side = (totalKg - barKg) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of list){ while (side >= p - 0.001){ out.push(p); side -= p; } }
  return { plates: out, rest: Math.round(side * 2 * 100) / 100 };
}

// Charge d'une série d'échauffement : arrondie au matériel de la salle si « Ma salle » est réglé
// (jamais sous la barre), sinon à 2,5 kg avec 20 kg minimum
function warmupLoad(kg, name){
  if (typeof gymActive === "function" && gymActive() && gymKind(name)){
    const min = gymKind(name) === "barre" ? gymGear().bar : 0;
    return Math.max(min, gymRound(kg, name, "near"));
  }
  return Math.max(20, roundTo(kg, 2.5));
}

// Séries d'échauffement conseillées (charge en kg, reps) pour la charge de travail la plus lourde ;
// null si l'exercice est trop léger (< 30 kg), du cardio ou a déjà son échauffement
function liveWarmupSteps(exo){
  if (exo.cardio || exo.loggedSets.some(s => s.isWarmup)) return null;
  const work = exo.loggedSets.filter(s => !s.isWarmup && s.weight_kg > 0).map(s => +s.weight_kg);
  const kg = work.length ? Math.max(...work) : 0;
  if (kg < 30) return null;
  const steps = [[0.4, 10], [0.6, 5], [0.75, 3], [0.85, 1]]
    .map(([pct, reps]) => [warmupLoad(kg * pct, exo.name), reps])
    .filter((st, i, arr) => st[0] < kg && (i === 0 || st[0] > arr[i - 1][0]));
  return steps.length ? steps : null;
}

// Premier exercice « lourd » de la séance (charge de travail ≥ 30 kg, hors cardio) : c'est lui qu'on échauffe
function liveFirstHeavyIdx(){
  return live.exercises.findIndex(e => !e.cardio &&
    e.loggedSets.some(s => !s.isWarmup && s.weight_kg >= 30));
}

// Bouton « + Ajouter l'échauffement » : seulement sur le premier exercice lourd, avant toute série validée
function liveWarmupBtnHtml(exo){
  if (live.currentExoIndex !== liveFirstHeavyIdx() || exo.loggedSets.some(s => s.completed)) return "";
  const steps = liveWarmupSteps(exo);
  if (!steps) return "";
  return `<button type="button" class="live-warmup-btn" onclick="addLiveWarmup()" aria-label="${t("Ajouter l'échauffement")}">+ <span>Ajouter l'échauffement</span> <span class="lwb-n">${t("{n} séries", { n: steps.length })}</span></button>`;
}

// Insère les séries d'échauffement conseillées en tête de l'exercice en cours (enregistrées comme
// échauffement à la validation : hors records, progression, volume et image partagée)
function addLiveWarmup(){
  const exo = live.exercises[live.currentExoIndex];
  const steps = exo ? liveWarmupSteps(exo) : null;
  if (!steps || exo.loggedSets.some(s => s.completed)) return;
  liveKeepDrafts();          // garde les kg / reps déjà tapés avant de décaler les lignes
  live.rowsExoIdx = null;
  const warm = steps.map(([kg, reps], i) => ({
    set_number: i + 1, weight_kg: kg, reps, completed: false, dbId: null, isWarmup: true, rpe: null
  }));
  exo.loggedSets.unshift(...warm);
  renderLiveBody();
  showPRToast(t("🔥 Échauffement ajouté : {n} séries", { n: warm.length }));
}

function liveToolsHtml(exo){
  if (weightUnitLabel() !== "kg") return "";
  const work = exo.loggedSets.filter(s => !s.isWarmup && s.weight_kg > 0).map(s => +s.weight_kg);
  if (!work.length) return "";
  const kg = Math.max(...work);
  const fmt = n => String(n).replace(".", ",");
  let plates = "";
  // Disques seulement pour les exercices à la barre (pas haltères, machines, poulie…)
  const barKg = typeof gymGear === "function" ? gymGear().bar : 20;
  const isBar = typeof gymKind === "function" && gymKind(exo.name) ? gymKind(exo.name) === "barre"
    : !/halt|machine|poulie|kettle|c[aâ]ble|presse|smith/i.test(exo.name);
  if (kg >= barKg && isBar){
    const r = platesPerSide(kg);
    plates = `<div class="lt-line"><b>Disques pour ${fmt(kg)} kg</b> (barre de ${fmt(barKg)} kg) : ${r.plates.length ? r.plates.map(fmt).join(" + ") + " kg de chaque côté" : "barre seule"}${r.rest ? ` <span class="lt-muted">(il manque ${fmt(r.rest)} kg : arrondis à la charge possible la plus proche)</span>` : ""}</div>`;
  }
  let warm = "";
  const steps = liveWarmupSteps(exo);
  if (steps){
    warm = `<div class="lt-line"><b>Échauffement conseillé</b> : ${steps.map(([w, r]) => `${r} × ${fmt(w)} kg`).join(" · ")}<span class="lt-muted"> — sans aller à l'échec, 1 min de repos entre chaque.</span></div>`;
  }
  if (!plates && !warm) return "";
  return `<details class="live-tools"><summary>🏋️ Disques et échauffement</summary>${warm}${plates}</details>`;
}

function liveSuggestHtml(exo){
  const sug = live.suggestions ? live.suggestions[exo.name] : null;
  if (!sug) return "";
  // Version gratuite : « Dernière fois » est déjà affiché au-dessus et repris dans les séries ; la proposition est dans Calosport+
  if (sug.type === "same") return live.workout.completed ? "" : plusLockHtml("progression", { small: true, text: "La charge à viser aujourd'hui, avec Calosport+" });
  const cls = sug.type === "up" ? " up" : "";
  const title = sug.type === "up" ? `💡 On monte : ${progressionSummary(sug)}`
    : sug.type === "down" ? `💡 On allège : ${progressionSummary(sug)}`
    : sug.type === "deload" ? `🔵 Semaine de décharge : ${progressionSummary(sug)}`
    : `💡 Objectif : ${progressionSummary(sug)}`;
  const action = sug.applied
    ? '<span class="applied">✓ Appliqué aux séries restantes</span>'
    : `<button type="button" onclick="applyLoadSuggestion()">Appliquer à mes séries</button>`;
  return `<div class="live-suggest${cls}" id="live-suggest"><b>${title}</b> — ${sug.text} ${action}</div>`;
}

// Remplit les séries efficaces pas encore validées avec la proposition (même charge partout, reps visées)
function applyLoadSuggestion(){
  const exo = live.exercises[live.currentExoIndex];
  const sug = live.suggestions[exo.name];
  if (!sug || !sug.sets || !sug.sets.length) return;
  let rank = 0;
  exo.loggedSets.forEach((s, i) => {
    if (s.isWarmup) return;
    const t = sug.sets[Math.min(rank, sug.sets.length - 1)];
    rank++;
    if (s.completed) return;
    if (t.kg > 0) s.weight_kg = t.kg;
    s.reps = t.reps;
    const w = document.querySelector(`#set-row-${i} .set-weight`), r = document.querySelector(`#set-row-${i} .set-reps`);
    if (w && t.kg > 0) w.value = kgToDisplayWeight(t.kg).toFixed(1);
    if (r) r.value = t.reps;
  });
  sug.applied = true;
  const card = document.getElementById("live-suggest");
  if (card) card.outerHTML = liveSuggestHtml(exo);
}

// ---------- ressenti (RPE) demandé à la fin de chaque exercice ----------
const RPE_CHOICES = [[6, "Facile"], [7, "Modéré"], [8, "Difficile"], [9, "Très dur"], [10, "Maximum"]];

function queueRpePrompt(exoIdx){
  const exo = live.exercises[exoIdx];
  if (live.rpeAsked[exoIdx] || !exo.loggedSets.every(s => s.completed)) return;
  if (!exo.loggedSets.some(s => !s.isWarmup && s.rpe == null)) return; // RPE déjà saisi série par série
  live.rpeAsked[exoIdx] = true;
  live.rpeQueue.push(exoIdx);
}

function rpePromptHtml(){
  if (!live.rpeQueue || !live.rpeQueue.length) return "";
  const exo = live.exercises[live.rpeQueue[0]];
  return `<div class="rpe-prompt" id="rpe-prompt">
    <div class="rp-title">Comment était <b>${histEsc(exo.name)}</b> ?</div>
    <div class="rp-choices">${RPE_CHOICES.map(([v, l]) => `<button type="button" onclick="answerRpePrompt(${v})"><span class="n">${v}</span>${l}</button>`).join("")}</div>
    <button type="button" class="rp-skip" onclick="answerRpePrompt(null)">Passer</button>
  </div>`;
}

// Le ressenti choisi est appliqué aux séries efficaces de l'exercice qui n'ont pas déjà un RPE
async function answerRpePrompt(value){
  const exoIdx = live.rpeQueue.shift();
  const el = document.getElementById("rpe-prompt");
  if (el) el.outerHTML = rpePromptHtml();
  if (value == null || exoIdx == null) return;
  const exo = live.exercises[exoIdx];
  const sets = exo.loggedSets.filter(s => !s.isWarmup && s.completed && s.rpe == null);
  sets.forEach(s => { s.rpe = value; });
  await Promise.all(sets.map(s => s.savePromise).filter(Boolean));
  const ids = sets.map(s => s.dbId).filter(Boolean);
  if (ids.length){
    const { error } = await supabaseClient.from("workout_sets").update({ rpe: value }).in("id", ids);
    if (error) console.error("Enregistrement du RPE", error);
  }
  delete exoHistoryCache[normalizeExoName(exo.name)];
}

// ---------- chronomètre de séance ----------
let liveClockInterval = null;

function liveClockFmt(ms){
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

// Temps passé sur un exercice (repos compris), calculé sur l'horloge et non sur un compteur :
// il reste juste même si le téléphone se met en veille.
function liveExoMs(idx){
  return (live.exoMs[idx] || 0) + (live.exoCur === idx ? Date.now() - live.exoSince : 0);
}

function liveClockSync(){
  const target = live.phase === "summary" ? null : live.currentExoIndex;
  if (live.exoCur === target) return;
  if (live.exoCur != null) live.exoMs[live.exoCur] = (live.exoMs[live.exoCur] || 0) + (Date.now() - live.exoSince);
  live.exoCur = target;
  live.exoSince = Date.now();
  if (target == null && !live.endTime) live.endTime = new Date();
}

function liveClockTick(){
  if (!live) return;
  const total = document.getElementById("live-clock");
  if (total) total.textContent = liveClockFmt((live.endTime || new Date()) - live.startTime);
  const ex = document.getElementById("live-exo-clock");
  if (ex && live.exoCur != null) ex.textContent = liveClockFmt(liveExoMs(live.exoCur));
}

function startLiveClock(){
  stopLiveClock();
  liveClockInterval = setInterval(liveClockTick, 1000);
  liveClockTick();
}

function stopLiveClock(){
  if (liveClockInterval) clearInterval(liveClockInterval);
  liveClockInterval = null;
}

async function saveSet(exo, setIdx){
  delete exoHistoryCache[normalizeExoName(exo.name)]; // l'historique de cet exercice change
  const s = exo.loggedSets[setIdx];
  if (live && live.editQ) await live.editQ;   // série en cours d'ajout (live-edit.js) : son numéro en base d'abord
  const vals = { weight_kg: s.weight_kg, reps: s.reps, rpe: s.rpe, completed: true, completed_at: new Date().toISOString() };
  // Colonnes de schema_v34 envoyées seulement pour le cardio
  if (exo.cardio){ vals.distance_km = s.distance_km; vals.duration_sec = s.duration_sec; }
  if (s.dbId){
    await supabaseClient.from("workout_sets").update(vals).eq("id", s.dbId);
  } else {
    const { data } = await supabaseClient.from("workout_sets")
      .insert({ exercise_id: exo.id, set_number: s.set_number, is_warmup: !!s.isWarmup, ...vals })
      .select().single();
    if (data) s.dbId = data.id;
  }
}

function validateSet(setIdx){
  unlockRestAudio();
  if (typeof voiceUnlock === "function") voiceUnlock(); // coach vocal (voice-coach.js)
  const exo = live.exercises[live.currentExoIndex];
  const row = document.getElementById("set-row-" + setIdx);
  if (exo.cardio){
    const min = parseFloat(row.querySelector(".set-dur").value.replace(",", "."));
    const km = parseFloat(row.querySelector(".set-dist").value.replace(",", "."));
    exo.loggedSets[setIdx].duration_sec = isNaN(min) ? null : Math.round(min * 60);
    exo.loggedSets[setIdx].distance_km = isNaN(km) ? null : km;
  }
  const weightInput = row.querySelector(".set-weight") ? (parseFloat(row.querySelector(".set-weight").value) || null) : null;
  const weight = weightInput != null ? displayWeightToKg(weightInput) : null;
  const reps = row.querySelector(".set-reps") ? (parseInt(row.querySelector(".set-reps").value) || null) : null;
  const rpe = row.dataset.rpe ? parseInt(row.dataset.rpe) : null;
  exo.loggedSets[setIdx].weight_kg = weight;
  exo.loggedSets[setIdx].reps = reps;
  exo.loggedSets[setIdx].rpe = rpe;
  exo.loggedSets[setIdx].completed = true;
  exo.loggedSets[setIdx].savePromise = saveSet(exo, setIdx);
  if (typeof duoShareSet === "function") duoShareSet(exo, exo.loggedSets[setIdx]); // séance à deux
  queueRpePrompt(live.currentExoIndex);

  if (weight != null && weight > 0 && !exo.loggedSets[setIdx].isWarmup) checkLiveRecord(exo, weight, reps);

  const next = computeNextStep(live.currentExoIndex, setIdx);
  if (next.exoIdx == null){ goToSummary(); return; }
  live.nextExoIdx = next.exoIdx;
  live.restLabel = next.label || "Repos avant la série suivante";
  if (next.rest > 0){
    startRest(next.rest, setIdx);
  } else {
    // Enchaînement sans repos (dropset, ou exercice suivant du superset/circuit)
    live.currentExoIndex = next.exoIdx;
    live.phase = "log";
    renderLiveBody();
  }
}

// Un "tour" d'un exercice = une série efficace + ses éventuels dropsets enchaînés
function liveRoundOf(exo, setIdx){
  let r = 0;
  for (let j = 0; j <= setIdx; j++){
    const s = exo.loggedSets[j];
    if (!s.isWarmup && !s.noRestBefore) r++;
  }
  return r;
}
function liveRoundCount(exo){
  return exo.loggedSets.filter(s => !s.isWarmup && !s.noRestBefore).length;
}
function liveBlockMembers(blockId){
  return live.exercises
    .map((e, idx) => ({ e, idx }))
    .filter(m => m.e.blockId === blockId)
    .sort((a, b) => a.e.blockOrder - b.e.blockOrder);
}

// Exercice suivant : dans un superset déjà entamé puis repoussé, celui où reprendre (machine-busy.js)
function liveEnterIdx(from, to){
  return typeof busyEnterIdx === "function" ? busyEnterIdx(from, to) : to;
}

// Décide de la suite après validation d'une série : durée du repos (0 = aucun) et exercice suivant (null = résumé)
function computeNextStep(exoIdx, setIdx){
  const exo = live.exercises[exoIdx];
  const cur = exo.loggedSets[setIdx];
  const nextSet = exo.loggedSets[setIdx + 1];

  // Dropset : la série suivante s'enchaîne immédiatement
  if (nextSet && nextSet.noRestBefore) return { rest: 0, exoIdx, label: "" };

  const block = exo.blockId ? live.blocks[exo.blockId] : null;
  if (block && !cur.isWarmup){
    const r = liveRoundOf(exo, setIdx);
    const members = liveBlockMembers(exo.blockId);
    const pos = members.findIndex(m => m.idx === exoIdx);
    const totalRounds = Math.max(...members.map(m => liveRoundCount(m.e)));

    const nextInRound = members.slice(pos + 1).find(m => liveRoundCount(m.e) >= r);
    if (nextInRound) return { rest: 0, exoIdx: nextInRound.idx, label: "" };

    const nextRoundFirst = members.find(m => liveRoundCount(m.e) >= r + 1);
    if (nextRoundFirst){
      return { rest: block.rest, exoIdx: nextRoundFirst.idx, label: `Tour ${r}/${totalRounds} terminé · ensuite : ${nextRoundFirst.e.name}` };
    }

    const end = Math.max(...members.map(m => m.idx)) + 1;
    if (end >= live.exercises.length) return { rest: 0, exoIdx: null };
    const after = liveEnterIdx(exoIdx, end);
    return { rest: block.rest, exoIdx: after, label: `${blockLabel(block)} terminé · ensuite : ${live.exercises[after].name}` };
  }

  // Entre deux séries d'échauffement (ou avant la première série de travail) : 1 min suffit
  if (nextSet && cur.isWarmup) return { rest: Math.min(60, exo.rest_seconds || 90), exoIdx, label: "Repos avant la série suivante" };
  if (nextSet) return { rest: exo.rest_seconds || 90, exoIdx, label: "Repos avant la série suivante" };
  if (exoIdx >= live.exercises.length - 1) return { rest: 0, exoIdx: null };
  const after = liveEnterIdx(exoIdx, exoIdx + 1);
  return { rest: exo.rest_seconds || 90, exoIdx: after, label: `Ensuite : ${live.exercises[after].name}` };
}

// Record battu pendant la séance : charge la plus lourde, ou meilleur 1RM estimé (plus de reps au même poids).
// Pas de record pour une toute première fois sur un exercice (rien à battre).
function checkLiveRecord(exo, kg, reps){
  if (trialOn()) return;   // essai : pas de record
  const name = exo.name;
  const priorKg = live.priorRecords[name] || 0, prior1rm = live.priorE1rm[name] || 0;
  if (!priorKg && !prior1rm) return;
  const e1 = estimated1rm(kg, reps);
  const rec = live.recordsBroken[name] || {};
  let msg = null;
  if (kg > priorKg + 0.01 && kg > (rec.kg || 0) + 0.01){
    rec.kg = kg;
    msg = `🏆 Record de charge sur ${name} : ${histWeight(kg)} ${weightUnitLabel()} !`;
  } else if (e1 > prior1rm + 0.05 && e1 > (rec.e1rm || 0) + 0.05){
    msg = `🏆 Nouveau 1RM estimé sur ${name} : ${Math.round(kgToDisplayWeight(e1))} ${weightUnitLabel()} !`;
  }
  if (e1 > prior1rm + 0.05) rec.e1rm = Math.max(rec.e1rm || 0, e1);
  if (!msg) return;
  live.recordsBroken[name] = rec;
  if (!live.newRecordAwarded[name]){
    live.newRecordAwarded[name] = true;
    awardXp("personal_record", `${name}:${localISODate()}`, 40);
  }
  celebrateRecord(msg);
}

function celebrateRecord(message){
  showPRToast(message, 3800);
  restVibrate([80, 60, 80, 60, 200]);
  if (restSoundPref() !== "muet" && restAudioCtx){
    try { restTone(784, 0, 0.15, 0.25); restTone(988, 0.12, 0.15, 0.25); restTone(1319, 0.24, 0.4, 0.25); } catch (e) {}
  }
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "confetti-box"; box.setAttribute("aria-hidden", "true");
  const colors = ["var(--volt)", "var(--flame)", "var(--lime)", "#f4e9d0"];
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

// Records de la séance, pour l'écran de fin (le volume se compare à la fin)
function liveRecordsSummaryHtml(){
  const rows = [];
  live.exercises.forEach(e => {
    const vol = e.loggedSets.filter(s => s.completed && !s.isWarmup && s.weight_kg && s.reps).reduce((t, s) => t + s.weight_kg * s.reps, 0);
    const rec = live.recordsBroken[e.name] || {};
    const bits = [];
    if (rec.kg) bits.push(`charge ${histWeight(rec.kg)} ${weightUnitLabel()}`);
    else if (rec.e1rm) bits.push(`1RM estimé ${Math.round(kgToDisplayWeight(rec.e1rm))} ${weightUnitLabel()}`);
    if ((live.priorVolume[e.name] || 0) > 0 && vol > live.priorVolume[e.name] + 0.5) bits.push(`volume ${Math.round(kgToDisplayWeight(vol)).toLocaleString("fr-FR")} ${weightUnitLabel()}`);
    if (bits.length) rows.push(`<div class="st-row"><span>🏆 ${histEsc(e.name)}</span><span>${bits.join(" · ")}</span></div>`);
  });
  if (!rows.length) return "";
  return `<div class="summary-times summary-records"><div class="st-title">Records battus aujourd'hui</div>${rows.join("")}</div>`;
}

function updateLivePace(i){
  const row = document.getElementById("set-row-" + i);
  const min = parseFloat(row.querySelector(".set-dur").value.replace(",", "."));
  const km = parseFloat(row.querySelector(".set-dist").value.replace(",", "."));
  const el = document.getElementById("pace-" + i);
  if (el) el.textContent = paceText(isNaN(km) ? null : km, isNaN(min) ? null : min * 60);
}

function showPRToast(message, ms){
  const el = document.getElementById("pr-toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window._prToastTimeout);
  window._prToastTimeout = setTimeout(() => el.classList.remove("show"), ms || 2800);
}

function setRpe(setIdx, value){
  const row = document.getElementById("set-row-" + setIdx);
  row.dataset.rpe = value;
  row.querySelectorAll(".rpe-btn").forEach(b => b.classList.toggle("active", parseInt(b.textContent) === value));
}

// ---------- minuteur de repos ----------
// Le décompte s'appuie sur l'heure de fin (et non sur un compteur), pour rester juste même si le
// téléphone ralentit la page en arrière-plan. À la fin : son (choisi dans Réglages → Séance, clé
// calosport-rest-sound) + vibration ; écran éteint ou appli en arrière-plan : notification envoyée par le
// service worker (sw.js). L'autorisation est demandée toute seule au premier repos (une fois par appareil).
// Liste des sons, restSoundPref, unlockRestAudio, restBeep : rest-sounds.js (chantier 47).

function restVibrate(pattern){
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
}

// Notification « repos terminé » préparée par le service worker quand la page passe en arrière-plan
async function restNotifySchedule(){
  if (!live || live.phase !== "rest" || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active) return;
    const next = live.exercises[live.nextExoIdx];
    reg.active.postMessage({ type: "rest-timer", at: live.restEndAt,
      title: t("Repos terminé") + " 💪", body: next ? t("C'est reparti : {x}", { x: next.name }) : t("C'est reparti !") });
  } catch (e) {}
}
// Fin du repos page cachée : la page (encore active) affiche elle-même l'alerte et arrête la minuterie du
// service worker ; si la page est gelée par le téléphone, c'est le service worker qui l'affiche à sa place.
async function restNotifyNow(){
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    if (reg.active) reg.active.postMessage({ type: "rest-cancel" });
    const already = (await reg.getNotifications({ tag: "calosport-rest" })).length > 0;
    const next = live.exercises[live.nextExoIdx];
    await reg.showNotification(t("Repos terminé") + " 💪", {
      body: next ? t("C'est reparti : {x}", { x: next.name }) : t("C'est reparti !"),
      icon: "calosport-icon-192.png?v=4", badge: "calosport-badge-96.png?v=4", tag: "calosport-rest",
      renotify: false, silent: already, // déjà affichée par le service worker : pas de deuxième sonnerie
      vibrate: [250, 120, 250, 120, 400], requireInteraction: true, data: { url: "sport.html" },
    });
  } catch (e) {}
}
async function restNotifyCancel(){
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    if (reg.active) reg.active.postMessage({ type: "rest-cancel" });
    (await reg.getNotifications({ tag: "calosport-rest" })).forEach(n => n.close());
  } catch (e) {}
}
// Demandée au premier repos (le clic « valider la série » compte comme geste de l'utilisateur), une seule fois
function autoAskRestNotif(){
  try {
    if (!("Notification" in window) || Notification.permission !== "default") return;
    if (localStorage.getItem("calosport-rest-notif-asked")) return;
    localStorage.setItem("calosport-rest-notif-asked", "1");
    Notification.requestPermission().catch(() => {});
  } catch (e) {}
}
document.addEventListener("visibilitychange", () => {
  if (!live || live.phase !== "rest") return;
  // Page cachée (écran éteint, musique ouverte) : le son est programmé d'avance, il sort même si la page est ralentie
  if (document.hidden){ restSoundSchedule((live.restEndAt - Date.now()) / 1000); restNotifySchedule(); }
  else { restSoundCancel(); restNotifyCancel(); restTick(); }
});

function startRest(seconds, justCompletedSetIdx){
  live.phase = "rest";
  live.restTotal = seconds;
  live.restEndAt = Date.now() + seconds * 1000;
  live.restRemaining = seconds;
  live.restLastTick = null;
  live.pendingSetIdx = justCompletedSetIdx;
  live.replacing = false; // liste « Remplacer » restée ouverte : elle concernait l'exercice d'avant
  autoAskRestNotif();
  renderLiveBody();
  clearInterval(live.timer);
  live.timer = setInterval(restTick, 250);
}

function restTick(){
  if (!live || live.phase !== "rest") return;
  const left = Math.max(0, Math.ceil((live.restEndAt - Date.now()) / 1000));
  if (left !== live.restRemaining){
    live.restRemaining = left;
    updateRestUI();
    if (left > 0 && left <= 3 && !document.hidden) restBeep(restSoundPref(), false);
    if (typeof voiceRestTick === "function") voiceRestTick(left); // coach vocal
  }
  if (left <= 0){
    clearInterval(live.timer);
    if (!document.hidden){ restBeep(restSoundPref(), true); restVibrate([250, 120, 250, 120, 400]); restNotifyCancel(); }
    else restNotifyNow(); // écran éteint : ne surtout pas annuler l'alerte, la montrer tout de suite
    finishRest();
  }
}

function updateRestUI(){
  const disp = document.getElementById("rest-time-display");
  const bar = document.getElementById("rest-bar-fill");
  if (disp) disp.textContent = formatTime(live.restRemaining);
  if (bar) bar.style.width = Math.max(0, (live.restRemaining / live.restTotal) * 100) + "%";
}

// +15 s ou −15 s (sec négatif) ; à zéro, le repos se termine comme à la fin du décompte
function addRestTime(sec){
  live.restEndAt += sec * 1000;
  live.restTotal = Math.max(1, live.restTotal + sec);
  live.restRemaining = Math.max(0, Math.ceil((live.restEndAt - Date.now()) / 1000));
  if (live.restRemaining > live.restTotal) live.restTotal = live.restRemaining;
  updateRestUI();
  if (live.restRemaining <= 0) restTick();
}

function skipRest(){
  clearInterval(live.timer);
  restNotifyCancel();
  finishRest();
}

function finishRest(){
  if (live.nextExoIdx == null){ goToSummary(); return; }
  live.currentExoIndex = live.nextExoIdx;
  live.phase = "log";
  renderLiveBody();
}

function skipToNextExercise(){
  if (live.currentExoIndex < live.exercises.length - 1){
    live.currentExoIndex = liveEnterIdx(live.currentExoIndex, live.currentExoIndex + 1);
    live.phase = "log";
    renderLiveBody();
  } else {
    goToSummary();
  }
}

// ---------- remplacer un exercice (machine prise, douleur…) ----------
// Propose 3 exercices du même mouvement, puis de mouvements voisins (closeExercises, exo-match.js), en évitant ceux déjà dans la séance ;
// « Chercher un autre exercice » ouvre toute la bibliothèque.
// Les séries prévues sont gardées ; possible tant qu'aucune série de l'exercice n'est validée.
function libEntryOf(exo){
  return EXERCISE_LIBRARY.find(e => e.id === exo.libId)
    || EXERCISE_LIBRARY.find(e => normalizeExoName(e.name) === normalizeExoName(exo.name)) || null;
}

function replaceCandidates(exo){
  const lib = libEntryOf(exo);
  const muscle = lib ? lib.muscle_group : muscleOfExercise(exo.name);
  if (!muscle) return [];
  const inSession = new Set(live.exercises.map(e => normalizeExoName(e.name)));
  const done = EXO_LAST_DONE || {};
  return closeExercises(pickerLibrary(), exo.name, { muscle, equipment: lib && lib.equipment, exclude: inSession, favs: FAVORITE_EXERCISE_IDS, done: e => !!done[pickerNorm(e.name)] });
}

function replacePanelHtml(exo){
  const all = replaceCandidates(exo);
  if (!all.length){
    return `<div class="replace-panel"><div class="replace-title">Aucun autre exercice de ce muscle dans ta bibliothèque.</div>
      <button type="button" class="replace-choice" onclick="replaceFromPicker()">🔍 <span>Chercher un autre exercice</span></button>
      <button type="button" class="replace-cancel" onclick="toggleReplacePanel()">Fermer</button></div>`;
  }
  const start = (live.replaceOffset || 0) % all.length;
  const picks = [];
  for (let i = 0; i < Math.min(3, all.length); i++) picks.push(all[(start + i) % all.length]);
  return `<div class="replace-panel">
    <div class="replace-title">Exercices proches, à faire à la place :</div>
    ${picks.map(e => `<button type="button" class="replace-choice" onclick="replaceLiveExercise('${e.id}')">${FAVORITE_EXERCISE_IDS.has(e.id) ? "★ " : ""}${escHtml(e.name)}<span class="replace-sub">${escHtml(e.muscle_group || "Autre")}</span></button>`).join("")}
    <button type="button" class="replace-choice" onclick="replaceFromPicker()">🔍 <span>Chercher un autre exercice</span></button>
    <div class="replace-foot">
      ${all.length > 3 ? '<button type="button" class="replace-cancel" onclick="moreReplaceChoices()">Autres idées</button>' : ""}
      <button type="button" class="replace-cancel" onclick="toggleReplacePanel()">Annuler</button>
    </div>
  </div>`;
}

function toggleReplacePanel(){
  live.replacing = !live.replacing;
  live.replaceOffset = 0;
  if (live.replacing && !EXO_LAST_DONE) loadExoLastDone().then(() => { if (live && live.replacing && !live.replaceOffset) renderLiveBody(); }).catch(() => {});
  renderLiveBody();
}
function replaceFromPicker(){
  const exo = live.exercises[live.phase === "rest" ? live.nextExoIdx : live.currentExoIndex];
  const lib = exo && libEntryOf(exo), muscle = exo && (lib ? lib.muscle_group : muscleOfExercise(exo.name));
  openExoPicker(null, { muscle, lib: replaceLiveExercise, create: async (name, m) => { const e = await leCreateLib(name, m); if (e) replaceLiveExercise(e.id); } });
}
function moreReplaceChoices(){
  live.replaceOffset = (live.replaceOffset || 0) + 3;
  renderLiveBody();
}

async function replaceLiveExercise(libId){
  const exo = live.exercises[live.phase === "rest" ? live.nextExoIdx : live.currentExoIndex]; // pendant le repos : celui qui arrive
  const lib = EXERCISE_LIBRARY.find(e => e.id === libId);
  if (!exo || !lib || exo.loggedSets.some(s => s.completed)) return;
  const { error } = await supabaseClient.from("exercises")
    .update({ name: lib.name, exercise_library_id: lib.id }).eq("id", exo.id);
  if (error){ appAlert("Le remplacement n'a pas pu être enregistré. Vérifie ta connexion et réessaie."); return; }
  const oldName = exo.name;
  exo.name = lib.name; exo.libId = lib.id;
  if (live.phase === "rest") live.restLabel = `Ensuite : ${lib.name}`;
  live.replacing = false;
  const cw = currentWorkoutExercises.find(e => e.id === exo.id);
  if (cw){ cw.name = lib.name; cw.exercise_library_id = lib.id; }

  // Séries gardées (nombre, reps) ; les charges de l'ancien exercice n'ont plus de sens : on repart
  // de la dernière séance du nouvel exercice s'il y en a une.
  delete live.suggestions[oldName];
  const sessions = (await loadExerciseHistory(lib.name)).filter(se => se.workoutId !== live.workout.id);
  live.lastByName[lib.name] = sessions[0] || null;
  const last = sessions[0];
  let rank = 0;
  exo.loggedSets.forEach(s => {
    if (s.isWarmup){ s.weight_kg = null; return; }
    const ref = last && last.sets.length ? last.sets[Math.min(rank, last.sets.length - 1)] : null;
    rank++;
    s.weight_kg = ref && ref.kg != null ? ref.kg : null;
  });
  exo.prefilled = !!last;
  live.priorRecords[lib.name] = Math.max(0, ...sessions.map(se => se.topKg || 0));
  live.priorE1rm[lib.name] = Math.max(0, ...sessions.map(se => se.e1rm || 0));
  live.priorVolume[lib.name] = Math.max(0, ...sessions.map(se => se.volume || 0));
  renderLiveBody();
  showPRToast(`🔄 ${oldName} → ${lib.name}`);
}

function goToSummary(){
  if (live.timer) clearInterval(live.timer);
  restNotifyCancel();
  live.phase = "summary";
  renderLiveBody();
}

async function confirmExitLive(){
  if (trialOn()) return trialQuit();   // mode essai (trial.js)
  if (await appConfirm("Quitter la séance ? Les séries déjà validées restent enregistrées.", { ok: "Quitter" })){
    if (live.timer) clearInterval(live.timer);
    restNotifyCancel();
    stopLiveClock();
    if (typeof duoEnd === "function") duoEnd(); // fin automatique de la séance à deux
    document.getElementById("live-overlay").classList.remove("open");
    liveWakeLock(false);
    loadSport();
  }
}

async function finishWorkout(){
  if (trialOn()) return trialStop();
  const duration = parseInt(document.getElementById("summary-duration").value) || null;
  const caloriesInput = parseInt(document.getElementById("summary-calories").value) || null;
  const calories = caloriesInput != null ? Math.round(displayEnergyToKcal(caloriesInput)) : null;
  await supabaseClient.from("workouts")
    .update({ completed: true, duration_min: duration, calories_burned: calories, ...(typeof fvField === "function" ? fvField("live-hidden") : {}) })
    .eq("id", live.workout.id);
  awardXp("workout_completed", live.workout.id, 50);
  if (typeof busyClear === "function") busyClear(live.workout);
  if (typeof ssClear === "function") ssClear();
  stopLiveClock();
  if (typeof duoEnd === "function") duoEnd(); // fin automatique de la séance à deux
  document.getElementById("live-overlay").classList.remove("open");
  liveWakeLock(false);
  loadSport();
}

// Garde ce qui a été tapé dans les séries pas encore validées avant de redessiner la séance
// (sinon, en validant la série 1, les kg / reps saisis dans les séries 2, 3… étaient effacés)
function liveKeepDrafts(){
  const exo = live.rowsExoIdx != null ? live.exercises[live.rowsExoIdx] : null;
  if (!exo) return;
  exo.loggedSets.forEach((s, i) => {
    const row = document.getElementById("set-row-" + i);
    if (!row || s.completed) return;
    const w = row.querySelector(".set-weight"), r = row.querySelector(".set-reps");
    if (w){ const v = parseFloat(String(w.value).replace(",", ".")); s.weight_kg = isNaN(v) ? null : displayWeightToKg(v); }
    if (r){ const v = parseInt(r.value); s.reps = isNaN(v) ? null : v; }
    const d = row.querySelector(".set-dur"), k = row.querySelector(".set-dist");
    if (d){ const v = parseFloat(String(d.value).replace(",", ".")); s.duration_sec = isNaN(v) ? null : Math.round(v * 60); }
    if (k){ const v = parseFloat(String(k.value).replace(",", ".")); s.distance_km = isNaN(v) ? null : v; }
  });
}

function renderLiveBody(){
  liveKeepDrafts();
  live.rowsExoIdx = null;
  if (typeof tempoSync === "function") tempoSync(); // métronome ouvert sur une série qui n'est plus affichée (tempo.js)
  const progressLbl = document.getElementById("live-progress-lbl");
  const body = document.getElementById("live-body");
  const footer = document.getElementById("live-footer");

  liveClockSync();
  liveClockTick();

  if (live.phase === "summary"){
    progressLbl.textContent = "Résumé";
    if (trialOn()){ trialSummary(body, footer); return; }
    const totalMs = (live.endTime || new Date()) - live.startTime;
    const elapsedMin = Math.max(1, Math.round(totalMs / 60000));
    const timeRows = live.exercises
      .map((e, i) => ({ name: e.name, ms: live.exoMs[i] || 0 }))
      .filter(x => x.ms >= 1000)
      .map(x => `<div class="st-row"><span>${histEsc(x.name)}</span><span>${liveClockFmt(x.ms)}</span></div>`).join("");
    body.innerHTML = `
      ${rpePromptHtml()}
      <div class="live-summary">
        <div class="emoji">🎉</div>
        <h2>Séance terminée !</h2>
        <p>Beau travail. Vérifie les derniers détails avant d'enregistrer.</p>
        ${liveRecordsSummaryHtml()}
        ${leMoreHtml()}
        <button type="button" class="share-workout-btn" onclick="shareLiveWorkout()">📸 Partager ma séance en image</button>
        ${typeof mobSuggestHtml === "function" ? mobSuggestHtml() : ""}
        <div class="summary-times">
          <div class="st-title">Temps par exercice (repos compris)</div>
          ${timeRows}
          <div class="st-row total"><span>Durée totale</span><span>${liveClockFmt(totalMs)}</span></div>
        </div>
        <div class="modal-field"><label>Durée (min)</label><input type="number" id="summary-duration" value="${elapsedMin}"></div>
        <div class="modal-field"><label>${energyUnitLabel()} brûlées (estimation)</label><input type="number" id="summary-calories" value="${live.workout.calories_burned ? Math.round(kcalToDisplayEnergy(live.workout.calories_burned)) : ""}" placeholder="300"></div>
        <div id="summary-burn"></div>
        ${typeof fvCheck === "function" && (fvNote(live.workout, "friends_hidden") || fvReady()) ? fvCheck("live-hidden", live.workout.friends_hidden) : ""}
      </div>`;
    const hideBox = document.getElementById("live-hidden"); // friend-view.js : gardé si le résumé se redessine
    burnSummary();   // calories estimées (burn-estimate.js)
    if (hideBox) hideBox.onchange = () => { live.workout.friends_hidden = hideBox.checked; };
    footer.innerHTML = `<button class="live-next-btn" onclick="finishWorkout()">Enregistrer et terminer</button>`;
    return;
  }

  const exo = live.exercises[live.currentExoIndex];
  progressLbl.textContent = `Exercice ${live.currentExoIndex + 1}/${live.exercises.length}`;

  // « Machine occupée ? » (machine-busy.js) : bouton, et rappel des exercices repoussés
  const busyBtn = typeof busyButtonHtml === "function" ? busyButtonHtml() : "";
  const busyCards = typeof busyCardsHtml === "function" ? busyCardsHtml() : "";

  if (live.phase === "rest"){
    body.innerHTML = `
      ${trialBadge()}
      ${rpePromptHtml()}
      ${typeof duoPanelHtml === "function" ? duoPanelHtml() : ""}
      ${busyCards}
      <div class="live-exo-name">${escHtml(exo.name)}</div>
      <div class="live-exo-meta">${escHtml(live.restLabel || "Repos avant la série suivante")}</div>
      ${guideLiveHtml()}
      ${live.replacing && live.exercises[live.nextExoIdx] ? replacePanelHtml(live.exercises[live.nextExoIdx]) : ""}
      <div class="rest-card">
        <div class="rest-label">Temps de repos</div>
        <div class="rest-time" id="rest-time-display">${formatTime(live.restRemaining)}</div>
        <div class="rest-bar-track"><div class="rest-bar-fill" id="rest-bar-fill" style="width:${(live.restRemaining / live.restTotal) * 100}%"></div></div>
        <div class="rest-actions">
          <button class="rest-btn add" onclick="addRestTime(-15)" aria-label="Retirer 15 secondes">−15s</button>
          <button class="rest-btn skip" onclick="skipRest()">Passer le repos</button>
          <button class="rest-btn add" onclick="addRestTime(15)" aria-label="Ajouter 15 secondes">+15s</button>
        </div>
      </div>
      ${busyBtn}
      ${leMoreHtml()}`;
    footer.innerHTML = "";
    return;
  }

  live.rowsExoIdx = live.currentExoIndex; // séries de cet exercice affichées (voir liveKeepDrafts)
  const block = exo.blockId ? live.blocks[exo.blockId] : null;
  let blockBanner = "";
  if (block){
    const members = liveBlockMembers(exo.blockId).map(m => m.e);
    const totalRounds = Math.max(...members.map(e => liveRoundCount(e)));
    const doneRounds = exo.loggedSets.filter(s => s.completed && !s.isWarmup && !s.noRestBefore).length;
    const round = Math.min(totalRounds, doneRounds + 1);
    const others = members.filter(e => e !== exo).map(e => escHtml(e.name)).join(", ");
    blockBanner = `<div class="block-live-banner ${block.type}">🔗 ${blockLabel(block)} · Tour ${round}/${totalRounds}
      <span>Une série ici, puis enchaîne sans repos avec : ${others}. Repos de ${block.rest}s à la fin de chaque tour.</span></div>`;
  }
  const currentSetIdx = exo.loggedSets.findIndex(s => !s.completed);

  const setsHtml = exo.loggedSets.map((s, i) => `
    <div class="set-row ${s.completed ? "done" : (i === currentSetIdx ? "current" : "")}" id="set-row-${i}" data-rpe="${s.rpe ?? ""}">
      ${s.noRestBefore ? '<div class="drop-tag">⚡ Dropset — enchaîne sans repos</div>' : ""}
      <div class="set-num">${s.isWarmup ? "É" + (s.set_number ?? i + 1) : (s.set_number ?? i + 1)}</div>
      ${exo.cardio ? `<div class="set-input-group">
        <div class="grp"><span class="u">min</span><input type="text" inputmode="decimal" class="set-dur" aria-label="Durée en minutes" value="${s.duration_sec != null ? Math.round(s.duration_sec / 6) / 10 : ""}" oninput="updateLivePace(${i})" ${s.completed ? "disabled" : ""}></div>
        <div class="grp"><span class="u">km</span><input type="text" inputmode="decimal" class="set-dist" aria-label="Distance en km" value="${s.distance_km ?? ""}" oninput="updateLivePace(${i})" ${s.completed ? "disabled" : ""}></div>
      </div>` : `<div class="set-input-group">
        <div class="grp"><span class="u">${weightUnitLabel()}</span><input type="number" class="set-weight" step="0.1" value="${s.weight_kg != null ? kgToDisplayWeight(s.weight_kg).toFixed(1) : ""}" ${s.completed ? "disabled" : ""}></div>
        <div class="grp"><span class="u">reps</span><input type="number" class="set-reps" value="${s.reps ?? ""}" ${s.completed ? "disabled" : ""}></div>
      </div>`}
      ${live.editing ? leRowBtns(s, i) : `<button type="button" class="set-validate ${s.completed ? "done" : ""}" aria-label="${s.completed ? "Série validée" : "Valider la série"}" onclick="validateSet(${i})" ${s.completed ? "disabled" : ""}>
        ${s.completed
          ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
          : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'}
      </button>`}
      ${exo.cardio ? `<div class="pace-line" id="pace-${i}">${paceText(s.distance_km, s.duration_sec)}</div>` : ""}
      ${!s.isWarmup ? `
      <div class="rpe-row">
        <span class="rpe-label">RPE</span>
        ${[6, 7, 8, 9, 10].map(v => `<button type="button" class="rpe-btn ${s.rpe === v ? "active" : ""}" onclick="setRpe(${i}, ${v})" ${s.completed ? "disabled" : ""}>${v}</button>`).join("")}
      </div>` : ""}
    </div>`).join("");

  body.innerHTML = `
    ${trialBadge()}
    ${live.workout.is_deload ? '<div class="deload-banner">🔵 Semaine de décharge — environ 40 % de séries en moins et des charges baissées de 10 %</div>' : ""}
    ${rpePromptHtml()}
    ${typeof duoPanelHtml === "function" ? duoPanelHtml() : ""}
    ${busyCards}
    ${blockBanner}
    <div class="live-exo-head">
      <div class="live-exo-name">${escHtml(exo.name)}</div>
      ${exo.loggedSets.some(s => s.completed) ? "" : `<button type="button" class="live-replace-btn" onclick="toggleReplacePanel()" aria-expanded="${live.replacing ? "true" : "false"}">🔄 Remplacer</button>`}
    </div>
    ${guideLiveHtml()}
    ${busyBtn}
    ${typeof painWarnHtml === "function" && !live.replacing ? painWarnHtml((libEntryOf(exo) || {}).muscle_group || muscleOfExercise(exo.name), !exo.loggedSets.some(s => s.completed)) : ""}
    ${live.replacing ? replacePanelHtml(exo) : ""}
    ${typeof machineNoteHtml === "function" && !live.replacing ? machineNoteHtml(exo) : ""}
    <div class="live-exo-meta" style="margin-bottom:12px;">${exo.loggedSets.length} séries cibles · ${block ? `${block.rest}s de repos entre les tours` : `${exo.rest_seconds}s de repos`} · ⏱ <span class="live-exo-clock" id="live-exo-clock">${liveClockFmt(liveExoMs(live.currentExoIndex))}</span></div>
    ${liveLastHtml(exo)}
    ${liveSuggestHtml(exo)}
    ${liveToolsHtml(exo)}
    ${liveWarmupBtnHtml(exo)}
    ${rpgLiveHtml(exo)}
    <button type="button" class="live-it-btn" onclick="openIntervalTimer(true)">⏱ Chrono d'intervalles (Tabata, EMOM, HIIT)</button>
    ${typeof tempoButtonHtml === "function" ? `<div id="tempo-slot">${tempoButtonHtml(exo)}</div>` : ""}
    ${setsHtml}
    ${leSetsHtml()}`;

  const isLast = live.currentExoIndex === live.exercises.length - 1;
  footer.innerHTML = `<button class="live-next-btn" onclick="${isLast ? "goToSummary()" : "skipToNextExercise()"}">${isLast ? "Terminer la séance" : "Passer à l'exercice suivant"}</button>`;
  if (typeof voiceAnnounce === "function") voiceAnnounce(exo, currentSetIdx); // coach vocal
}
