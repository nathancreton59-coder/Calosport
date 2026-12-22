// Calosport — page Sport : « Tempo des répétitions » (chantier 62), pendant la séance en cours.
// Un métronome facultatif, en plein écran, donne le rythme d'une série : descendre, tenir en bas, monter,
// tenir en haut (en secondes entières). Un son et une vibration différents par étape, un cercle qui
// rétrécit / grandit et un compteur de répétitions. Il ne valide jamais la série : à la fin il propose le
// nombre de répétitions comptées, à recopier dans la case « reps » de la série en cours.
// Rythme : chaque bip est placé sur l'horloge audio à partir d'une seule heure de départ (jamais d'addition
// de minuteries) → pas de dérive, même si la page ralentit. Son coupé ou bloqué : horloge de la page.
// Appli en arrière-plan ou son interrompu (appel) : pause, puis on reprend au début de la répétition.
// Réglage par exercice gardé sur l'appareil : `localStorage` `calosport-tempo-<id>`
// = { nom normalisé: { down, low, up, high, first, stop, at } }. Rien d'envoyé, pas de migration.
// Appelé par sport-live.js : tempoButtonHtml(exo) et tempoSync() ; voice-coach.js se tait si tempoRunning().

const TEMPO_PRESETS = [
  ["controle", "Contrôlé", { down: 3, low: 1, up: 1, high: 0 }, "Tu freines bien la descente, puis tu montes normalement."],
  ["lent", "Lent", { down: 4, low: 1, up: 3, high: 0 }, "Tout est lent : prends plus léger que d'habitude."],
  ["explosif", "Explosif", { down: 2, low: 0, up: 1, high: 0 }, "Descends sans te presser, puis monte le plus vite possible en gardant le contrôle."],
];
const TEMPO_FIELDS = [["down", "Descendre", 1], ["low", "Tenir en bas", 0], ["up", "Monter", 1], ["high", "Tenir en haut", 0]];
const TEMPO_MAX_S = 10, TEMPO_MAX_REPS = 100, TEMPO_KEEP = 150;
const TEMPO_PREP = 5, TEMPO_PREP_RESUME = 3;  // secondes pour se mettre en place
const TEMPO_AHEAD = 0.6;                       // bips préparés à l'avance (secondes)
let tempo = null;

