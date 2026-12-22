// QR code du code ami (chantier 76), chargé par social.html : fabriqué ici, sans service extérieur, donc aussi hors ligne.
// Générateur écrit pour Calosport d'après la norme ISO/IEC 18004 : texte en octets, correction d'erreurs M, versions 1 à 10.
(function(){
  // Par version (1 à 10) : octets au total, octets de correction par bloc, nombre de blocs, centres des mires d'alignement
  const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
  const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const MASKS = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
  ];

  // Multiplication dans GF(256), polynôme 0x11D
  function mul(a, b){
    let r = 0;
    for (let i = 7; i >= 0; i--){ r = (r << 1) ^ ((r >> 7) * 0x11D); r ^= ((b >> i) & 1) * a; }
    return r;
  }
  function divisor(degree){
    const d = new Array(degree).fill(0); d[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++){
      for (let j = 0; j < degree; j++) d[j] = mul(d[j], root) ^ (j + 1 < degree ? d[j + 1] : 0);
      root = mul(root, 2);
    }
    return d;
  }
  function correction(data, div){
    const r = div.map(() => 0);
    for (const b of data){ const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }

  // Octets à dessiner : données, remplissage, correction, blocs entrelacés
  function codewords(bytes, version){
    const v = version - 1, dataLen = TOTAL[v] - ECC[v] * BLOCKS[v], bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    put(4, 4); put(bytes.length, version < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, dataLen * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let pad = 0xEC; data.length < dataLen; pad ^= 0xEC ^ 0x11) data.push(pad);
    const n = BLOCKS[v], short = Math.floor(dataLen / n), long = dataLen % n, div = divisor(ECC[v]), blocks = [];
    for (let i = 0, k = 0; i < n; i++){
      const len = short + (i >= n - long ? 1 : 0), d = data.slice(k, k + len); k += len;
      blocks.push({ d, e: correction(d, div) });
    }
    const out = [];
    for (let i = 0; i <= short; i++) blocks.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ECC[v]; i++) blocks.forEach(b => out.push(b.e[i]));
    return out;
  }

  // Note d'un masque (la plus basse gagne) : longues suites, carrés 2 × 2, fausses mires, équilibre noir / blanc
  function penalty(m){
    const n = m.length; let p = 0, dark = 0;
    const lines = m.map(r => r.map(Number).join("")).concat(m.map((_, x) => m.map(r => +r[x]).join("")));
    for (const l of lines){
      for (const run of l.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
      for (const pat of ["10111010000", "00001011101"]) for (let i = l.indexOf(pat); i >= 0; i = l.indexOf(pat, i + 1)) p += 40;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++){
      if (m[y][x]) dark++;
      if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
    }
    return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }

  // Texte → tableau de lignes de true (noir) / false (blanc), sans la marge
  window.qrMatrix = function(text){
    const bytes = [...new TextEncoder().encode(text)];
    let version = 1;
    while (version <= 10 && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > (TOTAL[version - 1] - ECC[version - 1] * BLOCKS[version - 1]) * 8) version++;
    if (version > 10) throw new Error("Texte trop long pour le QR code");
    const n = version * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(false)), fixed = m.map(r => r.slice());
    const set = (x, y, on) => { m[y][x] = !!on; fixed[y][x] = true; };

    for (let i = 0; i < n; i++){ set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++){
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
      }
    const al = ALIGN[version - 1], last = al.length - 1;
    al.forEach((cy, i) => al.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;   // place des trois grandes mires
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const format = mask => {
      let rem = mask;   // niveau M = 00
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
      const f = ((mask << 10) | rem) ^ 0x5412, bit = i => (f >> i) & 1;
      for (let i = 0; i < 15; i++){
        if (i < 6) set(8, i, bit(i)); else if (i < 8) set(8, i + 1, bit(i)); else if (i === 8) set(7, 8, bit(i)); else set(14 - i, 8, bit(i));
        if (i < 8) set(n - 1 - i, 8, bit(i)); else set(8, n - 15 + i, bit(i));
      }
      set(8, n - 8, true);
    };
    format(0);
    if (version >= 7){
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1F25);
      const f = (version << 12) | rem;
      for (let i = 0; i < 18; i++){ const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, (f >> i) & 1); set(b, a, (f >> i) & 1); }
    }

    // Données en zigzag, par colonnes de deux, depuis le bas à droite
    const cw = codewords(bytes, version);
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2){
      if (right === 6) right = 5;
      for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++){
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - v : v;
        if (!fixed[y][x] && i < cw.length * 8){ m[y][x] = !!((cw[i >> 3] >> (7 - (i & 7))) & 1); i++; }
      }
    }

    const apply = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; };
    let best = 0, low = Infinity;
    for (let k = 0; k < 8; k++){ apply(k); format(k); const p = penalty(m); if (p < low){ low = p; best = k; } apply(k); }
    apply(best); format(best);
    return m;
  };

  // Toujours noir sur blanc, avec la marge blanche de 4 carrés demandée par la norme, quel que soit le thème
  window.qrDraw = function(canvas, text){
    const m = qrMatrix(text), size = m.length + 8, px = 14;
    canvas.width = canvas.height = size * px;
    const g = canvas.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "#000000";
    m.forEach((row, y) => row.forEach((on, x) => { if (on) g.fillRect((x + 4) * px, (y + 4) * px, px, px); }));
  };

  // ---------- fenêtre « Mon QR code » ----------
  window.friendQrLink = code => new URL("social.html", location.href).href + "#ami=" + code;

  let dlg = null;
  // Redessine si la fenêtre est ouverte (code relu ou changé entre-temps)
  window.friendQrRefresh = function(code){
    if (!dlg || !dlg.open) return;
    qrDraw(dlg.querySelector("canvas"), friendQrLink(code));
    dlg.querySelector(".qr-code").textContent = code;
  };
  window.openFriendQr = function(){
    const code = friendCodeNormalize(friendCode);
    if (!code) return;
    if (!dlg){
      dlg = document.createElement("dialog");
      dlg.className = "qr-dialog";
      dlg.setAttribute("aria-labelledby", "qr-title");
      dlg.innerHTML = `
        <h2 id="qr-title">Mon QR code</h2>
        <canvas role="img" aria-label="QR code de mon code ami"></canvas>
        <div class="qr-code" translate="no"></div>
        <p>L'autre personne le scanne avec l'appareil photo de son téléphone, puis appuie sur « Ajouter ». Toi, tu acceptes sa demande.</p>
        <button type="button" class="search-btn">Fermer</button>`;
      dlg.querySelector("button").addEventListener("click", () => dlg.close());
      dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });   // toucher à côté
      document.body.appendChild(dlg);
    }
    if (!dlg.open) dlg.showModal();
    friendQrRefresh(code);
  };

  // ---------- lien reçu (friend-link.js) ----------
  let ready = false;
  // Montre la personne ; c'est toujours à l'utilisateur d'appuyer sur « Ajouter »
  window.friendLinkOpen = async function(start){
    if (start) ready = true;
    if (!ready) return;
    const bad = friendLinkInvalid(), code = friendLinkPending();
    if (!bad && !code) return;
    if (dlg && dlg.open) dlg.close();
    switchSocialTab("amis");
    const input = document.getElementById("search-input"), results = document.getElementById("search-results");
    input.value = bad ? "" : code;
    if (bad) results.innerHTML = `<div class="search-msg">Ce lien d'ami n'est pas valable. Demande à la personne de te redonner son code.</div>`;
    else {
      results.innerHTML = `<div class="search-msg">Recherche…</div>`;
      if (!await searchUsers() && !/Trop de recherches/.test(results.textContent))
        results.innerHTML = `<div class="search-msg">Pas de réseau. Le code est gardé : appuie sur « Rechercher » quand le réseau revient.</div>`;
    }
    input.scrollIntoView({ block: "center" });
  };
})();
