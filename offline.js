// Calosport — mode hors ligne (chantier 9).
//
// Chargé AVANT config.js : config.js passe offlineFetch à Supabase (global.fetch) puis appelle offlineInstall(client).
//
// 1. Lectures (GET/HEAD vers /rest/v1/) : « réseau d'abord ». Chaque réponse est copiée dans IndexedDB
//    (base « calosport-offline », sur l'appareil seulement) ; sans réseau, on renvoie la dernière copie.
// 2. Écritures (POST/PATCH/DELETE) sur les tables de séance et de repas (QUEUE_TABLES) : sans réseau, la demande
//    est rangée dans une file d'attente et une réponse « réussie » est rendue tout de suite à la page.
//    Chaque nouvelle ligne reçoit son identifiant (uuid) AVANT l'envoi : renvoyée deux fois, elle n'est créée
//    qu'une fois (Prefer: resolution=ignore-duplicates). Pas de doublon même si le réseau coupe au mauvais moment.
// 3. Au retour du réseau (événement « online », chargement de page, toutes les 30 s), la file est envoyée dans l'ordre.
// 4. Session expirée hors ligne : on garde la session enregistrée (pas de renvoi vers la connexion) ; elle est
//    renouvelée au retour du réseau. Si le serveur la refuse vraiment (fermée depuis un autre appareil, chantier 83),
//    les copies locales sont effacées et on revient à la connexion ; les saisies pas encore envoyées restent en file.
// 5. Déconnexion (offlineClearAll) : file et copies effacées. Autre compte sur le même appareil : idem.
// 6. Annuler une suppression (undo.js, chantier 52) : une suppression peut être retenue quelques secondes dans la file
//    (offlineHoldDelete / offlineCancelHold) ; une remise en place part en un seul bloc (offlineRestore).

