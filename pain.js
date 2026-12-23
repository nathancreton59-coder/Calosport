// Douleurs et blessures (chantier 28, page Sport) : l'utilisateur signale une zone douloureuse avec une date de fin ;
// jusqu'à cette date, la zone est marquée sur la carte du corps et un avertissement s'affiche en séance sur les
// exercices qui la sollicitent, avec le bouton « 🔄 Remplacer » existant. Aucun conseil médical.
// Table `pain_reports` (schema_v51) : visible par son auteur seulement, effacée automatiquement après la date de fin.

// Zones proposées : nom affiché, groupes musculaires des exercices qui la sollicitent, repère sur la carte (face / dos)
const PAIN_ZONES = [
  { zone: "Nuque", groups: ["Épaules", "Dos"], side: "back", x: 60, y: 37 },
  { zone: "Épaule", groups: ["Épaules", "Pectoraux"], side: "front", x: 33, y: 50, both: true },
  { zone: "Coude", groups: ["Biceps", "Triceps", "Avant-bras"], side: "back", x: 30, y: 88, both: true },
  { zone: "Poignet", groups: ["Avant-bras", "Biceps", "Triceps"], side: "front", x: 23, y: 121, both: true },
  { zone: "Pectoraux", groups: ["Pectoraux"], side: "front", x: 50, y: 56, both: true },
  { zone: "Haut du dos", groups: ["Dos"], side: "back", x: 50, y: 70, both: true },
  { zone: "Bas du dos", groups: ["Dos", "Ischios", "Fessiers", "Jambes"], side: "back", x: 60, y: 108 },
  { zone: "Abdominaux", groups: ["Abdominaux"], side: "front", x: 60, y: 90 },
  { zone: "Hanche", groups: ["Fessiers", "Quadriceps", "Ischios", "Jambes"], side: "front", x: 43, y: 124, both: true },
  { zone: "Cuisse", groups: ["Quadriceps", "Ischios", "Jambes"], side: "front", x: 50, y: 155, both: true },
  { zone: "Genou", groups: ["Quadriceps", "Ischios", "Jambes", "Mollets"], side: "front", x: 50, y: 190, both: true },
  { zone: "Mollet", groups: ["Mollets", "Jambes"], side: "back", x: 49, y: 212, both: true },
  { zone: "Cheville", groups: ["Mollets", "Jambes", "Cardio"], side: "front", x: 49, y: 240, both: true },
];
const PAIN_LEVELS = { 1: "Légère", 2: "Moyenne", 3: "Forte" };
const PAIN_DURATIONS = [3, 7, 14, 30];

let PAIN_ACTIVE = [];      // douleurs en cours (date de fin non passée)
let painForm = { zone: "", intensity: 1, days: 7 };

function painT(s, v){ return typeof t === "function" ? t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => v[k]); }
function painToday(){ return typeof localISODate === "function" ? localISODate(new Date()) : new Date().toISOString().slice(0, 10); }
function painZoneOf(name){ return PAIN_ZONES.find(z => z.zone === name) || null; }

// Charge les douleurs en cours ; celles dont la date de fin est passée sont effacées (pas d'historique gardé)
async function painLoad(user){
  if (!user) return;
  try {
    const today = painToday();
    const { data, error } = await supabaseClient.from("pain_reports")
      .select("id, zone, intensity, start_date, end_date").eq("user_id", user.id).order("start_date");
    if (error) throw error;
    const rows = data || [];
    const old = rows.filter(r => r.end_date < today).map(r => r.id);
    if (old.length) supabaseClient.from("pain_reports").delete().in("id", old).then(() => {});
    PAIN_ACTIVE = rows.filter(r => r.end_date >= today);
  } catch (e){
    PAIN_ACTIVE = [];
  }
}

