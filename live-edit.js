// Calosport — page Sport : modifier la séance pendant qu'on la fait (chargé juste après sport-live.js et machine-busy.js).
//  - séries : en ajouter une, en supprimer une, corriger une série déjà validée ;
//  - exercices : fenêtre « Exercices de la séance » pour aller à l'un d'eux, en ajouter un ou en supprimer un.
// Tout est enregistré tout de suite (recharger la page ne perd rien), hors ligne compris (file d'offline.js).
// Les écritures se suivent dans live.editQ ; saveSet() l'attend, pour ne jamais enregistrer deux fois la même série.
// Suppressions annulables 5 s (undo.js).

const leCur = () => live.exercises[live.currentExoIndex];
const leWork = exo => exo.loggedSets.filter(s => !s.isWarmup);
const LE_FAIL = "La modification n'a pas pu être enregistrée. Vérifie ta connexion et réessaie.";

// Écriture à la suite des précédentes. En cas d'échec : message, la séance affichée reste utilisable.
function leQueue(job){
  const run = (live.editQ || Promise.resolve()).then(job).catch(e => { console.error("Modification de la séance", e); appAlert(LE_FAIL); });
  live.editQ = run;
  return run;
}
const leCheck = ({ error, data }) => { if (error) throw new Error(error.message); return data; };

function leRow(exo, s){
  const row = { exercise_id: exo.id, set_number: s.set_number, is_warmup: !!s.isWarmup, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null,
    completed: !!s.completed };
  if (s.noRestBefore) row.no_rest_before = true;
  if (s.rpe != null) row.rpe = s.rpe;
  if (s.completed) row.completed_at = s.completedAt || new Date().toISOString();
  if (exo.cardio){ row.distance_km = s.distance_km ?? null; row.duration_sec = s.duration_sec ?? null; }
  return row;
}

// Recopie dans la base la liste des séries telle qu'affichée : séries jamais enregistrées ajoutées (sinon, après un
// rechargement, seules les autres existeraient), numéros refaits, nombre de séries prévues mis à jour.
function leSync(exo){
  const waiting = exo.loggedSets.map(s => s.savePromise).filter(Boolean);
  delete exoHistoryCache[normalizeExoName(exo.name)];
  return leQueue(async () => {
    await Promise.all(waiting);
    for (const s of exo.loggedSets.slice()){
      // Valeurs retenues avant l'envoi : une autre modification peut changer le numéro pendant ce temps
      const num = s.set_number, drop = !!s.noRestBefore;
      if (!s.dbId){
        const d = leCheck(await supabaseClient.from("workout_sets").insert(leRow(exo, s)).select().single());
        s.dbId = d.id;
      } else if (s.dbNum !== num || s.dbDrop !== drop){
        const v = { set_number: num };
        if (s.dbDrop !== drop) v.no_rest_before = drop;
        leCheck(await supabaseClient.from("workout_sets").update(v).eq("id", s.dbId));
      }
      s.dbNum = num; s.dbDrop = drop;
    }
    leCheck(await supabaseClient.from("exercises").update({ sets: Math.max(1, leWork(exo).length) }).eq("id", exo.id));
  });
}
// Avant tout changement de numéro : retient ce que la base contient déjà
function leMark(exo){
  exo.loggedSets.forEach(s => { if (s.dbNum === undefined){ s.dbNum = s.set_number; s.dbDrop = !!s.noRestBefore; } });
}
function leRenumber(exo){
  let w = 0, n = 0;
  exo.loggedSets.forEach(s => { s.set_number = s.isWarmup ? ++w : ++n; });
  const first = leWork(exo)[0];
  if (first) first.noRestBefore = false;   // un dropset suit toujours une série
}
// Records annoncés : refaits d'après les séries qui restent validées
function leRecords(exo){
  const name = exo.name, kg0 = live.priorRecords[name] || 0, e0 = live.priorE1rm[name] || 0, rec = {};
  live.exercises.filter(e => e.name === name).forEach(e => leWork(e).filter(s => s.completed && s.weight_kg > 0).forEach(s => {
    const e1 = estimated1rm(s.weight_kg, s.reps);
    if (kg0 && s.weight_kg > kg0 + 0.01) rec.kg = Math.max(rec.kg || 0, s.weight_kg);
    if (e0 && e1 > e0 + 0.05) rec.e1rm = Math.max(rec.e1rm || 0, e1);
  }));
  if (rec.kg || rec.e1rm) live.recordsBroken[name] = rec; else delete live.recordsBroken[name];
}
function leDraw(){
  live.rowsExoIdx = null;
  renderLiveBody();
}
// Quitte le repos ou l'écran de fin pour revenir sur un exercice
function leGoTo(exo){
  if (live.timer) clearInterval(live.timer);
  restNotifyCancel();
  live.phase = "log"; live.endTime = null; live.replacing = false;
  live.currentExoIndex = live.exercises.indexOf(exo);
}
const leTop = () => { const b = document.getElementById("live-body"); if (b) b.scrollTop = 0; };

