// Calosport — « Signaler une erreur » sur un aliment de la bibliothèque commune (chantier 71).
//
// Le signalement part dans la table food_reports (schema_v77), à vérifier à la main : la bibliothèque commune ne change
// jamais toute seule. Un seul signalement en attente par aliment, 10 par 24 h (le serveur a le dernier mot).
// Pas de bouton sur mes propres aliments ; un aliment que j'ai scanné vient d'une base publique de produits et a été
// enregistré chez moi : on renvoie vers la Bibliothèque pour le corriger.
// « Créer ma version corrigée » remplit le formulaire « nouvel aliment » existant (openCustomFoodFields / saveCustomFood).
// Hors ligne : le signalement attend dans la file d'offline.js.

const FRP_MAX_DAY = 10;
const FRP_BAD_TEXT = /[\u0000-\u001f\u007f<>@]/;   // même règle que la base : ni adresse e-mail, ni code
const FRP_ITEMS = [
  { k: "calories",  label: "Calories",  food: "calories_per_100g", col: "calories", max: 900 },
  { k: "proteines", label: "Protéines", food: "protein_per_100g",  col: "protein_g", max: 100 },
  { k: "glucides",  label: "Glucides",  food: "carbs_per_100g",    col: "carbs_g", max: 100 },
  { k: "lipides",   label: "Lipides",   food: "fat_per_100g",      col: "fat_g", max: 100 },
  { k: "nom",       label: "Nom" },
  { k: "portion",   label: "Portion" },
];

let frpReports = null;      // mes signalements en attente (null = pas encore lus)
let frpRecent = 0;          // envoyés depuis 24 h
let frpOff = false;         // table absente (migration pas encore appliquée) : aucun bouton
let frpLoading = null, frpSending = false, frpOpener = null, frpFood = null;

function frpLoad(){
  if (!frpLoading) frpLoading = (async () => {
    const { data, error } = await supabaseClient.from("food_reports").select("*").eq("user_id", currentUser.id);
    if (error){
      if (["PGRST205", "42P01"].includes(error.code)) frpOff = true;
      return;                 // lecture impossible : on laisse signaler, le serveur refuse les doublons
    }
    const day = Date.now() - 864e5;
    frpReports = (data || []).filter(r => !r.handled_at);
    frpRecent = (data || []).filter(r => !r.created_at || Date.parse(r.created_at) > day).length;
  })().finally(() => { frpLoading = null; });
  return frpLoading;
}
// L'aliment commun de la bibliothèque (un favori peut n'être qu'une copie sans propriétaire connu)
const frpCommon = food => food && food.id ? FOOD_LIBRARY.find(f => f.id === food.id && !f.user_id) || null : null;
const frpReported = food => (frpReports || []).find(r => r.food_id === food.id) || null;
const frpKcal = kcal => String(Math.round(kcalToDisplayEnergy(+kcal || 0) * 10) / 10);
const frpOnline = () => navigator.onLine !== false;

// Ma version : un de mes aliments qui porte le même nom, ou le nom que j'ai proposé
function frpOwnVersion(food){
  const rep = frpReported(food);
  const names = [food.name, foodDisplayName(food), rep && rep.name].filter(Boolean).map(normalizeFoodText);
  return FOOD_LIBRARY.find(f => f.user_id && names.includes(normalizeFoodText(f.name))) || null;
}

// ---------- ligne sous l'aliment choisi ----------
function frRender(){
  const row = document.getElementById("food-report-row");
  if (!row) return;
  const food = frpCommon(selectedFood);
  row.hidden = true; row.innerHTML = "";
  if (selectedFood && selectedFood.barcode && !selectedFood.id){   // tout juste scanné, pas encore dans ma bibliothèque
    row.innerHTML = `${t("Nouveau produit : il sera gardé dans ta bibliothèque.")} <button type="button" class="frp-link" onclick="editScannedFood()">${t("Corriger ses valeurs")}</button>`;
    row.hidden = false;
    return;
  }
  if (selectedFood && selectedFood.user_id && selectedFood.barcode){
    row.innerHTML = `${t("Produit scanné, enregistré chez toi seulement.")} <a class="frp-link" href="library.html">${t("Corriger ses valeurs")}</a>`;
    row.hidden = false;
    return;
  }
  if (!food || frpOff) return;
  if (frpReports === null && !frRender.asked){
    frRender.asked = true;
    frpLoad().then(() => { frRender.asked = frpReports !== null; frpDraw(); });
    return;
  }
  frpDraw();
}
function frpDraw(){
  const row = document.getElementById("food-report-row"), food = frpCommon(selectedFood);
  if (!row || !food || frpOff) return;
  row.innerHTML = `<button type="button" class="frp-link" id="frp-open" onclick="frpOpen(this)">${t(frpReported(food) ? "✓ Erreur signalée, à vérifier" : "Signaler une erreur")}</button>`;
  row.hidden = false;
}

