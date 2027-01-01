// Calosport — « Portions pour plusieurs » (page Recettes, chantier 70, 22 déc. 2026).
// Dans la fiche d'une recette : « Je cuisine pour N personnes » (ingrédients, calories d'une part et liste de courses
// suivent), puis chacun note seulement SA part. Ce qui reste peut être gardé comme plat préparé (prepared.js).
// Règle : 1 personne = 1 part de la recette. rpScale(r, n) rend une copie de la recette pour n parts ; tout le reste de la
// page (perPortion, addRecipeToList, preparedCreate) travaille sur cette copie, donc les calories comptées sont
// toujours celles des quantités affichées, arrondis compris.
// Rien d'envoyé au serveur : le nombre habituel est gardé sur l'appareil (localStorage calosport-cook-for-<id>).
// Utilise fmtDec, perPortion, renderDetail, openId, portions (recettes.html), ingName (courses.js), nameEn (i18n.js).

const RP_MAX = 50;                    // comme le nombre de parts d'une recette perso
const RP = { cook: 1, eaten: 0 };     // parts cuisinées ; parts déjà notées depuis l'ouverture de la fiche
const rpKey = () => "calosport-cook-for-" + (currentUser ? currentUser.id : "x");

// ---------- nombre de personnes habituel ----------
function rpHabit(){
  try { const n = parseInt(localStorage.getItem(rpKey())); return n >= 1 && n <= RP_MAX ? n : null; } catch (e) { return null; }
}
function rpSetHabit(on){
  try { on ? localStorage.setItem(rpKey(), String(RP.cook)) : localStorage.removeItem(rpKey()); } catch (e) {}
  renderDetail();
}
// Une recette comptée en pièces (« 1 part = 2 boules », « 1 tranche ») garde sa fournée : le nombre habituel ne s'y applique pas
function rpDefault(r){ return (!r.unite && rpHabit()) || r.parts || 1; }
function rpForHabit(r){ return rpScale(r, rpDefault(r)); }