// ---------- séries ----------
// exo donné : depuis le repos ou l'écran de fin (« encore une série »), on y retourne
function leAddSet(back){
  const exo = leCur();
  liveKeepDrafts(); leMark(exo);
  const last = leWork(exo).pop();
  exo.loggedSets.push({ set_number: leWork(exo).length + 1, weight_kg: last ? last.weight_kg : null, reps: last ? last.reps : null, completed: false, dbId: null,
    isWarmup: false, noRestBefore: false, rpe: null, distance_km: last ? last.distance_km ?? null : null, duration_sec: last ? last.duration_sec ?? null : null });
  live.rpeQueue = live.rpeQueue.filter(i => i !== live.currentExoIndex);   // exercice pas fini : le ressenti sera demandé après
  live.rpeAsked[live.currentExoIndex] = false;
  if (back) leGoTo(exo);
  leDraw(); leSync(exo);
  const row = document.getElementById("set-row-" + (exo.loggedSets.length - 1));
  if (row) row.scrollIntoView({ block: "center" });
  return exo;
}

function leToggle(){ live.editing = !live.editing; liveKeepDrafts(); leDraw(); }

async function leRemoveSet(i){
  const exo = leCur(), s = exo.loggedSets[i];
  if (!s) return;
  if (!s.isWarmup && leWork(exo).length === 1){ leRemoveExo(exo.id); return; }
  if (s.completed && !await appConfirm("Supprimer cette série déjà faite ?", { ok: "Supprimer", danger: true })) return;
  if (!live || leCur() !== exo || !exo.loggedSets.includes(s)) return;
  liveKeepDrafts(); leMark(exo);
  const before = exo.loggedSets.slice(), drops = before.map(x => !!x.noRestBefore), pending = s.savePromise;
  exo.loggedSets = before.filter(x => x !== s);
  leRenumber(exo);
  if (s.completed) leRecords(exo);
  leDraw();
  leQueue(async () => { await pending; if (s.dbId) leCheck(await supabaseClient.from("workout_sets").delete().eq("id", s.dbId)); s.dbId = null; });
  leSync(exo);
  const session = live;
  undoableAdd({ label: t(s.isWarmup ? "Échauffement supprimé" : "Série supprimée"), refresh: async () => {}, undo: async () => {
    if (live !== session || !live.exercises.includes(exo)) return {};
    liveKeepDrafts();
    // Remise à sa place parmi les séries d'aujourd'hui (d'autres ont pu être ajoutées depuis)
    const now = exo.loggedSets, prev = before.slice(0, before.indexOf(s)).reverse().find(x => now.includes(x));
    now.splice(prev ? now.indexOf(prev) + 1 : 0, 0, s);
    before.forEach((x, k) => { if (now.includes(x)) x.noRestBefore = drops[k]; });
    s.savePromise = null;
    leRenumber(exo);
    if (s.completed) leRecords(exo);
    leDraw(); await leSync(exo);
    return {};
  } });
}

