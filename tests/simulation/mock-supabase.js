// Fausse base Supabase pour la simulation : tout reste dans le navigateur (localStorage « simdb »).
// Imite l'API supabase-js utilisée par Calosport et vérifie colonnes et tables contre le vrai schéma.
(function(){
  const SCHEMA = __SCHEMA__;
  const RELS = { workout_sets: { exercises: "exercise_id" }, exercises: { workouts: "workout_id" } };
  const log = (window.__simLog = window.__simLog || []);
  const note = (kind, msg) => { log.push({ kind, msg: String(msg).slice(0, 300) }); };

  let CACHE = null;   // la base est lue une fois par page, puis gardée en mémoire
  function load(){ if (CACHE) return CACHE; try { CACHE = JSON.parse(localStorage.getItem("simdb") || "{}"); } catch(e){ CACHE = {}; } return CACHE; }
  function save(db){ CACHE = db; try { localStorage.setItem("simdb", JSON.stringify(db)); } catch(e){ note("storage", "localStorage plein : " + e.message); } }
  const uuid = () => "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c === "x" ? r : (r&3|8)).toString(16); });
  const isDateLike = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
  function cmp(a, b){
    if (a == null || b == null) return a == null && b == null ? 0 : (a == null ? -1 : 1);
    if (isDateLike(a) && isDateLike(b)) return Date.parse(a) - Date.parse(b);
    if (typeof a === "number" || typeof b === "number") return Number(a) - Number(b);
    if (typeof a === "boolean") return (a === b) ? 0 : (a ? 1 : -1);
    return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  }
  const get = (row, path) => path.split(".").reduce((o, k) => o == null ? undefined : o[k], row);
  function checkCols(table, cols, where){
    const known = SCHEMA[table]; if (!known) return null;
    for (const c of cols){
      const base = c.split(".")[0];
      if (RELS[table] && RELS[table][base]) continue;
      if (!known.includes(base)){ const m = `column ${table}.${base} does not exist`; note("db-error", `${where}: ${m}`); return { message: m, code: "42703" }; }
    }
    return null;
  }
  function parseSelect(sel){
    // "a, b, rel!inner(x, y, sub!inner(z))" -> { cols:[...], rels:{rel:{inner, sel}} }
    const out = { cols: [], rels: {} }; let depth = 0, cur = "";
    const parts = [];
    for (const ch of (sel || "*")){ if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && depth === 0){ parts.push(cur); cur = ""; } else cur += ch; }
    if (cur.trim()) parts.push(cur);
    for (let p of parts){
      p = p.trim(); const m = p.match(/^([a-z_]+)(!inner)?\((.*)\)$/s);
      if (m) out.rels[m[1]] = { inner: !!m[2], sel: m[3] };
      else if (p && p !== "*") out.cols.push(p.split(":").pop().trim());
    }
    return out;
  }
  function expand(db, table, rows, sel){
    const ps = parseSelect(sel);
    return rows.map(r => {
      const o = { ...r };
      for (const [rel, spec] of Object.entries(ps.rels)){
        const fk = RELS[table] && RELS[table][rel];
        const target = (db[rel] || []).find(x => x.id === r[fk]);
        o[rel] = target ? expand(db, rel, [target], spec.sel)[0] : null;
      }
      return o;
    });
  }

  class Query {
    constructor(table){ this.t = table; this.f = []; this.op = "select"; this.sel = "*"; this.ord = []; this.lim = null; this.rng = null; this.one = null; this.opts = {}; this.ret = false; }
    select(s = "*", opts = {}){ if (this.op === "select") this.sel = s; else this.ret = true; this.opts = opts || {}; if (this.op !== "select") this.retSel = s; return this; }
    insert(v){ this.op = "insert"; this.vals = Array.isArray(v) ? v : [v]; return this; }
    upsert(v, o){ this.op = "upsert"; this.vals = Array.isArray(v) ? v : [v]; this.conflict = (o && o.onConflict) || "id"; return this; }
    update(v){ this.op = "update"; this.patch = v; return this; }
    delete(){ this.op = "delete"; return this; }
    _f(fn, col){ this.f.push({ fn, col }); return this; }
    eq(c, v){ return this._f(r => cmp(get(r, c), v) === 0 && get(r, c) != null || (v === null && get(r, c) == null), c); }
    neq(c, v){ return this._f(r => cmp(get(r, c), v) !== 0, c); }
    gt(c, v){ return this._f(r => get(r, c) != null && cmp(get(r, c), v) > 0, c); }
    gte(c, v){ return this._f(r => get(r, c) != null && cmp(get(r, c), v) >= 0, c); }
    lt(c, v){ return this._f(r => get(r, c) != null && cmp(get(r, c), v) < 0, c); }
    lte(c, v){ return this._f(r => get(r, c) != null && cmp(get(r, c), v) <= 0, c); }
    in(c, arr){ const s = new Set(arr || []); return this._f(r => s.has(get(r, c)), c); }
    is(c, v){ return this._f(r => v === null ? get(r, c) == null : get(r, c) === v, c); }
    not(c, op, v){ const q = new Query(this.t); q[op](c, v); const fn = q.f[0].fn; return this._f(r => !fn(r), c); }
    ilike(c, pat){ const re = new RegExp("^" + String(pat).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", "i"); return this._f(r => re.test(String(get(r, c) ?? "")), c); }
    like(c, pat){ return this.ilike(c, pat); }
    contains(c, v){ return this._f(r => { const x = get(r, c); return Array.isArray(x) ? [].concat(v).every(i => x.includes(i)) : false; }, c); }
    match(obj){ for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
    or(expr){
      const conds = expr.split(",").map(p => { const [c, op, ...rest] = p.split("."); return { c, op, v: rest.join(".") }; });
      return this._f(r => conds.some(({ c, op, v }) => { const x = get(r, c); if (op === "eq") return String(x) === v; if (op === "is") return v === "null" ? x == null : String(x) === v; if (op === "gte") return cmp(x, v) >= 0; if (op === "lte") return cmp(x, v) <= 0; return false; }), null);
    }
    filter(c, op, v){ return this[op] ? this[op](c, v) : this; }
    order(c, o = {}){ this.ord.push({ c, asc: o.ascending !== false }); return this; }
    limit(n){ this.lim = n; return this; }
    retry(){ return this; }   // présent dans le vrai client (nouveaux essais automatiques)
    range(a, b){ this.rng = [a, b]; return this; }
    single(){ this.one = "single"; return this; }
    maybeSingle(){ this.one = "maybe"; return this; }
    then(res, rej){ return Promise.resolve().then(() => this._run()).then(res, rej); }
    _run(){
      const t0 = performance.now();
      const db = load(); const t = this.t;
      if (!SCHEMA[t]){ const m = `relation public.${t} does not exist`; note("db-error", m); return { data: null, error: { message: m } }; }
      db[t] = db[t] || [];
      const colErr = checkCols(t, this.f.map(x => x.col).filter(Boolean).concat(this.ord.map(o => o.c)), `${this.op} ${t}`);
      if (colErr) return { data: null, error: colErr };
      const match = r => this.f.every(x => x.fn(r));
      let out;
      if (this.op === "insert" || this.op === "upsert"){
        const added = [];
        for (const v of this.vals){
          const e = checkCols(t, Object.keys(v), `${this.op} ${t}`); if (e) return { data: null, error: e };
          const row = { ...v };
          if (SCHEMA[t].includes("id") && !row.id) row.id = uuid();
          for (const c of ["created_at", "logged_at", "measured_at"]) if (SCHEMA[t].includes(c) && row[c] == null) row[c] = new Date().toISOString();
          if (this.op === "upsert"){
            const keys = this.conflict.split(",");
            const i = db[t].findIndex(r => keys.every(k => r[k] === row[k]));
            if (i >= 0){ db[t][i] = { ...db[t][i], ...row }; added.push(db[t][i]); continue; }
          }
          db[t].push(row); added.push(row);
        }
        save(db); out = added;
      } else if (this.op === "update"){
        const e = checkCols(t, Object.keys(this.patch), `update ${t}`); if (e) return { data: null, error: e };
        out = []; db[t] = db[t].map(r => { if (match(r)){ const n = { ...r, ...this.patch }; out.push(n); return n; } return r; }); save(db);
      } else if (this.op === "delete"){
        out = db[t].filter(match); db[t] = db[t].filter(r => !match(r)); save(db);
      } else {
        const ps = parseSelect(this.sel);
        const e = checkCols(t, ps.cols, `select ${t}`); if (e) return { data: null, error: e };
        let rows = expand(db, t, db[t], this.sel);
        for (const [rel, spec] of Object.entries(ps.rels)) if (spec.inner) rows = rows.filter(r => r[rel]);
        rows = rows.filter(match);
        for (const o of [...this.ord].reverse()) rows.sort((a, b) => (o.asc ? 1 : -1) * cmp(get(a, o.c), get(b, o.c)));
        const count = rows.length;
        if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
        else rows = rows.slice(0, 1000);                 // limite par défaut de Supabase
        if (this.lim != null) rows = rows.slice(0, this.lim);
        if (this.opts.head) return { data: null, count, error: null };
        out = rows; if (this.opts.count) { this._count = count; }
      }
      const ms = performance.now() - t0; if (ms > 150) note("slow-query", `${this.op} ${t} ${Math.round(ms)} ms`);
      if (this.one){
        if (out.length === 0) return this.one === "maybe" ? { data: null, error: null } : (note("single-empty", `${t}: .single() sans résultat`), { data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" } });
        if (out.length > 1 && this.op === "select"){ note("db-error", `${t}: .single() avec ${out.length} lignes`); return { data: null, error: { message: "multiple rows", code: "PGRST116" } }; }
        return { data: out[0], error: null };
      }
      return { data: (this.op === "select" || this.ret) ? out : (this.op === "insert" ? null : null), count: this._count, error: null };
    }
  }

  const uid = () => (load().__session || {}).id;
  const RPC = {
    award_xp: (a) => { const db = load(); db.xp_events = db.xp_events || []; const dup = a.p_related_key && db.xp_events.some(e => e.source === a.p_source && e.related_key === a.p_related_key); if (!dup){ db.xp_events.push({ id: uuid(), user_id: uid(), source: a.p_source, related_key: a.p_related_key || null, amount: a.p_amount || 0, created_at: new Date().toISOString() }); const p = (db.profiles || []).find(x => x.id === uid()); if (p) p.xp_total = (p.xp_total || 0) + (a.p_amount || 0); save(db); } return !dup; },
    get_friends_list: () => (load().__friends || []),
    // Calosport+ (schema_v92) : pas lancé par défaut, donc tout ouvert ; db.__plus pour un autre état
    my_plus: () => load().__plus || { launched: false, active: true },
    my_friend_code: (a) => { const db = load(); if (!db.__code || a.p_renew){ db.__code = db.__code ? "N3WC-0DE2".replace("0", "K") : "K7P4-X92M"; save(db); } return db.__code; }, delete_workout_comment: () => true,
    get_friends_weekly_xp: () => (load().__friends || []).filter(f => f.status === "accepted").map(f => ({ user_id: f.friend_id, weekly_xp: f.weekly_xp || 0 })),
    // chantier 79 : réglages dans profiles.friend_sees, séances cachées dans workouts.friends_hidden
    get_feed: (a) => { const db = load(); if (!a || !["self", "preview"].includes(a.p_scope)) return db.__feed || []; const me = db.profiles[0], own = a.p_scope === "self", sees = me.friend_sees || ["workouts", "loads", "records", "level"];
      return (db.workouts || []).filter(w => w.completed && (own || (!w.friends_hidden && sees.includes("workouts")))).sort((x, y) => x.scheduled_at < y.scheduled_at ? 1 : -1).slice(0, a.p_limit).map(w => ({ workout_id: w.id, user_id: me.id, full_name: me.full_name, username: me.username, scheduled_at: w.scheduled_at, duration_min: w.duration_min, calories_burned: w.calories_burned, muscle_groups: "Dos", exercise_names: (db.exercises || []).filter(e => e.workout_id === w.id).map(e => e.name).join(", "), volume_kg: own || sees.includes("loads") ? 1200 : null, records_count: own || sees.includes("records") ? 1 : null, reactions_count: 0, my_reaction: false, comments_count: 0 })); },
    get_friend_preview: () => { const p = load().profiles[0], s = p.friend_sees || []; return { username: p.username, full_name: p.full_name, xp_total: s.includes("level") ? p.xp_total || 0 : null, week_streak: s.includes("streak") ? 4 : null }; },
    get_friends_streaks: () => (load().__friends || []).filter(f => f.weeks).map(f => ({ user_id: f.friend_id, weeks: f.weeks })),
    set_past_workouts_hidden: (a) => { const db = load(); const l = db.workouts.filter(w => new Date(w.scheduled_at) < new Date(a.p_before) && !!w.friends_hidden !== a.p_hidden); l.forEach(w => { w.friends_hidden = a.p_hidden; }); save(db); return l.length; },
    search_users_by_username: (a) => (load().__friends || []).filter(f => (f.username || "").includes(a.p_query || "")).map(f => ({ id: f.friend_id, username: f.username, full_name: f.full_name })),
    // chantier 54 : blocages gardés dans __blocked ; la personne bloquée disparaît des amis, du fil et des envois reçus
    get_blocked_users: () => (load().__blocked || []),
    block_user: (a) => { const db = load(); const f = (db.__friends || []).find(x => x.friend_id === a.p_user_id); if (!f) return { ok: false, error: "Utilisateur introuvable." }; const nom = f.full_name || f.username; db.__friends = db.__friends.filter(x => x !== f); db.__feed = (db.__feed || []).filter(x => x.user_id !== a.p_user_id); db.__shared = (db.__shared || []).filter(x => x.sender_name !== nom); db.__sharedRec = (db.__sharedRec || []).filter(x => x.sender_name !== nom); db.__blocked = [{ user_id: a.p_user_id, name: f.full_name, username: f.username, blocked_at: new Date().toISOString() }].concat(db.__blocked || []); save(db); return { ok: true }; },
    // chantier 77 : encouragements dans __cheers = { received, sent }
    get_cheers: () => { const c = load().__cheers || {}; return { today: new Date().toISOString().slice(0, 10), received: c.received || [], sent: c.sent || [] }; },
    mark_cheers_seen: (a) => { const db = load(); ((db.__cheers || {}).received || []).forEach(c => { if (a.p_ids.includes(c.id)) c.seen = true; }); save(db); return null; },
    send_cheer: (a) => { const db = load(); const f = (db.__friends || []).find(x => x.friend_id === a.p_friend_id && x.status === "accepted"); if (!f) return { ok: false, error: "Cette personne n'est plus dans tes amis." }; const c = db.__cheers = db.__cheers || {}; c.sent = c.sent || []; if (c.sent.some(x => x.friend_id === a.p_friend_id && x.day === new Date().toISOString().slice(0, 10))) return { ok: true, already: true }; c.sent.push({ friend_id: a.p_friend_id, phrase: a.p_phrase, day: new Date().toISOString().slice(0, 10), created_at: new Date().toISOString() }); save(db); return { ok: true }; },
    unblock_user: (a) => { const db = load(); const n = (db.__blocked || []).length; db.__blocked = (db.__blocked || []).filter(x => x.user_id !== a.p_user_id); save(db); return db.__blocked.length < n; },
    send_friend_request: () => ({ ok: true }), accept_friend_request: () => true, delete_friendship: () => true,
    add_workout_comment: () => ({ ok: true }), get_workout_comments: () => [], toggle_workout_reaction: () => true,
    // défis entre amis (schema_v37) : stockés dans db.__challenges
    // défis d'équipe (schema_v82) : lignes toutes prêtes dans db.__teams ; absent = migration pas encore passée
    get_my_team_challenges: () => load().__teams || null,
    create_team_challenge: (a) => { const db = load(); (db.__teamCalls = db.__teamCalls || []).push(a); save(db); return uuid(); },
    create_challenge: (a) => { const db = load(); db.__challenges = db.__challenges || []; const fr = (db.__friends || []).filter(f => f.status === "accepted").map(f => f.friend_id); const ids = (a.p_friend_ids || []).filter(i => fr.includes(i)); if (!ids.length) throw new Error("Aucun ami valide à inviter"); const c = { id: uuid(), creator_id: uid(), title: a.p_title, metric: a.p_metric, start_date: a.p_start, end_date: a.p_end, parts: [{ user_id: uid(), status: "accepted" }, ...ids.map(i => ({ user_id: i, status: "invited" }))] }; db.__challenges.push(c); save(db); return c.id; },
    respond_challenge: (a) => { const db = load(); const tm = (db.__teams || []).find(x => x.id === a.p_challenge_id); if (tm){ if (a.p_accept) Object.assign(tm, tm.__after || {}); else db.__teams = db.__teams.filter(x => x !== tm); } const c = (db.__challenges || []).find(x => x.id === a.p_challenge_id); if (c){ if (a.p_accept) c.parts.forEach(p => { if (p.user_id === uid()) p.status = "accepted"; }); else c.parts = c.parts.filter(p => p.user_id !== uid()); } db.__challenges = (db.__challenges || []).filter(x => x.parts.length); save(db); return null; },
    delete_challenge: (a) => { const db = load(); if (db.__teams) db.__teams = db.__teams.filter(x => x.id !== a.p_challenge_id); db.__challenges = (db.__challenges || []).filter(x => !(x.id === a.p_challenge_id && x.creator_id === uid())); save(db); return null; },
    get_my_challenges: () => (load().__challenges || []).filter(c => c.parts.some(p => p.user_id === uid())).map(c => ({ id: c.id, title: c.title, metric: c.metric, start_date: c.start_date, end_date: c.end_date, creator_id: c.creator_id, creator_name: "Ami", my_status: c.parts.find(p => p.user_id === uid()).status, accepted_count: c.parts.filter(p => p.status === "accepted").length, invited_count: c.parts.filter(p => p.status === "invited").length })),
    get_challenge_scores: (a) => { const c = (load().__challenges || []).find(x => x.id === a.p_challenge_id); if (!c) throw new Error("défi introuvable"); const fr = load().__friends || []; return c.parts.map((p, i) => { const f = fr.find(x => x.friend_id === p.user_id) || {}; return { user_id: p.user_id, username: f.username || "moi", full_name: f.full_name || null, status: p.status, score: p.status === "accepted" ? (i * 3) % 7 : null }; }); },
    // séance à deux en direct (schema_v45) : db.__duo ; l'ami accepte tout seul et valide une série à chaque relecture
    duo_state: () => { const db = load(); const d = db.__duo; if (d && d.status === "invited" && d.polls++ >= 1){ d.status = "active"; } if (d && d.status === "active" && d.partner_sets.length < 6) d.partner_sets.unshift({ exercise: "Squat", set_number: d.partner_sets.length + 1, is_warmup: false, weight_kg: 60, reps: 8, at: new Date().toISOString() }); save(db); return { session: d ? { id: d.id, status: d.status, is_host: true, partner_name: d.partner_name, partner_sets: d.status === "active" ? d.partner_sets : [], ended_by_partner: false, my_count: d.my_count } : null, invites: db.__duoInvites || [] }; },
    duo_invite: (a) => { const db = load(); const f = (db.__friends || []).find(x => x.friend_id === a.p_friend_id && x.status === "accepted"); if (!f) throw new Error("Cette personne n'est pas dans tes amis"); db.__duo = { id: uuid(), status: "invited", partner_name: f.full_name || f.username || "Ami", partner_sets: [], polls: 0, my_count: 0 }; save(db); return db.__duo.id; },
    duo_respond: (a) => { const db = load(); db.__duoInvites = (db.__duoInvites || []).filter(i => i.id !== a.p_session_id); save(db); return null; },
    duo_add_set: () => { const db = load(); if (db.__duo && db.__duo.status === "active") db.__duo.my_count++; save(db); return null; },
    // chantier 29 : séances envoyées à un ami (envois gardés dans __sharedOut, reçus dans __shared)
    share_workout: (a) => { const db = load(); const fr = (db.__friends || []).filter(f => f.status === "accepted").map(f => f.friend_id); const ids = (a.p_friend_ids || []).filter(i => fr.includes(i)); if (!ids.length) throw new Error("Aucun ami valide"); db.__sharedOut = (db.__sharedOut || []).concat(ids.map(i => ({ to: i, kind: a.p_kind, title: a.p_title, payload: a.p_payload, with_weights: !!a.p_with_weights }))); save(db); return ids.length; },
    get_monthly_challenge_count: (a) => new Set((load().xp_events || []).filter(e => e.source === "monthly_join" && e.related_key === a.p_month).map(e => e.user_id)).size,
    get_shared_workouts: () => (load().__shared || []),
    // chantier 35 : liste de courses partagée (état dans __shopShare, invitations reçues dans __shopInvites, modifications reçues dans __shopOps)
    get_shopping_share: () => { const db = load(); return { share: db.__shopShare || null, invitations: db.__shopInvites || [] }; },
    shopping_share_invite: (a) => { const db = load(); const fr = (db.__friends || []).filter(f => f.status === "accepted"); const ids = (a.p_friend_ids || []).filter(i => fr.some(f => f.friend_id === i)); if (!ids.length) throw new Error("Aucun ami valide"); if (db.__shopShare && db.__shopShare.role === "member") throw new Error("Tu utilises déjà la liste d'un ami : quitte-la d'abord"); if (!db.__shopShare) db.__shopShare = { id: uuid(), role: "owner", owner_name: "Moi", items: JSON.parse(JSON.stringify(a.p_items || [])), version: 0, members: [], others: 0 }; ids.forEach(i => { if (!db.__shopShare.members.some(m => m.id === i)){ const f = fr.find(x => x.friend_id === i); db.__shopShare.members.push({ id: i, name: f.full_name || f.username, status: "invited" }); } }); save(db); return ids.length; },
    shopping_share_respond: (a) => { const db = load(); const inv = (db.__shopInvites || []).find(x => x.share_id === a.p_share_id); if (!inv) throw new Error("Invitation introuvable"); db.__shopInvites = db.__shopInvites.filter(x => x !== inv); if (a.p_accept) db.__shopShare = { id: inv.share_id, role: "member", owner_name: inv.owner_name, items: inv.items || [], version: 0, members: [], others: 1 }; save(db); return null; },
    __sim_shop_friend: (a) => { const db = load(); const s = db.__shopShare; if (s){ s.items.push(a.item); s.version++; (s.members || []).forEach(m => { m.status = "accepted"; }); } save(db); return null; },   // test : l'ami modifie la liste de son côté
    shopping_share_leave: () => { const db = load(); const s = db.__shopShare; if (s && s.role === "owner"){ const mp = (db.meal_plans || []).find(x => x.user_id === uid()); if (mp) mp.shopping = s.items; else (db.meal_plans = db.meal_plans || []).push({ user_id: uid(), plan: {}, shopping: s.items, updated_at: new Date().toISOString() }); } db.__shopShare = null; save(db); return null; },
    shopping_share_apply: (a) => { const db = load(); const s = db.__shopShare; if (!s) throw new Error("Liste partagée introuvable"); db.__shopOpIds = db.__shopOpIds || []; db.__shopOps = db.__shopOps || []; let list = s.items; (a.p_ops || []).forEach(o => { if (o.id && db.__shopOpIds.includes(o.id)) return; if (o.id) db.__shopOpIds.push(o.id); db.__shopOps.push(o);
        if (o.op === "set"){ list = list.filter(x => x.k !== o.item.k); list.push(o.item); }
        else if (o.op === "merge"){ const c = list.find(x => x.k === o.item.k && !x.m); if (c){ c.g = (c.g || 0) + (o.item.g || 0); c.c = false; } else list.push({ ...o.item, c: false }); }
        else if (o.op === "check") list.forEach(x => { if (x.k === o.k) x.c = !!o.c; });
        else if (o.op === "remove") list = list.filter(x => x.k !== o.k);
        else if (o.op === "remove_checked") list = list.filter(x => !x.c);
        else if (o.op === "clear") list = [];
        else if (o.op === "replace_auto") list = list.filter(x => x.m).concat(o.items || []); });
      s.items = list; s.version++; save(db); return { items: list, version: s.version }; },
    mark_shared_workout_copied: (a) => { const db = load(); (db.__shared || []).forEach(x => { if (x.id === a.p_id) x.copied_at = new Date().toISOString(); }); save(db); return null; },
    delete_shared_workout: (a) => { const db = load(); db.__shared = (db.__shared || []).filter(x => x.id !== a.p_id); save(db); return null; },
    // chantier 42 : recettes envoyées à un ami (envois gardés dans __sharedRecOut, reçus dans __sharedRec)
    share_recipe: (a) => { const db = load(); const fr = (db.__friends || []).filter(f => f.status === "accepted").map(f => f.friend_id); const ids = (a.p_friend_ids || []).filter(i => fr.includes(i)); if (!ids.length) throw new Error("Aucun ami valide"); if (!(a.p_payload && a.p_payload.items && a.p_payload.items.length)) throw new Error("Aucun ingrédient à envoyer"); db.__sharedRecOut = (db.__sharedRecOut || []).concat(ids.map(i => ({ to: i, title: a.p_title, payload: a.p_payload }))); save(db); return ids.length; },
    get_shared_recipes: () => (load().__sharedRec || []),
    mark_shared_recipe_copied: (a) => { const db = load(); (db.__sharedRec || []).forEach(x => { if (x.id === a.p_id) x.copied_at = new Date().toISOString(); }); save(db); return null; },
    delete_shared_recipe: (a) => { const db = load(); db.__sharedRec = (db.__sharedRec || []).filter(x => x.id !== a.p_id); save(db); return null; },
    duo_end: () => { const db = load(); if (db.__duo) db.__duo.status = "ended"; save(db); return null; },
    delete_user: () => { const db = load(); db.__deleted = true; save(db); return null; },
  };

  const client = {
    from: (t) => new Query(t),
    rpc: async (name, args) => { if (!RPC[name]){ note("db-error", `rpc ${name} inconnue`); return { data: null, error: { message: "function not found" } }; } try { return { data: RPC[name](args || {}), error: null }; } catch(e){ note("db-error", `rpc ${name}: ${e.message}`); return { data: null, error: e }; } },
    auth: {
      getSession: async () => { const s = load().__session; return { data: { session: s && !s.signedOut ? { user: s, access_token: "sim" } : null } }; },
      getUser: async () => { const s = load().__session; return { data: { user: s && !s.signedOut ? s : null } }; },
      onAuthStateChange: (cb) => ({ data: { subscription: { unsubscribe(){} } } }),
      signInWithPassword: async () => { const db = load(); if (db.__session) db.__session.signedOut = false; save(db); return { data: { session: {} }, error: null }; },
      signUp: async ({ email, options }) => { const db = load(); db.__session = db.__session || { ...(db.__pending || { id: uuid() }), email };
        // comme le déclencheur handle_new_user de la vraie base : un profil vide est créé à l'inscription
        db.profiles = db.profiles || []; if (!db.profiles.some(p => p.id === db.__session.id)) db.profiles.push({ id: db.__session.id, full_name: options && options.data ? options.data.full_name : null, created_at: new Date().toISOString(), onboarding_completed: false, xp_total: 0 });
        save(db); return { data: { user: db.__session, session: { user: db.__session } }, error: null }; },
      signInWithOAuth: async () => ({ data: {}, error: null }),
      signOut: async () => { const db = load(); if (db.__session) db.__session.signedOut = true; save(db); return { error: null }; },
      updateUser: async () => ({ data: {}, error: null }),
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
    },
    storage: { from: () => ({
      list: async () => ({ data: [], error: null }), remove: async () => ({ data: [], error: null }),
      upload: async () => ({ data: { path: "sim" }, error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" } }),
    }) },
  };
  window.supabase = { createClient: () => client };
})();
