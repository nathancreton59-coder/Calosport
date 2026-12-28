// Étirements et mobilité (chantier 59, page Sport) : 6 routines guidées de 5 à 10 min avec chrono plein écran,
// à faire après une séance, avant (mobilité active) ou un jour de repos. Tout est dans ce fichier : marche hors ligne.
// - Les mouvements qui sollicitent une zone signalée douloureuse (PAIN_ACTIVE de pain.js) sont retirés.
// - Écran de fin de séance : mobSuggestHtml() propose une routine d'après les muscles travaillés (appelé par sport-live.js).
// - Son : celui de Réglages → Séance (rest-sounds.js). Écran allumé : liveWakeLock() de sport-live.js, rendu à la
//   séance en cours si elle est ouverte.
// - Une routine n'est PAS enregistrée comme une séance : cela compterait dans les séries, les XP, la fréquence de la
//   semaine et les calories « jour de séance ». Simple compteur sur l'appareil : localStorage calosport-mobility-<id>.
// Nouveau mouvement : une ligne dans MOB_MOVES + ses textes dans i18n-en.js (bloc « chantier 59 »).

// n = nom, d = explication, s = durée (s, par côté si two), two = de chaque côté, dyn = en mouvement (pas de position tenue), z = zones de PAIN_ZONES sollicitées
const MOB_MOVES = {
  cou: { n: "Inclinaison de la tête", s: 25, two: true, z: ["Nuque"],
    d: "Assis ou debout, penche doucement l'oreille vers l'épaule. Garde l'autre épaule basse, sans tirer sur la tête." },
  epaule: { n: "Bras croisé devant soi", s: 25, two: true, z: ["Épaule", "Haut du dos"],
    d: "Passe un bras tendu devant la poitrine et ramène-le vers toi avec l'autre main. L'épaule reste basse." },
  triceps: { n: "Main derrière la tête", s: 25, two: true, z: ["Épaule", "Coude", "Nuque"],
    d: "Lève un bras, plie le coude et laisse descendre la main dans le dos. L'autre main guide le coude sans forcer." },
  pecs: { n: "Poitrine contre un mur", s: 30, two: true, z: ["Épaule", "Pectoraux", "Coude"],
    d: "Pose l'avant-bras contre un mur, coude à hauteur d'épaule. Tourne doucement le buste de l'autre côté." },
  avantbras: { n: "Avant-bras", s: 20, two: true, z: ["Poignet", "Coude"],
    d: "Tends un bras devant toi, paume vers l'avant. Avec l'autre main, ramène doucement les doigts vers toi." },
  dosrond: { n: "Haut du dos arrondi", s: 30, z: ["Haut du dos", "Épaule", "Nuque"],
    d: "Croise les doigts devant toi et pousse les mains loin devant. Arrondis le haut du dos et relâche la tête." },
  cote: { n: "Inclinaison sur le côté", s: 25, two: true, z: ["Bas du dos", "Haut du dos", "Épaule", "Abdominaux"],
    d: "Debout, lève un bras et penche-toi doucement du côté opposé. Garde les deux pieds bien au sol." },
  chat: { n: "Dos rond, dos creux", s: 45, dyn: true, z: ["Bas du dos", "Haut du dos", "Nuque", "Poignet", "Genou"],
    d: "À quatre pattes, arrondis le dos en soufflant, puis creuse-le légèrement en inspirant. Va lentement." },
  enfant: { n: "Posture de l'enfant", s: 45, z: ["Genou", "Hanche", "Cheville", "Épaule", "Bas du dos"],
    d: "À genoux, assieds-toi vers les talons et allonge les bras devant toi. Laisse le front descendre vers le sol." },
  sphinx: { n: "Sphinx", s: 30, z: ["Bas du dos", "Abdominaux", "Épaule", "Coude", "Nuque"],
    d: "Allongé sur le ventre, appuie-toi sur les avant-bras et redresse la poitrine. Le bassin reste au sol." },
  genoux: { n: "Genoux vers la poitrine", s: 40, z: ["Bas du dos", "Hanche", "Genou"],
    d: "Allongé sur le dos, ramène les genoux vers toi en tenant l'arrière des cuisses. Relâche les épaules." },
  torsion: { n: "Torsion allongée", s: 30, two: true, z: ["Bas du dos", "Haut du dos", "Hanche"],
    d: "Allongé sur le dos, genoux pliés, laisse-les descendre d'un côté. Les deux épaules restent au sol." },
  quadri: { n: "Avant de la cuisse", s: 30, two: true, z: ["Cuisse", "Genou", "Hanche", "Cheville"],
    d: "Debout, une main contre un mur, ramène un talon vers la fesse. Garde les genoux proches et le dos droit." },
  ischio: { n: "Arrière de la cuisse", s: 30, two: true, z: ["Cuisse", "Genou", "Bas du dos", "Hanche", "Mollet"],
    d: "Pose un talon devant toi, jambe presque tendue. Penche le buste vers l'avant, dos droit." },
  hanche: { n: "Avant de la hanche", s: 30, two: true, z: ["Hanche", "Genou", "Cuisse", "Cheville"],
    d: "Un genou au sol, l'autre pied devant. Avance doucement le bassin, le buste bien droit." },
  fessier: { n: "Fessier allongé", s: 30, two: true, z: ["Hanche", "Genou", "Bas du dos"],
    d: "Allongé sur le dos, pose une cheville sur le genou opposé. Ramène doucement la cuisse vers toi." },
  papillon: { n: "Papillon", s: 45, z: ["Hanche", "Genou", "Cuisse"],
    d: "Assis, plante des pieds l'une contre l'autre. Laisse les genoux descendre tout seuls, sans appuyer dessus." },
  mollet: { n: "Mollet contre un mur", s: 30, two: true, z: ["Mollet", "Cheville", "Genou"],
    d: "Mains au mur, une jambe tendue derrière toi. Garde le talon au sol et avance doucement le bassin." },
  respire: { n: "Respiration calme", s: 60, calm: true, z: [],
    d: "Installe-toi confortablement. Inspire par le nez, puis souffle lentement, sans bloquer l'air." },
  jambesmur: { n: "Jambes contre le mur", s: 90, z: ["Cuisse", "Hanche", "Bas du dos"],
    d: "Allongé sur le dos, laisse reposer tes jambes contre un mur. Plie un peu les genoux si ça tire." },
  // Mobilité active (avant la séance)
  brascercles: { n: "Cercles de bras", s: 40, dyn: true, z: ["Épaule"],
    d: "Fais de petits cercles avec les bras, puis de plus en plus grands. Change de sens à mi-chemin." },
  ouverture: { n: "Ouvrir et croiser les bras", s: 40, dyn: true, z: ["Épaule", "Pectoraux", "Haut du dos"],
    d: "Ouvre grand les bras, puis croise-les devant toi. Garde un rythme régulier, sans à-coups." },
  rotation: { n: "Rotations du buste", s: 40, dyn: true, z: ["Bas du dos", "Haut du dos", "Hanche"],
    d: "Pieds écartés, tourne le buste d'un côté puis de l'autre. Laisse les bras suivre le mouvement." },
  bassin: { n: "Cercles de hanches", s: 40, dyn: true, z: ["Hanche", "Bas du dos"],
    d: "Mains sur les hanches, dessine de grands cercles avec le bassin. Change de sens à mi-chemin." },
  balance: { n: "Balancés de jambe", s: 25, dyn: true, two: true, z: ["Hanche", "Cuisse", "Genou", "Bas du dos"],
    d: "Une main contre un mur, balance une jambe d'avant en arrière. Reste souple et contrôle le mouvement." },
  fente: { n: "Fente avec rotation", s: 30, dyn: true, two: true, z: ["Genou", "Hanche", "Cuisse", "Cheville", "Bas du dos", "Haut du dos"],
    d: "Fais un grand pas en avant et plie les genoux. Tourne doucement le buste vers la jambe avant, puis reviens." },
  squat: { n: "Squats lents", s: 45, dyn: true, z: ["Genou", "Hanche", "Cuisse", "Cheville", "Mollet", "Bas du dos"],
    d: "Sans charge, descends lentement comme pour t'asseoir, puis remonte. Va seulement aussi bas que c'est confortable." },
  cheville: { n: "Genou vers le mur", s: 25, dyn: true, two: true, z: ["Cheville", "Mollet", "Genou"],
    d: "Un pied devant un mur, avance le genou vers le mur puis reviens. Le talon reste au sol." },
};
const MOB_ROUTINES = [
  { id: "haut", ico: "💪", n: "Haut du corps", d: "Épaules, poitrine, bras et nuque", moves: ["cou", "epaule", "triceps", "pecs", "avantbras", "dosrond", "respire"] },
  { id: "bas", ico: "🦵", n: "Bas du corps", d: "Cuisses, hanches, fessiers et mollets", moves: ["quadri", "hanche", "ischio", "mollet", "fessier", "papillon"] },
  { id: "dos", ico: "🌿", n: "Dos", d: "Mouvements lents, surtout au sol", moves: ["chat", "enfant", "sphinx", "genoux", "torsion", "fessier", "respire"] },
  { id: "entier", ico: "🧘", n: "Corps entier", d: "De la nuque aux jambes, en douceur", moves: ["cou", "pecs", "dosrond", "cote", "quadri", "hanche", "ischio", "enfant", "torsion"] },
  { id: "avant", ico: "🔥", n: "Avant la séance", d: "Mobilité active : des mouvements, pas de position tenue", moves: ["brascercles", "ouverture", "chat", "rotation", "bassin", "balance", "fente", "squat", "cheville"] },
  { id: "soir", ico: "🌙", n: "Soir ou jour de repos", d: "Des positions calmes, au sol", moves: ["chat", "enfant", "papillon", "fessier", "torsion", "jambesmur", "respire"] },
];
const MOB_SETTLE = 8;      // secondes pour s'installer avant chaque mouvement
const MOB_SWITCH = 5;      // secondes pour changer de côté
const MOB_MIN_MOVES = 3;   // en dessous, la routine n'est plus proposée (trop de zones douloureuses)
const MOB_ADVICE = "Un étirement doit rester confortable : jamais de douleur, pas d'à-coups, et respire tranquillement. Arrête si ça fait mal.";