// Douleurs en cours qui concernent un groupe musculaire (« Jambes / Dos » compte pour les deux)
function painsForMuscle(muscle){
  if (!muscle || !PAIN_ACTIVE.length) return [];
  const parts = String(muscle).split("/").map(m => m.trim()).filter(Boolean);
  return PAIN_ACTIVE.filter(p => {
    const z = painZoneOf(p.zone);
    return z && z.groups.some(g => parts.includes(g));
  });
}

function painDaysLeft(p){
  const ms = new Date(p.end_date + "T12:00:00") - new Date(painToday() + "T12:00:00");
  return Math.max(0, Math.round(ms / 86400000));
}
function painLasting(p){
  // douleur signalée il y a plus de 14 jours, ou forte : renvoyer vers un professionnel
  const ms = new Date(painToday() + "T12:00:00") - new Date(p.start_date + "T12:00:00");
  return p.intensity >= 3 || ms / 86400000 >= 14;
}
const PAIN_PRO_MSG = "Douleur forte ou qui dure : demande l'avis d'un professionnel de santé (médecin, kiné). Calosport ne donne pas de conseil médical.";

// Repères rouges sur la carte du corps (appelé par bodyMapFigure)
function painMarkersSvg(side){
  return PAIN_ACTIVE.map(p => {
    const z = painZoneOf(p.zone);
    if (!z || z.side !== side) return "";
    const dot = x => `<circle class="bm-pain" cx="${x}" cy="${z.y}" r="${3 + p.intensity}"><title>${escHtml(painT(z.zone))}</title></circle>`;
    return dot(z.x) + (z.both && z.x !== 60 ? dot(120 - z.x) : "");
  }).join("");
}

// Bloc sous la carte du corps : douleurs en cours + bouton pour en signaler une
function painCardHtml(){
  const rows = PAIN_ACTIVE.map(p => {
    const left = painDaysLeft(p);
    const until = left === 0 ? painT("jusqu'à aujourd'hui") : painT(left > 1 ? "encore {n} jours" : "encore {n} jour", { n: left });
    return `<div class="pain-row">
      <span class="pain-ico" aria-hidden="true">🩹</span>
      <div class="pain-name">${escHtml(painT(p.zone))}<span class="recovery-ago">${escHtml(painT(PAIN_LEVELS[p.intensity] || ""))} · ${escHtml(until)}</span></div>
      <button type="button" class="pain-done" onclick="painRemove('${p.id}')">C'est passé</button>
    </div>`;
  }).join("");
  const pro = PAIN_ACTIVE.some(painLasting) ? `<p class="pain-pro">⚠️ ${PAIN_PRO_MSG}</p>` : "";
  return `<div class="pain-block">
    ${rows}${pro}
    <button type="button" class="pain-add-btn" onclick="openPainModal()">🩹 Signaler une douleur</button>
  </div>`;
}

// Avertissement en séance sur un exercice qui sollicite une zone douloureuse
function painWarnHtml(muscle, canReplace){
  const pains = painsForMuscle(muscle);
  if (!pains.length) return "";
  const zones = pains.map(p => painT(p.zone)).join(", ");
  return `<div class="pain-warn" role="note">
    🩹 ${escHtml(painT("Tu as signalé une douleur : {x}.", { x: zones }))} ${painT("Cet exercice sollicite cette zone : écoute ton corps, allège ou remplace-le. Arrête si ça fait mal.")}
    ${pains.some(painLasting) ? `<div class="pain-pro">${PAIN_PRO_MSG}</div>` : ""}
    ${canReplace ? `<button type="button" class="pain-replace" onclick="toggleReplacePanel()">🔄 Remplacer cet exercice</button>` : ""}
  </div>`;
}