// Série validée par erreur ou mal saisie : elle redevient modifiable
function leReopenSet(i){
  const exo = leCur(), s = exo.loggedSets[i];
  if (!s || !s.completed) return;
  liveKeepDrafts();
  const pending = s.savePromise;
  s.completed = false; s.savePromise = null;
  delete exoHistoryCache[normalizeExoName(exo.name)];
  live.rpeQueue = live.rpeQueue.filter(k => k !== live.currentExoIndex);
  leRecords(exo);
  live.editing = false;
  leDraw();
  leQueue(async () => { await pending; if (s.dbId) leCheck(await supabaseClient.from("workout_sets").update({ completed: false, completed_at: null }).eq("id", s.dbId)); });
  const w = document.querySelector(`#set-row-${i} input`);
  if (w) w.focus();
}

// Boutons sous les séries (appelé par renderLiveBody)
function leSetsHtml(){
  return `<div class="le-bar">
      <button type="button" class="le-btn le-add" onclick="leAddSet()">+ <span>Ajouter une série</span></button>
      <button type="button" class="le-btn" onclick="leToggle()" aria-pressed="${live.editing ? "true" : "false"}">${live.editing ? "<span>Terminé</span>" : "✏️ <span>Modifier les séries</span>"}</button>
    </div>${leExosBtnHtml()}`;
}
const leExosBtnHtml = () => `<button type="button" class="le-btn le-exos" onclick="leOpenExos()">📋 <span>Ajouter ou supprimer un exercice</span></button>`;
// Mode « Modifier » : à la place du bouton de validation
function leRowBtns(s, i){
  const n = (s.isWarmup ? t("échauffement") : t("série")) + " " + (s.set_number ?? i + 1);
  return `<div class="le-row-btns">${s.completed ? `<button type="button" class="le-ic" onclick="leReopenSet(${i})" aria-label="${escHtml(t("Corriger") + " : " + n)}">✏️</button>` : ""}
    <button type="button" class="le-ic del" onclick="leRemoveSet(${i})" aria-label="${escHtml(t("Supprimer") + " : " + n)}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>`;
}
// Repos et écran de fin : dernière série d'un exercice déjà validée, on peut encore en faire une
function leMoreHtml(){
  const exo = leCur();
  if (!exo) return "";
  const done = exo.loggedSets.every(s => s.completed);
  return `<div class="le-more">${done ? `<button type="button" class="le-btn le-add" onclick="leAddSet(true)">+ <span>Encore une série</span> <span class="le-n" translate="no">${escHtml(nameEn(exo.name))}</span></button>` : ""}${leExosBtnHtml()}</div>`;
}

// ---------- exercices ----------
function leDialog(){
  let d = document.getElementById("le-dialog");
  if (!d){
    d = document.createElement("dialog");
    d.id = "le-dialog"; d.className = "le-dialog"; d.setAttribute("aria-labelledby", "le-title");
    d.addEventListener("click", e => { if (e.target === d) d.close(); });
    document.body.appendChild(d);
  }
  return d;
}
function leOpenExos(){
  liveKeepDrafts();
  const d = leDialog();
  d.innerHTML = `<div class="le-in"><h2 id="le-title">Exercices de la séance</h2>
    <p class="le-help">Touche un exercice pour y aller.</p>
    <div class="le-list">${live.exercises.map((e, i) => {
      const w = leWork(e), n = w.filter(s => s.completed).length;
      return `<div class="le-item${i === live.currentExoIndex && live.phase !== "summary" ? " on" : ""}">
        <button type="button" class="le-go" onclick="leGo('${e.id}')"><b translate="no">${escHtml(nameEn(e.name))}</b><span>${t("Séries faites : {n} sur {a}", { n, a: w.length })}</span></button>
        <button type="button" class="le-ic del" onclick="leRemoveExo('${e.id}')" aria-label="${escHtml(t("Supprimer") + " : " + nameEn(e.name))}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
      </div>`; }).join("")}</div>
    <button type="button" class="le-btn le-add" onclick="lePickExo()">+ <span>Ajouter un exercice</span></button>
    <button type="button" class="le-btn" onclick="leDialog().close()">Fermer</button></div>`;
  if (!d.open) d.showModal();
}
function leGo(id){
  const exo = live.exercises.find(e => e.id === id);
  leDialog().close();
  if (!exo) return;
  liveKeepDrafts(); leGoTo(exo); leDraw(); leTop();
}

