// Refaire une séance passée (chantier 65). Chargé par la page Sport ; le Calendrier y renvoie (sport.html?refaire=<id>).
//
// La séance choisie est recréée comme séance prévue, aujourd'hui ou plus tard : mêmes exercices, supersets, ordre et
// séries, mais avec les charges conseillées AUJOURD'HUI. L'originale n'est jamais modifiée.
// - Charges : computeProgression() (ou deloadProposal() si le jour choisi tombe dans la semaine de décharge), voir rdExo().
//   Pas fait depuis plus de 6 semaines : aucun conseil possible, la charge reste vide (jamais celle de l'époque).
// - Écriture : tout part en un seul bloc (offlineUndo.restore, offline.js) avec des identifiants choisis avant l'envoi.
//   Réseau coupé ou page fermée : l'envoi se termine plus tard, sans doublon. Refus du serveur : tout est retiré.
// - Hors ligne : les séances affichées sur la page Sport et les 4 dernières faites sont gardées en copie (rdPrefetch).

let rdOpening = false;

// ---------- lectures ----------
const RD_SETS = "set_number, weight_kg, reps, rpe, exercises!inner(id, name, position, workouts!inner(id, name, user_id, scheduled_at, created_at, is_deload))";
const rdRead = q => rsQuick(Promise.resolve(q).then(r => r.error ? null : r.data), null);
// Mêmes demandes que viewWorkoutDetail() : une séance déjà ouverte est lisible sans réseau
async function rdSource(id){
  const [workout, exercises] = await Promise.all([
    rdRead(supabaseClient.from("workouts").select("*").eq("id", id).single()),
    rdRead(supabaseClient.from("exercises").select("*").eq("workout_id", id).order("position", { ascending: true }))]);
  if (!workout || workout.user_id !== currentUser.id || !exercises) return null;
  const [sets, blocks] = await Promise.all([
    exercises.length ? rdRead(supabaseClient.from("workout_sets").select("*").in("exercise_id", exercises.map(e => e.id)).order("set_number", { ascending: true })) : [],
    exercises.some(e => e.block_id) ? rdRead(supabaseClient.from("workout_blocks").select("*").eq("workout_id", id).order("position", { ascending: true })) : []]);
  return sets && blocks ? { workout, exercises, sets, blocks } : null; // lecture incomplète : on ne copie pas la moitié d'une séance
}
// Dernières séries faites, tous exercices confondus : une seule demande, gardée en copie pour les charges conseillées hors ligne
const rdRecentSets = () => rdRead(supabaseClient.from("workout_sets").select(RD_SETS).eq("exercises.workouts.user_id", currentUser.id)
  .eq("completed", true).eq("is_warmup", false).order("completed_at", { ascending: false, nullsFirst: false }).limit(1000));
// nom → séances passées. missing = historique illisible (pas de réseau ni de copie)
async function rdHistories(names){
  const out = Object.create(null);
  let recent, missing = false;
  await Promise.all(names.map(async n => {
    out[n] = await rsQuick(fetchExerciseHistory(n), null);
    if (out[n]) return;
    const rows = await (recent = recent || rdRecentSets());
    if (!rows){ missing = true; out[n] = []; return; }
    const key = normalizeExoName(n);
    out[n] = exoSessionsFromRows(rows.filter(s => s.exercises && normalizeExoName(s.exercises.name) === key));
  }));
  return { byName: out, missing };
}
// En arrière-plan, l'une après l'autre : ce qu'il faut pour refaire ces séances à la salle sans réseau
const rdKept = new Set();
let rdQueue = Promise.resolve();
function rdPrefetch(ids){
  if (navigator.onLine === false) return;
  const todo = ["recent", ...ids].filter(id => !rdKept.has(id));
  todo.forEach(id => rdKept.add(id));
  todo.forEach(id => { rdQueue = rdQueue.then(() => id === "recent" ? rdRecentSets().then(rdKeepLast) : rdSource(id)).catch(() => {}); });
}
// Les 4 dernières séances faites : le lundi, ou avec une séance déjà prévue aujourd'hui, elles ne sont pas affichées sur la page
function rdKeepLast(rows){
  const last = {};
  (rows || []).forEach(s => { const w = s.exercises && s.exercises.workouts; if (w && w.id) last[w.id] = w.scheduled_at || w.created_at || ""; });
  rdPrefetch(Object.keys(last).sort((a, b) => String(last[b]).localeCompare(String(last[a]))).slice(0, 4));
}
window.addEventListener("calosport-synced", () => rdKept.clear()); // offline.js vient d'effacer les copies