// ---------- fenêtre « Signaler une douleur » ----------
function openPainModal(){
  painForm = { zone: "", intensity: 1, days: 7 };
  let ov = document.getElementById("pain-overlay");
  if (!ov){
    ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.id = "pain-overlay";
    ov.addEventListener("click", e => { if (e.target === ov) closePainModal(); });
    document.body.appendChild(ov);
  }
  renderPainModal();
  ov.classList.add("open");
}
function closePainModal(){
  const ov = document.getElementById("pain-overlay");
  if (ov) ov.classList.remove("open");
}
function renderPainModal(){
  const ov = document.getElementById("pain-overlay");
  if (!ov) return;
  const f = painForm;
  ov.innerHTML = `<div class="modal-sheet" style="max-width:480px;" role="dialog" aria-modal="true" aria-labelledby="pain-title">
    <div class="modal-title" id="pain-title">🩹 Signaler une douleur</div>
    <div class="pain-label">Où as-tu mal ?</div>
    <div class="pain-chips">${PAIN_ZONES.map(z => `<button type="button" class="pain-chip" aria-pressed="${f.zone === z.zone}" onclick="painPick('zone','${z.zone.replace(/'/g, "\\'")}')">${escHtml(painT(z.zone))}</button>`).join("")}</div>
    <div class="pain-label">Intensité</div>
    <div class="pain-chips">${[1, 2, 3].map(n => `<button type="button" class="pain-chip" aria-pressed="${f.intensity === n}" onclick="painPick('intensity',${n})">${escHtml(painT(PAIN_LEVELS[n]))}</button>`).join("")}</div>
    <div class="pain-label">Me prévenir pendant</div>
    <div class="pain-chips">${PAIN_DURATIONS.map(n => `<button type="button" class="pain-chip" aria-pressed="${f.days === n}" onclick="painPick('days',${n})">${escHtml(painT("{n} jours", { n }))}</button>`).join("")}</div>
    <p class="pain-note">Pendant ce temps, Calosport t'avertit sur les exercices qui sollicitent cette zone et te propose de les remplacer. Ce n'est pas un avis médical : si la douleur est forte, inhabituelle ou dure, consulte un professionnel de santé.</p>
    ${f.intensity === 3 ? `<p class="pain-pro">⚠️ ${PAIN_PRO_MSG}</p>` : ""}
    <div class="modal-actions">
      <button type="button" class="modal-btn cancel" onclick="closePainModal()">Annuler</button>
      <button type="button" class="modal-btn save" onclick="painSave()" ${f.zone ? "" : "disabled"}>Enregistrer</button>
    </div>
  </div>`;
}
function painPick(key, val){
  painForm[key] = val;
  renderPainModal();
}

async function painSave(){
  if (!painForm.zone || !painZoneOf(painForm.zone)) return;
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;
  const start = painToday();
  const end = new Date(start + "T12:00:00");
  end.setDate(end.getDate() + painForm.days - 1);
  const row = {
    id: crypto.randomUUID(), user_id: session.user.id, zone: painForm.zone, intensity: painForm.intensity,
    start_date: start, end_date: localISODate(end),
  };
  const { error } = await supabaseClient.from("pain_reports").insert(row);
  if (error){ appAlert("Impossible d'enregistrer la douleur : " + error.message); return; }
  PAIN_ACTIVE.push(row);
  closePainModal();
  painRefresh();
}

async function painRemove(id){
  const { error } = await supabaseClient.from("pain_reports").delete().eq("id", id);
  if (error){ appAlert("Impossible de retirer la douleur : " + error.message); return; }
  PAIN_ACTIVE = PAIN_ACTIVE.filter(p => p.id !== id);
  painRefresh();
}

// Redessine la carte du corps et la séance en cours
async function painRefresh(){
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session && typeof renderRecovery === "function") renderRecovery(session.user);
  if (typeof ftRefresh === "function") ftRefresh(); // tests de forme : zone douloureuse = pas proposé
  if (typeof live !== "undefined" && live && live.exercises && typeof renderLiveBody === "function"
      && document.getElementById("live-overlay")?.classList.contains("open")) renderLiveBody();
}