function lePickExo(){
  leDialog().close();
  openExoPicker(null, { lib: id => leAddExo(EXERCISE_LIBRARY.find(e => e.id === id)), create: leCreateExo });
}
// Nouvel exercice dans la bibliothèque de la personne (ou celui du même nom, s'il existe)
async function leCreateLib(name, muscle){
  const same = EXERCISE_LIBRARY.find(e => pickerNorm(e.name) === pickerNorm(name));
  if (same) return same;
  const { data, error } = await supabaseClient.from("exercise_library").insert({ user_id: currentUser.id, name, muscle_group: muscle || "Autre" }).select().single();
  if (error || !data){ appAlert("Impossible de créer cet exercice pour le moment. Choisis-en un dans la liste, ou réessaie avec du réseau."); return null; }
  EXERCISE_LIBRARY.push(data);
  return data;
}
async function leCreateExo(name, muscle){ return leAddExo(await leCreateLib(name, muscle)); }

// Ajouté à la fin de la séance, avec les charges de la dernière fois (mêmes règles qu'au lancement)
async function leAddExo(lib){
  if (!lib || !live || live.addingExo) return;
  const session = live, fromSummary = live.phase === "summary";
  live.addingExo = true;
  try {
    const cardio = liveIsCardio(lib.id, lib.name);
    const past = (await loadExerciseHistory(lib.name)).filter(se => se.workoutId !== session.workout.id && effSets(se).length <= 8);
    const last = past[0] || null, n = cardio ? 1 : last ? Math.min(6, Math.max(1, effSets(last).length)) : 3;
    const sug = cardio ? null : session.workout.is_deload ? deloadProposal(past, n, lib.name) : computeProgression(past, muscleOfExercise(lib.name), n, lib.name);
    const count = sug && sug.sets && sug.sets.length ? sug.sets.length : n;
    const sets = Array.from({ length: count }, (_, i) => {
      const goal = sug && sug.sets ? sug.sets[i] : null, ref = last && last.sets.length ? last.sets[Math.min(i, last.sets.length - 1)] : null;
      return { set_number: i + 1, weight_kg: goal && goal.kg > 0 ? goal.kg : ref && ref.kg != null ? ref.kg : null, reps: goal ? goal.reps : ref ? ref.reps : cardio ? null : 10,
        completed: false, dbId: null, isWarmup: false, noRestBefore: false, rpe: null, distance_km: null, duration_sec: null };
    });
    await session.editQ;
    const { data: top } = await supabaseClient.from("exercises").select("id, position").eq("workout_id", session.workout.id);
    const position = Math.max(session.exercises.length - 1, ...(top || []).map(e => e.position || 0)) + 1;
    const { data, error } = await supabaseClient.from("exercises").insert({ workout_id: session.workout.id, exercise_library_id: lib.id, name: lib.name,
      sets: count, reps: sets[0].reps, rest_seconds: 90, position, done: false }).select().single();
    if (error || !data){ appAlert(LE_FAIL); return; }
    if (live !== session) return;
    const exo = { id: data.id, name: lib.name, libId: lib.id, cardio, rest_seconds: 90, loggedSets: sets, blockId: null, blockOrder: 0, prefilled: !!last };
    liveKeepDrafts();
    live.exercises.push(exo);
    live.lastByName[lib.name] = last;
    if (sug){ sug.applied = true; live.suggestions[lib.name] = sug; }
    live.priorRecords[lib.name] = Math.max(0, ...past.map(se => se.topKg || 0));
    live.priorE1rm[lib.name] = Math.max(0, ...past.map(se => se.e1rm || 0));
    live.priorVolume[lib.name] = Math.max(0, ...past.map(se => se.volume || 0));
    EXO_LAST_DONE = null;
    const saved = leSync(exo);
    if (typeof busySave === "function") busySave();
    if (fromSummary){ leGoTo(exo); }
    leDraw();
    if (fromSummary) leTop();
    else showPRToast(t("Ajouté à la fin de la séance : {x}", { x: nameEn(lib.name) }));
    await saved;
  } finally { session.addingExo = false; }
}

