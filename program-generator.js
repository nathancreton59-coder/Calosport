// Calosport — page Sport : générateur de programme (chantier 25).
// 4 questions (objectif, jours par semaine, matériel, niveau) → programme de plusieurs semaines,
// construit avec les exercices de la bibliothèque, puis planifié dans le calendrier.
// Les charges restent vides : la progression automatique (computeProgression) les propose
// pendant la séance. Aucune table en plus : les séances planifiées sont des lignes `workouts`.
// Chargé après sport-programs.js (réutilise PROGRAM_EXERCISES, findLibraryExercise, applyProgramDay…).

// Exercices en plus de ceux des programmes préconstruits (noms des exercices communs si possible)
Object.assign(PROGRAM_EXERCISES, {
  dbBench:    { name: "Développé couché haltères", group: "Pectoraux", alt: ["Développé haltères"] },
  dbFly:      { name: "Écarté couché haltères", group: "Pectoraux", alt: ["Écartés haltères", "Écarté haltères"] },
  pushup:     { name: "Pompes", group: "Pectoraux", alt: ["Pompe", "Push-ups"] },
  dbShoulder: { name: "Développé épaules haltères", group: "Épaules", alt: ["Développé militaire haltères", "Développé épaules"] },
  rearDelt:   { name: "Oiseau haltères", group: "Épaules", alt: ["Oiseau", "Rear delt fly"] },
  pikePush:   { name: "Pompes piquées", group: "Épaules", alt: ["Pike push-up", "Pike push-ups"] },
  cableRow:   { name: "Tirage horizontal", group: "Dos", alt: ["Tirage horizontal poulie", "Seated cable row"] },
  invRow:     { name: "Rowing inversé", group: "Dos", alt: ["Inverted row", "Tirage australien"] },
  superman:   { name: "Superman", group: "Dos", alt: [] },
  dbCurl:     { name: "Curl biceps haltères", group: "Biceps", alt: ["Curl haltères", "Dumbbell curl"] },
  dbTri:      { name: "Extension triceps haltère", group: "Triceps", alt: ["Extension triceps haltères", "Extension nuque haltère"] },
  skull:      { name: "Barre au front", group: "Triceps", alt: ["Skull crusher", "Skull crushers"] },
  gobletSquat:{ name: "Squat gobelet", group: "Jambes", alt: ["Goblet squat"] },
  glute:      { name: "Pont fessier", group: "Fessiers", alt: ["Hip thrust", "Pont fessier au sol"] },
  legRaise:   { name: "Relevé de jambes", group: "Abdominaux", alt: ["Relevés de jambes", "Leg raises"] },
  rower:      { name: "Rameur", group: "Cardio", alt: ["Rowing machine"], cardio: true },
  bike:       { name: "Vélo", group: "Cardio", alt: ["Vélo d'appartement", "Cycling"], cardio: true },
  jumpRope:   { name: "Corde à sauter", group: "Cardio", alt: ["Jump rope"], cardio: true },
  run:        { name: "Course à pied", group: "Cardio", alt: ["Course", "Running"], cardio: true },
});
// Noms de la bibliothèque commune pour les exercices des programmes préconstruits
PROGRAM_EXERCISES.pushdown.alt.push("Extensions triceps poulie");
PROGRAM_EXERCISES.legExt.alt.push("Extension des jambes");

// Exercice possible pour chaque « case » selon le matériel ; [variante A, variante B…]
const PG_POOLS = {
  gym: {
    chest: ["bench", "inclineDb"], chest2: ["inclineDb", "dips", "dbFly"], vpull: ["latPull", "pullup"], hpull: ["row", "cableRow"],
    press: ["ohp", "dbShoulder"], side: ["lateral", "facePull"], quad: ["squat", "legPress"], hinge: ["rdl", "deadlift"],
    legAcc: ["legCurl", "lunge", "legExt"], calf: ["calf"], bi: ["curl", "hammer"], tri: ["pushdown", "skull"],
    core: ["crunch", "legRaise"], cardio: ["rower", "bike"],
  },
  dumbbells: {
    chest: ["dbBench", "pushup"], chest2: ["dbFly", "pushup"], vpull: ["dbRow", "pullup"], hpull: ["dbRow", "rearDelt"],
    press: ["dbShoulder"], side: ["lateral", "rearDelt"], quad: ["gobletSquat", "lunge"], hinge: ["rdl", "glute"],
    legAcc: ["lunge", "glute"], calf: ["calf"], bi: ["dbCurl", "hammer"], tri: ["dbTri", "dips"],
    core: ["crunch", "legRaise"], cardio: ["jumpRope"],
  },
  body: {
    chest: ["pushup"], chest2: ["dips", "pushup"], vpull: ["invRow", "pullup"], hpull: ["invRow", "superman"],
    press: ["pikePush"], side: ["pikePush"], quad: ["squat", "lunge"], hinge: ["glute"],
    legAcc: ["lunge", "glute"], calf: ["calf"], bi: [], tri: ["dips"],
    core: ["crunch", "legRaise"], cardio: ["run"],
  },
};
const PG_COMPOUND = new Set(["chest", "vpull", "hpull", "press", "quad", "hinge"]);

