// Deuxième série de Reels originaux : resolution, roulette, docu, sms, beat. Mêmes outils que reels.js.
const TX = { ff: "texte", poids: 600, lh: 1.22 };
const fond = (c, inner = "") => `<div style="position:absolute;left:0;top:0;width:1080px;height:1920px;background:${c}"></div>${inner}`;
const entre = (f, a) => (1 - out((f - a + 1) / 10)) * 1100;      // le téléphone monte depuis le bas

// ---------- 5. Les bonnes résolutions ----------
const JOURS_R = [["1", 110, "« Motivation à bloc »"], ["2", 94, "Tenue de sport neuve"], ["3", 58, "Courbatures"], ["4", 31, "Il pleut"], ["6", 4, "Galette des rois"]];
const artifice = (x, y, t, c, n = 12) => t < 0 || t > 42 ? "" : [...Array(n)].map((_, i) => { const a = i / n * 2 * Math.PI, r = out(t / 26) * 190, q = Math.max(0, r - 52); return `<line x1="${x + Math.cos(a) * q}" y1="${y + Math.sin(a) * q + t * 1.5}" x2="${x + Math.cos(a) * r}" y2="${y + Math.sin(a) * r + t * 1.5}" stroke="${c}" stroke-width="11" stroke-linecap="round" opacity="${1 - t / 42}"/>`; }).join("");
const batterie = (p, y) => { const c = p > 60 ? "#7FD08F" : p > 25 ? OR : "#E0694A"; return `<div style="position:absolute;left:60px;top:${y}px;width:800px;height:170px;border:14px solid ${ENCRE};border-radius:36px;padding:14px"><div style="width:${Math.max(3, Math.min(100, p))}%;height:100%;background:${c};border-radius:14px"></div></div><div style="position:absolute;left:868px;top:${y + 52}px;width:26px;height:66px;border-radius:0 14px 14px 0;background:${ENCRE}"></div>`; };
const resolution = {
  fin: 690, plans: ["questions", "reporter"],
  scene(f){
    if (f < 60) return ["#14202B", svg(artifice(830, 300, f + 14, OR) + artifice(230, 1330, f - 8, "#E0694A") + artifice(820, 1280, f - 24, "#93B6D4") + artifice(260, 290, f - 34, "#7FD08F")) +
      txt(0, 540, 60, "31 décembre, 23 h 59", { ...TX, c: OR }) + txt(0, 640, 164, "«" + N + "Cette<br>année, je<br>m'y mets." + N + "»", { lh: 1.02, s: mix(1, 1.02, f / 60), w: 1000 })];
    if (f < 210){ const i = Math.floor((f - 60) / 30), t = (f - 60) % 30, [j, p, m] = JOURS_R[i], av = i ? JOURS_R[i - 1][1] : 110, v = Math.round(mix(av, p, out(t / 14)));
      return [CREME, `<div style="position:absolute;left:60px;top:262px;width:560px;height:560px;border-radius:44px;background:#F8F4EB;box-shadow:0 20px 50px rgba(32,41,31,.18);overflow:hidden;transform:rotate(${mix(i ? -7 : 0, 0, out(t / 7))}deg) scale(${pop(t, 0, 1.08) || 1});transform-origin:50% 0"><div style="height:130px;background:${TERRE};color:${CREME};font:700 62px/130px var(--texte);text-align:center">janvier</div><div style="font:800 360px/410px var(--titre);text-align:center;color:${ENCRE};letter-spacing:-.03em">${j}</div></div>` +
        txt(0, 890, 74, m, { c: i === 4 ? TERRE : ENCRE, o: R0(t, -2, 6) }) + batterie(v, 1050) + txt(0, 1262, 120, `${v}${N}%`, { c: ENCRE }) + txt(0, 1400, 46, "Niveau de motivation", { ...TX, c: "#555D4E" })]; }
    if (f < 270){ return [VIF, txt(0, 480, 128, "Le problème,<br>c'est pas toi.", { o: R0(f, 209, 5) }) + txt(0, 820, 128, "C'est l'absence<br>de plan.", { c: OR, s: pop(f, 238, 1.12), w: 1000 })]; }
    if (f < 439){ const n = f - 270, q = TAPS.questions.taps, off = n < 28 ? 190 : n < 48 ? mix(190, 300, io((n - 26) / 14)) : n < 68 ? mix(300, 460, io((n - 46) / 14)) : n < 94 ? mix(460, 610, io((n - 66) / 14)) : 60;
      return [VERT, (n < q[4].f ? cap("Tu réponds à\n*4 *questions.", n - 2) : cap("Calosport crée\n*ton *programme.", n - q[4].f - 1)) + phone("questions", n, 2.42, off, { dy: entre(f, 270) })]; }
    if (f < 519){ const n = f - 439, k = TAPS.reporter.taps[1].f, z = io((n - k - 2) / 10); return [VERT, (n < k ? cap("Un imprévu" + N + "?\n*Tu *décales.", n - 1) : cap("Aucun reproche.\n*C'est *décalé.", n - k - 1)) + phone("reporter", n, 2.42 * punch0(f, 439), mix(345, 560, z))]; }
    const t = f - 519;
    return ["#14202B", svg(artifice(900, 1180, t - 40, OR) + artifice(890, 1450, t - 90, "#7FD08F")) + txt(0, 280, 84, "Envoie ça à la<br>personne qui a dit", { o: R0(t, -2) }) + txt(0, 490, 158, "«" + N + "Cette<br>année, je<br>m'y mets." + N + "»", { c: OR, s: pop(t, 15, 1.1), w: 1000 }) + txt(0, 1040, 62, "Cette fois, avec un plan.", { ...TX, o: R0(t, 40) }) + logoFin(t - 55, 1240)];
  },
  cover: () => ["#14202B", svg(artifice(830, 300, 12, OR) + artifice(230, 1400, 14, "#E0694A") + artifice(840, 1360, 9, "#93B6D4")) + txt(0, 480, 62, "31 décembre, 23 h 59", { ...TX, c: OR }) + txt(0, 590, 164, "«" + N + "Cette<br>année, je<br>m'y mets." + N + "»", { lh: 1.02, w: 1000 })],
};

