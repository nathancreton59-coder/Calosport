// Calosport — image de fin de séance à partager (chantier 5).
// Dessine une image 1080 × 1350 (format des réseaux sociaux) aux couleurs Calosport,
// l'affiche dans une fenêtre d'aperçu, puis la partage (Web Share API avec fichier)
// ou la télécharge si le partage n'est pas possible (ordinateur).
// Aucune donnée de poids corporel n'est mise sur l'image : seulement la séance.
// Chargé par sport.html, après sport-history.js (utilise cardioSetText, histWeight).

// Texte dans la langue choisie (i18n.js) : l'image est dessinée, elle ne passe pas par la traduction de la page
const shareT = (s, v) => (typeof t === "function" ? t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : "")));
// Couleurs fixes (style Nature, vert sapin / crème), identiques en thème clair et sombre
const SHARE_COLORS = { bg: "#2F5A3E", bg2: "#264A33", cream: "#F5F0E4", muted: "#C9D6C0", gold: "#E3B45C", card: "rgba(245,240,228,0.09)" };

let shareCardBlob = null, shareCardUrl = null, shareCardName = "calosport-seance.png";

function shareRoundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Coupe un texte trop long avec « … »
function shareFit(ctx, text, maxW){
  text = String(text || "");
  if (ctx.measureText(text).width <= maxW) return text;
  while (text.length > 1 && ctx.measureText(text + "…").width > maxW) text = text.slice(0, -1);
  return text.trim() + "…";
}