// Tout ce qui est repéré par numéro d'exercice suit son exercice (même liste que busyApply de machine-busy.js)
function leSetExercises(list){
  const old = live.exercises, map = i => i == null || !old[i] ? null : list.indexOf(old[i]);
  const remap = o => Object.fromEntries(Object.entries(o).map(([i, v]) => [map(+i), v]).filter(([i]) => i != null && i >= 0));
  live.exoMs = remap(live.exoMs); live.rpeAsked = remap(live.rpeAsked);
  live.rpeQueue = live.rpeQueue.map(map).filter(i => i != null && i >= 0);
  if (live.exoCur != null){ const c = map(live.exoCur); if (c >= 0) live.exoCur = c; else { live.exoCur = null; live.exoSince = Date.now(); } }
  live.exercises = list;
}
async function leRemoveExo(id){
  const session = live, exo = live.exercises.find(e => e.id === id);
  leDialog().close();
  if (!exo) return;
  if (live.exercises.length === 1){ appAlert("C'est le seul exercice de la séance. Ajoute d'abord celui que tu veux faire, puis supprime celui-ci."); return; }
  liveKeepDrafts();
  await session.editQ; await Promise.all(exo.loggedSets.map(s => s.savePromise).filter(Boolean));
  let removed = null;
  await undoableDelete({ table: "exercises", id, label: "Exercice supprimé",
    confirm: { text: "Supprimer cet exercice de la séance ?",
      setsText: exo.loggedSets.some(s => s.completed) ? "Supprimer cet exercice et ses séries déjà faites ?" : "Supprimer cet exercice de la séance ?" },
    refresh: async () => {   // appelé après la suppression, puis après « Annuler »
      if (live !== session) return;
      liveKeepDrafts(); live.rowsExoIdx = null;
      const shown = leCur(), coming = live.phase === "rest" ? live.exercises[live.nextExoIdx] : null;
      if (!removed){
        const at = live.exercises.indexOf(exo), mates = live.exercises.filter(e => e !== exo && e.blockId && e.blockId === exo.blockId);
        removed = { prev: live.exercises[at - 1] || null, ms: live.exoMs[at], block: exo.blockId, alone: mates.length === 1 ? mates[0] : null };
        if (removed.alone) removed.alone.blockId = null;   // superset à un seul exercice : plus un superset
        const next = live.exercises[at + 1] || live.exercises[at - 1];
        leSetExercises(live.exercises.filter(e => e !== exo));
        live.currentExoIndex = live.exercises.indexOf(shown === exo ? (coming && coming !== exo ? coming : next) : shown);
        if (live.phase === "rest"){
          const go = coming === exo ? next : coming;
          live.nextExoIdx = live.exercises.indexOf(go);
          if (coming === exo) live.restLabel = `Ensuite : ${go.name}`;
        }
      } else {
        const list = live.exercises.slice();
        list.splice(removed.prev ? list.indexOf(removed.prev) + 1 : 0, 0, exo);
        if (removed.alone) removed.alone.blockId = removed.block;
        leSetExercises(list);
        if (removed.ms) live.exoMs[list.indexOf(exo)] = removed.ms;
        live.currentExoIndex = list.indexOf(shown);
        if (coming) live.nextExoIdx = list.indexOf(coming);
        removed = null;
      }
      delete exoHistoryCache[normalizeExoName(exo.name)];
      leRecords(exo);
      if (typeof busySave === "function") busySave();
      leDraw();
    } });
}
