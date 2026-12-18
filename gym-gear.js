// ---------- Ma salle : matériel disponible (chantier 33) ----------
// Réglages → Séance → « 🏋️ Ma salle » : poids de la barre, disques disponibles, pas des haltères et des machines.
// Gardé sur l'appareil (clé localStorage calosport-gym). Tant que rien n'est enregistré, aucune charge n'est
// arrondie (comportement d'avant). Utilisé par sport-history.js (progression), deload.js (décharge) et
// sport-live.js (échauffement, disques à mettre). Le générateur de programme ne propose pas de charge.
// Valeurs en kg ; arrondi désactivé si l'utilisateur affiche les poids en livres.

const GYM_KEY = "calosport-gym";
const GYM_PLATES_ALL = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
const GYM_DEFAULT = { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], db: 2, machine: 5 };

// Réglages enregistrés (null si jamais enregistrés)
function gymSaved(){
  try {
    const v = JSON.parse(localStorage.getItem(GYM_KEY) || "null");
    if (!v || typeof v !== "object") return null;
    const num = (x, d) => { x = Number(x); return isFinite(x) && x > 0 && x <= 100 ? x : d; };
    const plates = (Array.isArray(v.plates) ? v.plates : []).map(Number).filter(p => GYM_PLATES_ALL.includes(p));
    return {
      bar: num(v.bar, GYM_DEFAULT.bar),
      plates: plates.length ? plates.sort((a, b) => b - a) : GYM_DEFAULT.plates.slice(),
      db: num(v.db, GYM_DEFAULT.db),
      machine: num(v.machine, GYM_DEFAULT.machine)
    };
  } catch (e){ return null; }
}
function gymSave(g){
  try { localStorage.setItem(GYM_KEY, JSON.stringify(g)); } catch (e){}
}
function gymClear(){
  try { localStorage.removeItem(GYM_KEY); } catch (e){}
}
// Matériel à utiliser pour l'affichage (réglages, ou valeurs par défaut)
function gymGear(){ return gymSaved() || { ...GYM_DEFAULT, plates: GYM_DEFAULT.plates.slice() }; }
// Vrai si les charges proposées doivent être arrondies au matériel
function gymActive(){
  return !!gymSaved() && (typeof weightUnitLabel !== "function" || weightUnitLabel() === "kg");
}

// Type de matériel d'un exercice : "barre" | "halteres" | "machine" | null (poids du corps, kettlebell, inconnu)
function gymKind(name){
  const key = (name || "").trim().toLowerCase();
  const lib = (typeof EXERCISE_LIBRARY !== "undefined" ? EXERCISE_LIBRARY : [])
    .find(e => (e.name || "").trim().toLowerCase() === key);
  const eq = ((lib && lib.equipment) || "").toLowerCase();
  if (lib && lib.muscle_group === "Cardio") return null;
  const fromText = s => {
    if (/halt[eè]re|dumbbell/.test(s)) return "halteres";
    if (/machine|poulie|c[aâ]ble|cable|presse|smith|guid[ée]/.test(s)) return "machine";
    if (/kettle|poids du corps|aucun|lest|élastique|elastique/.test(s)) return null;
    if (/barre|barbell/.test(s)) return "barre";
    return undefined;
  };
  const byEq = eq ? fromText(eq) : undefined;
  if (byEq !== undefined) return byEq;
  const byName = fromText(key);
  if (byName !== undefined) return byName;
  // Mouvements classiques à la barre sans le mot « barre » dans le nom
  if (/squat|soulev[ée] de terre|deadlift|d[ée]velopp[ée] (couch[ée]|militaire|inclin[ée])|bench|hip thrust|rowing|good morning/.test(key)) return "barre";
  return null;
}

// Charges possibles à la barre : barre + 2 × (somme de disques disponibles, en quantité illimitée), jusqu'à 400 kg
function gymBarLoads(g){
  const U = 4;                                   // quarts de kg : 1,25 kg = 5 unités, 0,5 kg = 2 unités
  const max = 200 * U;                           // 200 kg de chaque côté
  const ok = new Uint8Array(max + 1); ok[0] = 1;
  const units = g.plates.map(p => Math.round(p * U));
  for (let s = 1; s <= max; s++) for (const u of units) if (s >= u && ok[s - u]){ ok[s] = 1; break; }
  const out = [];
  for (let s = 0; s <= max; s++) if (ok[s]) out.push(g.bar + 2 * s / U);
  return out;
}
let gymLoadsCache = null;
function gymBarLoadsCached(g){
  const sig = JSON.stringify(g);
  if (!gymLoadsCache || gymLoadsCache.sig !== sig) gymLoadsCache = { sig, loads: gymBarLoads(g) };
  return gymLoadsCache.loads;
}