// ---------- charges d'aujourd'hui ----------
const rdMain = s => !s.is_warmup && !s.no_rest_before;
const rdTop = list => Math.max(0, ...list.map(s => Number(s.weight_kg) || 0));
const rdRound = (kg, name) => Math.max(0.5, gymRound(Math.round(kg * 2) / 2, name, "near"));

// Séries d'un exercice. La charge est celle de la progression ; les répétitions restent celles de la séance, sauf :
// - même fourchette de reps qu'en ce moment : jamais plus que ce que la progression prévoit à cette charge
//   (charge augmentée = retour à 8 reps) ;
// - séance d'origine en séries plus longues qu'en ce moment : reps gardées, charge baissée d'après le 1RM estimé.
function rdExo(ex, sets, sessions, deload){
  const lib = EXERCISE_LIBRARY.find(e => e.id === ex.exercise_library_id)
    || EXERCISE_LIBRARY.find(e => normalizeExoName(e.name) === normalizeExoName(ex.name)) || null;
  const muscle = lib ? lib.muscle_group || "" : "";
  let src = sets.filter(s => s.exercise_id === ex.id).sort((a, b) => (b.is_warmup ? 1 : 0) - (a.is_warmup ? 1 : 0) || a.set_number - b.set_number);
  if (!src.length) src = Array.from({ length: Math.min(20, Math.max(1, ex.sets || 1)) }, (_, i) => ({ set_number: i + 1, reps: ex.reps }));
  const cardio = muscle === "Cardio" || src.some(s => s.duration_sec != null || s.distance_km != null);
  const main = src.filter(rdMain), oldTop = rdTop(main);
  const out = { ex, muscle, cardio, oldTop, kg: null, advice: "none",
    libId: lib ? lib.id : EXERCISE_LIBRARY.length ? null : ex.exercise_library_id, inLib: !!lib || !EXERCISE_LIBRARY.length };
  const row = (s, kg, reps) => ({ is_warmup: !!s.is_warmup, no_rest_before: !!s.no_rest_before, weight_kg: kg, reps,
    duration_sec: s.duration_sec ?? null, distance_km: s.distance_km ?? null });
  const p = cardio || !main.length ? null
    : deload ? deloadProposal(sessions, main.length, ex.name) : computeProgression(sessions, muscle, main.length, ex.name);
  if (!p){
    out.advice = cardio ? "cardio" : oldTop > 0 ? "lost" : "none";
    out.sets = src.map(s => row(s, null, s.reps ?? null));
    return out;
  }
  const most = Math.max(0, ...main.map(s => s.reps || 0)), planned = Math.max(...p.reps);
  const same = !most || repRange(most)[0] === p.range[0];
  let kg = p.kg;
  if (kg > 0 && !same && most > planned){
    const x = Math.min(kg, kg * (37 - Math.min(15, most)) / (37 - Math.min(15, planned)));
    kg = Math.max(0.5, gymRound(Math.floor(x * 2) / 2, ex.name, "down", p.kg));
  }
  Object.assign(out, { kg, advice: p.type });
  // Décharge : séries en moins, retirées à la fin (avec les dropsets qui les suivent)
  const keep = deload ? p.sets.length : main.length;
  let n = 0;
  out.sets = src.filter(s => { if (rdMain(s)) n++; return s.is_warmup || n <= keep; });
  let i = 0;
  out.sets = out.sets.map(s => {
    const old = Number(s.weight_kg) || 0;
    if (!rdMain(s)) // échauffement et dropset : même écart avec la charge principale qu'à l'époque
      return row(s, kg > 0 && old && oldTop ? Math.min(kg, rdRound(kg * old / oldTop, ex.name)) : null, s.reps ?? null);
    const goal = p.reps[Math.min(i++, p.reps.length - 1)];
    return row(s, kg > 0 ? kg : null, s.reps == null ? goal : same ? Math.min(s.reps, goal) : s.reps);
  });
  out.fewerReps = out.sets.filter(rdMain).some((s, k) => (main[k].reps || 0) > s.reps);
  return out;
}