// ---------- fenêtre ----------
function frpOpen(opener){
  const food = frpCommon(selectedFood);
  if (!food) return;
  frpFood = food; frpOpener = opener;
  let el = document.getElementById("food-report-overlay");
  if (!el){
    el = document.createElement("div");
    el.className = "modal-overlay"; el.id = "food-report-overlay";
    el.innerHTML = `<div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="frp-title" tabindex="-1"></div>`;
    document.body.appendChild(el);
    el.addEventListener("click", e => { if (e.target === el) frpClose(); });
    el.addEventListener("keydown", e => {
      if (e.key === "Escape"){ frpClose(); return; }
      if (e.key !== "Tab") return;
      const all = [...el.querySelectorAll("button, input")].filter(x => !x.disabled && x.offsetParent);
      const first = all[0], end = all[all.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || !all.includes(a))){ e.preventDefault(); end.focus(); }
      else if (!e.shiftKey && a === end){ e.preventDefault(); first.focus(); }
    });
  }
  const rep = frpReported(food);
  if (rep) frpDone(rep, t("Tu as déjà signalé cet aliment. Merci, ce sera vérifié.")); else frpForm();
  el.classList.add("open");
  el.firstElementChild.scrollTop = 0;
  el.firstElementChild.focus();
}
function frpClose(){
  if (frpSending) return;
  const el = document.getElementById("food-report-overlay");
  if (el) el.classList.remove("open");
  frpFood = null;
  const back = frpOpener && frpOpener.isConnected ? frpOpener : document.getElementById("frp-open");
  if (back) back.focus({ preventScroll: true });
}
const frpSheet = () => document.querySelector("#food-report-overlay .modal-sheet");

function frpCurrent(it){
  if (it.k === "nom") return "";
  if (it.k === "portion"){ const u = foodUnit(frpFood); return u ? `1 ${u.label} = ${fmtNum(u.g)} g` : t("aucune"); }
  return it.k === "calories" ? `${frpKcal(frpFood.calories_per_100g)} ${energyUnitLabel()}` : `${+frpFood[it.food] || 0} g`;
}
function frpForm(){
  const field = (id, label, attrs) => `<div class="modal-field"><label for="${id}">${label}</label><input id="${id}" autocomplete="off" ${attrs}></div>`;
  const num = `type="number" min="0" step="any" inputmode="decimal"`;
  const unit = foodUnit(frpFood);
  frpSheet().innerHTML = `
    <div class="modal-title" id="frp-title">${t("Signaler une erreur")}</div>
    <div class="frp-food" translate="no">${escHtml(foodDisplayName(frpFood))}</div>
    <div class="frp-note">${t("Coche ce qui est faux, pour 100 g. La bonne valeur est facultative : recopie-la depuis l'emballage si tu l'as.")}</div>
    ${FRP_ITEMS.map(it => {
      const cur = frpCurrent(it);
      return `<div class="frp-item">
        <label class="cd-check"><input type="checkbox" id="frp-c-${it.k}" onchange="frpToggle('${it.k}')"> <span>${t(it.label)}</span>${cur ? `<b class="cd-k" translate="no">${escHtml(cur)}</b>` : ""}</label>
        <div class="frp-fields" id="frp-f-${it.k}" hidden>${
          it.k === "nom" ? field("frp-nom", t("Le bon nom (facultatif)"), `type="text" maxlength="80"`)
          : it.k === "portion" ? field("frp-ul", t("Unité"), `type="text" maxlength="40" value="${unit ? escHtml(unit.label) : ""}"`) + field("frp-portion", t("Poids d'une unité (g)"), num)
          : field("frp-" + it.k, it.k === "calories" ? t("Bonne valeur en {x} (facultatif)", { x: energyUnitLabel() }) : t("Bonne valeur en g (facultatif)"), num)}</div>
      </div>`;
    }).join("")}
    <div class="frp-err" id="frp-err" role="alert"></div>
    <div class="modal-actions">
      <button type="button" class="modal-btn cancel" onclick="frpClose()">${t("Annuler")}</button>
      <button type="button" class="modal-btn save" id="frp-send" onclick="frpSend()" disabled>${t("Envoyer")}</button>
    </div>`;
}
function frpToggle(k){
  const on = document.getElementById("frp-c-" + k).checked;
  document.getElementById("frp-f-" + k).hidden = !on;
  document.getElementById("frp-send").disabled = !FRP_ITEMS.some(it => document.getElementById("frp-c-" + it.k).checked);
  document.getElementById("frp-err").textContent = "";
}

