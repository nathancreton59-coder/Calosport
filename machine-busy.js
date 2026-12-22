// Calosport — page Sport : « Machine occupée ? » (chantier 58), pendant la séance en cours.
// Un appui fait passer l'exercice affiché (pendant le repos : celui qui arrive) juste après le suivant ;
// une carte permet ensuite d'y revenir, de le mettre à la fin ou de choisir un exercice équivalent
// (remplacement existant de sport-live.js). Un superset / circuit se déplace en entier.
// Seul l'ordre de `live.exercises` change : séries validées, charges préparées et repos en cours restent
// tels quels, rien n'est écrit dans la base (`exercises.position` intact : les prochaines séances gardent
// l'ordre d'origine). L'ordre choisi est gardé sur l'appareil, `localStorage` `calosport-live-order-<id>`
// = { séance: { order, later, at } }, relu si la page est rechargée, effacé quand la séance est terminée.

const BUSY_KEEP = 5; // séances gardées au plus
let busyLastTap = 0;

const busyDone = exo => exo.loggedSets.every(s => s.completed);
const busyRounds = exo => exo.loggedSets.filter(s => s.completed && !s.isWarmup && !s.noRestBefore).length;

// Exercices regroupés : [[exo], [exo du superset, exo du superset], …]
function busyUnits(list){
  const units = [], byBlock = new Map();
  list.forEach(e => {
    if (e.blockId && byBlock.has(e.blockId)){ byBlock.get(e.blockId).push(e); return; }
    const u = [e];
    if (e.blockId) byBlock.set(e.blockId, u);
    units.push(u);
  });
  return units;
}
const busyUnitDone = u => u.every(busyDone);

// Exercice par lequel (re)prendre un groupe : dans un superset entamé, celui qui a le moins de tours faits
function busyEntry(u){
  const todo = u.filter(e => !busyDone(e)).sort((a, b) => a.blockOrder - b.blockOrder);
  if (!todo.length || !u.some(e => e.loggedSets.some(s => s.completed))) return u[0];
  return todo.reduce((best, e) => busyRounds(e) < busyRounds(best) ? e : best);
}

// Passage de l'exercice `from` à l'exercice `to` (appelé par sport-live.js) : index où reprendre
function busyEnterIdx(from, to){
  const a = live.exercises[from], b = live.exercises[to];
  if (!b || !b.blockId || (a && a.blockId === b.blockId)) return to;
  return live.exercises.indexOf(busyEntry(live.exercises.filter(e => e.blockId === b.blockId)));
}

// Exercice visé : celui affiché, ou pendant le repos celui qui arrive
function busyTarget(){
  if (!live || (live.phase !== "log" && live.phase !== "rest")) return null;
  return live.exercises[live.phase === "rest" ? live.nextExoIdx : live.currentExoIndex] || null;
}

const busyIsLater = u => u.some(e => (live.postponed || []).includes(e.id));

// Nouvel ordre si `target` passe plus tard (null : il ne reste rien d'autre à faire).
// Le suivant est de préférence un exercice qui n'attend pas déjà une machine.
function busyPlan(target, atEnd){
  const units = busyUnits(live.exercises);
  const pos = units.findIndex(u => u.includes(target));
  if (pos < 0 || busyUnitDone(units[pos])) return null;
  const rest = units.slice(pos + 1);
  let ni = rest.findIndex(u => !busyUnitDone(u) && !busyIsLater(u));
  if (ni < 0) ni = rest.findIndex(u => !busyUnitDone(u));
  if (ni < 0) return null;
  const next = rest[ni], before = rest.slice(0, ni), after = rest.slice(ni + 1);
  const order = [...units.slice(0, pos), ...before.filter(busyUnitDone), next, ...before.filter(u => !busyUnitDone(u)),
    ...(atEnd ? [...after, units[pos]] : [units[pos], ...after])];
  return { order: order.flat(), next: busyEntry(next) };
}

// Applique un nouvel ordre : tout ce qui est repéré par numéro d'exercice suit son exercice
function busyApply(order, goTo){
  liveKeepDrafts();        // kg / reps tapés mais pas encore validés
  live.rowsExoIdx = null;
  const old = live.exercises;
  const map = i => i == null || !old[i] ? i : order.indexOf(old[i]);
  const remap = o => Object.fromEntries(Object.entries(o).map(([i, v]) => [map(+i), v]));
  live.exoMs = remap(live.exoMs);
  live.rpeAsked = remap(live.rpeAsked);
  live.rpeQueue = live.rpeQueue.map(map);
  live.exoCur = map(live.exoCur);
  live.currentExoIndex = map(live.currentExoIndex);
  live.exercises = order;
  live.replacing = false;
  const idx = order.indexOf(goTo);
  if (live.phase === "rest"){      // le décompte continue, seul l'exercice qui arrive change
    live.nextExoIdx = idx;
    live.restLabel = `Ensuite : ${goTo.name}`;
  } else live.currentExoIndex = idx;
}

function busyRender(){
  busySave();
  renderLiveBody();
  const body = document.getElementById("live-body");
  if (body) body.scrollTop = 0;
}

// Appui sur « Machine occupée »
function busyPostpone(){
  if (Date.now() - busyLastTap < 700) return; // double appui : ne pas repousser aussi l'exercice suivant
  const target = busyTarget(), plan = target && busyPlan(target, false);
  if (!plan) return;
  busyLastTap = Date.now();
  const leavesShown = live.phase === "rest" && busyUnits(live.exercises).find(u => u.includes(target)).includes(live.exercises[live.currentExoIndex]);
  live.postponed = [...(live.postponed || []).filter(id => id !== target.id), target.id];
  live.busyLast = { id: target.id, at: plan.next.id };
  busyApply(plan.order, plan.next);
  if (leavesShown) live.currentExoIndex = live.nextExoIdx; // l'exercice repoussé n'est plus affiché pendant le repos
  busyRender();
}

