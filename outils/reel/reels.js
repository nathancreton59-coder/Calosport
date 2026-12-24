// Reels originaux : courgette (faire-part), quiz, squats (vidéo-exercice), match (toi contre la flemme).
// Chaque Reel : { fin: nombre d'images, plans: écrans filmés, scene(f) → [fond, html], cover() }. Outils communs : stage.html.
const R0 = (f, a, d = 8) => out((f - a) / d);                                  // apparition
const pop = (f, a, de = 1.2, d = 6) => f < a ? 0 : mix(de, 1, out((f - a + 1) / d)); // arrivée « tamponnée »
const txt = (x, y, taille, html, { c = CREME, s = 1, o = 1, w = 900, left = 60, al = "left", ff = "titre", poids = 800, lh = 1.04, rot = 0, ori = "0 50%" } = {}) =>
  s === 0 ? "" : `<div style="position:absolute;left:${left + x}px;top:${y}px;width:${w}px;text-align:${al};color:${c};font:${poids} ${taille}px/${lh} var(--${ff});letter-spacing:${ff === "titre" ? "-.02em" : "0"};opacity:${o};transform:scale(${s}) rotate(${rot}deg);transform-origin:${ori}">${html}</div>`;
const svg = (inner, css = "") => `<svg viewBox="0 0 1080 1920" width="1080" height="1920" style="position:absolute;left:0;top:0;${css}">${inner}</svg>`;
const logoFin = (t, y = 1330, sous = "Gratuit. Lien en bio.", c) => t < 0 ? "" : div("logo", `top:${y}px;opacity:${out(t / 8)};transform:translateY(${(1 - out(t / 8)) * 50}px);${c ? "color:" + c : ""}`, `<img src="/calosport-icon.svg"><div><b>Calosport</b><span${c ? ' style="color:#8C4A2F"' : ""}>${sous}</span></div>`);
const N = "\u00a0", OR = "#E9C46A", TERRE = "#8C4A2F", VIF = "#2F7A46";