// Semaine de décharge en cours ce jour-là ?
function rdDeloadOn(day){ const st = deloadActive(); return !!st && day <= st.end; }
function rdPlan(src, hist, deload){
  return src.exercises.map(ex => rdExo(ex, src.sets, hist.byName[ex.name] || [], deload));
}

// ---------- écriture ----------
function rdSteps(src, plan, when, deload){
  const w = src.workout, uid = offlineUndo.uuid, wid = uid();
  const workout = { id: wid, user_id: currentUser.id, name: w.name, workout_type: w.workout_type, duration_min: w.duration_min,
    calories_burned: w.calories_burned, scheduled_at: when.toISOString(), created_at: new Date().toISOString(), completed: false, is_deload: deload,
    ...(w.friends_hidden ? { friends_hidden: true } : {}) }; // séance cachée à mes amis : la nouvelle l'est aussi
  const count = o => o.sets.filter(rdMain).length || 1;
  const blockId = {};
  const blocks = src.blocks.map((b, i) => {
    blockId[b.id] = uid();
    const tours = Math.max(1, ...plan.filter(o => o.ex.block_id === b.id).map(count));
    return { id: blockId[b.id], workout_id: wid, block_type: b.block_type, rounds: deload ? tours : b.rounds ?? tours, rest_between_rounds: b.rest_between_rounds, position: b.position ?? i };
  });
  const sets = [];
  const exercises = plan.map((o, i) => {
    const id = uid(), block = blockId[o.ex.block_id] || null, num = { true: 0, false: 0 };
    o.sets.forEach(s => sets.push({ id: uid(), exercise_id: id, set_number: ++num[s.is_warmup], ...s, completed: false, completed_at: null }));
    const first = o.sets.find(rdMain) || o.sets[0] || {};
    return { id, workout_id: wid, name: o.ex.name, exercise_library_id: o.libId, sets: count(o), reps: first.reps ?? null,
      rest_seconds: o.ex.rest_seconds, position: i, block_id: block, block_order: block ? o.ex.block_order : null };
  });
  return { wid, steps: [{ table: "workouts", rows: [workout] }, { table: "workout_blocks", rows: blocks }, { table: "exercises", rows: exercises }, { table: "workout_sets", rows: sets }] };
}
// "ok", "pending" (partira au retour du réseau) ou "failed" (rien n'est resté)
async function rdSave({ wid, steps }){
  const remove = async () => { const { error } = await supabaseClient.from("workouts").delete().eq("id", wid); return !error; };
  if (!(await offlineUndo.ready())){ // navigateur sans stockage : une étape après l'autre
    for (const s of steps){
      if (!s.rows.length) continue;
      const { error } = await supabaseClient.from(s.table).insert(s.rows);
      if (error){ console.error("Refaire une séance", error); await remove(); return "failed"; }
    }
    return "ok";
  }
  window.rdSending = true; // undo.js : pas de bandeau « Réessayer », on s'en occupe ici
  let res;
  try {
    res = await offlineUndo.restore(steps, { table: "workouts", id: wid, kind: "copy" });
    if (res.state === "failed" && await remove()) await offlineUndo.drop(res.batch);
  } finally { window.rdSending = false; }
  if (res.state === "failed") window.dispatchEvent(new CustomEvent("calosport-restore-failed")); // retrait impossible : undo.js le propose
  return res.state;
}

