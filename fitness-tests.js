// Tests de forme (chantier 60, page Sport) : pompes maximum, gainage, course de 12 minutes, à refaire tous les 2 mois.
// On se compare seulement à soi-même : pas de note, pas de classement par âge ou par sexe.
//
// - Table `fitness_tests` (schema_v78, la personne seule) : test, value (répétitions, secondes ou mètres), tested_on.
//   Pompes sur les pieds et sur les genoux = deux tests distincts, donc deux courbes jamais mélangées.
// - Copie localStorage `calosport-fitness-tests-<id>` = { rows, quiet } (effacée à la déconnexion) ; quiet = rappel coupé.
//   Écritures possibles hors ligne (QUEUE_TABLES d'offline.js), suppression annulable (undo.js).
// - Table pas encore créée en base : la carte ne s'affiche pas.
// - Rappel : une phrase sur la carte quand 2 mois sont passés. Aucune notification.
// - Zone signalée douloureuse (PAIN_ACTIVE de pain.js) ou mode pause (pause.js) : le test n'est ni proposé ni rappelé,
//   mais les résultats restent visibles et un test déjà fait peut être noté.
// - Chrono : son de Réglages → Séance (rest-sounds.js), écran gardé allumé (liveWakeLock), styles .it-* du chrono d'intervalles.

const FT_MONTHS = 2;
const FT_PREP = 10;        // secondes pour se mettre en place
const FT_RUN = 720;        // 12 minutes
const FT_MIN_DATE = "2000-01-01";
const FT_ARMS = ["Nuque", "Épaule", "Coude", "Poignet", "Pectoraux", "Haut du dos", "Bas du dos", "Abdominaux"];
// kinds = valeurs de la colonne `test` ; z = zones de PAIN_ZONES sollicitées
const FT_TESTS = [
  { id: "pushups", ico: "💪", n: "Pompes maximum", d: "Le plus de pompes possible, sans pause",
    kinds: [{ k: "pushups", n: "Sur les pieds", z: FT_ARMS }, { k: "pushups_knees", n: "Sur les genoux", z: [...FT_ARMS, "Genou"] }],
    how: ["Mains un peu plus écartées que les épaules, corps bien droit. Descends la poitrine tout près du sol, puis tends les bras.",
      "Compte seulement les pompes complètes. Le test est fini quand tu dois t'arrêter ou que ton dos se creuse."],
    warm: "5 min : cercles de bras, rotations du buste, puis quelques pompes faciles contre un mur. Repose-toi 2 min avant le test.",
    tip: "Les pompes sur les genoux sont notées à part : chaque façon de faire a sa propre courbe." },
  { id: "plank", ico: "⏱", n: "Gainage", d: "Tenir la planche le plus longtemps possible",
    kinds: [{ k: "plank", z: ["Nuque", "Épaule", "Coude", "Pectoraux", "Haut du dos", "Bas du dos", "Abdominaux", "Hanche"] }],
    how: ["En appui sur les avant-bras et les pointes de pieds, coudes sous les épaules, corps bien droit.",
      "Respire normalement. Le test est fini quand le bassin descend ou monte, même si tu pourrais tenir encore."],
    warm: "3 à 5 min : dos rond, dos creux à quatre pattes, cercles de hanches, puis une planche facile de 15 s. Repose-toi 1 min avant le test.",
    tip: "Pose le téléphone sous tes yeux : un bip sonne toutes les 30 secondes." },
  { id: "run12", ico: "🏃", n: "Course de 12 minutes", d: "La plus grande distance possible en 12 minutes",
    kinds: [{ k: "run12", z: ["Pectoraux", "Bas du dos", "Abdominaux", "Hanche", "Cuisse", "Genou", "Mollet", "Cheville"] }],
    how: ["Cours sur du plat : une piste (un tour = 400 m), un parcours que tu connais ou un tapis. Tu peux marcher un moment si besoin.",
      "Pars doucement et garde une allure régulière. À la fin des 12 minutes, regarde la distance parcourue."],
    warm: "10 min : marche rapide puis footing très lent, et 3 petites accélérations de 15 s. Après le test, marche encore 5 min.",
    tip: "Garde cette page ouverte et l'écran allumé : écran éteint, la fin peut ne pas sonner. Calosport ne mesure pas la distance." },
];
const FT_CAUTION = "Ces tests demandent un gros effort. Demande d'abord un avis médical si tu as une maladie du cœur ou de la tension, si tu es enceinte ou viens d'accoucher, ou si tu reprends après un long arrêt, une opération ou une blessure.";
const FT_STOP = "Arrête-toi tout de suite en cas de douleur, de gêne dans la poitrine, de vertige ou d'essoufflement inhabituel.";

