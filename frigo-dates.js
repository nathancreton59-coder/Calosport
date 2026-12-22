// Calosport — dates de péremption dans « Mon frigo » (page Recettes, chantier 68).
// Date facultative par aliment coché, de deux sortes :
//   "dlc" = « à consommer jusqu'au » (dernier jour compris) : une fois dépassée, l'aliment n'est plus proposé, on dit de le jeter ;
//   "ddm" = « de préférence avant » : souvent encore bon après, il reste proposé en demandant de vérifier.
// Dans le doute (sorte absente ou inconnue) : "dlc".
// Rangé avec les cases cochées (calosport-frigo-<id>, sur l'appareil, rien d'envoyé) : [ "poulet", "riz", { k: "poulet", d: "2026-12-24", t: "dlc" } ].
// Un jour est gardé tel qu'écrit sur l'emballage (AAAA-MM-JJ, sans heure ni fuseau) et comparé au jour de l'appareil.
// Chargé avant frigo.js, dont il utilise FRIGO, frigoName, frigoSave, frigoLoad, renderFrigo, frigoMissing.

const FD_SOON = 3;    // « à cuisiner en premier » : 3 jours ou moins
const FD_BOOST = 8;   // recettes remontées en tête, au plus (les autres gardent leur ordre)
let FRIGO_DATES = {}; // clé → { d, t }
let fdOpenKey = null, fdNewType = "dlc", fdToday = null;

// Jours du calendrier en nombre entier : pas de décalage au changement d'heure
const fdNum = iso => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const fdIso = n => new Date(n * 864e5).toISOString().slice(0, 10);
const fdIsDate = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(fdNum(v)) && fdIso(fdNum(v)) === v;
const fdIn = days => fdIso(fdNum(localISODate()) + days);
const fdDays = k => fdNum(FRIGO_DATES[k].d) - fdNum(localISODate());

// null (pas de date) | "later" | "soon" (à cuisiner en premier) | "expired" (à jeter)
function fdState(k){
  const x = FRIGO_DATES[k];
  if (!x) return null;
  const n = fdDays(k);
  if (n < 0 && x.t !== "ddm") return "expired";
  return n <= FD_SOON ? "soon" : "later";
}
const fdByDate = (a, b) => fdDays(a) - fdDays(b) || frigoName(a).localeCompare(frigoName(b));
const fdList = state => Object.keys(FRIGO_DATES).filter(k => fdState(k) === state).sort(fdByDate);

// Lecture / écriture : appelées par frigoLoad et frigoSave (frigo.js)
function fdRead(list){
  FRIGO_DATES = {};
  list.forEach(x => {
    if (x && typeof x === "object" && FRIGO.has(x.k) && fdIsDate(x.d)) FRIGO_DATES[x.k] = { d: x.d, t: x.t === "ddm" ? "ddm" : "dlc" };
  });
}
const fdWrite = () => Object.keys(FRIGO_DATES).map(k => ({ k, ...FRIGO_DATES[k] }));

function fdDateText(iso){
  const [y, m, d] = iso.split("-").map(Number);
  const o = { weekday: "short", day: "numeric", month: "short" };
  if (y !== new Date().getFullYear()) o.year = "numeric";
  return new Date(y, m - 1, d, 12).toLocaleDateString("fr-FR", o);
}
function fdText(k){
  const n = fdDays(k), x = fdDateText(FRIGO_DATES[k].d);
  if (n < 0) return t("Date dépassée ({x})", { x });
  if (n === 0) return FRIGO_DATES[k].t === "ddm" ? t("Aujourd'hui") : t("Aujourd'hui, dernier jour");
  if (n === 1) return t("Demain");
  return t("Dans {n} jours", { n }) + " (" + x + ")";
}