// Modèles de séance : [case, variante]
const PG_DAYS = {
  fullA:  { name: "Full body A", slots: [["quad",0],["chest",0],["hpull",0],["press",0],["bi",0],["core",0],["calf",0]] },
  fullB:  { name: "Full body B", slots: [["hinge",0],["vpull",0],["chest2",0],["legAcc",0],["tri",0],["core",1],["side",0]] },
  fullC:  { name: "Full body C", slots: [["quad",1],["chest",1],["vpull",1],["hinge",1],["side",0],["bi",1],["core",0]] },
  upperA: { name: "Haut du corps A", slots: [["chest",0],["hpull",0],["press",0],["vpull",0],["side",0],["bi",0],["tri",0]] },
  lowerA: { name: "Bas du corps A", slots: [["quad",0],["hinge",0],["legAcc",0],["calf",0],["core",0],["legAcc",2]] },
  upperB: { name: "Haut du corps B", slots: [["vpull",1],["chest",1],["hpull",1],["chest2",0],["side",1],["tri",1],["bi",1]] },
  lowerB: { name: "Bas du corps B", slots: [["hinge",1],["quad",1],["legAcc",1],["calf",0],["core",1],["legAcc",2]] },
  pushA:  { name: "Push A", slots: [["chest",0],["press",0],["chest2",0],["side",0],["tri",0],["tri",1]] },
  pullA:  { name: "Pull A", slots: [["vpull",0],["hpull",0],["hinge",1],["side",1],["bi",0],["bi",1]] },
  legsA:  { name: "Legs A", slots: [["quad",0],["hinge",0],["legAcc",0],["legAcc",2],["calf",0],["core",0]] },
  pushB:  { name: "Push B", slots: [["press",0],["chest",1],["chest2",1],["side",0],["tri",1],["tri",0]] },
  pullB:  { name: "Pull B", slots: [["hpull",1],["vpull",1],["hinge",0],["side",1],["bi",1],["bi",0]] },
  legsB:  { name: "Legs B", slots: [["quad",1],["hinge",1],["legAcc",1],["legAcc",0],["calf",0],["core",1]] },
  cardio: { name: "Cardio + abdos", slots: [["cardio",0],["core",0],["core",1]], cardioDay: true },
};

const PG_GOALS = {
  force:   { label: "💪 Force", short: "Force", desc: "Soulever plus lourd" },
  muscle:  { label: "🏋️ Muscle", short: "Muscle", desc: "Prendre du volume" },
  loss:    { label: "🔥 Perte de poids", short: "Perte de poids", desc: "Brûler plus, garder le muscle" },
  fitness: { label: "🌿 Remise en forme", short: "Remise en forme", desc: "Bouger, reprendre en douceur" },
};
const PG_EQUIP = {
  gym:       { label: "🏢 Salle de sport", desc: "Barres, machines, poulies" },
  dumbbells: { label: "🏠 Haltères à la maison", desc: "Haltères + un banc si possible" },
  body:      { label: "🤸 Poids du corps", desc: "Sans matériel" },
};
const PG_LEVELS = {
  beginner:     { label: "Débutant", desc: "Moins de 6 mois" },
  intermediate: { label: "Intermédiaire", desc: "6 mois à 2 ans" },
  advanced:     { label: "Confirmé", desc: "Plus de 2 ans" },
};