// ---------- fenêtre ----------
const rdName = n => escHtml(typeof nameEn === "function" ? nameEn(n) : n);
const rdKg = kg => `${histWeight(kg)} ${weightUnitLabel()}`;
function rdSetsText(o){
  const main = o.sets.filter(rdMain), warm = o.sets.filter(s => s.is_warmup).length;
  let txt;
  if (o.cardio) txt = main.map(s => cardioSetText(s.distance_km, s.duration_sec)).filter(Boolean).join(" + ") || t("Durée à noter");
  else {
    const reps = main.map(s => s.reps ?? "?");
    txt = reps.every(r => r === reps[0]) ? `${reps.length} × ${reps[0]}` : reps.join(" · ") + " " + t("reps");
    if (o.kg > 0) txt += ` · <b>${rdKg(o.kg)}</b>`;
    else if (o.advice === "lost") txt += " · " + t("charge à choisir");
  }
  return txt + (warm ? ` <small>+ ${warm === 1 ? t("1 série d'échauffement") : t("{n} séries d'échauffement", { n: warm })}</small>` : "");
}
function rdRowHtml(o, letters){
  const was = !o.cardio && o.oldTop > 0 && Math.abs(o.oldTop - (o.kg || 0)) > 0.01 ? `<small>${t("à l'époque : {x}", { x: rdKg(o.oldTop) })}</small>` : "";
  const tag = letters[o.ex.block_id] ? `<span class="rd-tag">🔗 ${letters[o.ex.block_id]}</span>` : "";
  return `<li><span class="rd-n">${tag}${rdName(o.ex.name)}</span><span>${rdSetsText(o)}</span>${was}</li>`;
}
// Remarques sur la séance pour ce jour-là (hors jour déjà pris)
function rdNotes(src, plan, hist, day, deload){
  const names = l => [...new Set(l.map(o => rdName(o.ex.name)))].join(", ");
  const lines = [], lost = plan.filter(o => o.advice === "lost"), gone = plan.filter(o => !o.inLib), less = plan.filter(o => o.fewerReps);
  if (!plan.length) lines.push(t("Aucun exercice n'est noté dans cette séance : seuls son nom et sa durée seront repris."));
  if (deload) lines.push("🔵 " + t("Semaine de décharge ce jour-là : la séance est allégée (moins de séries, charges baissées)."));
  else if (src.workout.is_deload) lines.push(t("C'était une séance de décharge : elle a moins de séries que d'habitude."));
  if (hist.missing) lines.push("📴 " + t("Sans réseau, certaines charges n'ont pas pu être calculées : tu les choisiras sur place."));
  else if (lost.length) lines.push(t("Pas fait depuis plus de 6 semaines : {x}. Reprends léger, tu choisiras la charge sur place.", { x: names(lost) }));
  if (less.length && !deload) lines.push(t("Répétitions ajustées à ta charge du moment : {x}.", { x: names(less) }));
  if (gone.length) lines.push(t("Plus dans ta bibliothèque, mais gardé dans la séance : {x}.", { x: names(gone) }));
  if (src.workout.scheduled_at && rsNameHasDate(src.workout)) lines.push(t("La date écrite dans le nom ne change pas toute seule : tu peux modifier le nom sur la page Sport."));
  const care = [];
  const hurt = plan.map(o => ({ o, pains: painsForMuscle(o.muscle).filter(p => p.end_date >= day) })).filter(x => x.pains.length);
  if (hurt.length) care.push("🩹 " + t("Tu as signalé une douleur ({z}). À alléger ou remplacer pendant la séance : {x}. Arrête si ça fait mal.",
    { z: [...new Set(hurt.flatMap(x => x.pains.map(p => t(p.zone))))].join(", "), x: names(hurt.map(x => x.o)) }));
  if (pauseIsDay(day)) care.push("⏸️ " + t("Tu es en pause ce jour-là : tu peux garder cette date, mais tu n'auras pas de rappel."));
  return { lines, care };
}
// Même heure que la séance d'origine ; aujourd'hui, maintenant si cette heure est déjà passée
function rdTime(src, day){
  const hm = d => d.toTimeString().slice(0, 5), now = hm(new Date());
  const at = src.workout.scheduled_at ? hm(new Date(src.workout.scheduled_at)) : "18:00";
  return day === localISODate() && at < now ? now : at;
}
const rdWhen = (day, time) => { const [y, m, d] = day.split("-").map(Number), [h, mi] = time.split(":").map(Number); return new Date(y, m - 1, d, h, mi); };

