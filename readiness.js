// ---------- Forme du jour avant la séance (chantier 26, 17 déc. 2026) ----------
// Au lancement d'une séance (page Sport) : 3 curseurs de 1 à 5 (sommeil, énergie, courbatures), facultatif
// (« Passer »). Si la forme est basse, on propose d'alléger : -1 série par exercice ou -10 % de charge.
// Table readiness_logs (schema_v50, RLS : la personne seule) ; utilisable hors ligne (QUEUE_TABLES d'offline.js).
// Une séance allégée ne sert pas de modèle à la progression automatique (comme une séance de décharge).
// Historique affiché dans Progression (renderReadinessHistory).
// Pas de conseil médical : ce n'est qu'une aide pour adapter la séance.

const READINESS_QUESTIONS = [
  { key: "sleep", label: "Sommeil", icon: "😴", low: "Très mal dormi", high: "Très bien dormi" },
  { key: "energy", label: "Énergie", icon: "⚡", low: "À plat", high: "Au top" },
  { key: "soreness", label: "Courbatures", icon: "🦵", low: "Aucune", high: "Très courbaturé" }
];

// Séances allégées (ids des workouts), lues au chargement de la page Sport
let readinessLightIds = new Set();

// Score de 3 (forme au plus bas) à 15 (au top) : les courbatures comptent à l'envers
function readinessScore(r){
  return (r.sleep || 3) + (r.energy || 3) + (6 - (r.soreness || 3));
}
function readinessLevel(r){
  const s = readinessScore(r);
  if (s <= 7 || r.energy === 1) return "low";
  return s <= 10 ? "mid" : "good";
}
function readinessLevelText(level){
  return level === "low" ? "Forme basse" : level === "mid" ? "Forme moyenne" : "Bonne forme";
}

// Séance pour laquelle la forme a déjà été notée ou passée (sur cet appareil)
function readinessSkipKey(wid){ return "calosport-readiness-skip-" + wid; }

async function readinessLoadLight(){
  try {
    const since = new Date(Date.now() - 60 * 86400000).toISOString();
    const { data } = await supabaseClient.from("readiness_logs").select("workout_id, lightened")
      .eq("user_id", currentUser.id).gte("logged_at", since).not("lightened", "is", null);
    readinessLightIds = new Set((data || []).map(r => r.workout_id).filter(Boolean));
  } catch (e){ /* table absente ou hors ligne : rien d'allégé */ }
}

// Demande la forme du jour pour cette séance. Renvoie { lighten: null | "sets" | "load" } ou null (passé / déjà fait).
async function readinessAsk(workout){
  if (!workout || workout.completed) return null;
  try { if (localStorage.getItem(readinessSkipKey(workout.id))) return null; } catch (e){}
  // Déjà noté pour cette séance (autre appareil) ; sans réseau on ne vérifie pas (la lecture attendrait plusieurs secondes)
  if (navigator.onLine !== false){
    try {
      const { data } = await supabaseClient.from("readiness_logs").select("id").eq("workout_id", workout.id).limit(1);
      if (data && data.length) return null;
    } catch (e){ return null; }
  }

  const answers = await readinessDialog(!!workout.is_deload);
  try { localStorage.setItem(readinessSkipKey(workout.id), "1"); } catch (e){}
  if (!answers) return null;
  const row = {
    id: crypto.randomUUID(), user_id: currentUser.id, workout_id: workout.id, logged_at: new Date().toISOString(),
    sleep: answers.sleep, energy: answers.energy, soreness: answers.soreness, lightened: answers.lighten || null
  };
  supabaseClient.from("readiness_logs").insert(row).then(({ error }) => { if (error) console.warn("readiness", error.message); });
  if (answers.lighten) readinessLightIds.add(workout.id);
  return { lighten: answers.lighten || null, level: answers.level };
}

// Fenêtre des 3 curseurs, puis (forme basse, hors décharge) le choix d'alléger
function readinessDialog(isDeload){
  return new Promise(resolve => {
    const d = document.createElement("dialog");
    d.className = "rd-dialog";
    d.setAttribute("aria-label", t("Ta forme du jour"));
    const vals = { sleep: 3, energy: 3, soreness: 2 };
    const sliders = READINESS_QUESTIONS.map(q => `
      <div class="rd-q">
        <div class="rd-q-top"><span>${q.icon} ${t(q.label)}</span><b id="rd-v-${q.key}">${vals[q.key]}/5</b></div>
        <input type="range" min="1" max="5" step="1" value="${vals[q.key]}" data-key="${q.key}" aria-label="${escHtml(t(q.label))}">
        <div class="rd-q-ends"><span>${t(q.low)}</span><span>${t(q.high)}</span></div>
      </div>`).join("");
    d.innerHTML = `
      <div class="rd-step" id="rd-step1">
        <h3>${t("Ta forme du jour")}</h3>
        <p class="rd-sub">${t("3 curseurs pour adapter ta séance. Facultatif.")}</p>
        ${sliders}
        <div class="rd-row">
          <button type="button" class="rd-btn" data-act="skip">${t("Passer")}</button>
          <button type="button" class="rd-btn ok" data-act="next">${t("Valider")}</button>
        </div>
      </div>
      <div class="rd-step" id="rd-step2" hidden>
        <h3>🔋 ${t("Forme basse aujourd'hui")}</h3>
        <p class="rd-sub">${t("Tu peux alléger ta séance. Écoute ton corps : si une douleur est forte ou dure, parles-en à un professionnel de santé.")}</p>
        <div class="rd-choices">
          <button type="button" class="rd-btn" data-act="sets">➖ ${t("1 série de moins par exercice")}</button>
          <button type="button" class="rd-btn" data-act="load">🪶 ${t("Charges -10 %")}</button>
          <button type="button" class="rd-btn ok" data-act="keep">${t("Garder ma séance")}</button>
        </div>
      </div>`;
    document.body.appendChild(d);
    d.querySelectorAll("input[type=range]").forEach(inp => {
      inp.addEventListener("input", () => {
        vals[inp.dataset.key] = parseInt(inp.value, 10);
        d.querySelector("#rd-v-" + inp.dataset.key).textContent = inp.value + "/5";
      });
    });
    let result = null;
    const finish = (res) => { result = res; d.close(); };
    d.addEventListener("close", () => { d.remove(); resolve(result); });
    d.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "skip") return finish(null);
      const level = readinessLevel(vals);
      if (act === "next"){
        if (level === "low" && !isDeload){
          d.querySelector("#rd-step1").hidden = true;
          d.querySelector("#rd-step2").hidden = false;
          d.querySelector("#rd-step2 .rd-btn").focus();
          return;
        }
        return finish({ ...vals, level, lighten: null });
      }
      finish({ ...vals, level, lighten: act === "keep" ? null : act });
    });
    d.showModal();
    d.querySelector("button[data-act=next]").focus();
  });
}

