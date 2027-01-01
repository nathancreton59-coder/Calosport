// =====================================================================
// rest-sounds.js — sonneries de fin de repos (chantier 47)
// ---------------------------------------------------------------------
// Liste unique des sons, partagée par le minuteur de repos (sport-live.js),
// le chrono d'intervalles (interval-timer.js) et Réglages → Séance (menu
// + bouton « ▶ Écouter »). Choix gardé dans localStorage calosport-rest-sound
// (défaut « bip »). Tous les sons sont fabriqués sur l'appareil avec
// Web Audio : aucun fichier à télécharger, marche hors ligne.
// Chargé par sport.html (avant sport-live.js) et settings.html.
// Pour ajouter un son : une ligne dans REST_SOUNDS + son cas dans restBeep
// (+ le nom dans i18n-en.js).
// =====================================================================

const REST_SOUNDS = [
  ["bip", "🔔 Bip"],
  ["double", "📟 Double bip"],
  ["ding", "✨ Ding doux"],
  ["cloche", "🛎️ Cloche"],
  ["carillon", "🎐 Carillon"],
  ["xylo", "🎶 Xylophone"],
  ["gong", "🥁 Gong"],
  ["sifflet", "📣 Sifflet"],
  ["arcade", "🕹️ Arcade"],
  ["alarme", "🚨 Alarme"],
  ["muet", "🔕 Muet"]
];
let restAudioCtx = null, restOut = null;
let restPlanned = null;   // notes programmées pour la fin du repos pendant que la page est cachée

function restSoundPref(){
  let v = null;
  try { v = localStorage.getItem("calosport-rest-sound"); } catch (e) {}
  return REST_SOUNDS.some(x => x[0] === v) ? v : "bip";
}

// Les navigateurs (iPhone surtout) n'autorisent le son qu'après un geste : on prépare le son au clic « valider »
function unlockRestAudio(){
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!restAudioCtx) restAudioCtx = new AC();
    if (restAudioCtx.state === "suspended") restAudioCtx.resume();
  } catch (e) {}
}

// Sortie commune : son plus fort (demande d'un utilisateur, musique dans les écouteurs), sans saturer
function restOutput(){
  if (restOut) return restOut;
  const c = restAudioCtx.createDynamicsCompressor(), g = restAudioCtx.createGain();
  c.threshold.value = -8; c.knee.value = 6; c.ratio.value = 12; c.attack.value = 0.003; c.release.value = 0.15;
  g.gain.value = 2.4;
  g.connect(c).connect(restAudioCtx.destination);
  return (restOut = g);
}

// Fin du repos dans « sec » secondes, page cachée : petits sons puis son final placés dès maintenant sur l'horloge audio.
// (Selon le téléphone, le son peut quand même être coupé écran éteint : la notification reste envoyée en plus.)
function restSoundSchedule(sec){
  restSoundCancel();
  if (!restAudioCtx || restSoundPref() === "muet" || !(sec > 0)) return;
  const kind = restSoundPref();
  restPlanned = { list: [], open: true };
  [3, 2, 1].forEach(n => { if (sec > n) restBeep(kind, false, sec - n); });
  restBeep(kind, true, sec);
  restPlanned.open = false;
}
function restSoundCancel(){
  if (restPlanned) restPlanned.list.forEach(o => { try { o.stop(); o.disconnect(); } catch (e) {} });
  restPlanned = null;
}

