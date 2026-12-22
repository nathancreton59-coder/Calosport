// Zones de course (chantier 63, page Sport) : allures conseillées à partir d'un temps de référence
// (3 km, 5 km, 10 km ou semi-marathon), temps estimés sur les autres distances et exemples de séances.
//
// Calculs (tout se fait sur l'appareil) :
// 1. Temps équivalent sur une autre distance, formule de Riegel (1981) : T2 = T1 × (D2 / D1)^1,06.
//    Valable pour des efforts d'environ 3 min 30 à 3 h 50 : au-delà (marathon), l'estimation est souvent optimiste.
// 2. Vitesse maximale aérobie (VMA) = vitesse tenable environ 6 minutes, déduite de la même formule :
//    distance en 6 min = D1 × (360 / T1)^(1 / 1,06), puis VMA (km/h) = 10 × cette distance.
// 3. Zones en pourcentage de la VMA, repères habituels de l'entraînement en course à pied :
//    footing facile 65-75 %, endurance soutenue 75-83 %, seuil 83-90 %, fractionné 92-100 %, sprint 105-120 %.
//
// Temps de référence gardé en localStorage `calosport-run-zones-<id>` = { d (km), sec } : rien n'est envoyé,
// effacé à la déconnexion (PRIVATE_KEYS d'offline.js). Pas de migration.

const RZ_EXP = 1.06;
const RZ_HALF = 21.0975;
// min : un peu sous les records du monde ; max : 10 min/km (6 km/h), en dessous c'est de la marche
const RZ_DISTANCES = [
  { km: 3, label: "3 km", min: 435 },
  { km: 5, label: "5 km", min: 750 },
  { km: 10, label: "10 km", min: 1560 },
  { km: RZ_HALF, label: "Semi-marathon", min: 3360 },
];
const RZ_MAX_PACE = 600; // secondes par km
const RZ_TARGETS = [
  { km: 5, label: "5 km" }, { km: 10, label: "10 km" }, { km: RZ_HALF, label: "Semi-marathon" }, { km: 42.195, label: "Marathon" },
];
const RZ_ZONES = [
  { id: "easy", lo: 0.65, hi: 0.75, name: "Footing facile", text: "Tu peux parler sans être essoufflé : l'essentiel de tes sorties." },
  { id: "steady", lo: 0.75, hi: 0.83, name: "Endurance soutenue", text: "Tu parles par phrases courtes : sorties longues, allure proche du marathon." },
  { id: "threshold", lo: 0.83, hi: 0.90, name: "Seuil", text: "Effort soutenu mais régulier, quelques mots seulement : blocs de 5 à 15 min." },
  { id: "interval", lo: 0.92, hi: 1.00, name: "Fractionné", text: "Effort dur : répétitions de 1 à 4 min avec récupération." },
  { id: "sprint", lo: 1.05, hi: 1.20, name: "Sprint", text: "Très vite et très court : 10 à 30 s, bien échauffé, longue récupération." },
];
// work / rest en secondes ; sans rounds : pas de chrono d'intervalles
const RZ_SESSIONS = [
  { id: "footing", zone: "easy", name: "Footing", text: "30 à 45 min d'une traite, sans forcer." },
  { id: "seuil", zone: "threshold", name: "Seuil", work: 480, rest: 120, rounds: 3, text: "3 × 8 min, 2 min de footing très lent entre chaque." },
  { id: "fractionne", zone: "interval", name: "Fractionné", work: 180, rest: 120, rounds: 6, text: "6 × 3 min, 2 min de footing très lent entre chaque." },
  { id: "sprints", zone: "sprint", name: "Sprints", work: 20, rest: 100, rounds: 8, text: "8 × 20 s vite, 1 min 40 de marche entre chaque." },
];
const RZ_RUN_NAME = /\b(course a pied|course|courir|footing|jogging|running|run|tapis de course|treadmill)\b/;
const RZ_NOT_RUN = /\b(velo|cyclisme|cycling|bike|rameur|rowing|natation|ski)\b/;
const RZ_SUGGEST_DAYS = 180; // séances prises en compte pour la proposition
const RZ_NEAR = 0.1;         // distance « proche » : ± 10 %

let rzUser = null;
let rzOpen = false;
let rzSuggestion = null;  // { d, sec, km, runSec, date }
let rzToken = 0;

