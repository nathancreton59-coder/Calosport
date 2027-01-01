// « J'ai peu de temps » (Calosport+) : la séance du jour ramenée à 20, 30 ou 45 minutes. Chargé par sport.html après live-edit.js.
//
// La séance enregistrée ne change pas : on choisit seulement ce qui est affiché aujourd'hui. Les exercices et séries laissés
// de côté restent dans la séance, non validés (comme quand on passe un exercice), et reviennent si on touche « Séance complète ».
// Le choix est gardé jusqu'à la fin de la séance (localStorage calosport-short-<id> = { id, min, keep: { exercice: séries } }),
// pour qu'un rechargement de la page retrouve la même séance courte. Une série déjà validée n'est jamais retirée.

const SS_MINUTES = [20, 30, 45];
const SS_SWITCH = 60;      // changer d'exercice, régler la machine (secondes)
// Mouvements qui font travailler plusieurs muscles : gardés en premier
const SS_MAIN = new Set(["squat", "deadlift", "hinge", "hpress", "incline", "vpress", "vpull", "hpull", "lunge", "hipthrust", "dip", "pushup", "thruster", "olympic", "closepress", "pike"]);

const ssWork = s => s.reps ? Math.min(75, Math.max(25, s.reps * 4)) : 40;   // durée d'une série, en secondes

// Temps d'une unité (exercice seul, ou superset en entier) pour n séries par exercice
function ssTime(unit, n){
  if (!n) return 0;
  let sec = SS_SWITCH * unit.length;
  unit.forEach((e, k) => {
    if (e.cardio){ sec += e.sec * Math.min(1, n); return; }
    sec += e.warm * 75 + Math.min(n, e.sets) * (e.work + (unit.length === 1 || k === unit.length - 1 ? e.rest : 10));
  });
  return sec;
}
// list : [{ id, main, cardio, sets, warm, work, rest, sec, block }] dans l'ordre de la séance. Rend { keep: {id: séries}, sec, full }
// Ordre d'importance : mouvements principaux, puis les autres dans l'ordre de la séance, le cardio en dernier.
function ssPlan(list, minutes){
  const units = [];
  list.forEach(e => {
    const u = e.block && units.find(x => x[0].block === e.block);
    if (u) u.push(e); else units.push([e]);
  });
  const rank = u => u.every(e => e.cardio) ? 2 : u.some(e => e.main) ? 0 : 1;
  const order = units.map((u, i) => ({ u, i, max: Math.max(...u.map(e => e.cardio ? 1 : e.sets)), n: 0 }))
    .filter(x => x.max > 0).sort((a, b) => rank(a.u) - rank(b.u) || a.i - b.i);
  const budget = minutes * 60, total = () => order.reduce((s, x) => s + ssTime(x.u, x.n), 0);
  const full = order.reduce((s, x) => s + ssTime(x.u, x.max), 0);
  // Les mouvements principaux jusqu'à 3 séries, puis 2 séries des autres, puis les séries suivantes, tant que ça tient
  for (const [goal, main] of [[2, true], [3, true], [2], [3], [4], [5], [6], [99]]){
    for (const x of order){
      if (main && rank(x.u)) continue;
      const want = Math.min(goal, x.max);
      if (want <= x.n || (goal > 2 && !x.n)) continue;
      const before = x.n; x.n = goal === 99 ? x.max : want;
      if (total() > budget) x.n = before;
    }
  }
  if (order.length && !order.some(x => x.n)) order[0].n = Math.min(2, order[0].max);   // toujours au moins un exercice
  const keep = {};
  order.forEach(x => { if (x.n) x.u.forEach(e => { keep[e.id] = e.cardio ? 1 : Math.min(x.n, e.sets); }); });
  return { keep, sec: total(), full };
}

// Séance du jour → liste pour ssPlan (séries pas encore faites seulement)
async function ssRead(){
  const exos = currentWorkoutExercises;
  const res = await Promise.all(exos.map(e => supabaseClient.from("workout_sets").select("*").eq("exercise_id", e.id)
    .order("is_warmup", { ascending: false }).order("set_number", { ascending: true })));
  return exos.map((e, i) => {
    const sets = res[i].data || [], todo = sets.filter(s => !s.completed), work = todo.filter(s => !s.is_warmup);
    const cardio = e.cardio ?? liveIsCardio(e.exercise_library_id, e.name);
    return { id: e.id, name: e.name, block: e.block_id || null, cardio, main: !cardio && SS_MAIN.has(exoFamily(e.name)),
      sets: sets.length ? work.length : Math.max(1, e.sets || 1), warm: todo.length - work.length,
      work: ssWork({ reps: (work[0] || e).reps }), rest: e.rest_seconds || 90,
      sec: work.reduce((s, x) => s + (x.duration_sec || 0), 0) || 900 };
  });
}

