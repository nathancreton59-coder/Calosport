// « Session cuisine » (Calosport+) : cuisiner plusieurs plats en une fois. Chargé par recettes.html après ingredient-swap.js et rest-sounds.js.
//
// 1. Choix : les plats du plan de la semaine (ou d'autres recettes) et le nombre de parts.
// 2. Guide : une étape à la fois. Une seule personne cuisine ; pendant qu'un plat cuit seul (four, mijotage, eau), on avance un autre plat.
//    Le temps vient du texte des étapes (« mijote 15 min »). Étape suivante = le plat libre auquel il reste le plus de temps.
// 3. Fin : les portions vont dans « Mes plats préparés » (preparedCreate, prepared.js), seulement quand la personne l'enregistre.
// Session gardée 12 h sur l'appareil (localStorage calosport-cook-<id>) : recharger la page ne perd rien, minuteurs compris (heures de fin).

const BC_MAX = 5, BC_KEEP = 12 * 3600e3;
let bc = null, bcTick = null, bcWake = null, bcDlg = null;

// ---------- lecture des étapes ----------
const BC_ALONE = /enfourne|au four|\bfour\b|mijot|couvre|couvert|à l'eau|dans l'eau|eau bouillante|vapeur|repos|au frigo|au congélateur|bain-marie|laisse (cuire|prendre|refroidir|gonfler|tremper)|\boven\b|\bbake|simmer|\bboil|steam|\bcover|\brest\b|fridge|freezer|chill|\bsoak|let .{0,20}(cook|set|cool)/i;
const BC_HANDS = /remu|par face|saut|dor(e|er)\b|grille|saisi|fouett|m[ée]lang(e|eant) (sans|en continu)|stir|per side|each side|\bfry|brown|whisk|sear/i;
const BC_OVEN = /enfourne|au four|\bfour\b|\boven\b|\bbake/i;
// { min (temps noté, minutes), alone (cuit sans surveillance), oven, temp, night }
function bcParse(text){
  const night = /toute la nuit|une nuit|overnight/i.test(text);
  let min = 0;
  // « 2 à 3 min » : le plus long ; « 1 h 30 » ; plusieurs temps dans une étape : le plus long aussi
  for (const m of text.matchAll(/(\d+)\s*(?:(?:à|-|–|to)\s*(\d+)\s*)?(min|h)\b\s*(\d{1,2}(?!\d|\s*(?:°|g|ml|cl)))?/gi)){
    const v = +(m[2] || m[1]);
    min = Math.max(min, m[3].toLowerCase() === "h" ? v * 60 + (+m[4] || 0) : v);
  }
  if (min > 240) min = 240;
  const oven = BC_OVEN.test(text), temp = oven ? +((text.match(/(\d{3})\s*°/) || [])[1]) || null : null;
  return { min, alone: !night && min >= 4 && BC_ALONE.test(text) && (oven || !BC_HANDS.test(text)), oven: oven && min > 0, temp, night };
}
const bcHands = s => s.alone ? 1.5 : Math.max(s.min, 3);          // minutes où on est occupé
const bcLeft = (d, from) => d.steps.slice(from).reduce((n, s) => n + bcHands(s) + (s.alone ? s.min : 0), 0);

// Quel plat avancer ? st = [{ step, until }] ; now en minutes ou millisecondes, même unité que until. Rend l'indice, ou -1 s'il faut attendre.
function bcNext(dishes, st, now){
  const busy = st.map((x, i) => x.until > now && dishes[i].steps[x.step - 1]).filter(s => s && s.oven);
  const free = dishes.map((d, i) => i).filter(i => st[i].step < dishes[i].steps.length && !(st[i].until > now));
  const fits = free.filter(i => { const s = dishes[i].steps[st[i].step]; return !s.oven || busy.every(b => !b.temp || !s.temp || Math.abs(b.temp - s.temp) <= 15); });
  return (fits.length ? fits : []).sort((a, b) => bcLeft(dishes[b], st[b].step) - bcLeft(dishes[a], st[a].step) || a - b)[0] ?? -1;
}
// Durée totale estimée, tout mélangé (minutes)
function bcEstimate(dishes){
  const st = dishes.map(() => ({ step: 0, until: 0 }));
  let now = 0;
  for (let k = 0; k < 500; k++){
    if (st.every((x, i) => x.step >= dishes[i].steps.length)) break;
    const i = bcNext(dishes, st, now);
    if (i < 0){ now = Math.min(...st.map(x => x.until).filter(u => u > now)); continue; }
    const s = dishes[i].steps[st[i].step++];
    now += bcHands(s);
    if (s.alone) st[i].until = now + s.min;
  }
  return Math.round(Math.max(now, ...st.map(x => x.until)));
}
const bcAlone = d => Math.round(d.steps.reduce((n, s) => n + bcHands(s) + (s.alone ? s.min : 0), 0));
const bcDuration = min => { min = Math.max(5, Math.round(min / 5) * 5); return min < 60 ? t("{n} min", { n: min }) : Math.floor(min / 60) + " h" + (min % 60 ? " " + String(min % 60).padStart(2, "0") : ""); };

