// Remplacer un ingrédient d'une recette Calosport (Calosport+). Chargé par recettes.html juste après recipe-portions.js.
//
// Chaque groupe réunit des ingrédients qui jouent le même rôle dans un plat ; le nombre est une portion habituelle (en g, cru) :
// 150 g de poulet deviennent 150 g de tofu, 80 g de riz deviennent 250 g de pommes de terre. Les calories viennent de NUTRI.
// Le choix est gardé par recette (localStorage calosport-swap-<id> = { recette: { ingrédient d'origine: nouveau } }) et s'applique
// partout sur la page Recettes (fiche, part, liste de courses, plan, plat préparé, session cuisine) car ALL() passe par swapApply().
// RECIPES n'est jamais modifié. Un ingrédient qui ne respecte pas les allergies et régimes choisis n'est pas proposé.

const SWAP_GROUPS = [
  { poulet: 150, dinde: 150, boeuf_5: 130, boeuf_steak: 130, porc_filet: 150, veau: 150, agneau: 130, saumon: 130, truite: 130, cabillaud: 160, lieu_noir: 160, thon: 120, maquereau: 110, sardine: 100, crevettes: 150, tofu: 160 },
  { riz: 80, riz_complet: 80, pates: 80, pates_completes: 80, quinoa: 80, semoule: 80, boulgour: 80, nouilles: 75, vermicelles_riz: 75, polenta: 75, pomme_de_terre: 280, patate_douce: 260, gnocchis: 180 },
  { pois_chiches: 1, haricots_rouges: 1, haricots_blancs: 1 },
  { lentilles_corail: 1, lentilles_vertes: 1 },
  { brocoli: 1, haricots_verts: 1, courgette: 1, chou_fleur: 1, epinards: 1, poivron: 1, asperges: 1, petits_pois: 1, carotte: 1, champignons: 1, aubergine: 1, poireau: 1, fenouil: 1, chou: 1, potiron: 1, celeri_rave: 1, navet: 1, chou_bruxelles: 1, endive: 1 },
  { salade: 50, concombre: 100, tomate: 120, betterave: 100, carotte: 80 },
  { skyr: 1, fromage_blanc: 1, yaourt_grec: 1, petit_suisse: 1, cottage: 1 },
  { lait: 1, boisson_soja: 1 },
  { creme_legere: 1, lait_coco_leger: 1, yaourt_grec: 1 },
  { feta: 1, chevre: 1, mozzarella_light: 1, emmental: 1, parmesan: 0.6, ricotta: 1.2 },
  { banane: 110, pomme: 150, poire: 150, fraises: 150, fruits_rouges: 120, mangue: 130, peche: 150, kiwi: 130, ananas: 130, orange: 150, cerises: 120, abricot: 130, melon: 180 },
  { amandes: 1, noix: 1, noisettes: 1, cajou: 1, graines_courge: 1 },
  { beurre_cacahuete: 1, tahini: 1 },
  { raisins_secs: 1, dattes: 1, pruneaux: 1 },
  { pain_complet: 1, pain_mie_complet: 1, pain_pita: 1 },
  { tortilla: 1, pain_pita: 1, galette_sarrasin: 1.2 },
  { huile: 10, beurre: 12 },
  { farine: 1, farine_sarrasin: 1, avoine: 1 },
];
const SWAP_MEAT = new Set(["poulet", "dinde", "boeuf_5", "boeuf_steak", "boeuf_braise", "porc_filet", "veau", "agneau", "saumon", "truite", "cabillaud", "lieu_noir", "thon", "maquereau", "sardine", "crevettes", "moules", "jambon", "lardons"]);
const SWAP_WATER = { riz: 1, riz_complet: 1, pates: 1, pates_completes: 1, quinoa: 1, semoule: 1, boulgour: 1, nouilles: 1, vermicelles_riz: 1, polenta: 1 };   // cuisson propre à chacun

const swapName = k => (window.i18nLang === "en" && typeof ING_NAME_EN !== "undefined" && ING_NAME_EN[k]) || ingName(k);
const swapLow = k => { const n = swapName(k); return n.charAt(0).toLowerCase() + n.slice(1); };
const swapFits = k => !DIET_PREFS.some(p => p === "vegetarien" ? SWAP_MEAT.has(k) : (DIET_ALLERGENS[p] || []).includes(k));

