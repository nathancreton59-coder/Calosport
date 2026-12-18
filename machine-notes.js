// Réglages des machines (chantier 37, page Sport) : une courte note par exercice (« siège cran 4 »),
// affichée à chaque fois dans la séance en cours, sous le nom de l'exercice ; ✏️ pour la changer, vide = effacée.
// Table `machine_notes` (schema_v57, visible par son auteur seulement) + copie `localStorage`
// `calosport-machine-notes-<id>` pour l'afficher sans réseau. Écritures possibles hors ligne (QUEUE_TABLES d'offline.js).

let MACHINE_NOTES = {};    // nom normalisé → { id, name, note, updated_at }
let machineNotesUser = null;
const MACHINE_NOTE_MAX = 80;

function machineKey(name){
  return typeof normalizeExoName === "function" ? normalizeExoName(name)
    : String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function machineCacheKey(){ return "calosport-machine-notes-" + (machineNotesUser ? machineNotesUser.id : ""); }
function machineSaveCache(){
  try { localStorage.setItem(machineCacheKey(), JSON.stringify(MACHINE_NOTES)); } catch (e){}
}
function machineNewId(){
  if (crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
}

// Chargement : la copie locale d'abord (affichage immédiat, hors ligne), puis la base
async function machineNotesLoad(user){
  if (!user) return;
  machineNotesUser = user;
  try { MACHINE_NOTES = JSON.parse(localStorage.getItem(machineCacheKey()) || "{}") || {}; } catch (e){ MACHINE_NOTES = {}; }
  try {
    const { data, error } = await supabaseClient.from("machine_notes")
      .select("id, exercise_key, exercise_name, note, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false });
    if (error) throw error;
    const next = {}, dupes = [];
    (data || []).forEach(r => {
      if (next[r.exercise_key]) dupes.push(r.id);   // plus ancienne : doublon (deux appareils)
      else next[r.exercise_key] = { id: r.id, name: r.exercise_name, note: r.note, updated_at: r.updated_at };
    });
    if (dupes.length) supabaseClient.from("machine_notes").delete().in("id", dupes).then(() => {});
    MACHINE_NOTES = next;
    machineSaveCache();
  } catch (e){ /* hors ligne : on garde la copie locale */ }
}

function machineNoteOf(name){
  const n = MACHINE_NOTES[machineKey(name)];
  return n && n.note ? n.note : "";
}

// Bloc affiché dans la séance en cours (appelé par renderLiveBody de sport-live.js)
function machineNoteHtml(exo){
  if (!exo || !exo.name) return "";
  const note = machineNoteOf(exo.name);
  if (note){
    return `<div class="machine-note">
      <span class="mn-icon" aria-hidden="true">🔧</span>
      <span class="mn-text"><span class="mn-label">Réglage</span> <span class="mn-value notranslate" translate="no">${escHtml(note)}</span></span>
      <button type="button" class="mn-edit" onclick="editMachineNote()" aria-label="Modifier le réglage">✏️</button>
    </div>`;
  }
  return `<button type="button" class="machine-note-add" onclick="editMachineNote()">🔧 Noter le réglage de la machine</button>`;
}

// Fenêtre de saisie (appPrompt) pour l'exercice affiché en séance
async function editMachineNote(){
  if (typeof live === "undefined" || !live.exercises) return;
  const exo = live.exercises[live.currentExoIndex];
  if (!exo) return;
  const current = machineNoteOf(exo.name);
  const msg = (typeof t === "function" ? t("Réglage pour {x} (ex. : siège cran 4, dossier 2). Laisse vide pour l'effacer.", { x: exo.name })
    : `Réglage pour ${exo.name} (ex. : siège cran 4, dossier 2). Laisse vide pour l'effacer.`);
  const value = await appPrompt(msg, current);
  if (value === null || value === undefined) return;            // Annuler
  const ok = await saveMachineNote(exo.name, value);
  if (!ok) appAlert("Le réglage n'a pas pu être enregistré. Réessaie.");
  if (typeof renderLiveBody === "function" && live.phase !== "summary") renderLiveBody();
}

// Enregistre (ou efface si vide) la note d'un exercice ; renvoie true si c'est bon
async function saveMachineNote(name, value){
  if (!machineNotesUser) return false;
  const key = machineKey(name);
  if (!key) return false;
  const note = String(value || "").replace(/\s+/g, " ").trim().slice(0, MACHINE_NOTE_MAX);
  const existing = MACHINE_NOTES[key];
  const now = new Date().toISOString();
  try {
    if (!note){
      if (!existing) return true;
      const { error } = await supabaseClient.from("machine_notes").delete().eq("id", existing.id);
      if (error) throw error;
      delete MACHINE_NOTES[key];
    } else if (existing){
      if (existing.note === note) return true;
      const { error } = await supabaseClient.from("machine_notes").update({ note, exercise_name: String(name).slice(0, 120), updated_at: now }).eq("id", existing.id);
      if (error) throw error;
      MACHINE_NOTES[key] = { ...existing, note, updated_at: now };
    } else {
      const id = machineNewId();
      const { error } = await supabaseClient.from("machine_notes").insert({
        id, user_id: machineNotesUser.id, exercise_key: key.slice(0, 120), exercise_name: String(name).slice(0, 120), note, updated_at: now,
      });
      if (error) throw error;
      MACHINE_NOTES[key] = { id, name, note, updated_at: now };
    }
    machineSaveCache();
    return true;
  } catch (e){
    return false;
  }
}