let ssBusy = false;
async function ssOpen(){
  if (plusLocked("short")) return plusAsk("short");
  if (ssBusy) return;
  if (!currentWorkout || !currentWorkoutExercises.length) return appAlert("Ajoute au moins un exercice à cette séance avant de la démarrer.");
  ssBusy = true;
  let list;
  try { list = await ssRead(); } catch (e){ return appAlert(t("Impossible de lire cette séance pour le moment. Réessaie dans un instant.")); } finally { ssBusy = false; }
  const saved = ssSaved(), full = ssPlan(list, 9999).sec;
  let min = saved ? saved.min : SS_MINUTES.filter(m => m * 60 < full).pop() || 20, plan;
  const d = pdOpen(`${pdX()}<h2>${t("J'ai peu de temps")}</h2>
    <p class="sub">${t("Ta séance complète dure environ {n} min. Combien de temps as-tu ?", { n: Math.round(full / 60) })}</p>
    ${pdChips("min", SS_MINUTES.map(m => [m, t("{n} min", { n: m })]), min, t("Temps disponible"))}
    <div data-f="plan" aria-live="polite"></div>
    <p class="sub">${t("Ta séance enregistrée ne change pas. Ce qui est barré est seulement laissé de côté aujourd'hui.")}</p>
    <div class="pd-act"><button type="button" class="pd-btn" data-a="full">${t("Séance complète")}</button>
    <button type="button" class="pd-btn ok" data-a="go">${t("Commencer")}</button></div>`, t("J'ai peu de temps"));
  const draw = () => {
    plan = ssPlan(list, min);
    d.querySelectorAll("[data-min]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.min === min)));
    const cut = plan.sec < plan.full - 1;
    d.querySelector("[data-f=plan]").innerHTML = `<ul class="pd-list">${list.map(e => {
      const n = plan.keep[e.id] || 0;
      return `<li class="${n ? "" : "off"}"><span>${escHtml(nameEn(e.name))}</span><span>${!n ? t("pas aujourd'hui") : e.cardio ? t("{n} min", { n: Math.round(e.sec / 60) })
        : n < e.sets ? t("{a} séries au lieu de {b}", { a: n, b: e.sets }) : t(n > 1 ? "{n} séries" : "{n} série", { n })}</span></li>`;
    }).join("")}</ul><div class="pd-note">⏱ ${cut ? t("Environ {n} min, repos compris.", { n: Math.max(1, Math.round(plan.sec / 60)) }) : t("Ta séance tient déjà dans ce temps : rien à enlever.")}</div>`;
  };
  d.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.min){ min = +b.dataset.min; draw(); }
    else if (b.dataset.a){
      pdWrite("short", b.dataset.a === "go" && plan.sec < plan.full - 1 ? { id: currentWorkout.id, min, keep: plan.keep } : null);
      d.close(); launchLiveSession();
    }
  });
  draw();
}
function ssSaved(){
  const s = pdRead("short");
  return s && currentWorkout && s.id === currentWorkout.id && s.keep ? s : null;
}

// Appelé par launchLiveSession : retire de l'affichage ce qui est laissé de côté (rien n'est écrit)
function ssApply(l){
  const s = l.workout.trial ? null : ssSaved();
  if (!s) return;
  const cur = l.exercises[l.currentExoIndex];
  const list = l.exercises.filter(e => {
    const n = s.keep[e.id], done = e.loggedSets.some(x => x.completed);
    if (n === undefined && !done) return !currentWorkoutExercises.some(x => x.id === e.id);   // ajouté entre-temps : gardé
    let left = n || 0, drop = false;
    if (!e.cardio) e.loggedSets = e.loggedSets.filter(x => {
      if (x.completed || x.isWarmup) return true;
      if (x.noRestBefore) return !drop;                                   // un dropset suit le sort de sa série
      drop = left-- <= 0; return !drop;
    });
    return e.loggedSets.length > 0;
  });
  if (!list.length) return;
  l.exercises = list;
  const at = list.indexOf(cur), todo = list.findIndex(e => e.loggedSets.some(x => !x.completed));
  l.currentExoIndex = at >= 0 && cur.loggedSets.some(x => !x.completed) ? at : Math.max(0, todo);
  l.short = s.min;
}
function ssClear(){ pdWrite("short", null); }
