// Lien poids / habitudes (chantier 74). Chargé par progress.html (carte #habit-card), avant le script de la page.
// Compare mes propres semaines entre elles : celles où une habitude est tenue et les autres.
// Tout est calculé sur l'appareil, seulement quand la carte devient visible. Rien d'enregistré, lecture seule.
//
// RÈGLES (prudence avant tout : mieux vaut ne rien dire que dire faux)
// - Semaines terminées, du lundi au dimanche, sur les 26 dernières. Une semaine touchée par une pause est écartée.
// - Évolution du poids d'une semaine = pente de la droite lissée sur ses pesées (3 jours de marge avant et après) :
//   au moins 3 jours de pesée étalés sur 7 jours, sinon la semaine n'est pas utilisée (2 pesées = surtout de l'eau).
// - Au moins 4 semaines de chaque côté : en dessous, une seule semaine bizarre décide du résultat.
// - Écart « net » = au moins 0,2 kg par semaine (0,15 en maintien) ET trop grand pour être dû au hasard : test de Welch
//   au seuil de 1 %, et non 5 %, parce que jusqu'à 5 habitudes sont regardées à la fois.
// - Une donnée absente n'est pas une habitude ratée : semaine sans sommeil noté = inconnue, semaines d'avant la
//   première note d'une habitude = ignorées, semaines d'après la dernière séance notée (import, arrêt) = ignorées.
// - Le palier (6 jours, sinon 5, sinon 4) est choisi d'après le NOMBRE de semaines, jamais d'après le résultat.
// - Santé : rien avant 18 ans ni pour une perte avec un IMC (actuel ou visé) sous 18,5 ; au-delà de 1 % du poids
//   perdu par semaine (ou 0,5 kg pris), aller plus vite ne compte plus comme « mieux », et un rythme rapide
//   remplace les constats par un message de prudence.
const HL_WEEKS = 26, HL_MIN = 4, HL_MAX_FOUND = 2;
const HL_MIN_DIFF = 0.2, HL_MIN_DIFF_KEEP = 0.15;   // kg par semaine
const HL_LOSS_CAP = 0.01, HL_GAIN_CAP = 0.5;        // mêmes limites que weight-forecast.js
const HL_MIN_DAYS = 5;                              // jours notés pour juger protéines / eau
const HL_MIN_NIGHTS = 4;

