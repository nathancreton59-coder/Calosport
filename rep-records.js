// Calosport — page Sport, « Mes records » : meilleur poids par nombre de répétitions (chantier 61).
// Pour 1, 3, 5, 8, 10 et 12 répétitions : la charge la plus lourde vraiment soulevée sur une série d'AU MOINS
// ce nombre de répétitions (une série de 8 compte aussi pour 5, 3 et 1, et c'est écrit). Rien n'est estimé.
// Calcul fait à l'ouverture de la fenêtre, à partir des séries lues par fetchAllWorkSets (sport-history.js).
const REP_TARGETS = [1, 3, 5, 8, 10, 12];

function repLibExercise(name){
  const key = normalizeExoName(name);
  return (typeof EXERCISE_LIBRARY !== "undefined" ? EXERCISE_LIBRARY : []).find(e => normalizeExoName(e.name) === key);
}

// "cardio" (exclu) | "corps" (poids du corps : la charge notée est un lest) | "materiel" | "inconnu"
function repExerciseType(name){
  const lib = repLibExercise(name);
  if (lib && lib.muscle_group === "Cardio") return "cardio";
  const eq = normalizeExoName(lib && lib.equipment);
  if (/poids du corps|lest/.test(eq)) return "corps";
  if (gymKind(name)) return "materiel";
  if (eq && eq !== "aucun") return "materiel";
  const n = normalizeExoName(name);
  if (/kettle|elastique/.test(n)) return "materiel";
  if (/traction|\bdips?\b|pompe|pull ?up|push ?up|chin ?up|muscle ?up|crunch|gainage|planche|releve de jambes|poids du corps/.test(n)) return "corps";
  return "inconnu";
}

// Meilleure série pour chaque nombre de répétitions visé. À charge égale : la série exacte d'abord
// (pas besoin de préciser « série de 8 »), puis la plus courte, puis la plus ancienne (date du record).
function repBestSets(sets){
  return REP_TARGETS.map(n => sets.reduce((best, s) => {
    if (s.reps < n) return best;
    if (!best) return s;
    const d = s.kg - best.kg || best.reps - s.reps || best.date - s.date;
    return d > 0 ? s : best;
  }, null));
}

// Ajoute à la liste de computeRecords : r.repSets (une case par REP_TARGETS, null = pas encore fait) et
// r.repMax (plus grande série sans charge). Un exercice toujours fait sans charge reçoit sa propre carte.
function addRepRecords(records, rows){
  const byKey = new Map(records.map(r => [normalizeExoName(r.name), r]));
  const setsByKey = new Map();
  rows.forEach(r => {
    const ex = r.exercises, w = ex && ex.workouts;
    const key = w ? normalizeExoName(ex.name) : "";
    const reps = parseInt(r.reps), kg = r.weight_kg == null ? 0 : parseFloat(r.weight_kg);
    if (!key || !(reps > 0) || !(kg >= 0)) return;
    if (!setsByKey.has(key)) setsByKey.set(key, { name: ex.name.trim(), sets: [] });
    setsByKey.get(key).sets.push({ kg, reps, date: new Date(w.scheduled_at || w.created_at) });
  });
  const list = records.slice();
  setsByKey.forEach(({ name, sets }, key) => {
    const type = repExerciseType(name);
    if (type === "cardio") return;
    const loaded = sets.filter(s => s.kg > 0);
    // Série sans charge sur une barre ou une machine : charge oubliée, on n'en tire aucun record
    const free = type === "materiel" ? [] : sets.filter(s => !s.kg);
    const repMax = free.reduce((b, s) => !b || s.reps > b.reps || (s.reps === b.reps && s.date < b.date) ? s : b, null);
    let rec = byKey.get(key);
    if (!rec){
      if (!repMax) return;
      rec = { name, kg: 0, lastRecord: repMax.date };
      list.push(rec);
    }
    rec.bodyweight = type === "corps";
    rec.repMax = repMax;
    if (loaded.length) rec.repSets = repBestSets(rec.bodyweight ? sets : loaded);
  });
  return list.sort((a, b) => b.lastRecord - a.lastRecord);
}

function repNoLoadLabel(r){ return t(r.bodyweight ? "au poids du corps" : "sans charge notée"); }

// Carte d'un exercice jamais fait avec une charge : seulement la plus grande série
function repMaxStatHtml(r){
  return `<div class="eh-stats rr-single"><div class="item"><div class="v">${r.repMax.reps} ${r.repMax.reps > 1 ? "reps" : "rep"}</div>
    <div class="k">${histEsc(t("Répétitions max {x}", { x: repNoLoadLabel(r) }))}<br>${histShortDate(r.repMax.date)}</div></div></div>`;
}

// Partie dépliable sous la carte d'un exercice
function repRecordsHtml(r){
  if (!r.repSets || plusLocked("stats")) return "";   // une seule mention en bas de la liste (renderRecords)
  const unit = weightUnitLabel();
  const cells = REP_TARGETS.map((n, i) => {
    const s = r.repSets[i];
    const head = `<div class="rr-n">${n} ${n > 1 ? "reps" : "rep"}</div>`;
    if (!s) return `<div class="rr-cell empty">${head}<div class="rr-v">—</div><div class="rr-d">${t("pas encore fait")}</div></div>`;
    const val = s.kg > 0 ? `${r.bodyweight ? "+" : ""}${histWeight(s.kg)} ${unit}` : t("Sans lest");
    return `<div class="rr-cell">${head}<div class="rr-v">${val}</div><div class="rr-d">${histShortDate(s.date)}</div>${
      s.reps > n ? `<div class="rr-from">${t("série de {n}", { n: s.reps })}</div>` : ""}</div>`;
  }).join("");
  const max = r.repMax
    ? `<div class="rr-max">${histEsc(t("Répétitions max {x}", { x: repNoLoadLabel(r) }))} : <b>${r.repMax.reps}</b> · ${histShortDate(r.repMax.date)}</div>` : "";
  return `<details class="rec-reps"><summary>${t(r.bodyweight ? "Meilleur lest par nombre de répétitions" : "Meilleur poids par nombre de répétitions")}</summary>
    <div class="rr-grid">${cells}</div>${max}</details>`;
}
