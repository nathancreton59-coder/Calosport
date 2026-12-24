// Calosport — « Suivi du cycle » (chantier 73), chargé par progress.html et settings.html après auth-guard.js.
//
// Facultatif, coupé au départ, jamais proposé selon le sexe du profil. Donnée très sensible : tout reste dans
// localStorage « calosport-cycle-<id> » = { on, est, p: [{ s: début, e: fin ou null }] } (AAAA-MM-JJ, bornes comprises).
// RIEN ne part au serveur (ni base, ni file hors ligne), rien dans les images partagées, le PDF, les notifications,
// l'accueil ou « Exporter toutes mes données ». Ne jamais ajouter d'appel réseau ici.
// Effacé à la déconnexion (après un avertissement : confirmPendingLoss), si un autre compte se connecte, si la session
// est fermée à distance et à la suppression du compte (PRIVATE_KEYS et dropPrices d'offline.js).
// Jamais de fertilité ni d'ovulation ; l'estimation est coupée au départ, large, et demande 3 cycles complets.
const CY_FILE = "calosport-suivi-cycle";
const CY_OPEN_MAX = 10;    // fin pas notée : au plus 10 jours dessinés sur la courbe
const CY_LONG = 31;        // au-delà, sûrement une erreur de date
const CY_SHOW = 6;         // lignes montrées avant « Tout voir »

// ---------- dates (sans heure) ----------
const cyValid = k => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= "2000-01-01" && localISODate(new Date(k + "T12:00:00")) === k;
const cyDays = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
function cyAdd(k, n){ const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() + n); return localISODate(d); }
function cyDate(k, year){ return new Date(k + "T12:00:00").toLocaleDateString("fr-FR", year ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "long" }); }

// ---------- lecture / écriture ----------
const cyKey = () => "calosport-cycle-" + currentUser.id;
function cyClean(list){
  const out = [];
  (Array.isArray(list) ? list : []).filter(x => x && cyValid(x.s) && (x.e == null || (cyValid(x.e) && x.e >= x.s)))
    .map(x => ({ s: x.s, e: x.e || null })).sort((a, b) => a.s < b.s ? -1 : 1)
    .forEach(x => { if (!cyClash(x, out)) out.push(x); });
  return out;
}
// Toujours relu avant d'écrire : un autre onglet a pu changer les dates
function cyLoad(){
  let v = null;
  try { v = JSON.parse(localStorage.getItem(cyKey())); } catch (e){}
  return { on: !!(v && v.on), est: !!(v && v.est), p: cyClean(v && v.p) };
}
function cySave(v){
  try {
    if (!v.on && !v.p.length) localStorage.removeItem(cyKey());
    else localStorage.setItem(cyKey(), JSON.stringify(v));
    return true;
  } catch (e){ appAlert("Impossible d'enregistrer sur cet appareil (mémoire du navigateur pleine ou bloquée)."); return false; }
}
function cyClash(x, list){ return list.find(y => x.s <= (y.e || "9999") && y.s <= (x.e || "9999")) || null; }
// Message si les dates ne vont pas, sinon ""
function cyProblem(x, others, today){
  if (!cyValid(x.s)) return "Indique la date de début.";
  if (x.e && !cyValid(x.e)) return "Vérifie la date de fin.";
  if (x.s > today || (x.e && x.e > today)) return "Ces dates ne peuvent pas être dans le futur.";
  if (x.e && x.e < x.s) return "La fin doit être après le début.";
  if (x.e && cyDays(x.s, x.e) >= CY_LONG) return "Vérifie les dates : elles couvrent plus d'un mois.";
  if (!x.e && (cyDays(x.s, today) >= CY_LONG || others.some(y => y.s > x.s))) return "Indique aussi la date de fin.";
  const c = cyClash(x, others);
  if (c && !c.e && c.s < x.s) return t("Note d'abord la fin de la période commencée le {x}.", { x: cyDate(c.s) });
  return c ? "Ces dates en recouvrent d'autres déjà notées." : "";
}