// ---------- 1. Le faire-part de la courgette ----------
function courgette(cx, cy, k, vivante, rot = -12, extra = ""){
  const yeux = vivante
    ? `<circle cx="-42" cy="-70" r="25" fill="#fff"/><circle cx="42" cy="-70" r="25" fill="#fff"/><circle cx="-36" cy="-66" r="12" fill="#20291F"/><circle cx="48" cy="-66" r="12" fill="#20291F"/><path d="M-34 -10 Q0 34 34 -10" fill="#20291F"/>`
    : `<path d="M-66 -70 q24 20 48 0 M18 -70 q24 20 48 0" fill="none" stroke="#1B2A1C" stroke-width="9" stroke-linecap="round"/><path d="M-24 4 q24 -22 48 0" fill="none" stroke="#1B2A1C" stroke-width="9" stroke-linecap="round"/>`;
  const [a, b, c] = vivante ? ["#4E9A4A", "#6DB85F", "#A9CF86"] : ["#5B6B45", "#6E7D55", "#8E9973"];
  return `<g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${k})"><path d="M-22 -270 L-30 -335 L26 -345 L24 -270Z" fill="${c}"/><path d="M-60 -262 Q0 -300 60 -262 Q120 -60 112 130 Q104 280 0 288 Q-104 280 -112 130 Q-120 -60 -60 -262Z" fill="${a}"/>
    <path d="M-70 -200 Q-98 -40 -84 160 M84 -190 Q104 0 84 190 M-20 80 Q-24 170 -10 250 M34 90 Q40 170 26 240" fill="none" stroke="${b}" stroke-width="13" stroke-linecap="round"/>${yeux}${extra}</g>`;
}
const cadreOvale = (cy, k = 1) => `<g transform="translate(510 ${cy}) scale(${k})"><ellipse rx="318" ry="392" fill="#C79A3B"/><ellipse rx="296" ry="370" fill="#8A6A26"/><ellipse rx="284" ry="358" fill="#D9CDB4"/></g>`;
const NUIT = "#17130F";
const courg = {
  fin: 660, plans: ["dates", "premier", "poelee"],
  scene(f){
    if (f < 75){ const z = mix(1, 1.05, f / 75);
      return [NUIT, svg(cadreOvale(960, z * .98) + courgette(510, 990, .98 * z, false)) + txt(0, 262, 92, `Repose en paix,`) + txt(0, 362, 150, "Courgette.", { c: OR }) +
        txt(0, 1405, 54, "5 janvier – 19 janvier", { ff: "texte", poids: 600, c: "#CFC4AE", o: f < 1 ? 1 : 1 })]; }
    if (f < 135){ const t = f - 75; return [CREME, txt(0, 470, 116, "Oubliée<br>au fond du bac<br>à légumes.", { c: ENCRE, o: R0(t, -2) }) + `<div style="position:absolute;left:60px;top:900px;width:${R0(t, 12, 20) * 300}px;height:6px;background:${TERRE}"></div>` + txt(0, 960, 70, "Derrière la moutarde.", { c: TERRE, o: R0(t, 24) })]; }
    if (f < 200){ const t = f - 135; return [CREME, txt(0, 440, 88, "Elle laisse<br>derrière elle", { c: ENCRE, o: R0(t, -2) }) + txt(0, 680, 108, "un demi‑oignon", { c: TERRE, o: R0(t, 14) }) + txt(0, 810, 108, "et 3 yaourts.", { c: TERRE, o: R0(t, 30) })]; }
    if (f < 230){ const t = f - 200, s = pop(f, 200, 1.35, 7), secoue = Math.sin(t * 2.4) * 10 * (1 - out(t / 14));
      return [VIF, svg(courgette(510 + secoue, 1130, 1.06 * s, true, -12 + secoue)) + txt(0, 262, 190, "Stop.", { s }) + txt(0, 480, 96, "On rembobine.", { c: OR, o: R0(f, 204, 5) })]; }
    const z = a => punch0(f, a);
    if (f < 290) return [VERT, cap("Tu notes\n*la *date.", f - 232) + phone("dates", f - 233, 2.42 * z(230), 398, { dy: (1 - out((f - 229) / 9)) * 1100 })];
    if (f < 350) return [VERT, cap("Elle passe\n*en *premier.", f - 291) + phone("premier", 0, 2.42 * z(290), 0, { or: f > 303 ? R0(f, 303) : 0, r: bord(TAPS.premier.rect) })];
    if (f < 425) return [VERT, cap("Et le plat est\n*déjà *trouvé.", f - 351) + phone("poelee", 0, 2.42 * z(350), 0, { or: f > 365 ? R0(f, 365) : 0, r: bord(TAPS.poelee.rect) })];
    if (f < 500){ const t = f - 425, s = pop(f, 425, .7, 9), b = Math.abs(Math.sin(t / 7.5 * Math.PI / 2)) * 34;
      const vapeur = [-150, 0, 150].map((x, i) => { const p = ((t + i * 9) % 30) / 30; return `<path d="M${510 + x} ${1010 - p * 170} q36 -46 0 -92 q-36 -46 0 -92" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" opacity="${.55 * Math.sin(p * Math.PI)}"/>`; }).join("");
      return [VIF, svg(vapeur + `<g transform="translate(510 1330) scale(${s})"><rect x="300" y="-22" width="360" height="52" rx="26" fill="#15130F"/><ellipse rx="350" ry="92" fill="#15130F"/><ellipse cy="-16" rx="308" ry="68" fill="#33302A"/></g>` + courgette(510, 1150 - b, .78 * s, true, 74 + Math.sin(t / 7) * 5)) +
        txt(0, 262, 104, "Finir en poêlée :", { o: R0(f, 424, 5) }) + txt(0, 382, 104, "la belle vie.", { c: OR, o: R0(f, 434, 5) })]; }
    const t = f - 500;
    return [NUIT, txt(0, 300, 92, "Envoie ça à<br>quelqu'un dont<br>le frigo est", { o: R0(t, -2) }) + txt(0, 610, 134, "un" + N + "cimetière.", { c: OR, s: pop(t, 15, 1.1), w: 1000 }) +
      svg([0, 1, 2].map(i => { const x = 200 + i * 270, h = R0(t, 24 + i * 5, 9); return `<g transform="translate(${x} ${1235 + (1 - h) * 60})" opacity="${h}"><path d="M-92 0 V-190 Q-92 -290 0 -290 Q92 -290 92 -190 V0Z" fill="#D9CDB4"/><text y="-190" text-anchor="middle" font-family="Work Sans" font-weight="700" font-size="34" fill="#20291F">${["Salade", "Yaourt", "Citron"][i]}</text><text y="-130" text-anchor="middle" font-family="Work Sans" font-weight="600" font-size="28" fill="#8C4A2F">${["ouverte", "nature", "un demi"][i]}</text></g>`; }).join("") + `<rect x="60" y="${1235}" width="900" height="8" rx="4" fill="#5B6B45" opacity="${R0(t, 20)}"/>`) + logoFin(t - 45, 1335)];
  },
  cover: () => [NUIT, svg(cadreOvale(1130, 1.05) + courgette(510, 1160, 1.05, false)) + txt(0, 262, 100, "Repose en paix,") + txt(0, 372, 176, "Courgette.", { c: OR, w: 1000 })],
};