// Choix de la répartition selon le nombre de jours
function pgSplit(a){
  const light = a.goal === "loss" || a.goal === "fitness";
  switch (a.days){
    case 2: return ["fullA", "fullB"];
    case 3: return (a.level === "beginner" || light) ? ["fullA", "fullB", "fullC"] : ["pushA", "pullA", "legsA"];
    case 4: return ["upperA", "lowerA", "upperB", "lowerB"];
    case 5: return light ? ["fullA", "fullB", "cardio", "fullC", "cardio"] : ["upperA", "lowerA", "pushB", "pullB", "legsB"];
    default: return light ? ["fullA", "cardio", "fullB", "cardio", "fullC", "cardio"] : ["pushA", "pullA", "legsA", "pushB", "pullB", "legsB"];
  }
}

// Séries, répétitions, repos selon l'objectif et le niveau
function pgScheme(a, compound){
  const S = {
    force:   compound ? [4, 5, 180] : [3, 8, 90],
    muscle:  compound ? [4, 8, 120] : [3, 12, 75],
    loss:    compound ? [3, 12, 75] : [3, 15, 45],
    fitness: compound ? [3, 10, 90] : [2, 12, 60],
  }[a.goal];
  let [sets, reps, rest] = S;
  if (a.level === "beginner"){ sets = Math.max(2, sets - 1); if (a.goal === "force" && compound) reps = 6; }
  if (a.level === "advanced" && compound) sets = Math.min(5, sets + 1);
  // Sans charge, peu de répétitions n'a pas de sens : on monte le nombre
  if (a.equip === "body") reps = Math.max(reps, compound ? 10 : 12);
  return [sets, reps, rest];
}

function pgBuild(a){
  const pool = PG_POOLS[a.equip];
  const maxExo = { beginner: 5, intermediate: 6, advanced: 7 }[a.level];
  const finisher = a.goal === "loss" ? 12 : a.goal === "fitness" ? 10 : 0;
  const cardioMin = a.goal === "loss" ? 30 : 20;
  const days = pgSplit(a).map(key => {
    const tpl = PG_DAYS[key];
    const used = new Set();
    const exercises = [];
    for (const [slot, v] of tpl.slots){
      if (exercises.length >= (tpl.cardioDay ? 3 : maxExo)) break;
      const list = pool[slot] || [];
      if (!list.length) continue;
      let exo = list[v % list.length];
      if (used.has(exo)) exo = list.find(x => !used.has(x));
      if (!exo) continue;
      used.add(exo);
      if (PROGRAM_EXERCISES[exo].cardio){ exercises.push([exo, 1, cardioMin, 0]); continue; }
      const [sets, reps, rest] = pgScheme(a, PG_COMPOUND.has(slot));
      exercises.push([exo, sets, reps, rest]);
    }
    if (finisher && !tpl.cardioDay) exercises.push([pool.cardio[0], 1, finisher, 0]);
    return { key, name: tpl.name, exercises };
  });
  const g = PG_GOALS[a.goal];
  return {
    name: t("Mon programme"),
    short: "Prog. " + g.short,
    desc: t("{n} séances par semaine pendant {s} semaines", { n: a.days, s: a.weeks }),
    days,
  };
}

// Durée estimée d'une séance générée (le cardio compte en minutes)
function pgDayDuration(day){
  let sec = 0;
  day.exercises.forEach(([key, sets, reps, rest]) => {
    sec += PROGRAM_EXERCISES[key].cardio ? reps * 60 : sets * (rest + 45);
  });
  return Math.max(15, Math.round(sec / 60 / 5) * 5);
}
function pgExoLine([key, sets, reps, rest]){
  return PROGRAM_EXERCISES[key].cardio ? t("{n} min", { n: reps }) : `${sets} × ${reps} · ${rest}s`;
}

// ---------- état / mémoire locale ----------
const PG_WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const PG_WEEKDAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PG_DEFAULT_DAYS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
let pgAnswers = { goal: null, days: null, equip: null, level: null, weeks: 6, start: "next", time: "18:00", weekdays: null };
let pgProgram = null;
let pgSaving = false;

function pgStoreKey(){ return "calosport-gen-program-" + (currentUser ? currentUser.id : ""); }
function pgLoadSaved(){
  try { const s = JSON.parse(localStorage.getItem(pgStoreKey()) || "null"); return s && s.answers ? s : null; } catch (e){ return null; }
}
function pgSave(){
  try { localStorage.setItem(pgStoreKey(), JSON.stringify({ answers: pgAnswers })); } catch (e){}
}