// ---------- arrondis et libellés ----------
// Poids ou volume facile à mesurer
function rpNice(x){
  const s = x >= 1000 ? 50 : x >= 500 ? 10 : x >= 50 ? 5 : x >= 5 ? 1 : 0.5;
  return Math.max(s, Math.round(x / s) * s);
}
// Ce qui se compte : [singulier, pluriel, plus petite quantité]. 1 = jamais coupé (œuf, tranche…), 0.5 = une moitié est possible (0.25 : un quart).
const RP_WORDS = {
  fr: [["c. à soupe", "c. à soupe", 0.5], ["c. à café", "c. à café", 0.5], ["œuf dur", "œufs durs", 1], ["œuf", "œufs", 1],
    ["petite banane", "petites bananes", 0.5], ["banane bien mûre", "bananes bien mûres", 0.5], ["banane", "bananes", 0.5],
    ["avocat", "avocats", 0.5], ["aubergine", "aubergines", 0.5], ["carotte", "carottes", 0.5], ["concombre", "concombres", 0.5],
    ["courgette", "courgettes", 0.5], ["gros oignon", "gros oignons", 0.5], ["petit oignon", "petits oignons", 0.5],
    ["oignon rouge", "oignons rouges", 0.5], ["oignon", "oignons", 0.5], ["poivron", "poivrons", 0.5], ["pomme", "pommes", 0.5],
    ["patate douce moyenne", "patates douces moyennes", 0.5], ["tomate cerise", "tomates cerises", 1], ["tomate", "tomates", 0.5],
    ["mozzarella allégée", "mozzarellas allégées", 0.5], ["boîte", "boîtes", 0.25], ["poignée", "poignées", 0.5],
    ["petite tranche", "petites tranches", 1], ["tranche de pain d'épices", "tranches de pain d'épices", 0.5], ["tranche", "tranches", 1], ["carré", "carrés", 1], ["cube", "cubes", 0.5],
    ["biscuit boudoir", "biscuits boudoirs", 1], ["endive", "endives", 1], ["galette de riz", "galettes de riz", 1],
    ["pain burger", "pains burger", 1], ["grande tortilla", "grandes tortillas", 1], ["petite tortilla", "petites tortillas", 1],
    ["pavé", "pavés", 1], ["dos", "dos", 1], ["steak haché", "steaks hachés", 1], ["steak", "steaks", 1], ["blanc", "blancs", 1],
    ["abricot", "abricots", 1], ["petit-suisse nature", "petits-suisses nature", 1], ["galette de sarrasin", "galettes de sarrasin", 1],
    ["poire", "poires", 0.5], ["orange", "oranges", 0.5], ["kiwi", "kiwis", 0.5], ["pêche", "pêches", 0.5], ["citron", "citrons", 0.5], ["poireau", "poireaux", 0.5], ["pain pita", "pains pita", 0.5], ["gousse d'ail", "gousses d'ail", 1]],
  en: [["tbsp", "tbsp", 0.5], ["tsp", "tsp", 0.5], ["hard-boiled egg", "hard-boiled eggs", 1], ["egg", "eggs", 1],
    ["small banana", "small bananas", 0.5], ["very ripe banana", "very ripe bananas", 0.5], ["banana", "bananas", 0.5],
    ["avocado", "avocados", 0.5], ["aubergine", "aubergines", 0.5], ["carrot", "carrots", 0.5], ["cucumber", "cucumbers", 0.5],
    ["courgette", "courgettes", 0.5], ["large onion", "large onions", 0.5], ["small onion", "small onions", 0.5],
    ["red onion", "red onions", 0.5], ["onion", "onions", 0.5], ["pepper", "peppers", 0.5], ["apple", "apples", 0.5],
    ["medium sweet potato", "medium sweet potatoes", 0.5], ["cherry tomato", "cherry tomatoes", 1], ["tomato", "tomatoes", 0.5],
    ["light mozzarella", "light mozzarellas", 0.5], ["tin", "tins", 0.25], ["handful", "handfuls", 0.5],
    ["small slice", "small slices", 1], ["slice of gingerbread", "slices of gingerbread", 0.5], ["slice", "slices", 1], ["square", "squares", 1], ["stock cube", "stock cubes", 0.5],
    ["sponge finger", "sponge fingers", 1], ["head of chicory", "heads of chicory", 1], ["rice cake", "rice cakes", 1],
    ["burger bun", "burger buns", 1], ["large tortilla", "large tortillas", 1], ["small tortilla", "small tortillas", 1],
    ["salmon fillet", "salmon fillets", 1], ["cod loin", "cod loins", 1], ["beef patty", "beef patties", 1], ["white", "whites", 1],
    ["apricot", "apricots", 1], ["plain petit-suisse", "plain petit-suisses", 1], ["buckwheat galette", "buckwheat galettes", 1],
    ["pear", "pears", 0.5], ["orange", "oranges", 0.5], ["kiwi", "kiwis", 0.5], ["peach", "peaches", 0.5], ["lemon", "lemons", 0.5], ["leek", "leeks", 0.5], ["pitta bread", "pitta breads", 0.5], ["garlic clove", "garlic cloves", 1]],
};
const rpEn = () => window.i18nLang === "en";
const rpDec = (n, d) => fmtDec(Math.round(n * 10 ** d) / 10 ** d);
// 0.5 → « ½ », 1.5 → « 1½ », 2.25 → « 2¼ »
const rpCount = n => { const c = { 0.25: "¼", 0.5: "½", 0.75: "¾" }[n % 1]; return c ? (n > 1 ? Math.floor(n) : "") + c : fmtDec(n); };

