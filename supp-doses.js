/* =====================================================================
   supp-doses.js — Compléments : une quantité par horaire (schema_v86)
   ---------------------------------------------------------------------
   Un complément = une ligne, avec autant de prises que voulu dans la
   journée et une quantité propre à chacune :
     times = ["06:30","12:00"], time_doses = {"06:30":4,"12:00":2}, dose_unit = "gelules".
   Compléments d'avant (time_doses vide) : la quantité est lue dans le texte
   libre « dosage » (« 2 gélules », « 6g »), sinon le texte reste affiché.
   Regroupement : si le même nom est noté plusieurs fois, la page propose de
   les réunir ; rien n'est changé avant « Enregistrer » (RPC merge_supplements,
   tout ou rien, prises déjà cochées gardées).
   Chargé par calories.html juste avant supp-stock.js.
   ===================================================================== */

// Unité → [un seul, plusieurs]. Même liste dans la base (schema_v86) et dans send-reminders.
const SUPP_UNITS = {
  gelules: ["gélule", "gélules"], comprimes: ["comprimé", "comprimés"], g: ["g", "g"], mg: ["mg", "mg"],
  ml: ["ml", "ml"], gouttes: ["goutte", "gouttes"], doses: ["dose", "doses"],
};
const SUPP_UNIT_RE = [
  [/^(g|gr|grammes?)$/, "g"], [/^(mg|milligrammes?)$/, "mg"], [/^(ml|millilitres?)$/, "ml"],
  [/^(gelules?|capsules?|caps?)$/, "gelules"], [/^(comprimes?|cp|cps|cachets?|tablets?)$/, "comprimes"],
  [/^(gouttes?|drops?)$/, "gouttes"], [/^doses?$/, "doses"],
];
const suppUnitOk = u => Object.prototype.hasOwnProperty.call(SUPP_UNITS, u || "");
const suppNorm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function suppUnitWord(u, n = 2) {
  const w = SUPP_UNITS[suppUnitOk(u) ? u : "doses"];
  return t(w[(window.i18nLang === "en" ? n === 1 : n < 2) ? 0 : 1]);
}
function suppQty(n, u) {
  const r = String(Math.round(Number(n) * 1000) / 1000);
  return `${window.i18nLang === "en" ? r : r.replace(".", ",")} ${suppUnitWord(u, Number(n))}`;
}

/* « 2 gélules » → { n: 2, unit: "gelules" } ; texte plus compliqué → null */
function suppParseDosage(text) {
  const m = /^(\d+(?:[.,]\d+)?) ?([a-z]+)\.?$/.exec(suppNorm(text));
  const unit = m && (SUPP_UNIT_RE.find(([re]) => re.test(m[2])) || [])[1];
  const n = m ? Number(m[1].replace(",", ".")) : 0;
  return unit && n > 0 && n <= 10000 ? { n, unit } : null;
}

/* Quantités d'un complément : { unit, by: { "06:30": 4 }, text: texte libre à montrer en plus } */
function suppPlan(s) {
  const by = Object.create(null), times = s.times || [], all = n => times.forEach(x => { by[x] = n; });
  if (s.time_doses && typeof s.time_doses === "object" && suppUnitOk(s.dose_unit)) {
    times.forEach(x => { const n = Number(s.time_doses[x]); if (n > 0) by[x] = n; });
    return { unit: s.dose_unit, by, text: s.dosage || "" };
  }
  const p = suppParseDosage(s.dosage), tracked = suppStockTracked(s);
  if (p && (!tracked || p.unit === s.stock_unit)) { all(p.n); return { unit: p.unit, by, text: "" }; }
  if (tracked) { all(Number(s.stock_dose)); return { unit: s.stock_unit, by, text: s.dosage || "" }; }
  return { unit: "", by, text: s.dosage || "" };
}

/* Sous le nom, dans le tableau du jour : la quantité de cette prise */
function suppDoseLabel(s, time) {
  const p = suppPlan(s);
  return [p.by[time] ? suppQty(p.by[time], p.unit) : "", p.text].filter(Boolean).join(" · ");
}

/* « Mes compléments » : quantité à côté du nom si elle ne change pas, sinon à côté de chaque horaire */
function suppNameHtml(s) {
  const p = suppPlan(s), times = s.times || [];
  const same = times.length && times.every(x => p.by[x] && p.by[x] === p.by[times[0]]);
  return escHtml([s.name, same ? suppQty(p.by[times[0]], p.unit) : "", p.text].filter(Boolean).join(" · "));
}
function suppTimesHtml(s) {
  const p = suppPlan(s), times = [...(s.times || [])].sort();
  const same = times.every(x => p.by[x] === p.by[times[0]]);
  const notes = s.notes ? escHtml(s.notes) : "";
  if (same) return `<div class="supp-meta">${escHtml(times.join(" · "))}${notes ? " — " + notes : ""}</div>`;
  return `<div class="supp-times">${times.map(x => `<span class="supp-time">${escHtml(x)}${p.by[x] ? ` <b>${escHtml(suppQty(p.by[x], p.unit))}</b>` : ""}</span>`).join("")}</div>`
    + (notes ? `<div class="supp-meta">${notes}</div>` : "");
}

