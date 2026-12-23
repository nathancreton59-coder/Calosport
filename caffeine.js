// Caféine du jour (chantier 67). Chargé par calories.html après drinks.js : carte « ☕ Caféine du jour » sous les boissons.
// Calculée à l'affichage à partir des lignes « meals » du jour affiché (boissons de drinks.js et aliments communs),
// rien n'est enregistré. Aucune boisson caféinée ce jour-là = aucune carte.
//
// TENEURS (moyennes, arrondies) en mg pour 100 ml :
//  - EFSA, page « Caffeine » (https://www.efsa.europa.eu/en/topics/topic/caffeine) : expresso 60 ml = 80 mg,
//    café filtre 200 ml = 90 mg, thé noir 220 ml = 50 mg, cola 355 ml = 40 mg, boisson énergisante 250 ml = 80 mg ;
//  - Santé Canada, « La caféine dans les aliments » : café décaféiné moulu 237 ml ≈ 3 mg ; cola sans sucre proche du cola ;
//  - estimations à partir des chiffres de l'EFSA : cappuccino de 150 ml = un expresso ; café au lait = moitié café filtre.
// REPÈRES (EFSA, avis de 2015) : adulte en bonne santé 400 mg par jour et 200 mg en une fois ; grossesse 200 mg par jour ;
//  enfants et adolescents 3 mg par kg et par jour (niveau proposé). 100 mg près du coucher peuvent gêner le sommeil de certains adultes.
//  Les 6 heures avant le coucher : Drake et al., J Clin Sleep Med 2013 (petite étude, dose de 400 mg) → phrase prudente.
// Chiffres EFSA et Santé Canada relevés le 22 déc. 2026.
// « Soda » (sans précision), thé glacé, chocolat et compléments : teneur trop variable, non comptés (dit dans la carte).

const CAF_DRINKS = { expresso: 133, cafe: 45, deca: 1.3, the: 23, cola: 11.3, cola0: 11.3, energy: 32 }; // identifiants de DRINKS
const CAF_FOODS = {                                                                                     // aliments communs
  "Café noir": 45, "Café au lait": 22, "Cappuccino": 53, "Thé sans sucre": 23,
  "Soda au cola": 11.3, "Soda au cola sans sucre": 11.3, "Boisson énergisante": 32,
};
const CAF_MIN = 10;            // mg : en dessous (décaféiné seul), pas de carte et jamais « dernière boisson »
const CAF_DAY = 400;           // repère EFSA par jour, adulte en bonne santé
const CAF_LATE_MG = 75;        // environ un expresso : en dessous, pas de rappel sur le sommeil
const CAF_LATE_MIN = 6 * 60;   // minutes avant le coucher habituel
let cafSeq = 0;

function cafMg(m){
  const hit = DRINK_BY_NAME[m.name];
  const per = hit ? CAF_DRINKS[hit.drink.id] : Object.hasOwn(CAF_FOODS, m.name) ? CAF_FOODS[m.name] : 0;
  return (per || 0) * (Number(m.weight_g) || 0) / 100;
}

// Heure d'une ligne, ou null si elle n'est pas sûre : jour passé (heure fixe de day-view.js) ou lignes ajoutées
// en bloc (repas recopié ou enregistré : l'heure est celle de la copie)
function cafTime(m, meals){
  if (dayIsPast()) return null;
  const at = Date.parse(m.logged_at);
  if (!at || meals.some(o => o !== m && Math.abs(Date.parse(o.logged_at) - at) < 50)) return null;
  return new Date(at);
}

function cafCompute(meals){
  const rows = meals.map(m => ({ m, mg: cafMg(m) })).filter(r => r.mg > 0);
  const strong = rows.filter(r => r.mg >= CAF_MIN).map(r => ({ ...r, at: cafTime(r.m, meals) }));
  // Une seule heure incertaine et on ne sait plus laquelle est la dernière
  const last = strong.length && strong.every(r => r.at) ? strong.reduce((a, b) => (b.at >= a.at ? b : a)) : null;
  return { mg: Math.round(rows.reduce((s, r) => s + r.mg, 0) / 5) * 5, strong, last };
}

// Heure de coucher habituelle (minutes depuis minuit) : milieu des nuits notées ces 30 derniers jours, 3 au moins
function cafBedtime(nights){
  const from = Date.now() - 30 * 86400000;
  const list = (nights || []).map(n => new Date(n.bedtime)).filter(d => d.getTime() >= from)
    .map(d => (d.getHours() * 60 + d.getMinutes() + 720) % 1440).sort((a, b) => a - b);
  return list.length < 3 ? null : (list[Math.floor(list.length / 2)] + 720) % 1440;
}
// Pris dans les 6 h avant le coucher habituel (ou jusqu'à 2 h après)
function cafIsLate(at, bed){
  const before = (bed - (at.getHours() * 60 + at.getMinutes()) + 1440) % 1440;
  return before <= CAF_LATE_MIN || before >= 1440 - 120;
}