// ---------- réglage par exercice ----------
const tempoKey = () => "calosport-tempo-" + ((live && live.workout && live.workout.user_id) || "");
function tempoReadAll(){
  try { const v = JSON.parse(localStorage.getItem(tempoKey()) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e){ return {}; }
}
function tempoSaved(name){
  const all = tempoReadAll(), k = normalizeExoName(name);
  const v = Object.prototype.hasOwnProperty.call(all, k) ? all[k] : null;
  if (!v || !TEMPO_FIELDS.every(([f, , min]) => Number.isInteger(v[f]) && v[f] >= min && v[f] <= TEMPO_MAX_S)) return null;
  return { down: v.down, low: v.low, up: v.up, high: v.high, first: v.first === "up" ? "up" : "down", stop: v.stop !== false };
}
function tempoSave(name, cfg){ // cfg null : effacer
  const all = tempoReadAll(), k = normalizeExoName(name);
  if (!k) return;
  delete all[k];
  if (cfg) all[k] = { ...cfg, at: Date.now() };
  const keep = Object.entries(all).sort((a, b) => ((b[1] && b[1].at) || 0) - ((a[1] && a[1].at) || 0)).slice(0, TEMPO_KEEP);
  try {
    if (keep.length) localStorage.setItem(tempoKey(), JSON.stringify(Object.fromEntries(keep)));
    else localStorage.removeItem(tempoKey());
  } catch (e){}
}

// La répétition commence-t-elle en montant (tirage, curl, soulevé…) ou en descendant (squat, développé couché…) ?
function tempoFirstGuess(exo){
  const n = normalizeExoName(exo.name);
  if (/roumain|jambes tendues|romanian|stiff/.test(n)) return "down";
  if (/tirage|rowing|traction|curl|extension|elevation|oiseau|shrug|mollet|souleve|deadlift|hip thrust|crunch|releve|militaire|face pull|abduct|adduct|kickback|pull ?up|chin ?up|\brow\b|raise/.test(n)) return "up";
  return ["Dos", "Biceps"].includes(muscleOfExercise(exo.name)) ? "up" : "down";
}
// Pas de répétitions à rythmer : cardio, et exercices tenus sans bouger
function tempoFits(exo){
  return !!exo && !exo.cardio && !/gainage|planche|plank|wall sit|isometri|^chaise$|chaise (au|contre)/.test(normalizeExoName(exo.name));
}
const tempoCurrentSet = exo => exo.loggedSets.find(s => !s.completed) || null;

// ---------- déroulé d'une répétition ----------
// [{ kind, dur, at }] : at = début de l'étape dans la répétition ; les étapes à 0 s disparaissent
function tempoPhases(c){
  const order = c.first === "up" ? ["up", "high", "down", "low"] : ["down", "low", "up", "high"];
  let at = 0;
  return order.filter(k => c[k] > 0).map(kind => { const p = { kind, dur: c[kind], at }; at += c[kind]; return p; });
}
const tempoCycle = c => c.down + c.low + c.up + c.high;
// La répétition compte dès que la 2e moitié du mouvement est finie (avant le dernier temps tenu)
function tempoCountAt(c){
  const p = tempoPhases(c).filter(x => x.kind === "down" || x.kind === "up")[1];
  return p.at + p.dur;
}
function tempoText(c){
  const w = { down: "descendre {n} s", low: "tenir {n} s", up: "monter {n} s", high: "tenir {n} s" };
  return tempoPhases(c).map(p => t(w[p.kind], { n: p.dur })).join(" · ");
}

// ---------- bouton dans la séance en cours ----------
function tempoButtonHtml(exo){
  if (!tempoFits(exo) || !tempoCurrentSet(exo) || live.replacing) return "";
  const c = tempoSaved(exo.name);
  if (!c) return `<button type="button" class="live-it-btn tempo-btn" onclick="tempoOpen()">🎵 <span>Suivre un tempo (descendre, tenir, monter)</span></button>`;
  return `<div class="tempo-row">
    <button type="button" class="live-it-btn tempo-btn" onclick="tempoOpen(true)" aria-label="${t("Démarrer le tempo")}">▶ <span translate="no"><b>${t("Tempo")}</b> ${tempoText(c)}</span></button>
    <button type="button" class="tempo-gear" onclick="tempoOpen()" aria-label="${t("Régler le tempo")}">⚙️</button>
  </div>`;
}

// ---------- ouverture / fermeture ----------
function tempoOverlay(){
  let ov = document.getElementById("tempo-overlay");
  if (!ov){
    ov = document.createElement("div");
    ov.id = "tempo-overlay";
    ov.className = "it-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", t("Tempo des répétitions"));
    document.body.appendChild(ov);
  }
  return ov;
}

function tempoOpen(startNow){
  if (tempo || !live || live.phase !== "log") return;
  liveKeepDrafts(); // répétitions tapées mais pas encore validées
  const exo = live.exercises[live.currentExoIndex];
  const set = tempoFits(exo) ? tempoCurrentSet(exo) : null;
  if (!set) return;
  const saved = tempoSaved(exo.name);
  tempo = { exo, set, saved: !!saved, cfg: saved || { ...TEMPO_PRESETS[0][2], first: tempoFirstGuess(exo), stop: true },
    target: set.reps > 0 ? Math.min(set.reps, TEMPO_MAX_REPS) : 0, view: "setup", base: 0, nodes: [] };
  tempoOverlay().classList.add("open");
  tempoRenderSetup();
  if (startNow) tempoStart();
  else tempoFocus(".it-close");
}

function tempoClose(){
  if (!tempo) return;
  tempoHalt();
  tempo = null;
  const ov = tempoOverlay();
  ov.classList.remove("open");
  ov.innerHTML = "";
}

// Appelé par renderLiveBody : la série visée n'est plus celle affichée (repos, autre exercice, fin) → on ferme
function tempoSync(){
  if (tempo && (live.phase !== "log" || live.exercises[live.currentExoIndex] !== tempo.exo || tempo.set.completed)) tempoClose();
}
const tempoRunning = () => !!tempo && (tempo.view === "run" || tempo.view === "starting");