// ---------- calcul pur ----------
const hlIdx = key => { const [y, m, d] = key.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const hlKey = i => new Date(i * 864e5).toISOString().slice(0, 10);
const hlMonday = i => i - (((i - 4) % 7) + 7) % 7;  // le 5 janvier 1970 (n° 4) était un lundi
const hlMean = a => a.reduce((s, v) => s + v, 0) / a.length;

// Pesées → un point par jour (moyenne du jour), fautes de frappe retirées (> 6 % d'écart avec les pesées voisines)
function hlWeightDays(weights, todayIdx){
  const by = {};
  (weights || []).forEach(w => { const i = hlIdx(w.day), v = parseFloat(w.kg); if (v > 0 && i <= todayIdx) (by[i] = by[i] || []).push(v); });
  const pts = Object.keys(by).map(Number).sort((a, b) => a - b).map(i => ({ i, w: hlMean(by[i]) }));
  return pts.filter((p, k) => {
    const near = pts.slice(Math.max(0, k - 3), k + 4).filter(q => q !== p && Math.abs(q.i - p.i) <= 30).map(q => q.w).sort((a, b) => a - b);
    if (near.length < 3) return true;
    const mid = near.length >> 1, med = near.length % 2 ? near[mid] : (near[mid - 1] + near[mid]) / 2;
    return Math.abs(p.w - med) <= med * 0.06;
  });
}

// Évolution lissée (kg sur la semaine) ou null. steady = true (maintien) : toujours 3 pesées par semaine, sinon les semaines
// où l'on se pèse souvent paraîtraient plus stables seulement parce qu'elles sont mieux mesurées.
function hlWeekChange(pts, monday, steady){
  let p = pts.filter(q => q.i >= monday - 3 && q.i <= monday + 9);
  if (p.length < 3 || p[p.length - 1].i - p[0].i < 7) return null;
  if (steady && p.length > 3){
    const near = (list, x) => list.reduce((a, b) => Math.abs(b.i - monday - x) < Math.abs(a.i - monday - x) ? b : a);
    const a = near(p, 0), after = p.filter(q => q.i >= a.i + 6);
    if (after.length){ const b = near(after, 7); p = [a, near(p.filter(q => q !== a && q !== b), 3.5), b]; }
  }
  const mt = hlMean(p.map(q => q.i)), mw = hlMean(p.map(q => q.w));
  let num = 0, den = 0;
  p.forEach(q => { num += (q.i - mt) * (q.w - mw); den += (q.i - mt) ** 2; });
  const change = num / den * 7;
  return Math.abs(change) > mw * 0.03 ? null : { change, weight: mw };   // > 3 % en une semaine : saisie douteuse
}

// Sens de l'objectif : -1 perte, 1 prise, 0 maintien (ou poids visé déjà atteint), null inconnu
function hlDirection(profile, weight){
  const target = parseFloat(profile.target_weight_kg) || null;
  let dir = profile.goal === "seche" ? -1 : profile.goal === "prise_masse" ? 1 : profile.goal === "maintien" ? 0 : null;
  if (dir === null && target && weight) dir = Math.abs(target - weight) < 1 ? 0 : Math.sign(target - weight);
  if (dir && target && weight && (target - weight) * dir < 0.3) dir = 0;
  return dir;
}

// Valeur t à dépasser pour un risque de 1 % d'un seul côté (développement usuel de la loi de Student)
function hlTCrit(df){ return 2.326 + 3.73 / df + 5.72 / (df * df); }
// Écart entre deux groupes de semaines : { diff, t } et s'il dépasse le hasard
function hlCompare(a, b){
  const ma = hlMean(a), mb = hlMean(b);
  const va = a.reduce((s, v) => s + (v - ma) ** 2, 0) / (a.length - 1) / a.length;
  const vb = b.reduce((s, v) => s + (v - mb) ** 2, 0) / (b.length - 1) / b.length;
  const se = Math.max(Math.sqrt(va + vb), 0.04);
  const df = va + vb > 0 ? (va + vb) ** 2 / (va * va / (a.length - 1) + vb * vb / (b.length - 1)) : a.length + b.length - 2;
  const tv = (ma - mb) / se;
  return { diff: ma - mb, t: tv, sure: tv > hlTCrit(df) };
}

// Habitudes : { id, steps (paliers, du préféré au plus bas), value(lundi) → nombre ou null si on ne sait pas }
function hlHabits(profile, data, has){
  const perDay = (rows, f) => { const m = new Map(); (rows || []).forEach(r => { const i = hlIdx(r.day); m.set(i, (m.get(i) || 0) + f(r)); }); return m; };
  const week = (map, monday) => { const out = []; for (let i = monday; i < monday + 7; i++) if (map.has(i)) out.push(map.get(i)); return out; };
  const first = map => map.size ? Math.min(...map.keys()) : Infinity;
  const habits = [];
  if (has("nutrition")){
    const prot = perDay(data.meals, r => parseFloat(r.protein) || 0), from = first(prot);
    if (prot.size) habits.push({ id: "log", steps: [6, 5, 4], value: m => m < from ? null : week(prot, m).length });
    // 90 % de l'objectif : il est recalculé à chaque pesée, celui d'aujourd'hui n'était pas exactement celui d'alors
    const goal = parseFloat(profile.protein_goal_g) || 0;
    if (prot.size && goal) habits.push({ id: "protein", steps: [5, 4, 3], value: m => {
      const d = week(prot, m); return d.length < HL_MIN_DAYS ? null : d.filter(v => v >= goal * 0.9).length; } });
  }
  if (has("sport")){
    const done = perDay(data.workouts, () => 1), from = first(done), last = done.size ? Math.max(...done.keys()) : -1;
    const goal = Math.min(6, Math.max(1, Math.round(profile.weekly_workout_goal || 3)));
    if (done.size) habits.push({ id: "workout", steps: [goal, goal - 1, goal - 2].filter(n => n >= 1),
      value: m => m < from || m > last ? null : week(done, m).reduce((s, v) => s + v, 0) });
  }
  const sleep = new Map((data.sleep || []).filter(r => r.min > 0).map(r => [hlIdx(r.day), r.min / 60]));
  const hours = parseFloat(profile.sleep_goal_hours) || 8;
  if (sleep.size) habits.push({ id: "sleep", steps: [hours, hours - 0.5, hours - 1], value: m => {
    const n = week(sleep, m); return n.length < HL_MIN_NIGHTS ? null : hlMean(n); } });
  if (has("nutrition")){
    const water = perDay((data.water || []).filter(r => r.ml > 0), r => r.ml), goal = profile.water_goal_ml || 2000;
    if (water.size) habits.push({ id: "water", steps: [5, 4, 3], value: m => {
      const d = week(water, m); return d.length < HL_MIN_DAYS ? null : d.filter(v => v >= goal).length; } });
  }
  return habits;
}

// Résultat : { status, dir, weeks, habits: [{ id, step, yes, no, … }], found: [au plus 2] }
// status : minor | underweight | target-too-low | no-goal | few-weights | fast | no-habit | not-enough | nothing | found
function computeHabitLink(profile, data, opts){
  const p = profile || {}, o = opts || {}, today = hlIdx(o.today), has = o.has || (() => true), paused = o.isPause || (() => false);
  if (p.age != null && p.age < 18) return { status: "minor" };
  const pts = hlWeightDays(data.weights, today);
  const lastPts = pts.slice(-5), weight = lastPts.length ? hlMean(lastPts.map(q => q.w)) : parseFloat(p.weight_kg) || null;
  const h2 = p.height_cm ? (p.height_cm / 100) ** 2 : null;
  if (p.goal === "seche" || hlDirection(p, weight) === -1){
    if (h2 && weight && weight / h2 < 18.5) return { status: "underweight" };
    if (h2 && p.target_weight_kg && p.target_weight_kg / h2 < 18.5) return { status: "target-too-low" };
  }
  const dir = hlDirection(p, weight);
  if (dir === null) return { status: "no-goal" };

  const weeks = [], current = hlMonday(today);
  for (let k = HL_WEEKS; k >= 1; k--){
    const monday = current - 7 * k;
    let pause = false;
    for (let i = monday; i < monday + 7; i++) if (paused(hlKey(i))) pause = true;
    const c = pause ? null : hlWeekChange(pts, monday, dir === 0);
    if (!c) continue;
    const cap = dir < 0 ? c.weight * HL_LOSS_CAP : HL_GAIN_CAP;
    weeks.push({ monday, change: c.change, weight: c.weight, cap, score: dir === 0 ? -Math.abs(c.change) : Math.min(c.change * dir, cap) });
  }
  const out = { dir, weeks: weeks.length, habits: [], found: [] };

  // Rythme rapide ces dernières semaines : prudence, pas de constat
  const recent = weeks.filter(w => w.monday >= current - 42).slice(-4);
  if (recent.length >= 2){
    const pace = hlMean(recent.map(w => w.change));
    if (pace < -weight * HL_LOSS_CAP) return { ...out, status: "fast", fast: "loss" };
    if (pace > HL_GAIN_CAP && dir > 0) return { ...out, status: "fast", fast: "gain" };
  }
  if (weeks.length < HL_MIN * 2) return { ...out, status: "few-weights", missing: HL_MIN * 2 - weeks.length };

  out.habits = hlHabits(p, data, has).map(h => {
    const known = weeks.map(w => ({ w, v: h.value(w.monday) })).filter(x => x.v !== null);
    const split = step => ({ step, yes: known.filter(x => x.v >= step - 1e-9).map(x => x.w), no: known.filter(x => x.v < step - 1e-9).map(x => x.w) });
    const all = h.steps.map(split);
    const s = all.find(x => x.yes.length >= HL_MIN && x.no.length >= HL_MIN) || all[0];
    const r = { id: h.id, step: s.step, yes: s.yes.length, no: s.no.length,
      missing: Math.max(0, HL_MIN - s.yes.length) + Math.max(0, HL_MIN - s.no.length), held: s.yes.length >= HL_MIN && s.no.length < HL_MIN };
    if (r.missing) return r;
    const show = dir === 0 ? w => Math.abs(w.change) : w => w.change;
    r.avgYes = hlMean(s.yes.map(show)); r.avgNo = hlMean(s.no.map(show));
    const c = hlCompare(s.yes.map(w => w.score), s.no.map(w => w.score));
    r.t = c.t;
    const cap = hlMean(s.yes.map(w => w.cap));
    r.net = c.sure && c.diff >= (dir === 0 ? HL_MIN_DIFF_KEEP : HL_MIN_DIFF)
      && (dir === 0 || (r.avgYes * dir > 0 && r.avgYes * dir <= cap));  // va vers l'objectif, et à un rythme sain
    r.yesWeeks = s.yes.map(w => w.monday); r.noWeeks = s.no.map(w => w.monday);
    return r;
  });
  if (!out.habits.length) return { ...out, status: "no-habit" };
  // Les plus sûrs d'abord ; pas deux fois la même chose : un second constat fait des mêmes semaines (≥ 80 %) n'apprend rien
  out.habits.filter(h => h.net).sort((a, b) => b.t - a.t).forEach(h => {
    if (out.found.length >= HL_MAX_FOUND) return;
    const same = out.found.some(f => {
      const fy = new Set(f.yesWeeks), fn = new Set(f.noWeeks);
      const agree = h.yesWeeks.filter(m => fy.has(m)).length + h.noWeeks.filter(m => fn.has(m)).length;
      const common = [...h.yesWeeks, ...h.noWeeks].filter(m => fy.has(m) || fn.has(m)).length;
      return agree >= common * 0.8;
    });
    if (!same) out.found.push(h);
  });
  out.status = out.found.length ? "found" : out.habits.some(h => !h.missing) ? "nothing" : "not-enough";
  return out;
}

// ---------- textes ----------
const HL_LABELS = { log: "Repas notés", workout: "Séances", protein: "Protéines", sleep: "Sommeil", water: "Eau" };
function hlHours(h){ const m = Math.round(h * 60); return Math.floor(m / 60) + " h" + (m % 60 ? " " + String(m % 60).padStart(2, "0") : ""); }
function hlWhen(h){
  const n = h.step;
  if (h.id === "log") return t("tu notes tes repas {n} jours ou plus", { n });
  if (h.id === "workout") return n === 1 ? t("tu fais au moins une séance") : t("tu fais {n} séances ou plus", { n });
  if (h.id === "protein") return t("tu atteins tes protéines {n} jours ou plus", { n });
  if (h.id === "sleep") return t("tu dors {x} ou plus par nuit en moyenne", { x: hlHours(n) });
  return t("tu atteins ton objectif d'eau {n} jours ou plus", { n });
}
function hlKg(kg, signed){
  const v = Math.round(kgToDisplayWeight(Math.abs(kg)) * 10) / 10;
  const s = !signed || v === 0 ? "" : kg > 0 ? "+" : "−";
  return s + v.toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "\u00a0" + weightUnitLabel();
}
function hlFoundHtml(h, dir){
  const vars = { w: hlWhen(h), x: hlKg(h.avgYes, dir !== 0), y: hlKg(h.avgNo, dir !== 0) };
  const main = dir === 0
    ? t("Les semaines où {w}, ton poids est plus stable : il bouge de {x} contre {y} les autres semaines.", vars)
    : t("Les semaines où {w}, ton poids avance mieux vers ton objectif : {x} contre {y} les autres semaines.", vars);
  return `<div class="hl-found" data-habit="${h.id}"><p>${escHtml(main)}</p>
    <span>${escHtml(t("Moyennes par semaine, sur {a} semaines contre {b}.", { a: h.yes, b: h.no }))}</span></div>`;
}
// État d'une habitude dans la liste
function hlStateText(h, r){
  if (h.held) return t("presque chaque semaine, bravo : rien à comparer");
  if (h.missing && h.no >= HL_MIN) return h.missing === 1 ? t("encore 1 semaine avec cette habitude pour comparer") : t("encore {n} semaines avec cette habitude pour comparer", { n: h.missing });
  if (h.missing) return h.missing === 1 ? t("encore 1 semaine à noter pour comparer") : t("encore {n} semaines à noter pour comparer", { n: h.missing });
  if (r.found.includes(h)) return t("écart net");
  return h.net ? t("mêmes semaines que le constat ci-dessus") : t("rien de net");
}
function hlListHtml(r){
  return `<ul class="hl-list">` + r.habits.map(h =>
    `<li data-habit="${h.id}"><b>${escHtml(t(HL_LABELS[h.id]))}</b><span>${escHtml(hlStateText(h, r))}</span></li>`).join("") + `</ul>`;
}
function hlHowHtml(r){
  const lines = [
    t("Tes semaines terminées des 6 derniers mois, du lundi au dimanche. Les semaines de pause ne comptent pas."),
    t("Le poids est lissé : il faut au moins 3 jours de pesée étalés sur 7 jours, sinon la semaine n'est pas utilisée."),
    t("Une phrase n'apparaît qu'avec au moins 4 semaines de chaque côté et un écart difficile à expliquer par le hasard."),
    t("Une semaine où tu n'as pas noté ton sommeil ou ton eau n'est pas comptée contre toi : elle est laissée de côté."),
    t("Les objectifs utilisés sont ceux d'aujourd'hui (protéines : à partir de 90 % de l'objectif)."),
    t("Tout est calculé sur ton appareil, rien n'est enregistré."),
  ];
  const list = (r.status === "found" || r.status === "nothing") && r.habits.length ? hlListHtml(r) : "";
  return `<details class="hl-how"><summary>${escHtml(t("Comment c'est calculé ?"))}</summary>${list}${lines.map(l => `<p>${escHtml(l)}</p>`).join("")}</details>`;
}
function habitLinkHtml(r){
  const p = (txt, cls) => `<p class="${cls || "hl-text"}">${escHtml(txt)}</p>`;
  const how = hlHowHtml(r);
  switch (r.status){
    case "minor": return p(t("Pas de comparaison avec le poids avant 18 ans : ton corps grandit encore, ton poids va naturellement évoluer."));
    case "underweight": return p(t("Pas de comparaison pour une perte de poids : ton IMC est déjà sous 18,5. Parles-en à un médecin ou à un diététicien."));
    case "target-too-low": return p(t("Ce poids objectif correspond à un IMC sous 18,5, trop bas pour ta santé : pas de comparaison. Choisis un objectif plus haut."));
    case "no-goal": return p(t("Choisis ton objectif (perte, maintien ou prise) dans la page Objectifs pour comparer tes semaines."));
    case "fast": return p(r.fast === "loss"
      ? t("Ton poids baisse vite en ce moment (plus de 1 % par semaine). Dans ce cas, je ne compare pas tes semaines : la priorité est de manger assez et de ralentir. Si ce n'est pas voulu, parles-en à un médecin.")
      : t("Ton poids monte vite en ce moment (plus de 0,5 kg par semaine). Dans ce cas, je ne compare pas tes semaines : un rythme plus doux se tient mieux.")) + how;
    case "few-weights": return p(r.missing === 1
      ? t("Encore 1 semaine avec assez de pesées et je pourrai comparer (il en faut 8, tu en as {n}).", { n: r.weeks })
      : t("Encore {a} semaines avec assez de pesées et je pourrai comparer (il en faut 8, tu en as {n}).", { a: r.missing, n: r.weeks }))
      + p(t("Une semaine compte avec au moins 3 jours de pesée étalés sur 7 jours."), "hl-note") + how;
    case "no-habit": return p(t("Tes pesées suffisent. Note tes repas, tes séances, ton sommeil ou ton eau pour comparer tes semaines.")) + how;
    case "not-enough": return p(t("Pas encore assez de semaines différentes pour comparer : il en faut 4 avec l'habitude et 4 sans.")) + hlListHtml(r) + how;
    case "nothing": return p(t("Aucune habitude ne ressort nettement en ce moment, sur {n} semaines. C'est courant : le poids dépend de beaucoup de choses.", { n: r.weeks })) + how;
  }
  return r.found.map(h => hlFoundHtml(h, r.dir)).join("")
    + p(t("C'est un constat sur tes chiffres, pas une preuve de cause : d'autres choses ont pu changer ces semaines-là.") +
      (r.dir < 0 ? " " + t("Inutile d'aller plus vite ou de manger moins : un rythme doux se tient mieux.") : ""), "hl-note") + how;
}

// ---------- lecture et affichage ----------
// Toutes les lignes, par paquets de 1 000. Une erreur arrête tout : des données à moitié lues donneraient un faux constat.
async function hlFetch(table, cols, dateCol, since, extra){
  const rows = [], SIZE = 1000;
  for (let page = 0; ; page++){
    let q = supabaseClient.from(table).select(cols).eq("user_id", currentUser.id).gte(dateCol, since);
    if (extra) q = extra(q);
    const { data, error } = await q.order(dateCol, { ascending: true }).order("id", { ascending: true }).range(page * SIZE, (page + 1) * SIZE - 1);
    if (error || !data) throw error || new Error(table);
    rows.push(...data);
    if (data.length < SIZE) return rows;
  }
}
async function hlLoad(){
  const today = localISODate();
  const from = hlKey(hlMonday(hlIdx(today)) - 7 * HL_WEEKS - 3);   // 3 jours de marge pour lisser la première semaine
  const iso = new Date(from + "T00:00:00").toISOString();
  const has = part => typeof appModeHas !== "function" || appModeHas(part);
  let partial = false;   // hors ligne sans copie : offline.js ne rend que les lignes en attente d'envoi
  const onPartial = () => { partial = true; };
  window.addEventListener("calosport-partial-read", onPartial);
  try {
    const { data: profile, error } = await supabaseClient.from("profiles").select("*").eq("id", currentUser.id).single();
    if (error || !profile) throw error || new Error("profiles");
    const none = Promise.resolve([]), nut = has("nutrition");
    const [weights, meals, workouts, sleep, water] = await Promise.all([
      hlFetch("weight_logs", "id, weight_kg, logged_at", "logged_at", iso),
      nut ? hlFetch("meals", "id, protein_g, logged_at", "logged_at", iso) : none,
      has("sport") ? hlFetch("workouts", "id, scheduled_at", "scheduled_at", iso, q => q.eq("completed", true)) : none,
      hlFetch("sleep_logs", "id, duration_min, sleep_date", "sleep_date", from),
      nut ? hlFetch("water_logs", "id, amount_ml, logged_at", "logged_at", iso) : none,
      loadPausePeriods(currentUser.id, profile),
    ]);
    if (partial) throw new Error("partial");
    const day = v => localISODate(new Date(v)), past = r => r.day <= today;
    return computeHabitLink(profile, {
      weights: weights.map(r => ({ day: day(r.logged_at), kg: r.weight_kg })),
      meals: meals.map(r => ({ day: day(r.logged_at), protein: r.protein_g })).filter(past),
      workouts: workouts.map(r => ({ day: day(r.scheduled_at) })).filter(past),
      sleep: sleep.map(r => ({ day: String(r.sleep_date).slice(0, 10), min: r.duration_min })).filter(past),
      water: water.map(r => ({ day: day(r.logged_at), ml: r.amount_ml })).filter(past),
    }, { today, has, isPause: pauseIsDay });
  } finally { window.removeEventListener("calosport-partial-read", onPartial); }
}

let hlSeen = false, hlRun = 0;
async function renderHabitLink(){
  const body = document.getElementById("habit-body");
  if (!body || !currentUser) return;
  if (plusLocked("stats")){ body.innerHTML = plusLockHtml("stats", { title: "Ce qui fait vraiment bouger ton poids", text: "Tes semaines sont comparées entre elles : repas notés, séances, protéines, sommeil, eau." }); return; }
  const run = ++hlRun;
  body.setAttribute("aria-busy", "true");
  let html;
  try { html = habitLinkHtml(await hlLoad()); }
  catch (e){
    html = `<p class="hl-text">${escHtml(t("Impossible de lire toutes tes données pour le moment. Vérifie ta connexion puis réessaie."))}</p>
      <button type="button" class="hl-retry" onclick="renderHabitLink()">${escHtml(t("Réessayer"))}</button>`;
  }
  if (run !== hlRun) return;   // un calcul plus récent est en cours
  body.innerHTML = html;
  body.removeAttribute("aria-busy");
}
// Pesée ou objectif modifié sur la page : recalcul, seulement si la carte a déjà été vue
function habitLinkRefresh(){ if (hlSeen) renderHabitLink(); }

if (typeof document !== "undefined"){
  document.addEventListener("calosport-auth-ready", () => {
    const card = document.getElementById("habit-card");
    if (!card || hlSeen) return;
    const start = () => { if (!hlSeen){ hlSeen = true; renderHabitLink(); } };
    if (!("IntersectionObserver" in window)) return start();
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)){ io.disconnect(); start(); } });
    io.observe(card);
  });
  window.addEventListener("calosport-synced", habitLinkRefresh);
}
