// Masse grasse estimée (chantier 43). Chargé par progress.html (carte #bf-card), après le script de la page
// (utilise lineChartSvg, shortDate, themeColor, escHtml, t).
// Formule de la marine américaine (US Navy, Hodgdon et Beckett 1984, version en cm) à partir des mensurations
// de body_measurements (tour de taille « waist », cou « neck », hanches « hips » pour les femmes) et de la taille
// du profil (height_cm). Calcul fait sur l'appareil, rien d'enregistré. Pas de calcul avant 18 ans.
// C'est une estimation : marge d'erreur d'environ ±4 points, ce n'est pas un diagnostic.
const BF_MARGIN = 4;        // points de % de marge d'erreur affichés
const BF_PAIR_DAYS = 60;    // un cou / des hanches mesurés à 60 jours près du tour de taille sont utilisés

// % de masse grasse (ou null si le calcul n'a pas de sens). sex : "homme" | "femme" ; mesures en cm.
function navyBodyFat(sex, heightCm, waist, neck, hips){
  const h = +heightCm, w = +waist, n = +neck, hp = +hips;
  if (!(h > 100 && h < 250 && w > 0 && n > 0)) return null;
  let bf;
  if (sex === "femme"){
    if (!(hp > 0) || w + hp - n <= 0) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(w + hp - n) + 0.22100 * Math.log10(h)) - 450;
  } else {
    if (w - n <= 0) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h)) - 450;
  }
  if (!isFinite(bf) || bf < 3 || bf > 60) return null;   // mesures sans doute fausses
  return Math.round(bf * 10) / 10;
}

// Mesure du type donné la plus proche de la date (à BF_PAIR_DAYS jours près), la plus récente à écart égal
function bfNearest(list, time){
  let best = null, bestGap = Infinity;
  list.forEach(m => {
    const gap = Math.abs(new Date(m.measured_at).getTime() - time);
    if (gap <= bestGap){ best = m; bestGap = gap; }
  });
  return best && bestGap <= BF_PAIR_DAYS * 864e5 ? parseFloat(best.value) : null;
}

// Série des estimations : une par jour où le tour de taille a été mesuré (dernière mesure du jour).
// Renvoie { status, points, missing } ; status : ok | minor | no_profile | missing | bad
function computeBodyFatSeries(profile, logs){
  const p = profile || {};
  if (p.age != null && p.age < 18) return { status: "minor", points: [] };
  if (!p.height_cm || (p.sex !== "homme" && p.sex !== "femme")) return { status: "no_profile", points: [] };
  const by = type => (logs || []).filter(m => m.measure_type === type && parseFloat(m.value) > 0);
  const waist = by("waist"), neck = by("neck"), hips = by("hips");
  const missing = [];
  if (!waist.length) missing.push("waist");
  if (!neck.length) missing.push("neck");
  if (p.sex === "femme" && !hips.length) missing.push("hips");
  if (missing.length) return { status: "missing", points: [], missing };
  const perDay = {};
  waist.forEach(m => { perDay[localISODate(m.measured_at)] = m; });   // dernière mesure du jour (liste triée)
  const points = [];
  Object.keys(perDay).sort().forEach(day => {
    const m = perDay[day], time = new Date(m.measured_at).getTime();
    const n = bfNearest(neck, time), hp = p.sex === "femme" ? bfNearest(hips, time) : null;
    if (n == null || (p.sex === "femme" && hp == null)) return;
    const v = navyBodyFat(p.sex, p.height_cm, m.value, n, hp);
    if (v != null) points.push({ at: m.measured_at, value: v });
  });
  if (!points.length) return { status: "bad", points: [] };
  return { status: "ok", points };
}

function renderBodyFatCard(profile, logs){
  const card = document.getElementById("bf-card");
  if (!card) return;
  const cur = document.getElementById("bf-current"), sub = document.getElementById("bf-sub"), chart = document.getElementById("bf-chart");
  const r = computeBodyFatSeries(profile, logs);
  const fmt = v => (Math.round(v * 10) / 10).toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR");
  chart.innerHTML = "";
  cur.textContent = "—";
  if (r.status === "minor"){ sub.textContent = t("Pas d'estimation de la masse grasse avant 18 ans."); return; }
  if (r.status === "no_profile"){ sub.textContent = t("Renseigne ton sexe et ta taille dans ton profil pour obtenir une estimation."); return; }
  if (r.status === "missing"){
    const names = { waist: t("tour de taille"), neck: t("cou"), hips: t("hanches") };
    sub.textContent = t("Pour l'estimer, note dans « Mesures corporelles » : {x}.", { x: r.missing.map(k => names[k]).join(", ") });
    return;
  }
  if (r.status === "bad"){ sub.textContent = t("Estimation impossible avec ces mesures : vérifie ton tour de taille et ton cou (en cm), mesurés à moins de 2 mois d'écart."); return; }
  const pts = r.points, last = pts[pts.length - 1];
  cur.textContent = `≈ ${fmt(last.value)} %`;
  const lo = Math.max(3, last.value - BF_MARGIN), hi = last.value + BF_MARGIN;
  let txt = t("Entre {a} et {b} % (marge d'erreur d'environ ±{n} points), le {x}.", { a: fmt(lo), b: fmt(hi), n: BF_MARGIN, x: shortDate(last.at) });
  if (pts.length > 1){
    const d = last.value - pts[0].value;
    txt += " " + t("{x} depuis le {d}.", { x: `${d > 0 ? "+" : d < 0 ? "−" : ""}${fmt(Math.abs(d))} %`, d: shortDate(pts[0].at) });
    chart.innerHTML = lineChartSvg(pts.map(p => ({ label: shortDate(p.at), at: p.at, value: p.value })), themeColor("volt"), [], { unit: "%" });
  }
  sub.textContent = txt;
}