function tempoFocus(sel){
  const el = tempoOverlay().querySelector(sel);
  if (el) el.focus({ preventScroll: true });
}
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !tempo) return;
  if (tempo.view === "run" || tempo.view === "pause") tempoFinish(); else tempoClose();
});

function tempoTop(){
  const i = tempo.exo.loggedSets.indexOf(tempo.set), num = tempo.set.set_number ?? i + 1;
  return `<div class="it-top">
    <button type="button" class="it-close btn-reset" aria-label="${t("Fermer")}" onclick="tempoClose()">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>
    <div class="tempo-head" translate="no"><div class="it-title">${escHtml(nameEn(tempo.exo.name))}</div>
      <div class="it-exo">${tempo.set.isWarmup ? t("Échauffement {n}", { n: num }) : t("Série {n}", { n: num })}</div></div>
  </div>`;
}

// ---------- réglage ----------
function tempoRenderSetup(){
  const c = tempo.cfg, same = p => TEMPO_FIELDS.every(([f]) => p[f] === c[f]);
  const preset = TEMPO_PRESETS.find(p => same(p[2]));
  const muted = restSoundPref() === "muet", vib = !!navigator.vibrate;
  tempoOverlay().innerHTML = `${tempoTop()}
    <div class="it-setup">
      <div class="it-chips" role="group" aria-label="${t("Rythme")}">${TEMPO_PRESETS.map(([id, lbl]) =>
        `<button type="button" id="tempo-p-${id}" class="it-chip${preset && preset[0] === id ? " active" : ""}" aria-pressed="${!!preset && preset[0] === id}" onclick="tempoPreset('${id}')">${lbl}</button>`).join("")}</div>
      <p class="it-hint">${preset ? preset[3] : "Ton propre rythme. Plus c'est lent, plus il faut prendre léger."}</p>
      ${TEMPO_FIELDS.map(([f, lbl, min]) => `<div class="it-field">
        <div class="it-field-lbl">${lbl}</div>
        <div class="it-stepper">
          <button type="button" class="it-step" id="tempo-${f}-m" aria-label="${t(lbl)} : ${t("Diminuer")}" onclick="tempoStep('${f}', -1)" ${c[f] <= min ? "disabled" : ""}>−</button>
          <span class="tempo-val" id="tempo-${f}" translate="no">${c[f]} s</span>
          <button type="button" class="it-step" id="tempo-${f}-p" aria-label="${t(lbl)} : ${t("Augmenter")}" onclick="tempoStep('${f}', 1)" ${c[f] >= TEMPO_MAX_S ? "disabled" : ""}>+</button>
        </div>
      </div>`).join("")}
      <p class="it-hint">Descendre : le poids redescend et tu le freines. Monter : tu pousses ou tu tires.</p>
      <div class="tempo-first"><span>Commencer en :</span>
        <div class="it-chips">${[["down", "descendant"], ["up", "montant"]].map(([v, l]) =>
          `<button type="button" id="tempo-f-${v}" class="it-chip${c.first === v ? " active" : ""}" aria-pressed="${c.first === v}" onclick="tempoFirst('${v}')">${l}</button>`).join("")}</div>
      </div>
      ${tempo.target ? `<label class="tempo-stop"><input type="checkbox" id="tempo-stop" ${c.stop ? "checked" : ""} onchange="tempoStop(this.checked)">
        <span>${t("M'arrêter après {n} répétitions", { n: tempo.target })}</span></label>
      <div class="it-total">${t("Environ {n} s pour la série", { n: tempo.target * tempoCycle(c) })}</div>` : ""}
      <button type="button" class="it-start" id="tempo-go" onclick="tempoStart()">▶ Démarrer</button>
      <p class="it-hint">${muted
        ? (vib ? "Le son est coupé dans Réglages → Séance : suis les vibrations et le cercle à l'écran." : "Le son est coupé dans Réglages → Séance : suis le cercle à l'écran.")
        : "Tu n'entends rien ? Monte le volume et vérifie que le téléphone n'est pas en silencieux."}</p>
      ${tempo.saved ? `<button type="button" class="it-btn it-wide" onclick="tempoForget()">Ne plus proposer de tempo sur cet exercice</button>` : ""}
    </div>`;
}
function tempoChange(patch, focusId){
  Object.assign(tempo.cfg, patch);
  tempoSave(tempo.exo.name, tempo.cfg);
  tempo.saved = true;
  tempoRefreshButton();
  tempoRenderSetup();
  const el = document.getElementById(focusId);
  if (el) (el.disabled ? document.getElementById(focusId.replace(/-[mp]$/, m => m === "-m" ? "-p" : "-m")) : el).focus({ preventScroll: true });
}
function tempoPreset(id){ tempoChange(TEMPO_PRESETS.find(p => p[0] === id)[2], "tempo-p-" + id); }
function tempoFirst(v){ tempoChange({ first: v }, "tempo-f-" + v); }
function tempoStop(on){ tempoChange({ stop: on }, "tempo-stop"); }
function tempoStep(f, d){
  const min = TEMPO_FIELDS.find(x => x[0] === f)[2];
  tempoChange({ [f]: Math.min(TEMPO_MAX_S, Math.max(min, tempo.cfg[f] + d)) }, `tempo-${f}-${d < 0 ? "m" : "p"}`);
}
function tempoForget(){
  tempoSave(tempo.exo.name, null);
  tempoRefreshButton();
  tempoClose();
}
// Met à jour le bouton de la séance, derrière, sans tout redessiner
function tempoRefreshButton(){
  const old = document.getElementById("tempo-slot");
  if (old) old.innerHTML = tempoButtonHtml(tempo.exo);
}