// ---------- 6. La roulette : « Mets pause, c'est ton dîner » ----------
const carte = (p, y, k = 1, or = false) => `<div style="position:absolute;left:60px;top:${y}px;width:900px;height:640px;border-radius:56px;background:#F8F4EB;color:${ENCRE};box-shadow:0 26px 70px rgba(0,0,0,.32);transform:scale(${k});${or ? `outline:14px solid ${OR};` : ""}"><div style="position:absolute;left:52px;top:34px;font-size:210px;line-height:240px">${p.e}</div>` +
  `<div style="position:absolute;left:52px;top:290px;width:800px;font:800 ${p.n.length > 34 ? 62 : 78}px/1.06 var(--titre);letter-spacing:-.02em">${p.n}</div><div style="position:absolute;left:52px;bottom:48px;font:600 46px/1.1 var(--texte);color:#2F5A3E;white-space:pre">${p.t} min   ${p.k} kcal   ${p.p} g de prot.</div></div>`;
const ordre = n => (n * 11) % 32;                                // plats dans le désordre, sans répétition proche
const plat = n => { const L = TAPS.semaine.plats; return L[(n * 11) % L.length]; };
const roulette = {
  fin: 600, plans: ["semaine"],
  scene(f){
    if (f < 390){ const n = Math.floor(f / 4), t = f % 4, d = f / 390;
      const h = f < 130 ? `Mets pause.` : f < 260 ? "Pas de triche." : "Capture" + N + "!", b = f < 130 ? "C'est ton dîner<br>de ce soir." : f < 260 ? "Le premier plat<br>compte." : "Et tu cuisines<br>vraiment.";
      const a = f < 130 ? 0 : f < 260 ? 130 : 260;
      return [TERRE, txt(0, 262, 128, h, { s: pop(f, a, a ? 1.15 : 1) || 1, w: 1000 }) + txt(0, 412, 84, b, { c: OR }) + carte(plat(n), 670 + (t === 0 ? 10 : 0)) +
        `<div style="position:absolute;left:60px;top:1390px;width:900px;height:22px;border-radius:11px;background:rgba(0,0,0,.25)"><div style="width:${100 - d * 100}%;height:100%;border-radius:11px;background:${OR}"></div></div>` + txt(0, 1436, 42, "recettes Calosport, par part", { ...TX })]; }
    if (f < 435){ const t = f - 390; return [TERRE, txt(0, 262, 128, "Trop tard" + N + "?", { s: pop(t, 0, 1.2) }) + txt(0, 412, 84, "Celui-là est<br>pour toi.", { c: OR, o: R0(t, 4) }) + carte(plat(97), 670, pop(t, 0, 1.08, 9), true)]; }
    if (f < 520) return [VERT, cap("Ou laisse faire" + N + ":\n*7 *jours *choisis.", f - 436) + phone("semaine", f - 435, 2.42, f < 435 + TAPS.semaine.taps[0].f + 3 ? 150 : mix(150, 380, io((f - 453) / 14)), { dy: entre(f, 435) })];
    const t = f - 520;
    return [TERRE, txt(0, 280, 150, "Tu es tombé<br>sur quoi" + N + "?", { s: pop(t, 0, 1.1), lh: 1, w: 1000 }) + txt(0, 640, 92, "Ton plat en<br>commentaire.", { c: OR, o: R0(t, 14) }) + txt(0, 890, 60, "Et envoie la roulette à la<br>personne qui dîne avec toi.", { ...TX, o: R0(t, 26) }) + logoFin(t - 36, 1180)];
  },
  cover: () => [TERRE, txt(0, 262, 134, "Mets pause.", { w: 1000 }) + txt(0, 420, 88, "C'est ton dîner<br>de ce soir.", { c: OR }) + carte(plat(3), 690)],
};

