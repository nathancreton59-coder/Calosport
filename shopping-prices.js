// Calosport — prix de la liste de courses (chantier 69, page Recettes → 🛒 Courses).
// On note une fois le prix d'un article (facultatif) : il est retrouvé les fois suivantes, et le total estimé s'affiche
// au-dessus de la liste (reste à acheter / déjà dans le panier). S'il manque des prix, le total est « au moins X € ».
//
// Les prix restent sur l'appareil (localStorage calosport-prix-<id>) : jamais écrits dans MP.shopping, donc jamais envoyés
// au serveur ni aux amis d'une liste partagée, ni dans la liste envoyée en texte. Marche hors ligne.
// Ce n'est pas une copie mais le seul exemplaire : ils survivent à une déconnexion (sinon tout serait à retaper). offline.js
// les efface si un autre compte se connecte ou si la session est fermée à distance ; settings.html à la suppression du compte.
//
// Enregistré : { cur: "EUR", p: { clé: { v: prix, u: "kg" | "pc" | "pack", pc: poids d'une pièce } } }
//   clé = « q: » (article avec une quantité, venu d'une recette) ou « a: » (article écrit à la main) + nom simplifié.
//   u : au kilo ou au litre, à la pièce, ou pack = compté une seule fois (paquet, article écrit à la main).
// Utilise MP, RAYONS, shName, fmtQty, renderShopping (courses.js), escHtml, appAlert (pwa.js), t (i18n.js).

const SP_CURRENCIES = [["EUR", "€ (euro)"], ["CHF", "CHF (franc suisse)"], ["CAD", "$ CA (dollar canadien)"], ["GBP", "£ (livre)"], ["USD", "$ US (dollar)"]];
const SP_MAX = 10000;
const spKey = () => "calosport-prix-" + (currentUser ? currentUser.id : "x");

function spLoad(){
  let d = null;
  try { d = JSON.parse(localStorage.getItem(spKey()) || "null"); } catch (e) {}
  const okCur = d && SP_CURRENCIES.some(c => c[0] === d.cur);
  return { cur: okCur ? d.cur : "EUR", p: d && d.p && typeof d.p === "object" ? d.p : {} };
}
function spStore(d){
  try { localStorage.setItem(spKey(), JSON.stringify(d)); return true; } catch (e) { return false; }
}

// « Œufs », « oeuf » et « OEUFS » donnent le même nom : sans accents, majuscules, ponctuation ni pluriel
function spName(name){
  const s = String(name || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/\p{M}/gu, "");
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => w.length > 3 ? w.replace(/[sx]$/, "") : w);
  return words.join(" ") || s.trim();
}
const spHasQty = it => +it.g > 0;
// Prix enregistré pour un article : [clé, prix], ou null. Un prix « paquet » sert aussi à l'autre sorte d'article du même nom.
function spFind(it, d){
  const n = spName(it.n), own = (spHasQty(it) ? "q:" : "a:") + n, other = (spHasQty(it) ? "a:" : "q:") + n;
  const good = e => e && Number.isFinite(e.v) && e.v >= 0;
  if (good(d.p[own])) return [own, d.p[own]];
  if (good(d.p[other]) && d.p[other].u === "pack") return [other, d.p[other]];
  return null;
}
// Nombre de pièces : le même que celui affiché dans la liste (« ≈ 3 »)
const spPieces = (g, pc) => Math.max(1, Math.round(g / pc));
// Montant d'une ligne en centimes
function spCents(it, e){
  let v = e.v;
  if (e.u === "kg" && spHasQty(it)) v = e.v * it.g / 1000;
  else if (e.u === "pc" && spHasQty(it) && (it.pc || e.pc)) v = e.v * spPieces(it.g, it.pc || e.pc);
  return Math.round(v * 100);
}
function spMoney(cents, cur){
  return new Intl.NumberFormat(window.i18nLang === "en" ? "en-GB" : "fr-FR", { style: "currency", currency: cur }).format(cents / 100);
}
// Prix tapé : « 2,50 », « 2.50 € », « 1 234,50 »… → nombre ; null si vide ; NaN si ce n'est pas un prix
function spParse(txt){
  let s = String(txt || "").replace(/[\s\u00a0\u202f]/g, "").replace(/€|\$|£|chf|eur/gi, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")){   // les deux : le dernier est la virgule, l'autre sépare les milliers
    const dec = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
    s = s.split(dec === "," ? "." : ",").join("");
  }
  s = s.replace(",", ".");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const v = Math.round(parseFloat(s) * 100) / 100;
  return v < SP_MAX ? v : NaN;
}