function bcDish(id, parts){
  const base = ALL().find(r => r.id === id);
  if (!base || !base.etapes.length) return null;
  const r = rpScale(base, parts);
  return { id, parts, name: r.nom, emoji: r.emoji, r, scaled: parts !== base.parts, steps: base.etapes.map(text => ({ text, ...bcParse(text) })) };
}

// ---------- 1. choix des plats ----------
// Plats du plan à partir d'aujourd'hui (déjeuners et dîners), parts additionnées
function bcFromPlan(){
  const out = new Map();
  if (!MP.plan) return out;
  const [y, m, d] = MP.plan.start.split("-").map(Number), today = localISODate();
  MP.plan.days.forEach((day, i) => {
    if (localISODate(new Date(y, m - 1, d + i)) < today) return;
    for (const slot of ["dejeuner", "diner"]){ const x = day[slot]; if (x && ALL().some(r => r.id === x.id && r.etapes.length)) out.set(x.id, (out.get(x.id) || 0) + (+x.portions || 1)); }
  });
  return new Map([...out].map(([k, v]) => [k, Math.min(RP_MAX, Math.ceil(v))]));
}
function bcOpen(){
  if (plusLocked("batch")) return plusAsk("batch");
  const s = bcRead();
  if (s) return bcResumeAsk(s);
  const plan = bcFromPlan(), list = [...plan].map(([id, parts], i) => ({ id, parts, on: i < 3 }));
  let added = "";
  const d = pdOpen("", t("Session cuisine"), { full: true });
  const draw = () => {
    const on = list.filter(x => x.on), dishes = on.map(x => bcDish(x.id, x.parts)).filter(Boolean);
    const all = dishes.reduce((n, x) => n + bcAlone(x), 0), est = bcEstimate(dishes);
    const others = ALL().filter(r => r.cat !== "petit-dej" && r.etapes.length && !recipeLocked(r) && !list.some(x => x.id === r.id) && (r.own || recipeFitsDiet(r, DIET_PREFS)))
      .sort((a, b) => a.nom.localeCompare(b.nom));
    const top = d.scrollTop;
    d.innerHTML = `${pdX()}<h2>👩‍🍳 ${t("Session cuisine")}</h2>
      <p class="sub">${t("Choisis jusqu'à {n} plats. Le guide mélange leurs étapes pour tout cuisiner en une fois.", { n: BC_MAX })}</p>
      ${list.length ? `<ul class="pd-list">${list.map((x, i) => { const r = ALL().find(r => r.id === x.id); return `<li class="bc-pick"><label><input type="checkbox" data-on="${i}" ${x.on ? "checked" : ""}> <span>${r.emoji} ${escHtml(r.nom)}</span></label>
        <span class="pd-step" role="group" aria-label="${escHtml(t("Nombre de parts"))}"><button type="button" data-less="${i}" ${x.parts <= 1 ? "disabled" : ""} aria-label="${t("Une part de moins")}">−</button><b>${x.parts}</b><button type="button" data-more="${i}" ${x.parts >= RP_MAX ? "disabled" : ""} aria-label="${t("Une part de plus")}">+</button></span></li>`; }).join("")}</ul>` : ""}
      <label class="f"><span>${list.length ? t("Ajouter un autre plat") : t("Choisir un plat")}</span><select data-f="add"><option value="">${t("Choisir…")}</option>${others.map(r => `<option value="${escHtml(r.id)}">${escHtml(r.nom)}</option>`).join("")}</select></label>
      ${on.length > BC_MAX ? `<div class="pd-note warn">${t("C'est beaucoup pour une seule fois : garde {n} plats au plus.", { n: BC_MAX })}</div>`
        : dishes.length ? `<div class="pd-note">⏱ ${dishes.length > 1 && all > est + 5 ? t("Environ {x}, au lieu de {y} plat par plat.", { x: bcDuration(est), y: bcDuration(all) }) : t("Environ {x}.", { x: bcDuration(est) })}</div>` : ""}
      <div class="pd-act"><button type="button" class="pd-btn ok" data-a="go" ${dishes.length && on.length <= BC_MAX ? "" : "disabled"}>${t("Commencer à cuisiner")}</button></div>`;
    d.scrollTop = top;
    d.querySelector("[data-f=add]").onchange = e => { const r = ALL().find(x => x.id === e.target.value); if (r){ list.push({ id: r.id, parts: Math.max(r.parts || 1, 2), on: true }); draw(); } };
  };
  d.addEventListener("change", e => { if (e.target.dataset.on){ list[+e.target.dataset.on].on = e.target.checked; draw(); } });
  d.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const i = b.dataset.less ?? b.dataset.more;
    if (i !== undefined){ list[+i].parts += b.dataset.more !== undefined ? 1 : -1; draw(); const n = d.querySelector(`[data-${b.dataset.more !== undefined ? "more" : "less"}="${i}"]`); if (n && !n.disabled) n.focus(); }
    if (b.dataset.a === "go"){
      const pick = list.filter(x => x.on).map(x => ({ id: x.id, parts: x.parts }));
      d.close(); bcStart({ at: Date.now(), list: pick, st: pick.map(() => ({ step: 0, until: 0 })), phase: "ready" });
    }
  });
  draw();
}