// Charges possibles autour de kg pour un type de matériel
function gymCandidates(kg, kind, g){
  if (kind === "barre") return gymBarLoadsCached(g);
  const step = kind === "halteres" ? g.db : g.machine;
  const out = [];
  const lo = Math.max(1, Math.floor(kg / step) - 3), hi = Math.ceil(kg / step) + 3;
  for (let i = lo; i <= hi; i++) out.push(Math.round(i * step * 100) / 100);
  return out;
}

// Charge arrondie au plus proche possible avec le matériel de la salle.
// mode "near" : la plus proche ; "up" : la plus proche au-dessus de ref ; "down" : la plus proche en dessous de ref.
// Sans réglage, exercice sans matériel connu, ou aucune charge possible : kg inchangé.
function gymRound(kg, name, mode = "near", ref = null){
  if (!(kg > 0) || !gymActive()) return kg;
  const kind = gymKind(name);
  if (!kind) return kg;
  const g = gymSaved();
  let c = gymCandidates(kg, kind, g);
  if (mode === "up" && ref != null) c = c.filter(x => x > ref + 0.01);
  if (mode === "down" && ref != null) c = c.filter(x => x < ref - 0.01);
  if (!c.length) return kg;
  let best = c[0];
  for (const x of c) if (Math.abs(x - kg) < Math.abs(best - kg) - 1e-9) best = x;   // à égalité : la plus légère
  return Math.round(best * 100) / 100;
}

// ---------- page Réglages ----------
function gymFmt(n){ return String(n).replace(".", ","); }

function renderGymSettings(){
  const box = document.getElementById("gym-settings");
  if (!box) return;
  const g = gymGear(), saved = !!gymSaved();
  const sel = (id, vals, cur, label) => `<select id="${id}" aria-label="${label}">${vals.map(v =>
    `<option value="${v}"${Math.abs(v - cur) < 0.001 ? " selected" : ""}>${gymFmt(v)} kg</option>`).join("")}</select>`;
  const bars = [...new Set([5, 7, 10, 15, 20, g.bar])].sort((a, b) => a - b);
  box.innerHTML = `
    <div class="gym-row"><span class="gym-lbl">Barre</span>${sel("gym-bar", bars, g.bar, t("Poids de la barre"))}</div>
    <div class="gym-lbl gym-lbl-block">Disques disponibles</div>
    <div class="gym-plates">${GYM_PLATES_ALL.map(p => `<label class="gym-plate"><input type="checkbox" value="${p}"${g.plates.includes(p) ? " checked" : ""}><span>${gymFmt(p)} kg</span></label>`).join("")}</div>
    <div class="gym-row"><span class="gym-lbl">Écart entre deux haltères</span>${sel("gym-db", [1, 2, 2.5, 5], g.db, t("Écart entre deux haltères"))}</div>
    <div class="gym-row"><span class="gym-lbl">Écart entre deux charges des machines</span>${sel("gym-machine", [1, 2, 2.5, 5, 10], g.machine, t("Écart entre deux charges des machines"))}</div>
    <div class="gym-actions">
      <button type="button" class="theme-pill active" aria-label="${t("Enregistrer le matériel")}" onclick="saveGymSettings()">Enregistrer</button>
      ${saved ? `<button type="button" class="theme-pill" aria-label="${t("Ne plus arrondir")}" onclick="resetGymSettings()">Ne plus arrondir</button>` : ""}
    </div>
    <div class="settings-row-sub gym-state">${saved
      ? (gymActive() ? "✓ Les charges proposées (progression, échauffement, décharge) sont arrondies à ton matériel." : "Arrondi disponible seulement avec les poids en kg.")
      : "Pas encore enregistré : les charges proposées ne sont pas arrondies."}</div>`;
}

function saveGymSettings(){
  const plates = [...document.querySelectorAll("#gym-settings .gym-plate input:checked")].map(i => Number(i.value));
  if (!plates.length){ appAlert(t("Coche au moins un disque.")); return; }
  gymSave({
    bar: Number(document.getElementById("gym-bar").value),
    plates,
    db: Number(document.getElementById("gym-db").value),
    machine: Number(document.getElementById("gym-machine").value)
  });
  renderGymSettings();
}

function resetGymSettings(){
  gymClear();
  renderGymSettings();
}