function openProgramGenerator(){
  if (plusLocked("generator")) return plusAsk("generator");
  const saved = pgLoadSaved();
  if (saved) pgAnswers = Object.assign({}, pgAnswers, saved.answers);
  renderProgramGenerator();
  document.getElementById("programs-overlay").classList.add("open");
}

function pgChoice(field, value, label, desc){
  const on = pgAnswers[field] === value;
  return `<button type="button" class="pg-choice" aria-pressed="${on}" onclick="pgSet('${field}', ${typeof value === "number" ? value : `'${value}'`})">
    <span class="pg-choice-label">${label}</span>${desc ? `<small>${desc}</small>` : ""}</button>`;
}
function pgSet(field, value){
  pgAnswers[field] = value;
  if (field === "days") pgAnswers.weekdays = PG_DEFAULT_DAYS[value].slice();
  renderProgramGenerator();
}

function renderProgramGenerator(){
  document.getElementById("programs-title").textContent = t("Créer mon programme");
  const a = pgAnswers;
  const ready = a.goal && a.days && a.equip && a.level;
  document.getElementById("programs-body").innerHTML = `
    <button type="button" class="prog-back" onclick="renderProgramList()">← Tous les programmes</button>
    <div class="prog-meta" style="margin:0 0 12px;">Réponds à 4 questions : Calosport prépare un programme adapté et le place dans ton calendrier.</div>
    <div class="pg-q">1. Ton objectif</div>
    <div class="pg-grid">${Object.entries(PG_GOALS).map(([k, g]) => pgChoice("goal", k, g.label, g.desc)).join("")}</div>
    <div class="pg-q">2. Combien de séances par semaine ?</div>
    <div class="pg-row">${[2, 3, 4, 5, 6].map(n => pgChoice("days", n, String(n))).join("")}</div>
    <div class="pg-q">3. Ton matériel</div>
    <div class="pg-grid pg-grid-3">${Object.entries(PG_EQUIP).map(([k, g]) => pgChoice("equip", k, g.label, g.desc)).join("")}</div>
    <div class="pg-q">4. Ton niveau</div>
    <div class="pg-grid pg-grid-3">${Object.entries(PG_LEVELS).map(([k, g]) => pgChoice("level", k, g.label, g.desc)).join("")}</div>
    <button type="button" class="pg-main-btn" ${ready ? "" : "disabled"} onclick="pgGenerate()">✨ Créer mon programme</button>
    ${ready ? "" : '<div class="prog-meta" style="text-align:center;">Réponds aux 4 questions pour continuer.</div>'}`;
}

function pgGenerate(){
  const a = pgAnswers;
  if (!(a.goal && a.days && a.equip && a.level)) return;
  if (!Array.isArray(a.weekdays) || a.weekdays.length !== a.days) a.weekdays = PG_DEFAULT_DAYS[a.days].slice();
  pgProgram = pgBuild(a);
  pgSave();
  renderProgramResult();
}

function pgDayLabel(i){ return (window.i18nLang === "en" ? PG_WEEKDAYS_EN : PG_WEEKDAYS)[i]; }