let mob = null; // { routine, moves, segs, idx, segEndAt, paused, pauseLeft, held, timer, done }

// ---------- contenu adapté aux douleurs signalées ----------
function mobPainZones(){
  return typeof PAIN_ACTIVE !== "undefined" ? PAIN_ACTIVE.map(p => p.zone) : [];
}
function mobSafeMoves(r){
  const zones = mobPainZones();
  return r.moves.filter(id => !MOB_MOVES[id].z.some(z => zones.includes(z)));
}
// Étapes : installation, mouvement, (changement de côté, autre côté)
function mobSegments(moves){
  const segs = [];
  moves.forEach((id, i) => {
    const m = MOB_MOVES[id];
    segs.push({ kind: "prep", dur: MOB_SETTLE, move: i, side: 1 }, { kind: "work", dur: m.s, move: i, side: 1 });
    if (m.two) segs.push({ kind: "rest", dur: MOB_SWITCH, move: i, side: 2 }, { kind: "work", dur: m.s, move: i, side: 2 });
  });
  return segs;
}
function mobSeconds(moves){ return mobSegments(moves).reduce((s, x) => s + x.dur, 0); }
function mobMinutes(moves){ return t("{n} min", { n: Math.max(1, Math.round(mobSeconds(moves) / 60)) }); }