// quick : créée tout de suite pour aujourd'hui, sauf s'il y a quelque chose à dire avant
async function rdOpen(id, quick){
  if (!id || rdOpening || rsBusy) return;
  rdOpening = true;
  const wait = rsDialog(`<h2>${t("Refaire cette séance")}</h2><p role="status">${t("Je prépare ta séance avec tes charges du moment…")}</p>
    <div class="rs-actions"><button type="button" class="rs-btn">${t("Annuler")}</button></div>`, t("Refaire cette séance"));
  let stopped = false;
  wait.querySelector("button").onclick = () => wait.close();
  wait.addEventListener("close", () => { stopped = true; });
  try {
    const [src, planned, done] = await Promise.all([rdSource(id), rsQuick(rsPlanned(), null), rsQuick(rsDone(), []), loadPausePeriods(currentUser.id)]);
    if (stopped) return;
    if (!src){
      wait.close();
      appAlert(navigator.onLine === false
        ? t("Sans réseau, seules tes dernières séances peuvent être refaites. Réessaie avec du réseau.")
        : t("Impossible de lire cette séance pour le moment. Réessaie dans un instant."));
      return;
    }
    const hist = await rdHistories([...new Set(src.exercises.map(e => e.name).filter(Boolean))]);
    if (stopped) return;
    const today = localISODate(), deload = rdDeloadOn(today);
    if (quick && planned && src.exercises.length && !planned.some(w => rsDayKey(w.scheduled_at) === today)){
      const plan = rdPlan(src, hist, deload);
      if (!rdNotes(src, plan, hist, today, deload).care.length){
        await rdCreate(wait, src, plan, today, rdTime(src, today), deload);
        return;
      }
    }
    rdChoice(src, hist, planned, done, quick ? today : null);
  } catch (e){
    console.error("Refaire une séance", e);
    wait.close();
    appAlert(t("Impossible de lire cette séance pour le moment. Réessaie dans un instant."));
  } finally { rdOpening = false; }
}
// Boutons « Refaire une séance en un clic » (sport-programs.js)
function repeatWorkout(id){ return rdOpen(id, true); }

function rdChoice(src, hist, planned, done, start){
  const w = src.workout, today = localISODate(), tomorrow = rsAddDays(today, 1);
  const short = k => rsDateText(k, { weekday: "short", day: "numeric", month: "short" });
  const letters = {}; src.blocks.forEach((b, i) => { letters[b.id] = String.fromCharCode(65 + i); });
  const chip = (id, label, sub) => `<button type="button" class="rs-chip" data-day="${id}" aria-pressed="false"><b>${label}</b><small>${sub}</small></button>`;
  const d = rsDialog(`<h2>${t("Refaire cette séance")}</h2>
    <p class="rs-what"><b>${escHtml(w.name || t("Séance"))}</b>${w.scheduled_at ? `<span>${t("Faite le {x}", { x: rsDateText(rsDayKey(w.scheduled_at), { day: "numeric", month: "long", year: "numeric" }) })}</span>` : ""}</p>
    <div class="rs-chips" role="group" aria-label="${escHtml(t("Quand ?"))}">
      ${chip(today, t("Aujourd'hui"), short(today))}${chip(tomorrow, t("Demain"), short(tomorrow))}${chip("pick", t("Un autre jour"), t("Choisir la date"))}
    </div>
    <div class="rd-when"><label class="rs-date" data-f="date" hidden><span>${t("Date")}</span><input type="date" min="${today}" max="${rsAddDays(today, 365)}"></label>
    <label class="rs-date"><span>${t("Heure")}</span><input type="time" required></label></div>
    <div class="rs-info" data-f="care" role="status" aria-live="polite"></div>
    ${src.exercises.length ? `<div class="rd-title">${t("Avec tes charges d'aujourd'hui")}</div><ul class="rd-list"></ul>` : ""}
    <div class="rs-info" data-f="info"></div>
    <div class="rs-actions rd-go"><button type="button" class="rs-btn" data-a="no">${t("Annuler")}</button>
    <button type="button" class="rs-btn ok" data-a="go" disabled>${t("Prévoir la séance")}</button></div>`, t("Refaire cette séance"));
  const date = d.querySelector("input[type=date]"), time = d.querySelector("input[type=time]"), go = d.querySelector("[data-a=go]");
  let day = start, picking = false, ownTime = false, plan = [], deload = false;

  const update = () => {
    if (!ownTime) time.value = rdTime(src, day || tomorrow);
    deload = rdDeloadOn(day || tomorrow);
    plan = rdPlan(src, hist, deload);
    d.querySelectorAll(".rs-chip").forEach(c => c.setAttribute("aria-pressed", String(picking ? c.dataset.day === "pick" : c.dataset.day === day)));
    d.querySelector("[data-f=date]").hidden = !picking;
    go.disabled = !day || !time.value;
    const notes = rdNotes(src, plan, hist, day || tomorrow, deload), care = day ? notes.care : [];
    const busy = day ? [...(planned || []), ...done].filter(x => rsDayKey(x.scheduled_at) === day) : [];
    if (busy.length) care.unshift("⚠️ " + t("Tu as déjà une séance ce jour-là : {x}. Tu peux garder cette date ou en choisir une autre.",
      { x: busy.map(x => `« ${escHtml(x.name || t("Séance"))} »`).join(", ") }));
    const html = l => l.map(x => `<p>${x}</p>`).join("");
    d.querySelector("[data-f=care]").innerHTML = html(care);
    d.querySelector("[data-f=info]").innerHTML = html(notes.lines);
    const list = d.querySelector(".rd-list");
    if (list) list.innerHTML = plan.map(o => rdRowHtml(o, letters)).join("");
  };
  const pickDate = () => date.value >= today && date.value <= date.max ? date.value : null;
  d.querySelectorAll(".rs-chip").forEach(c => c.onclick = () => {
    picking = c.dataset.day === "pick";
    day = picking ? pickDate() : c.dataset.day;
    update();
    if (picking){ date.focus(); try { date.showPicker(); } catch (e){} }
  });
  date.oninput = () => { day = pickDate(); update(); };
  time.oninput = () => { ownTime = true; go.disabled = !day || !time.value; };
  d.querySelector("[data-a=no]").onclick = () => { if (!rsBusy) d.close(); };
  go.onclick = () => rdCreate(d, src, plan, day, time.value, deload);
  update();
}

