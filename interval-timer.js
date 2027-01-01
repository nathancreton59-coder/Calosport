// Calosport — chrono d'intervalles HIIT / EMOM / Tabata (page Sport, chantier 16).
// Plein écran : préparation 10 s, puis effort / repos sur plusieurs tours. Bips avec le son choisi dans
// Réglages → Séance (calosport-rest-sound, fonctions restBeep / unlockRestAudio de rest-sounds.js),
// vibration, écran gardé allumé (Wake Lock) et notification de fin si l'écran est éteint (comme le repos).
// Le décompte s'appuie sur des heures de fin (pas sur un compteur), pour rester juste en arrière-plan.
// Ouvert depuis Sport (bouton « ⏱ Chrono d'intervalles ») ou depuis la séance en cours : pour un exercice de
// cardio, la durée d'effort peut alors être notée dans la première série pas encore validée.

const IT_PRESETS = {
  tabata: { work: 20, rest: 10, rounds: 8 },
  emom: { work: 60, rest: 0, rounds: 10 },
  hiit: { work: 40, rest: 20, rounds: 10 },
};
const IT_PREP = 10;
let it = null; // état du chrono

function itFmt(sec){
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
function itClamp(v, min, max, def){
  v = parseInt(v, 10);
  return isNaN(v) ? def : Math.min(max, Math.max(min, v));
}

function itOverlay(){
  let ov = document.getElementById("it-overlay");
  if (!ov){
    ov = document.createElement("div");
    ov.id = "it-overlay";
    ov.className = "it-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "Chrono d'intervalles");
    document.body.appendChild(ov);
  }
  return ov;
}

// fromLive : ouvert depuis la séance en cours (exercice affiché)
function openIntervalTimer(fromLive){
  const exo = fromLive && typeof live !== "undefined" && live && live.exercises ? live.exercises[live.currentExoIndex] : null;
  it = { mode: "tabata", ...IT_PRESETS.tabata, cardioExoIdx: exo && exo.cardio ? live.currentExoIndex : null, exoName: exo ? exo.name : "" };
  itOverlay().classList.add("open");
  document.body.style.overflow = "hidden";
  itRenderSetup();
}

function closeIntervalTimer(){
  itStop();
  const ov = document.getElementById("it-overlay");
  if (ov){ ov.classList.remove("open"); ov.innerHTML = ""; }
  // la séance en cours garde son propre blocage du défilement
  const liveOpen = document.getElementById("live-overlay");
  if (!liveOpen || !liveOpen.classList.contains("open")) document.body.style.overflow = "";
  it = null;
}

// ---------- réglage ----------
function itTotal(){
  if (it.fixed) return it.fixed.reduce((n, s) => n + s.dur, 0);
  return it.rounds * it.work + Math.max(0, it.rounds - 1) * it.rest;
}

function itRenderSetup(){
  const ov = itOverlay();
  const chip = (m, lbl) => `<button type="button" class="it-chip${it.mode === m ? " active" : ""}" onclick="itSetMode('${m}')">${lbl}</button>`;
  const field = (key, lbl, step, min, max) => `
    <div class="it-field">
      <div class="it-field-lbl">${lbl}</div>
      <div class="it-stepper">
        <button type="button" class="it-step" aria-label="${t("Diminuer")}" onclick="itStep('${key}', -${step}, ${min}, ${max})">−</button>
        <input type="text" inputmode="numeric" id="it-${key}" value="${it[key]}" aria-label="${lbl}" onchange="itSetField('${key}', this.value, ${min}, ${max})">
        <button type="button" class="it-step" aria-label="${t("Augmenter")}" onclick="itStep('${key}', ${step}, ${min}, ${max})">+</button>
      </div>
    </div>`;
  // Séance toute faite (programme de course, run-program.js) : rien à régler
  const hint = it.fixed ? "" : it.mode === "emom"
    ? "Chaque minute : fais tes répétitions, puis récupère jusqu'à la minute suivante."
    : it.mode === "tabata" ? "Tabata : 20 s d'effort à fond, 10 s de repos, 8 tours." : "Règle l'effort, le repos et le nombre de tours.";
  ov.innerHTML = `
    <div class="it-top">
      <button type="button" class="it-close btn-reset" aria-label="Fermer" onclick="closeIntervalTimer()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
      <div class="it-title">⏱ Chrono d'intervalles</div>
    </div>
    <div class="it-setup">
      ${it.exoName ? `<div class="it-exo" translate="no">${escHtml(nameEn(it.exoName))}</div>` : ""}
      ${it.fixed ? `<div class="it-exo" translate="no">${escHtml(it.title)}</div><p class="it-hint" translate="no">${escHtml(it.intro)}</p><p class="it-hint">Garde l'écran allumé : un signal t'annonce chaque étape.</p>` : `<div class="it-chips">${chip("tabata", "Tabata")}${chip("emom", "EMOM")}${chip("hiit", "HIIT")}${chip("perso", "Personnalisé")}</div>
      <p class="it-hint">${hint}</p>
      ${it.mode === "emom"
        ? field("rounds", "Minutes", 1, 1, 60)
        : field("work", "Effort (s)", 5, 5, 600) + field("rest", "Repos (s)", 5, 0, 600) + field("rounds", "Tours", 1, 1, 50)}`}
      <div class="it-total">${t("Durée totale : {x}", { x: itFmt(itTotal()) })}</div>
      <button type="button" class="it-start" onclick="itStart()">▶ Démarrer</button>
    </div>`;
}

function itSetMode(m){
  it.mode = m;
  if (IT_PRESETS[m]) Object.assign(it, IT_PRESETS[m]);
  itRenderSetup();
}
function itSetField(key, val, min, max){
  it[key] = itClamp(val, min, max, it[key]);
  if (it.mode !== "emom") it.mode = "perso";
  itRenderSetup();
}
function itStep(key, delta, min, max){
  itSetField(key, it[key] + delta, min, max);
}

// ---------- déroulé ----------
// Temps compté : l'effort ; pour une séance toute faite, tout sauf la préparation
const itCounts = seg => seg.kind === "work" || (!!it.fixed && seg.kind !== "prep");
// Liste des étapes : préparation, puis effort / repos par tour (pas de repos après le dernier tour)
function itBuildSegments(){
  const segs = [{ kind: "prep", dur: IT_PREP, round: 0 }];
  if (it.fixed) return [...segs, ...it.fixed];
  for (let r = 1; r <= it.rounds; r++){
    segs.push({ kind: "work", dur: it.work, round: r });
    if (it.rest > 0 && r < it.rounds) segs.push({ kind: "rest", dur: it.rest, round: r });
  }
  return segs;
}

function itStart(){
  unlockRestAudio();
  it.segs = itBuildSegments();
  it.idx = 0;
  it.segEndAt = Date.now() + it.segs[0].dur * 1000;
  it.paused = false;
  it.lastLeft = null;
  it.workDone = 0; // secondes d'effort terminées
  it.done = false;
  itAskNotif();
  itWakeLock(true);
  itRenderRun();
  clearInterval(it.timer);
  it.timer = setInterval(itTick, 200);
  itTick();
}

function itStop(){
  if (!it) return;
  clearInterval(it.timer);
  it.timer = null;
  itWakeLock(false);
  itNotifyCancel();
}

function itPhaseLabel(seg){
  if (seg.label) return seg.label;
  if (it.mode === "emom" && seg.kind === "work") return t("Minute {n}", { n: seg.round });
  return seg.kind === "prep" ? t("Prépare-toi") : seg.kind === "work" ? t("Effort") : t("Repos");
}

function itRenderRun(){
  const ov = itOverlay();
  const seg = it.segs[it.idx];
  ov.innerHTML = `
    <div class="it-top">
      <button type="button" class="it-close btn-reset" aria-label="Arrêter" onclick="itConfirmStop()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
      <div class="it-title" id="it-round"></div>
    </div>
    <div class="it-run it-${seg.kind}" id="it-run">
      <div class="it-phase" id="it-phase" aria-live="polite"></div>
      <div class="it-time" id="it-time">0:00</div>
      <div class="it-bar"><div class="it-bar-fill" id="it-bar"></div></div>
      <div class="it-left" id="it-left"></div>
      <div class="it-actions">
        <button type="button" class="it-btn" id="it-pause" onclick="itTogglePause()">⏸ Pause</button>
        <button type="button" class="it-btn" onclick="itSkip()">⏭ Passer</button>
      </div>
    </div>`;
  itUpdateUI();
}

function itUpdateUI(){
  if (!it || !it.segs) return;
  const seg = it.segs[it.idx];
  const left = it.paused ? it.pauseLeft : Math.max(0, (it.segEndAt - Date.now()) / 1000);
  const run = document.getElementById("it-run");
  if (!run) return;
  run.className = "it-run it-" + seg.kind + (it.paused ? " paused" : "");
  document.getElementById("it-phase").textContent = itPhaseLabel(seg);
  document.getElementById("it-time").textContent = itFmt(Math.ceil(left));
  document.getElementById("it-bar").style.width = Math.max(0, Math.min(100, (1 - left / seg.dur) * 100)) + "%";
  document.getElementById("it-round").textContent = seg.round ? t("Tour {a}/{b}", { a: seg.round, b: it.rounds }) : it.title || t("Chrono d'intervalles");
  const remainAll = left + it.segs.slice(it.idx + 1).reduce((s, x) => s + x.dur, 0);
  document.getElementById("it-left").textContent = t("Reste {x}", { x: itFmt(Math.ceil(remainAll)) });
  document.getElementById("it-pause").textContent = it.paused ? "▶ " + t("Reprendre") : "⏸ " + t("Pause");
}

function itTick(){
  if (!it || !it.segs || it.paused || it.done) return;
  const now = Date.now();
  // Plusieurs étapes peuvent être passées si la page a été ralentie en arrière-plan
  let changed = false;
  while (now >= it.segEndAt){
    if (itCounts(it.segs[it.idx])) it.workDone += it.segs[it.idx].dur;
    if (it.idx >= it.segs.length - 1){ itFinish(); return; }
    it.idx++;
    it.segEndAt += it.segs[it.idx].dur * 1000;
    changed = true;
  }
  const left = Math.ceil((it.segEndAt - now) / 1000);
  if (changed && !document.hidden){
    // changement d'étape : signal fort au début de l'effort, plus doux au début du repos
    const kind = it.segs[it.idx].kind;
    restBeep(restSoundPref(), kind === "work");
    restVibrate(kind === "work" ? [200, 100, 200] : [150]);
  } else if (left !== it.lastLeft && left > 0 && left <= 3 && !document.hidden){
    restBeep(restSoundPref(), false);
  }
  it.lastLeft = left;
  itUpdateUI();
}

function itTogglePause(){
  if (!it || !it.segs) return;
  if (it.paused){
    it.segEndAt = Date.now() + it.pauseLeft * 1000;
    it.paused = false;
    itWakeLock(true);
  } else {
    it.pauseLeft = Math.max(0, (it.segEndAt - Date.now()) / 1000);
    it.paused = true;
    itNotifyCancel();
  }
  itUpdateUI();
}

// Passe à l'étape suivante (l'effort passé n'est compté que pour le temps réellement fait)
function itSkip(){
  if (!it || !it.segs) return;
  const seg = it.segs[it.idx];
  const left = it.paused ? it.pauseLeft : Math.max(0, (it.segEndAt - Date.now()) / 1000);
  if (itCounts(seg)) it.workDone += Math.max(0, seg.dur - left);
  if (it.idx >= it.segs.length - 1){ itFinish(); return; }
  it.idx++;
  if (it.paused) it.pauseLeft = it.segs[it.idx].dur;
  else it.segEndAt = Date.now() + it.segs[it.idx].dur * 1000;
  it.lastLeft = null;
  unlockRestAudio();
  itUpdateUI();
}

async function itConfirmStop(){
  if (!it || !it.segs || it.done){ closeIntervalTimer(); return; }
  if (await appConfirm(t("Arrêter le chrono ?"))) closeIntervalTimer();
}

function itFinish(){
  it.done = true;
  clearInterval(it.timer);
  it.timer = null;
  itWakeLock(false);
  if (document.hidden) itNotifyNow();
  else { restBeep(restSoundPref(), true); restVibrate([250, 120, 250, 120, 400]); itNotifyCancel(); }
  const ov = itOverlay();
  const min = Math.round(it.workDone / 6) / 10;
  const canSave = it.cardioExoIdx != null && typeof live !== "undefined" && live && it.workDone >= 1
    && live.exercises[it.cardioExoIdx] && live.exercises[it.cardioExoIdx].loggedSets.some(s => !s.completed);
  ov.innerHTML = `
    <div class="it-top">
      <button type="button" class="it-close btn-reset" aria-label="Fermer" onclick="closeIntervalTimer()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
      <div class="it-title">⏱ Chrono d'intervalles</div>
    </div>
    <div class="it-setup it-end">
      <div class="it-end-emoji">🎉</div>
      <div class="it-end-title">Terminé !</div>
      <p class="it-hint">${t("{x} d'effort", { x: itFmt(it.workDone) })}</p>
      ${canSave ? `<button type="button" class="it-start" onclick="itSaveCardio()">${t("Noter {x} min dans la séance", { x: String(min).replace(".", window.i18nLang === "en" ? "." : ",") })}</button>` : ""}
      <button type="button" class="it-btn it-wide" onclick="itRenderSetup()">🔁 Refaire</button>
      <button type="button" class="it-btn it-wide" onclick="closeIntervalTimer()">Fermer</button>
    </div>`;
}

// Recopie la durée d'effort dans la première série pas encore validée de l'exercice de cardio en cours
function itSaveCardio(){
  const idx = it.cardioExoIdx, sec = Math.round(it.workDone);
  closeIntervalTimer();
  if (!live || live.currentExoIndex !== idx || live.phase !== "log") return;
  const exo = live.exercises[idx];
  const setIdx = exo.loggedSets.findIndex(s => !s.completed);
  if (setIdx < 0) return;
  exo.loggedSets[setIdx].duration_sec = sec;
  const row = document.getElementById("set-row-" + setIdx);
  const inp = row && row.querySelector(".set-dur");
  if (inp){
    inp.value = Math.round(sec / 6) / 10;
    if (typeof updateLivePace === "function") updateLivePace(setIdx);
    inp.focus();
  }
}

// ---------- écran allumé (Wake Lock) ----------
async function itWakeLock(on){
  try {
    if (!on){ if (it && it.wake){ await it.wake.release(); } if (it) it.wake = null; return; }
    if (!("wakeLock" in navigator) || !it || (it.wake && !it.wake.released)) return;
    it.wake = await navigator.wakeLock.request("screen");
  } catch (e) {}
}

// ---------- écran éteint : notification de fin ----------
function itAskNotif(){
  if (typeof autoAskRestNotif === "function") autoAskRestNotif();
}
function itEndText(){
  return { title: t("Chrono terminé") + " 🎉", body: t("{x} d'effort", { x: itFmt(it.workDone + itWorkLeft()) }) };
}
// Effort encore à venir (pour le texte préparé à l'avance par le service worker)
function itWorkLeft(){
  if (!it || !it.segs) return 0;
  let s = 0;
  for (let i = it.idx; i < it.segs.length; i++) if (itCounts(it.segs[i])) s += it.segs[i].dur;
  return s;
}
async function itNotifySchedule(){
  if (!it || !it.segs || it.paused || it.done || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active) return;
    const endAt = it.segEndAt + it.segs.slice(it.idx + 1).reduce((s, x) => s + x.dur * 1000, 0);
    const txt = itEndText();
    reg.active.postMessage({ type: "rest-timer", at: endAt, title: txt.title, body: txt.body, tag: "calosport-interval" });
  } catch (e) {}
}
async function itNotifyNow(){
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    if (reg.active) reg.active.postMessage({ type: "rest-cancel" });
    const already = (await reg.getNotifications({ tag: "calosport-interval" })).length > 0;
    await reg.showNotification(t("Chrono terminé") + " 🎉", {
      body: t("{x} d'effort", { x: itFmt(it.workDone) }),
      icon: "calosport-icon-192.png?v=4", badge: "calosport-badge-96.png?v=4", tag: "calosport-interval",
      renotify: false, silent: already, vibrate: [250, 120, 250, 120, 400], requireInteraction: true, data: { url: "sport.html" },
    });
  } catch (e) {}
}
async function itNotifyCancel(){
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    if (reg.active) reg.active.postMessage({ type: "rest-cancel" });
    (await reg.getNotifications({ tag: "calosport-interval" })).forEach(n => n.close());
  } catch (e) {}
}

document.addEventListener("visibilitychange", () => {
  if (!it || !it.segs || it.done) return;
  if (document.hidden) itNotifySchedule();
  else { itNotifyCancel(); if (!it.paused) itWakeLock(true); itTick(); }
});