let ftUser = null, ftRows = [], ftQuiet = false, ftReady = false, ftToken = 0;
let ft = null;           // fenêtre ouverte : { view: "list" | "test" | "form" | "run", test, kind, … }
let ftBusy = false;

// ---------- outils ----------
const ftTest = id => FT_TESTS.find(x => x.id === id);
const ftKind = k => FT_TESTS.flatMap(x => x.kinds).find(x => x.k === k);
function ftKey(){ return "calosport-fitness-tests-" + (ftUser ? ftUser.id : ""); }
function ftKeep(){ try { localStorage.setItem(ftKey(), JSON.stringify({ rows: ftRows, quiet: ftQuiet })); } catch (e) {} }
function ftSort(rows){
  return rows.slice().sort((a, b) => a.tested_on < b.tested_on ? -1 : a.tested_on > b.tested_on ? 1 : new Date(a.created_at) - new Date(b.created_at));
}
const ftOf = kind => ftRows.filter(r => r.test === kind);   // de la plus ancienne à la plus récente
function ftNum(v, digits){
  return v.toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function ftDate(key){
  const o = { day: "numeric", month: "long" };
  if (key.slice(0, 4) !== localISODate(new Date()).slice(0, 4)) o.year = "numeric";
  return new Date(key + "T12:00:00").toLocaleDateString("fr-FR", o);
}
// Valeur arrondie comme elle est affichée : l'écart annoncé correspond toujours aux deux nombres visibles
function ftShown(kind, v){ return kind === "run12" ? Math.round(kmToDisplayDistance(v / 1000) * 100) / 100 : v; }
function ftReps(n){ return t(Math.abs(n) === 1 ? "{n} pompe" : "{n} pompes", { n }); }
function ftFmt(kind, v){
  if (kind === "plank") return v < 60 ? t("{n} s", { n: v }) : itFmt(v);
  if (kind === "run12") return ftNum(ftShown(kind, v), 2) + " " + distanceUnitLabel();
  return ftReps(v);
}
function ftDiff(kind, v, before){
  const d = ftShown(kind, v) - ftShown(kind, before), a = Math.abs(d), sign = d > 0 ? "+" : "−";
  if (a < 0.001) return null;
  const x = kind === "plank" ? (a < 60 ? t("{n} s", { n: a }) : itFmt(a))
    : kind !== "run12" ? ftReps(a) : distanceUnitLabel() === "mi" ? ftNum(a, 2) + " mi" : Math.round(a * 1000) + " m";
  return { up: d > 0, text: sign + x };
}
// Même jour 2 mois plus tard (31 décembre → 28 ou 29 février)
function ftNext(key){
  const [y, m, d] = key.split("-").map(Number);
  const last = new Date(y, m - 1 + FT_MONTHS + 1, 0, 12).getDate();
  return localISODate(new Date(y, m - 1 + FT_MONTHS, Math.min(d, last), 12));
}
function ftLast(test){ return ftSort(test.kinds.flatMap(x => ftOf(x.k))).pop() || null; }
function ftPains(kind){
  const z = ftKind(kind).z;
  return typeof PAIN_ACTIVE === "undefined" ? [] : [...new Set(PAIN_ACTIVE.map(p => p.zone).filter(x => z.includes(x)))];
}
function ftPaused(){ return typeof pauseCurrent === "function" && !!pauseCurrent(); }
// Pourquoi ce test n'est pas proposé (vide = il l'est)
function ftBlocked(kind){
  if (ftPaused()) return t("Tu es en mode pause : ce test sera de nouveau proposé à la fin de ta pause.");
  const z = ftPains(kind);
  return z.length ? t("Tu as signalé une douleur : {x}. Ce test n'est pas proposé tant qu'elle est en cours.", { x: z.map(x => t(x)).join(", ") }) : "";
}
// Façon de faire la dernière fois, pour les pompes
function ftDefaultKind(test){ const l = ftLast(test); return l ? l.test : test.kinds[0].k; }
function ftDue(test){
  const l = ftLast(test);
  return !!l && localISODate(new Date()) >= ftNext(l.tested_on) && !ftBlocked(l.test);
}

// ---------- chargement ----------
const ftMissing = error => !!error && ["PGRST205", "42P01"].includes(error.code);
async function ftLoad(user){
  if (!user) return;
  if (!ftUser || ftUser.id !== user.id){
    ftUser = user;
    try {
      const v = JSON.parse(localStorage.getItem(ftKey()) || "null");
      if (v && Array.isArray(v.rows)){ ftRows = v.rows; ftQuiet = !!v.quiet; ftReady = true; }
    } catch (e) {}
  }
  const token = ++ftToken;
  const [res] = await Promise.all([
    supabaseClient.from("fitness_tests").select("id, test, value, tested_on, created_at").eq("user_id", user.id).order("tested_on", { ascending: true })
      .then(r => r, error => ({ error })),
    typeof loadPausePeriods === "function" ? loadPausePeriods(user.id) : null,
  ]);
  if (token === ftToken){
    if (!res.error){
      ftRows = ftSort((res.data || []).filter(r => ftKind(r.test)).map(r => ({ ...r, value: Number(r.value) })));
      ftReady = true;
      ftKeep();
    } else if (ftMissing(res.error)){
      ftReady = false;
      try { localStorage.removeItem(ftKey()); } catch (e) {}
    } // sinon (hors ligne sans copie, panne) : on garde la copie de l'appareil
  }
  ftRefresh();
}
// Redessine la carte, et la fenêtre si rien n'y est en cours (appelé aussi par pain.js)
function ftRefresh(){
  ftRenderCard();
  if (ft && ft.view === "list") ftRenderList(true);
  else if (ft && ft.view === "test") ftRenderTest(true);
}

// ---------- carte de la page Sport ----------
function ftRenderCard(){
  const box = document.getElementById("fitness-tests-card");
  if (!box) return;
  if (!ftReady){ box.innerHTML = ""; return; }
  const due = ftQuiet ? [] : FT_TESTS.filter(ftDue);
  const sub = due.length
    ? `<small class="ft-due">🔔 ${escHtml(t("2 mois sont passés, tu peux refaire : {x}", { x: due.map(x => t(x.n)).join(", ") }))}</small>`
    : `<small>${escHtml(t("Pompes, gainage, course de 12 min : compare-toi à toi-même tous les 2 mois"))}</small>`;
  const html = `<button type="button" class="programs-btn" id="ft-open" onclick="openFitnessTests()">
      <div>📏 ${escHtml(t("Tests de forme"))}${sub}</div>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>
    </button>`;
  if (box.dataset.html !== html || !box.firstChild){ box.innerHTML = html; box.dataset.html = html; }
}

// ---------- fenêtre plein écran ----------
function ftOverlay(){
  let ov = document.getElementById("ft-overlay");
  if (!ov){
    ov = document.createElement("div");
    ov.id = "ft-overlay";
    ov.className = "it-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", t("Tests de forme"));
    document.body.appendChild(ov);
  }
  return ov;
}
function ftShow(title, back, body, keepScroll){
  const ov = ftOverlay(), y = ov.scrollTop;
  ov.innerHTML = `<div class="it-top">
      <button type="button" class="it-close btn-reset" id="ft-close" aria-label="${escHtml(t(back ? "Retour" : "Fermer"))}" onclick="ftBack()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${back ? "m15 5-7 7 7 7" : "M18 6 6 18M6 6l12 12"}"/></svg>
      </button>
      <div class="it-title" id="ft-title" tabindex="-1">${title}</div>
    </div>${body}`;
  ov.classList.add("open");
  document.body.style.overflow = "hidden";
  ov.scrollTop = keepScroll ? y : 0;
  if (!keepScroll) document.getElementById("ft-title").focus({ preventScroll: true });
}
function openFitnessTests(){ ft = { view: "list" }; ftRenderList(); }
function closeFitnessTests(){
  ftStopTimer();
  ft = null;
  const ov = document.getElementById("ft-overlay");
  if (ov){ ov.classList.remove("open"); ov.innerHTML = ""; }
  document.body.style.overflow = "";
  const b = document.getElementById("ft-open");
  if (b) b.focus({ preventScroll: true });
}
async function ftBack(){
  if (!ft || ft.view === "list"){ closeFitnessTests(); return; }
  if (ft.view === "test"){ openFitnessTests(); return; }
  const now = ft;
  if (ft.view === "run" && !(await appConfirm(t("Arrêter le test ? Rien ne sera enregistré.")))) return;
  if (ft && ft.view === "form" && ft.timed && !(await appConfirm(t("Quitter sans enregistrer ce résultat ?")))) return;
  if (ft !== now) return;   // le test s'est terminé pendant la question
  ftStopTimer();
  ftOpen(ft.test.id, ft.kind);
}

