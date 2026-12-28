// Calosport — « Qu'est-ce que je cuisine avec ce que j'ai ? » (page Recettes, onglet « 🧊 Mon frigo », chantier 49, 19 déc. 2026).
// On coche les ingrédients qu'on a (clés NUTRI utilisées par les recettes Calosport) → recettes classées par nombre
// d'ingrédients manquants, « 🛒 Ajouter à ma liste » ajoute seulement ce qui manque.
// Rien d'envoyé au serveur : les cases cochées sont gardées sur l'appareil (localStorage calosport-frigo-<id>).
// Utilise RECIPES, recipeFitsDiet (recettes-data.js), ING_NAME_EN (recettes-data-en.js), ingName, RAYONS, RAYON_OF,
// mergeItem, saveMealPlan, renderShopping, ING_ML, ING_PIECE (courses.js), DIET_PREFS, dietShowAll, norm, openRecipe,
// perPortion, fmtTime (recettes.html).

// Toujours considérés comme présents (avec sel, poivre, épices, qui ne sont pas des ingrédients comptés)
const FRIGO_BASICS = new Set(["huile", "eau"]);
const FRIGO_MAX = 24;   // nombre de recettes affichées au plus
let FRIGO = new Set();
const frigoKey = () => "calosport-frigo-" + (currentUser ? currentUser.id : "x");

// Ingrédients proposés : ceux des recettes Calosport, sans les ingrédients de base
function frigoIngredients(){
  const s = new Set();
  RECIPES.forEach(r => r.ing.forEach(([k]) => { if (k && !FRIGO_BASICS.has(k)) s.add(k); }));
  return [...s];
}
// Nom affiché (déjà traduit en anglais : translate="no" là où il est inséré)
function frigoName(k){ return window.i18nLang === "en" && typeof ING_NAME_EN !== "undefined" && ING_NAME_EN[k] ? ING_NAME_EN[k] : ingName(k); }

function frigoLoad(){
  try {
    const v = JSON.parse(localStorage.getItem(frigoKey()) || "[]");
    const ok = new Set(frigoIngredients());
    const list = Array.isArray(v) ? v : [];
    FRIGO = new Set(list.filter(k => ok.has(k)));
    fdRead(list);   // dates de péremption (frigo-dates.js)
  } catch (e) { FRIGO = new Set(); FRIGO_DATES = {}; }
}
function frigoSave(){ try { localStorage.setItem(frigoKey(), JSON.stringify([...FRIGO, ...fdWrite()])); } catch (e) {} }

function frigoToggle(k){
  FRIGO.has(k) ? FRIGO.delete(k) : FRIGO.add(k);
  delete FRIGO_DATES[k];   // aliment retiré : sa date aussi (elle ne vaudrait pas pour le prochain achat)
  frigoSave();
  const b = document.querySelector(`.fr-ing[data-k="${k}"]`);
  if (b) b.setAttribute("aria-pressed", String(FRIGO.has(k)));
  renderFrigoHead(); renderFrigoDates(); renderFrigoResults();
}
async function frigoClear(){
  if (!FRIGO.size) return;
  if (!await appConfirm("Décocher tous les ingrédients ?", { ok: "Tout décocher" })) return;
  FRIGO.clear(); FRIGO_DATES = {}; frigoSave(); renderFrigo();
}

// Ingrédients manquants d'une recette (clés uniques, sans les ingrédients de base) ; un aliment à jeter compte comme manquant
function frigoMissing(r){
  const keys = [...new Set(r.ing.map(i => i[0]).filter(k => k && !FRIGO_BASICS.has(k)))];
  return { keys, missing: keys.filter(k => !FRIGO.has(k) || fdState(k) === "expired") };
}
// Recettes Calosport classées : le moins d'ingrédients manquants d'abord, puis la plus grande part déjà là
function frigoRank(){
  if (!FRIGO.size) return [];
  return fdBoost(RECIPES
    .filter(r => dietShowAll || recipeFitsDiet(r, DIET_PREFS))
    .map(r => { const m = frigoMissing(r); return { r, keys: m.keys, missing: m.missing, have: m.keys.length - m.missing.length }; })
    .filter(x => x.have > 0)
    .sort((a, b) => a.missing.length - b.missing.length || b.have / b.keys.length - a.have / a.keys.length || a.r.temps - b.r.temps))
    .slice(0, FRIGO_MAX);
}