// ---------- compteur gardé sur l'appareil ----------
function mobKey(){ return typeof currentUser !== "undefined" && currentUser ? "calosport-mobility-" + currentUser.id : null; }
function mobLog(){
  try { const v = JSON.parse(localStorage.getItem(mobKey()) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function mobLogAdd(routineId){
  const key = mobKey();
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify([...mobLog(), { d: localISODate(new Date()), r: routineId }].slice(-200))); } catch (e) {}
}
function mobMonthCount(){
  const month = localISODate(new Date()).slice(0, 7);
  return mobLog().filter(x => x && String(x.d).startsWith(month)).length;
}
function mobCountHtml(){
  const n = mobMonthCount();
  return n ? `<p class="it-hint mob-count">${t("Routines faites ce mois-ci : {n}", { n })} · ${t("compté sur cet appareil seulement")}</p>` : "";
}

// ---------- fenêtre plein écran ----------
function mobOverlay(){
  let ov = document.getElementById("mob-overlay");
  if (!ov){
    ov = document.createElement("div");
    ov.id = "mob-overlay";
    ov.className = "it-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", t("Étirements et mobilité"));
    document.body.appendChild(ov);
  }
  return ov;
}
function mobLiveOpen(){
  const el = document.getElementById("live-overlay");
  return !!(el && el.classList.contains("open"));
}
function mobTop(title, action, label, back){
  return `<div class="it-top">
      <button type="button" class="it-close btn-reset" aria-label="${t(label)}" onclick="${action}">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${back ? "m15 5-7 7 7 7" : "M18 6 6 18M6 6l12 12"}"/></svg>
      </button>
      <div class="it-title" id="mob-title">${title}</div>
    </div>`;
}
function mobShow(html){
  const ov = mobOverlay();
  ov.innerHTML = html;
  ov.classList.add("open");
  ov.scrollTop = 0;
  document.body.style.overflow = "hidden";
}