// ---------- blocs « À jeter » et « À cuisiner en premier » ----------
function renderFrigoDates(){
  fdToday = localISODate();
  const el = document.getElementById("fr-first");
  if (!el) return;
  const row = (k, note, done) => `<div class="fd-row" data-k="${k}">
      <span class="fd-what"><b translate="no">${escHtml(frigoName(k))}</b><span class="fd-when" translate="no">${escHtml(fdText(k))}</span>${note ? `<span class="fd-note">${note}</span>` : ""}</span>
      <span class="fd-acts"><button type="button" class="mp-mini" onclick="fdOpen('${k}')">Modifier la date</button><button type="button" class="mp-mini" onclick="fdRemoveFood('${k}')">${done}</button></span>
    </div>`;
  const bad = fdList("expired"), soon = fdList("soon");
  el.innerHTML = (bad.length ? `<section class="fd-box bad"><h2 class="fd-title">🚫 À jeter</h2>
      <p class="fd-intro">La date « à consommer jusqu'au » est dépassée : ne le mange pas et ne le cuisine pas, même s'il a l'air bon.</p>
      ${bad.map(k => row(k, "", "Je l'ai jeté")).join("")}</section>` : "")
    + (soon.length ? `<section class="fd-box"><h2 class="fd-title">⏳ À cuisiner en premier</h2>
      <p class="fd-intro">Les recettes qui utilisent ces aliments passent en tête de la liste plus bas.</p>
      ${soon.map(k => row(k, fdDays(k) < 0 ? "« De préférence avant » : souvent encore bon. Vérifie l'emballage, l'aspect et l'odeur ; au moindre doute, jette-le." : "", "Je n'en ai plus")).join("")}</section>` : "");
}
function fdRemoveFood(k){
  FRIGO.delete(k); delete FRIGO_DATES[k];
  frigoSave(); renderFrigo();
}

// ---------- classement des recettes ----------
// Remonte au plus FD_BOOST recettes, à tour de rôle pour chaque aliment pressé (le plus pressé d'abord),
// puis laisse le classement habituel. list est déjà classée par ingrédients manquants.
function fdBoost(list){
  const soon = fdList("soon");
  list.forEach(x => { x.first = soon.filter(k => x.keys.includes(k)); });
  if (!soon.length) return list;
  const top = new Set();
  for (let added = true; added && top.size < FD_BOOST;){
    added = false;
    for (const k of soon){
      const x = top.size < FD_BOOST && list.find(y => !top.has(y) && y.first.includes(k));
      if (x){ top.add(x); added = true; }
    }
  }
  return [...list.filter(x => top.has(x)), ...list.filter(x => !top.has(x))];
}
const fdBadge = x => x.first && x.first.length
  ? `<span class="fd-badge">⏳ <span>${t("À utiliser vite : {x}", { x: `<span translate="no">${x.first.map(k => escHtml(frigoName(k))).join(", ")}</span>` })}</span></span>` : "";