// ---------- 2. Le quiz ---------- (kcal par part : recettes-data.js, à revérifier si les recettes changent)
const MANCHES = [
  { a: ["🍔", "Burger<br>maison", 470], b: ["🥗", "Salade quinoa,<br>pois chiches, feta", 553], mot: "Surprise." },
  { a: ["🥧", "Crumble<br>aux pommes", 266], b: ["🍓", "Bowl skyr, fruits<br>rouges, amandes", 327], mot: "Eh oui." },
  { a: ["🍝", "Pâtes<br>bolognaise", 651], b: ["🍣", "Poke bowl<br>au saumon", 581], mot: "Piégé" + N + "?" },
];
function manche(m, n, t){
  const rev = t >= 90, r = rev ? out((t - 90) / 12) : 0, gagneB = m.b[2] > m.a[2];
  const y = 960 + (rev ? (gagneB ? -70 : 70) * r : 0);
  const moitie = ([emo, nom, kcal], haut, gagne, y0) => {
    const e = n === 0 && t < 3 ? 1 : out((t - (haut ? 0 : 4) + 2) / 8), s = rev ? mix(1, gagne ? 1.1 : .92, r) : 1 + .03 * Math.sin(t / 15 * Math.PI) ** 2;
    return `<div style="position:absolute;left:60px;top:${y0}px;width:260px;font-size:225px;line-height:260px;transform:translateX(${(1 - e) * (haut ? -400 : 400)}px) scale(${s})">${emo}</div>` +
      txt(290, y0 + 18, 69, nom, { w: 620, o: e * (rev && !gagne ? mix(1, .6, r) : 1), left: 60 }) +
      (rev ? txt(290, y0 + 185, 104, `${Math.round(kcal * out((t - 90) / 18))} kcal`, { c: gagne ? OR : CREME, w: 620, s: gagne ? pop(t, 104, 1.1) || 1 : 1 }) : ""); };
  const reste = Math.max(0, 1 - t / 90);
  return [BLEU, `<div style="position:absolute;left:0;top:0;width:1080px;height:${y}px;background:${TERRE}"></div><div style="position:absolute;left:0;top:${y}px;width:1080px;height:${1920 - y}px;background:${VERT}"></div>` +
    txt(0, 258, 92, rev ? m.mot : `Lequel a le plus<br>de calories${N}?`, { s: rev ? pop(t, 90, 1.3) : 1, c: rev ? OR : CREME }) +
    moitie(m.a, true, !gagneB, y - 390) + moitie(m.b, false, gagneB, y + 105) +
    (rev ? "" : `<div style="position:absolute;left:0;top:${y - 13}px;width:1080px;height:26px;background:#20291F"></div><div style="position:absolute;left:0;top:${y - 13}px;width:${1080 * reste}px;height:26px;background:${OR}"></div>` +
      `<div style="position:absolute;left:820px;top:${y - 75}px;width:150px;height:150px;border-radius:50%;background:${OR};color:#20291F;font:800 96px/146px var(--titre);text-align:center;transform:scale(${mix(1.18, 1, out((t % 30) / 10))})">${3 - Math.floor(t / 30)}</div>`) +
    txt(0, 1462, 38, `Question ${n + 1} sur 3 · recettes Calosport, par part`, { ff: "texte", poids: 600, c: CREME, lh: 1.2 })];
}
const quiz = {
  fin: 660, plans: ["liste"],
  scene(f){
    if (f < 450) return manche(MANCHES[Math.floor(f / 150)], Math.floor(f / 150), f % 150);
    if (f < 540) return [VERT, cap("52 recettes,\n*déjà *comptées.", f - 451) + phone("liste", (f - 455), 2.42, 0, { dy: (1 - out((f - 449) / 10)) * 1100 })];
    const t = f - 540;
    return [TERRE, txt(0, 280, 150, `Alors,<br>combien<br>sur 3${N}?`, { s: pop(t, 0, 1.12), lh: 1 }) + txt(0, 790, 84, "Ton score<br>en commentaire.", { c: OR, o: R0(t, 15) }) +
      txt(0, 1035, 50, `Aucun plat n'est «${N}mauvais${N}».<br>C'est juste bon à savoir.`, { ff: "texte", poids: 600, lh: 1.25, o: R0(t, 32) }) + logoFin(t - 45, 1300)];
  },
  cover: () => { const [bg, h] = manche(MANCHES[0], 0, 0); return [bg, h.replace(/<div style="position:absolute;left:0;top:1462px.*$/, "")]; },
};

// ---------- 3. La vidéo-exercice : 5 squats, 2 s pour descendre, 1 s pour monter ----------
function bonhomme(p, cx = 430, sol = 1440, k = .86){   // p : 0 debout, 1 en bas
  const L1 = 225, L2 = 225, T = 265, x0 = 0, hx = mix(6, -205, p), hy = -mix(446, 238, p);          // hanche ; cheville en (0,0)
  const d = Math.min(Math.hypot(hx, hy), L1 + L2 - .5), a = Math.acos((d * d + L1 * L1 - L2 * L2) / (2 * d * L1)), base = Math.atan2(hy, hx), kx = Math.cos(base + a) * L1, ky = Math.sin(base + a) * L1;
  const inc = mix(.03, .72, p), sx = hx + Math.sin(inc) * T, sy = hy - Math.cos(inc) * T, br = mix(1.35, .06, p), ex = sx + Math.cos(br) * 205, ey = sy + Math.sin(br) * 205;
  const tx = sx + Math.sin(inc * .55) * 118, ty = sy - Math.cos(inc * .55) * 118;
  const os = (x1, y1, x2, y2, w, c) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<g transform="translate(${cx} ${sol - 34}) scale(${k})"><ellipse cx="${mix(10, -60, p)}" cy="36" rx="${mix(170, 260, p)}" ry="17" fill="#DDD3BF"/>` +
    os(-22, 12, 88, 12, 44, "#20291F") + os(x0, 0, kx, ky, 74, "#2E4A62") + os(kx, ky, hx, hy, 88, "#2E4A62") + os(hx, hy - 10, sx, sy, 112, TERRE) + os(sx, sy, ex, ey, 52, "#C98B62") + `<circle cx="${tx}" cy="${ty}" r="70" fill="#C98B62"/><path d="M${tx - 70} ${ty - 6} A70 70 0 0 1 ${tx + 62} ${ty - 32} L${tx - 60} ${ty - 2}Z" fill="#20291F"/></g>`;
}
const REP = 90, DEB = 60;
const jauge = p => `<rect x="872" y="640" width="26" height="700" rx="13" fill="#DDD3BF"/><rect x="872" y="640" width="26" height="${Math.max(26, 700 * p)}" rx="13" fill="${OR}"/><circle cx="885" cy="${653 + 674 * p}" r="42" fill="${TERRE}"/>`;
const accrocheS = (o = 1) => txt(0, 262, 118, "Fais 5 squats<br>avec moi.", { c: ENCRE, o });
const squats = {
  fin: 690, plans: ["tempo"],
  scene(f){
    if (f < DEB){ const b = f < 1 ? 0 : .05 * Math.sin(f / 15 * Math.PI) ** 2;
      const n = f < 15 ? "" : txt(0, 522, 66, ["Pieds écartés.", "Dos droit.", "C'est parti !"][Math.floor((f - 15) / 15)] || "", { c: TERRE });
      return [CREME, svg(bonhomme(b)) + accrocheS() + n]; }
    if (f < DEB + 5 * REP){ const t = f - DEB, n = Math.floor(t / REP), u = t % REP, bas = u < 60, p = bas ? io(u / 60) : 1 - io((u - 60) / 30);
      const sec = bas ? 2 - Math.floor(u / 30) : 1;
      return [CREME, svg(jauge(p) + bonhomme(p)) + txt(0, 262, 132, bas ? "Descends" : "Remonte", { c: bas ? BLEU : VIF, s: pop(u, bas ? 0 : 60, 1.1) || 1 }) +
        txt(0, 420, 60, bas ? `en douceur… ${sec}` : "en poussant", { ff: "texte", poids: 600, c: "#555D4E" }) +
        txt(690, 250, 230, String(n + 1), { c: TERRE, w: 210, al: "right", s: pop(u, 0, 1.25) || 1, ori: "100% 50%", lh: 1 }) +
        txt(0, 1475, 40, "À ton rythme. Une douleur ? Tu t'arrêtes.", { ff: "texte", poids: 600, c: "#555D4E", w: 860 })]; }
    if (f < 555){ const s = pop(f, 510, 1.25); return [VIF, svg(bonhomme(0, 510, 1480, .9) + [...Array(26)].map((_, i) => { const t = f - 510; return `<rect x="${(i * 173) % 1040}" y="${480 + (i * 97) % 300 + t * (9 + i % 5)}" width="26" height="18" rx="4" fill="${[OR, CREME, TERRE, "#93B6D4"][i % 4]}" transform="rotate(${t * (4 + i % 6) + i * 30} ${(i * 173) % 1040} ${480 + (i * 97) % 300 + t * (9 + i % 5)})"/>`; }).join("")) + txt(0, 262, 190, "5 sur 5.", { s })]; }
    if (f < 615) return [CREME.replace("EFE9DC", "2E4A62"), cap("Ton rythme,\nsérie *par *série.", f - 556) + phone("tempo", f - 555, 2.42, 100, { dy: (1 - out((f - 554) / 10)) * 1100 })];
    const t = f - 615, o = 1 - out((f - 676) / 9);
    return [CREME, svg(bonhomme(0)) + (f < 676 ? txt(0, 262, 108, "La vidéo repart.", { c: ENCRE, s: pop(t, 0, 1.08) }) + txt(0, 384, 108, "Toi aussi ?", { c: TERRE, o: R0(t, 12) }) : accrocheS(1 - o)) +
      `<div style="opacity:${o}"><div style="position:absolute;left:540px;top:900px;transform:scale(.61);transform-origin:0 0;width:900px">${logoFin(t - 14, 0, "Gratuit. Lien en bio.", ENCRE)}</div></div>`];
  },
  cover: () => [CREME, svg(jauge(1) + bonhomme(1)) + txt(0, 270, 150, "5 squats<br>avec moi.", { c: ENCRE, lh: 1 }) + txt(0, 590, 62, "La vidéo compte pour toi.", { c: TERRE })],
};

// ---------- 4. Le match : toi contre la flemme ----------
const HERBE = "#2C6A3F";
const terrain = [...Array(8)].map((_, i) => `<rect y="${i * 240}" width="1080" height="240" fill="${i % 2 ? "#2C6A3F" : "#317546"}"/>`).join("") + `<g fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="8"><path d="M0 1080H1080"/><circle cx="540" cy="1080" r="250"/></g>`;
const BUTS = [[75, 0], [150, 0], [270, 1], [319, 1], [409, 1]];               // image du but ; 1 = toi, 0 = la flemme
function tableau(f, y = 262){
  let a = 0, b = 0, der = -99, qui = 0; BUTS.forEach(([t, m]) => { if (f >= t){ m ? a++ : b++; der = t; qui = m; } });
  const s = m => m === qui && f - der < 20 ? pop(f, der, 1.7, 12) : 1, e = f - der < 12 ? 1 - (f - der) / 12 : 0;
  const cote = (n, c) => `<div style="flex:1;font:700 44px/130px var(--texte);text-align:center;background:${c}">${n}</div>`, sc = (n, m) => `<span style="display:inline-block;width:92px;transform:scale(${s(m)});color:${m === qui && f - der < 24 ? OR : "#fff"}">${n}</span>`;
  return `<div style="position:absolute;left:60px;top:${y}px;width:900px;height:130px;display:flex;border-radius:22px;overflow:hidden;background:#14202B;box-shadow:0 12px 40px rgba(0,0,0,.35)">${cote("TOI", "#2E4A62")}<div style="width:250px;text-align:center;font:800 100px/126px var(--titre)">${sc(a, 1)}<span style="font-size:60px;vertical-align:12px">–</span>${sc(b, 0)}</div>${cote("LA FLEMME", TERRE)}</div>`
    + (e ? `<div style="position:absolute;left:0;top:0;width:1080px;height:1920px;background:#fff;opacity:${e * .35}"></div>` : "");
}
const minute = (h, f, a) => `<div style="position:absolute;left:60px;top:440px;padding:12px 26px;border-radius:14px;background:${OR};color:#20291F;font:700 46px/1.1 var(--texte);transform:scale(${pop(f, a, 1.2)});transform-origin:0 50%">${h}</div>`;
const but = (f, a, moi) => f < a || f > a + 26 ? "" : `<div style="position:absolute;left:30px;top:1130px;width:960px;text-align:center;font:800 ${moi ? 196 : 170}px/1 var(--titre);color:${moi ? OR : "#fff"};letter-spacing:-.03em;transform:rotate(-7deg) scale(${pop(f, a, 2, 8)});opacity:${1 - R0(f, a + 19, 7)};text-shadow:0 10px 0 #14202B">${moi ? "BUUUT" + N + "!" : "But encaissé."}</div>`;
const match = {
  fin: 660, plans: ["jour", "record", "serie"],
  scene(f){
    const P = svg(terrain);
    if (f < 60) return [HERBE, P + tableau(f) + txt(0, 470, 62, "Résumé du match, 18 h", { ff: "texte", poids: 700, c: OR }) + txt(0, 590, 250, "Toi", { s: mix(1, 1.03, f / 60), lh: 1 }) + txt(0, 850, 96, "contre", { lh: 1 }) + txt(0, 960, 168, "la flemme.", { s: mix(1, 1.03, f / 60), w: 1000, lh: 1 })];
    if (f < 120) return [HERBE, P + minute("18 h 02", f, 60) + txt(0, 560, 128, "Tu t'assois<br>«" + N + "deux<br>minutes" + N + "».", { o: R0(f, 59, 5) }) + but(f, 75, false) + tableau(f)];
    if (f < 195) return [HERBE, P + minute("18 h 09", f, 120) + txt(0, 560, 140, "«" + N + "Je<br>commence<br>lundi." + N + "»", { o: R0(f, 119, 5) }) + but(f, 150, false) + tableau(f)];
    if (f < 240){ const t = f - 195, l = (y, c, s, nom, a) => `<div style="position:absolute;left:60px;top:${y}px;width:900px;height:210px;border-radius:26px;background:#14202B;display:flex;align-items:center;gap:36px;padding:0 44px;transform:translateX(${(1 - out((t - a) / 8)) * 1000}px)"><svg width="90" height="90" viewBox="0 0 90 90"><path d="${s ? "M45 8 L82 52 H58 V84 H32 V52 H8Z" : "M45 82 L8 38 H32 V6 H58 V38 H82Z"}" fill="${c}"/></svg><span style="font:800 96px/1 var(--titre)">${nom}</span></div>`;
      return [HERBE, P + txt(0, 450, 104, "Changement" + N + "!", { c: OR, s: pop(f, 195, 1.2) }) + l(630, "#E0694A", 0, "Les excuses", 5) + l(870, "#7FD08F", 1, "Calosport", 14) + tableau(f)]; }
    const Y = 660, lig = (h, x, a) => minute(h, f, a) + txt(0, 540, 78, x, { o: R0(f, a - 1, 5) });
    if (f < 300) return [HERBE, P + lig("18 h 10", "Séance déjà prête.", 240) + phone("jour", f - 240, 2.42, 0, { Y, dy: (1 - out((f - 239) / 9)) * 1000 }) + but(f, 270, true) + tableau(f)];
    if (f < 390) return [HERBE, P + lig("18 h 34", "Record battu.", 300) + phone("record", f - 300, 2.42, f < 300 + TAPS.record.taps[0].f ? TAPS.record.taps[0].y - 140 : 0, { Y }) + but(f, 319, true) + tableau(f)];
    if (f < 465) return [HERBE, P + lig("19 h 05", "4e semaine d'affilée.", 390) + phone("serie", 0, 2.42 * punch0(f, 390), 0, { Y }) + but(f, 409, true) + tableau(f)];
    if (f < 540){ const t = f - 465; const c = [...Array(34)].map((_, i) => { const x = (i * 211) % 1060, y = -80 + (i * 137) % 700 + t * (13 + i % 7); return `<rect x="${x}" y="${y}" width="28" height="20" rx="4" fill="${[OR, "#fff", "#E0694A", "#93B6D4"][i % 4]}" transform="rotate(${t * (5 + i % 5) + i * 40} ${x} ${y})"/>`; }).join("");
      return [HERBE, P + svg(c) + txt(0, 520, 198, "Victoire" + N + "!", { s: pop(f, 465, 1.3), w: 1000 }) + txt(0, 790, 92, "Renversement<br>de situation.", { c: OR, o: R0(f, 478) }) + txt(0, 1040, 60, "La flemme demande la revanche.", { ff: "texte", poids: 600, o: R0(f, 495) }) + tableau(f)]; }
    const t = f - 540;
    return ["#14202B", txt(0, 280, 116, "Match retour<br>demain, 18 h.", { s: pop(t, 0, 1.1) }) + txt(0, 600, 84, "Envoie la<br>convocation à<br>ton coéquipier.", { c: OR, o: R0(t, 18) }) + logoFin(t - 38, 1180)];
  },
  cover: () => [HERBE, svg(terrain) + tableau(0) + txt(0, 480, 66, "Résumé du match, 18 h", { ff: "texte", poids: 700, c: OR }) + txt(0, 620, 280, "Toi", { lh: 1 }) + txt(0, 910, 104, "contre", { lh: 1 }) + txt(0, 1040, 168, "la flemme.", { w: 1000, lh: 1 })],
};
const REELS = { courgette: courg, quiz, squats, match };
