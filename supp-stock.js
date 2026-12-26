/* =====================================================================
   supp-stock.js — Stock de compléments (chantier 41, schema_v62)
   ---------------------------------------------------------------------
   Facultatif, un seul stock par complément (user_supplements) : taille du pot,
   unité, et quantité de chaque prise (time_doses, supp-doses.js, schema_v86).
   Le reste n'est jamais enregistré, il est calculé :
     reste = stock_qty − somme des quantités des prises cochées depuis stock_since
   → cocher une prise fait baisser le stock, la décocher le remet.
   Jours restants = reste ÷ total des quantités d'une journée.
   stock_dose = moyenne par prise : pour les compléments d'avant (time_doses vide)
   et les anciennes versions de l'appli.
   Alerte à 7 jours ou moins (bandeau de l'onglet Compléments + point sur
   l'onglet) ; notification push une fois par pot (send-reminders, 10 h).
   « J'ai racheté un pot » : stock_qty = reste + taille du pot, stock_since = maintenant.
   Chargé par calories.html (avant son script principal).
   ===================================================================== */

const SUPP_STOCK_ALERT_DAYS = 7;
let SUPP_STOCK_TAKEN = {}; // id du complément → quantité prise (prises cochées) depuis stock_since

function suppStockTracked(s) {
  return !!(s && s.stock_qty != null && Number(s.stock_dose) > 0 && Number(s.stock_pot) > 0 && s.stock_since);
}

/* Nombre affiché : au plus une décimale, virgule en français */
function suppStockNum(v) {
  const r = Math.round(Number(v) * 10) / 10;
  return window.i18nLang === "en" ? String(r) : String(r).replace(".", ",");
}
function suppStockUnit(u, n) { return suppUnitWord(u, n); }

/* Quantité d'une prise, d'après son horaire */
function suppStockDose(s, time) {
  const n = s.time_doses && typeof s.time_doses === "object" ? Number(s.time_doses[time]) : 0;
  return n > 0 ? n : Number(s.stock_dose);
}

/* { left, perDay, days, low, empty } ou null si le stock n'est pas suivi */
function suppStockInfo(s) {
  if (!suppStockTracked(s)) return null;
  const doses = (s.times && s.times.length ? s.times : [""]).map(x => suppStockDose(s, x));
  const left = Math.max(0, Number(s.stock_qty) - (SUPP_STOCK_TAKEN[s.id] || 0));
  const perDay = doses.reduce((a, b) => a + b, 0);
  const days = Math.floor(left / perDay + 1e-9);
  return { left, perDay, days, empty: left < Math.min(...doses) - 1e-9, low: days <= SUPP_STOCK_ALERT_DAYS };
}

/* Compte les prises cochées depuis le début de chaque pot suivi */
async function loadSuppStockCounts(supps) {
  SUPP_STOCK_TAKEN = {};
  const tracked = (supps || []).filter(suppStockTracked);
  if (!tracked.length) return;
  const minSince = tracked.map(s => s.stock_since).sort()[0];
  const { data, error } = await supabaseClient.from("supplement_logs")
    .select("supplement_id, scheduled_time, taken_at")
    .in("supplement_id", tracked.map(s => s.id))
    .gte("taken_at", minSince)
    .limit(5000);
  if (error) return;
  const byId = Object.fromEntries(tracked.map(s => [s.id, s]));
  (data || []).forEach(l => {
    const s = byId[l.supplement_id];
    if (s && new Date(l.taken_at).getTime() >= new Date(s.stock_since).getTime()) {
      SUPP_STOCK_TAKEN[s.id] = (SUPP_STOCK_TAKEN[s.id] || 0) + suppStockDose(s, l.scheduled_time);
    }
  });
}

/* Ligne sous un complément dans « Mes compléments » */
function suppStockLineHtml(s) {
  const i = suppStockInfo(s);
  if (!i) return "";
  const u = suppStockUnit(s.stock_unit, i.left);
  const txt = i.empty
    ? t("Pot vide")
    : `${t("Reste {x}", { x: `${suppStockNum(i.left)} ${u}` })} · ${i.days <= 1 ? t("≈ 1 jour") : t("≈ {n} jours", { n: i.days })}`;
  const refill = i.low
    ? ` <button type="button" class="supp-refill btn-reset" onclick="suppRefill('${s.id}')">${t("🔄 J'ai racheté un pot")}</button>`
    : "";
  return `<div class="supp-stock ${i.low ? "low" : ""}">📦 ${txt}${refill}</div>`;
}