// ---------- horloge ----------
// Horloge audio si le son marche ; si elle se fige (sortie audio perdue), l'horloge de la page prend le relais
function tempoNow(){
  const p = performance.now() / 1000, k = tempo.clock;
  if (k.audio){
    const a = restAudioCtx.currentTime;
    if (a !== k.lastA){ k.lastA = a; k.lastP = p; return a; }
    if (p - k.lastP < 0.6) return a;
    k.audio = false; // figée : on continue d'après la page, sans son
    k.shift = a - k.lastP;
  }
  return p + k.shift;
}

// ---------- sons et vibrations ----------
// at : heure sur l'horloge audio. Chaque étape a son propre son ; petit tic à chaque seconde.
function tempoTone(from, to, at, dur, vol, type){
  const ctx = restAudioCtx, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at); osc.stop(at + dur + 0.03);
  tempo.nodes.push({ osc, gain, end: at + dur + 0.1 });
}
function tempoSound(kind, at){
  try {
    if (kind === "down") tempoTone(520, 330, at, 0.24, 0.3);                    // descend
    else if (kind === "up") tempoTone(700, 1120, at, 0.24, 0.3);                // monte
    else if (kind === "low" || kind === "high") tempoTone(600, 600, at, 0.14, 0.22, "triangle"); // tenu
    else if (kind === "tick") tempoTone(880, 880, at, 0.05, 0.07);
    else if (kind === "goal") tempoTone(1568, 1568, at, 0.5, 0.2);              // nombre prévu atteint
    else if (kind === "end") [784, 988, 1319].forEach((f, i) => tempoTone(f, f, at + i * 0.13, 0.3, 0.25));
  } catch (e) {}
}
const TEMPO_VIB = { down: [140], low: [40], up: [60, 60, 60], high: [40], goal: [250], end: [250, 120, 400] };

// n-ième repère depuis le départ : 3 tics de préparation, puis les étapes et les secondes de chaque répétition
function tempoEvent(n){
  if (n < 3) return { at: tempo.prep - 3 + n, kind: "tick" };
  const list = tempo.beats, i = n - 3;
  const b = list[i % list.length];
  return { at: tempo.prep + Math.floor(i / list.length) * tempo.cycle + b.at, kind: b.kind };
}
function tempoSchedule(){
  if (!tempo.sound || !tempo.clock.audio) return;
  const now = tempoNow();
  if (!tempo.clock.audio) return;
  tempo.nodes = tempo.nodes.filter(x => x.end > now);
  const play = (kind, rel) => { const at = tempo.t0 + rel; if (at > now - 0.05) tempoSound(kind, Math.max(at, now)); }; // trop tard : on saute, sans décaler la suite
  for (;;){
    const ev = tempoEvent(tempo.next);
    if (tempo.goalAt != null && !tempo.goalPlayed && ev.at >= tempo.goalAt){
      if (tempo.t0 + tempo.goalAt > now + TEMPO_AHEAD) return;
      tempo.goalPlayed = true;
      play(tempo.cfg.stop ? "end" : "goal", tempo.goalAt);
    }
    if (tempo.goalPlayed && tempo.cfg.stop) return;
    if (tempo.t0 + ev.at > now + TEMPO_AHEAD) return;
    tempo.next++;
    play(ev.kind, ev.at);
  }
}
function tempoSilence(){
  tempo.nodes.forEach(({ osc, gain }) => { try { osc.stop(); gain.disconnect(); } catch (e) {} });
  tempo.nodes = [];
}