// ---------- calculs (purs) ----------
// Estimation large : 3 cycles complets au moins, 6 au plus. Cycles trop différents = pas d'estimation.
function cyEstimate(p, today){
  const st = p.map(x => x.s).slice(-7), gaps = st.slice(1).map((s, i) => cyDays(st[i], s));
  if (gaps.length < 3) return { kind: "few" };
  const min = Math.min(...gaps), max = Math.max(...gaps), last = st[st.length - 1];
  if (min < 15 || max > 60 || max - min > 14) return { kind: "varies" };
  const from = cyAdd(last, min - 3), to = cyAdd(last, max + 3);
  return to < today ? { kind: "past" } : { kind: "range", from, to, n: gaps.length };
}
// Poids autour du dernier début (3 jours avant à 3 jours après) comparé aux jours d'avant ; null = rien à dire
function cyWeight(p, logs, today){
  const x = p.filter(y => y.s <= today).pop();
  if (!x || cyDays(x.s, today) > 14) return null;
  const by = {};
  logs.forEach(l => { const kg = parseFloat(l.weight_kg), n = cyDays(x.s, localISODate(new Date(l.logged_at))); if (kg > 0) (by[n] = by[n] || []).push(kg); });
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const span = (a, b) => Object.keys(by).map(Number).filter(n => n >= a && n <= b).map(n => mean(by[n]));
  const before = span(-14, -5), around = span(-3, 3), after = span(5, 14);
  if (!before.length || !around.length) return null;
  const up = mean(around) - mean(before);
  if (up < (before.length > 1 && around.length > 1 ? 0.4 : 0.6)) return null;   // peu de pesées : il faut un écart plus net
  return { up, down: after.length > 0 && mean(after) <= mean(before) + up / 2 };
}
// Bandes de la courbe : positions 0 → n-1 (les pesées sont régulièrement espacées, pas les jours)
function cyBands(p, logs, today){
  const ts = logs.map(l => new Date(l.logged_at).getTime()), n = ts.length;
  if (n < 2) return [];
  const pos = v => {
    if (v <= ts[0]) return 0;
    if (v >= ts[n - 1]) return n - 1;
    const i = ts.findIndex(x => x > v);
    return i - 1 + (v - ts[i - 1]) / (ts[i] - ts[i - 1]);
  };
  return p.map(x => {
    let e = x.e;
    if (!e){ e = cyAdd(x.s, CY_OPEN_MAX - 1); if (e > today) e = today; }
    const a = new Date(x.s + "T00:00:00").getTime(), b = new Date(cyAdd(e, 1) + "T00:00:00").getTime();
    return b <= ts[0] || a > ts[n - 1] ? null : [pos(a), pos(b)];
  }).filter(Boolean);
}

// ---------- Progression : courbe de poids ----------
function cycleBands(logs){ const v = cyLoad(); return v.on ? cyBands(v.p, logs, localISODate()) : []; }
function cycleWeightNote(logs){
  const box = document.getElementById("cycle-weight"), v = cyLoad();
  if (!box) return;
  const today = localISODate(), w = v.on ? cyWeight(v.p, logs, today) : null;
  let html = v.on && cyBands(v.p, logs, today).length ? `<div class="cy-legend"><i aria-hidden="true"></i><span>Dates notées dans le suivi du cycle</span></div>` : "";
  if (w){
    const x = kgToDisplayWeight(w.up).toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 }) + " " + weightUnitLabel();
    html += `<div class="cy-note" id="cycle-weight-note"><p>${escHtml(t("Ton poids est monté d'environ {x} autour de ces dates.", { x }))}</p>`
      + `<p>Une hausse temporaire est fréquente à cette période : le corps peut retenir plus d'eau. Ce n'est pas forcément de la graisse.</p>`
      + (w.down ? `<p>Depuis, ton poids est redescendu.</p>` : "") + `</div>`;
  }
  box.innerHTML = html;
}

// ---------- Progression : carte ----------
let cyEditing = null, cyAll = false;   // cyEditing : début de la période modifiée
const CY_LOCAL = "Ces dates sont gardées seulement sur cet appareil. Tu les perds si tu changes de téléphone, si tu vides le navigateur ou si tu te déconnectes ; certains navigateurs effacent aussi les données d'un site peu ouvert. Pour les garder, enregistre-les dans un fichier.";