// Lit la fenêtre : { row } prêt à envoyer, ou { error }
function frpRead(){
  const val = id => document.getElementById(id), row = { wrong: [] };
  const now = {};           // valeurs telles qu'elles seraient après correction (null = fausse mais inconnue)
  for (const it of FRP_ITEMS){
    const on = document.getElementById("frp-c-" + it.k).checked;
    if (it.col) now[it.k] = on ? null : +frpFood[it.food] || 0;
    if (!on) continue;
    row.wrong.push(it.k);
    const input = val("frp-" + it.k), raw = input.value.trim();
    if (input.validity.badInput) return { error: t("Écris un nombre, par exemple 12,5.") };
    if (it.k === "nom"){
      if (!raw) continue;
      if (raw.length < 2 || FRP_BAD_TEXT.test(raw)) return { error: t("Ce nom n'est pas possible.") };
      if (raw === foodDisplayName(frpFood) || raw === frpFood.name) return { error: t("Le nom proposé est déjà celui de l'aliment.") };
      row.name = raw;
    } else if (it.k === "portion"){
      if (!raw) continue;
      const label = val("frp-ul").value.trim(), g = Math.round(+raw * 10) / 10, u = foodUnit(frpFood);
      if (!label || FRP_BAD_TEXT.test(label) || !(g > 0 && g <= 5000)) return { error: t("Pour la portion, indique le nom de l'unité et son poids, entre 0,1 et 5 000 g.") };
      if (u && u.label === label && u.g === g) return { error: t("La portion proposée est déjà celle de l'aliment.") };
      row.unit_label = label; row.unit_g = g;
    } else if (raw){
      let v = +raw;
      if (it.k === "calories"){ v = displayEnergyToKcal(v); v = v < 10 ? Math.round(v * 10) / 10 : Math.round(v); }
      else v = Math.round(v * 100) / 100;
      if (!(v >= 0 && v <= it.max)) return { error: it.k === "calories"
        ? t("Impossible : pour 100 g, il faut une valeur entre 0 et {x}.", { x: `${Math.round(kcalToDisplayEnergy(900))} ${energyUnitLabel()}` })
        : t("Impossible : il faut une valeur entre 0 et 100 g pour 100 g.") };
      if (it.k === "calories" ? frpKcal(v) === frpKcal(frpFood[it.food]) : v === (+frpFood[it.food] || 0)) return { error: t("Une valeur proposée est la même que celle enregistrée.") };
      row[it.col] = now[it.k] = v;
    }
  }
  // Ensemble possible ? Seulement si la personne propose au moins une de ces valeurs
  if (FRP_ITEMS.some(it => it.col && row[it.col] != null)){
    const { calories: c, proteines: p, glucides: g, lipides: f } = now;
    if ((p || 0) + (g || 0) + (f || 0) > 101) return { error: t("Impossible : protéines, glucides et lipides dépassent 100 g à eux trois. Vérifie, ou coche aussi la valeur qui est fausse.") };
    if (c != null){
      // Au plus : ce qui n'est ni protéine, ni glucide, ni lipide serait de l'alcool pur (7 kcal/g). Au moins : protéines et lipides.
      const high = [p, g, f].includes(null) ? 900 : 4 * p + 4 * g + 9 * f + 7 * Math.max(0, 100 - p - g - f);
      const low = 4 * (p || 0) + 9 * (f || 0);
      if (c > high * 1.05 + 5) return { error: t("Ces calories sont trop élevées pour ces protéines, glucides et lipides. Vérifie, ou coche aussi la valeur qui est fausse.") };
      if (c < low * 0.8 - 5) return { error: t("Ces calories sont trop basses pour ces protéines et lipides. Vérifie, ou coche aussi la valeur qui est fausse.") };
    }
  }
  return { row };
}