// ---------- affichage dans la liste (appelé par renderShopping) ----------
function spButtonHtml(it, i, d){
  const f = spFind(it, d), name = shName(it);
  const price = f && spMoney(spCents(it, f[1]), d.cur);
  const label = f ? t("Prix de {x} : {y}. Modifier", { x: name, y: price }) : t("Noter le prix de {x}", { x: name });
  return `<button type="button" class="sp-btn btn-reset only-nut${f ? "" : " none"}" data-sp="${i}" onclick="spOpen(${i})" aria-label="${escHtml(label)}">${f ? `<span translate="no">${escHtml(price)}</span>` : t("+ prix")}</button>`;
}
function spSum(items, d){
  let cents = 0, missing = 0;
  items.forEach(it => { const f = spFind(it, d); if (f) cents += spCents(it, f[1]); else missing++; });
  return { n: items.length, cents, missing };
}
function spRenderTotal(d){
  const el = document.getElementById("sp-total");
  if (!el) return;
  const all = spSum(MP.shopping, d);
  el.hidden = !mpLoaded || !all.n;
  if (el.hidden) return;
  if (all.missing === all.n){
    el.innerHTML = `<div class="sp-hint">💶 ${t("Touche « + prix » à côté d'un article : son prix est retenu pour les prochaines fois et le total s'affiche ici.")}</div>`;
    return;
  }
  const line = (label, s, big) => {
    const none = s.missing === s.n;
    const sum = none ? t("aucun prix noté") : t(s.missing ? "au moins {x}" : "environ {x}", { x: spMoney(s.cents, d.cur) });
    const miss = s.missing ? `<small>${s.missing > 1 ? t("{n} articles sans prix", { n: s.missing }) : t("1 article sans prix")}</small>` : "";
    return `<div class="sp-line${big ? " big" : ""}"><span>${t(label)}${miss}</span><b translate="no">${escHtml(sum)}</b></div>`;
  };
  const left = spSum(MP.shopping.filter(x => !x.c), d), done = spSum(MP.shopping.filter(x => x.c), d);
  el.innerHTML = (left.n ? line("Reste à acheter", left, true) : "")
    + (done.n ? line("Dans le panier", done, !left.n) : "")
    + (left.n && done.n ? line("Toute la liste", all) : "");
}

