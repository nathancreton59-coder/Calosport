// Graphiques de Calosport, sans librairie : courbes douces et barres, avec repères de valeurs et lecture au doigt.
// lineChartSvg(points, color, bands, opts) et barChartSvg(points, color, goal, opts) rendent du HTML à poser dans la page.
//   points : [{ label, value, at }] — at (date ISO) facultatif : la distance entre deux points suit alors le temps écoulé.
//   bands  : [[début, fin], …] en positions sur les points (0 → n-1), voir cycleBands() de cycle.js
//   opts   : { unit, goal, digits, height, whole } — whole : nombres entiers (personnes), jamais de repère à 0,5
// Le dessin se fait à la taille réelle de la page (texte lisible sur téléphone) et se refait si elle change,
// y compris quand un graphique caché (onglet, volet) devient visible.
(function(){
  const DATA = new Map(); let n = 0;
  const T = (s, v) => window.t ? window.t(s, v) : s;
  const f1 = x => x.toFixed(1);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Courbe douce qui ne dépasse jamais les vraies valeurs (interpolation cubique monotone)
  window.smoothPath = function(pts){
    const m = pts.length;
    if (!m) return "";
    let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
    if (m < 3) return pts.slice(1).reduce((s, p) => s + ` L${f1(p[0])},${f1(p[1])}`, d);
    const dx = [], sl = [], tg = [];
    for (let i = 0; i < m - 1; i++){ dx[i] = Math.max(pts[i + 1][0] - pts[i][0], 0.01); sl[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    tg[0] = sl[0]; tg[m - 1] = sl[m - 2];
    for (let i = 1; i < m - 1; i++) tg[i] = sl[i - 1] * sl[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / sl[i - 1] + (dx[i] + 2 * dx[i - 1]) / sl[i]);
    for (let i = 0; i < m - 1; i++){
      const h = dx[i] / 3;
      d += ` C${f1(pts[i][0] + h)},${f1(pts[i][1] + tg[i] * h)} ${f1(pts[i + 1][0] - h)},${f1(pts[i + 1][1] - tg[i + 1] * h)} ${f1(pts[i + 1][0])},${f1(pts[i + 1][1])}`;
    }
    return d;
  };

  function niceStep(span, count){
    const raw = span / count, p = Math.pow(10, Math.floor(Math.log10(raw)));
    return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw - 1e-9);
  }
  const num = (v, digits) => v.toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: digits });

  function html(kind, points, color, opts){
    if (!points.length) return `<div class="chart-empty">${esc(T("Pas encore de données."))}</div>`;
    const id = "c" + (++n);
    DATA.set(id, Object.assign({ kind, points, color, bands: [], digits: 1, height: 230, unit: "" }, opts));
    return `<cal-chart data-c="${id}" translate="no"></cal-chart>`;
  }
  window.lineChartSvg = (points, color, bands, opts) => html("line", points, color, { bands: bands || [], ...opts });
  window.barChartSvg = (points, color, goal, opts) => html("bar", points, color, { goal, ...opts });

  function build(c, W){
    const P = c.points, H = c.height, m = P.length, bar = c.kind === "bar";
    const val = P.map(p => p.value);
    let lo = Math.min(...val), hi = Math.max(...val);
    const span = hi - lo || Math.max(Math.abs(hi) * 0.04, 1);
    let goal = c.goal > 0 ? c.goal : null;
    if (bar){ lo = 0; hi = Math.max(hi, goal || 0) || 1; }
    else {
      // L'objectif n'est tracé que s'il est assez proche : sinon il écraserait la courbe
      if (goal && (goal > hi + span * 0.6 || goal < lo - span * 0.6)) goal = null;
      if (goal){ lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
      if (hi === lo){ lo -= span / 2; hi += span / 2; }
    }
    const step = Math.max(niceStep(hi - lo, 3), c.whole ? 1 : 0), y0 = bar ? 0 : Math.floor(lo / step + 1e-9) * step, y1 = Math.ceil(hi / step - 1e-9) * step;
    const ticks = []; for (let v = y0; v <= y1 + step / 1e6; v += step) ticks.push(Math.abs(v) < step / 1e6 ? 0 : v);
    const tickTxt = ticks.map(v => num(v, step % 1 ? 2 : 0));
    const L = Math.max(...tickTxt.map(s => s.length)) * 7 + 10, R = 14, top = 34, base = H - 28;
    const y = v => base - (v - y0) / (y1 - y0) * (base - top);
    const time = !bar && P.every(p => p.at) ? P.map(p => new Date(p.at).getTime()) : null, total = time ? time[m - 1] - time[0] : 0;
    const slot = (W - L - R) / m;
    const x = i => bar ? L + slot * (i + 0.5) : m === 1 ? (L + W - R) / 2 : L + 6 + (total > 0 ? (time[i] - time[0]) / total : i / (m - 1)) * (W - L - R - 6);
    const pts = P.map((p, i) => [x(i), y(p.value)]);
    const muted = window.themeColor("text-muted"), line = window.themeColor("line"), surface = window.themeColor("surface");
    const gid = "g" + c.id;

    const grid = ticks.map((v, i) => `<line x1="${L}" x2="${W - R}" y1="${f1(y(v))}" y2="${f1(y(v))}" stroke="${line}" stroke-width="1"${i ? ' stroke-dasharray="2 5" stroke-linecap="round"' : ""}/>
      <text x="${L - 8}" y="${f1(y(v) + 4)}" text-anchor="end">${tickTxt[i]}</text>`).join("");

    // Dates : autant que la largeur le permet, la première et la dernière toujours
    const longest = Math.max(...P.map(p => String(p.label).length)), many = Math.max(2, Math.min(m, 5, Math.floor((W - L) / (longest * 7 + 26))));
    const picks = m === 1 ? [0] : [...new Set(Array.from({ length: many }, (_, k) => {
      if (!total) return Math.round(k * (m - 1) / (many - 1));
      const at = time[0] + total * k / (many - 1); // le point le plus proche de cette date
      return time.reduce((b, t0, i) => Math.abs(t0 - at) < Math.abs(time[b] - at) ? i : b, 0);
    }))];
    const min = longest * 7 + 8; let lastX = -1e9; const endX = x(m - 1);
    const dates = picks.filter(i => { const px = x(i); if (i !== m - 1 && (px - lastX < min || (i && endX - px < min * 1.3))) return false; lastX = px; return true; })
      .map(i => { const px = x(i), half = String(P[i].label).length * 3.6, a = px - half < 0 ? "start" : px + half > W ? "end" : "middle";
        return `<text x="${f1(a === "start" ? Math.max(px - 8, 2) : a === "end" ? W - 2 : px)}" y="${H - 8}" text-anchor="${a}">${esc(P[i].label)}</text>`; }).join("");

    const pos = b => { const i = Math.max(0, Math.min(m - 1, Math.floor(b))), j = Math.min(m - 1, i + 1); return x(i) + (x(j) - x(i)) * Math.min(1, Math.max(0, b - i)); };
    const bands = c.bands.map(([a, b]) => { const w = Math.max(pos(b) - pos(a), 6), bx = Math.max(L, Math.min(pos(a), W - R - w));
      return `<rect class="cy-band" x="${f1(bx)}" y="${top - 8}" width="${f1(w)}" height="${base - top + 8}" rx="6" fill="${window.themeColor("grape")}" fill-opacity="0.3"/>`; }).join("");

    let shape;
    if (bar){
      const bw = Math.max(2, Math.min(slot * 0.68, 34));
      shape = pts.map((p, i) => { const h = P[i].value > 0 ? Math.max(base - p[1], 2) : 0, r = Math.min(bw / 2, 7, h);
        return h ? `<path class="cc-bar" data-i="${i}" fill="url(#${gid})" d="M${f1(p[0] - bw / 2)},${base} v${f1(-(h - r))} q0,${f1(-r)} ${f1(r)},${f1(-r)} h${f1(bw - 2 * r)} q${f1(r)},0 ${f1(r)},${f1(r)} v${f1(h - r)} z"/>` : ""; }).join("");
    } else {
      const d = window.smoothPath(pts);
      shape = (m > 1 ? `<path d="${d} L${f1(pts[m - 1][0])},${base} L${f1(pts[0][0])},${base} Z" fill="url(#${gid})"/>
        <path class="cc-line" d="${d}" fill="none" stroke="${c.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : "") +
        (m <= 16 ? pts.slice(0, -1).map(p => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="3.5" fill="${surface}" stroke="${c.color}" stroke-width="2"/>`).join("") : "");
    }
    const goalLine = goal ? `<line class="cc-goal" x1="${L}" x2="${W - R}" y1="${f1(y(goal))}" y2="${f1(y(goal))}" stroke="${window.themeColor(bar ? "lime" : "gold")}" stroke-width="2" stroke-dasharray="7 6" stroke-linecap="round"/>
      <text x="${L + 2}" y="${f1(y(goal) - 7)}" stroke="${surface}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${esc(T("Objectif"))}</text>` : "";
    return { pts, base, top, W, L, R, bar, svg: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T("Graphique : {n} valeurs, de {a} à {b}", { n: m, a: read(c, 0), b: read(c, m - 1) }))}">
      <defs><linearGradient id="${gid}" x1="0" y1="${bar ? 0 : top}" x2="0" y2="${bar ? H : base}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${c.color}" stop-opacity="${bar ? 1 : 0.34}"/><stop offset="1" stop-color="${c.color}" stop-opacity="${bar ? 0.6 : 0.02}"/></linearGradient></defs>
      ${bands}${grid}${shape}${goalLine}${dates}<g class="cc-cur"></g></svg>` };
  }
  const read = (c, i) => num(c.points[i].value, c.digits) + (c.unit ? " " + c.unit : "");

  // Étiquette sur le point choisi (au départ : le dernier)
  function mark(el, i){
    const c = el._c, g = el._g, box = el.querySelector(".cc-cur");
    if (!g || !box) return;
    el._i = i;
    if (g.bar && !el._touched){ box.innerHTML = ""; return; } // au repos, rien ne cache les barres
    const [px, py] = g.pts[i], txt = i === c.points.length - 1 && !el._touched ? read(c, i) : `${read(c, i)} · ${c.points[i].label}`;
    const w = txt.length * 7.2 + 20, bx = Math.max(2, Math.min(px - w / 2, g.W - w - 2)), by = Math.max(2, py - 40);
    box.innerHTML = (el._touched && !g.bar ? `<line x1="${f1(px)}" x2="${f1(px)}" y1="${f1(by + 26)}" y2="${g.base}" stroke="${c.color}" stroke-width="1.5" stroke-opacity=".5"/>` : "") +
      (g.bar ? "" : `<circle cx="${f1(px)}" cy="${f1(py)}" r="10" fill="${c.color}" fill-opacity=".2"/><circle cx="${f1(px)}" cy="${f1(py)}" r="5.5" fill="${c.color}" stroke="${window.themeColor("surface")}" stroke-width="2"/>`) +
      `<rect x="${f1(bx)}" y="${f1(by)}" width="${f1(w)}" height="26" rx="13" fill="${c.color}"/><text class="cc-val" x="${f1(bx + w / 2)}" y="${f1(by + 17.5)}" text-anchor="middle" fill="${window.themeColor("on-accent")}">${esc(txt)}</text>`;
    el.querySelectorAll(".cc-bar").forEach(b => { b.style.opacity = !el._touched || +b.dataset.i === i ? 1 : 0.45; });
  }

  const ro = new ResizeObserver(list => list.forEach(e => e.target.draw()));
  customElements.define("cal-chart", class extends HTMLElement {
    connectedCallback(){
      this._c = DATA.get(this.dataset.c);
      if (!this._c) return;
      this._c.id = this.dataset.c;
      if (!this._on){
        this._on = true; this.tabIndex = 0;
        const at = e => {
          if (!this._g) return;
          const r = this.firstElementChild.getBoundingClientRect(), px = (e.clientX - r.left) * this._g.W / r.width;
          this._touched = true;
          mark(this, this._g.pts.reduce((b, p, i) => Math.abs(p[0] - px) < Math.abs(this._g.pts[b][0] - px) ? i : b, 0));
        };
        this.addEventListener("pointerdown", at);
        this.addEventListener("pointermove", at);
        this.addEventListener("keydown", e => {
          if (!["ArrowLeft", "ArrowRight"].includes(e.key) || !this._g) return;
          e.preventDefault(); this._touched = true;
          mark(this, Math.max(0, Math.min(this._g.pts.length - 1, this._i + (e.key === "ArrowLeft" ? -1 : 1))));
        });
      }
      ro.observe(this); this.draw();
    }
    disconnectedCallback(){ ro.unobserve(this); if (this._c) setTimeout(() => { if (!this.isConnected) DATA.delete(this.dataset.c); }, 0); }
    draw(){
      const W = Math.round(this.clientWidth);
      if (!this._c || !W || W === this._w) return;
      this._w = W; this._g = build(this._c, W); this.innerHTML = this._g.svg;
      mark(this, this._i == null ? this._c.points.length - 1 : this._i);
    }
  });

  const css = document.createElement("style");
  css.textContent = `cal-chart{ display:block; width:100%; touch-action:pan-y; cursor:crosshair; border-radius:12px; -webkit-user-select:none; user-select:none; }
    cal-chart:focus-visible{ outline:2px solid var(--lime); outline-offset:4px; } cal-chart svg{ display:block; width:100%; height:auto; overflow:visible; }
    cal-chart text{ font:500 12px 'Work Sans', sans-serif; fill: var(--text-muted); } cal-chart .cc-val{ font-weight:700; font-size:13px; fill: var(--on-accent); }`;
  document.head.appendChild(css);
})();