function cafHideKey(){ return `calosport-caffeine-hide-${currentUser.id}`; }
function cafHidden(){ try { return localStorage.getItem(cafHideKey()) === "1"; } catch (e) { return false; } }
function cafSetHidden(on){
  try { on ? localStorage.setItem(cafHideKey(), "1") : localStorage.removeItem(cafHideKey()); } catch (e) {}
  caffeineRender();
  const next = document.getElementById(on ? "caf-show" : "caf-hide");
  if (next) next.focus({ preventScroll: true });
}

const cafClock = d => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

async function caffeineRender(){
  const box = document.getElementById("caffeine-card");
  if (!box || typeof currentUser === "undefined" || !currentUser) return;
  const seq = ++cafSeq, c = cafCompute(TODAYS_MEALS);
  if (!c.strong.length){ box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.classList.toggle("caf-off", cafHidden());
  if (cafHidden()){
    box.innerHTML = `<button type="button" class="caf-link" id="caf-show" onclick="cafSetHidden(false)">☕ ${escHtml(t("Afficher la caféine du jour"))}</button>`;
    return;
  }
  const open = !!box.querySelector("details[open]");
  box.innerHTML = `
    <div class="caf-top">
      <div class="section-title" style="margin:0;">☕ ${escHtml(t("Caféine du jour"))}</div>
      <button type="button" class="caf-x" id="caf-hide" aria-label="${escHtml(t("Masquer la caféine du jour"))}" onclick="cafSetHidden(true)">✕</button>
    </div>
    <div class="caf-mg" id="caf-mg" translate="no">≈ ${c.mg} mg</div>
    ${c.last ? `<div class="caf-line" id="caf-last" translate="no">${escHtml(t("Dernière boisson avec caféine : {x}, notée à {y}.", { x: mealDisplayName(c.last.m.name), y: cafClock(c.last.at) }))}</div>` : ""}
    ${c.mg > CAF_DAY ? `<div class="caf-line" id="caf-over">${escHtml(t("Pour info, le repère européen est de 400 mg par jour pour un adulte en bonne santé."))}</div>` : ""}
    <div class="caf-line" id="caf-sleep" hidden></div>
    <details class="caf-more"${open ? " open" : ""}>
      <summary>${escHtml(t("D'où viennent ces chiffres ?"))}</summary>
      <p>${escHtml(t("Ce sont des moyennes : la vraie quantité dépend du café, du thé, de la marque et de la préparation."))}</p>
      <p>${escHtml(t("Comptés : café, décaféiné, thé, cola et boissons énergisantes notés dans ta journée. Pas comptés : « Soda » sans précision, thé glacé, chocolat, compléments et aliments que tu as créés."))}</p>
      <p>${escHtml(t("Repères de l'EFSA (autorité européenne de sécurité des aliments) : jusqu'à 400 mg par jour et 200 mg en une fois pour un adulte en bonne santé, 200 mg par jour pendant la grossesse, environ 3 mg par kilo et par jour avant 18 ans."))}</p>
      <p>${escHtml(t("Chacun réagit différemment. En cas de question sur ta santé, parles-en à un professionnel."))}</p>
    </details>`;

  // Rappel sur le sommeil : seulement avec une heure sûre et des nuits notées
  const timed = c.strong.filter(r => r.at && r.mg >= CAF_LATE_MG);
  if (!timed.length) return;
  const { data } = await supabaseClient.from("sleep_logs").select("bedtime")
    .eq("user_id", currentUser.id).order("sleep_date", { ascending: false }).limit(14);
  if (seq !== cafSeq) return;   // page redessinée entre-temps
  const bed = cafBedtime(data), el = document.getElementById("caf-sleep");
  if (bed === null || !el || !timed.some(r => cafIsLate(r.at, bed))) return;
  const h = new Date(); h.setHours(Math.floor(bed / 60), bed % 60, 0, 0);
  el.setAttribute("translate", "no");
  el.textContent = "🌙 " + t("Tu te couches souvent vers {x}. Chez certaines personnes, la caféine prise dans les heures d'avant peut gêner le sommeil.", { x: cafClock(h) });
  el.hidden = false;
}