// ---------- 7. Le documentaire animalier ----------
const herbe = (y, n, h, c, f, v = 1) => { let s = ""; for (let i = 0; i < n; i++){ const x = i * (1160 / n) - 40 + (i * 37) % 23, k = h * (.6 + ((i * 53) % 40) / 100), w = Math.sin(f / 22 + i * .7) * 16 * v; s += `<path d="M${x} ${y} Q${x + w * .4} ${y - k * .6} ${x + w + 14} ${y - k} Q${x + 26} ${y - k * .5} ${x + 30} ${y}Z" fill="${c}"/>`; } return s; };
const L = (a, b, w, c) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
function assis(x, y, { bras = "tel", k = 1, f = 0 } = {}){          // assis sur un banc, penché sur son téléphone, ou haltère en main
  const h = [0, 0], g = [150, -6], p = [146, 170], e = [18, -225], t = bras === "tel" ? [66, -318] : [30, -338];
  const m = bras === "tel" ? [150, -190 + Math.sin(f / 8) * 3] : [130, mix(-60, -240, (Math.sin(f / 7) + 1) / 2)], c = [70, -110];
  return `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-190" y="44" width="420" height="40" rx="16" fill="#14202B"/><rect x="-150" y="80" width="30" height="104" fill="#14202B"/><rect x="60" y="80" width="30" height="104" fill="#14202B"/>` +
    L(h, g, 84, "#2E4A62") + L(g, p, 70, "#2E4A62") + L([p[0], p[1] + 8], [p[0] + 78, p[1] + 8], 40, "#14202B") + L([0, -14], e, 108, TERRE) + L(e, c, 48, "#C98B62") + L(c, m, 46, "#C98B62") +
    `<circle cx="${t[0]}" cy="${t[1]}" r="66" fill="#C98B62"/><path d="M${t[0] - 66} ${t[1] - 8} A66 66 0 0 1 ${t[0] + 60} ${t[1] - 28}Z" fill="#20291F"/>` +
    (bras === "tel" ? `<g transform="translate(${m[0] + 16} ${m[1] - 22}) rotate(18)"><rect x="-26" y="-44" width="52" height="92" rx="10" fill="#14202B"/><rect x="-20" y="-36" width="40" height="74" rx="4" fill="#CFE3EE"/></g>` : `<g transform="translate(${m[0] + 6} ${m[1]})"><rect x="-66" y="-12" width="132" height="24" rx="8" fill="#14202B"/><rect x="-84" y="-46" width="36" height="92" rx="12" fill="#14202B"/><rect x="48" y="-46" width="36" height="92" rx="12" fill="#14202B"/></g>`) + `</g>`;
}
function debout(x, y, k = 1, f = 0){                                 // le rival, tourné vers la gauche, bras croisés
  const b = Math.sin(f / 9) * 5; return `<g transform="translate(${x} ${y + 0}) scale(${-k} ${k})">` + L([-24, 0], [-14, -250], 74, "#4A3B5C") + L([44, 0], [24, -250], 74, "#4A3B5C") + L([-24, 14], [44, 14 - Math.max(0, b) * 2], 38, "#14202B") + L([44, 14], [110, 14 - Math.max(0, b) * 3], 38, "#14202B") + L([6, -270], [10, -490], 116, "#2F7A46") + L([10, -470], [96, -390], 46, "#8A5A3C") + L([96, -390], [-10, -360], 44, "#8A5A3C") + `<circle cx="24" cy="-598" r="68" fill="#8A5A3C"/><path d="M-44 -604 A68 68 0 0 1 88 -624 L60 -640Z" fill="#20291F"/></g>`; }
