// « Équilibre des muscles » (Calosport+) : séries par muscle sur 4 semaines, muscle trop peu travaillé, exercice à ajouter. Chargé par sport.html après program-adapt.js.
//
// Un constat, pas un diagnostic : rien n'est dit sous MB_MIN séances. Un exercice compte pour son muscle (groupe double : les deux) et pour moitié
// pour ceux qui aident (développés → triceps, tirages → biceps, squat → fessiers et ischios). Mollets affichés, jamais signalés.
// Lecture seule ; l'ajout à la prochaine séance ne se fait qu'à l'appui, annulable (undo.js). Douleur signalée (pain.js) : muscle jamais proposé.

const MB_MIN = 6, MB_DAYS = 28;
const MB_MUSCLES = ["Pectoraux", "Dos", "Épaules", "Biceps", "Triceps", "Abdominaux", "Quadriceps", "Ischios", "Fessiers", "Mollets"];
const MB_HELP = { Pectoraux: { Triceps: .5, "Épaules": .25 }, Dos: { Biceps: .5 }, Jambes: { Quadriceps: 1, Fessiers: .5, Ischios: .5 }, Fessiers: { Ischios: .25 } };
const MB_PICK = { Pectoraux: ["Développé couché", "Pompes", "Développé incliné haltères"], Dos: ["Tirage vertical", "Rowing barre", "Tirage horizontal"], "Épaules": ["Élévations latérales", "Développé militaire", "Face pull"],
  Biceps: ["Curl biceps haltères", "Curl biceps barre", "Curl marteau"], Triceps: ["Extensions triceps poulie", "Extension triceps corde", "Dips"], Abdominaux: ["Crunch", "Crunch à la poulie", "Relevé de jambes suspendu"],
  Quadriceps: ["Extension des jambes", "Presse à cuisses", "Squat"], Ischios: ["Leg curl allongé", "Leg curl assis", "Soulevé de terre roumain"], Fessiers: ["Hip thrust barre", "Fentes", "Squat bulgare haltères"] };
let mbState = null;

// Calcul pur. rows = [{ muscle: « Jambes / Dos », sets, at }], sessions = nombre de séances, from / now en ms
function mbCompute(rows, sessions, now){
  const sum = Object.fromEntries(MB_MUSCLES.map(m => [m, 0]));
  const first = Math.min(now, ...rows.map(r => r.at)), weeks = Math.min(4, Math.max(2, (now - first) / 6048e5));
  rows.forEach(r => exoMuscles(r.muscle).forEach(m => {
    if (m in sum) sum[m] += r.sets;
    Object.entries(MB_HELP[m] || {}).forEach(([k, v]) => { sum[k] += r.sets * v; });
  }));
  const list = MB_MUSCLES.map(m => ({ m, week: Math.round(sum[m] / weeks * 2) / 2 }));
  const main = list.filter(x => x.m !== "Mollets"), mid = main.map(x => x.week).sort((a, b) => a - b)[Math.floor(main.length / 2)];
  const low = sessions < MB_MIN ? [] : main.filter(x => x.week < 4 && x.week < mid * .45).sort((a, b) => a.week - b.week);
  return { sessions, list, low, enough: sessions >= MB_MIN };
}
async function mbRead(){
  const since = new Date(Date.now() - MB_DAYS * 864e5).toISOString();
  const ws = await pdAll(() => supabaseClient.from("workouts").select("id, scheduled_at").eq("user_id", currentUser.id).eq("completed", true).gte("scheduled_at", since).order("scheduled_at"));
  if (!ws) return null;
  const ex = await pdIn(ws.map(w => w.id), ids => supabaseClient.from("exercises").select("id, workout_id, exercise_library_id, name").in("workout_id", ids).order("id"));
  const sets = ex && await pdIn(ex.map(e => e.id), ids => supabaseClient.from("workout_sets").select("exercise_id, is_warmup, completed").in("exercise_id", ids).eq("completed", true).order("id"));
  if (!sets) return null;
  const n = {}, at = Object.fromEntries(ws.map(w => [w.id, +new Date(w.scheduled_at)]));
  sets.forEach(s => { if (!s.is_warmup) n[s.exercise_id] = (n[s.exercise_id] || 0) + 1; });
  const group = e => (EXERCISE_LIBRARY.find(l => l.id === e.exercise_library_id) || {}).muscle_group || muscleOfExercise(e.name) || "Autre";
  const rows = ex.filter(e => n[e.id]).map(e => ({ name: e.name, muscle: group(e), sets: n[e.id], at: at[e.workout_id] })).filter(r => r.muscle !== "Cardio");
  return { ...mbCompute(rows, new Set(ex.filter(e => n[e.id] && group(e) !== "Cardio").map(e => e.workout_id)).size, Date.now()), done: new Set(rows.map(r => r.name)) };
}
// Exercices à proposer : ceux que la personne connaît d'abord, puis les plus courants ; rien si le muscle est douloureux
function mbPicks(m, done){
  return (MB_PICK[m] || []).map(n => EXERCISE_LIBRARY.find(e => e.name === n && !e.user_id) || EXERCISE_LIBRARY.find(e => e.name === n)).filter(e => e && !painsForMuscle(e.muscle_group).length && !painsForMuscle(m).length)
    .sort((a, b) => done.has(b.name) - done.has(a.name)).slice(0, 3);
}
const mbPer = n => t("{x} séries par semaine", { x: String(n).replace(".", window.i18nLang === "en" ? "." : ",") });