// Applique l'allègement aux séries pas encore validées de la séance en cours (objet live de sport-live.js)
function readinessApply(liveState, mode){
  if (!liveState || !mode) return;
  liveState.exercises.forEach(exo => {
    if (mode === "sets"){
      const work = exo.loggedSets.filter(s => !s.isWarmup && !s.noRestBefore);
      if (work.length < 2) return;
      // la dernière série efficace pas encore faite (avec ses éventuels dropsets)
      for (let i = exo.loggedSets.length - 1; i >= 0; i--){
        const s = exo.loggedSets[i];
        if (s.isWarmup || s.completed) break;
        if (!s.noRestBefore){
          let j = i + 1;
          while (j < exo.loggedSets.length && exo.loggedSets[j].noRestBefore) j++;
          if (exo.loggedSets.slice(i, j).some(x => x.completed)) break;
          exo.loggedSets.splice(i, j - i);
          exo.loggedSets.forEach((x, k) => { x.set_number = k + 1; });
          exo.lightened = "sets";
          break;
        }
      }
    } else if (mode === "load" && !exo.cardio){
      exo.loggedSets.forEach(s => {
        if (s.completed || s.isWarmup || !(s.weight_kg > 0)) return;
        s.weight_kg = Math.max(0.5, Math.round(s.weight_kg * 0.9 * 2) / 2);
        exo.lightened = "load";
      });
    }
  });
  liveState.lightened = mode;
}

// ---------- Progression : historique de la forme ----------
async function renderReadinessHistory(containerId){
  const box = document.getElementById(containerId);
  if (!box) return;
  let rows = [];
  try {
    const { data } = await supabaseClient.from("readiness_logs")
      .select("logged_at, sleep, energy, soreness, lightened")
      .eq("user_id", currentUser.id).order("logged_at", { ascending: false }).limit(30);
    rows = data || [];
  } catch (e){}
  const card = box.closest(".card");
  if (!rows.length){
    box.innerHTML = `<div class="rd-empty">${t("Note ta forme au lancement d'une séance (page Sport) pour voir ton historique ici.")}</div>`;
    return;
  }
  const avg = k => (rows.reduce((t0, r) => t0 + r[k], 0) / rows.length).toFixed(1).replace(".", window.i18nLang === "en" ? "." : ",");
  const sub = card && card.querySelector("#readiness-sub");
  if (sub) sub.textContent = t("Moyenne sur tes {n} dernières séances", { n: rows.length });
  const bar = (v, inv) => `<span class="rd-bar ${inv ? "inv" : ""}"><i style="width:${v * 20}%"></i></span>`;
  const locale = window.i18nLang === "en" ? "en-GB" : "fr-FR";
  box.innerHTML = `
    <div class="rd-avg">
      ${READINESS_QUESTIONS.map(q => `<div><span>${q.icon} ${t(q.label)}</span><b>${avg(q.key)}/5</b></div>`).join("")}
    </div>
    <div class="rd-list">
      ${rows.slice(0, 10).map(r => {
        const lvl = readinessLevel(r);
        const date = new Date(r.logged_at).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
        return `<div class="rd-item">
          <div class="rd-item-top"><span>${escHtml(date)}</span><span class="rd-lvl ${lvl}">${t(readinessLevelText(lvl))}${r.lightened ? " · " + t(r.lightened === "sets" ? "1 série de moins" : "charges -10 %") : ""}</span></div>
          <div class="rd-bars">
            <span title="${escHtml(t("Sommeil"))}">😴 ${bar(r.sleep)}</span>
            <span title="${escHtml(t("Énergie"))}">⚡ ${bar(r.energy)}</span>
            <span title="${escHtml(t("Courbatures"))}">🦵 ${bar(r.soreness, true)}</span>
          </div>
        </div>`;
      }).join("")}
    </div>`;
}