const bulle = (x, y, w, tx, f, a, cote = 0) => f < a ? "" : `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;padding:30px 38px;border-radius:40px;background:#fff;color:#20291F;font:700 56px/1.15 var(--texte);transform:scale(${pop(f, a, .6, 7)});transform-origin:${cote ? "80%" : "20%"} 100%">${tx}<div style="position:absolute;bottom:-34px;${cote ? "right:90px" : "left:90px"};border:20px solid transparent;border-top-color:#fff"></div></div>`;
const sst = (tx, f, a) => `<div style="position:absolute;left:60px;top:1330px;width:900px;opacity:${R0(f, a - 1, 6)}"><div style="display:inline;box-decoration-break:clone;-webkit-box-decoration-break:clone;background:rgba(12,16,12,.86);color:#fff;font:600 56px/1.5 var(--texte);padding:8px 20px;border-radius:12px">${tx}</div></div>`;
const savane = (f, inner) => svg(`<defs><linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9632F"/><stop offset=".55" stop-color="#E9A24E"/><stop offset="1" stop-color="#F2CC7C"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#ciel)"/><circle cx="800" cy="620" r="170" fill="#F8E3A8"/><path d="M0 1010 Q260 950 520 1000 T1080 980 V1920 H0Z" fill="#B9792F"/><g fill="#7A4A22"><path d="M120 1000 L140 780 L160 1000Z"/><ellipse cx="140" cy="765" rx="170" ry="42"/><ellipse cx="190" cy="735" rx="110" ry="32"/></g><path d="M0 1190 Q540 1150 1080 1190 V1920 H0Z" fill="#8E5A24"/>` + inner + herbe(1920, 34, 620, "#5C3A17", f, .8) + herbe(1920, 46, 420, "#3E2810", f));
const jumelles = f => `<svg viewBox="0 0 1080 1920" width="1080" height="1920" style="position:absolute;left:0;top:0"><defs><mask id="ju"><rect width="1080" height="1920" fill="#fff"/><circle cx="${330 + Math.sin(f / 30) * 10}" cy="965" r="420" fill="#000"/><circle cx="${750 + Math.sin(f / 30) * 10}" cy="965" r="420" fill="#000"/></mask></defs><rect width="1080" height="1920" fill="#0C0F0C" mask="url(#ju)"/></svg>`;
const docu = {
  fin: 660, plans: ["occupee"],
  scene(f){
    const C = "#0C0F0C";
    if (f < 75) return [C, savane(f, assis(470, 1010, { f, k: 1.05 })) + jumelles(f) + txt(0, 262, 92, "Un lundi, 18 h.<br>Salle de sport.", { c: OR }) + sst("Chut… Un spécimen<br>occupe la machine.", f, 0)];
    if (f < 135) return [C, savane(f, assis(400, 1000, { f, k: 1.2, bras: "poids" })) + txt(0, 262, 56, "Série n° 1", { ...TX, poids: 700, c: C }) + txt(0, 330, 140, "12 secondes.", { c: C, s: pop(f, 78, 1.1), w: 1000 }) + sst("Il s'entraîne…", f, 75)];
    if (f < 200) return [C, savane(f, assis(400, 1000, { f, k: 1.2 })) + txt(0, 262, 56, "Repos", { ...TX, poids: 700, c: C }) + txt(0, 330, 140, "14 minutes.", { c: C, s: pop(f, 138, 1.1), w: 1000 }) + sst("…puis il consulte son<br>téléphone. Longuement.", f, 135)];
    if (f < 275){ const x = mix(1300, 800, out((f - 200) / 22)); return [C, savane(f, assis(300, 1010, { f }) + debout(x, 1190, 1, f)) + bulle(300, 330, 640, "T'en as pour longtemps" + N + "?", f, 224, 1) + sst("Un rival approche.", f, 200)]; }
    if (f < 330) return [C, savane(f, assis(300, 1010, { f }) + debout(800, 1190, 1, f)) + bulle(110, 420, 560, "Plus qu'une série" + N + "!", f, 280) + sst("Sa réponse est toujours<br>la même.", f, 275)];
    if (f < 375) return [C, txt(0, 640, 200, "Il en<br>reste 4.", { s: pop(f, 330, 1.15), c: OR, lh: 1 })];
    if (f < 480) return [VERT, (f < 420 ? cap("Occupée" + N + "?\n*Tu *appuies.", f - 376) : cap("L'exercice attend.\n*Pas *toi.", f - 421)) + phone("occupee", f - 375 - 25 < 0 ? 0 : f - 400, 2.42, 60, { dy: entre(f, 375), or: f > 428 ? R0(f, 428) : 0, r: { x: 16, y: 123, w: 358, h: 94 } })];
    const t = f - 480;
    return [C, savane(f, assis(770, 1130, { f, k: .8 })) + `<div style="position:absolute;left:0;top:0;width:1080px;height:1920px;background:rgba(12,15,12,.62)"></div>` + txt(0, 280, 132, "Envoie ça au<br>spécimen de<br>ta salle.", { s: pop(t, 0, 1.08), w: 1000 }) + txt(0, 740, 66, "Il lira ça entre deux séries.", { ...TX, c: OR, o: R0(t, 22) }) + txt(0, 870, 66, "Il a le temps.", { ...TX, c: OR, o: R0(t, 46) }) + logoFin(t - 60, 1330)];
  },
  cover: () => ["#0C0F0C", savane(0, assis(470, 1010, { k: 1.05 })) + jumelles(0) + txt(0, 262, 104, "Le spécimen<br>de la salle.", { c: OR }) + sst("Il occupe la machine.<br>Depuis 25 minutes.", 9, 0)],
};