// ---------- fenêtre « prix d'un article » ----------
let spItem = null;
function spDialog(){
  let dlg = document.getElementById("sp-dialog");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "sp-dialog"; dlg.className = "sp-dialog";
  dlg.setAttribute("aria-labelledby", "sp-title");
  dlg.innerHTML = `<form novalidate>
      <div class="shs-title" id="sp-title"></div>
      <div class="sp-fields">
        <input type="text" inputmode="decimal" autocomplete="off" maxlength="14" class="search-input" id="sp-price" placeholder="${t("ex. 2,50")}" aria-label="${t("Prix")}" aria-describedby="sp-msg">
        <select class="search-input" id="sp-cur" aria-label="${t("Monnaie")}">${SP_CURRENCIES.map(([c, l]) => `<option value="${c}">${t(l)}</option>`).join("")}</select>
      </div>
      <div class="sp-units" id="sp-units" role="radiogroup" aria-label="${t("Ce prix est")}"></div>
      <div class="sp-msg" id="sp-msg" role="status"></div>
      <div class="shs-note">🔒 ${t("Tes prix restent sur cet appareil : tes amis ne les voient pas, même sur une liste partagée. Ils sont gardés si tu te déconnectes, et effacés si un autre compte se connecte ici.")}</div>
      <div class="shs-actions">
        <button type="button" class="mp-mini danger" id="sp-clear">${t("Effacer le prix")}</button>
        <button type="button" class="mp-mini" id="sp-cancel">${t("Annuler")}</button>
        <button type="submit" class="rec-create-btn">${t("Enregistrer")}</button>
      </div></form>`;
  document.body.appendChild(dlg);
  dlg.querySelector("form").addEventListener("submit", e => { e.preventDefault(); spSave(); });
  dlg.addEventListener("input", spPreview);
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  document.getElementById("sp-cancel").onclick = () => dlg.close();
  document.getElementById("sp-clear").onclick = spClear;
  // Retour au bouton de l'article (la liste a pu être redessinée entre-temps)
  dlg.addEventListener("close", () => {
    const i = spItem ? MP.shopping.findIndex(x => x.k === spItem.k) : -1;
    const b = document.querySelector(`[data-sp="${i}"]`);
    if (b) b.focus();
  });
  return dlg;
}
function spOpen(i){
  const it = MP.shopping[i];
  if (!it) return;
  spItem = { ...it };
  const dlg = spDialog(), d = spLoad(), f = spFind(it, d);
  document.getElementById("sp-title").innerHTML = t("Prix de {x}", { x: `<span translate="no">${escHtml(shName(it))}</span>` });
  const inp = document.getElementById("sp-price");
  inp.value = f ? (window.i18nLang === "en" ? f[1].v.toFixed(2) : f[1].v.toFixed(2).replace(".", ",")) : "";
  document.getElementById("sp-cur").value = d.cur;
  document.getElementById("sp-clear").hidden = !f;
  const box = document.getElementById("sp-units");
  if (spHasQty(it)){
    const units = [["kg", it.ml ? "au litre" : "au kilo"]];
    if (it.pc || (f && f[1].pc)) units.push(["pc", "à la pièce"]);
    units.push(["pack", "le paquet"]);
    // Proposé la première fois : les œufs à la pièce, les produits frais au kilo, le reste au paquet
    let u = f ? f[1].u : it.k === "n:oeuf" ? "pc" : it.r === RAYONS[0] || it.r === RAYONS[1] ? "kg" : "pack";
    if (!units.some(x => x[0] === u)) u = "pack";
    box.innerHTML = units.map(([k, l]) => `<label><input type="radio" name="sp-unit" value="${k}"${k === u ? " checked" : ""}><span>${t(l)}</span></label>`).join("");
  } else box.innerHTML = "";
  box.hidden = !spHasQty(it);
  spPreview();
  dlg.showModal();
  inp.focus(); inp.select();
}
function spEntry(){
  const u = document.querySelector("#sp-units input:checked");
  const e = { v: spParse(document.getElementById("sp-price").value), u: u ? u.value : "pack" };
  if (e.u === "pc"){ const f = spFind(spItem, spLoad()); e.pc = spItem.pc || (f && f[1].pc); }
  return e;
}
function spPreview(){
  const e = spEntry(), msg = document.getElementById("sp-msg");
  msg.classList.toggle("bad", Number.isNaN(e.v));
  if (Number.isNaN(e.v)) msg.textContent = t("Écris un prix, par exemple 2,50.");
  else if (e.u === "pack") msg.textContent = spHasQty(spItem)
    ? t("Compté une seule fois, quelle que soit la quantité.")
    : t("Le prix de cet article tel que tu l'as écrit.");
  else msg.textContent = e.v === null ? "" : t("Pour {x} : environ {y}", { x: fmtQty(spItem), y: spMoney(spCents(spItem, e), document.getElementById("sp-cur").value) });
}
function spSave(){
  const e = spEntry(), d = spLoad();
  if (Number.isNaN(e.v)){ spPreview(); document.getElementById("sp-price").focus(); return; }
  d.cur = document.getElementById("sp-cur").value;
  if (e.v === null) spForget(d);
  else d.p[(spHasQty(spItem) ? "q:" : "a:") + spName(spItem.n)] = e;
  spFinish(d);
}
function spForget(d){ for (let f; (f = spFind(spItem, d));) delete d.p[f[0]]; }
function spClear(){ const d = spLoad(); spForget(d); spFinish(d); }
function spFinish(d){
  const ok = spStore(d);
  renderShopping();
  document.getElementById("sp-dialog").close();
  if (!ok) appAlert("Prix non enregistré : ton navigateur n'a plus de place ou bloque le stockage.");
}

// Prix modifié dans un autre onglet
window.addEventListener("storage", e => { if (currentUser && mpLoaded && e.key === spKey()) renderShopping(); });
