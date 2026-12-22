// Coach vocal pendant la séance (chantier 27).
// La voix du téléphone (speechSynthesis, tout se passe sur l'appareil, rien n'est envoyé) annonce
// l'exercice et la série (« Série 3, 80 kilos, 8 répétitions »), « 10 secondes » et « C'est reparti »
// en fin de repos. Coupé par défaut : Réglages → Séance (clé localStorage calosport-voice-coach = "1").
// Appelé par sport-live.js : voiceUnlock() (au toucher « valider »), voiceRestTick(secondes restantes),
// voiceAnnounce(exo, indexSérie) à l'affichage d'une série à faire. Chargé aussi par settings.html (essai).

const VOICE_KEY = "calosport-voice-coach";
let voiceLastKey = null;   // dernière série annoncée (pas de répétition quand la page se redessine)
let voiceResume = false;   // le repos vient de finir : « C'est reparti » devant la prochaine annonce

function voiceSupported(){ return "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function"; }
function voiceEnabled(){
  try { return voiceSupported() && localStorage.getItem(VOICE_KEY) === "1"; } catch (e) { return false; }
}
function voiceSetEnabled(on){
  try { localStorage.setItem(VOICE_KEY, on ? "1" : "0"); } catch (e) {}
  if (!on && voiceSupported()) speechSynthesis.cancel();
}
function voiceIsEn(){ return window.i18nLang === "en"; }

function voicePick(){
  const want = voiceIsEn() ? "en" : "fr";
  const voices = speechSynthesis.getVoices() || [];
  return voices.find(v => v.lang && v.lang.toLowerCase().startsWith(want) && v.localService)
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith(want)) || null;
}

function voiceSay(text, interrupt){
  if (!voiceSupported() || !text) return;
  if (typeof tempoRunning === "function" && tempoRunning()) return; // métronome en marche (tempo.js) : pas les deux à la fois
  try {
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voiceIsEn() ? "en-US" : "fr-FR";
    const v = voicePick();
    if (v) u.voice = v;
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch (e) {}
}

// iPhone : la voix doit être « débloquée » par un toucher de l'utilisateur
let voiceUnlocked = false;
function voiceUnlock(){
  if (voiceUnlocked || !voiceEnabled()) return;
  voiceUnlocked = true;
  try { const u = new SpeechSynthesisUtterance(""); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
}

// Nombre lu à voix haute : 82.5 → « 82,5 » en français
function voiceNum(n){
  const r = Math.round(n * 10) / 10;
  const s = String(r);
  return voiceIsEn() ? s : s.replace(".", ",");
}

// Texte d'une série : « Série 3, 80 kilos, 8 répétitions » (valeurs lues dans les champs, déjà pré-remplis)
function voiceSetText(exo, setIdx, w, reps, min, km){
  const en = voiceIsEn();
  const s = exo.loggedSets[setIdx];
  const num = s.set_number ?? setIdx + 1;
  const parts = [s.isWarmup ? (en ? `Warm-up set ${num}` : `Échauffement ${num}`) : (en ? `Set ${num}` : `Série ${num}`)];
  if (exo.cardio){
    if (min > 0) parts.push(`${voiceNum(min)} minutes`);
    if (km > 0) parts.push(`${voiceNum(km)} ${en ? "kilometers" : "kilomètres"}`);
  } else {
    const lb = window.userUnits && window.userUnits.weight === "lb";
    if (w > 0) parts.push(`${voiceNum(w)} ${lb ? (en ? "pounds" : "livres") : "kilos"}`);
    if (reps > 0) parts.push(`${reps} ${en ? (reps > 1 ? "reps" : "rep") : (reps > 1 ? "répétitions" : "répétition")}`);
  }
  return parts.join(", ");
}

function voiceAnnounce(exo, setIdx){
  if (!voiceEnabled() || !exo || setIdx == null || setIdx < 0 || !exo.loggedSets[setIdx]) return;
  const L = typeof live !== "undefined" && live ? live : null;
  const key = `${L && L.workout ? L.workout.id : ""}:${L ? L.currentExoIndex : ""}:${exo.name}:${setIdx}`;
  if (key === voiceLastKey) return;
  voiceLastKey = key;
  if (document.hidden){ voiceResume = false; return; } // écran éteint : rien en retard au retour
  const row = document.getElementById("set-row-" + setIdx);
  const val = sel => { const el = row && row.querySelector(sel); return el ? parseFloat(String(el.value).replace(",", ".")) || 0 : 0; };
  const name = voiceIsEn() && typeof nameEn === "function" ? nameEn(exo.name) : exo.name;
  // Nom de l'exercice seulement à sa première série (ou après un changement d'exercice)
  const first = !exo.loggedSets.some(s => s.completed);
  const changed = voiceNameChanged(name);
  const txt = voiceSetText(exo, setIdx, val(".set-weight"), Math.round(val(".set-reps")), val(".set-dur"), val(".set-dist"));
  const start = voiceResume ? (voiceIsEn() ? "Let's go. " : "C'est reparti. ") : "";
  voiceResume = false;
  voiceSay(start + (first || changed ? name + ". " : "") + txt, true);
}
let voiceLastName = null;
function voiceNameChanged(name){
  const changed = name !== voiceLastName;
  voiceLastName = name;
  return changed;
}

// Appelé à chaque seconde du repos
function voiceRestTick(left){
  if (!voiceEnabled() || typeof live === "undefined" || !live) return;
  if (left === 10 && live.restTotal > 12 && !document.hidden) voiceSay(voiceIsEn() ? "10 seconds" : "10 secondes", true);
  if (left === 0) voiceResume = true;
}

// Exemple joué depuis Réglages → Séance
function voiceDemo(){
  const en = voiceIsEn();
  voiceSay(en ? "Bench press. Set 3, 80 kilos, 8 reps" : "Développé couché. Série 3, 80 kilos, 8 répétitions", true);
}

// Certaines voix se chargent après coup
if (voiceSupported() && speechSynthesis.addEventListener) speechSynthesis.addEventListener("voiceschanged", () => {});