async function frpSend(){
  if (frpSending) return;
  const err = document.getElementById("frp-err"), btn = document.getElementById("frp-send"), food = frpFood;
  const { row, error: bad } = frpRead();
  if (bad){ err.textContent = bad; err.scrollIntoView({ block: "nearest" }); return; }
  const limit = t("Tu as atteint la limite de {n} signalements par jour. Réessaie demain.", { n: FRP_MAX_DAY });
  if (frpRecent >= FRP_MAX_DAY){ err.textContent = limit; return; }
  err.textContent = ""; frpSending = true; btn.disabled = true;
  let res;
  try {
    res = await supabaseClient.from("food_reports").insert(Object.assign({ user_id: currentUser.id, food_id: food.id }, row)).select().single();
  } catch (e){ res = { error: e }; }
  frpSending = false;
  const { data, error } = res, code = error && error.code, msg = String(error && error.message || "");
  if (error && code !== "23505"){
    btn.disabled = false;
    err.textContent = /food_report_limit/.test(msg) ? limit
      : /food_report_food/.test(msg) ? t("Cet aliment n'est plus dans la bibliothèque commune.")
      : t("Le signalement n'est pas parti. Réessaie dans un moment.");
    err.scrollIntoView({ block: "nearest" });
    return;
  }
  const rep = data || Object.assign({ food_id: food.id }, row);
  frpReports = (frpReports || []).concat(rep);
  if (!error) frpRecent++;
  frpDraw();
  // Sans created_at, la réponse vient de la file hors ligne : rien n'est encore parti
  frpDone(rep, error ? t("Tu as déjà signalé cet aliment. Merci, ce sera vérifié.")
    : data.created_at ? t("Signalement envoyé, merci !")
    : t("📴 Hors ligne : ton signalement est gardé sur cet appareil. Il partira au retour du réseau."));
}

function frpDone(rep, title){
  const own = frpOwnVersion(frpFood);
  frpSheet().innerHTML = `
    <div class="modal-title" id="frp-title">${t("Signaler une erreur")}</div>
    <div class="frp-food" role="status">${title}</div>
    <div class="frp-note">${t("La bibliothèque commune ne change qu'après vérification.")} ${own ? t("En attendant, tu peux utiliser ta version de cet aliment.") : t("En attendant, tu peux créer ta version corrigée : elle ne sera visible que par toi.")}</div>
    <div class="frp-err" id="frp-err" role="alert"></div>
    <div class="modal-actions">
      <button type="button" class="modal-btn cancel" onclick="frpClose()">${t("Fermer")}</button>
      <button type="button" class="modal-btn save" id="frp-own">${t(own ? "Utiliser ma version" : "Créer ma version")}</button>
    </div>`;
  document.getElementById("frp-own").onclick = () => own ? frpUseOwn(own) : frpCreateOwn(rep);
  frpSheet().focus();
}

// ---------- ma version ----------
function frpUseOwn(own){
  frpClose();
  selectFood(own);
}
// Formulaire « nouvel aliment » rempli avec les valeurs corrigées : la personne vérifie puis enregistre
function frpCreateOwn(rep){
  if (!frpOnline()){ document.getElementById("frp-err").textContent = t("Il faut une connexion pour créer ta version. Reviens ici quand le réseau est là."); return; }
  const food = frpFood, u = foodUnit(food), weight = document.getElementById("m-weight").value;
  const pick = (a, b) => a != null ? +a : +b || 0;
  frpClose();
  clearSelectedFood();
  openCustomFoodFields(rep.name || foodDisplayName(food));
  const set = (id, v) => { document.getElementById(id).value = v; };
  set("m-weight", weight);                       // le poids déjà tapé est gardé
  set("cf-cal", frpKcal(pick(rep.calories, food.calories_per_100g)));
  set("cf-protein", pick(rep.protein_g, food.protein_per_100g));
  set("cf-carbs", pick(rep.carbs_g, food.carbs_per_100g));
  set("cf-fat", pick(rep.fat_g, food.fat_per_100g));
  if (rep.unit_g || u){ set("cf-unit-label", rep.unit_label || u.label); set("cf-unit-g", rep.unit_g ? +rep.unit_g : u.g); }
  pendingBarcode = food.barcode || null;         // scanner ce produit donnera ma version
  document.getElementById("cf-barcode-msg").textContent = t("Vérifie les valeurs, puis enregistre ta version.");
  updateCfPscore();
  document.getElementById("cf-name").focus();
}

// File envoyée au retour du réseau : relire ce que le serveur a vraiment gardé
window.addEventListener("calosport-synced", () => {
  if (frpReports === null || typeof currentUser === "undefined" || !currentUser) return;
  frpLoad().then(frpDraw);
});