// ---------- calculs ----------
function rzEquivalent(d1, t1, d2){ return t1 * Math.pow(d2 / d1, RZ_EXP); }
function rzVma(d, sec){ return 10 * d * Math.pow(360 / sec, 1 / RZ_EXP); } // km/h
function rzZone(id){ return RZ_ZONES.find(z => z.id === id); }
// Allures d'une zone, en secondes par km (slow = la plus lente)
function rzPaces(vma, zone){ return { slow: 3600 / (vma * zone.lo), fast: 3600 / (vma * zone.hi) }; }
function rzDistance(km){ return RZ_DISTANCES.find(x => Math.abs(x.km - km) < 0.001) || null; }
// "" si le temps est utilisable, sinon le message à afficher
function rzCheck(km, sec){
  const dist = rzDistance(km);
  if (!dist || !(sec > 0)) return t("Indique ton temps.");
  if (sec < dist.min) return t("Ce temps est plus rapide que le record du monde : vérifie la distance et le temps.");
  if (sec > km * RZ_MAX_PACE) return t("Au-delà de {x} sur cette distance, l'estimation n'est plus fiable. Alterne marche et course, puis refais un temps plus tard.", { x: rzTime(km * RZ_MAX_PACE) });
  return "";
}

// ---------- affichage des valeurs ----------
function rzTime(sec){
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = String(sec % 60).padStart(2, "0");
  return h ? h + ":" + String(m).padStart(2, "0") + ":" + s : m + ":" + s;
}
function rzNum(v, digits){
  return v.toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}
function rzPace(secPerKm){ return rzTime(secPerKm / kmToDisplayDistance(1)); } // dans l'unité choisie, sans l'unité
function rzPaceRange(p){ return rzPace(p.slow) + " – " + rzPace(p.fast) + " /" + distanceUnitLabel(); }
function rzSpeedRange(vma, z){
  const f = k => rzNum(kmToDisplayDistance(vma * k), 1);
  return f(z.lo) + " – " + f(z.hi) + " " + (distanceUnitLabel() === "mi" ? "mph" : "km/h");
}
// Distance parcourue pendant une répétition : « 610 m » ou « 1,5 km » (en miles : « 0.38 mi »)
function rzRepDistance(vma, z, sec){
  const km = vma * (z.lo + z.hi) / 2 * sec / 3600;
  if (distanceUnitLabel() === "mi") return rzNum(kmToDisplayDistance(km), 2) + " mi";
  return km < 1 ? Math.round(km * 100) * 10 + " m" : rzNum(km, 1) + " km";
}

// ---------- temps gardé sur l'appareil ----------
function rzKey(){ return "calosport-run-zones-" + (rzUser ? rzUser.id : ""); }
function rzSaved(){
  try {
    const r = JSON.parse(localStorage.getItem(rzKey()) || "null");
    return r && typeof r.sec === "number" && rzCheck(r.d, r.sec) === "" ? { d: r.d, sec: r.sec } : null;
  } catch (e){ return null; }
}

// ---------- proposition depuis les séances de cardio déjà notées ----------
// Meilleure course (VMA estimée la plus haute) des 6 derniers mois sur une distance proche d'une distance de référence
function rzBestRun(rows, now){
  let best = null;
  (rows || []).forEach(r => {
    const ex = r.exercises, w = ex && ex.workouts;
    const km = Number(r.distance_km), sec = Number(r.duration_sec);
    if (!w || !(km > 0) || !(sec > 0) ) return;
    const name = normalizeExoName(ex.name);
    if (!RZ_RUN_NAME.test(name) || RZ_NOT_RUN.test(name)) return;
    const date = new Date(w.scheduled_at || w.created_at);
    if (!(now - date <= RZ_SUGGEST_DAYS * 86400000)) return;
    const near = RZ_DISTANCES.find(x => Math.abs(km / x.km - 1) <= RZ_NEAR);
    if (!near) return;
    const eq = Math.round(rzEquivalent(km, sec, near.km));
    if (rzCheck(near.km, eq) !== "") return;
    const vma = rzVma(near.km, eq);
    if (!best || vma > best.vma) best = { d: near.km, sec: eq, km, runSec: sec, date, vma };
  });
  return best;
}
// Lu seulement quand la carte est ouverte : aucun chargement en plus pour qui ne court pas
async function rzLoadSuggestion(){
  const token = ++rzToken, rows = [];
  try {
    for (let from = 0; ; from += 1000){
      const { data, error } = await supabaseClient.from("workout_sets")
        .select("id, distance_km, duration_sec, exercises!inner(name, workouts!inner(id, user_id, scheduled_at, created_at))")
        .eq("exercises.workouts.user_id", rzUser.id)
        .eq("completed", true).eq("is_warmup", false)
        .gt("distance_km", 0).gt("duration_sec", 0)
        .order("id").range(from, from + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
  } catch (e){ return; } // hors ligne sans copie : pas de proposition, la saisie à la main marche
  if (token !== rzToken) return;
  rzSuggestion = rzBestRun(rows, Date.now());
  rzRenderSuggestion();
}
function rzRenderSuggestion(){
  const box = document.getElementById("rz-suggest");
  if (!box) return;
  const s = rzSuggestion, saved = rzSaved();
  if (!s || (saved && saved.d === s.d && saved.sec === s.sec)){ box.innerHTML = ""; return; }
  const run = t("Ta course du {x} : {y} en {z}.", {
    x: s.date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }),
    y: rzNum(kmToDisplayDistance(s.km), 2) + " " + distanceUnitLabel(), z: rzTime(s.runSec),
  });
  box.innerHTML = `<div class="rz-suggest">
    <div>${escHtml(run)}</div>
    <button type="button" class="rz-btn" onclick="rzUseSuggestion()">${escHtml(t("Utiliser {x} sur {y}", { x: rzTime(s.sec), y: t(rzDistance(s.d).label) }))}</button>
  </div>`;
}
function rzUseSuggestion(){
  if (rzSuggestion) rzSave(rzSuggestion.d, rzSuggestion.sec);
}

