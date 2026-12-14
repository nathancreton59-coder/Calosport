// Carte du corps : silhouette face + dos, muscles colorés selon les séries des 7 derniers jours,
// contour orangé si le muscle a été travaillé il y a moins de 48 h (en récupération).
// Dessin original Calosport (formes simples), couleurs prises dans les variables du thème.

// Zones dessinées : forme SVG (moitié gauche, recopiée en miroir sauf `center`) + groupes musculaires de l'appli
const BODY_MAP_ZONES = {
  front: [
    { id: "shoulders", label: "Épaules", groups: ["Épaules"], d: "M29 52a9 8 0 1 0 18 0a9 8 0 1 0-18 0Z" },
    { id: "chest", label: "Pectoraux", groups: ["Pectoraux"], d: "M58 45L58 70Q47 74 41 66Q38 53 46 46Z" },
    { id: "biceps", label: "Biceps", groups: ["Biceps"], d: "M27 62Q31 58 36 62L37 84Q32 89 27 84Z" },
    { id: "forearms", label: "Avant-bras", groups: ["Avant-bras"], d: "M25 92Q30 89 34 93L28 124Q24 126 21 123Z" },
    { id: "abs", label: "Abdominaux", groups: ["Abdominaux"], center: true, d: "M51 75H69Q71 75 71 78V112Q71 116 66 117H54Q49 116 49 112V78Q49 75 51 75Z" },
    { id: "abs", label: "Abdominaux", groups: ["Abdominaux"], d: "M42 77L47 77L47 113Q43 108 42 96Z" },
    { id: "quads", label: "Quadriceps", groups: ["Quadriceps", "Jambes"], d: "M43 132Q38 160 44 185L57 185Q60 160 58 134Z" },
    { id: "calves", label: "Mollets", groups: ["Mollets", "Jambes"], d: "M44 200Q43 220 47 238L53 238Q56 220 55 200Z" },
  ],
  back: [
    { id: "shoulders", label: "Épaules", groups: ["Épaules"], d: "M29 52a9 8 0 1 0 18 0a9 8 0 1 0-18 0Z" },
    { id: "upperback", label: "Dos", groups: ["Dos"], d: "M52 37L59 36L59 60Q50 56 44 47Z" },
    { id: "lats", label: "Dos", groups: ["Dos"], d: "M44 53Q51 61 59 64L59 99Q50 97 44 84Q40 68 44 53Z" },
    { id: "lowerback", label: "Dos", groups: ["Dos"], center: true, d: "M52 102H68Q70 102 70 104V114Q70 116 68 116H52Q50 116 50 114V104Q50 102 52 102Z" },
    { id: "triceps", label: "Triceps", groups: ["Triceps"], d: "M27 62Q31 58 36 62L37 84Q32 89 27 84Z" },
    { id: "forearms", label: "Avant-bras", groups: ["Avant-bras"], d: "M25 92Q30 89 34 93L28 124Q24 126 21 123Z" },
    { id: "glutes", label: "Fessiers", groups: ["Fessiers", "Jambes"], d: "M59 120L59 141Q47 145 42 134Q41 122 47 120Z" },
    { id: "hams", label: "Ischios", groups: ["Ischios", "Jambes"], d: "M43 146Q40 166 45 185L57 185Q59 166 58 146Z" },
    { id: "calves", label: "Mollets", groups: ["Mollets", "Jambes"], d: "M44 198Q41 214 46 230L54 230Q57 214 55 198Z" },
  ],
};

// Parties neutres (tête, cou, mains, bassin, genoux, pieds) : moitié gauche sauf `center`
const BODY_MAP_BASE = [
  { center: true, d: "M47 20a13 13 0 1 0 26 0a13 13 0 1 0-26 0Z" },
  { center: true, d: "M54 31H66V40H54Z" },
  { center: true, d: "M41 42Q60 35 79 42L83 66Q79 92 76 118H44Q41 92 37 66Z" },
  { d: "M16 128a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0Z" },
  { center: true, d: "M45 119H75L72 131H48Z" },
  { d: "M45 191a5 5 0 1 0 10 0a5 5 0 1 0-10 0Z" },
  { d: "M42 244a7 3.5 0 1 0 14 0a7 3.5 0 1 0-14 0Z" },
];

// Intensité de couleur selon le nombre de séries des 7 derniers jours
function bodyMapLevel(sets){
  if (!sets) return 0;
  if (sets < 5) return 1;
  if (sets < 10) return 2;
  return 3;
}

function bodyMapShape(d, center, cls, title){
  const t = title ? `<title>${escHtml(title)}</title>` : "";
  const a = `<path class="${cls}" d="${d}">${t}</path>`;
  // miroir pour le côté droit (silhouette de 120 de large, centre à 60)
  return center ? a : a + `<path class="${cls}" d="${d}" transform="matrix(-1 0 0 1 120 0)">${t}</path>`;
}

// Dessine une silhouette (side = "front" ou "back") ; stats = { groupe: { sets, hours } }
function bodyMapFigure(side, stats){
  const base = BODY_MAP_BASE.map(b => bodyMapShape(b.d, b.center, "bm-base", "")).join("");
  const zones = BODY_MAP_ZONES[side].map(z => {
    const sets = z.groups.reduce((s, g) => s + ((stats[g] && stats[g].sets) || 0), 0);
    const recovering = z.groups.some(g => stats[g] && stats[g].hours < 48);
    const cls = `bm-zone l${bodyMapLevel(sets)}${recovering ? " rec" : ""}`;
    const title = `${z.label} : ${sets} série${sets > 1 ? "s" : ""}${recovering ? ", en récupération" : ""}`;
    return bodyMapShape(z.d, z.center, cls, title);
  }).join("");
  return `<svg viewBox="0 0 120 252" class="bm-svg" aria-hidden="true" focusable="false">${base}${zones}</svg>`;
}

// Phrase lue par le lecteur d'écran à la place du dessin
function bodyMapSummary(stats){
  const onMap = g => g !== "Cardio" && g !== "Autre";
  const worked = Object.entries(stats).filter(([g, s]) => s.sets > 0 && onMap(g))
    .sort((a, b) => b[1].sets - a[1].sets);
  const rec = Object.entries(stats).filter(([g, s]) => s.hours < 48 && onMap(g)).map(([g]) => g);
  let txt = "Carte du corps. ";
  txt += worked.length
    ? "Sur 7 jours : " + worked.map(([g, s]) => `${g} ${s.sets} série${s.sets > 1 ? "s" : ""}`).join(", ") + ". "
    : "Aucun muscle travaillé ces 7 derniers jours. ";
  if (rec.length) txt += "En récupération : " + rec.join(", ") + ".";
  return txt;
}

function bodyMapHtml(stats){
  return `
    <div class="bm-wrap" role="img" aria-label="${escHtml(bodyMapSummary(stats))}">
      <figure class="bm-fig">${bodyMapFigure("front", stats)}<figcaption>Face</figcaption></figure>
      <figure class="bm-fig">${bodyMapFigure("back", stats)}<figcaption>Dos</figcaption></figure>
    </div>
    <div class="bm-legend" aria-hidden="true">
      <span><i class="bm-dot l0"></i>0</span>
      <span><i class="bm-dot l1"></i>1-4</span>
      <span><i class="bm-dot l2"></i>5-9</span>
      <span><i class="bm-dot l3"></i>10+ séries</span>
      <span><i class="bm-dot rec"></i>&lt; 48 h</span>
    </div>`;
}