// Remplaçants possibles de la clé k : [[clé, rapport de quantité]], les calories les plus proches d'abord
function swapOptions(k, exclude){
  const out = new Map(), old = NUTRI[k];
  SWAP_GROUPS.filter(g => g[k]).forEach(g => Object.keys(g).forEach(x => {
    if (x !== k && !out.has(x) && NUTRI[x] && !exclude.includes(x) && swapFits(x)) out.set(x, g[x] / g[k]);
  }));
  return [...out].sort((a, b) => Math.abs(NUTRI[a[0]][0] * a[1] - old[0]) - Math.abs(NUTRI[b[0]][0] * b[1] - old[0]));
}
const swapAll = () => pdRead("swap") || {};
// Une recette avec ses remplacements. from[i] = clé d'origine de la ligne i, si elle a été remplacée
function swapApply(r, one){
  const sw = one || swapAll()[r.id];
  if (!sw || r.own) return r;
  const from = [], added = [];
  const ing = r.ing.map(([k, g, label], i) => {
    const n = sw[k], grp = n && SWAP_GROUPS.find(x => x[k] && x[n]);
    if (!grp || !NUTRI[n]) return r.ing[i];
    from[i] = k; added.push(n);
    const w = rpNice(g * grp[n] / grp[k]);
    return [n, w, `${fmtDec(w)} g · ${swapName(n)}`];
  });
  if (!added.length) return r;
  const names = added.map(swapLow).join(", ");
  return { ...r, ing, from, nomBase: r.nom, nom: t("{x} (avec {y})", { x: r.nom, y: names }), nomFr: `${r.nomFr || r.nom} (avec ${added.map(k => ingName(k).toLowerCase()).join(", ")})`,
    tags: added.some(k => SWAP_MEAT.has(k)) ? (r.tags || []).filter(x => x !== "vegetarien") : r.tags };
}
const swapList = list => { const s = swapAll(); return Object.keys(s).length ? list.map(r => s[r.id] ? swapApply(r) : r) : list; };

// Bouton de la fiche recette (appelé par rpIngHtml)
function swapBtn(r, i){
  if (r.own || !r.ing[i] || !r.ing[i][0] || (!(r.from && r.from[i]) && !swapOptions(r.ing[i][0], []).length)) return "";
  const k = r.ing[i][0];
  return ` <button type="button" class="swap-btn" onclick="swapOpen(${i})" aria-label="${escHtml(t("Remplacer : {x}", { x: swapName(k) }))}">🔄${plusTag()}</button>`;
}
function swapNote(r){
  if (!r.from) return "";
  const list = r.from.map((k, i) => k ? `<b>${escHtml(swapName(k))}</b> → <b>${escHtml(swapName(r.ing[i][0]))}</b>` : "").filter(Boolean).join(", ");
  const cook = r.from.some((k, i) => k && (SWAP_WATER[k] || SWAP_WATER[r.ing[i][0]]));
  return `<div class="swap-note" translate="no">🔄 ${list}. ${t("Les étapes parlent encore de l'ingrédient d'origine.")}${cook ? " " + t("Suis le temps de cuisson écrit sur le paquet.") : ""}
    <button type="button" class="rp-link" onclick="swapReset()">${t("Revenir à la recette d'origine")}</button></div>`;
}
function swapSave(id, map){
  const all = swapAll();
  if (map && Object.keys(map).length) all[id] = map; else delete all[id];
  if (!pdWrite("swap", Object.keys(all).length ? all : null)) appAlert("Ton appareil n'a plus de place pour garder ce choix.");
  renderDetail(); renderRecipes();
}
function swapReset(){ swapSave(openId, null); document.getElementById("rec-title")?.focus?.(); }

function swapOpen(i){
  if (plusLocked("swap")) return plusAsk("swap");
  const raw = RECIPES.find(x => x.id === openId), cur = ALL().find(x => x.id === openId);
  if (!raw || !raw.ing[i]) return;
  const orig = raw.ing[i][0], now = cur.ing[i][0], sw = { ...(swapAll()[raw.id] || {}) };
  const kcal = map => perPortion(rpScale(swapApply(raw, map), RP.cook));
  const base = kcal(sw);
  const others = raw.ing.map((x, j) => j === i ? null : cur.ing[j][0]).filter(Boolean);
  const opts = swapOptions(orig, others);
  const line = (k, q) => {
    const map = { ...sw }; if (k === orig) delete map[orig]; else map[orig] = k;
    const r = swapApply(raw, map), m = kcal(map), d = m.kcal - base.kcal, dp = m.p - base.p;
    return `<li><span>${escHtml(swapName(k))}${k === orig ? ` <small style="display:inline">${t("(recette d'origine)")}</small>` : ""}<small>${fmtDec(rpScale(r, RP.cook).ing[i][1])} g · ${formatEnergy(m.kcal)} · ${t("{n} g de protéines", { n: m.p })}</small></span>
      <span>${k === now ? `<b>${t("Choisi")}</b>` : `<button type="button" class="pd-btn small" data-k="${k}" aria-label="${escHtml(t("Choisir {x}", { x: swapName(k) }))}">${d > 0 ? "+" : d < 0 ? "−" : "="} ${formatEnergy(Math.abs(d))}</button>`}</span></li>`;
  };
  const d = pdOpen(`${pdX()}<h2>${t("Remplacer : {x}", { x: swapName(now) })}</h2>
    <p class="sub">${t("Quantités pour toute la recette, calories et protéines pour une part. Touche un ingrédient pour le choisir.")}</p>
    <ul class="pd-list">${line(orig)}${opts.map(([k]) => line(k)).join("")}</ul>
    ${DIET_PREFS.length ? `<p class="sub">🛡️ ${t("Seuls les ingrédients qui respectent tes allergies et régimes sont proposés. Vérifie toujours les étiquettes.")}</p>` : ""}`, t("Remplacer un ingrédient"));
  d.addEventListener("click", e => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    if (b.dataset.k === orig) delete sw[orig]; else sw[orig] = b.dataset.k;
    d.close(); swapSave(raw.id, sw);
    pdToast(t("C'est remplacé. Les calories sont à jour."));
  });
}