function renderFrigo(){
  const box = document.getElementById("fr-ings");
  if (!box) return;
  const words = norm(document.getElementById("fr-search").value.trim()).split(/\s+/).filter(Boolean);
  const keys = frigoIngredients().filter(k => {
    const hay = norm(frigoName(k) + " " + ingName(k) + " " + k.replace(/_/g, " "));
    return words.every(w => hay.includes(w));
  });
  const byRayon = {};
  keys.forEach(k => { const ry = RAYON_OF[k] || "🥫 Épicerie"; (byRayon[ry] = byRayon[ry] || []).push(k); });
  box.innerHTML = keys.length ? RAYONS.filter(ry => byRayon[ry]).map(ry => `
    <div class="fr-rayon">${ry}</div>
    <div class="fr-chips">${byRayon[ry].sort((a, b) => frigoName(a).localeCompare(frigoName(b))).map(k =>
      `<button type="button" class="rec-chip small fr-ing" data-k="${k}" aria-pressed="${FRIGO.has(k)}" onclick="frigoToggle('${k}')" translate="no">${escHtml(frigoName(k))}</button>`).join("")}</div>`).join("")
    : `<div class="empty-state">Aucun ingrédient ne correspond.</div>`;
  renderFrigoHead(); renderFrigoDates(); renderFrigoResults();
}
function renderFrigoHead(){
  const el = document.getElementById("fr-head");
  if (!el) return;
  el.innerHTML = FRIGO.size
    ? `<span>${FRIGO.size > 1 ? t("{n} ingrédients cochés", { n: FRIGO.size }) : t("1 ingrédient coché")}</span><button type="button" class="mp-mini" id="fd-btn" onclick="fdOpen()">📅 Dates de péremption</button><button type="button" class="mp-mini" id="fr-clear" onclick="frigoClear()">Tout décocher</button>`
    : `<span>Coche ce que tu as dans ton frigo et tes placards.</span>`;
}
function renderFrigoResults(){
  const el = document.getElementById("fr-results");
  if (!el) return;
  const diet = document.getElementById("fr-diet");
  if (diet) diet.innerHTML = DIET_PREFS.length && !dietShowAll
    ? `🛡️ ${t("Recettes adaptées à tes préférences : {x}", { x: dietPrefsText(DIET_PREFS) })} <a href="settings.html#diet">${t("Modifier")}</a>` : "";
  if (!FRIGO.size){ el.innerHTML = `<div class="empty-state">Coche au moins un ingrédient pour voir les recettes que tu peux faire.</div>`; return; }
  const list = frigoRank();
  if (!list.length){ el.innerHTML = `<div class="empty-state">Aucune recette avec ces ingrédients. Coche-en quelques-uns de plus.</div>`; return; }
  el.innerHTML = list.map(x => {
    const { r, missing } = x;
    const m = perPortion(r);
    const miss = missing.length
      ? `<span class="fr-miss">${t("Il te manque : {x}", { x: `<span translate="no">${missing.map(k => escHtml(frigoName(k)) + (FRIGO.has(k) ? " " + t("(date dépassée)") : "")).join(", ")}</span>` })}</span>`
      : `<span class="fr-ok">✓ Tu as tout</span>`;
    return `<div class="fr-card${missing.length ? "" : " all"}">
      <button type="button" class="fr-open btn-reset" onclick="openRecipe('${r.id}')">
        <span class="rec-emoji" aria-hidden="true">${r.emoji}</span>
        <span class="rec-body">
          <span class="rec-name">${escHtml(r.nom)}${pickTag(r)}</span>
          <span class="rec-meta">${fmtTime(r.temps)}${r.nuit ? " + repos" : ""} · ${formatEnergy(m.kcal)} · ${m.p} g prot. / ${r.unite || "part"}</span>
          ${miss}${fdBadge(x)}
        </span>
      </button>
      ${missing.length ? `<button type="button" class="mp-mini fr-shop" onclick="frigoAddMissing('${r.id}')">🛒 Ajouter à ma liste</button>` : ""}
    </div>`;
  }).join("") + `<div class="mp-note">Sel, poivre, huile et épices sont considérés comme présents.</div>`;
}

// Ajoute à la liste de courses seulement les ingrédients manquants (recette entière, ou nombre de personnes habituel : recipe-portions.js)
function frigoAddMissing(id){
  const r = RECIPES.find(x => x.id === id);
  if (!r) return;
  if (recipeLocked(r)) return openRecipe(id);   // la choisir, ou Calosport+
  const { missing } = frigoMissing(r);
  if (!missing.length) return;
  rpForHabit(r).ing.forEach(([key, g]) => {
    if (!missing.includes(key)) return;
    mergeItem({ k: "n:" + key, n: ingName(key), g, r: RAYON_OF[key] || "🥫 Épicerie", ml: ING_ML.has(key) || undefined, pc: ING_PIECE[key] });
  });
  saveMealPlan(); renderShopping();
  const msg = document.getElementById("fr-msg");
  if (msg) msg.textContent = missing.length > 1 ? t("✓ {n} ingrédients ajoutés à ta liste de courses.", { n: missing.length }) : t("✓ 1 ingrédient ajouté à ta liste de courses.");
}