// ---------- marche ----------
async function tempoStart(){
  const T = tempo;
  if (!T || (T.view !== "setup" && T.view !== "pause" && T.view !== "end")) return; // double appui
  const resume = T.view === "pause";
  if (!resume){
    T.base = 0; T.goalPlayed = false;
    if (T.view === "setup"){ tempoSave(T.exo.name, T.cfg); T.saved = true; tempoRefreshButton(); }
  }
  T.view = "starting";
  T.why = "";
  try { if ("speechSynthesis" in window) speechSynthesis.cancel(); } catch (e) {} // coach vocal : pas les deux à la fois
  liveWakeLock(true);
  T.sound = restSoundPref() !== "muet";
  if (T.sound){
    unlockRestAudio();
    // le son se débloque en différé : on l'attend un court instant avant de fixer l'heure de départ
    const end = Date.now() + 600;
    while (restAudioCtx && restAudioCtx.state !== "running" && Date.now() < end) await new Promise(r => setTimeout(r, 30));
    if (tempo !== T || T.view !== "starting") return;
  }
  const audio = T.sound && !!restAudioCtx && restAudioCtx.state === "running";
  T.clock = audio ? { audio, lastA: restAudioCtx.currentTime, lastP: performance.now() / 1000, shift: 0 } : { audio: false, shift: 0 };
  T.phases = tempoPhases(T.cfg);
  T.cycle = tempoCycle(T.cfg);
  T.countAt = tempoCountAt(T.cfg);
  T.beats = T.phases.flatMap(p => Array.from({ length: p.dur }, (_, i) => ({ at: p.at + i, kind: i ? "tick" : p.kind })));
  T.prep = resume ? TEMPO_PREP_RESUME : TEMPO_PREP;
  // fin de la dernière répétition prévue, depuis ce départ (null : pas de nombre prévu, ou déjà dépassé)
  T.goalAt = T.target && T.base < T.target ? T.prep + (T.target - T.base - 1) * T.cycle + T.countAt : null;
  T.goalPlayed = T.goalAt == null; T.goalSeen = T.goalPlayed;
  if (T.goalAt == null && T.cfg.stop && T.target){ T.view = "run"; tempoFinish(); return; }
  if (T.goalAt == null) T.goalPlayed = false;
  T.next = 0;
  T.lastPhase = null;
  T.t0 = tempoNow() + 0.08;
  T.view = "run";
  tempoRenderRun();
  T.timer = setInterval(tempoTick, 50);
  const frame = () => { if (tempo === T && T.view === "run"){ tempoTick(); T.raf = requestAnimationFrame(frame); } };
  frame();
  if (document.hidden) tempoPause("hidden");
}

// Position : { prep: secondes restantes } ou { count, phase, left, p }
function tempoWhere(){
  const x = tempoNow() - tempo.t0;
  if (x < tempo.prep) return { prep: tempo.prep - Math.max(0, x), count: tempo.base };
  const y = x - tempo.prep, r = Math.floor(y / tempo.cycle), o = y - r * tempo.cycle;
  const phase = tempo.phases.findLast ? tempo.phases.findLast(p => o >= p.at) : [...tempo.phases].reverse().find(p => o >= p.at);
  return { x, count: tempo.base + r + (o >= tempo.countAt ? 1 : 0), rep: r, phase, left: phase.dur - (o - phase.at), p: (o - phase.at) / phase.dur };
}