const ftCautionHtml = () => `<div class="ft-caution" role="note"><b>⚠️ ${escHtml(t("Avant de commencer"))}</b>
  <p>${escHtml(t(FT_CAUTION))}</p><p>${escHtml(t(FT_STOP))}</p></div>`;

function ftRenderList(keep){
  ftShow("📏 " + escHtml(t("Tests de forme")), false, `<div class="it-setup">
      <p class="it-hint">${escHtml(t("Trois tests simples à refaire tous les 2 mois environ. Tu te compares seulement à toi-même."))}</p>
      ${FT_TESTS.map(x => {
        const l = ftLast(x), block = ftBlocked(ftDefaultKind(x));
        const last = l ? escHtml(ftFmt(l.test, l.value)) + " · " + escHtml(ftDate(l.tested_on)) : escHtml(t(x.d));
        return `<button type="button" class="programs-btn mob-routine" data-test="${x.id}" onclick="ftOpen('${x.id}')">
          <div>${x.ico} ${escHtml(t(x.n))}<small>${last}</small>${block ? `<small>${ftPaused() ? "⏸️" : "🩹"} ${escHtml(t("Pas proposé pour l'instant"))}</small>`
            : ftDue(x) ? `<small class="ft-due">${escHtml(t("À refaire"))}</small>` : ""}</div>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>
        </button>`;
      }).join("")}
      ${ftCautionHtml()}
      <label class="ft-remind"><input type="checkbox" id="ft-remind" ${ftQuiet ? "" : "checked"} onchange="ftSetRemind(this.checked)"><span>${escHtml(t("Me le rappeler sur la page Sport quand 2 mois sont passés"))}</span></label>
    </div>`, keep);
}
function ftSetRemind(on){ ftQuiet = !on; ftKeep(); ftRenderCard(); }