/* ---------- formulaire ---------- */
let SUPP_MERGE = null; // { keep, others } pendant un regroupement
const suppEl = id => document.getElementById(id);

function addTimeRow(value, qty) {
  const list = suppEl("times-list"), rows = [...list.querySelectorAll(".time-row")];
  if (!value) { // nouvelle prise : un horaire pas encore utilisé et la même quantité que la précédente
    const used = new Set(rows.map(r => r.querySelector("input[type=time]").value));
    value = ["08:00", "12:00", "16:00", "20:00", ...Array.from({ length: 24 }, (_, h) => String((h + 6) % 24).padStart(2, "0") + ":00")].find(x => !used.has(x));
    if (qty == null && rows.length) qty = rows[rows.length - 1].querySelector(".time-qty").value;
  }
  const row = document.createElement("div");
  row.className = "time-row";
  row.innerHTML = `<input type="time" aria-label="Horaire" value="${escHtml(value || "08:00")}">
    <input type="number" class="time-qty" aria-label="Quantité" min="0" step="any" inputmode="decimal" placeholder="Quantité" value="${escHtml(qty == null ? "" : qty)}">
    <button aria-label="Retirer cet horaire" type="button" class="time-remove" onclick="this.parentElement.remove()">✕</button>`;
  list.appendChild(row);
}

/* L'unité choisie est rappelée au-dessus des quantités et du stock */
function suppUnitChanged() {
  const u = suppEl("supp-unit").value;
  document.querySelectorAll(".supp-stock-u").forEach(e => { e.textContent = `(${suppUnitWord(u)})`; });
}

/* d = { id, name, notes, text, unit, rows: [[horaire, quantité]] } ; stock : complément dont on reprend le stock */
function suppFormOpen(title, d, stock) {
  suppEl("supp-modal-title").textContent = title;
  suppEl("supp-id").value = d.id || "";
  suppEl("supp-name").value = d.name || "";
  suppEl("supp-notes").value = d.notes || "";
  suppEl("supp-dosage").value = d.text || "";
  suppEl("supp-dosage-field").hidden = !d.text; // ancien texte libre qu'on ne sait pas lire (« 1 cuillère »)
  suppEl("supp-unit").value = d.unit || "gelules";
  suppEl("supp-merge-hint").hidden = !SUPP_MERGE;
  suppEl("times-list").innerHTML = "";
  suppEl("supp-msg").textContent = "";
  d.rows.forEach(([x, n]) => addTimeRow(x, n == null ? "" : n));
  suppStockFormFill(stock);
  suppUnitChanged();
  openSuppOverlay();
}

function openAddSupplementModal() {
  SUPP_MERGE = null;
  suppFormOpen("Ajouter un complément", { rows: [["08:00", null]] }, null);
}

function openEditSupplementModal(id) {
  const s = SUPPLEMENTS.find(x => x.id === id);
  if (!s) return;
  SUPP_MERGE = null;
  const p = suppPlan(s), times = s.times && s.times.length ? s.times : ["08:00"];
  suppFormOpen("Modifier le complément", { id: s.id, name: s.name, notes: s.notes, text: p.text, unit: p.unit, rows: times.map(x => [x, p.by[x]]) }, s);
}

/* Lit le formulaire : { payload } ou { error } */
function suppFormRead() {
  const name = suppEl("supp-name").value.trim();
  if (!name) return { error: "Donne un nom à ton complément." };
  const rows = [...document.querySelectorAll("#times-list .time-row")].map(r => {
    const q = r.querySelector(".time-qty");
    return { time: r.querySelector("input[type=time]").value, raw: q.value.trim(), bad: q.validity && q.validity.badInput };
  }).filter(r => r.time).sort((a, b) => a.time < b.time ? -1 : 1);
  if (!rows.length) return { error: "Ajoute au moins un horaire." };
  if (rows.length > 12) return { error: "12 horaires au maximum par complément." }; // même limite en base (schema_v85)
  if (new Set(rows.map(r => r.time)).size < rows.length) return { error: "Deux prises ont le même horaire." };
  const doses = {};
  for (const r of rows) {
    const n = Number(r.raw.replace(",", "."));
    if (r.bad || (r.raw && !(n > 0 && n <= 10000))) return { error: "Vérifie les quantités : un nombre plus grand que 0." };
    if (r.raw) doses[r.time] = Math.round(n * 1000) / 1000;
  }
  const unit = suppEl("supp-unit").value, any = Object.keys(doses).length > 0;
  const stock = suppStockFormRead(rows.map(r => doses[r.time]), unit);
  if (stock.error) return stock;
  return { payload: {
    name, dosage: (!suppEl("supp-dosage-field").hidden && suppEl("supp-dosage").value.trim()) || null, notes: suppEl("supp-notes").value.trim() || null,
    times: rows.map(r => r.time), time_doses: any ? doses : null, dose_unit: any ? unit : null, active: true, ...stock.fields,
  } };
}