function tempoTick(){
  if (!tempo || tempo.view !== "run") return;
  if (tempo.clock.audio && restAudioCtx.state !== "running"){ tempoPause("sound"); return; } // appel, autre appli…
  tempoSchedule();
  const w = tempoWhere();
  if (w.phase){
    if (!tempo.goalSeen && tempo.goalAt != null && w.x >= tempo.goalAt){
      tempo.goalSeen = true;
      restVibrate(TEMPO_VIB[tempo.cfg.stop ? "end" : "goal"]);
      if (tempo.cfg.stop){ tempoFinish(true); return; }
      tempo.lastPhase = w.rep + w.phase.kind; // une seule vibration à la fois
    }
    if (w.count >= TEMPO_MAX_REPS){ tempoFinish(); return; } // oublié en marche
    if (w.rep + w.phase.kind !== tempo.lastPhase){
      tempo.lastPhase = w.rep + w.phase.kind;
      restVibrate(TEMPO_VIB[w.phase.kind]);
    }
  }
  tempoPaint(w);
}

// Arrête sons et minuteries ; keepSound : laisse finir la petite mélodie de fin
function tempoHalt(keepSound){
  clearInterval(tempo.timer);
  cancelAnimationFrame(tempo.raf);
  if (!keepSound) tempoSilence();
}

function tempoPause(why){
  if (!tempo || tempo.view !== "run") return;
  tempo.base = Math.min(TEMPO_MAX_REPS, tempoWhere().count); // la répétition entamée est à refaire
  tempoHalt();
  restVibrate(0);
  tempo.view = "pause";
  tempo.why = why || "";
  tempoRenderPause();
}

function tempoFinish(reached){
  if (!tempo || (tempo.view !== "run" && tempo.view !== "pause")) return;
  if (reached) tempo.base = tempo.target;
  else if (tempo.view === "run" && tempo.t0 != null && tempo.next != null) tempo.base = Math.min(TEMPO_MAX_REPS, Math.max(tempo.base, tempoWhere().count));
  tempoHalt(reached);
  tempo.view = "end";
  tempo.result = tempo.base;
  tempoRenderEnd();
}

document.addEventListener("visibilitychange", () => { if (document.hidden) tempoPause("hidden"); });

// ---------- écran de marche ----------
const TEMPO_WORD = { down: "Descendre", low: "Tenir", up: "Monter", high: "Tenir" };
const TEMPO_ARROW = { down: "↓", low: "•", up: "↑", high: "•" };

function tempoRunHtml(actions, note){
  return `${tempoTop()}
    <div class="it-run tempo-run" id="tempo-run">
      <div class="tempo-count" translate="no"><b id="tempo-count">${tempo.base}</b>${tempo.target ? ` / ${tempo.target}` : ""} <span>${t("répétitions")}</span></div>
      <div class="tempo-circle" aria-hidden="true" translate="no">
        <div class="tempo-disc" id="tempo-disc"></div>
        <div class="tempo-in"><div class="tempo-word" id="tempo-word"></div><div class="tempo-sec" id="tempo-sec"></div></div>
      </div>
      <p class="it-hint tempo-note" id="tempo-note" role="status">${note}</p>
      <div class="tempo-actions">${actions}</div>
    </div>`;
}
function tempoRenderRun(){
  tempo.painted = "";
  tempoOverlay().innerHTML = tempoRunHtml(`
    <button type="button" class="it-start" id="tempo-end" onclick="tempoFinish()">J'ai fini</button>
    <button type="button" class="it-btn it-wide" onclick="tempoPause()">⏸ Pause</button>`, `<span translate="no">${tempoText(tempo.cfg)}</span>`);
  tempoOverlay().scrollTop = 0; // le réglage, plus long, a pu être défilé
  tempoFocus("#tempo-end");
}
function tempoRenderPause(){
  tempoOverlay().innerHTML = tempoRunHtml(`
    <button type="button" class="it-start" id="tempo-resume" onclick="tempoStart()">▶ Reprendre</button>
    <button type="button" class="it-btn it-wide" onclick="tempoFinish()">J'ai fini</button>`,
    tempo.why === "hidden" ? "Mis en pause parce que tu as quitté l'écran. Reprise au début de la répétition."
      : tempo.why === "sound" ? "Mis en pause parce que le son a été interrompu. Reprise au début de la répétition."
      : "Reprise au début de la répétition.");
  document.getElementById("tempo-run").classList.add("paused");
  document.getElementById("tempo-word").textContent = t("En pause");
  document.getElementById("tempo-disc").style.transform = "scale(.7)";
  tempoOverlay().scrollTop = 0;
  tempoFocus("#tempo-resume");
}

