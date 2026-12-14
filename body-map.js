// Calosport — carte du corps (page Sport)
// Silhouette dessinée pour Calosport (face + dos). Chaque muscle est coloré selon le nombre
// de séries faites ces 7 derniers jours ; contour orange = travaillé il y a moins de 48 h.
// Utilisé par renderRecovery() de sport-main.js.

// Zones dessinées → groupes musculaires de la bibliothèque (noms sans accents, en minuscules)
const BODY_ZONES = {
  pectoraux: { label: "Pectoraux", muscles: ["pectoraux"] },
  epaules: { label: "Épaules", muscles: ["epaules"] },
  biceps: { label: "Biceps", muscles: ["biceps"] },
  triceps: { label: "Triceps", muscles: ["triceps"] },
  avantbras: { label: "Avant-bras", muscles: ["avant-bras"] },
  abdos: { label: "Abdominaux", muscles: ["abdominaux", "abdos"] },
  dos: { label: "Dos", muscles: ["dos"] },
  quadriceps: { label: "Quadriceps", muscles: ["quadriceps", "jambes"] },
  ischios: { label: "Ischios", muscles: ["ischios", "jambes"] },
  fessiers: { label: "Fessiers", muscles: ["fessiers", "jambes"] },
  mollets: { label: "Mollets", muscles: ["mollets"] }
};