// ---------- session gardée ----------
function bcRead(){
  const s = pdRead("cook");
  if (!s || !Array.isArray(s.list) || Date.now() - s.at > BC_KEEP) return null;
  return s.list.every(x => bcDish(x.id, x.parts)) ? s : null;
}
function bcResumeAsk(s){
  const d = pdOpen(`${pdX()}<h2>${t("Session cuisine en cours")}</h2><p>${escHtml(s.list.map(x => ALL().find(r => r.id === x.id).nom).join(", "))}</p>
    <div class="pd-act"><button type="button" class="pd-btn" data-a="new">${t("En commencer une autre")}</button><button type="button" class="pd-btn ok" data-a="go">${t("Reprendre")}</button></div>`, t("Session cuisine en cours"));
  d.addEventListener("click", e => { const a = (e.target.closest("button") || {}).dataset?.a; if (!a) return; d.close(); if (a === "go") bcStart(s); else { pdWrite("cook", null); bcOpen(); } });
}
const bcSave = () => pdWrite("cook", { at: bc.at, list: bc.list, st: bc.st, phase: bc.phase, hold: bc.hold, saved: bc.saved });

// ---------- 2. guide ----------
function bcStart(s){
  bc = { ...s, dishes: s.list.map(x => bcDish(x.id, x.parts)) };
  bcDlg = pdOpen("", t("Session cuisine"), { full: true, cls: "bc", guard: () => bcLeave(), onClose: () => { clearInterval(bcTick); bcLight(false); bcNotif(null); bc = null; bcDlg = null; } });
  bcDlg.addEventListener("click", bcClick);
  bcSave(); bcLight(true); bcDraw();
  clearInterval(bcTick); bcTick = setInterval(bcTime, 500);
}
// Fermer garde la session : on prévient seulement si un minuteur tourne
function bcLeave(){
  if (!bc || !bc.st.some(x => x.until > Date.now())) return true;
  const d = bcDlg;
  appConfirm(t("Un minuteur tourne encore. Si tu fermes, il ne sonnera pas. Ta session reste gardée."), { ok: t("Fermer"), cancel: t("Rester") }).then(y => { if (y && bcDlg === d){ bc.st.forEach(x => { x.rang = true; }); d.close(); } });
  return false;
}
const bcPending = () => bc.st.some((x, i) => x.step < bc.dishes[i].steps.length);
const bcRunning = () => bc.st.map((x, i) => ({ i, x })).filter(o => o.x.until && (o.x.until > Date.now() || o.x.ring)).sort((a, b) => a.x.until - b.x.until);