let suppSaving = false;
async function saveSupplement() {
  const msg = suppEl("supp-msg"), id = suppEl("supp-id").value, r = suppFormRead();
  if (r.error) { msg.textContent = r.error; return; }
  if (suppSaving) return; // double appui
  suppSaving = true;
  const p = r.payload, table = supabaseClient.from("user_supplements");
  const { error } = await (SUPP_MERGE
    ? supabaseClient.rpc("merge_supplements", {
        p_keep: SUPP_MERGE.keep, p_others: SUPP_MERGE.others, p_name: p.name, p_dosage: p.dosage, p_notes: p.notes, p_times: p.times, p_time_doses: p.time_doses,
        p_dose_unit: p.dose_unit, p_stock_pot: p.stock_pot, p_stock_qty: p.stock_qty, p_stock_dose: p.stock_dose, p_stock_unit: p.stock_unit })
    : id ? table.update(p).eq("id", id) : table.insert({ user_id: currentUser.id, ...p })
  ).then(x => x, e => ({ error: e }));
  suppSaving = false;
  if (error) { msg.textContent = "Erreur : " + error.message; return; }
  closeSuppOverlay();
  await loadSupplements();
}

/* ---------- regrouper le même complément noté plusieurs fois ---------- */
const suppSoloKey = () => "calosport-supp-solo-" + currentUser.id; // groupes que la personne veut laisser séparés
function suppSolo() { try { const a = JSON.parse(localStorage.getItem(suppSoloKey())); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
const suppGroupSig = g => g.map(s => s.id).sort().join(",");

/* Même nom, même unité, même texte libre : sinon ce sont sans doute deux produits différents */
function suppGroups(list) {
  const by = new Map();
  (list || []).filter(s => s.active !== false).forEach(s => {
    const p = suppPlan(s), k = [suppNorm(s.name), p.unit, suppNorm(p.text)].join("|");
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(s);
  });
  return [...by.values()].filter(g => g.length > 1 && g.length <= 21 && new Set(g.flatMap(s => s.times || [])).size <= 12);
}

function renderSuppGroups() {
  const el = suppEl("supp-groups");
  if (!el) return;
  const solo = suppSolo(), groups = suppGroups(SUPPLEMENTS).filter(g => !solo.includes(suppGroupSig(g)));
  el.innerHTML = groups.map(g => `
    <div class="supp-group">
      <div class="supp-group-title" translate="no">${escHtml(t("« {x} » est noté {n} fois", { x: g[0].name, n: g.length }))}</div>
      <div class="supp-group-text">Un seul suffit : une ligne par horaire, et un stock pour toutes les prises.</div>
      <div class="supp-group-actions">
        <button type="button" class="supp-group-yes" data-ids="${escHtml(suppGroupSig(g))}" onclick="openMergeSupplements(this.dataset.ids)">Regrouper</button>
        <button type="button" class="supp-group-no btn-reset" data-ids="${escHtml(suppGroupSig(g))}" onclick="keepSupplementsApart(this.dataset.ids)">Laisser comme ça</button>
      </div>
    </div>`).join("");
}

function keepSupplementsApart(sig) {
  try { localStorage.setItem(suppSoloKey(), JSON.stringify([...suppSolo(), sig].slice(-20))); } catch (e) {}
  renderSuppGroups();
}

function openMergeSupplements(sig) {
  const g = suppGroups(SUPPLEMENTS).find(x => suppGroupSig(x) === sig);
  if (!g) return;
  // Stock : celui du pot suivi le plus récemment mis à jour
  const stock = g.filter(suppStockTracked).sort((a, b) => a.stock_since < b.stock_since ? 1 : -1)[0] || null;
  const keep = stock || g[0], by = {};
  g.forEach(s => { const p = suppPlan(s); (s.times || []).forEach(x => { by[x] = (by[x] || 0) + (p.by[x] || 0); }); });
  const plan = suppPlan(keep), times = Object.keys(by).sort();
  SUPP_MERGE = { keep: keep.id, others: g.filter(s => s !== keep).map(s => s.id) };
  suppFormOpen("Regrouper en un seul complément", {
    name: keep.name, notes: [...new Set(g.map(s => (s.notes || "").trim()).filter(Boolean))].join(" · ").slice(0, 300), text: plan.text, unit: plan.unit,
    rows: (times.length ? times : ["08:00"]).map(x => [x, by[x] ? Math.round(by[x] * 1000) / 1000 : null]),
  }, stock);
}
