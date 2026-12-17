// Carte du corps : silhouette face + dos, muscles colorés selon les séries des 7 derniers jours,
// contour orangé si le muscle a été travaillé il y a moins de 48 h (en récupération).
// Dessin original Calosport (formes simples), couleurs prises dans les variables du thème.

// Zones dessinées : forme SVG (moitié gauche, recopiée en miroir sauf `center`) + groupes musculaires de l'appli
const BM_DELT = "M38 44C31 44 27 50 27 59C31 59 36 56 39 52C40 48 40 45 38 44Z";
const BM_ARM = "M28 63C31 61 35 62 36 65L35 84C33 88 29 88 27 85L26 72Z";
const BM_FORE = "M26 91C29 89 33 90 33 93L29 116C27 120 23 120 22 117Z";
const BODY_MAP_ZONES = {
  front: [
    { label: "Épaules", groups: ["Épaules"], d: BM_DELT },
    { label: "Pectoraux", groups: ["Pectoraux"], d: "M59 45L59 66C53 70 45 69 41 63C39 56 40 49 44 46C49 44 54 44 59 45Z" },
    { label: "Biceps", groups: ["Biceps"], d: BM_ARM },
    { label: "Avant-bras", groups: ["Avant-bras"], d: BM_FORE },
    // abdominaux : 3 paires de « tablettes » + obliques
    { label: "Abdominaux", groups: ["Abdominaux"], d: "M51 72H58.5V83H51Q50 83 50 82V73Q50 72 51 72Z" },
    { label: "Abdominaux", groups: ["Abdominaux"], d: "M51 85H58.5V96H51Q50 96 50 95V86Q50 85 51 85Z" },
    { label: "Abdominaux", groups: ["Abdominaux"], d: "M51 98H58.5V113Q55 115 52 112Q50 108 50 104V99Q50 98 51 98Z" },
    { label: "Abdominaux", groups: ["Abdominaux"], d: "M42 70C44 73 46 75 48 77L48 110C45 106 43 98 42 88Z" },
    { label: "Quadriceps", groups: ["Quadriceps", "Jambes"], d: "M43 128C40 145 40 165 44 182C48 186 54 186 57 182C59 165 59 145 58 132Z" },
    { label: "Mollets", groups: ["Mollets", "Jambes"], d: "M43 198C42 212 44 226 46 236L52 236C54 224 55 210 54 198C51 195 46 195 43 198Z" },
  ],
  back: [
    { label: "Épaules", groups: ["Épaules"], d: BM_DELT },
    { label: "Dos", groups: ["Dos"], d: "M54 37C56 36 58 36 59 36L59 61C53 57 47 52 43 47C46 43 50 40 54 37Z" },
    { label: "Dos", groups: ["Dos"], d: "M42 52C47 58 53 63 59 65L59 98C52 96 46 90 43 82C40 72 40 60 42 52Z" },
    { label: "Dos", groups: ["Dos"], center: true, d: "M52 101H68Q70 101 70 103V114Q70 117 67 117H53Q50 117 50 114V103Q50 101 52 101Z" },
    { label: "Triceps", groups: ["Triceps"], d: BM_ARM },
    { label: "Avant-bras", groups: ["Avant-bras"], d: BM_FORE },
    { label: "Fessiers", groups: ["Fessiers", "Jambes"], d: "M59 120L59 142C52 146 44 144 42 136C41 128 43 122 47 120Z" },
    { label: "Ischios", groups: ["Ischios", "Jambes"], d: "M43 146C40 160 41 172 44 184C48 187 54 187 57 184C59 170 59 158 58 147Z" },
    { label: "Mollets", groups: ["Mollets", "Jambes"], d: "M43 196C40 206 41 220 45 230C48 232 52 232 54 229C57 218 57 206 54 196C51 192 46 192 43 196Z" },
  ],
};

// Silhouette d'un seul tenant (moitié gauche, recopiée en miroir) : tête, bras, torse, jambes
const BODY_MAP_BASE = [
  { d: "M60.5 6C52 6 47 12 47 20C47 27 50 32 54 34L54 39C47 40 40 41 35 44C29 47 26 53 26 60L24 88L19 120C18 126 18 132 22 133C25 133 26 129 27 124L33 94L36 70L39 68C39 84 40 96 42 112C42 116 42 120 42 124C39 142 39 162 42 182C42 190 40 198 41 206C41 220 44 232 44 240C40 244 39 249 45 249L54 249C55 244 54 238 55 232C57 218 57 204 56 192C57 170 59 150 59.5 132L60.5 132Z" },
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
  // repères des douleurs signalées (pain.js)
  const pains = typeof painMarkersSvg === "function" ? painMarkersSvg(side) : "";
  return `<svg viewBox="0 0 120 252" class="bm-svg" aria-hidden="true" focusable="false">${base}${zones}${pains}</svg>`;
}

// Phrase lue par le lecteur d'écran à la place du dessin
function bodyMapSummary(stats){
  const onMap = g => g !== "Cardio" && g !== "Autre";
  const worked = Object.entries(stats).filter(([g, s]) => s.sets > 0 && onMap(g))
    .sort((a, b) => b[1].sets - a[1].sets);
  const rec = Object.entries(stats).filter(([g, s]) => s.hours < 48 && onMap(g)).map(([g]) => g);
  // T : texte dans la langue choisie (i18n.js) ; en français, phrase identique
  const T = (s, v) => (typeof t === "function" ? t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => v[k]));
  let txt = T("Carte du corps.") + " ";
  txt += worked.length
    ? T("Sur 7 jours :") + " " + worked.map(([g, s]) => T(g) + " " + T(s.sets > 1 ? "{n} séries" : "{n} série", { n: s.sets })).join(", ") + ". "
    : T("Aucun muscle travaillé ces 7 derniers jours.") + " ";
  if (rec.length) txt += T("En récupération :") + " " + rec.map(g => T(g)).join(", ") + ".";
  if (typeof PAIN_ACTIVE !== "undefined" && PAIN_ACTIVE.length) txt += " " + T("Douleur signalée :") + " " + PAIN_ACTIVE.map(p => T(p.zone)).join(", ") + ".";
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
      ${typeof PAIN_ACTIVE !== "undefined" && PAIN_ACTIVE.length ? '<span><i class="bm-dot pain"></i>Douleur</span>' : ""}
    </div>`;
}