// ---------- carte ----------
function runZonesLoad(user){
  if (!user) return;
  const same = rzUser && rzUser.id === user.id;
  rzUser = user;
  // Page rechargée après une séance : on ne touche pas à une saisie en cours, on relit juste la proposition
  if (same && document.getElementById("rz-toggle")){ if (rzOpen) rzLoadSuggestion(); return; }
  const box = document.getElementById("run-zones-card");
  if (!box) return;
  box.innerHTML = `<button type="button" class="programs-btn" id="rz-toggle" aria-expanded="false" aria-controls="rz-body" onclick="rzToggle()">
      <div>🏃 ${escHtml(t("Zones de course"))}<small id="rz-sub"></small></div>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <div class="rz-body" id="rz-body" hidden></div>`;
  rzRenderSub();
}
function rzRenderSub(){
  const r = rzSaved();
  document.getElementById("rz-sub").textContent = r
    ? t("Tes allures d'après {x} sur {y}", { x: rzTime(r.sec), y: t(rzDistance(r.d).label) })
    : t("Tes allures conseillées à partir d'un temps sur 5 km");
}
function rzToggle(){
  rzOpen = !rzOpen;
  const body = document.getElementById("rz-body");
  document.getElementById("rz-toggle").setAttribute("aria-expanded", String(rzOpen));
  body.hidden = !rzOpen;
  if (!rzOpen) return;
  rzRenderBody();
  rzLoadSuggestion();
}
function rzRenderBody(){
  const r = rzSaved(), d = r ? r.d : 5;
  const h = r ? Math.floor(r.sec / 3600) : 0, m = r ? Math.floor(r.sec % 3600 / 60) : "", s = r ? r.sec % 60 : "";
  const num = (id, label, val, max) => `<label class="rz-time"><input type="text" inputmode="numeric" maxlength="3" id="rz-${id}" value="${val}" placeholder="0" aria-label="${escHtml(t(max))}"><span>${label}</span></label>`;
  document.getElementById("rz-body").innerHTML = `
    <form class="rz-form" onsubmit="rzSubmit(event)" novalidate>
      <p class="rz-text">${escHtml(t("Entre un temps récent, couru à fond ou presque."))}</p>
      <div class="rz-row">
        <select id="rz-dist" aria-label="${escHtml(t("Distance courue"))}">${RZ_DISTANCES.map(x => `<option value="${x.km}"${x.km === d ? " selected" : ""}>${escHtml(t(x.label))}</option>`).join("")}</select>
        <div class="rz-times">${num("h", "h", h || "", "Heures")}${num("m", "min", m, "Minutes")}${num("s", "s", s, "Secondes")}</div>
      </div>
      <div class="rz-msg" id="rz-msg" role="alert"></div>
      <div class="rz-actions">
        <button type="submit" class="rz-btn rz-main">${escHtml(t("Calculer mes allures"))}</button>
        ${r ? `<button type="button" class="rz-btn" onclick="rzClear()">${escHtml(t("Effacer mon temps"))}</button>` : ""}
      </div>
    </form>
    <div id="rz-suggest"></div>
    <div id="rz-result">${r ? rzResultHtml(r) : ""}</div>`;
  rzRenderSuggestion();
}
function rzResultHtml(r){
  const vma = rzVma(r.d, r.sec);
  const zones = RZ_ZONES.map(z => `<div class="rz-zone" data-zone="${z.id}">
      <div class="rz-zone-head"><b>${escHtml(t(z.name))}</b><span class="rz-pace">${escHtml(rzPaceRange(rzPaces(vma, z)))}</span></div>
      <div class="rz-zone-sub"><span>${escHtml(t(z.text))}</span><span class="rz-speed">${escHtml(rzSpeedRange(vma, z))}</span></div>
    </div>`).join("");
  const times = RZ_TARGETS.map(x => {
    const sec = rzEquivalent(r.d, r.sec, x.km);
    return `<div class="rz-est" data-km="${x.km}"><span>${escHtml(t(x.label))}</span><b>${rzTime(sec)}</b><small>${rzPace(sec / x.km)} /${distanceUnitLabel()}</small></div>`;
  }).join("");
  const sessions = RZ_SESSIONS.map(s => {
    const z = rzZone(s.zone);
    const rep = s.work >= 60 ? " " + t("Environ {x} à chaque fois.", { x: rzRepDistance(vma, z, s.work) }) : "";
    return `<div class="rz-session" data-session="${s.id}">
      <div class="rz-zone-head"><b>${escHtml(t(s.name))}</b><span class="rz-pace">${escHtml(rzPaceRange(rzPaces(vma, z)))}</span></div>
      <div class="rz-text">${escHtml(t(s.text) + rep)}</div>
      ${s.rounds ? `<button type="button" class="rz-btn" onclick="rzOpenTimer('${s.id}')">⏱ ${escHtml(t("Ouvrir dans le chrono"))}</button>` : ""}
    </div>`;
  }).join("");
  return `<h3 class="rz-h">${escHtml(t("Tes allures"))}</h3>${zones}
    <h3 class="rz-h">${escHtml(t("Temps estimés"))}</h3><div class="rz-ests">${times}</div>
    <p class="rz-text">${escHtml(t("Le marathon est souvent plus lent que cette estimation sans beaucoup de sorties longues."))}</p>
    <h3 class="rz-h">${escHtml(t("Exemples de séances"))}</h3>${sessions}
    <p class="rz-text">${escHtml(t("Avant une séance rapide : 10 à 15 min de footing facile. Après : 5 à 10 min tranquilles."))}</p>
    <p class="rz-text">${escHtml(t("Ces allures sont des estimations calculées à partir d'un seul temps : adapte-les à tes sensations, à la chaleur et au relief. Si le footing facile te paraît trop lent pour courir, alterne marche et course. Arrête-toi en cas de douleur."))}</p>`;
}