function tempoPaint(w){
  const kind = w.phase ? w.phase.kind : "prep";
  const sec = Math.max(1, Math.ceil((w.phase ? w.left : w.prep) - 0.001));
  const key = [kind, sec, w.count].join();
  if (key !== tempo.painted){ // textes : seulement quand ils changent
    tempo.painted = key;
    document.getElementById("tempo-run").className = "it-run tempo-run tempo-" + (kind === "low" || kind === "high" ? "hold" : kind);
    document.getElementById("tempo-word").textContent = w.phase ? `${TEMPO_ARROW[kind]} ${t(TEMPO_WORD[kind])}` : t("Prépare-toi");
    document.getElementById("tempo-sec").textContent = sec;
    document.getElementById("tempo-count").textContent = w.count;
  }
  // petit en bas du mouvement, grand en haut
  const low = 0.5, startLow = tempo.cfg.first === "up";
  const h = kind === "down" ? 1 - w.p : kind === "up" ? w.p : kind === "high" ? 1 : kind === "low" ? 0 : startLow ? 0 : 1;
  document.getElementById("tempo-disc").style.transform = tempoCalm() ? "" : `scale(${(low + (1 - low) * h).toFixed(3)})`;
}
const tempoCalm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

// ---------- fin : on propose le nombre compté ----------
function tempoRenderEnd(){
  const n = tempo.result;
  tempoOverlay().innerHTML = `${tempoTop()}
    <div class="it-setup it-end">
      <div class="it-end-title">${n ? "Répétitions comptées" : "Aucune répétition complète"}</div>
      <div class="it-stepper tempo-result">
        <button type="button" class="it-step" id="tempo-r-m" aria-label="${t("Diminuer")}" onclick="tempoResult(-1)" ${n <= 0 ? "disabled" : ""}>−</button>
        <span class="tempo-big" id="tempo-result" role="status" translate="no">${n}</span>
        <button type="button" class="it-step" id="tempo-r-p" aria-label="${t("Augmenter")}" onclick="tempoResult(1)" ${n >= TEMPO_MAX_REPS ? "disabled" : ""}>+</button>
      </div>
      <p class="it-hint">Corrige si besoin. La série n'est pas validée toute seule : appuie ensuite sur ✓.</p>
      ${n ? `<button type="button" class="it-start" id="tempo-note-btn" onclick="tempoApply()">${t(n > 1 ? "Noter {n} répétitions" : "Noter {n} répétition", { n })}</button>` : ""}
      <button type="button" class="it-btn it-wide" onclick="tempoStart()">🔁 Refaire</button>
      <button type="button" class="it-btn it-wide" id="tempo-close" onclick="tempoClose()">Fermer</button>
    </div>`;
  tempoOverlay().scrollTop = 0;
  tempoFocus(n ? "#tempo-note-btn" : "#tempo-close");
}
function tempoResult(d){
  tempo.result = Math.min(TEMPO_MAX_REPS, Math.max(0, tempo.result + d));
  tempoRenderEnd();
  tempoFocus(d < 0 && tempo.result > 0 ? "#tempo-r-m" : "#tempo-r-p");
}
// Recopie le nombre dans la série en cours (le poids et le ressenti ne bougent pas) ; ✓ reste à appuyer
function tempoApply(){
  const { set, exo, result } = tempo;
  tempoClose();
  if (set.completed || live.phase !== "log" || live.exercises[live.currentExoIndex] !== exo) return;
  set.reps = result;
  const row = document.getElementById("set-row-" + exo.loggedSets.indexOf(set));
  if (!row) return;
  row.querySelector(".set-reps").value = result;
  row.scrollIntoView({ block: "center" });
  row.querySelector(".set-validate").focus({ preventScroll: true });
}