function openMobility(){
  mob = null;
  mobShow(`${mobTop("🧘 " + t("Étirements et mobilité"), "closeMobility()", "Fermer")}
    <div class="it-setup">
      <p class="it-hint">${t("Des routines guidées, après une séance ou un jour de repos.")}</p>
      ${typeof flexMobilityHtml === "function" ? flexMobilityHtml() : ""}
      ${mobCountHtml()}
      ${MOB_ROUTINES.map(r => {
        const moves = mobSafeMoves(r), ok = moves.length >= MOB_MIN_MOVES;
        return `<button type="button" class="programs-btn mob-routine" data-r="${r.id}" ${ok ? `onclick="mobOpenRoutine('${r.id}')"` : "disabled"}>
          <div>${r.ico} ${t(r.n)}<small>${ok ? t(r.d) : t("Pas proposée pour l'instant, à cause des douleurs que tu as signalées")}</small></div>
          ${ok ? `<span class="mob-min">${mobMinutes(moves)}</span>` : ""}
        </button>`;
      }).join("")}
      <p class="it-hint">${t(MOB_ADVICE)}</p>
    </div>`);
}

function closeMobility(){
  mobStopTimer();
  mob = null;
  const ov = document.getElementById("mob-overlay");
  if (ov){ ov.classList.remove("open"); ov.innerHTML = ""; }
  if (!mobLiveOpen()) document.body.style.overflow = "";
}

// Détail d'une routine ; fromLive = ouverte depuis l'écran de fin de séance
function mobOpenRoutine(id, fromLive){
  const r = MOB_ROUTINES.find(x => x.id === id);
  if (!r) return;
  const moves = mobSafeMoves(r), removed = r.moves.length - moves.length;
  mob = { routine: r, moves, fromLive: !!fromLive };
  const zones = [...new Set(mobPainZones())].map(z => t(z)).join(", ");
  mobShow(`${mobTop(r.ico + " " + t(r.n), fromLive ? "closeMobility()" : "openMobility()", fromLive ? "Fermer" : "Retour", !fromLive)}
    <div class="it-setup">
      <p class="it-hint">${t(MOB_ADVICE)}</p>
      ${removed ? `<p class="mob-pain" role="note">🩹 ${t("Mouvements retirés : {n}. Zones signalées : {x}.", { n: removed, x: escHtml(zones) })}</p>` : ""}
      <ol class="mob-list">${moves.map(mid => {
        const m = MOB_MOVES[mid];
        return `<li><div class="mob-li-top"><b>${t(m.n)}</b><span>${m.two ? t("{n} s de chaque côté", { n: m.s }) : t("{n} s", { n: m.s })}</span></div><small>${t(m.d)}</small></li>`;
      }).join("")}</ol>
      <div class="it-total">${t("Durée totale : {x}", { x: itFmt(mobSeconds(moves)) })}</div>
      <button type="button" class="it-start mob-go" onclick="mobStart()">▶ ${t("Démarrer")}</button>
    </div>`);
}

// ---------- chrono ----------
function mobStart(){
  if (!mob || !mob.moves.length) return;
  unlockRestAudio();
  mobStopTimer();
  Object.assign(mob, { segs: mobSegments(mob.moves), idx: 0, paused: false, held: 0, lastLeft: null, done: false });
  mob.segEndAt = Date.now() + mob.segs[0].dur * 1000;
  mob.running = true;
  liveWakeLock(true);
  mobShow(`${mobTop("", "mobConfirmStop()", "Arrêter")}
    <div class="it-run" id="mob-run">
      <div class="it-phase mob-phase" id="mob-phase"></div>
      <div class="mob-name" id="mob-name" aria-live="polite"></div>
      <p class="it-hint mob-desc" id="mob-desc"></p>
      <div class="it-time" id="mob-time">0:00</div>
      <div class="it-bar"><div class="it-bar-fill" id="mob-bar"></div></div>
      <div class="it-left" id="mob-next"></div>
      <div class="it-left" id="mob-left"></div>
      <div class="it-actions">
        <button type="button" class="it-btn" id="mob-pause" onclick="mobTogglePause()"></button>
        <button type="button" class="it-btn" onclick="mobSkip()">⏭ ${t("Passer")}</button>
      </div>
    </div>`);
  mob.timer = setInterval(mobTick, 200);
  mobUpdate();
}