function shareLoadImage(src){
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Meilleure série d'un exercice, en texte (charge × reps, ou distance / durée pour le cardio)
function shareBestSetText(sets){
  const cardio = sets.filter(s => s.km != null || s.sec != null);
  if (cardio.length){
    const km = cardio.reduce((t, s) => t + (s.km || 0), 0);
    const sec = cardio.reduce((t, s) => t + (s.sec || 0), 0);
    return typeof cardioSetText === "function" ? cardioSetText(km || null, sec || null) : "";
  }
  const withKg = sets.filter(s => s.kg > 0 && s.reps > 0);
  if (withKg.length){
    const best = withKg.reduce((b, s) => (s.kg > b.kg || (s.kg === b.kg && s.reps > b.reps)) ? s : b);
    const kgTxt = typeof histWeight === "function" ? histWeight(best.kg) : best.kg;
    return `${kgTxt} ${weightUnitLabel()} × ${best.reps}`;
  }
  const reps = sets.filter(s => s.reps > 0);
  if (reps.length) return `${Math.max(...reps.map(s => s.reps))} reps`;
  return "";
}

// data = { name, date: Date, durationMin, exercises: [{ name, sets: [{ kg, reps, km, sec }] }], records: [noms] }
async function drawWorkoutCard(data){
  try { await document.fonts.load("700 60px Fraunces"); await document.fonts.load("600 30px 'Work Sans'"); } catch (e) {}
  const W = 1080, H = 1350, P = 80;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const C = SHARE_COLORS;

  // Fond dégradé vert sapin + grand cercle décoratif
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, C.bg); grad.addColorStop(1, C.bg2);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(245,240,228,0.05)";
  ctx.beginPath(); ctx.arc(W - 60, 120, 300, 0, Math.PI * 2); ctx.fill();

  // En-tête : logo + nom
  const logo = await shareLoadImage("calosport-icon-192.png");
  if (logo) ctx.drawImage(logo, P, 70, 76, 76);
  ctx.fillStyle = C.cream; ctx.font = "700 40px Fraunces, serif"; ctx.textBaseline = "middle";
  ctx.fillText("Calosport", P + (logo ? 96 : 0), 108);
  ctx.textBaseline = "alphabetic";

  // Titre : séance terminée + nom + date
  ctx.fillStyle = C.gold; ctx.font = "600 30px 'Work Sans', sans-serif";
  ctx.fillText(shareT("SÉANCE TERMINÉE"), P, 250);
  ctx.fillStyle = C.cream; ctx.font = "700 74px Fraunces, serif";
  ctx.fillText(shareFit(ctx, data.name || shareT("Ma séance"), W - 2 * P), P, 340);
  const dateTxt = (data.date || new Date()).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  ctx.fillStyle = C.muted; ctx.font = "500 32px 'Work Sans', sans-serif";
  ctx.fillText(dateTxt.charAt(0).toUpperCase() + dateTxt.slice(1), P, 395);

  // Chiffres clés
  const exos = (data.exercises || []).filter(e => e.sets && e.sets.length);
  const nbSets = exos.reduce((t, e) => t + e.sets.length, 0);
  const volume = exos.reduce((t, e) => t + e.sets.reduce((v, s) => v + ((s.kg > 0 && s.reps > 0) ? s.kg * s.reps : 0), 0), 0);
  const tiles = [
    [data.durationMin ? String(data.durationMin) : "—", shareT("minutes")],
    [String(nbSets), shareT(nbSets > 1 ? "séries" : "série")],
    [volume > 0 ? Math.round(kgToDisplayWeight(volume)).toLocaleString("fr-FR") : String(exos.length),
     volume > 0 ? shareT("{u} soulevés", { u: weightUnitLabel() }) : shareT(exos.length > 1 ? "exercices" : "exercice")]
  ];
  const tw = (W - 2 * P - 2 * 24) / 3;
  tiles.forEach((t, i) => {
    const x = P + i * (tw + 24), y = 450;
    shareRoundRect(ctx, x, y, tw, 170, 32); ctx.fillStyle = C.card; ctx.fill();
    ctx.fillStyle = C.cream; ctx.font = "700 62px Fraunces, serif";
    ctx.fillText(shareFit(ctx, t[0], tw - 50), x + 28, y + 92);
    ctx.fillStyle = C.muted; ctx.font = "500 26px 'Work Sans', sans-serif";
    ctx.fillText(shareFit(ctx, t[1], tw - 50), x + 28, y + 138);
  });

  // Exercices (6 au plus) avec la meilleure série
  const records = new Set(data.records || []);
  let y = 690;
  ctx.fillStyle = C.gold; ctx.font = "600 28px 'Work Sans', sans-serif";
  ctx.fillText(exos.length ? shareT("AU PROGRAMME") : "", P, y);
  y += 30;
  // Nombre de lignes qui tiennent avant le bandeau des records (ou le pied de page)
  const ROW = 76, STEP = 88, bottom = records.size ? 1140 : 1250;
  let maxRows = Math.max(1, Math.floor((bottom - y + (STEP - ROW)) / STEP));
  if (exos.length > maxRows) maxRows = Math.max(1, Math.floor((bottom - 44 - y + (STEP - ROW)) / STEP)); // place pour « + N autres »
  const shown = exos.slice(0, maxRows);
  shown.forEach(e => {
    shareRoundRect(ctx, P, y, W - 2 * P, ROW, 22); ctx.fillStyle = C.card; ctx.fill();
    const best = shareBestSetText(e.sets);
    ctx.font = "600 30px 'Work Sans', sans-serif";
    const bestW = best ? ctx.measureText(best).width : 0;
    ctx.fillStyle = C.cream; ctx.font = "600 32px 'Work Sans', sans-serif";
    const prefix = records.has(e.name) ? "🏆 " : "";
    ctx.fillText(shareFit(ctx, prefix + (window.nameEn ? nameEn(e.name) : e.name), W - 2 * P - 60 - bestW - 30), P + 30, y + 49);
    if (best){
      ctx.fillStyle = C.muted; ctx.font = "600 30px 'Work Sans', sans-serif"; ctx.textAlign = "right";
      ctx.fillText(best, W - P - 30, y + 49); ctx.textAlign = "left";
    }
    y += STEP;
  });
  if (exos.length > shown.length){
    ctx.fillStyle = C.muted; ctx.font = "500 28px 'Work Sans', sans-serif";
    ctx.fillText(shareT(exos.length - shown.length > 1 ? "+ {n} autres exercices" : "+ {n} autre exercice", { n: exos.length - shown.length }), P + 30, y + 26);
  }

  // Records battus
  if (records.size){
    shareRoundRect(ctx, P, 1160, W - 2 * P, 74, 37); ctx.fillStyle = C.gold; ctx.fill();
    ctx.fillStyle = C.bg2; ctx.font = "700 32px 'Work Sans', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("🏆 " + shareT(records.size > 1 ? "{n} records battus aujourd'hui" : "{n} record battu aujourd'hui", { n: records.size }), W / 2, 1208);
    ctx.textAlign = "left";
  }

  ctx.fillStyle = C.muted; ctx.font = "500 26px 'Work Sans', sans-serif"; ctx.textAlign = "center";
  ctx.fillText(shareT("Suivi calories & sport — Calosport"), W / 2, 1300);
  ctx.textAlign = "left";
  return canvas;
}