// ---------- un test : résultats, explication, lancement ----------
function ftOpen(id, kind){
  const test = ftTest(id);
  ft = { view: "test", test, kind: kind || ftDefaultKind(test) };
  ftRenderTest();
}
function ftSetKind(k){ ft.kind = k; ftRenderTest(true); const b = document.querySelector(`#ft-overlay [data-kind="${k}"]`); if (b) b.focus({ preventScroll: true }); }

function ftSummaryHtml(rows, kind){
  const l = rows[rows.length - 1], p = rows[rows.length - 2];
  if (!l) return "";
  let line = t("C'est ton point de départ : la prochaine fois, tu verras ta progression ici.");
  if (p){
    const d = ftDiff(kind, l.value, p.value), y = ftDate(p.tested_on);
    line = !d ? t("Pareil que la fois d'avant ({y}).", { y })
      : t("{x} par rapport à la fois d'avant ({y}).", { x: d.text, y }) + (d.up ? " 👏" : " " + t("Fatigue, sommeil, chaleur : un résultat varie d'un jour à l'autre."));
  }
  return `<div class="ft-box ft-summary">
    <div class="ft-k">${escHtml(t("Dernier résultat"))} · ${escHtml(ftDate(l.tested_on))}</div>
    <div class="ft-big">${escHtml(ftFmt(kind, l.value))}</div>
    <div class="ft-line">${escHtml(line)}</div>
    ${ftChart(rows, kind)}
    <div class="ft-k">${escHtml(t("Prochain test conseillé : vers le {x}", { x: ftDate(ftNext(l.tested_on)) }))}</div>
  </div>`;
}
// Courbe : une seule série, dates à l'échelle ; toucher un point affiche sa valeur (le détail est dans la liste en dessous)
function ftChart(rows, kind){
  if (rows.length < 2) return "";
  const W = 320, H = 146, L = 10, R = 10, T = 24, B = 26;
  const vals = rows.map(r => r.value), min = Math.min(...vals), max = Math.max(...vals);
  const time = rows.map(r => new Date(r.tested_on + "T12:00:00").getTime()), span = time[time.length - 1] - time[0];
  const x = i => L + (span ? (time[i] - time[0]) / span : i / (rows.length - 1)) * (W - L - R);
  const y = v => max === min ? (T + H - B) / 2 : H - B - 22 - (v - min) / (max - min) * (H - T - B - 30);
  const pts = rows.map((r, i) => [x(i).toFixed(1), y(r.value).toFixed(1)]);
  const last = pts.length - 1, first = rows[0], end = rows[last];
  const label = t("Courbe : {a} résultats, de {x} à {y}", { a: rows.length, x: ftFmt(kind, first.value), y: ftFmt(kind, end.value) });
  return `<div class="ft-read" id="ft-read" aria-live="polite">${escHtml(t("Touche un point pour voir sa valeur"))}</div>
    <svg class="ft-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(label)}">
      <line class="ft-axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
      <path class="ft-path" d="${pts.map((p, i) => (i ? "L" : "M") + p.join(" ")).join(" ")}"/>
      ${pts.map((p, i) => `<g data-i="${i}" onclick="ftPoint(${i})" onpointerenter="ftPoint(${i})"><circle class="ft-hit" cx="${p[0]}" cy="${p[1]}" r="16"/><circle class="ft-dot" cx="${p[0]}" cy="${p[1]}" r="4.5"/></g>`).join("")}
      <text x="${L}" y="${rows[1].value > first.value ? +pts[0][1] + 18 : pts[0][1] - 10}">${escHtml(ftFmt(kind, first.value))}</text>
      <text x="${W - R}" y="${rows[last - 1].value > end.value ? +pts[last][1] + 18 : pts[last][1] - 10}" text-anchor="end">${escHtml(ftFmt(kind, end.value))}</text>
      <text class="ft-tick" x="${L}" y="${H - 8}">${escHtml(ftShort(first.tested_on))}</text>
      <text class="ft-tick" x="${W - R}" y="${H - 8}" text-anchor="end">${escHtml(ftShort(end.tested_on))}</text>
    </svg>`;
}
function ftShort(key){ return new Date(key + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }); }
function ftPoint(i){
  const r = ftOf(ft.kind)[i], el = document.getElementById("ft-read");
  if (!r || !el) return;
  el.textContent = ftShort(r.tested_on) + " : " + ftFmt(ft.kind, r.value);
  document.querySelectorAll("#ft-overlay .ft-chart g").forEach(g => g.classList.toggle("on", g.dataset.i === String(i)));
}