// Une note : fréquence, début (s), durée (s), volume, forme d'onde, options
// (vib = vibrato en Hz pour le sifflet, glide = fréquence d'arrivée, attack = montée en s)
function restTone(freq, start, dur, vol, type, opt){
  const ctx = restAudioCtx, o = opt || {};
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t0 + dur);
  if (o.vib){
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = o.vib; depth.gain.value = freq * 0.04;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t0); lfo.stop(t0 + dur + 0.05);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + (o.attack || 0.02));
  if (o.hold) gain.gain.setValueAtTime(vol, t0 + dur - 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(restOutput());
  if (restPlanned && restPlanned.open) restPlanned.list.push(osc);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

// final = fin du repos (son marqué) ; sinon petit « tic » des 3 dernières secondes.
// at = décalage en secondes (utilisé par l'aperçu de Réglages).
function restBeep(kind, final, at){
  if (kind === "muet" || !restAudioCtx) return;
  const s = at || 0;
  const T = (f, st, d, v, ty, o) => restTone(f, s + st, d, v, ty, o);
  try {
    switch (kind){
      case "double":
        if (final){ [0, 0.32, 0.7, 1.02].forEach(x => T(1000, x, 0.12, 0.3, "square", { hold: true })); }
        else { T(1000, 0, 0.06, 0.1, "square"); T(1000, 0.1, 0.06, 0.1, "square"); }
        break;
      case "ding":
        if (final){ T(1320, 0, 1.6, 0.25); T(2640, 0, 0.8, 0.06); }
        else T(1320, 0, 0.25, 0.08);
        break;
      case "cloche":
        if (final){ T(660, 0, 1.2, 0.35); T(990, 0, 1.2, 0.15); }
        else T(660, 0, 0.15, 0.12);
        break;
      case "carillon":
        // quatre notes descendantes puis montantes, façon horloge
        if (final){ [[659, 0], [523, 0.35], [587, 0.7], [392, 1.05]].forEach(([f, x]) => { T(f, x, 1.1, 0.25); T(f * 2, x, 0.6, 0.06); }); }
        else T(784, 0, 0.3, 0.1);
        break;
      case "xylo":
        if (final){ [523, 659, 784, 1047].forEach((f, i) => T(f, i * 0.12, 0.35, 0.3, "triangle")); T(1047, 0.5, 0.6, 0.3, "triangle"); }
        else T(784, 0, 0.12, 0.15, "triangle");
        break;
      case "gong":
        if (final){ T(110, 0, 3, 0.4, "sine", { attack: 0.01 }); T(166, 0, 2.5, 0.2); T(237, 0, 2, 0.12); T(331, 0, 1.4, 0.08); }
        else T(220, 0, 0.3, 0.12);
        break;
      case "sifflet":
        if (final){ T(2300, 0, 0.35, 0.18, "sine", { vib: 28, hold: true }); T(2300, 0.45, 0.8, 0.18, "sine", { vib: 28, hold: true }); }
        else T(2300, 0, 0.08, 0.08, "sine", { vib: 28 });
        break;
      case "arcade":
        if (final){ [523, 659, 784, 1047, 1319].forEach((f, i) => T(f, i * 0.08, 0.09, 0.12, "square", { hold: true })); T(1568, 0.42, 0.35, 0.12, "square", { hold: true }); }
        else T(660, 0, 0.06, 0.07, "square", { glide: 990 });
        break;
      case "alarme":
        if (final){ for (let i = 0; i < 6; i++) T(i % 2 ? 660 : 880, i * 0.22, 0.2, 0.14, "square", { hold: true }); }
        else T(880, 0, 0.1, 0.08, "square");
        break;
      default: // bip
        if (final){ [0, 1.1].forEach(x => { T(880, x, 0.18, 0.3); T(880, x + 0.25, 0.18, 0.3); T(1175, x + 0.5, 0.35, 0.3); }); }   // deux fois, pour ne pas le rater
        else T(880, 0, 0.08, 0.15);
    }
  } catch (e) {}
}

// Aperçu dans Réglages : les 3 petits sons de fin de repos puis le son final (en accéléré)
function restSoundPreview(kind){
  if (kind === "muet") return;
  unlockRestAudio();
  if (!restAudioCtx) return;
  restBeep(kind, false, 0); restBeep(kind, false, 0.5); restBeep(kind, false, 1);
  restBeep(kind, true, 1.5);
}