function bodyMuscleKey(name){
  return (name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

// stats : { "Pectoraux": { sets: 9, hours: 20 }, … } (noms tels qu'en base)
// Renvoie, par zone, le total de séries et le travail le plus récent (en heures)
function bodyZoneStats(stats){
  const out = {};
  Object.entries(BODY_ZONES).forEach(([zone, z]) => {
    let sets = 0, hours = Infinity;
    Object.entries(stats).forEach(([muscle, s]) => {
      // Un groupe peut en contenir plusieurs : « Pectoraux / Triceps », « Dos & Biceps »…
      const parts = bodyMuscleKey(muscle).split(/\s*(?:\/|,|&|\+|\bet\b)\s*/);
      if (!parts.some(m => z.muscles.includes(m))) return;
      sets += s.sets || 0;
      if (s.hours != null && s.hours < hours) hours = s.hours;
    });
    out[zone] = { sets, hours };
  });
  return out;
}

// 0 série = gris, 1-5 = clair, 6-11 = moyen, 12+ = foncé (repère courant : 10 à 20 séries par muscle et par semaine)
function bodyLevel(sets){ return sets >= 12 ? 3 : sets >= 6 ? 2 : sets > 0 ? 1 : 0; }

function bodyZoneAttrs(zone, zs){
  const s = zs[zone];
  const rec = s.hours < 48 ? " rec" : "";
  return `class="bm-zone lv${bodyLevel(s.sets)}${rec}"`;
}

function bodyZoneTitle(zone, zs){
  const s = zs[zone];
  return `<title>${BODY_ZONES[zone].label} : ${s.sets} série${s.sets > 1 ? "s" : ""}${s.hours < 48 ? " · en récupération" : ""}</title>`;
}

// Base commune (tête, cou, tronc, bras, jambes) en gris
const BODY_BASE = `
  <g class="bm-base">
    <circle cx="50" cy="14" r="10"/>
    <rect x="45" y="22" width="10" height="10" rx="3"/>
    <path d="M32,34 Q50,29 68,34 L72,41 Q70,70 64,98 L36,98 Q30,70 28,41 Z"/>
    <path d="M36,95 L64,95 L66,112 L50,118 L34,112 Z"/>
    <line x1="29" y1="40" x2="22" y2="74" stroke-width="11"/>
    <line x1="22" y1="74" x2="18" y2="104" stroke-width="9"/>
    <circle cx="17" cy="110" r="4.5"/>
    <line x1="71" y1="40" x2="78" y2="74" stroke-width="11"/>
    <line x1="78" y1="74" x2="82" y2="104" stroke-width="9"/>
    <circle cx="83" cy="110" r="4.5"/>
    <line x1="42.5" y1="108" x2="41.5" y2="152" stroke-width="15"/>
    <line x1="41.5" y1="152" x2="41" y2="192" stroke-width="11"/>
    <ellipse cx="40" cy="198" rx="6" ry="3.5"/>
    <line x1="57.5" y1="108" x2="58.5" y2="152" stroke-width="15"/>
    <line x1="58.5" y1="152" x2="59" y2="192" stroke-width="11"/>
    <ellipse cx="60" cy="198" rx="6" ry="3.5"/>
  </g>`;

// Dessine une zone (plusieurs formes possibles) avec son infobulle
function bodyZone(zone, zs, shapes){
  return `<g ${bodyZoneAttrs(zone, zs)}>${bodyZoneTitle(zone, zs)}${shapes}</g>`;
}

function bodyFrontSvg(zs){
  return `<svg viewBox="0 0 100 205" class="bm-svg" aria-hidden="true" focusable="false">${BODY_BASE}
    ${bodyZone("epaules", zs, `<ellipse cx="30" cy="41" rx="7" ry="7"/><ellipse cx="70" cy="41" rx="7" ry="7"/>`)}
    ${bodyZone("pectoraux", zs, `<path d="M49,37 L37,37 Q33,40 34,48 Q38,55 49,53 Z"/><path d="M51,37 L63,37 Q67,40 66,48 Q62,55 51,53 Z"/>`)}
    ${bodyZone("abdos", zs, `<rect x="42" y="57" width="16" height="34" rx="5"/>`)}
    ${bodyZone("biceps", zs, `<ellipse cx="25.5" cy="59" rx="4.5" ry="10" transform="rotate(12 25.5 59)"/><ellipse cx="74.5" cy="59" rx="4.5" ry="10" transform="rotate(-12 74.5 59)"/>`)}
    ${bodyZone("avantbras", zs, `<ellipse cx="20" cy="89" rx="3.8" ry="11" transform="rotate(8 20 89)"/><ellipse cx="80" cy="89" rx="3.8" ry="11" transform="rotate(-8 80 89)"/>`)}
    ${bodyZone("quadriceps", zs, `<ellipse cx="42" cy="131" rx="6.5" ry="18"/><ellipse cx="58" cy="131" rx="6.5" ry="18"/>`)}
    ${bodyZone("mollets", zs, `<ellipse cx="41.3" cy="172" rx="4.5" ry="12"/><ellipse cx="58.7" cy="172" rx="4.5" ry="12"/>`)}
  </svg>`;
}

function bodyBackSvg(zs){
  return `<svg viewBox="0 0 100 205" class="bm-svg" aria-hidden="true" focusable="false">${BODY_BASE}
    ${bodyZone("dos", zs, `<path d="M38,34 Q50,30 62,34 L68,42 Q66,62 58,74 L50,78 L42,74 Q34,62 32,42 Z"/><rect x="44" y="79" width="12" height="15" rx="4"/>`)}
    ${bodyZone("epaules", zs, `<ellipse cx="30" cy="41" rx="7" ry="7"/><ellipse cx="70" cy="41" rx="7" ry="7"/>`)}
    ${bodyZone("triceps", zs, `<ellipse cx="25.5" cy="59" rx="4.5" ry="10" transform="rotate(12 25.5 59)"/><ellipse cx="74.5" cy="59" rx="4.5" ry="10" transform="rotate(-12 74.5 59)"/>`)}
    ${bodyZone("avantbras", zs, `<ellipse cx="20" cy="89" rx="3.8" ry="11" transform="rotate(8 20 89)"/><ellipse cx="80" cy="89" rx="3.8" ry="11" transform="rotate(-8 80 89)"/>`)}
    ${bodyZone("fessiers", zs, `<ellipse cx="43.5" cy="106" rx="7.5" ry="8"/><ellipse cx="56.5" cy="106" rx="7.5" ry="8"/>`)}
    ${bodyZone("ischios", zs, `<ellipse cx="42" cy="134" rx="6.5" ry="16"/><ellipse cx="58" cy="134" rx="6.5" ry="16"/>`)}
    ${bodyZone("mollets", zs, `<ellipse cx="41.3" cy="170" rx="5.5" ry="13"/><ellipse cx="58.7" cy="170" rx="5.5" ry="13"/>`)}
  </svg>`;
}

// Phrase lue par le lecteur d'écran (le dessin lui-même est masqué)
function bodyMapSummary(zs){
  const worked = Object.entries(zs).filter(([, s]) => s.sets > 0)
    .sort((a, b) => b[1].sets - a[1].sets)
    .map(([zone, s]) => `${BODY_ZONES[zone].label} ${s.sets} série${s.sets > 1 ? "s" : ""}${s.hours < 48 ? ", en récupération" : ""}`);
  const rest = Object.entries(zs).filter(([, s]) => s.sets === 0).map(([zone]) => BODY_ZONES[zone].label);
  return "Carte du corps, 7 derniers jours. "
    + (worked.length ? "Muscles travaillés : " + worked.join(" ; ") + ". " : "Aucun muscle travaillé. ")
    + (rest.length ? "Pas travaillés : " + rest.join(", ") + "." : "");
}

function bodyMapHtml(stats){
  const zs = bodyZoneStats(stats);
  return `<div class="bm-wrap" role="img" aria-label="${escHtml(bodyMapSummary(zs))}">
      <figure class="bm-view">${bodyFrontSvg(zs)}<figcaption aria-hidden="true">Face</figcaption></figure>
      <figure class="bm-view">${bodyBackSvg(zs)}<figcaption aria-hidden="true">Dos</figcaption></figure>
    </div>
    <div class="bm-legend" aria-hidden="true">
      <span><i class="bm-dot lv1"></i>1-5</span><span><i class="bm-dot lv2"></i>6-11</span><span><i class="bm-dot lv3"></i>12+ séries</span>
      <span><i class="bm-dot rec"></i>&lt; 48 h</span>
    </div>`;
}
