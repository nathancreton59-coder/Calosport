// Rappels proposés au bon moment : juste après le premier repas ou la première séance terminée, puis une seule autre fois
// (sur l'accueil, 7 jours plus tard au moins). Chargé par index, calories et sport.
// Rien si les rappels marchent déjà ici, si le navigateur les refuse, ou sur un iPhone où l'appli n'est pas installée
// (install-prompt.js s'en occupe). Mémoire : localStorage calosport-rappels-ask-<id> = { n, at }. Rien d'autre d'enregistré.
(function(){
  const KEY = "calosport-rappels-ask-", WAIT = 7 * 86400000;
  const T = s => typeof window.t === "function" ? window.t(s) : s;
  const key = () => KEY + currentUser.id;
  const read = () => { try { return JSON.parse(localStorage.getItem(key())) || { n: 0, at: 0 }; } catch (e){ return { n: 0, at: 0 }; } };
  const note = n => { try { localStorage.setItem(key(), JSON.stringify({ n, at: Date.now() })); } catch (e){} };
  const allowed = () => { const s = read(); return !s.n || (s.n === 1 && Date.now() - s.at > WAIT); };
  const busy = () => document.hidden || document.querySelector("dialog[open], .more-overlay.open, .quick-overlay.open, .modal-overlay.open, .celebrate-banner, #install-pop, #live-overlay.open");
  let running = false;

  async function possible(){
    if (typeof currentUser === "undefined" || !currentUser || !navigator.onLine || !allowed()) return false;
    if (!pushSupported() || Notification.permission === "denied") return false;
    return !(Notification.permission === "granted" && await pushCurrentSubscription().catch(() => null));
  }
  async function propose(kind){
    if (running || document.getElementById("steps-pop")) return;
    running = true;
    try {
      if (!await possible()) return;
      if (window.tutoFinished) await window.tutoFinished;
      await new Promise(r => setTimeout(r, 1800));
      for (let i = 0; busy(); i++){ if (i > 200) return; await new Promise(r => setTimeout(r, 1500)); }
      if (allowed()) show(kind);
    } finally { running = false; }
  }
  function show(kind){
    if (!document.getElementById("steps-css")){
      const st = document.createElement("style"); st.id = "steps-css";
      st.textContent = `
      #steps-pop{ position:fixed; z-index:45; left:12px; right:12px; bottom:calc(84px + env(safe-area-inset-bottom)); max-width:440px; margin:0 auto; padding:18px;
        background:var(--surface); color:var(--text); border:1px solid var(--line); border-radius:22px; box-shadow:0 14px 40px rgba(0,0,0,.28); font-family:'Work Sans',sans-serif; }
      #steps-pop b{ display:block; font:700 20px/1.25 'Fraunces',serif; }
      #steps-pop p{ margin:6px 0 0; font-size:14.5px; line-height:1.5; color:var(--text-muted); }
      #steps-pop div{ display:flex; gap:10px; margin-top:14px; }
      #steps-pop button{ flex:1; min-height:46px; border-radius:999px; border:1px solid var(--line); background:none; color:var(--text); font:700 14px 'Work Sans',sans-serif; cursor:pointer; }
      #steps-pop button.ok{ background:var(--lime); border-color:var(--lime); color:var(--on-accent); }
      #steps-pop button:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
      @media (min-width: 769px){ #steps-pop{ left:auto; right:24px; bottom:24px; margin:0; width:400px; } }`;
      document.head.appendChild(st);
    }
    const box = document.createElement("div");
    box.id = "steps-pop"; box.setAttribute("role", "region"); box.setAttribute("aria-label", T("Rappels"));
    const title = kind === "meal" ? "Premier repas noté 🎉" : kind === "workout" ? "Première séance terminée 🎉" : "Un petit rappel au bon moment ?";
    box.innerHTML = `<b>${T(title)}</b><p>${T("Calosport peut te prévenir si tu oublies : 3 rappels par jour au plus, et tu choisis lesquels dans Réglages.")}</p>
      <div><button type="button" class="no">${T("Pas maintenant")}</button><button type="button" class="ok">${T("Me prévenir")}</button></div>`;
    note(read().n + 1);
    box.querySelector(".no").onclick = () => box.remove();
    box.querySelector(".ok").onclick = async e => {
      e.target.disabled = true;
      try {
        await pushEnable();   // demande l'autorisation du navigateur, seulement sur cet appui
        const { error } = await supabaseClient.from("profiles").update({ notifications_enabled: true }).eq("id", currentUser.id);
        if (error) throw error;
        note(2);
        box.innerHTML = `<b>${T("C'est activé ✓")}</b><p>${T("Tu peux changer d'avis quand tu veux dans Réglages → Notifications.")}</p>`;
        setTimeout(() => box.remove(), 4000);
      } catch (err){ box.remove(); if (typeof appAlert === "function") appAlert(T(err.message || String(err))); }
    };
    document.body.appendChild(box);
  }

  // Un repas vient d'être ajouté : est-ce le tout premier ? (une petite lecture, seulement tant que rien n'a été proposé)
  async function first(table, kind){
    if (!await possible() || read().n) return;
    let q = supabaseClient.from(table).select(table === "meals" ? "id, logged_at" : "id").eq("user_id", currentUser.id);
    if (table === "workouts") q = q.eq("completed", true);
    const { data, error } = await q.limit(20);
    if (error || !data || !data.length) return;
    // premier repas = tout ce qui est noté date de moins de 15 min (un repas peut avoir plusieurs aliments)
    const isFirst = table === "workouts" ? data.length === 1 : data.length < 20 && data.every(r => Math.abs(Date.now() - new Date(r.logged_at)) < 15 * 60000);
    propose(isFirst ? kind : "later");
  }
  document.addEventListener("calosport-auth-ready", start);
  function start(){
    if (start.done) return; start.done = true;
    const from = supabaseClient.from.bind(supabaseClient);
    supabaseClient.from = table => {
      const q = from(table);
      if (table === "meals"){ const ins = q.insert.bind(q); q.insert = (...a) => { setTimeout(() => first("meals", "meal").catch(() => {}), 1500); return ins(...a); }; }
      return q;
    };
    const xp = window.awardXp;
    if (typeof xp === "function") window.awardXp = function(source){ if (source === "workout_completed") setTimeout(() => first("workouts", "workout").catch(() => {}), 1500); return xp.apply(this, arguments); };
    // Accueil : comptes qui notent déjà mais n'ont jamais eu la proposition, et seconde proposition
    if (/(\/|index\.html)$/.test(location.pathname)) setTimeout(async () => {
      if (!await possible()) return;
      for (const table of ["meals", "workouts"]){
        const { data } = await supabaseClient.from(table).select("id").eq("user_id", currentUser.id).limit(1);
        if (data && data.length) return propose("later");
      }
    }, 5000);
  }
})();
