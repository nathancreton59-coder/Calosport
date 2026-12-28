// Mode essai (retour d'une testeuse, 28 déc.) : faire une séance d'un programme sans l'enregistrer.
// Chargé par sport.html après program-generator.js. C'est la vraie séance en cours (sport-live.js), avec currentWorkout.trial = true :
// les écritures sur les tables de la séance sont remplacées par de fausses réponses, donc rien ne part, même d'un autre fichier.
// Réglage de machine, douleur ou exercice créé pendant l'essai : gardés comme d'habitude (ils ne sont pas dans la séance).
const TRIAL_TABLES = ["workouts", "exercises", "workout_sets", "workout_blocks", "readiness_logs", "xp_events"];
let trial = null;   // { p, di, day, prev, sets: { id d'exercice → séries prévues }, restore() }
const trialOn = () => !!trial;

// Fausse réponse : accepte toute la suite d'appels (.eq().select().single()…)
function trialReply(data){
  let one = false;
  const chain = new Proxy({}, { get(_, k){
    if (k === "then") return (ok, no) => Promise.resolve({ data: one && Array.isArray(data) ? data[0] ?? null : data, error: null, count: 0 }).then(ok, no);
    if (typeof k === "symbol" || k === "catch" || k === "finally") return undefined;
    return () => { if (k === "single" || k === "maybeSingle") one = true; return chain; };
  } });
  return chain;
}
function trialGuard(){
  const c = supabaseClient, own = { from: Object.getOwnPropertyDescriptor(c, "from"), rpc: Object.getOwnPropertyDescriptor(c, "rpc") }, from = c.from, rpc = c.rpc;
  c.from = function(table){
    const real = from.apply(c, arguments);
    if (!TRIAL_TABLES.includes(table)) return real;
    const rows = v => trialReply((Array.isArray(v) ? v : [v]).map(r => ({ id: crypto.randomUUID(), ...r })));
    return {
      insert: rows, upsert: rows, update: () => trialReply(null), delete: () => trialReply(null),
      select(...a){
        const q = real.select(...a), eq = q.eq;
        q.eq = function(col, v){ return trial && trial.sets[v] ? trialReply(trial.sets[v]) : eq.apply(q, arguments); };
        return q;
      },
    };
  };
  c.rpc = function(name){ return /^(award_xp|duo_)/.test(name) ? trialReply(null) : rpc.apply(c, arguments); };
  return () => { for (const k of ["from", "rpc"]) if (own[k]) Object.defineProperty(c, k, own[k]); else delete c[k]; };
}

async function trialStart(p, di){
  if (trial || document.getElementById("live-overlay").classList.contains("open")) return;
  const day = p.days[di], sets = {}, name = `${p.short} — ${day.name.split(" — ")[0]}`;
  const exercises = day.exercises.map(([key, n, reps, rest], i) => {
    const def = PROGRAM_EXERCISES[key], lib = findLibraryExercise(def), id = crypto.randomUUID();
    sets[id] = Array.from({ length: def.cardio ? 1 : n }, (_, s) => ({ id: crypto.randomUUID(), exercise_id: id, set_number: s + 1, weight_kg: null, completed: false,
      reps: def.cardio ? null : reps, duration_sec: def.cardio ? reps * 60 : null }));   // cardio : « reps » = minutes
    return { id, name: lib ? lib.name : def.name, exercise_library_id: lib ? lib.id : null, sets: sets[id].length, reps, rest_seconds: rest || 60, position: i, done: false, cardio: !!def.cardio };
  });
  trial = { p, di, sets, prev: [currentWorkout, currentWorkoutExercises, currentWorkoutBlocks] };
  trial.restore = trialGuard();
  closeProgramsOverlay();
  currentWorkout = { id: crypto.randomUUID(), user_id: currentUser.id, name, completed: false, is_deload: false, trial: true };
  currentWorkoutExercises = exercises; currentWorkoutBlocks = {};
  try { await launchLiveSession(); }
  catch (e){ console.error(e); trialStop(); appAlert(t("L'essai n'a pas pu démarrer. Réessaie.")); }
}
// Fin de l'essai : tout redevient comme avant
function trialStop(){
  if (!trial) return;
  if (live && live.timer) clearInterval(live.timer);
  if (typeof busyClear === "function" && live) busyClear(live.workout);
  restNotifyCancel(); stopLiveClock();
  if (typeof voiceSupported === "function" && voiceSupported()) speechSynthesis.cancel();
  document.getElementById("live-overlay").classList.remove("open");
  liveWakeLock(false);
  trial.restore();
  [currentWorkout, currentWorkoutExercises, currentWorkoutBlocks] = trial.prev;
  const done = trial; trial = null;
  return done;
}
async function trialQuit(){
  if (await appConfirm(t("Arrêter l'essai ? Rien n'est enregistré."), { ok: t("Arrêter") })) trialStop();
}
function trialKeep(){ const d = trialStop(); applyProgramDayObj(d.p, d.di); }
function trialOther(){ trialStop(); openProgramsOverlay(); }

const trialBadge = () => trialOn() ? `<div class="trial-badge" role="note">🧪 ${t("Mode essai : cette séance n'est pas enregistrée.")}</div>` : "";
function trialSummary(body, footer){
  const done = live.exercises.reduce((n, e) => n + e.loggedSets.filter(s => s.completed).length, 0);
  body.innerHTML = `<div class="live-summary">
      <div class="emoji">🧪</div>
      <h2>${t("Essai terminé !")}</h2>
      <p>${done ? t("Rien n'a été enregistré. Cette séance te convient ? Garde-la pour la faire vraiment.") : t("Rien n'a été enregistré. Tu peux garder cette séance, ou en essayer une autre.")}</p>
      ${leMoreHtml()}
      <button type="button" class="share-workout-btn" onclick="trialOther()">🔎 ${t("Voir les autres programmes")}</button>
      <button type="button" class="share-workout-btn" onclick="trialStop()">${t("Fermer sans garder")}</button>
    </div>`;
  footer.innerHTML = `<button class="live-next-btn" onclick="trialKeep()">${t("Garder cette séance")}</button>`;
}