/* Bandeau en haut de l'onglet Compléments : pots qui finissent dans 7 jours ou moins */
function renderSuppStockAlert(supps) {
  const el = document.getElementById("supp-stock-alert");
  const low = (supps || []).filter(s => s.active !== false).map(s => ({ s, i: suppStockInfo(s) })).filter(x => x.i && x.i.low);
  const tab = document.getElementById("tab-supplements-btn");
  if (tab) tab.classList.toggle("has-alert", low.length > 0);
  if (!el) return;
  if (!low.length) { el.innerHTML = ""; el.style.display = "none"; return; }
  el.style.display = "block";
  el.innerHTML = `<div class="supp-alert-title">${t("📦 Bientôt plus de stock")}</div>` + low.map(({ s, i }) => `
    <div class="supp-alert-row">
      <div class="supp-alert-text"><b>${escHtml(s.name)}</b>${window.i18nLang === "en" ? ":" : " :"} ${i.empty ? t("pot vide") : i.days <= 1 ? t("plus que 1 jour environ") : t("plus que {n} jours environ", { n: i.days })}</div>
      <button type="button" class="supp-refill btn-reset" onclick="suppRefill('${s.id}')">${t("🔄 J'ai racheté un pot")}</button>
    </div>`).join("");
}

/* « J'ai racheté un pot » : on ajoute un pot au reste et on repart de maintenant */
async function suppRefill(id) {
  const s = (typeof SUPPLEMENTS !== "undefined" ? SUPPLEMENTS : []).find(x => x.id === id);
  const i = suppStockInfo(s);
  if (!i) return;
  const u = suppStockUnit(s.stock_unit);
  const newQty = Math.round((i.left + Number(s.stock_pot)) * 10) / 10;
  if (!await appConfirm(t("Ajouter un pot de {x} ? Nouveau stock : {y}.", { x: `${suppStockNum(s.stock_pot)} ${u}`, y: `${suppStockNum(newQty)} ${u}` }), { ok: t("Ajouter") })) return;
  const { error } = await supabaseClient.from("user_supplements")
    .update({ stock_qty: newQty, stock_since: new Date().toISOString() }).eq("id", id);
  if (error) { appAlert(t("Erreur : {e}", { e: error.message })); return; }
  await loadSupplements();
}

/* ---------- formulaire (fenêtre Ajouter / Modifier un complément) ---------- */
function suppStockToggle() {
  const on = document.getElementById("supp-stock-on").checked;
  document.getElementById("supp-stock-fields").style.display = on ? "block" : "none";
}

function suppStockFormFill(s) {
  const i = suppStockInfo(s);
  document.getElementById("supp-stock-on").checked = !!i;
  document.getElementById("supp-stock-pot").value = i ? suppStockNum(s.stock_pot).replace(",", ".") : "";
  document.getElementById("supp-stock-left").value = i ? String(Math.round(i.left * 10) / 10) : "";
  suppStockToggle();
}

/* Lit le formulaire : { fields } à ajouter au payload, ou { error }. doses = quantité de chaque prise de la journée */
function suppStockFormRead(doses, unit) {
  if (!document.getElementById("supp-stock-on").checked) {
    return { fields: { stock_pot: null, stock_qty: null, stock_dose: null, stock_unit: null, stock_since: null } };
  }
  const num = id => { const v = String(document.getElementById(id).value || "").replace(",", ".").trim(); return v === "" ? NaN : Number(v); };
  const pot = num("supp-stock-pot");
  let left = num("supp-stock-left");
  if (!(pot > 0) || pot > 100000) return { error: t("Indique la taille du pot.") };
  if (doses.some(n => !(n > 0))) return { error: t("Indique la quantité de chaque prise pour suivre ton stock.") };
  if (Math.max(...doses) > pot) return { error: t("La quantité par prise dépasse la taille du pot.") };
  if (isNaN(left)) left = pot; // champ vide : pot neuf
  if (left < 0 || left > 200000) return { error: t("Vérifie ce qu'il te reste.") };
  // On repart toujours de « ce qu'il me reste » maintenant : changer la dose ne réécrit pas le passé
  return { fields: { stock_pot: pot, stock_qty: left, stock_dose: Math.max(0.0001, Math.round(doses.reduce((a, b) => a + b, 0) / doses.length * 10000) / 10000), stock_unit: unit, stock_since: new Date().toISOString() } };
}