function bcDraw(){
  if (!bc || !bcDlg) return;
  const now = Date.now(), close = pdX();
  if (bc.phase === "ready"){
    bcDlg.innerHTML = `${close}<h2>${t("Sors tes ingrédients")}</h2><p class="sub">${t("Tout est prêt sur le plan de travail ? Tu gagneras du temps.")}</p>
      ${bc.dishes.map(x => `<h3>${x.emoji} ${escHtml(x.name)} · ${t(x.parts > 1 ? "{n} parts" : "{n} part", { n: x.parts })}</h3><ul class="bc-ing">${x.r.ing.map(i => `<li>${escHtml(i[2])}</li>`).join("")}</ul>`).join("")}
      <div class="pd-act bc-foot"><button type="button" class="pd-btn ok" data-a="cook">${t("C'est parti")}</button></div>`;
    return;
  }
  if (bc.phase === "store") return bcStoreDraw();
  let i = bc.hold != null && bc.st[bc.hold].step < bc.dishes[bc.hold].steps.length && !(bc.st[bc.hold].until > now) ? bc.hold : bcNext(bc.dishes, bc.st, now);
  bc.hold = i >= 0 ? i : null;            // l'étape affichée ne change pas toute seule quand un minuteur se termine
  const done = bc.st.reduce((n, x) => n + x.step, 0), total = bc.dishes.reduce((n, x) => n + x.steps.length, 0);
  const timers = `<div class="bc-timers" role="group" aria-label="${escHtml(t("Minuteurs"))}">${bcRunning().map(({ i, x }) => `<div class="bc-timer" data-t="${i}"><span>${bc.dishes[i].emoji} ${escHtml(bc.dishes[i].name)}</span><b data-left="${i}"></b>
    <button type="button" class="pd-btn small" data-add="${i}">+ 1 min</button><button type="button" class="pd-btn small" data-stop="${i}">${t("C'est prêt")}</button></div>`).join("")}</div>`;
  let main;
  if (i >= 0){
    const x = bc.dishes[i], s = x.steps[bc.st[i].step], own = bc.own && bc.own.i === i ? bc.own : null;
    main = `<div class="bc-step"><div class="bc-dish">${x.emoji} ${escHtml(x.name)}<small>${t("étape {a} sur {b}", { a: bc.st[i].step + 1, b: x.steps.length })}</small></div>
      <p class="bc-text" tabindex="-1">${escHtml(s.text)}</p>
      ${x.scaled ? `<p class="sub">${t("Tu cuisines {n} parts : suis les quantités de ta liste, pas celles de l'étape.", { n: x.parts })} <button type="button" class="bc-link" data-ing="${i}">${t("Voir les quantités")}</button></p><ul class="bc-ing" data-list="${i}" hidden>${x.r.ing.map(k => `<li>${escHtml(k[2])}</li>`).join("")}</ul>` : ""}
      ${own ? `<div class="bc-own" role="timer"><b data-own></b></div>` : ""}</div>
      <div class="pd-act bc-foot">${s.min && !s.alone && !own ? `<button type="button" class="pd-btn" data-a="own">⏱ ${t("Minuteur {n} min", { n: s.min })}</button>` : ""}
      ${s.alone ? `<button type="button" class="pd-btn" data-a="done">${t("Passer sans minuteur")}</button><button type="button" class="pd-btn ok" data-a="timer">⏱ ${t("Lancer {x} et continuer", { x: bcDuration2(s.min) })}</button>` : `<button type="button" class="pd-btn ok" data-a="done">${t("Étape faite")}</button>`}</div>`;
  } else if (bcPending()){
    main = `<div class="bc-step"><p class="bc-text" tabindex="-1">${t("Rien à faire pour l'instant : laisse cuire.")}</p><p class="sub">${t("L'étape suivante s'affiche dès qu'un plat est prêt. Tu peux en profiter pour ranger.")}</p></div>`;
  } else if (bcRunning().length){
    main = `<div class="bc-step"><p class="bc-text" tabindex="-1">${t("Dernières cuissons en cours.")}</p></div><div class="pd-act bc-foot"><button type="button" class="pd-btn" data-a="store">${t("Ranger les portions")}</button></div>`;
  } else { bc.phase = "store"; bcSave(); return bcStoreDraw(); }
  bcDlg.innerHTML = `${close}<h2>${t("Session cuisine")}</h2><div class="bc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${escHtml(t("Avancement"))}"><i style="width:${Math.round(done / total * 100)}%"></i></div>${timers}${main}
    ${done ? `<button type="button" class="bc-link" data-a="back">${t("Revenir à l'étape d'avant")}</button>` : ""}`;
  bcTime(true);
}
const bcDuration2 = min => min < 60 ? t("{n} min", { n: min }) : Math.floor(min / 60) + " h" + (min % 60 ? " " + String(min % 60).padStart(2, "0") : "");
const bcClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return (s >= 3600 ? Math.floor(s / 3600) + ":" + String(Math.floor(s / 60) % 60).padStart(2, "0") : Math.floor(s / 60)) + ":" + String(s % 60).padStart(2, "0"); };