function ftHistoryHtml(rows, kind){
  if (!rows.length) return "";
  return `<h3 class="ft-h">${escHtml(t("Mes résultats"))}</h3><div class="ft-box ft-hist">${rows.map((r, i) => {
    const d = i ? ftDiff(kind, r.value, rows[i - 1].value) : null;
    return `<div class="ft-row" data-id="${escHtml(r.id)}">
      <div><b>${escHtml(ftFmt(kind, r.value))}</b>${d ? `<span class="ft-delta">${escHtml(d.text)}</span>` : ""}<small>${escHtml(ftDate(r.tested_on))}</small></div>
      <div class="ft-acts">
        <button type="button" class="sg-icon" onclick="ftForm('${escHtml(r.id)}')" aria-label="${escHtml(t("Corriger ce résultat"))}">✏️</button>
        <button type="button" class="sg-icon" onclick="ftDelete('${escHtml(r.id)}')" aria-label="${escHtml(t("Supprimer ce résultat"))}">🗑</button>
      </div>
    </div>`;
  }).reverse().join("")}</div>`;
}

function ftRenderTest(keep){
  const { test, kind } = ft, rows = ftOf(kind), block = ftBlocked(kind);
  const chips = test.kinds.length < 2 ? "" : `<div class="it-chips" role="group" aria-label="${escHtml(t("Façon de faire"))}">${test.kinds.map(x =>
    `<button type="button" class="it-chip${x.k === kind ? " active" : ""}" data-kind="${x.k}" aria-pressed="${x.k === kind}" onclick="ftSetKind('${x.k}')">${escHtml(t(x.n))}</button>`).join("")}</div>`;
  const past = `<button type="button" class="it-btn it-wide" id="ft-past" onclick="ftForm()">${escHtml(t("Noter un test déjà fait"))}</button>`;
  const go = test.id === "pushups"
    ? `<button type="button" class="it-start" id="ft-go" onclick="ftForm()">${escHtml(t("Noter mon résultat"))}</button>`
    : `<button type="button" class="it-start" id="ft-go" onclick="ftStart()">▶ ${escHtml(t("Démarrer le chrono"))}</button>${past}`;
  ftShow(test.ico + " " + escHtml(t(test.n)), true, `<div class="it-setup">
      ${ft.saved ? `<div class="ft-ok" role="status">${escHtml(t("Résultat enregistré ✓"))}</div>` : ""}
      ${chips}
      ${ftSummaryHtml(rows, kind)}
      ${block ? `<p class="mob-pain" role="note">${ftPaused() ? "⏸️" : "🩹"} ${escHtml(block)}</p>${past}` : `
      <div class="ft-box">
        <h3 class="ft-h">${escHtml(t("Comment faire"))}</h3>
        <ol class="ft-how">${test.how.map(x => `<li>${escHtml(t(x))}</li>`).join("")}</ol>
        <h3 class="ft-h">${escHtml(t("Échauffement conseillé"))}</h3>
        <p>${escHtml(t(test.warm))}</p>
        <p class="ft-tip">💡 ${escHtml(t(test.tip))}</p>
      </div>
      ${ftCautionHtml()}
      ${go}`}
      ${ftHistoryHtml(rows, kind)}
    </div>`, keep);
}

