// Estimation des calories brûlées (retour d'une testeuse, 28 déc.) : écran de fin de séance et formulaire d'une séance.
// Chargé par sport.html avant sport-planning.js. Calcul sur l'appareil, rien n'est envoyé tant que la séance n'est pas enregistrée.
// Formule : MET × 3,5 × poids (kg) / 200 × minutes. MET = effort de l'activité, valeurs du Compendium of Physical Activities
// (arrondies ; niveaux intermédiaires estimés quand il n'en donne pas). Trois efforts, pour pouvoir comparer.
// Poids : profiles.weight_kg, posé par loadSport (burnWeightKg). Nouvelle activité : une ligne ici + son nom dans i18n-en.js.
const BURN_TYPES = [
  { k: "muscu",   n: "Musculation",                 met: [2.8, 3.5, 5],    re: /muscu|force|push|pull|legs|haut du corps|bas du corps|full ?body/ },
  { k: "circuit", n: "Circuit, HIIT",               met: [4.3, 6, 8],      re: /circuit|hiit|tabata|cross|emom|amrap|burpee|mountain/ },
  { k: "tapis",   n: "Course à pied",               met: [7, 9.8, 11.8],   re: /course|courir|running|run\b|jogging|footing|fractionn|sprint|tapis/ },
  { k: "marche",  n: "Marche, randonnée",           met: [3, 4.3, 6],      re: /marche|rando|walk|hik/ },
  { k: "velo",    n: "Vélo",                        met: [4, 6.8, 10],     re: /v[ée]lo|bike|cycl|spinning|rpm|vtt/ },
  { k: "ellip",   n: "Vélo elliptique",             met: [4, 5, 7],        re: /ellipti/ },
  { k: "rameur",  n: "Rameur",                      met: [4.8, 7, 8.5],    re: /rameur|aviron/ },
  { k: "nage",    n: "Natation",                    met: [5.8, 8.3, 9.8],  re: /natation|nage|piscine|swim|crawl|brasse|aqua/ },
  { k: "danse",   n: "Danse",                       met: [3, 5, 6.8],      re: /dans|zumba|ballet|dance/ },
  { k: "yoga",    n: "Yoga, Pilates, étirements",   met: [2.3, 3, 4],      re: /yoga|pilates|[ée]tirement|stretch|souplesse|mobilit/ },
  { k: "corde",   n: "Corde à sauter",              met: [8.8, 11.8, 12.3], re: /corde [àa] sauter|jump rope/ },
  { k: "ballon",  n: "Football, basket, handball…", met: [6, 7, 10],       re: /foot|basket|hand|rugby|volley/ },
  { k: "raq",     n: "Tennis, badminton, padel",    met: [5, 7.3, 8],      re: /tennis|badminton|padel|squash|ping/ },
  { k: "combat",  n: "Boxe, arts martiaux",         met: [5.5, 7.8, 10.3], re: /box|judo|karat|mma|lutte|combat|jiu/ },
  { k: "grimpe",  n: "Escalade",                    met: [5.8, 7.5, 8],    re: /escalade|grimpe|climb/ },
  { k: "autre",   n: "Autre activité",              met: [3, 5, 8],        re: /$^/ },
];
const BURN_EFFORT = [["Tranquille", "tu peux chanter"], ["Normal", "tu peux parler"], ["Intense", "tu manques de souffle"]];
let burnWeightKg = null;

const burnKcal = (met, kg, min) => Math.max(1, Math.round(met * 3.5 * kg / 200 * min));
// Activité la plus probable : les exercices de musculation d'abord, sinon le nom et le type de la séance
function burnGuess(text, exos){
  const s = String(text || "").toLowerCase(), find = x => (BURN_TYPES.find(b => b.k !== "muscu" && b.re.test(x)) || {}).k;
  const list = exos || [], lifts = list.filter(e => !e.cardio).length, cardio = list.filter(e => e.cardio);
  if (BURN_TYPES[1].re.test(s)) return "circuit";
  if (lifts && lifts >= cardio.length) return find(s) === "yoga" ? "yoga" : "muscu";
  const byExo = cardio.map(e => find(String(e.name).toLowerCase())).find(Boolean);
  return byExo || find(s) || (cardio.length ? "autre" : "muscu");
}