function bcTime(quiet){
  if (!bc || !bcDlg || bc.phase !== "cook") return;
  const now = Date.now();
  let redraw = false;
  bc.st.forEach((x, i) => {
    if (x.until && x.until <= now && !x.rang){ x.rang = true; x.ring = true; redraw = true; bcRing(); }
    const el = bcDlg.querySelector(`[data-left="${i}"]`);
    if (el){ el.textContent = x.until > now ? bcClock(x.until - now) : t("C'est prêt !"); el.parentElement.classList.toggle("ring", x.until <= now); }
  });
  if (bc.own){
    const el = bcDlg.querySelector("[data-own]"), left = bc.own.until - now;
    if (el) el.textContent = left > 0 ? bcClock(left) : t("Terminé !");
    if (left <= 0 && !bc.own.rang){ bc.own.rang = true; bcRing(); }
  }
  if (redraw && quiet !== true){ bcSave(); bcDraw(); }
}
function bcRing(){ try { if (!document.hidden){ restBeep(restSoundPref(), true); if (navigator.vibrate) navigator.vibrate([250, 120, 250, 120, 400]); } } catch (e){} }

function bcAdvance(i, timer){
  const x = bc.st[i], s = bc.dishes[i].steps[x.step];
  (bc.hist = bc.hist || []).push({ i, until: x.until });
  x.step++; x.ring = false; x.rang = false; x.until = timer ? Date.now() + s.min * 60e3 : 0;
  bc.hold = null; bc.own = null;
  // Après une étape de courte durée, on reste sur le même plat s'il est libre et aussi urgent : bcNext décide
  bcSave(); bcDraw(); bcFocus();
}
const bcFocus = () => { const p = bcDlg && bcDlg.querySelector(".bc-text"); if (p) p.focus({ preventScroll: true }); if (bcDlg) bcDlg.scrollTop = 0; };
function bcClick(e){
  const b = e.target.closest("button"); if (!b || !bc) return;
  const d = b.dataset;
  try { unlockRestAudio(); } catch (x){}
  if (d.ing){ const l = bcDlg.querySelector(`[data-list="${d.ing}"]`); l.hidden = !l.hidden; return; }
  if (d.add){ const x = bc.st[+d.add]; x.until = Math.max(x.until, Date.now()) + 60e3; x.ring = false; x.rang = false; if (bc.hold === +d.add) bc.hold = null; bcSave(); bcDraw(); return; }
  if (d.stop){ const x = bc.st[+d.stop]; x.until = 0; x.ring = false; bcSave(); bcDraw(); return; }
  if (d.a === "cook"){ bc.phase = "cook"; if (typeof autoAskRestNotif === "function") autoAskRestNotif(); bcSave(); bcDraw(); bcFocus(); }
  else if (d.a === "timer") bcAdvance(bc.hold, true);
  else if (d.a === "done") bcAdvance(bc.hold, false);
  else if (d.a === "own"){ const s = bc.dishes[bc.hold].steps[bc.st[bc.hold].step]; bc.own = { i: bc.hold, until: Date.now() + s.min * 60e3 }; bcDraw(); }
  else if (d.a === "back"){
    const h = (bc.hist || []).pop(), i = h ? h.i : bc.st.reduce((best, x, k) => x.step > bc.st[best].step ? k : best, 0);
    if (bc.st[i].step){ bc.st[i].step--; bc.st[i].until = 0; bc.st[i].ring = false; bc.hold = i; bc.own = null; bcSave(); bcDraw(); bcFocus(); }
  }
  else if (d.a === "store"){ bc.phase = "store"; bcSave(); bcDraw(); }
  else if (d.a === "save") bcStore(b);
  else if (d.a === "end"){ pdWrite("cook", null); bc.st.forEach(x => { x.until = 0; }); bcDlg.close(); }
  else if (d.pless || d.pmore){ const i = +(d.pless ?? d.pmore); bc.keep[i] = Math.min(RP_MAX, Math.max(0, bc.keep[i] + (d.pmore ? 1 : -1))); bcStoreDraw(); }
}