// ---------- noter ou corriger un résultat ----------
// id = résultat à corriger ; opts = { value, note } après le chrono
function ftForm(id, opts){
  const row = id ? ftRows.find(r => r.id === id) : null;
  if (id && !row) return;
  const { test, kind } = ft, value = row ? row.value : opts && opts.value;
  ft = { view: "form", test, kind, id: row ? row.id : null, timed: !!opts, note: opts && opts.note, late: !!(opts && opts.late) };
  const inp = (fid, label, val, mode, unit) => `<label class="ft-inp"><input type="text" inputmode="${mode}" maxlength="7" id="${fid}" value="${escHtml(val)}" aria-label="${escHtml(t(label))}" autocomplete="off"><span>${escHtml(unit)}</span></label>`;
  let fields, label;
  if (test.id === "plank"){
    label = "Temps tenu";
    fields = inp("ft-m", "Minutes", value ? Math.floor(value / 60) : "", "numeric", "min") + inp("ft-s", "Secondes", value ? value % 60 : "", "numeric", "s");
  } else if (test.id === "run12"){
    label = "Distance parcourue en 12 minutes";
    fields = inp("ft-v", label, value ? ftNum(ftShown(kind, value), 2) : "", "decimal", distanceUnitLabel());
  } else {
    label = "Nombre de pompes complètes";
    fields = inp("ft-v", label, value || "", "numeric", t("pompes"));
  }
  const today = localISODate(new Date());
  const sub = test.kinds.length > 1 ? " · " + t(ftKind(kind).n) : "";
  ftShow(test.ico + " " + escHtml(t(test.n) + sub), true, `<form class="it-setup" onsubmit="ftSubmit(event)" novalidate>
      ${ft.note ? `<p class="${ft.late ? "mob-pain" : "ft-ok"}" role="note">${escHtml(ft.note)}</p>` : ""}
      <div class="ft-box">
        <div class="ft-lbl">${escHtml(t(label))}</div>
        <div class="ft-inps">${fields}</div>
        <label class="ft-lbl" for="ft-date">${escHtml(t("Date du test"))}</label>
        <input type="date" id="ft-date" value="${escHtml(row ? row.tested_on : today)}" min="${FT_MIN_DATE}" max="${today}">
        <div class="ft-msg" id="ft-msg" role="alert"></div>
      </div>
      <button type="submit" class="it-start" id="ft-save">${escHtml(t("Enregistrer"))}</button>
      <button type="button" class="it-btn it-wide" onclick="ftBack()">${escHtml(t("Annuler"))}</button>
    </form>`);
  const v = document.getElementById("ft-v");
  ft.shown = v ? v.value : null;
  if (!opts) document.getElementById(v ? "ft-v" : "ft-m").focus({ preventScroll: true });
}
// { value } ou { msg }
function ftRead(){
  const raw = id => document.getElementById(id).value.trim();
  const int = s => s === "" ? 0 : /^\d+$/.test(s) ? Number(s) : NaN;
  if (ft.test.id === "plank"){
    const m = int(raw("ft-m")), s = int(raw("ft-s")), v = m * 60 + s;
    if (isNaN(v) || s > 59) return { msg: t("Vérifie le temps : les secondes vont de 0 à 59.") };
    if (!v) return { msg: t("Indique le temps tenu.") };
    return v > 36000 ? { msg: t("Vérifie le temps : il paraît trop long.") } : { value: v };
  }
  if (ft.test.id === "run12"){
    // Champ pas touché : la valeur d'origine est gardée telle quelle (pas d'arrondi en plus en miles)
    if (ft.id && raw("ft-v") === ft.shown) return { value: ftRows.find(r => r.id === ft.id).value };
    const s = raw("ft-v").replace(",", ".");
    if (!/^\d*\.?\d+$|^\d+\.$/.test(s) || !(Number(s) > 0)) return { msg: t("Indique la distance parcourue.") };
    const mi = distanceUnitLabel() === "mi", meters = Math.round(Number(s) / kmToDisplayDistance(1) * 10000) / 10;
    if (meters > 5500) return { msg: mi ? t("Distance trop grande pour 12 minutes : entre-la en miles, par exemple 1,46.") : t("Distance trop grande pour 12 minutes : entre-la en km, par exemple 2,35 pour 2350 m.") };
    return meters < 100 ? { msg: t("Vérifie la distance : elle paraît trop courte.") } : { value: meters };
  }
  const v = int(raw("ft-v"));
  if (!(v >= 1)) return { msg: t(ft.kind === "pushups" ? "Indique au moins 1 pompe complète. Si c'est trop dur pour l'instant, fais le test sur les genoux." : "Indique au moins 1 pompe complète.") };
  return v > 1000 ? { msg: t("Vérifie le nombre : il paraît trop grand.") } : { value: v };
}
async function ftSubmit(e){
  e.preventDefault();
  if (ftBusy || !ft || ft.view !== "form") return;
  const msg = document.getElementById("ft-msg"), date = document.getElementById("ft-date").value;
  const r = ftRead();
  if (!r.msg && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > localISODate(new Date()) || date < FT_MIN_DATE)) r.msg = t("Choisis une date passée ou aujourd'hui.");
  msg.textContent = r.msg || "";
  if (r.msg) return;
  const form = ft, save = document.getElementById("ft-save");
  ftBusy = true; save.disabled = true;
  let error;
  try {
    if (form.id) ({ error } = await supabaseClient.from("fitness_tests").update({ value: r.value, tested_on: date }).eq("id", form.id));
    else {
      form.row = form.row || { id: window.offlineUndo.uuid(), user_id: ftUser.id, test: form.kind, created_at: new Date().toISOString() }; // même id si on réessaie
      ({ error } = await supabaseClient.from("fitness_tests").insert({ ...form.row, value: r.value, tested_on: date }));
    }
  } catch (err){ error = err; }
  ftBusy = false;
  if (error){
    console.error("Tests de forme", error);
    if (ft === form){ msg.textContent = t("Le résultat n'a pas pu être enregistré. Réessaie."); save.disabled = false; }
    return;
  }
  ftToken++;   // une lecture partie avant cet envoi ne doit pas l'effacer de l'écran
  if (form.id) ftRows = ftRows.map(x => x.id === form.id ? { ...x, value: r.value, tested_on: date } : x);
  else ftRows.push({ id: form.row.id, test: form.kind, value: r.value, tested_on: date, created_at: form.row.created_at });
  ftRows = ftSort(ftRows);
  ftKeep();
  ftRenderCard();
  if (ft !== form) return;
  ft = { view: "test", test: form.test, kind: form.kind, saved: true };
  ftRenderTest();
  ft.saved = false;
}