async function mbRender(){
  const box = document.getElementById("balance-card");
  if (!box || !currentUser) return;
  box.setAttribute("translate", "no");
  if (plusLocked("balance")){ box.innerHTML = plusLockHtml("balance"); return; }
  let s = null;
  try { s = await mbRead(); } catch (e){ console.error("Équilibre des muscles", e); }
  mbState = s;
  const head = `<div class="pdc-t">⚖️ ${t("Équilibre des muscles")}</div>`, low = s && s.low.find(x => mbPicks(x.m, s.done).length);
  if (!s) box.innerHTML = `<div class="pdc">${head}<p>${t("Impossible de lire toutes tes séances pour le moment.")}</p><div class="pd-act"><button type="button" class="pd-btn small" onclick="mbRender()">${t("Réessayer")}</button></div></div>`;
  else if (!s.enough) box.innerHTML = `<div class="pdc">${head}<p>${t("Encore {n} séances terminées sur 4 semaines pour voir quels muscles tu travailles trop peu.", { n: MB_MIN - s.sessions })}</p></div>`;
  else box.innerHTML = `<div class="pdc">${head}<p>${low && !low.week ? t("{x} : aucune série depuis 4 semaines.", { x: t(low.m) }) : low ? t("{x} : seulement {y} depuis 4 semaines, bien moins que le reste.", { x: t(low.m), y: mbPer(low.week) }) : s.low.length ? t("Un muscle est moins travaillé, mais tu y as signalé une douleur : rien à ajouter pour l'instant.") : t("Tes muscles sont travaillés de façon équilibrée. Continue comme ça !")}</p>
    <div class="pd-act">${low ? `<button type="button" class="pd-btn ok small" onclick="mbOpen('add')">${t("Ajouter un exercice")}</button>` : ""}<button type="button" class="pd-btn small" onclick="mbOpen()">${t("Voir le détail")}</button></div></div>`;
}
async function mbOpen(what){
  if (plusLocked("balance")) return plusAsk("balance");
  const s = mbState; if (!s) return;
  const lows = s.low.filter(x => mbPicks(x.m, s.done).length), max = Math.max(1, ...s.list.map(x => x.week));
  if (what !== "add" || !lows.length){
    pdOpen(`${pdX()}<h2>⚖️ ${t("Équilibre des muscles")}</h2><p class="sub">${t("Moyenne par semaine, sur les 4 dernières semaines, sans l'échauffement.")}</p>
      <ul class="pd-list mb-list">${[...s.list].sort((a, b) => b.week - a.week).map(x => `<li><span>${escHtml(t(x.m))}<i style="width:${Math.round(x.week / max * 100)}%" class="${s.low.some(l => l.m === x.m) ? "low" : ""}"></i></span><b>${mbPer(x.week)}</b></li>`).join("")}</ul>
      <p class="sub">${t("Un exercice compte pour son muscle principal, et pour moitié pour ceux qui aident : un développé couché compte aussi un peu pour les triceps.")}</p>`, t("Équilibre des muscles"));
    return;
  }
  const d = pdOpen(`<p>${t("Chargement…")}</p>`, t("Ajouter un exercice"));
  const today = localISODate(), all = await rsQuick(rsPlanned(), null);
  if (!d.open) return;
  const next = (all || []).filter(w => rsDayKey(w.scheduled_at) >= today).slice(0, 6);
  const st = { m: lows[0].m, exo: null, w: next[0] ? next[0].id : null };
  const draw = () => {
    const picks = mbPicks(st.m, s.done); if (!picks.some(e => e.id === st.exo)) st.exo = picks[0].id;
    d.innerHTML = `${pdX()}<h2>${t("Ajouter un exercice")}</h2>${lows.length > 1 ? `<h3>${t("Pour quel muscle ?")}</h3>` + pdChips("m", lows.map(x => [x.m, t(x.m), mbPer(x.week)]), st.m, t("Pour quel muscle ?")) : `<p class="sub">${t(st.m)} · ${mbPer(lows[0].week)}</p>`}
      <h3>${t("Quel exercice ?")}</h3>${pdChips("e", picks.map(e => [e.id, libName(e), s.done.has(e.name) ? t("Tu le connais") : ""]), st.exo, t("Quel exercice ?"))}
      ${next.length ? `<label class="f"><span>${t("Dans quelle séance ?")}</span><select data-w>${next.map(w => `<option value="${w.id}" ${w.id === st.w ? "selected" : ""}>${escHtml(rsDateText(rsDayKey(w.scheduled_at), { weekday: "short", day: "numeric", month: "short" }))} · ${escHtml(w.name || t("Séance"))}</option>`).join("")}</select></label>
      <p class="sub">${t("3 séries de 10, à la fin de la séance. Tu peux tout changer ensuite.")}</p><div class="pd-act"><button type="button" class="pd-btn ok" data-ok>${t("Ajouter à la séance")}</button></div>`
      : `<div class="pd-note">${all ? t("Tu n'as pas de séance prévue. Planifie-en une, puis reviens ici.") : t("Impossible de lire tes séances pour le moment. Réessaie dans un instant.")}</div>`}`;
    const sel = d.querySelector("[data-w]"); if (sel) sel.onchange = () => { st.w = sel.value; };
  };
  d.addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.m){ st.m = b.dataset.m; draw(); } else if (b.dataset.e){ st.exo = b.dataset.e; draw(); }
    else if ("ok" in b.dataset){
      b.disabled = true;
      const exo = EXERCISE_LIBRARY.find(x => x.id === st.exo), r = await mbAdd(exo, st.w);
      if (r === "same"){ b.disabled = false; return appAlert(t("Cet exercice est déjà dans la séance.")); }
      if (!r){ b.disabled = false; return appAlert(t("L'exercice n'a pas pu être ajouté. Vérifie ta connexion puis réessaie.")); }
      d.close(); await loadSport();
      undoableAdd({ label: t("{x} ajouté à ta séance", { x: libName(exo) }), refresh: loadSport, undo: () => supabaseClient.from("exercises").delete().eq("id", r) });
    }
  });
  draw();
}
async function mbAdd(exo, wid){
  const { data: cur, error } = await supabaseClient.from("exercises").select("*").eq("workout_id", wid).order("position", { ascending: true });
  if (error || !cur) return null;
  if (cur.some(e => e.exercise_library_id === exo.id || e.name === exo.name)) return "same";
  const id = crypto.randomUUID();
  const a = await supabaseClient.from("exercises").insert({ id, workout_id: wid, exercise_library_id: exo.id, name: exo.name, sets: 3, reps: 10, rest_seconds: 90, position: Math.max(-1, ...cur.map(e => e.position || 0)) + 1, done: false });
  if (a.error) return null;
  const b = await supabaseClient.from("workout_sets").insert([1, 2, 3].map(n => ({ exercise_id: id, set_number: n, is_warmup: false, weight_kg: null, reps: 10, completed: false })));
  if (b.error){ await supabaseClient.from("exercises").delete().eq("id", id); return null; }
  return id;
}
// Lecture seulement quand l'onglet Résultats est ouvert
(function(){
  let busy = false;
  const go = async () => { if (busy || !currentUser || pageTabCurrent() !== "resultats") return; busy = true; try { await mbRender(); } finally { busy = false; } };
  window.mbTab = go; window.addEventListener("calosport-tab", go);
})();