// ---------- 3. portions dans « Mes plats préparés » ----------
function bcStoreDraw(msg){
  bc.keep = bc.keep || bc.dishes.map(x => x.parts); bc.saved = bc.saved || [];
  const left = bc.dishes.some((x, i) => !bc.saved.includes(i) && bc.keep[i] > 0), all = bc.dishes.every((x, i) => bc.saved.includes(i));
  bcDlg.innerHTML = `${pdX()}<h2>🎉 ${t("Tout est cuisiné !")}</h2>
    <p class="sub">${t("Combien de parts gardes-tu de chaque plat ? Enlève celles que tu manges tout de suite.")}</p>
    <ul class="pd-list">${bc.dishes.map((x, i) => `<li><span>${x.emoji} ${escHtml(x.name)}<small>${formatEnergy(perPortion(x.r).kcal)} ${t("par part")}</small></span>${bc.saved.includes(i) ? `<span>✓ ${t("Rangé")}</span>` : `<span class="pd-step" role="group" aria-label="${escHtml(t("Parts à garder : {x}", { x: x.name }))}">
      <button type="button" data-pless="${i}" ${bc.keep[i] <= 0 ? "disabled" : ""} aria-label="${t("Une part de moins")}">−</button><b>${bc.keep[i]}</b><button type="button" data-pmore="${i}" aria-label="${t("Une part de plus")}">+</button></span>`}</li>`).join("")}</ul>
    <div class="pd-note">❄️ ${t("Mets les plats au frigo dans les 2 heures. Garde-les 3 jours au plus, et congèle le reste.")}</div>
    ${msg ? `<div class="pd-note warn" role="alert">${escHtml(msg)}</div>` : ""}
    <div class="pd-act">${all || !left ? `<button type="button" class="pd-btn ok" data-a="end">${t("Terminer")}</button>` : `<button type="button" class="pd-btn" data-a="end">${t("Ne rien ranger")}</button><button type="button" class="pd-btn ok" data-a="save">🍱 ${t("Ranger dans mes plats préparés")}</button>`}</div>`;
}
async function bcStore(btn){
  btn.disabled = true;
  let err = null;
  for (let i = 0; i < bc.dishes.length; i++){
    const x = bc.dishes[i], n = bc.keep[i];
    if (bc.saved.includes(i) || n <= 0) continue;
    const m = perPortion(x.r), r = x.r, en = r.own ? r.nomEn : !r.from && typeof RECIPES_EN !== "undefined" && RECIPES_EN[r.id] ? RECIPES_EN[r.id][0] : null;
    err = await preparedCreate(r.nomFr || r.nom, "recette", n, { kcal: m.kcal, p: m.p, g: m.g, l: m.l, w: m.plate }, en);
    if (!bc) return;                       // fenêtre fermée pendant l'envoi
    if (err) break;                        // ce qui est déjà rangé n'est pas renvoyé
    bc.saved.push(i); bcSave();
  }
  if (err){ console.error("Session cuisine", err); return bcStoreDraw(t("Tout n'a pas pu être rangé. Vérifie ta connexion et réessaie.")); }
  pdWrite("cook", null); bcDlg.close();
  pdToast(t("C'est rangé : retrouve tes portions dans Nutrition, « Mes plats préparés »."));
}

// ---------- écran allumé, alerte écran éteint ----------
async function bcLight(on){
  try {
    if (!on){ const w = bcWake; bcWake = null; if (w) await w.release(); return; }
    if (!("wakeLock" in navigator) || document.hidden || (bcWake && !bcWake.released)) return;
    const w = await navigator.wakeLock.request("screen");
    if (!bc) await w.release(); else bcWake = w;
  } catch (e){}
}
// Le service worker ne garde un minuteur que 10 minutes au plus (sw.js) : au-delà, le téléphone peut ne pas sonner
async function bcNotif(at){
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && reg.active) reg.active.postMessage(at ? { type: "rest-timer", at: at.until, title: t("C'est prêt !"), body: at.name, tag: "calosport-cook", url: "recettes.html?tab=plan" } : { type: "rest-cancel" });
  } catch (e){}
}
document.addEventListener("visibilitychange", () => {
  if (!bc) return;
  if (document.hidden){
    const now = Date.now(), x = bcRunning().filter(o => o.x.until > now && o.x.until - now <= 6e5)[0];
    if (x) bcNotif({ until: x.x.until, name: bc.dishes[x.i].name });
  } else { bcNotif(null); bcLight(true); bcTime(); }
});