function renderProgramResult(){
  const p = pgProgram, a = pgAnswers;
  document.getElementById("programs-title").textContent = p.name;
  const weekdays = a.weekdays || [];
  const bodyNote = a.equip === "body"
    ? '<div class="pg-note">Rowing inversé : allongé sous une table solide, tire ta poitrine vers le bord. Tractions si tu as une barre.</div>' : "";
  const lossNote = (a.goal === "loss" || a.goal === "fitness")
    ? '<div class="pg-note">Le cardio de fin de séance se fait à allure modérée : tu dois pouvoir parler.</div>' : "";
  document.getElementById("programs-body").innerHTML = `
    <button type="button" class="prog-back" onclick="renderProgramGenerator()">← Modifier mes réponses</button>
    <div class="prog-meta" style="margin:0 0 6px;">${escHtml(p.desc)}</div>
    <div>
      <span class="prog-tag">${PG_GOALS[a.goal].short}</span><span class="prog-tag">${PG_LEVELS[a.level].label}</span><span class="prog-tag">${PG_EQUIP[a.equip].label.replace(/^\S+\s/, "")}</span>
    </div>
    <div class="pg-note">Les charges sont proposées pendant la séance à partir de tes séances précédentes (progression automatique). La première fois, choisis une charge que tu peux soulever 2 à 3 fois de plus que demandé.</div>
    ${bodyNote}${lossNote}
    ${p.days.map((d, di) => `
      <div class="prog-day">
        <div class="prog-day-head">
          <div class="prog-day-name">${escHtml(d.name)}<div class="prog-meta" style="margin-top:2px;">${t("{n} exercices · environ {m} min", { n: d.exercises.length, m: pgDayDuration(d) })}</div></div>
          <div class="prog-day-btns"><button type="button" class="prog-day-add try" onclick="trialStart(pgProgram, ${di})">Essayer</button>
          <button type="button" class="prog-day-add" onclick="pgUseDay(${di})">Utiliser</button></div>
        </div>
        ${d.exercises.map(e => `<div class="prog-exo"><span>${escHtml(nameEn(PROGRAM_EXERCISES[e[0]].name))}</span><span>${pgExoLine(e)}</span></div>`).join("")}
      </div>`).join("")}
    <div class="pg-plan">
      <div class="pg-q" style="margin-top:0;">📅 Placer dans mon calendrier</div>
      <div class="pg-sub">${t("Jours d'entraînement ({n})", { n: a.days })}</div>
      <div class="pg-row pg-row-7">${[0, 1, 2, 3, 4, 5, 6].map(i => `<button type="button" class="pg-choice pg-day" aria-pressed="${weekdays.includes(i)}" onclick="pgToggleWeekday(${i})" translate="no">${pgDayLabel(i)}</button>`).join("")}</div>
      <div class="pg-sub">Durée</div>
      <div class="pg-row">${[4, 6, 8].map(w => `<button type="button" class="pg-choice" aria-pressed="${a.weeks === w}" onclick="pgSetPlan('weeks', ${w})">${t("{n} semaines", { n: w })}</button>`).join("")}</div>
      <div class="pg-sub">Début</div>
      <div class="pg-row">
        <button type="button" class="pg-choice" aria-pressed="${a.start === "now"}" onclick="pgSetPlan('start', 'now')">Cette semaine</button>
        <button type="button" class="pg-choice" aria-pressed="${a.start === "next"}" onclick="pgSetPlan('start', 'next')">Lundi prochain</button>
      </div>
      <label class="pg-sub" for="pg-time">Heure</label>
      <input type="time" id="pg-time" class="pg-time" value="${escHtml(a.time || "18:00")}" onchange="pgAnswers.time = this.value || '18:00'; pgSave();">
      ${a.weeks >= 6 ? `<div class="prog-meta">La dernière semaine est une semaine de décharge (charges plus légères) pour bien récupérer.</div>` : ""}
      <button type="button" class="pg-main-btn" id="pg-plan-btn" onclick="pgPlan()">${t("Planifier {n} séances", { n: a.days * a.weeks })}</button>
    </div>`;
}

function pgToggleWeekday(i){
  const w = pgAnswers.weekdays || [];
  const idx = w.indexOf(i);
  if (idx >= 0) w.splice(idx, 1); else w.push(i);
  pgAnswers.weekdays = w.sort((x, y) => x - y);
  pgSave();
  renderProgramResult();
}
function pgSetPlan(field, value){ pgAnswers[field] = value; pgSave(); renderProgramResult(); }

// Ouvre une séance du programme dans le formulaire « Nouvelle séance » (comme les programmes préconstruits)
function pgUseDay(di){ applyProgramDayObj(pgProgram, di); }

// Dates des séances : jours choisis, à partir d'aujourd'hui ou de lundi prochain
function pgDates(a){
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  if (a.start === "next") monday.setDate(monday.getDate() + 7);
  const [hh, mm] = (a.time || "18:00").split(":").map(x => parseInt(x) || 0);
  const total = a.days * a.weeks;
  const out = [];
  for (let d = new Date(monday); out.length < total; d.setDate(d.getDate() + 1)){
    const wd = (d.getDay() + 6) % 7;
    if (!a.weekdays.includes(wd)) continue;
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm);
    if (at < today) continue;
    out.push(at);
  }
  return out;
}