async function rdCreate(d, src, plan, day, time, deload){
  if (rsBusy || !day || !time) return;
  rsBusy = true; // reschedule.js : la fenêtre ne se ferme pas pendant l'envoi
  d.querySelectorAll("button, input").forEach(b => { b.disabled = true; });
  const go = d.querySelector("[data-a=go]");
  if (go) go.textContent = t("Enregistrement…");
  const made = rdSteps(src, plan, rdWhen(day, time), deload);
  let state = "failed";
  try { state = await rdSave(made); }
  catch (e){ console.error("Refaire une séance", e); }
  finally { rsBusy = false; }
  if (d.open) d.close();
  if (state === "failed"){ appAlert(t("La séance n'a pas pu être créée : rien n'a été ajouté. Réessaie dans un instant.")); return; }
  const today = day === localISODate();
  if (today) window.sportWantedId = made.wid; // affichée comme séance du jour, même s'il y en a déjà une
  closeDetailOverlay();
  rsToast(state === "pending" ? t("C'est noté : ta séance sera envoyée dès le retour du réseau.")
    : today ? t("C'est prêt : ta séance t'attend 💪") : t("C'est noté : rendez-vous {x} 💪", { x: rsDateText(day) }));
  if (window.pageTabShow) pageTabShow("seance");
  await loadSport();
  if (today) window.scrollTo({ top: 0, behavior: "smooth" });
}

(function(){
  const st = document.createElement("style");
  st.textContent = `
    .rd-when{ display:flex; gap:10px; }
    .rd-when .rs-date{ flex:1 1 0; min-width:0; }
    :root[data-theme="dark"] .rd-when input{ color-scheme:dark; }
    .rd-go{ position:sticky; bottom:-18px; margin:0 -20px -18px; padding:12px 20px 18px; background:var(--surface); }
    .share-workout-btn.rd-next{ margin-top:0; }
    .rd-title{ font-weight:700; font-size:13px; margin:4px 0 2px; }
    .rd-list{ list-style:none; margin:0 0 12px; padding:0; }
    .rd-list li{ padding:8px 0; border-bottom:1px solid var(--line); overflow-wrap:anywhere; }
    .rd-list li > span, .rd-list li > small{ display:block; }
    .rd-n{ font-weight:600; }
    .rd-tag{ display:inline-block; margin-right:6px; padding:0 7px; border-radius:999px; border:1px solid var(--line); font-size:12px; }`;
  document.head.appendChild(st);
})();
