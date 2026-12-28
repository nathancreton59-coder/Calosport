// Dessins des fiches « Comment faire ? » : silhouettes faites pour Calosport, vues de côté, départ puis arrivée.
// Lu au premier appui avec exercise-guide-data.js. Sans ce fichier, les fiches s'affichent sans dessin.
//
// Une position = points du corps (x vers la droite, y vers le bas, sol à y = 110) : t tête, e épaule, h hanche, m main,
//   p cheville. Coude et genou sont calculés pour garder des membres de même longueur : cs / gs = côté du pli (1 ou -1) ;
//   c / g = point imposé (bras vu en raccourci). p2, g2 : autre jambe si elle est différente. pi : angle du pied (degrés).
// obj : matériel derrière ou devant le corps ; f : flèche du mouvement [x1, y1, x2, y2].
// Couleurs : classes .eg-d-* de sport.css (suivent le thème).
(function(){
  const UPPER_ARM = 17, FOREARM = 16, THIGH = 25, SHIN = 25;
  // Pli entre a et b, à la distance l1 de a et l2 de b
  function joint(a, b, l1, l2, side){
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01) || 0.01;
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side;
    return [a[0] + (dx * along - dy * off) / d, a[1] + (dy * along + dx * off) / d];
  }
  const path = (pts) => "M" + pts.map(p => p.map(n => Math.round(n * 10) / 10).join(" ")).join("L");
  const line = (cls, ...pts) => `<path class="${cls}" d="${path(pts)}"/>`;
  function leg(h, p, g, side, angle, far){
    const knee = g || joint(h, p, THIGH, SHIN, side), a = (angle || 0) * Math.PI / 180;
    const toe = [p[0] + 9 * Math.cos(a), p[1] + 1.5 + 9 * Math.sin(a)];
    return line("eg-d-leg" + (far ? " far" : ""), h, knee, p) + line("eg-d-foot" + (far ? " far" : ""), [p[0] - 1, p[1] + 1.5], toe);
  }
  const OBJ = {
    disque: ([x, y, r]) => `<circle class="eg-d-plate" cx="${x}" cy="${y}" r="${r}"/><circle class="eg-d-bar" cx="${x}" cy="${y}" r="2.6"/>`,
    haltere: ([x, y]) => `<circle class="eg-d-bar" cx="${x}" cy="${y}" r="7"/>`,
    banc: ([x1, x2, y]) => `<path class="eg-d-bench" d="M${x1} ${y}H${x2}"/><path class="eg-d-post" d="M${x1 + 8} ${y}V109M${x2 - 8} ${y}V109"/>`,
  };
  function pose(o){
    const elbow = o.c || joint(o.e, o.m, UPPER_ARM, FOREARM, o.cs || 1);
    const objs = (o.obj || []).map(([k, ...v]) => OBJ[k](v)).join("");
    let arrow = "";
    if (o.f){
      const [x1, y1, x2, y2] = o.f, a = Math.atan2(y2 - y1, x2 - x1), tip = (d) => [x2 - 6 * Math.cos(a + d), y2 - 6 * Math.sin(a + d)];
      arrow = line("eg-d-arrow", [x1, y1], [x2, y2]) + line("eg-d-arrow", tip(0.6), [x2, y2], tip(-0.6));
    }
    return line("eg-d-ground", [o.vb[0] + 3, 111.5], [o.vb[0] + o.vb[2] - 3, 111.5])
      + (o.p2 ? leg(o.h, o.p2, o.g2, o.gs2 || o.gs || -1, o.pi2, true) : "")
      + objs
      + leg(o.h, o.p, o.g, o.gs || -1, o.pi, false)
      + line("eg-d-torso", o.e, o.h) + `<circle class="eg-d-head" cx="${o.t[0]}" cy="${o.t[1]}" r="7"/>`
      + line("eg-d-arm", o.e, elbow, o.m) + arrow;
  }
  const STAND = { t: [57, 7], e: [55, 22], h: [55, 56.2], p: [55, 106] };
  // vb = cadre [x, y, largeur, hauteur], le même pour les deux positions
  const DRAW = {
    "Squat": { vb: [8, -8, 92, 124], a: { ...STAND, m: [59, 23], c: [49, 37], obj: [["disque", 52, 19, 13]] },
      b: { t: [66, 40], e: [58, 53], h: [31, 81], p: [55, 106], m: [61, 51], c: [52, 67], obj: [["disque", 54, 50, 13]], f: [88, 40, 88, 66] } },
    "Développé militaire": { vb: [16, -30, 80, 146], a: { ...STAND, m: [64, 21], c: [62, 36], obj: [["disque", 65, 20, 9]] },
      b: { ...STAND, m: [57, -11], obj: [["disque", 57, -13, 9]], f: [82, 18, 82, -8] } },
    "Soulevé de terre": { vb: [2, -6, 98, 122], a: { t: [71, 50], e: [62, 62.1], h: [30, 77], p: [52, 106], m: [60, 95], obj: [["disque", 60, 95, 15]] },
      b: { ...STAND, m: [60, 54.5], obj: [["disque", 61, 55, 15]], f: [90, 86, 90, 58] } },
    "Curl biceps haltères": { vb: [20, -8, 72, 124], a: { ...STAND, m: [58, 54.8], obj: [["haltere", 59, 57]] },
      b: { ...STAND, c: [56, 39], m: [69, 30], obj: [["haltere", 70, 28]], f: [80, 54, 80, 34] } },
    "Fentes": { vb: [8, -8, 92, 124], a: { ...STAND, m: [48, 52] },
      b: { t: [57, 28], e: [55, 43], h: [55, 78], p: [80, 106], g: [80, 81], m: [48, 73], p2: [24, 99], g2: [48, 102], pi2: 55, f: [82, 38, 82, 62] } },
    "Développé couché": { vb: [8, 18, 106, 98], a: { t: [21, 72], e: [36, 74], h: [71, 74], p: [94, 106], gs: -1, m: [38, 41], obj: [["banc", 14, 78, 84], ["disque", 38, 40, 12]] },
      b: { t: [21, 72], e: [36, 74], h: [71, 74], p: [94, 106], gs: -1, c: [47, 80], m: [47, 64], obj: [["banc", 14, 78, 84], ["disque", 47, 62, 12]], f: [68, 36, 68, 56] } },
    "Pompes": { vb: [-6, 46, 122, 70], a: { t: [96, 67], e: [84, 74], h: [49.8, 85.3], p: [2.6, 100.8], g: [26.2, 93], pi: 70, m: [82, 107] },
      b: { t: [101, 92], e: [88, 97], h: [52, 99.1], p: [2.3, 101.8], g: [27.2, 100.5], pi: 70, c: [73, 92.5], m: [81, 107], f: [108, 58, 108, 76] } },
    "Pont fessier": { vb: [2, 60, 106, 56], a: { t: [15, 102], e: [29, 104], h: [64, 104], p: [86, 106], c: [45, 106], m: [61, 107] },
      b: { t: [15, 102], e: [29, 104], h: [62, 91], p: [86, 106], c: [45, 106], m: [61, 107], f: [62, 80, 62, 66] } },
  };
  // Deux dessins (départ, arrivée) ou rien si l'exercice n'en a pas
  window.EXO_DRAWINGS = Object.keys(DRAW);
  window.exoDrawing = function(name){
    const d = Object.hasOwn(DRAW, name) ? DRAW[name] : null;
    if (!d) return null;
    return ["a", "b"].map(k => `<svg class="eg-svg" viewBox="${d.vb.join(" ")}" aria-hidden="true" focusable="false">${pose({ ...d[k], vb: d.vb })}</svg>`);
  };
})();