function rzSubmit(e){
  e.preventDefault();
  const val = id => { const v = document.getElementById("rz-" + id).value.trim(); return v === "" ? 0 : /^\d+$/.test(v) ? Number(v) : NaN; };
  const h = val("h"), m = val("m"), s = val("s"), d = Number(document.getElementById("rz-dist").value);
  const msg = isNaN(h + m + s) || s > 59 || (h > 0 && m > 59)
    ? t("Vérifie le temps : minutes et secondes entre 0 et 59.") : rzCheck(d, h * 3600 + m * 60 + s);
  document.getElementById("rz-msg").textContent = msg;
  if (!msg) rzSave(d, h * 3600 + m * 60 + s);
}
function rzSave(d, sec){
  try { localStorage.setItem(rzKey(), JSON.stringify({ d, sec })); }
  catch (e){ document.getElementById("rz-msg").textContent = t("Ton temps n'a pas pu être gardé sur cet appareil."); return; }
  rzRenderSub();
  rzRenderBody();
}
function rzClear(){
  try { localStorage.removeItem(rzKey()); } catch (e){}
  rzRenderSub();
  rzRenderBody();
}

// Séance d'exemple dans le chrono d'intervalles (interval-timer.js), avec l'allure à tenir rappelée en haut
function rzOpenTimer(id){
  const s = RZ_SESSIONS.find(x => x.id === id), r = rzSaved();
  if (!s || !s.rounds || !r) return;
  openIntervalTimer();
  Object.assign(it, { mode: "perso", work: s.work, rest: s.rest, rounds: s.rounds,
    exoName: t(s.name) + " · " + rzPaceRange(rzPaces(rzVma(r.d, r.sec), rzZone(s.zone))) });
  itRenderSetup();
}