// « À la fin de la séance » : l'exercice affiché ne change pas
function busyToEnd(id){
  const exo = live.exercises.find(e => e.id === id), target = busyTarget();
  if (!exo || !target) return;
  const units = busyUnits(live.exercises), u = units.find(x => x.includes(exo));
  if (u.includes(target)) return;
  busyApply([...units.filter(x => x !== u), u].flat(), target);
  busyRender();
}

// « Y revenir » : l'exercice repoussé reprend sa place juste avant celui affiché
function busyComeBack(id, replace){
  const exo = live.exercises.find(e => e.id === id), target = busyTarget();
  if (!exo || !target) return;
  const units = busyUnits(live.exercises), u = units.find(x => x.includes(exo));
  if (u.includes(target)) return;
  const others = units.filter(x => x !== u);
  others.splice(others.findIndex(x => x.includes(target)), 0, u);
  live.postponed = live.postponed.filter(x => !u.some(e => e.id === x));
  live.busyLast = null;
  const goTo = replace ? exo : busyEntry(u);
  busyApply(others.flat(), goTo);
  const shown = live.exercises[live.currentExoIndex];
  if (live.phase === "rest" && !shown.loggedSets.some(s => s.completed)) live.currentExoIndex = live.nextExoIdx;
  if (replace){ live.replacing = true; live.replaceOffset = 0; }
  busyRender();
}

// ---------- affichage (appelé par renderLiveBody de sport-live.js) ----------
function busyButtonHtml(){
  const target = busyTarget();
  if (!target || live.replacing || !busyPlan(target, false)) return "";
  return `<button type="button" class="busy-btn" onclick="busyPostpone()">⏳ Machine occupée</button>`;
}

function busyCardsHtml(){
  const target = busyTarget();
  if (!target || live.replacing) return "";
  const units = busyUnits(live.exercises), pos = units.findIndex(u => u.includes(target));
  return units.map((u, i) => {
    if (i <= pos || busyUnitDone(u) || !busyIsLater(u)) return "";
    const last = live.busyLast && live.busyLast.at === target.id && u.find(e => e.id === live.busyLast.id);
    const exo = last || u.find(e => live.postponed.includes(e.id));
    const done = u.reduce((n, e) => n + e.loggedSets.filter(s => s.completed).length, 0);
    const notLast = units.slice(i + 1).some(x => !busyUnitDone(x));
    const canReplace = last && !exo.loggedSets.some(s => s.completed) && replaceCandidates(exo).length;
    return `<div class="busy-card" role="status">
      <div class="busy-txt">⏳ <span>À faire plus tard :</span> ${u.map(e => `<b>${escHtml(e.name)}</b>`).join(" + ")}${done
        ? ` <span class="busy-n">${done > 1 ? done + " séries déjà faites" : "1 série déjà faite"}</span>` : ""}</div>
      <div class="busy-actions">
        <button type="button" class="busy-act busy-back" onclick="busyComeBack('${exo.id}')">↩ <span>Y revenir</span></button>
        ${last && notLast ? `<button type="button" class="busy-act" onclick="busyToEnd('${exo.id}')">Le mettre à la fin</button>` : ""}
        ${canReplace ? `<button type="button" class="busy-act" onclick="busyComeBack('${exo.id}', true)">🔄 <span>Exercice équivalent</span></button>` : ""}
      </div>
    </div>`;
  }).join("");
}

// ---------- ordre gardé sur l'appareil ----------
const busyKey = workout => "calosport-live-order-" + (workout.user_id || "");
function busyRead(workout){
  try { return JSON.parse(localStorage.getItem(busyKey(workout)) || "{}") || {}; } catch (e){ return {}; }
}
function busyWrite(workout, all){
  try {
    const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, BUSY_KEEP);
    if (keep.length) localStorage.setItem(busyKey(workout), JSON.stringify(Object.fromEntries(keep)));
    else localStorage.removeItem(busyKey(workout));
  } catch (e){}
}
function busySave(){
  const all = busyRead(live.workout);
  all[live.workout.id] = { order: live.exercises.map(e => e.id), later: live.postponed || [], at: Date.now() };
  busyWrite(live.workout, all);
}
function busyClear(workout){
  const all = busyRead(workout);
  if (!all[workout.id]) return;
  delete all[workout.id];
  busyWrite(workout, all);
}

// Au lancement : ordre choisi avant un rechargement, et premier exercice qui a encore des séries à faire.
// Exercices ajoutés depuis : à la fin ; séance entièrement refaite (nouveaux exercices) : ordre d'origine.
function busyRestore(workout, exercises){
  const saved = busyRead(workout)[workout.id];
  const known = saved && Array.isArray(saved.order) ? saved.order.map(id => exercises.find(e => e.id === id)).filter(Boolean) : [];
  if (!known.length) return { exercises, idx: 0, later: [] };
  const units = busyUnits([...known, ...exercises.filter(e => !known.includes(e))]);
  const list = units.flat(), u = units.find(x => !busyUnitDone(x));
  return { exercises: list, idx: u ? list.indexOf(busyEntry(u)) : 0,
    later: Array.isArray(saved.later) ? saved.later.filter(id => known.some(e => e.id === id)) : [] };
}