async function pgPlan(){
  if (pgSaving || !pgProgram) return;
  const a = pgAnswers, p = pgProgram;
  if (!a.weekdays || a.weekdays.length !== a.days){
    appAlert(t("Choisis exactement {n} jours d'entraînement.", { n: a.days }));
    return;
  }
  const dates = pgDates(a);
  const fmt = d => d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  if (!await appConfirm(t("Ajouter {n} séances dans ton calendrier, du {a} au {b} ?", { n: dates.length, a: fmt(dates[0]), b: fmt(dates[dates.length - 1]) }), { ok: t("Planifier") })) return;

  pgSaving = true;
  const btn = document.getElementById("pg-plan-btn");
  if (btn){ btn.disabled = true; btn.textContent = t("Enregistrement…"); }
  try {
    // Exercices absents de la bibliothèque : créés une seule fois (exercice perso)
    const libIdByKey = {};
    const keys = [...new Set(p.days.flatMap(d => d.exercises.map(e => e[0])))];
    for (const key of keys){
      const def = PROGRAM_EXERCISES[key];
      let lib = findLibraryExercise(def);
      if (!lib){
        const { data, error } = await supabaseClient.from("exercise_library")
          .insert({ user_id: currentUser.id, name: def.name, muscle_group: def.group }).select().single();
        if (error) throw new Error(error.message);
        lib = data;
        EXERCISE_LIBRARY.push(lib);
      }
      libIdByKey[key] = lib.id;
    }

    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : null);
    const workouts = [], exercises = [], sets = [];
    const deloadFrom = a.weeks >= 6 ? dates.length - a.days : Infinity;
    dates.forEach((at, i) => {
      const day = p.days[i % p.days.length];
      const wid = uid();
      workouts.push({
        id: wid, user_id: currentUser.id, name: `${p.short} — ${day.name}`, workout_type: PG_DAYS[day.key].cardioDay ? "Cardio" : "Force",
        duration_min: pgDayDuration(day), scheduled_at: at.toISOString(), completed: false, is_deload: i >= deloadFrom,
      });
      day.exercises.forEach(([key, nSets, reps, rest], pos) => {
        const def = PROGRAM_EXERCISES[key];
        const eid = uid();
        const lib = EXERCISE_LIBRARY.find(e => e.id === libIdByKey[key]);
        exercises.push({
          id: eid, workout_id: wid, exercise_library_id: libIdByKey[key], name: lib ? lib.name : def.name,
          sets: nSets, reps: def.cardio ? null : reps, rest_seconds: rest || 60, position: pos, done: false,
        });
        for (let s = 0; s < nSets; s++){
          const row = { exercise_id: eid, set_number: s + 1, is_warmup: false, weight_kg: null, reps: def.cardio ? null : reps, completed: false, completed_at: null };
          if (def.cardio) row.duration_sec = reps * 60;
          sets.push(row);
        }
      });
    });
    if (workouts.some(w => !w.id)) throw new Error("navigateur trop ancien");
    // Même liste de colonnes pour toutes les séries (envoi groupé)
    if (sets.some(s => "duration_sec" in s)) sets.forEach(s => { if (!("duration_sec" in s)) s.duration_sec = null; });

    const { error: wErr } = await supabaseClient.from("workouts").insert(workouts);
    if (wErr) throw new Error(wErr.message);
    const { error: eErr } = await supabaseClient.from("exercises").insert(exercises);
    if (eErr){
      await supabaseClient.from("workouts").delete().in("id", workouts.map(w => w.id));
      throw new Error(eErr.message);
    }
    const { error: sErr } = await supabaseClient.from("workout_sets").insert(sets);
    if (sErr){
      await supabaseClient.from("workouts").delete().in("id", workouts.map(w => w.id));
      throw new Error(sErr.message);
    }
    EXO_LAST_DONE = null;
    closeProgramsOverlay();
    showPRToast(t("📅 {n} séances ajoutées à ton calendrier", { n: workouts.length }), 3800);
    pageTabShow("seance");
    await loadSport();
  } catch (e){
    appAlert(t("Le programme n'a pas pu être planifié : {x}", { x: e.message || String(e) }));
  } finally {
    pgSaving = false;
    const b = document.getElementById("pg-plan-btn");
    if (b){ b.disabled = false; b.textContent = t("Planifier {n} séances", { n: a.days * a.weeks }); }
  }
}