function cycleCardInit(){
  const card = document.getElementById("cycle-card");
  if (!card) return;
  cyRenderCard();
  if (location.hash === "#cycle-card" && !card.hidden) document.getElementById("cycle-details").open = true;
}
function cyRenderCard(){
  const card = document.getElementById("cycle-card"), v = cyLoad(), today = localISODate();
  card.hidden = !v.on;
  if (!v.on){ document.getElementById("cycle-body").innerHTML = ""; return; }
  const last = v.p[v.p.length - 1], open = last && !last.e ? last : null;
  let html = `<p class="cy-head">Dates de tes règles</p>`;
  if (open){
    html += `<p class="cy-state">${escHtml(t("Début noté le {x}. Fin pas encore notée.", { x: cyDate(open.s) }))}</p>
      <div class="cy-actions">${cyDays(open.s, today) < CY_LONG ? `<button type="button" class="cy-btn cy-main" onclick="cyEndToday()">Fin aujourd'hui</button>` : ""}
      <button type="button" class="cy-btn" onclick="cyForm('${open.s}')">Autre date de fin</button></div>`;
  } else {
    html += `${v.p.length ? "" : `<p class="cy-state">Aucune date notée pour l'instant.</p>`}<div class="cy-actions">
      ${last && last.e === today ? "" : `<button type="button" class="cy-btn cy-main" onclick="cyStartToday()">Début aujourd'hui</button>`}
      <button type="button" class="cy-btn" onclick="cyForm('')">Autres dates</button></div>`;
  }
  html += `<div id="cy-form"></div>`;
  if (v.p.length){
    const rows = v.p.map((x, i) => ({ ...x, gap: i ? cyDays(v.p[i - 1].s, x.s) : null })).reverse();
    html += `<ul class="cy-list">` + (cyAll ? rows : rows.slice(0, CY_SHOW)).map(x => {
      const dates = x.e ? (x.e === x.s ? cyDate(x.s, true) : cyDate(x.s, true) + " → " + cyDate(x.e, true)) : cyDate(x.s, true) + " → …";
      const n = x.e ? cyDays(x.s, x.e) + 1 : 0;
      const info = [n ? t(n > 1 ? "{n} jours" : "{n} jour", { n }) : "", x.gap ? t("{n} jours après le début précédent", { n: x.gap }) : ""].filter(Boolean).join(" · ");
      return `<li><div><b translate="no">${escHtml(dates)}</b><span translate="no">${escHtml(info)}</span></div>
        <button type="button" class="cy-icon" onclick="cyForm('${x.s}')" aria-label="${escHtml(t("Modifier : {x}", { x: dates }))}">✏️</button>
        <button type="button" class="cy-icon" onclick="cyDelete('${x.s}')" aria-label="${escHtml(t("Supprimer : {x}", { x: dates }))}">🗑️</button></li>`;
    }).join("") + `</ul>`;
    if (rows.length > CY_SHOW) html += `<button type="button" class="link-btn btn-reset cy-more" onclick="cyAll=!cyAll;cyRenderCard()">${cyAll ? "Voir moins" : "Tout voir"}</button>`;
  }
  if (v.est){
    const e = cyEstimate(v.p, today);
    const txt = e.kind === "few" ? "Pas encore d'estimation : il faut au moins 4 débuts notés."
      : e.kind === "varies" ? "Pas d'estimation : tes dates notées sont trop espacées ou trop différentes pour en donner une."
      : e.kind === "past" ? "Pas d'estimation pour l'instant : un cycle peut changer, sauter ou s'arrêter pour beaucoup de raisons. En cas de doute, parles-en à un professionnel de santé."
      : t("Prochaines règles : peut-être entre le {x} et le {y}. C'est très approximatif, d'après tes {n} derniers cycles notés.", { x: cyDate(e.from), y: cyDate(e.to), n: e.n });
    html += `<p class="cy-est">${escHtml(txt)}</p>`;
  }
  html += `<p class="cy-warn"><b>Ce suivi n'est pas un moyen de contraception</b> <span>et ne dit rien de ta fertilité.</span></p>
    <details class="hl-how"><summary>À savoir</summary><p>Ton énergie et ta forme peuvent aussi varier pendant le cycle, différemment selon les personnes : adapte ta séance à ce que tu ressens.</p>
    <p>Cycle irrégulier, contraception, grossesse, allaitement, ménopause : note seulement ce qui t'est utile, ou rien du tout pendant un moment.</p></details>
    <p class="cy-small">Calosport ne donne pas d'avis médical. Si quelque chose t'inquiète ou change par rapport à d'habitude, parles-en à un médecin, une sage-femme ou un pharmacien.</p>
    <p class="cy-small">${CY_LOCAL}</p>
    <a class="cy-link" href="settings.html#cycle">Fichier, estimation et effacement dans les Réglages</a>`;
  document.getElementById("cycle-body").innerHTML = html;
  cyEditing = null;
}
function cyForm(s){
  const x = s ? cyLoad().p.find(y => y.s === s) : null, today = localISODate();
  cyEditing = x ? x.s : null;
  document.getElementById("cy-form").innerHTML = `<form class="cy-form" novalidate onsubmit="cySubmit(event)">
    <label>Début<input type="date" id="cy-s" max="${today}" value="${x ? x.s : ""}"></label>
    <label>Fin (facultatif)<input type="date" id="cy-e" max="${today}" value="${x && x.e ? x.e : ""}"></label>
    <div class="cy-msg" id="cy-msg" role="alert"></div>
    <div class="cy-actions"><button type="submit" class="cy-btn cy-main">Enregistrer</button>
    <button type="button" class="cy-btn" onclick="cyRenderCard()">Annuler</button></div></form>`;
  document.getElementById("cy-form").scrollIntoView({ block: "nearest" });
  document.getElementById(x && !x.e ? "cy-e" : "cy-s").focus({ preventScroll: true });
}
// Ajoute ou remplace une période ; renvoie un message d'erreur ou ""
function cyPut(x, replaced){
  const v = cyLoad(), others = v.p.filter(y => y.s !== replaced), bad = cyProblem(x, others, localISODate());
  if (bad) return bad;
  v.p = cyClean([...others, x]);
  if (cySave(v)) cyChanged();
  return "";
}
function cySubmit(ev){
  ev.preventDefault();
  const e = document.getElementById("cy-e");
  const bad = e.validity.badInput ? "Vérifie la date de fin." : cyPut({ s: document.getElementById("cy-s").value, e: e.value || null }, cyEditing);
  const msg = document.getElementById("cy-msg");
  if (bad && msg) msg.textContent = bad;
}
function cyStartToday(){ const bad = cyPut({ s: localISODate(), e: null }, null); if (bad) appAlert(bad); }
function cyEndToday(){
  const x = cyLoad().p.find(y => !y.e);
  if (!x){ cyChanged(); return; }   // fin déjà notée dans un autre onglet
  const bad = cyPut({ s: x.s, e: localISODate() }, x.s);
  if (bad) appAlert(bad);
}
async function cyDelete(s){
  if (!await appConfirm("Supprimer ces dates ?", { ok: "Supprimer", danger: true })) return;
  const v = cyLoad();
  v.p = v.p.filter(y => y.s !== s);
  if (cySave(v)) cyChanged();
}
// Redessine ce qui est affiché sur la page
function cyChanged(){
  if (document.getElementById("cycle-card")) cyRenderCard();
  if (typeof drawWeightChart === "function") drawWeightChart();
  if (document.getElementById("cycle-box")) renderCycleSettings();
}
window.addEventListener("storage", e => { if (currentUser && (e.key === null || e.key === cyKey())) cyChanged(); });

// ---------- Réglages ----------
function renderCycleSettings(){
  const v = cyLoad(), n = v.p.length;
  const row = (id, label, sub, on, fn) => `<div class="settings-row"><div class="settings-row-body"><label class="settings-row-label" for="${id}">${label}</label>
    <div class="settings-row-sub">${sub}</div></div><label class="switch"><input type="checkbox" id="${id}" ${on ? "checked" : ""} onchange="${fn}"><span class="slider"></span></label></div>`;
  const btn = (id, label, sub, fn, cls = "") => `<button type="button" class="settings-row clickable btn-reset btn-block ${cls}" id="${id}" onclick="${fn}"><div class="settings-row-body">
    <div class="settings-row-label">${label}</div><div class="settings-row-sub">${sub}</div></div></button>`;
  let html = row("cycle-on", "Activer le suivi du cycle", "Facultatif : noter des dates pour mieux comprendre les variations de poids et de forme. Tout reste sur cet appareil, rien n'est envoyé.", v.on, "cyToggle(this.checked)");
  if (v.on){
    html += btn("cycle-go", "Noter mes dates", "Dans Progression, sous la courbe de poids", "location.href='progress.html#cycle-card'")
      + row("cycle-est", "Estimer les prochaines dates", "Très approximatif, après 4 débuts notés. Pas un moyen de contraception, rien sur la fertilité.", v.est, "cyToggleEst(this.checked)");
    if (n) html += btn("cycle-export", "Enregistrer mes dates dans un fichier", "Pour changer d'appareil ou par précaution", "cyExport()");
    html += btn("cycle-import", "Reprendre mes dates depuis un fichier", "Les dates déjà notées ici ne sont pas modifiées", "document.getElementById('cycle-file').click()");
  }
  if (n) html += btn("cycle-erase", "Tout effacer", v.on ? "Toutes les dates du suivi du cycle, sur cet appareil" : "Le suivi est coupé, mais tes dates sont encore sur cet appareil", "cyErase()", "danger");
  html += `<div class="save-msg" id="cycle-msg" role="status" hidden></div>`;
  if (v.on) html += `<div class="settings-note">${CY_LOCAL}</div><div class="settings-note">Le fichier « Exporter toutes mes données » ne contient pas ces dates.</div>`;
  document.getElementById("cycle-box").innerHTML = html;
}
function cyMsg(text){ const m = document.getElementById("cycle-msg"); m.textContent = text; m.hidden = false; }
function cyToggle(on){ const v = cyLoad(); v.on = on; cySave(v); renderCycleSettings(); document.getElementById("cycle-on").focus(); }
function cyToggleEst(on){ const v = cyLoad(); v.est = on; cySave(v); renderCycleSettings(); document.getElementById("cycle-est").focus(); }
async function cyErase(){
  if (!await appConfirm("Effacer toutes les dates du suivi du cycle de cet appareil ? Tu ne pourras pas les récupérer, sauf si tu les as enregistrées dans un fichier.", { ok: "Tout effacer", danger: true })) return;
  const v = cyLoad();
  v.p = [];
  if (cySave(v)){ renderCycleSettings(); cyMsg("Dates effacées de cet appareil ✓"); }
}
async function cyExport(){
  if (!await appConfirm("Le fichier n'est pas protégé : toute personne qui l'ouvre peut lire tes dates. Range-le dans un endroit sûr.", { ok: "Enregistrer le fichier" })) return;
  const out = { type: CY_FILE, version: 1, periodes: cyLoad().p.map(x => ({ debut: x.s, fin: x.e })) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = `calosport_suivi_${localISODate()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  cyMsg("Fichier créé : vérifie qu'il est bien dans tes téléchargements.");
}
// Fusionne les dates d'un fichier : celles de l'appareil gagnent, sauf une fin manquante, complétée par le fichier
function cyMerge(mine, theirs, today){
  let list = mine.slice(), added = 0, skipped = 0;
  theirs.forEach(x => {
    const same = list.find(y => y.s === x.s);
    if (same && (same.e || !x.e)) return;   // déjà là
    const others = list.filter(y => y !== same);
    if (cyProblem(x, others, today)){ skipped++; return; }
    list = [...others, x]; added++;
  });
  return { list: cyClean(list), added, skipped };
}
async function cyImport(input){
  const f = input.files && input.files[0];
  input.value = "";
  if (!f) return;
  let raw = null;
  try { if (f.size < 1e6) raw = JSON.parse((await f.text()).replace(/^\uFEFF/, "")); } catch (e){}
  if (!raw || raw.type !== CY_FILE || !Array.isArray(raw.periodes)){ appAlert("Ce fichier n'est pas une sauvegarde du suivi du cycle. Rien n'a été changé."); return; }
  const theirs = cyClean(raw.periodes.map(x => x && ({ s: x.debut, e: x.fin })));
  const lost = raw.periodes.length - theirs.length, today = localISODate();
  const m = cyMerge(cyLoad().p, theirs, today), out = m.skipped + lost;
  const ignored = out ? "\n" + t("{n} ligne(s) du fichier ignorée(s) : dates incorrectes ou qui en recouvrent d'autres.", { n: out }) : "";
  if (!m.added){ appAlert(t("Rien à ajouter : ces dates sont déjà notées ici, ou le fichier est vide.") + ignored); return; }
  if (!await appConfirm(t("Ajouter {n} période(s) depuis ce fichier ?", { n: m.added }) + ignored, { ok: "Ajouter" })) return;
  const v = cyLoad();
  v.p = cyMerge(v.p, theirs, today).list;
  if (cySave(v)){ renderCycleSettings(); cyMsg("Dates ajoutées ✓"); }
}