// ---------- 8. Les messages de tes jambes ----------
const MSG = [[0, "j", "Faut qu'on parle."], [34, "m", "Quoi" + N + "?"], [60, "j", "Hier. 5 séries de squats."], [102, "m", "C'était bien, non" + N + "?"], [138, "j", "On vient de voir l'escalier."], [172, "j", "C'est non."], [208, "m", "Et les toilettes" + N + "?"], [244, "j", "Encore moins."], [284, "s", "Tes jambes ont quitté la conversation."]];
const MSG2 = [[499, "s", "Tes jambes sont de retour."], [516, "j", "Bon. On te pardonne."], [540, "j", "Mais plus jamais."], [562, "m", "À jeudi" + N + "!"]];
const jambes = `<svg width="104" height="104" viewBox="0 0 104 104"><circle cx="52" cy="52" r="52" fill="${OR}"/><path d="M40 22 L36 56 L40 84" fill="none" stroke="#2E4A62" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M62 22 L68 56 L62 84" fill="none" stroke="#2E4A62" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function fil(f, liste){
  let y = 0; const lignes = liste.filter(m => f >= m[0]).map(m => { const o = { y, m }; y += m[1] === "s" ? 118 : 146; return o; }), suiv = liste.find(m => f < m[0] && m[1] === "j" && f >= m[0] - 16);
  const der = lignes.at(-1), plein = 940, dep = h => Math.max(0, h - plein), avant = der ? der.y : 0, hauteur = y + (suiv ? 120 : 0), decal = mix(dep(avant), dep(y), der ? out((f - der.m[0]) / 7) : 1) + (suiv ? Math.max(0, dep(hauteur) - dep(y)) : 0);
  let h = lignes.map(({ y, m: [a, q, tx] }) => { const s = f === 0 && a === 0 ? 1 : pop(f, a, .75, 7), o = a === 0 ? 1 : R0(f, a - 1, 4);
    if (q === "s") return `<div style="position:absolute;left:0;top:${y + 22 - decal}px;width:900px;text-align:center;font:600 42px/1.3 var(--texte);color:#8C4A2F;opacity:${o}">${tx}</div>`;
    return `<div style="position:absolute;${q === "j" ? "left:0" : "right:0"};top:${y - decal}px;padding:28px 40px;border-radius:44px;border-bottom-${q === "j" ? "left" : "right"}-radius:12px;background:${q === "j" ? "#fff" : "#2F5A3E"};color:${q === "j" ? ENCRE : CREME};font:600 54px/1.18 var(--texte);white-space:nowrap;opacity:${o};transform:scale(${s});transform-origin:${q === "j" ? "0" : "100%"} 100%;box-shadow:0 6px 18px rgba(32,41,31,.09)">${tx}</div>`; }).join("");
  if (suiv) h += `<div style="position:absolute;left:0;top:${y - decal}px;padding:36px 40px;border-radius:44px;border-bottom-left-radius:12px;background:#fff;display:flex;gap:16px">${[0, 1, 2].map(i => `<div style="width:20px;height:20px;border-radius:50%;background:#A9B19E;transform:translateY(${-Math.max(0, Math.sin(f / 2.6 - i * .9)) * 12}px)"></div>`).join("")}</div>`;
  const parti = lignes.some(l => l.m[0] === 284);
  return `<div style="position:absolute;left:0;top:0;width:1080px;height:430px;background:#F8F4EB;border-bottom:3px solid #DDD3BF"></div><div style="position:absolute;left:60px;top:272px">${jambes}</div>` + txt(134, 270, 62, "Tes jambes", { c: ENCRE }) + txt(134, 342, 36, parti ? "parties" : "en ligne, malheureusement", { ...TX, c: "#8C4A2F" }) + `<div style="position:absolute;left:60px;top:476px;width:900px;height:1010px;overflow:hidden">${h}</div>`;
}
const sms = {
  fin: 690, plans: ["muscles", "etirer"],
  scene(f){
    if (f < 340) return [CREME, fil(f, MSG)];
    if (f < 422) return [VERT, cap("Calosport aussi\n*l'a *remarqué.", f - 342) + phone("muscles", 0, 2.42, mix(20, 190, io((f - 356) / 18)), { dy: entre(f, 340), or: f > 374 ? R0(f, 374) : 0, r: { x: 22, y: TAPS.muscles.rect.y - 1, w: 346, h: 49 } })];
    if (f < 500) return [VERT, cap("7 minutes pour\n*faire *la *paix.", f - 423) + phone("etirer", 0, 2.42 * punch0(f, 422), mix(0, 330, io((f - 446) / 26)))];
    if (f < 585) return [CREME, fil(f, MSG2)];
    const t = f - 585;
    return ["#2E4A62", txt(0, 280, 102, "Envoie ça à<br>quelqu'un qui<br>descend l'escalier", { s: pop(t, 0, 1.06), w: 1000 }) + txt(0, 610, 126, "en marche<br>arrière.", { c: OR, o: R0(t, 14) }) + logoFin(t - 34, 1130)];
  },
  cover: () => [CREME, fil(200, MSG)],
};