// Arrête le décompte ; l'écran reste allumé seulement si une séance est ouverte derrière
function mobStopTimer(){
  if (!mob || !mob.running) return;
  clearInterval(mob.timer);
  mob.running = false;
  liveWakeLock(mobLiveOpen());
}

function mobLeft(){ return mob.paused ? mob.pauseLeft : Math.max(0, (mob.segEndAt - Date.now()) / 1000); }

function mobUpdate(){
  if (!mob || !mob.running) return;
  const seg = mob.segs[mob.idx], m = MOB_MOVES[mob.moves[seg.move]], left = mobLeft();
  // Texte changé seulement si besoin : sinon le lecteur d'écran relirait le mouvement cinq fois par seconde
  const set = (id, txt) => { const el = document.getElementById(id); if (el && el.dataset.v !== txt){ el.dataset.v = txt; el.textContent = txt; } };
  document.getElementById("mob-run").className = "it-run it-" + seg.kind + (mob.paused ? " paused" : "");
  set("mob-title", t("Mouvement {a}/{b}", { a: seg.move + 1, b: mob.moves.length }));
  set("mob-phase", seg.kind === "prep" ? t("Installe-toi") : seg.kind === "rest" ? t("Change de côté")
    : m.two ? t(seg.side === 1 ? "Premier côté" : "Deuxième côté") : t(m.dyn ? "En mouvement" : m.calm ? "Relâche-toi" : "Tiens la position"));
  set("mob-name", t(m.n));
  set("mob-desc", t(m.d));
  set("mob-time", itFmt(Math.ceil(left)));
  document.getElementById("mob-bar").style.width = Math.max(0, Math.min(100, (1 - left / seg.dur) * 100)) + "%";
  const next = MOB_MOVES[mob.moves[seg.move + 1]];
  set("mob-next", next ? t("Ensuite : {x}", { x: t(next.n) }) : t("Dernier mouvement"));
  set("mob-left", t("Reste {x}", { x: itFmt(Math.ceil(left + mob.segs.slice(mob.idx + 1).reduce((s, x) => s + x.dur, 0))) }));
  set("mob-pause", mob.paused ? "▶ " + t("Reprendre") : "⏸ " + t("Pause"));
}

function mobTick(){
  if (!mob || !mob.running || mob.paused) return;
  const now = Date.now();
  let changed = false;
  while (now >= mob.segEndAt){
    if (mob.segs[mob.idx].kind === "work") mob.held += mob.segs[mob.idx].dur;
    if (mob.idx >= mob.segs.length - 1){ mobFinish(); return; }
    mob.idx++;
    mob.segEndAt += mob.segs[mob.idx].dur * 1000;
    changed = true;
  }
  const left = Math.ceil((mob.segEndAt - now) / 1000);
  if (changed){
    // son marqué quand le mouvement commence, plus doux quand il se termine
    const work = mob.segs[mob.idx].kind === "work";
    restBeep(restSoundPref(), work);
    restVibrate(work ? [200, 100, 200] : [150]);
  } else if (left !== mob.lastLeft && left > 0 && left <= 3){
    restBeep(restSoundPref(), false);
  }
  mob.lastLeft = left;
  mobUpdate();
}

function mobTogglePause(){
  if (!mob || !mob.running) return;
  if (mob.paused){
    unlockRestAudio();
    mob.segEndAt = Date.now() + mob.pauseLeft * 1000;
    mob.paused = false;
  } else {
    mob.pauseLeft = mobLeft();
    mob.paused = true;
  }
  mobUpdate();
}