(function(){
  const DB_NAME = "calosport-offline";
  const QUEUE_TABLES = ["meals", "recurring_meals", "prepared_meals", "workouts", "workout_blocks", "exercises", "workout_sets", "water_logs", "weight_logs", "readiness_logs", "pain_reports", "machine_notes", "strength_goals", "self_letters", "food_reports", "step_logs", "fitness_tests", "mood_logs"];
  // Heure remplie par la base à la réception : on la fixe au moment où l'utilisateur note la ligne
  // (un repas noté hors ligne à midi et envoyé le soir garde l'heure de midi)
  const TIME_COLS = { meals: "logged_at", water_logs: "logged_at", weight_logs: "logged_at", workouts: "created_at" };
  const QUEUE_RPC = ["award_xp", "send_report"]; // sans effet si rejoué (une seule fois par clé)
  const MAX_READS = 400;          // nombre de réponses gardées
  const SLOW_MS = 8000;           // réseau trop lent : on sert la copie (le réseau continue de la mettre à jour)
  const realFetch = window.fetch.bind(window);
  const tr = (s, v) => (typeof window.t === "function" ? window.t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : "")));

  let client = null, origGetSession = null;
  let flushing = null, authBlocked = false, failedCount = 0, lastSentCount = 0;
  let copiesServed = 0;           // copies locales rendues à la page (undo.js : une copie peut être ancienne)

  // ---------- IndexedDB ----------
  let dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB){ reject(new Error("IndexedDB indisponible")); return; }
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("queue")) d.createObjectStore("queue", { keyPath: "seq", autoIncrement: true });
        if (!d.objectStoreNames.contains("reads")) d.createObjectStore("reads", { keyPath: "key" });
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "k" });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  async function tx(store, mode, fn){
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function queueAll(){ try { return await tx("queue", "readonly", s => req2p(s.getAll())); } catch (e){ return []; } }
  async function queueCount(){ try { return await tx("queue", "readonly", s => req2p(s.count())); } catch (e){ return 0; } }

  // ---------- session enregistrée (lecture directe, sans réseau) ----------
  function storageKey(){
    try { return "sb-" + new URL(window.SUPABASE_URL || SUPABASE_URL).hostname.split(".")[0] + "-auth-token"; } catch (e){ return null; }
  }
  function storedSession(){
    try {
      const raw = localStorage.getItem(storageKey());
      if (!raw) return null;
      const s = JSON.parse(raw);
      const sess = s && s.currentSession ? s.currentSession : s;
      return sess && sess.access_token && sess.user ? sess : null;
    } catch (e){ return null; }
  }
  function currentUserId(){ const s = storedSession(); return s ? s.user.id : null; }
  const isOffline = () => navigator.onLine === false;

  // ---------- outils ----------
  function parseUrl(url){
    const u = new URL(url);
    const m = u.pathname.match(/\/rest\/v1\/(rpc\/)?([^/?]+)$/);
    return m ? { u, rpc: !!m[1], name: decodeURIComponent(m[2]) } : null;
  }
  function headersObj(h){
    const o = {};
    new Headers(h || {}).forEach((v, k) => { o[k] = v; });
    return o;
  }
  function uuid(){
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  function jsonResponse(body, status, accept, extra){
    const single = /vnd\.pgrst\.object/.test(accept || "");
    let data = body;
    if (single && Array.isArray(body)) data = body[0] ?? null;
    const text = data === undefined ? "" : JSON.stringify(data);
    return new Response(status === 204 ? null : text, {
      status, headers: Object.assign({ "content-type": "application/json; charset=utf-8", "x-calosport-offline": "1" }, extra || {}),
    });
  }

  // ---------- filtres PostgREST simples (pour montrer les écritures en attente dans les copies) ----------
  function matchFilters(row, params){
    for (const [k, v] of params){
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k) || k.includes(".")) continue;
      if (!(k in row)) continue;
      const m = String(v).match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is)\.(.*)$/);
      if (!m) continue;
      const [, neg, op, raw] = m;
      const val = row[k];
      let ok = true;
      const cmp = (a, b) => {
        const na = Number(a), nb = Number(b);
        if (a != null && !isNaN(na) && !isNaN(nb) && String(a).trim() !== "" && !/^\d{4}-\d\d-\d\d/.test(String(a))) return na - nb;
        const da = Date.parse(a), dbb = Date.parse(b);
        if (!isNaN(da) && !isNaN(dbb)) return da - dbb;
        return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
      };
      if (op === "eq") ok = val != null && String(val) === raw;
      else if (op === "neq") ok = String(val) !== raw;
      else if (op === "is") ok = raw === "null" ? val == null : raw === "true" ? val === true : raw === "false" ? val === false : true;
      else if (op === "in"){ const list = raw.replace(/^\(|\)$/g, "").split(",").map(x => x.replace(/^"|"$/g, "")); ok = val != null && list.includes(String(val)); }
      else if (val == null) ok = false;
      else { const c = cmp(val, raw); ok = op === "gt" ? c > 0 : op === "gte" ? c >= 0 : op === "lt" ? c < 0 : c <= 0; }
      if (neg) ok = !ok;
      if (!ok) return false;
    }
    return true;
  }
  function idsTargeted(params){
    const v = params.get("id");
    if (!v) return null;
    let m = v.match(/^eq\.(.+)$/); if (m) return [m[1]];
    m = v.match(/^in\.\((.*)\)$/); if (m) return m[1].split(",").map(x => x.replace(/^"|"$/g, ""));
    return null;
  }
  // Remet les lignes dans l'ordre demandé par la page (order=…), puis applique limit=…
  // (sans effet si une colonne de tri manque dans la copie, ou pour une lecture par paquets)
  function sortAndLimit(rows, params){
    const order = (params.get("order") || "").split(",").filter(Boolean).map(o => {
      const [col, ...opts] = o.split("."); const desc = opts.includes("desc");
      return { col, desc, nullsFirst: opts.includes("nullsfirst") || (desc && !opts.includes("nullslast")) };
    });
    if (!order.length || rows.some(r => !r || order.some(o => !(o.col in r)))) return rows;
    const val = v => { const n = typeof v === "number" ? v : /^\d{4}-\d\d-\d\d/.test(String(v)) ? Date.parse(v) : NaN; return isNaN(n) ? String(v) : n; };
    const out = rows.slice().sort((x, y) => {
      for (const o of order){
        const a = x[o.col], b = y[o.col];
        if (a == null || b == null){ if (a == null && b == null) continue; return (a == null) === o.nullsFirst ? -1 : 1; }
        const va = val(a), vb = val(b);
        if (va < vb) return o.desc ? 1 : -1;
        if (va > vb) return o.desc ? -1 : 1;
      }
      return 0;
    });
    const limit = parseInt(params.get("limit"));
    return limit > 0 && !params.get("offset") ? out.slice(0, limit) : out;
  }
  // Séances modifiées hors ligne : la ligne complète est cherchée dans toutes les copies, pour qu'une séance
  // reportée apparaisse aussi à sa nouvelle date (la copie de ce jour-là ne la contient pas)
  async function knownRows(table, queue){
    const ids = new Set();
    queue.forEach(q => { if (!q.rpc && q.table === table && q.method === "PATCH") (idsTargeted(new URLSearchParams(q.query || "")) || []).forEach(i => ids.add(i)); });
    const known = new Map();
    if (!ids.size) return known;
    try {
      const uid = currentUserId();
      const all = await tx("reads", "readonly", s => req2p(s.getAll()));
      all.filter(r => r.key.includes("/rest/v1/" + table + "?") && (!r.uid || r.uid === uid) && r.text).sort((a, b) => a.at - b.at).forEach(r => {
        let data; try { data = JSON.parse(r.text); } catch (e){ return; }
        (Array.isArray(data) ? data : [data]).forEach(x => { if (x && ids.has(String(x.id))) known.set(String(x.id), Object.assign({}, known.get(String(x.id)), x)); });
      });
    } catch (e){}
    return known;
  }
  // Applique la file d'attente à une copie lue (ajouts, modifications et suppressions repérables).
  // Une ligne modifiée qui ne répond plus à la question posée (séance reportée à un autre jour) est retirée ;
  // une ligne de « known » (voir knownRows) qui y répond maintenant est ajoutée.
  function overlay(table, params, data, queue, known){
    if (!Array.isArray(data)) return data;
    let rows = data.slice(), moved = false;
    const off = new Map(known || []); // lignes connues mais absentes de cette liste
    rows.forEach(x => { if (x) off.delete(String(x.id)); });
    for (const q of queue){
      if (q.rpc || q.table !== table) continue;
      const qp = new URLSearchParams(q.query || "");
      if (q.method === "POST"){
        const body = q.rows || [];
        for (const r of body){
          if (rows.some(x => x && x.id === r.id)) continue;
          if (matchFilters(r, params)) rows.push(Object.assign({}, r)); else off.set(String(r.id), Object.assign({}, r));
        }
      } else {
        const ids = idsTargeted(qp);
        const hit = (x) => x && (ids ? ids.includes(String(x.id)) : matchFilters(x, qp));
        if (q.method === "DELETE"){
          rows = rows.filter(x => !hit(x));
          [...off].forEach(([k, x]) => { if (hit(x)) off.delete(k); });
        } else if (q.method === "PATCH" && q.patch){
          const kept = [];
          rows.forEach(x => {
            if (!hit(x)){ kept.push(x); return; }
            const y = Object.assign({}, x, q.patch);
            if (matchFilters(x, params) && !matchFilters(y, params)){ off.set(String(y.id), y); moved = true; } else kept.push(y);
          });
          rows = kept;
          if (ids) [...off].forEach(([k, x]) => {
            if (!hit(x)) return;
            const y = Object.assign({}, x, q.patch);
            if (!rows.some(r => r && String(r.id) === k) && matchFilters(y, params)){ rows.push(y); off.delete(k); moved = true; } else off.set(k, y);
          });
          if ((params.get("order") || "").split(",").some(o => o.split(".")[0] in q.patch)) moved = true;
        }
      }
    }
    return moved ? sortAndLimit(rows, params) : rows;
  }

  // Séance créée sans réseau : le serveur ne la connaît pas encore, tout son contenu est dans la file
  const QUEUE_PARENT = { workouts: ["id", "workouts"], exercises: ["workout_id", "workouts"], workout_blocks: ["workout_id", "workouts"], workout_sets: ["exercise_id", "exercises"] };
  function onlyInQueue(info, queue){
    const p = QUEUE_PARENT[info.name];
    const ids = p && idsTargeted(new URLSearchParams({ id: info.u.searchParams.get(p[0]) || "" }));
    if (!ids || !ids.length) return false;
    const made = new Set();
    queue.forEach(q => { if (!q.rpc && q.method === "POST" && q.table === p[1]) (q.rows || []).forEach(r => made.add(String(r.id))); });
    return ids.every(i => made.has(i));
  }

  // ---------- copies des lectures ----------
  async function saveRead(key, res){
    try {
      const text = await res.text();
      const uid = currentUserId();
      const rec = { key, uid, at: Date.now(), status: res.status, text,
        ct: res.headers.get("content-type") || "application/json", range: res.headers.get("content-range") };
      const fz = fuzzyKey(key);
      await tx("reads", "readwrite", s => { s.put(rec); if (fz !== key) s.put(Object.assign({}, rec, { key: fz })); });
      if (Math.random() < 0.05) pruneReads();
    } catch (e){}
  }
  async function pruneReads(){
    try {
      const all = await tx("reads", "readonly", s => req2p(s.getAll()));
      if (all.length <= MAX_READS) return;
      all.sort((a, b) => a.at - b.at);
      const del = all.slice(0, all.length - MAX_READS);
      await tx("reads", "readwrite", s => { del.forEach(r => s.delete(r.key)); });
    } catch (e){}
  }
  // Les requêtes « depuis maintenant moins 7 jours » changent d'adresse à chaque seconde : sans copie exacte,
  // on prend la dernière copie de la même requête avec d'autres heures (dates du jour gardées)
  function fuzzyKey(key){
    return "fz:" + key.replace(/(\d{4}-\d\d-\d\d)T[0-9:.%A-F]+(Z|%2B\d\d(%3A|:)\d\d|\+\d\d:\d\d)?/gi, "$1T");
  }
  async function cachedRead(key, info, accept){
    let rec = null;
    try { rec = await tx("reads", "readonly", s => req2p(s.get(key))); } catch (e){}
    if (!rec){ try { rec = await tx("reads", "readonly", s => req2p(s.get(fuzzyKey(key)))); } catch (e){} }
    if (rec && rec.uid && rec.uid !== currentUserId()) rec = null;
    const queue = await queueAll();
    if (!rec && key.startsWith("GET ") && !info.rpc && onlyInQueue(info, queue)){
      const rows = sortAndLimit(overlay(info.name, info.u.searchParams, [], queue), info.u.searchParams);
      if (rows.length || !/vnd\.pgrst\.object/.test(accept || "")) return jsonResponse(rows, 200, accept);
    }
    if (!rec){
      // Jamais lu avec du réseau (nouveau jour, nouvelle semaine) : on montre au moins ce qui vient d'être noté
      if (!key.startsWith("GET ") || info.rpc || !["meals", "water_logs", "step_logs", "mood_logs"].includes(info.name) || /vnd\.pgrst\.object/.test(accept || "")
        || !queue.some(q => !q.rpc && q.table === info.name)) return null;
      copiesServed++;
      window.dispatchEvent(new CustomEvent("calosport-partial-read", { detail: { table: info.name, params: info.u.searchParams } })); // jours passés (day-view.js)
      return jsonResponse(overlay(info.name, info.u.searchParams, [], queue), 200, accept);
    }
    copiesServed++;
    let text = rec.text;
    if (queue.length && !info.rpc && text){
      try {
        const data = JSON.parse(text);
        const single = /vnd\.pgrst\.object/.test(accept || "");
        const known = info.name === "workouts" && !single ? await knownRows(info.name, queue) : null;
        const merged = overlay(info.name, info.u.searchParams, single ? [data] : data, queue, known);
        text = JSON.stringify(single ? (merged[0] ?? data) : merged);
      } catch (e){}
    }
    const h = { "content-type": rec.ct, "x-calosport-offline": "1" };
    if (rec.range) h["content-range"] = rec.range;
    return new Response(rec.status === 204 || key.startsWith("HEAD ") ? null : text, { status: rec.status, headers: h });
  }

  // ---------- file d'attente des écritures ----------
  function queueable(info, method){
    if (!info) return false;
    if (info.rpc) return method === "POST" && QUEUE_RPC.includes(info.name);
    return ["POST", "PATCH", "DELETE"].includes(method) && QUEUE_TABLES.includes(info.name);
  }
  // Prépare la demande : identifiants ajoutés aux nouvelles lignes, envoi « sans doublon »
  function prepare(info, method, init, url){
    const headers = headersObj(init.headers);
    let body = init.body, rows = null, patch = null;
    if (!info.rpc && method === "POST" && typeof body === "string"){
      try {
        const parsed = JSON.parse(body);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        const now = new Date().toISOString(), tcol = TIME_COLS[info.name];
        arr.forEach(r => {
          if (!r || typeof r !== "object") return;
          if (!r.id) r.id = uuid();
          if (tcol && r[tcol] == null) r[tcol] = now;
        });
        rows = arr;
        body = JSON.stringify(Array.isArray(parsed) ? arr : arr[0]);
        const prefer = (headers["prefer"] || "").split(",").map(x => x.trim()).filter(Boolean);
        if (!prefer.some(p => p.startsWith("resolution="))) prefer.push("resolution=ignore-duplicates");
        headers["prefer"] = prefer.join(",");
        // Toutes les lignes doivent avoir les mêmes colonnes (PostgREST) : on garde la liste envoyée
        if (Array.isArray(parsed)){
          const cols = new Set(); arr.forEach(r => Object.keys(r).forEach(k => cols.add(k)));
          arr.forEach(r => cols.forEach(k => { if (!(k in r)) r[k] = null; }));
          body = JSON.stringify(arr);
        }
        // Liste de colonnes ajoutée par Supabase pour un envoi groupé : l'identifiant doit en faire partie
        const u = new URL(url), cols = u.searchParams.get("columns");
        if (cols){
          const have = cols.split(",").map(c => c.replace(/"/g, ""));
          const extra = ["id", tcol].filter(c => c && !have.includes(c));
          if (extra.length){ u.searchParams.set("columns", cols + "," + extra.map(c => `"${c}"`).join(",")); url = u.toString(); }
        }
      } catch (e){}
    }
    if (!info.rpc && method === "PATCH" && typeof body === "string"){ try { patch = JSON.parse(body); } catch (e){} }
    return { headers, body, rows, patch, url };
  }
  async function enqueue(info, method, url, prep){
    const item = { uid: currentUserId(), at: Date.now(), method, url, table: info.name, rpc: info.rpc,
      query: info.u.search, headers: prep.headers, body: prep.body, rows: prep.rows, patch: prep.patch };
    delete item.headers["authorization"]; // le jeton du moment de l'envoi sera utilisé
    await tx("queue", "readwrite", s => { s.add(item); });
    updateBanner();
  }
  function fakeWriteResponse(info, method, prep, accept){
    const wantsRows = /return=representation/.test(prep.headers["prefer"] || "");
    if (info.rpc) return jsonResponse(info.name === "award_xp" ? false : null, 200, accept);
    if (method === "POST") return wantsRows ? jsonResponse(prep.rows || [], 201, accept) : new Response(null, { status: 201, headers: { "x-calosport-offline": "1" } });
    if (method === "PATCH" && wantsRows) return jsonResponse(prep.patch ? [prep.patch] : [], 200, accept);
    return new Response(null, { status: 204, headers: { "x-calosport-offline": "1" } });
  }

  async function freshToken(force){
    if (!client || !origGetSession) return null;
    try {
      if (force && client.auth.refreshSession){ const { data } = await client.auth.refreshSession(); if (data && data.session) return data.session.access_token; }
      const { data } = await origGetSession();
      return data && data.session ? data.session.access_token : null;
    } catch (e){ return null; }
  }

  // Envoie la file dans l'ordre. Une seule fois à la fois (et un seul onglet grâce au verrou du navigateur).
  function flushQueue(){
    if (flushing) return flushing;
    const run = async () => {
      if (isOffline()) return;
      const items = await queueAll();
      if (!items.length){ authBlocked = false; return; }
      const uid = currentUserId();
      let token = await freshToken(false), retried = false, sent = 0, announced = 0;
      const refused = new Set(); // remises en place refusées par le serveur
      for (const it of items){
        if (it.batch && refused.has(it.batch)) continue;
        if (it.uid && uid && it.uid !== uid){ await tx("queue", "readwrite", s => { s.delete(it.seq); }); continue; }
        if (!token){ authBlocked = true; break; }
        if (it.hold){ const st = await claimHeld(it.seq); if (st === "wait"){ setTimeout(flushQueue, Math.max(0, it.hold - Date.now()) + 200); break; } if (st === "gone") continue; }
        let res;
        try {
          const h = Object.assign({}, it.headers, { authorization: "Bearer " + token });
          res = await sendWrite(it.url, { method: it.method, headers: h, body: it.method === "DELETE" ? undefined : it.body });
        } catch (e){ break; } // toujours pas de réseau : on réessaiera
        if (res.status === 401 && !retried){
          retried = true; token = await freshToken(true);
          if (!token){ authBlocked = true; break; }
          try { res = await sendWrite(it.url, { method: it.method, headers: Object.assign({}, it.headers, { authorization: "Bearer " + token }), body: it.method === "DELETE" ? undefined : it.body }); }
          catch (e){ break; }
        }
        if (res.status === 401){ authBlocked = true; break; }
        if (res.status >= 500 || res.status === 408 || res.status === 429) break; // serveur indisponible : plus tard
        if (!res.ok && it.batch){ // remise en place refusée : rien n'est perdu, undo.js propose de réessayer
          refused.add(it.batch);
          try { console.warn("Annulation : remise en place refusée", it.table, res.status, await res.text()); } catch (e){}
          await stashBatch(it.batch);
          window.dispatchEvent(new CustomEvent("calosport-restore-failed", { detail: { batch: it.batch } }));
          continue;
        }
        if (it.rpc && it.table === "send_report" && await stashReport(it, res)){
          failedCount++;
          continue;
        }
        if (!res.ok && res.status !== 409){
          failedCount++;
          try { console.error("Hors ligne : envoi refusé", it.method, it.table, res.status, await res.text()); } catch (e){}
        }
        await tx("queue", "readwrite", s => { s.delete(it.seq); });
        sent++; authBlocked = false;
        if (!it.quiet || Date.now() - it.at > 15000) announced++;
      }
      if (sent){
        lastSentCount += announced;
        try { await tx("reads", "readwrite", s => { s.clear(); }); } catch (e){} // copies périmées
        window.dispatchEvent(new CustomEvent("calosport-synced", { detail: { sent } }));
      }
    };
    const locked = navigator.locks && navigator.locks.request ? () => navigator.locks.request("calosport-offline-flush", run) : run;
    flushing = Promise.resolve().then(locked).catch(e => console.error("Hors ligne : envoi", e)).finally(() => { flushing = null; updateBanner(); });
    return flushing;
  }

  // ---------- « Signaler » (report.js) ----------
  // Message refusé par le serveur au retour du réseau (limite du jour, commentaire disparu…) : mis de côté avec la raison
  // au lieu d'être perdu, et rendu dans la fenêtre « Signaler » à la prochaine ouverture. Rend false s'il a été accepté.
  const REPORT = "report-refused:";
  async function stashReport(it, res){
    let why = "Le serveur l'a refusé.";
    try { const b = await res.clone().json(); if (res.ok && b && b.ok) return false; if (b && b.ok === false && b.error) why = b.error; } catch (e){ if (res.ok) return false; }
    const args = JSON.parse(it.body);
    await tx2((q, meta) => { meta.put({ k: REPORT + args.p_id, uid: it.uid, at: it.at, args, why }); q.delete(it.seq); });
    return true;
  }
  const offlineReports = {
    async list(){
      try { const uid = currentUserId(); return (await tx("meta", "readonly", s => req2p(s.getAll()))).filter(x => String(x.k).startsWith(REPORT) && x.uid === uid).sort((a, b) => a.at - b.at); } catch (e){ return []; }
    },
    async drop(k){ try { await tx("meta", "readwrite", s => { s.delete(k); }); } catch (e){} },
  };

  // ---------- annuler une suppression (undo.js) ----------
  const HOLD_MAX = 30000;
  const isHeld = (it) => !!it.hold && it.hold > Date.now() && it.hold - Date.now() <= HOLD_MAX;
  // Juste avant l'envoi : la suppression est-elle encore là ? Lecture et marquage dans la même transaction,
  // pour qu'un « Annuler » et un envoi au même instant ne puissent pas réussir tous les deux.
  function claimHeld(seq){
    return tx("queue", "readwrite", async s => {
      const it = await req2p(s.get(seq));
      if (!it) return "gone";
      if (isHeld(it)) return "wait";
      if (!it.claimed){ it.claimed = true; s.put(it); }
      return "send";
    });
  }
  function rawItem(table, method, query, rows, patch){
    const url = SUPABASE_URL + "/rest/v1/" + table + query;
    const body = rows ? JSON.stringify(rows) : patch ? JSON.stringify(patch) : undefined;
    return { uid: currentUserId(), at: Date.now(), method, url, table, rpc: false, query, body, rows: rows || null, patch: patch || null, quiet: true,
      headers: { apikey: SUPABASE_ANON_KEY, "content-type": "application/json", prefer: "return=minimal" + (rows ? ",resolution=ignore-duplicates" : "") } };
  }
  // Suppression gardée sur l'appareil pendant ms, puis envoyée comme les autres. Rend son numéro (null si impossible).
  async function holdDelete(table, id, ms){
    try {
      const it = rawItem(table, "DELETE", "?id=eq." + encodeURIComponent(id), null, null);
      it.hold = Date.now() + Math.min(ms, HOLD_MAX);
      const seq = await tx("queue", "readwrite", s => req2p(s.add(it)));
      updateBanner();
      return seq;
    } catch (e){ return null; }
  }
  // true : la suppression n'est jamais partie, tout est resté comme avant
  async function cancelHold(seq){
    const done = await tx("queue", "readwrite", async s => {
      const it = await req2p(s.get(seq));
      if (!it || it.claimed) return false;
      s.delete(seq);
      return true;
    });
    updateBanner();
    if (done && !isOffline()) flushQueue();
    return done;
  }
  async function releaseHold(seq){
    try { await tx("queue", "readwrite", async s => { const it = await req2p(s.get(seq)); if (it && it.hold && !it.claimed){ it.hold = 1; s.put(it); } }); } catch (e){}
    if (!isOffline()) flushQueue();
  }
  // Page rechargée ou changée : son bandeau n'existe plus, les suppressions encore retenues partent
  async function releaseAllHolds(){
    try { await tx("queue", "readwrite", async s => { (await req2p(s.getAll())).forEach(it => { if (it.hold > 1 && !it.claimed){ it.hold = 1; s.put(it); } }); }); } catch (e){}
  }
  // Deux tables d'un coup : une remise en place n'est jamais rangée à moitié
  async function tx2(fn){
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(["queue", "meta"], "readwrite");
      let out;
      Promise.resolve(fn(t.objectStore("queue"), t.objectStore("meta"))).then(v => { out = v; }, () => { try { t.abort(); } catch (e){} });
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error("annulé"));
    });
  }
  const STASH = "undo-failed:";
  // Remise en place refusée : tout ce qui reste est mis de côté (gardé même si la page est fermée)
  function stashBatch(batch){
    return tx2(async (q, meta) => {
      const mine = (await req2p(q.getAll())).filter(x => x.batch === batch);
      if (!mine.length) return;
      meta.put({ k: STASH + batch, batch, uid: mine[0].uid, at: Date.now(), info: mine[0].info || null, items: mine });
      mine.forEach(x => q.delete(x.seq));
    });
  }
  async function stashedRestores(){
    try {
      const uid = currentUserId();
      return (await tx("meta", "readonly", s => req2p(s.getAll()))).filter(x => String(x.k).startsWith(STASH) && (!x.uid || x.uid === uid));
    } catch (e){ return []; }
  }
  async function batchState(batch){
    if ((await stashedRestores()).some(x => x.batch === batch)) return "failed";
    return (await queueAll()).some(x => x.batch === batch) ? "pending" : "ok";
  }
  async function sendBatch(batch){
    // Un envoi déjà en cours ne connaît pas encore ces lignes : on repasse
    for (let i = 0; i < 3 && !isOffline() && !authBlocked && (await batchState(batch)) === "pending"; i++) await flushQueue();
    const st = await batchState(batch);
    if (st === "pending") updateBanner();
    return st;
  }
  // steps = [{ table, rows } | { table, query, patch }], dans l'ordre des dépendances. Rend { batch, state: "ok" | "pending" | "failed" }.
  // Tout est écrit d'un coup dans la file : si la page se ferme, l'envoi reprend à la prochaine ouverture.
  async function restoreRows(steps, info){
    const batch = uuid();
    const items = steps.filter(s => s.patch || (s.rows && s.rows.length))
      .map(s => Object.assign(rawItem(s.table, s.patch ? "PATCH" : "POST", s.query || "", s.patch ? null : s.rows, s.patch || null), { batch, info }));
    await tx("queue", "readwrite", s => { items.forEach(it => s.add(it)); });
    return { batch, state: await sendBatch(batch) };
  }
  async function retryRestore(batch){
    await tx2(async (q, meta) => {
      const st = await req2p(meta.get(STASH + batch));
      if (!st) return;
      st.items.forEach(it => { delete it.seq; it.at = Date.now(); q.add(it); });
      meta.delete(STASH + batch);
    });
    return sendBatch(batch);
  }
  async function dropRestore(batch){ await tx("meta", "readwrite", s => { s.delete(STASH + batch); }); }
  async function undoReady(){ try { await db(); return !!currentUserId(); } catch (e){ return false; } }
  // Le serveur ne connaît pas encore une suppression retenue : on la retire de ce qu'il vient de renvoyer
  async function hideHeld(res, info, method){
    if (method !== "GET" || !res.ok || info.rpc) return res;
    const held = (await queueAll()).filter(q => q.hold && q.table === info.name);
    if (!held.length) return res;
    try {
      const data = await res.clone().json();
      if (!Array.isArray(data)) return res;
      const h = { "content-type": res.headers.get("content-type") || "application/json" };
      if (res.headers.get("content-range")) h["content-range"] = res.headers.get("content-range");
      return new Response(JSON.stringify(overlay(info.name, info.u.searchParams, data, held)), { status: res.status, headers: h });
    } catch (e){ return res; }
  }

  // ---------- fetch utilisé par Supabase ----------
  // Goûter (chantier 84) : si la base n'accepte pas encore ce repas (schema_v76 pas exécutée), la même écriture
  // repart en Collation au lieu d'être perdue. Sans effet une fois la migration faite.
  async function sendWrite(url, init, input){
    const res = await realFetch(input || url, init);
    if (res.status !== 400 || typeof init.body !== "string" || !init.body.includes('"gouter"')
      || !/\/rest\/v1\/(meals|recurring_meals|favorite_meals)(\?|$)/.test(url)) return res;
    let body;
    try {
      const err = await res.clone().json();
      if (err.code !== "23514" && err.code !== "22P02") return res;
      const fix = r => r && r.meal_type === "gouter" ? Object.assign({}, r, { meal_type: "collation" }) : r;
      body = JSON.parse(init.body);
      body = JSON.stringify(Array.isArray(body) ? body.map(fix) : fix(body));
    } catch (e){ return res; }
    return realFetch(url, Object.assign({}, init, { body }));
  }

  async function offlineFetch(input, init){
    init = init || {};
    const url = typeof input === "string" ? input : input.url;
    const method = (init.method || (typeof input === "object" && input.method) || "GET").toUpperCase();
    const info = (() => { try { return parseUrl(url); } catch (e){ return null; } })();
    if (!info){
      const res = await realFetch(input, init);
      if ([400, 401, 403].includes(res.status) && url.includes("/auth/v1/")) await checkSessionRefused(url, init, res);
      return res;
    }
    const accept = headersObj(init.headers)["accept"] || "";

    if (method === "GET" || method === "HEAD"){
      const key = method + " " + accept + " " + url;
      // Écritures en attente : on les envoie d'abord pour lire des données à jour
      let waiting = 0;
      if (!isOffline() && (await queueCount())){ await flushQueue(); waiting = await queueCount(); }
      if (isOffline()){
        const c = await cachedRead(key, info, accept);
        if (c) return c;
        throw new TypeError("Failed to fetch (hors ligne)");
      }
      const net = realFetch(input, init).then(res => { if (res.ok) saveRead(key, res.clone()); return res; });
      let timer;
      const slow = new Promise(resolve => { timer = setTimeout(resolve, SLOW_MS, "slow"); });
      try {
        const first = await Promise.race([net, slow]);
        if (first !== "slow") return waiting ? await hideHeld(first, info, method) : first;
        const c = await cachedRead(key, info, accept);
        if (c) return c;
        return await net;
      } catch (e){
        const c = await cachedRead(key, info, accept);
        if (c){ markOffline(); return c; }
        throw e;
      } finally { clearTimeout(timer); }
    }

    if (!queueable(info, method)) return sendWrite(url, init, input);
    const prep = prepare(info, method, init, url);
    // Ordre respecté : tant que des écritures attendent, les nouvelles passent derrière
    if (isOffline() || (await queueCount())){
      await enqueue(info, method, prep.url, prep);
      if (!isOffline()) flushQueue();
      return fakeWriteResponse(info, method, prep, accept);
    }
    try {
      return await sendWrite(prep.url, Object.assign({}, init, { method, headers: prep.headers, body: prep.body }));
    } catch (e){
      // Coupure pendant l'envoi : la demande est gardée et renvoyée plus tard (sans doublon grâce à l'identifiant)
      await enqueue(info, method, prep.url, prep);
      markOffline();
      return fakeWriteResponse(info, method, prep, accept);
    }
  }

  // ---------- rappels devenus inutiles ----------
  // Une notification peut arriver en retard (téléphone en veille) ou rester affichée alors que la chose vient d'être notée.
  // Chaque écriture d'aujourd'hui note ici ce qui est fait ({ code: { t, day, queued } }) : sw.js n'affiche plus un rappel envoyé
  // avant, et celui qui est déjà affiché est retiré. Codes : ceux de send-reminders (« need » de la notification).
  const DONE = "reminders-done";
  const MEAL_CODE = { "petit-dejeuner": "breakfast", dejeuner: "lunch", diner: "dinner" };
  const dayOf = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  function doneCodes(table, method, rows, today){
    const at = (v) => v == null || dayOf(v) === today, out = new Set();
    for (const r of rows){
      if (!r) continue;
      if (table === "workouts" && r.completed === true && at(r.scheduled_at)) out.add("workout");
      if (table === "workout_sets" && r.completed === true && at(r.completed_at)) out.add("workout");
      if (method !== "POST") continue;
      if (table === "meals" && at(r.logged_at)) [MEAL_CODE[r.meal_type], "protein", "start"].forEach(c => c && out.add(c));
      if (table === "workouts") out.add("start");
      if (table === "water_logs" && at(r.logged_at)) out.add("water");
      if (table === "weight_logs" && at(r.logged_at)) out.add("weighin");
      if (table === "progress_photos") out.add("photo");
      if (table === "supplement_logs" && r.log_date === today) out.add(`supp:${r.supplement_id}|${r.scheduled_time}`);
    }
    return [...out];
  }
  async function noteDone(input, init, res){
    try {
      const method = ((init && init.method) || "GET").toUpperCase();
      if ((method !== "POST" && method !== "PATCH") || !(res.ok || res.status === 409) || typeof init.body !== "string") return;
      const info = parseUrl(typeof input === "string" ? input : input.url);
      if (!info || info.rpc) return;
      const body = JSON.parse(init.body), today = dayOf(Date.now());
      const codes = doneCodes(info.name, method, Array.isArray(body) ? body : [body], today);
      if (!codes.length) return;
      const queued = res.headers.get("x-calosport-offline") === "1";   // le serveur ne le sait pas encore
      const done = await tx("meta", "readwrite", async s => {
        const all = ((await req2p(s.get(DONE))) || {}).codes || {};
        for (const k of Object.keys(all)) if (all[k].day !== today) delete all[k];
        codes.forEach(c => { all[c] = { t: Date.now(), day: today, queued }; });
        s.put({ k: DONE, codes: all });
        return all;
      });
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (!reg || !reg.getNotifications) return;
      for (const n of await reg.getNotifications()){
        const need = n.data && n.data.need;
        if (Array.isArray(need) && need.length && need.every(c => done[c])) n.close();
      }
    } catch (e){}   // confort seulement : ne doit jamais gêner un enregistrement
  }
  async function fetchAndNote(input, init){
    const res = await offlineFetch(input, init);
    noteDone(input, init, res);
    return res;
  }

  // ---------- bandeau ----------
  let netDown = false;
  function markOffline(){ netDown = true; updateBanner(); setTimeout(() => { netDown = false; flushQueue(); }, 20000); }
  let styled = false;
  function addStyle(){
    if (styled) return; styled = true;
    const st = document.createElement("style");
    st.textContent = `
      .offline-banner{ position:fixed; left:50%; transform:translateX(-50%); bottom:calc(84px + env(safe-area-inset-bottom, 0px)); z-index:9000;
        max-width:min(520px, calc(100vw - 32px)); width:max-content; box-sizing:border-box; padding:10px 16px; border-radius:16px;
        font:600 13px/1.4 'Work Sans', system-ui, sans-serif; background:var(--text, #1d2a22); color:var(--bg, #f6f1e6);
        box-shadow:0 8px 24px rgba(0,0,0,0.25); display:flex; gap:10px; align-items:center; }
      .offline-banner[hidden]{ display:none; }
      .offline-banner a, .offline-banner button{ color:inherit; font:inherit; text-decoration:underline; background:none; border:0; padding:0; min-height:44px; cursor:pointer; }
      @media (max-width: 600px){ .offline-banner{ width:calc(100vw - 32px); }
        body:has(> .offline-banner:not([hidden])) :is(.main, main){ margin-bottom:110px; } } /* le bas de la page reste accessible sous le bandeau */`;
    document.head.appendChild(st);
  }
  let bannerTimer = null;
  async function updateBanner(){
    if (!document.body) return;
    const n = await queueCount();
    let el = document.getElementById("offline-banner");
    let html = "";
    if (isOffline() || netDown){
      html = "📴 " + (n ? tr("Hors ligne : {n} enregistrement(s) gardé(s) sur le téléphone, envoi au retour du réseau.", { n })
                        : tr("Hors ligne : tes séances et repas restent enregistrés sur le téléphone."));
    } else if (n && !currentUserId() && /\/login(\.html)?$/.test(location.pathname)){
      html = "";   // rien ne part sans session : la page de connexion l'explique elle-même
    } else if (n && authBlocked){
      html = "🔑 " + escText(tr("Session expirée : {n} enregistrement(s) en attente.", { n })) + ` <a href="login.html">${escText(tr("Se reconnecter"))}</a>`;
    } else if (n){
      html = "⏳ " + tr("Envoi de {n} enregistrement(s)…", { n });
    } else if (lastSentCount && !failedCount){
      html = "✅ " + tr("De retour en ligne : tout est envoyé.");
      lastSentCount = 0;
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { const b = document.getElementById("offline-banner"); if (b) b.hidden = true; }, 4000);
    } else if (failedCount){
      html = "⚠️ " + tr("{n} enregistrement(s) n'ont pas pu être envoyés.", { n: failedCount });
      failedCount = 0; lastSentCount = 0;   // un envoi refusé : ne pas annoncer « tout est envoyé »
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { const b = document.getElementById("offline-banner"); if (b) b.hidden = true; }, 8000);
    }
    if (!html){ if (el && !bannerTimer) el.hidden = true; return; }
    addStyle();
    if (!el){
      el = document.createElement("div");
      el.id = "offline-banner"; el.className = "offline-banner";
      el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    if (html.includes("<a ")) el.innerHTML = html; else el.textContent = html;
    el.hidden = false;
    if (!html.startsWith("✅") && !html.startsWith("⚠️")){ clearTimeout(bannerTimer); bannerTimer = null; }
  }
  function escText(s){ return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // ---------- installation sur le client Supabase ----------
  function offlineInstall(c){
    client = c;
    if (!c || !c.auth || !c.auth.getSession) return;
    origGetSession = c.auth.getSession.bind(c.auth);
    // Hors ligne, on ne tente pas de renouveler une session expirée (le client réessaierait ~30 s
    // et renverrait vers la connexion) : on garde la session enregistrée jusqu'au retour du réseau.
    c.auth.getSession = async function(){
      if (isOffline()){ const s = storedSession(); if (s) return { data: { session: s }, error: null }; }
      return origGetSession();
    };
    // Autre compte connecté sur cet appareil : on efface les copies et la file de l'ancien compte
    c.auth.onAuthStateChange((event, session) => {
      if (!session || !session.user) return;
      dropPrices(session.user.id);
      setTimeout(async () => {
        try {
          const meta = await tx("meta", "readonly", s => req2p(s.get("owner")));
          if (meta && meta.uid && meta.uid !== session.user.id){
            await clearDeviceData(session.user.id);
            await dropPushSubscription();   // les rappels de l'ancien compte ne doivent plus arriver ici
          }
          await tx("meta", "readwrite", s => { s.put({ k: "owner", uid: session.user.id }); });
        } catch (e){}
        // Page de connexion : l'accueil s'ouvre aussitôt et fait l'envoi (sinon il serait coupé, puis refait)
        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED"){ authBlocked = false; if (!/\/login(\.html)?$/.test(location.pathname)) flushQueue(); }
      }, 0);
    });
  }

  // Données personnelles gardées dans ce navigateur, par compte (clé terminée par l'identifiant du compte)
  const PRIVATE_KEYS = /^calosport-(machine-notes|strength-goals|diet|courses|shopshare|pause|consent-ok|mobility|missed|reschedule|run-zones|live-order|friend-code|cook-for|tempo|fitness-tests|steps|letter|cycle|mood|units|home|supp-solo|rappels-ask|plus|short|cook|resto|swap|adapt|balance|run-plan)-/;
  // Prix de la liste de courses (shopping-prices.js) : seul exemplaire, donc gardés à la déconnexion ordinaire ;
  // effacés si un autre compte se connecte, si la session est fermée à distance ou si le compte est supprimé.
  // Même règle pour « Mon frigo » (frigo.js) et les réponses du générateur de programme (program-generator.js).
  // Suivi du cycle (cycle.js) : lui aussi seul exemplaire, mais trop sensible pour rester après une déconnexion :
  // il est donc aussi dans PRIVATE_KEYS, et confirmCycleLoss() prévient avant.
  function dropPrices(keepUid){
    try {
      Object.keys(localStorage).filter(k => /^calosport-(prix|cycle|frigo|gen-program)-/.test(k) && !(keepUid && k.endsWith(keepUid)))
        .forEach(k => localStorage.removeItem(k));
    } catch (e){}
  }
  // Compte supprimé : plus rien à son nom sur l'appareil, même un simple repère
  function forgetAccount(uid){
    dropPrices();
    try { Object.keys(localStorage).filter(k => k.startsWith("calosport-") && uid && (k + localStorage.getItem(k)).includes(uid)).forEach(k => localStorage.removeItem(k)); } catch (e){}
  }
  // Avant une déconnexion : prévient si des dates du suivi du cycle vont être effacées (true = on continue)
  async function confirmCycleLoss(){
    let found = false;
    try {
      found = Object.keys(localStorage).some(k => {
        if (!k.startsWith("calosport-cycle-")) return false;
        try { return JSON.parse(localStorage.getItem(k)).p.length > 0; } catch (e){ return false; }
      });
    } catch (e){}
    return !found || appConfirm("Tes dates du suivi du cycle sont gardées seulement sur cet appareil : la déconnexion les efface. Pour les garder, annule et enregistre-les d'abord dans un fichier (Réglages → Suivi du cycle).", { ok: "Me déconnecter et effacer", danger: true });
  }
  async function clearDeviceData(keepUid){
    try {
      Object.keys(localStorage).filter(k => PRIVATE_KEYS.test(k) && !(keepUid && k.endsWith(keepUid)))
        .forEach(k => localStorage.removeItem(k));
    } catch (e){}
    await offlineClearAll();
  }

  // ---------- session fermée à distance (« Me déconnecter partout », chantier 83) ----------
  // Seule une réponse explicite du serveur compte : une coupure de réseau, une panne ou la page d'accueil
  // d'un wifi public n'effacent rien. Le repère CLOSED_KEY permet de finir l'effacement sur la page de connexion.
  const CLOSED_KEY = "calosport-session-closed";
  const REFUSED_CODES = ["refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned"];
  let signingOut = false, closing = false;
  async function checkSessionRefused(url, init, res){
    if (signingOut || closing) return;
    let body = null;
    try { body = await res.clone().json(); } catch (e){ return; }
    const code = body && (typeof body.code === "string" ? body.code : body.error_code);
    const s = storedSession();
    if (!s || !REFUSED_CODES.includes(code)) return;
    if (url.includes("grant_type=refresh_token")){
      // Un autre onglet a pu renouveler la session entre-temps : le refus concerne alors un ancien jeton
      try { if (JSON.parse(init.body).refresh_token !== s.refresh_token) return; } catch (e){ return; }
    } else if (code !== "session_not_found" || headersObj(init.headers)["authorization"] !== "Bearer " + s.access_token) return;
    closing = true;
    const stillValid = (s.expires_at || 0) * 1000 > Date.now();
    if (!stillValid) markClosed();   // Supabase va oublier la session et la page partir vers la connexion
    setTimeout(() => closeRefusedSession(s.refresh_token, stillValid), 0);
  }
  function markClosed(){ try { localStorage.setItem(CLOSED_KEY, "1"); } catch (e){} }
  async function closeRefusedSession(refused, stillValid){
    try {
      // L'accès marche encore quelques instants : on en profite pour envoyer les saisies en attente
      if (stillValid) await Promise.race([flushQueue(), new Promise(r => setTimeout(r, SLOW_MS))]);
      const s = storedSession();
      if (s && s.refresh_token !== refused) return;   // reconnecté entre-temps
      markClosed();
      await wipeCopies();
      try { await client.auth.signOut({ scope: "local" }); } catch (e){}   // prévient la page et les autres onglets
      const left = storedSession();
      if (left && left.refresh_token === refused) localStorage.removeItem(storageKey());
    } catch (e){} finally { closing = false; }
  }
  // Efface les copies, mais garde les saisies pas encore envoyées (rendues à la reconnexion avec le même compte)
  async function wipeCopies(){
    dropPrices();
    try {
      Object.keys(localStorage).filter(k => PRIVATE_KEYS.test(k)).forEach(k => {
        const keep = k.startsWith("calosport-shopshare-") ? shopPending(k) : null;
        if (keep) localStorage.setItem(k, JSON.stringify(keep)); else localStorage.removeItem(k);
      });
    } catch (e){}
    try { await tx("reads", "readwrite", s => { s.clear(); }); } catch (e){}
    try { await tx("meta", "readwrite", s => { s.delete(DONE); }); } catch (e){}
  }
  // Liste de courses partagée : seulement les modifications en attente et le numéro de la liste
  function shopPending(key){
    try {
      const v = JSON.parse(localStorage.getItem(key));
      if (!v || !Array.isArray(v.pending) || !v.pending.length) return null;
      return { share: null, invitations: [], pending: v.pending, shareId: v.shareId || (v.share && v.share.id) || null };
    } catch (e){ return null; }
  }
  // Page de connexion : termine l'effacement ; renvoie null, ou le nombre de saisies encore en attente
  async function sessionClosedNotice(){
    try {
      if (localStorage.getItem(CLOSED_KEY) !== "1") return null;
      if (storedSession()){ localStorage.removeItem(CLOSED_KEY); return null; }
      await wipeCopies();
      localStorage.removeItem(CLOSED_KEY);
    } catch (e){ return null; }
    let n = await queueCount();
    try { Object.keys(localStorage).filter(k => k.startsWith("calosport-shopshare-")).forEach(k => { const p = shopPending(k); if (p) n += p.pending.length; }); } catch (e){}
    return { pending: n };
  }

  async function dropPushSubscription(){
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
    } catch (e){}
  }
  // Déconnexion complète de cet appareil : rappels coupés, copies locales effacées, session oubliée
  // (même si le serveur ne répond pas). À utiliser partout à la place de auth.signOut().
  // Les autres appareils restent connectés : pour eux, voir signout-all.js.
  async function signOutDevice(){
    signingOut = window.deviceSigningOut = true;
    try { localStorage.removeItem("calosport-ami-link"); } catch (e){}   // code ami scanné, pas encore utilisé (friend-link.js)
    try { if (typeof pushDisable === "function") await pushDisable(); } catch (e){}
    await dropPushSubscription();
    await clearDeviceData();
    try {
      if (!isOffline()){
        // Le serveur d'abord : oublier la session fait partir la page, ce qui couperait l'envoi
        const s = storedSession();
        if (s) await supabaseClient.auth.admin.signOut(s.access_token, "local");
        await supabaseClient.auth.signOut({ scope: "local" });
      }
    } catch (e){}
    try { const k = storageKey(); if (k) localStorage.removeItem(k); } catch (e){}
    await clearDeviceData();   // une écriture a pu être rangée entre-temps
  }

  async function offlineClearAll(){
    try { await tx("queue", "readwrite", s => { s.clear(); }); } catch (e){}
    try { await tx("reads", "readwrite", s => { s.clear(); }); } catch (e){}
    try { await tx("meta", "readwrite", s => { s.clear(); }); } catch (e){}
    updateBanner();
  }

  window.addEventListener("online", () => { netDown = false; updateBanner(); flushQueue(); });
  window.addEventListener("offline", () => updateBanner());
  const start = () => { updateBanner(); if (!isOffline()) setTimeout(flushQueue, 1500); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  setInterval(async () => { if (!isOffline() && (await queueCount())) flushQueue(); }, 30000);

  window.offlineFetch = fetchAndNote;
  window.offlineInstall = offlineInstall;
  window.offlineClearAll = offlineClearAll;
  window.clearDeviceData = clearDeviceData;
  window.dropPrices = dropPrices;
  window.forgetAccount = forgetAccount;
  window.confirmCycleLoss = confirmCycleLoss;
  window.signOutDevice = signOutDevice;
  window.sessionClosedNotice = sessionClosedNotice;
  window.offlinePendingCount = queueCount;
  window.offlineFlush = flushQueue;
  window.offlineReports = offlineReports;
  window.offlineUndo = { ready: undoReady, copiesServed: () => copiesServed, holdDelete, cancelHold, releaseHold, releaseAllHolds,
    restore: restoreRows, retry: retryRestore, drop: dropRestore, stashed: stashedRestores, uuid };
})();