// box : où l'afficher ; input : champ des calories ; minutes() ; type : activité proposée ; pick : effort choisi d'office (écran de fin)
function burnMount(box, { input, minutes, type, pick }){
  let level = null, mine = null;   // mine = dernière valeur écrite par l'estimation (jamais celle tapée par la personne)
  const T = s => t(s);
  box.className = "burn";
  box.innerHTML = `<label class="burn-type-lbl">${T("Activité")}<select class="burn-type">${BURN_TYPES.map(b => `<option value="${b.k}" ${b.k === type ? "selected" : ""}>${T(b.n)}</option>`).join("")}</select></label>
    <div class="burn-row" role="group" aria-label="${T("Effort pendant la séance")}">${BURN_EFFORT.map(([n, d], i) => `<button type="button" class="burn-opt" data-i="${i}" aria-pressed="false"><b></b><span>${T(n)}</span><small>${T(d)}</small></button>`).join("")}</div>
    <p class="burn-note"></p>`;
  const sel = box.querySelector(".burn-type"), note = box.querySelector(".burn-note"), opts = [...box.querySelectorAll(".burn-opt")];
  const value = i => burnKcal(BURN_TYPES.find(b => b.k === sel.value).met[i], burnWeightKg, minutes());
  const show = () => {
    const ready = burnWeightKg > 0 && minutes() > 0;
    opts.forEach((o, i) => {
      o.disabled = !ready;
      o.querySelector("b").textContent = ready ? `≈ ${Math.round(kcalToDisplayEnergy(value(i))).toLocaleString("fr-FR")}` : "—";
      o.setAttribute("aria-pressed", String(level === i && input.value !== "" && input.value === mine));
    });
    note.textContent = !(burnWeightKg > 0) ? T("Indique ton poids dans Objectifs pour avoir une estimation.")
      : !ready ? T("Indique d'abord la durée de la séance.")
      : t("Ordre de grandeur pour {m} min et {w} : la vraie dépense change d'une personne à l'autre.", { m: minutes(), w: `${Math.round(kgToDisplayWeight(burnWeightKg))} ${weightUnitLabel()}` });
  };
  const write = i => { level = i; input.value = mine = String(Math.round(kcalToDisplayEnergy(value(i)))); show(); };
  // Durée ou activité changée : l'estimation suit, sauf si la personne a tapé son propre nombre
  const refresh = () => { if (level != null && input.value === mine && burnWeightKg > 0 && minutes() > 0) write(level); else show(); };
  sel.addEventListener("change", refresh);
  opts.forEach((o, i) => o.addEventListener("click", () => write(i)));
  input.addEventListener("input", show);
  if (pick != null && input.value === "" && burnWeightKg > 0 && minutes() > 0) write(pick); else show();
  return { refresh };
}

// ---------- formulaire d'une séance : début, fin, durée et estimation ----------
const wEl = id => document.getElementById(id);
const wMin = v => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
let wBurn = null;
// from = champ que la personne vient de changer : la durée donne la fin, la fin donne la durée (après minuit compris)
function wTimes(from){
  const start = wMin(wEl("w-time").value), end = wMin(wEl("w-end").value), dur = parseInt(wEl("w-duration").value) || 0;
  const hint = wEl("w-end-hint"); hint.textContent = "";
  if (from === "end"){
    if (start != null && end != null){
      const d = (end - start + 1440) % 1440;
      wEl("w-duration").value = d || "";
      if (d > 360) hint.textContent = t("Durée de {h} h {m} : vérifie l'heure de début et de fin.", { h: Math.floor(d / 60), m: String(d % 60).padStart(2, "0") });
    }
  } else if (start != null && dur > 0 && dur < 1440){
    const e = (start + dur) % 1440;
    wEl("w-end").value = `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`;
  } else wEl("w-end").value = "";
  if (wBurn) wBurn.refresh();
}
function wBurnToggle(open){
  const box = wEl("w-burn"), btn = wEl("w-burn-btn");
  if (open === undefined) open = box.hidden;
  box.hidden = !open; btn.setAttribute("aria-expanded", String(open));
  if (!open){ box.innerHTML = ""; wBurn = null; return; }
  const exos = [...document.querySelectorAll(".exo-row")].map(r => { const s = r.querySelector(".exo-select"), lib = EXERCISE_LIBRARY.find(e => e.id === s.value);
    const name = lib ? lib.name : r.querySelector(".exo-custom-input").value.trim(); return name && { name, cardio: rowIsCardio(r.id) }; }).filter(Boolean);
  wBurn = burnMount(box, { input: wEl("w-calories"), minutes: () => parseInt(wEl("w-duration").value) || 0, type: burnGuess(wEl("w-name").value + " " + wEl("w-type").value, exos) });
}
wEl("w-time").addEventListener("change", () => wTimes("start"));
wEl("w-end").addEventListener("change", () => wTimes("end"));
wEl("w-duration").addEventListener("input", () => wTimes("dur"));

// Écran de fin de séance : estimation « Normal » proposée d'office, modifiable
function burnSummary(){
  const box = wEl("summary-burn"), input = wEl("summary-calories"), dur = wEl("summary-duration");
  if (!box || !input) return;
  const b = burnMount(box, { input, minutes: () => parseInt(dur.value) || 0, pick: 1,
    type: burnGuess((live.workout.name || "") + " " + (live.workout.workout_type || ""), live.exercises) });
  dur.addEventListener("input", b.refresh);
}