// ---------- 9. La recette qui fait de la musique ---------- (les mêmes motifs sont joués par son3.py)
const PADS = [["🥚", "3 œufs", "#E9C46A", [0, 6, 8, 14]], ["🥬", "Épinards", "#7FB069", [2, 5, 10, 13]], ["🧀", "Feta", "#93B6D4", [4, 12]], ["🍳", "La poêle", "#E0694A", [0, 3, 7, 10, 11]]];
const PASB = 3.75;                                                                                       // une double croche, en images
const joue = (f, i) => { const g = f / PASB, b = Math.floor(g / 16) * 16; let d = 99; for (const s of PADS[i][3]) for (const c of [b - 16, b]){ const e = g - (c + s); if (e >= -.01 && e < d) d = e; } return d; };
function pads(f, n, y = 560){
  return PADS.map(([e, nom, c], i) => { const on = i < n, d = on ? joue(f, i) : 99, v = on ? Math.max(0, 1 - d / 2.4) : 0, x = 60 + (i % 2) * 460, yy = y + Math.floor(i / 2) * 460;
    return `<div style="position:absolute;left:${x}px;top:${yy}px;width:440px;height:440px;border-radius:54px;background:${on ? c : "#26342B"};transform:scale(${on ? .95 + v * .07 : .95});box-shadow:${on ? `0 0 ${v * 90}px ${c}` : "none"}"><div style="position:absolute;left:0;top:44px;width:440px;text-align:center;font-size:220px;line-height:260px;opacity:${on ? 1 : .18};transform:scale(${1 + v * .13}) rotate(${v * (i % 2 ? 7 : -7)}deg)">${e}</div><div style="position:absolute;left:0;bottom:36px;width:440px;text-align:center;font:700 50px/1 var(--texte);color:${on ? "#14202B" : "#6E7D70"}">${nom}</div></div>`; }).join("");
}
const beat = {
  fin: 660, plans: ["omelette"],
  scene(f){
    const F0 = "#141A15";
    if (f < 240){ const n = 1 + Math.floor(f / 60); const T0 = ["Monte le son.", "On ajoute…", "Un peu de…", "Et la basse" + N + "!"][n - 1], T1 = ["Ton dîner est un tube.", "les épinards.", "feta.", "La poêle."][n - 1];
      return [F0, txt(0, 262, 124, T0, { s: pop(f, (n - 1) * 60, n > 1 ? 1.12 : 1) || 1, w: 1000 }) + txt(0, 410, 76, T1, { c: PADS[n - 1][2] }) + pads(f, n)]; }
    if (f < 345) return [F0, txt(0, 262, 108, "Volume au max.", { s: 1 + Math.max(0, 1 - (f % 15) / 7) * .03, w: 1000 }) + txt(0, 410, 76, "C'est presque prêt.", { c: OR }) + pads(f, 4)];
    if (f < 360) return [F0, txt(0, 830, 190, "Et…", {})];
    if (f < 435) return [VERT, cap("Ça s'appelle\n*une *omelette.", f - 361) + phone("omelette", 0, 2.42 * punch0(f, 360), 82)];
    if (f < 540){ const i = Math.floor((f - 435) / 30), t = (f - 435) % 30, [c, a, b] = [[TERRE, "10", "minutes."], [BLEU, "374", "kcal."], [VIF, "28 g", "de protéines."], [OR, "4", "ingrédients."]][Math.min(3, i)];
      return [c, txt(0, 560, 400, a, { s: pop(t, 0, 1.25), lh: 1, w: 1000, c: i >= 3 ? ENCRE : CREME }) + txt(0, 980, 130, b, { c: i >= 3 ? ENCRE : OR, o: R0(t, 3, 5) })]; }
    const t = f - 540;
    return [F0, txt(0, 280, 134, "À qui tu fais<br>écouter ton<br>dîner" + N + "?", { s: pop(t, 0, 1.08), w: 1000 }) + txt(0, 750, 66, "Enregistre la recette,<br>envoie le morceau.", { ...TX, c: OR, o: R0(t, 18) }) + `<div style="position:absolute;left:0;top:0;transform:scale(.26);transform-origin:60px 1000px">${pads(f, 4, 1000)}</div>` + logoFin(t - 34, 1330)];
  },
  cover: () => ["#141A15", txt(0, 262, 130, "Monte le son.", { w: 1000 }) + txt(0, 412, 78, "Ton dîner est un tube.", { c: OR }) + pads(1, 4)],
};
Object.assign(REELS, { resolution, roulette, docu, sms, beat });