// Passe au mouvement suivant (les deux côtés) ; seul le temps réellement tenu est compté
function mobSkip(){
  if (!mob || !mob.running) return;
  const seg = mob.segs[mob.idx];
  if (seg.kind === "work") mob.held += Math.max(0, seg.dur - mobLeft());
  const next = mob.segs.findIndex(s => s.move > seg.move);
  if (next < 0){ mobFinish(); return; }
  mob.idx = next;
  if (mob.paused) mob.pauseLeft = mob.segs[next].dur;
  else mob.segEndAt = Date.now() + mob.segs[next].dur * 1000;
  mob.lastLeft = null;
  unlockRestAudio();
  mobUpdate();
}

async function mobConfirmStop(){
  if (!mob || !mob.running){ closeMobility(); return; }
  if (await appConfirm(t("Arrêter la routine ?"))) closeMobility();
}

function mobFinish(){
  const planned = mob.segs.reduce((s, x) => s + (x.kind === "work" ? x.dur : 0), 0);
  const counted = mob.held >= planned / 2; // surtout passée : pas comptée
  mobStopTimer();
  mob.done = true;
  if (counted) mobLogAdd(mob.routine.id);
  restBeep(restSoundPref(), true);
  restVibrate([250, 120, 250, 120, 400]);
  mobShow(`${mobTop(mob.routine.ico + " " + t(mob.routine.n), "closeMobility()", "Fermer")}
    <div class="it-setup it-end">
      <div class="it-end-emoji">🧘</div>
      <div class="it-end-title">${t("Routine terminée !")}</div>
      <p class="it-hint">${counted ? t("Bien joué. Reprends tranquillement le cours de ta journée.") : t("Tu as passé une bonne partie des mouvements : cette routine n'est pas comptée.")}</p>
      ${mobCountHtml()}
      ${mob.fromLive ? `<p class="mob-pain" role="note">💾 ${t("N'oublie pas d'enregistrer ta séance.")}</p>` : ""}
      <button type="button" class="it-start mob-close" onclick="closeMobility()">${t(mob.fromLive ? "Revenir à ma séance" : "Fermer")}</button>
      <button type="button" class="it-btn it-wide" onclick="mobStart()">🔁 ${t("Refaire")}</button>
    </div>`);
}

// Appli quittée ou écran éteint : la routine se met en pause (rien ne défile sans toi)
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mob && mob.running && !mob.paused) mobTogglePause();
});
document.addEventListener("keydown", e => {
  const ov = document.getElementById("mob-overlay");
  if (e.key !== "Escape" || !ov || !ov.classList.contains("open") || (mob && mob.running)) return;
  closeMobility();
});

// ---------- proposition en fin de séance ----------
const MOB_UPPER = ["Pectoraux", "Épaules", "Biceps", "Triceps", "Avant-bras"];
const MOB_LOWER = ["Quadriceps", "Ischios", "Fessiers", "Mollets", "Jambes", "Cardio"];
const MOB_BACK = ["Dos", "Abdominaux"];

// muscles : un groupe musculaire par série faite → routine conseillée (null si trop de zones douloureuses)
function mobPick(muscles){
  const c = { haut: 0, bas: 0, dos: 0 };
  muscles.forEach(g => String(g || "").split("/").map(x => x.trim()).forEach(m => {
    if (MOB_UPPER.includes(m)) c.haut++;
    else if (MOB_LOWER.includes(m)) c.bas++;
    else if (MOB_BACK.includes(m)) c.dos++;
  }));
  let id = "entier";
  if (c.bas && !c.haut && !c.dos) id = "bas";
  else if (!c.bas && (c.haut || c.dos)) id = c.dos > c.haut ? "dos" : "haut";
  const order = [id, "entier", "soir"].map(x => MOB_ROUTINES.find(r => r.id === x));
  return order.find(r => mobSafeMoves(r).length >= MOB_MIN_MOVES) || null;
}
function mobSuggestHtml(){
  if (typeof live === "undefined" || !live) return "";
  const muscles = [];
  live.exercises.forEach(e => {
    const g = (libEntryOf(e) || {}).muscle_group || muscleOfExercise(e.name);
    e.loggedSets.filter(s => s.completed).forEach(() => muscles.push(g));
  });
  const r = muscles.length ? mobPick(muscles) : null;
  if (!r) return "";
  return `<button type="button" class="programs-btn mob-suggest" onclick="mobOpenRoutine('${r.id}', true)">
      <div>🧘 ${t("Quelques étirements ?")}<small>${t(r.n)} · ${mobMinutes(mobSafeMoves(r))} · ${t("facultatif")}</small></div>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>
    </button>`;
}