// Crée la fenêtre d'aperçu (une seule fois)
function shareCardOverlay(){
  let ov = document.getElementById("share-card-overlay");
  if (ov) return ov;
  ov = document.createElement("div");
  ov.className = "modal-overlay share-card-overlay";
  ov.id = "share-card-overlay";
  ov.innerHTML = `
    <div class="modal-sheet share-card-sheet" role="dialog" aria-modal="true" aria-labelledby="share-card-title">
      <div class="modal-title" id="share-card-title">Partager ma séance</div>
      <div class="share-card-preview" id="share-card-preview"><span>Préparation de l'image…</span></div>
      <div class="share-card-hint">Ton poids n'apparaît pas sur l'image.</div>
      <div class="modal-actions">
        <button type="button" class="modal-btn cancel" onclick="closeShareCard()">Fermer</button>
        <button type="button" class="modal-btn save" id="share-card-go" onclick="sendShareCard()" disabled>📤 Partager</button>
      </div>
    </div>`;
  ov.addEventListener("click", e => { if (e.target === ov) closeShareCard(); });
  document.body.appendChild(ov);
  return ov;
}

async function openShareCard(data){
  const ov = shareCardOverlay();
  const preview = document.getElementById("share-card-preview");
  const btn = document.getElementById("share-card-go");
  preview.innerHTML = "<span>Préparation de l'image…</span>";
  btn.disabled = true;
  ov.classList.add("open");
  try {
    const canvas = await drawWorkoutCard(data);
    const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("toBlob");
    if (shareCardUrl) URL.revokeObjectURL(shareCardUrl);
    shareCardBlob = blob;
    shareCardUrl = URL.createObjectURL(blob);
    const d = data.date || new Date();
    shareCardName = `calosport-seance-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.png`;
    preview.innerHTML = `<img src="${shareCardUrl}" alt="Image de la séance à partager">`;
    const canFile = navigator.canShare && navigator.canShare({ files: [new File([blob], shareCardName, { type: "image/png" })] });
    btn.textContent = canFile ? "📤 Partager" : "⬇️ Télécharger";
    btn.disabled = false;
  } catch (e) {
    preview.innerHTML = "<span>Impossible de créer l'image sur cet appareil.</span>";
  }
}

async function sendShareCard(){
  if (!shareCardBlob) return;
  const file = new File([shareCardBlob], shareCardName, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })){
    try { await navigator.share({ files: [file], title: shareT("Ma séance Calosport") }); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  // Pas de partage natif : téléchargement de l'image
  const a = document.createElement("a");
  a.href = shareCardUrl;
  a.download = shareCardName;
  document.body.appendChild(a); a.click(); a.remove();
}

function closeShareCard(){
  const ov = document.getElementById("share-card-overlay");
  if (ov) ov.classList.remove("open");
}

// Depuis l'écran de fin de séance en direct
function shareLiveWorkout(){
  if (typeof live === "undefined" || !live) return;
  const durInput = document.getElementById("summary-duration");
  const exercises = live.exercises.map(e => ({
    name: e.name,
    sets: e.loggedSets.filter(s => s.completed && !s.isWarmup)
      .map(s => ({ kg: s.weight_kg, reps: s.reps, km: s.distance_km ?? null, sec: s.duration_sec ?? null }))
  }));
  const records = Object.keys(live.recordsBroken || {});
  openShareCard({
    name: live.workout.name, date: new Date(),
    durationMin: durInput ? (parseInt(durInput.value) || null) : null,
    exercises, records
  });
}

// Depuis le détail d'une séance terminée (données préparées par viewWorkoutDetail)
let shareDetailData = null;
function shareDetailWorkout(){
  if (shareDetailData) openShareCard(shareDetailData);
}