// Une quantité du type « 250 g de … », « 1/2 avocat », « 2 pavés de saumon (300 g) » multipliée par f.
// Rend { text, k (facteur réellement appliqué), exact (quantité exacte si l'arrondi change quelque chose) } ou null si non reconnu.
function rpQuantity(txt, f, grams){
  const m = txt.match(/^(\d+(?:[.,]\d+)?)(?:\/(\d+))?\s+(.+)$/);
  if (!m) return null;
  const old = parseFloat(m[1].replace(",", ".")) / (m[2] ? +m[2] : 1);
  const u = m[3].match(/^(kg|g|ml|cl|litres?|L)(?=\s|$)(.*)$/);
  if (u){
    const liquid = !/g$/.test(u[1]), mult = { kg: 1000, g: 1, ml: 1, cl: 10 }[u[1]] || 1000;
    const v = rpNice(old * mult * f), big = v >= 1000;
    let qty = big ? rpDec(v / 1000, liquid ? 1 : 2) : u[1] === "cl" ? rpDec(v / 10, 0) : fmtDec(v);
    const unit = big ? (!liquid ? "kg" : /^litre/.test(u[1]) ? (v > 1000 ? "litres" : "litre") : "L") : u[1] === "cl" ? "cl" : liquid ? "ml" : "g";
    return { text: `${qty} ${unit}${rpParen(u[2], v / (old * mult), 0)}`, k: v / (old * mult) };
  }
  const rest = m[3].replace(/^(de |d')(?=concombre)/, "");
  const w = RP_WORDS[rpEn() ? "en" : "fr"]
    .flatMap(x => [[x[0], x], [x[1], x]])
    .filter(([s]) => rest.startsWith(s) && /^($|[\s,(])/.test(rest.slice(s.length)))
    .sort((a, b) => b[0].length - a[0].length)[0];
  if (!w) return null;
  const [one, many, step] = w[1], exact = old * f;
  const n = Math.max(step, Math.round(exact / step + 1e-9) * step);
  return { text: `${rpCount(n)} ${(rpEn() ? n > 1 : n >= 2) ? many : one}${rpParen(rest.slice(w[0].length), n / old, grams)}`,
    k: n / old, exact: Math.abs(n - exact) > 0.01 ? exact : null };
}
// Quantité rappelée entre parenthèses : « (5 blancs) », « (300 g) » si c'est le poids total (sinon c'est celui d'une pièce)
function rpParen(s, k, grams){
  return s.replace(/\((\d+) ([^)]+)\)/, (all, n, what) => {
    if (what === "g") return +n === grams ? `(${fmtDec(rpNice(n * k))} g)` : all;
    const q = rpQuantity(`${n} ${what}`, k, 0);
    return q ? `(${q.text})` : all;
  });
}

// Une ligne d'ingrédient [clé, grammes, libellé] pour f fois la recette ; 4e case : quantité exacte si elle a été arrondie
function rpLine([key, g, label], f){
  const [head, ...more] = label.split(" + ");
  const q = rpQuantity(head, f, g);
  if (q) return [key, g * q.k, [q.text, ...more.map(x => { const y = rpQuantity(x, f, 0); return y ? y.text : x; })].join(" + "), q.exact];
  const w = rpNice(g * f);
  // Sans quantité dans le libellé (« salade ») ou libellé inconnu : poids en grammes
  return [key, w, /^\d/.test(label) ? `${fmtDec(w)} g · ${rpEn() && typeof ING_NAME_EN !== "undefined" && ING_NAME_EN[key] || ingName(key)}` : `${label} (≈ ${fmtDec(w)} g)`];
}

// La recette pour n parts (la même si rien ne change)
function rpScale(r, n){
  const f = n / (r.parts || 1);
  if (f === 1) return r;
  if (!r.own) return { ...r, parts: n, ing: r.ing.map(i => rpLine(i, f)) };
  const items = r.items.map(i => {
    const w = +i.weight_g || 0, w2 = w ? rpNice(w * f) : 0, k = w ? w2 / w : f;
    return { ...i, weight_g: w2, calories: (+i.calories || 0) * k, protein_g: (+i.protein_g || 0) * k, carbs_g: (+i.carbs_g || 0) * k, fat_g: (+i.fat_g || 0) * k };
  });
  return { ...r, parts: n, items, ing: items.map(i => [null, i.weight_g, `${fmtDec(i.weight_g)} g ${rpEn() ? "" : "de "}${nameEn(i.name)}`]) };
}

// ---------- fiche recette ----------
// Ouverture : nombre habituel, au moins les parts prévues pour moi par le plan de la semaine
function rpOpen(r, mine){
  RP.eaten = 0;
  RP.cook = r ? Math.min(RP_MAX, Math.max(rpDefault(r), Math.ceil(mine || 0))) : 1;
  if (RP_DAY && Date.now() - rpDayAt > 30 * 60 * 1000) RP_DAY = null; // page restée ouverte : retour à aujourd'hui
  rpDayAt = Date.now();
}
function rpCurrent(){
  const r = ALL().find(x => x.id === openId);
  return r && rpScale(r, RP.cook);
}
function rpSetCook(n, id){
  RP.cook = Math.min(RP_MAX, Math.max(1, n));
  renderDetail();
  document.getElementById(id)?.focus();
}
const rpPeople = (r, n) => r.unite ? t(n > 1 ? "{n} parts" : "{n} part", { n }) : t(n > 1 ? "{n} personnes" : "{n} personne", { n });

function rpCookHtml(r){
  const n = RP.cook, h = rpHabit();
  return `<div class="rp-cook">
    <div class="rp-row"><span class="rp-label">👥 ${r.unite ? t("Je prépare") : t("Je cuisine pour")}</span>
      <div class="rp-step" role="group" aria-label="${t("Nombre de personnes")}">
        <button type="button" id="rp-less" onclick="rpSetCook(${n - 1}, 'rp-less')" ${n <= 1 ? "disabled" : ""} aria-label="${t("Une personne de moins")}">−</button>
        <b id="rp-count">${rpPeople(r, n)}</b>
        <button type="button" id="rp-more" onclick="rpSetCook(${n + 1}, 'rp-more')" ${n >= RP_MAX ? "disabled" : ""} aria-label="${t("Une personne de plus")}">+</button>
      </div></div>
    ${n !== r.parts ? `<button type="button" class="rp-link" id="rp-reset" onclick="rpSetCook(${r.parts}, 'rp-more')">${t("Revenir à la recette de base ({x})", { x: rpPeople(r, r.parts) })}</button>` : ""}
    ${r.unite ? "" : `<label class="rp-habit"><input type="checkbox" id="rp-habit" ${h === n ? "checked" : ""} onchange="rpSetHabit(this.checked)"> ${t(n > 1 ? "Toujours cuisiner pour {n} personnes" : "Toujours cuisiner pour {n} personne", { n })}</label>`}
  </div>`;
}
function rpIngHtml(r){
  return `<ul class="rec-ing">${r.ing.map((i, n) => `<li>${escHtml(i[2])}${i[3] ? ` <small class="muted">${t("(arrondi, calcul exact : {x})", { x: rpDec(i[3], 2) })}</small>` : ""}${swapBtn(r, n)}</li>`).join("")}</ul>`
    + (r.ing.some(i => i[3]) ? `<div class="rp-hint">${t("Quantités arrondies pour être faciles à cuisiner. Les calories en tiennent compte.")}</div>` : "");
}
function rpStepsHint(r){
  return RP.cook === r.parts ? "" : `<div class="rp-hint">${t("Les quantités et les temps cités dans les étapes sont ceux de la recette de base ({x}).", { x: rpPeople(r, r.parts) })}</div>`;
}
function rpMineHint(){
  return portions > RP.cook ? `<div class="rp-hint">${t("C'est plus que ce que tu cuisines : augmente le nombre de personnes si besoin.")}</div>` : "";
}

// ---------- restes ----------
// Parts qui restent après la mienne (0 tant que je n'ai rien noté)
function rpLeft(){ return RP.eaten ? Math.max(0, RP.cook - RP.eaten) : 0; }
function rpPrepLabel(){
  const n = rpLeft();
  return n ? t(n > 1 ? "🍱 Garder les restes ({n} parts au plus)" : "🍱 Garder les restes ({n} part au plus)", { n: fmtDec(n) }) : t("🍱 J'ai préparé plusieurs portions");
}
function rpAskLeft(){
  const n = rpLeft();
  return preparedAskPortions(n, t("Combien de parts reste-t-il à garder ? (sans celles des autres)"), n);
}
function rpAte(n){
  RP.eaten += n;
  const b = document.getElementById("rec-prep-btn");
  if (b) b.textContent = rpPrepLabel();
}

// ---------- jour affiché dans Nutrition ----------
// Venu de Nutrition sur un jour passé (recettes.html?jour=AAAA-MM-JJ) : « J'ai mangé ça » note ce jour-là, au repas choisi.
// Même règle que day-view.js (jour jamais gardé, heure habituelle du repas), dont le reste est propre à Nutrition.
const RP_TIME = { "petit-dejeuner": [8, 0], dejeuner: [12, 30], gouter: [16, 30], collation: [16, 0], diner: [20, 0] };
let RP_DAY = null, RP_MEAL = "diner", rpDayAt = Date.now();
(function(){
  const p = new URLSearchParams(location.search), k = p.get("jour") || "";
  if (!p.has("jour")) return;
  const [y, m, d] = k.split("-").map(Number);
  if (/^\d{4}-\d{2}-\d{2}$/.test(k) && localISODate(new Date(y, m - 1, d)) === k && k >= "2015-01-01" && k < localISODate()) RP_DAY = k;
  p.delete("jour");
  try { history.replaceState(null, "", "recettes.html" + (p.toString() ? "?" + p : "")); } catch (e) {}
})();
function dayViewKey(){ return RP_DAY || localISODate(); }   // lu par preparedCreate (prepared.js)
function rpDayText(){ return new Date(RP_DAY + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); }
function rpDayHtml(){
  if (!RP_DAY) return "";
  return `<div class="rp-day"><span>📅 ${t("Ta part sera notée le")} <b class="notranslate">${escHtml(rpDayText())}</b></span>
    <select id="rp-meal" aria-label="${t("Repas")}" onchange="RP_MEAL = this.value">${[["petit-dejeuner", "Petit-déjeuner"], ["dejeuner", "Déjeuner"], ["gouter", "Goûter"], ["diner", "Dîner"], ["collation", "Collation"]]
      .map(([k, l]) => `<option value="${k}" ${k === RP_MEAL ? "selected" : ""}>${t(l)}</option>`).join("")}</select>
    <button type="button" class="rp-link" onclick="RP_DAY = null; renderDetail()">${t("Revenir à aujourd'hui")}</button></div>`;
}
function rpMealType(now){ return RP_DAY ? RP_MEAL : now; }
let rpSeq = 0;
function rpDayRow(row){
  if (!RP_DAY) return row;
  const [y, m, d] = RP_DAY.split("-").map(Number), [h, mi] = RP_TIME[row.meal_type];
  return { ...row, logged_at: new Date(y, m - 1, d, h, mi + 1, rpSeq++ % 60).toISOString() }; // après ce qui est déjà noté à ce repas
}