async function ftDelete(id){
  const row = ftRows.find(r => r.id === id);
  if (!row) return;
  let gone = false;
  await undoableDelete({ table: "fitness_tests", id, label: "Résultat supprimé", confirm: { text: "Supprimer ce résultat ?" },
    // appelé après la suppression, puis encore une fois si elle est annulée
    refresh: async () => {
      gone = !gone;
      ftToken++;
      ftRows = ftSort(ftRows.filter(r => r.id !== id).concat(gone ? [] : [row]));
      ftKeep();
      ftRefresh();
    } });
}

// ---------- chrono (gainage : on compte le temps ; course : décompte de 12 minutes) ----------
function ftStart(){
  if (!ft || ftBlocked(ft.kind)) return;
  unlockRestAudio();
  ftStopTimer();
  const { test, kind } = ft, plank = test.id === "plank";
  ft = { view: "run", test, kind, startAt: Date.now() + FT_PREP * 1000, last: null };
  ftShow(test.ico + " " + escHtml(t(test.n)), true, `<div class="it-run it-prep" id="ft-run">
      <div class="it-phase" id="ft-phase" aria-live="polite">${escHtml(t("Prépare-toi"))}</div>
      <div class="it-time" id="ft-time">${itFmt(FT_PREP)}</div>
      ${plank ? "" : `<div class="it-bar"><div class="it-bar-fill" id="ft-bar"></div></div>`}
      <p class="it-hint">${escHtml(t(plank ? FT_STOP : test.tip))}</p>
      ${plank ? `<button type="button" class="it-start ft-stop" id="ft-stop" onclick="ftStopPlank()" disabled>■ ${escHtml(t("J'arrête"))}</button>` : `<p class="it-hint">${escHtml(t(FT_STOP))}</p>`}
    </div>`);
  liveWakeLock(true);
  ft.timer = setInterval(ftTick, 200);
}
function ftStopTimer(){
  if (!ft || !ft.timer) return;
  clearInterval(ft.timer);
  ft.timer = null;
  liveWakeLock(false);
}
function ftTick(){
  if (!ft || ft.view !== "run") return;
  const plank = ft.test.id === "plank", sec = (Date.now() - ft.startAt) / 1000, beep = strong => restBeep(restSoundPref(), strong);
  const time = document.getElementById("ft-time");
  if (sec < 0){
    const left = Math.ceil(-sec);
    time.textContent = itFmt(left);
    if (left !== ft.last && left <= 3) beep(false);
    ft.last = left;
    return;
  }
  if (!ft.going){
    ft.going = true;
    ft.last = 0;
    document.getElementById("ft-run").className = "it-run it-work";
    document.getElementById("ft-phase").textContent = t(plank ? "Tiens la position" : "Cours !");
    if (plank) document.getElementById("ft-stop").disabled = false;
    beep(true);
    restVibrate([200, 100, 200]);
  }
  if (plank){
    const n = Math.floor(sec);
    time.textContent = itFmt(n);
    if (n !== ft.last && n > 0 && n % 30 === 0) beep(false);
    ft.last = n;
    if (n >= 36000) ftStopPlank();
    return;
  }
  if (sec >= FT_RUN){ ftRunDone(sec - FT_RUN); return; }
  const left = Math.ceil(FT_RUN - sec);
  time.textContent = itFmt(left);
  document.getElementById("ft-bar").style.width = sec / FT_RUN * 100 + "%";
  if (left !== ft.last){
    if (left <= 3) beep(false);
    // mi-parcours et dernière minute : signal bref
    const word = left === FT_RUN / 2 ? "Mi-temps : 6 minutes" : left === 60 ? "Dernière minute" : "";
    if (left === FT_RUN / 2 - 10) document.getElementById("ft-phase").textContent = t("Cours !");
    if (word){ document.getElementById("ft-phase").textContent = t(word); beep(true); restVibrate([200]); }
    ft.last = left;
  }
}
function ftStopPlank(){
  if (!ft || ft.view !== "run") return;
  const sec = Math.floor((Date.now() - ft.startAt) / 1000);
  if (sec < 1) return;
  ftStopTimer();
  restVibrate([150]);
  ftForm(null, { value: Math.min(sec, 36000) });
}
// late : secondes écoulées depuis la fin (téléphone verrouillé, page en arrière-plan)
function ftRunDone(late){
  ftStopTimer();
  restBeep(restSoundPref(), true);
  restVibrate([250, 120, 250, 120, 400]);
  ftForm(null, { late: late >= 5, note: late < 5 ? t("C'est fini, bravo ! Marche quelques minutes, puis note ta distance.")
    : t("Les 12 minutes sont finies depuis {x} : note la distance à 12 minutes, pas celle de maintenant.", { x: itFmt(late) }) });
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) ftTick(); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !e.defaultPrevented && ft && (ft.view === "list" || ft.view === "test")) ftBack();
});
window.addEventListener("calosport-synced", () => { if (ftUser) ftLoad(ftUser); }); // tout est envoyé : relire le serveur