// ---------- fenêtre des dates ----------
function fdOpen(k){
  fdOpenKey = k && FRIGO.has(k) ? k : null;
  fdNewType = "dlc";
  renderFdSheet();
  const o = document.getElementById("fd-overlay");
  o.classList.add("open");
  const row = fdOpenKey && o.querySelector(".fd-food.open");
  if (row) row.scrollIntoView({ block: "nearest" });
  (row ? row.querySelector(".fd-food-btn") : o.querySelector(".rec-close")).focus();
}
function fdClose(){
  document.getElementById("fd-overlay").classList.remove("open");
  fdOpenKey = null;
  const b = document.getElementById("fd-btn");
  if (b) b.focus();
}
function fdRowText(k){
  return FRIGO_DATES[k] ? `${fdText(k)} · ${t(FRIGO_DATES[k].t === "ddm" ? "De préférence avant" : "À consommer jusqu'au")}` : t("Pas de date");
}
function renderFdSheet(){
  const el = document.getElementById("fd-list");
  if (!el) return;
  if (!FRIGO.size){ el.innerHTML = `<div class="empty-state">Coche ce que tu as dans ton frigo et tes placards.</div>`; return; }
  const keys = [...FRIGO].sort((a, b) => !FRIGO_DATES[a] - !FRIGO_DATES[b] || (FRIGO_DATES[a] ? fdByDate(a, b) : frigoName(a).localeCompare(frigoName(b))));
  el.innerHTML = keys.map(k => {
    const open = k === fdOpenKey, x = FRIGO_DATES[k], type = x ? x.t : fdNewType;
    const quick = (n, label) => `<button type="button" class="rec-chip small" data-n="${n}" aria-pressed="${!!x && fdDays(k) === n}" onclick="fdSet('${k}', fdIn(${n}))">${label}</button>`;
    return `<div class="fd-food${open ? " open" : ""}" data-k="${k}">
      <button type="button" class="fd-food-btn btn-reset" aria-expanded="${open}" onclick="fdToggleRow('${k}')">
        <b translate="no">${escHtml(frigoName(k))}</b><span class="fd-state ${fdState(k) || ""}" translate="no">${escHtml(fdRowText(k))}</span></button>
      ${open ? `<div class="fd-edit">
        <div class="fd-label">Que dit l'emballage ?</div>
        <div class="fd-chips" role="group" aria-label="Que dit l'emballage ?">
          <button type="button" class="rec-chip small" data-t="dlc" aria-pressed="${type === "dlc"}" onclick="fdSetType('${k}', 'dlc')">À consommer jusqu'au</button>
          <button type="button" class="rec-chip small" data-t="ddm" aria-pressed="${type === "ddm"}" onclick="fdSetType('${k}', 'ddm')">De préférence avant</button></div>
        <div class="fd-hint">Pas sûr, ou rien d'écrit ? Garde « À consommer jusqu'au » : c'est le plus prudent.</div>
        <div class="fd-label">Quelle date ?</div>
        <div class="fd-chips">${quick(1, "Demain")}${quick(3, "Dans 3 jours")}${quick(7, "Dans 1 semaine")}</div>
        <div class="fd-pick"><input type="date" class="rf-input" aria-label="Choisir une date" value="${x ? x.d : ""}" onchange="fdPick('${k}', this.value)">
          ${x ? `<button type="button" class="mp-mini" onclick="fdSet('${k}', null)">Enlever la date</button>` : ""}</div>
      </div>` : ""}
    </div>`;
  }).join("");
}
// Redessine la fenêtre en gardant le bouton utilisé sous le clavier / lecteur d'écran
function fdRedraw(k, sel){
  renderFdSheet();
  const b = document.querySelector(`.fd-food[data-k="${k}"] ${sel}`);
  if (b) b.focus({ preventScroll: true });
}
function fdToggleRow(k){ fdOpenKey = fdOpenKey === k ? null : k; fdNewType = "dlc"; fdRedraw(k, ".fd-food-btn"); }
function fdSetType(k, type){
  fdNewType = type;
  if (FRIGO_DATES[k]){ FRIGO_DATES[k].t = type; fdSaved(); }
  fdRedraw(k, `[data-t="${type}"]`);
}
function fdSet(k, iso){
  if (!FRIGO.has(k)) return;
  const n = iso ? fdNum(iso) - fdNum(localISODate()) : null;
  if (iso) FRIGO_DATES[k] = { d: iso, t: FRIGO_DATES[k] ? FRIGO_DATES[k].t : fdNewType };
  else { fdNewType = FRIGO_DATES[k] ? FRIGO_DATES[k].t : "dlc"; delete FRIGO_DATES[k]; }
  fdSaved();
  fdRedraw(k, iso ? `[data-n="${n}"]` : "input");
}
// Calendrier : au clavier, l'année arrive chiffre par chiffre (0002, 0020…) → on ignore les dates impossibles
// et on ne redessine pas le champ pendant la saisie.
function fdPick(k, v){
  if (!v) { if (FRIGO_DATES[k]) fdSet(k, null); return; }
  if (!FRIGO.has(k) || !fdIsDate(v)) return;
  const n = fdNum(v) - fdNum(localISODate());
  if (n < -3660 || n > 3660) return;
  FRIGO_DATES[k] = { d: v, t: FRIGO_DATES[k] ? FRIGO_DATES[k].t : fdNewType };
  fdSaved();
  const row = document.querySelector(`.fd-food[data-k="${k}"]`), s = row.querySelector(".fd-state");
  s.textContent = fdRowText(k); s.className = "fd-state " + fdState(k);
  row.querySelectorAll("[data-n]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.n === n)));
}
function fdSaved(){ frigoSave(); renderFrigoDates(); renderFrigoResults(); }

// Minuit passé, retour dans l'appli, autre onglet : les jours restants sont recalculés
function fdCheckDay(){
  if (fdToday === null || fdToday === localISODate()) return;
  renderFrigoDates(); renderFrigoResults();
  if (!document.querySelector("#fd-list input:focus")) renderFdSheet();
}
setInterval(fdCheckDay, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) fdCheckDay(); });
window.addEventListener("pageshow", fdCheckDay);
window.addEventListener("storage", e => {
  if (fdToday === null || e.key !== frigoKey()) return;
  frigoLoad(); renderFrigo(); renderFdSheet();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.getElementById("fd-overlay").classList.contains("open")) fdClose(); });
document.getElementById("fd-overlay").addEventListener("click", e => { if (e.target.id === "fd-overlay") fdClose(); });
