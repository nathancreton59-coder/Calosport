// Chantier 45 : « Merci d'avoir rejoint Calosport »
// Écran de remerciement affiché une seule fois par compte, à la fin de l'onboarding (onboarding.html),
// juste avant d'arriver sur l'accueil où démarre le tuto (tuto.js). Comptes Google compris :
// ils passent par consent.html puis par l'onboarding.
// « Une seule fois » : seulement si le profil n'était pas encore terminé à l'ouverture de la page
// (profiles.onboarding_completed = false) et si l'appareil ne l'a pas déjà montré (localStorage).
// Pas de migration, rien d'enregistré en base.
(function(){
  const KEY = "calosport-merci-";   // + id du compte
  let firstTime = null;              // null = pas encore vérifié

  // Vérifié au chargement de la page, avant que l'onboarding ne passe le profil à « terminé »
  async function check(){
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) return;
      try { if (localStorage.getItem(KEY + session.user.id)) { firstTime = false; return; } } catch(e){}
      const { data, error } = await supabaseClient.from("profiles").select("onboarding_completed").eq("id", session.user.id).single();
      firstTime = !error && !!data && !data.onboarding_completed;
      window.__merciUser = session.user.id;
    } catch(e){ firstTime = false; }
  }
  const ready = check();

  function injectStyles(){
    if (document.getElementById("merci-css")) return;
    const s = document.createElement("style");
    s.id = "merci-css";
    s.textContent = `
      .merci-overlay{ position:fixed; inset:0; z-index:9999; background:var(--bg); display:flex; align-items:flex-start; justify-content:center; padding:24px 16px; overflow-y:auto; animation:merciIn .35s ease; }
      .merci-card{ width:100%; max-width:440px; margin:auto 0;   /* centré, mais jamais coupé en haut sur un petit écran */ background:var(--surface); border:1px solid var(--line); border-radius:26px; padding:34px 26px 28px; text-align:center; box-sizing:border-box; }
      .merci-logo{ width:76px; height:76px; border-radius:20px; display:block; margin:0 auto 18px; }
      .merci-eyebrow{ font-size:12px; letter-spacing:0.14em; text-transform:uppercase; color:var(--lime); font-weight:700; margin-bottom:10px; }
      .merci-card h1{ font-family:'Fraunces',serif; font-size:26px; line-height:1.25; margin:0 0 14px; color:var(--text); }
      .merci-card p{ font-size:14.5px; line-height:1.6; color:var(--text-muted); margin:0 0 12px; }
      .merci-list{ list-style:none; padding:0; margin:18px 0 24px; text-align:left; display:grid; gap:10px; }
      .merci-list li{ background:var(--bg); border:1px solid var(--line); border-radius:14px; padding:11px 14px; font-size:13.5px; color:var(--text); }
      .merci-go{ width:100%; min-height:48px; border:none; border-radius:999px; background:var(--lime); color:var(--on-accent); font-family:'Work Sans',sans-serif; font-size:15.5px; font-weight:700; cursor:pointer; }
      .merci-go:focus-visible{ outline:3px solid var(--gold); outline-offset:3px; }
      @keyframes merciIn{ from{ opacity:0; transform:translateY(8px); } to{ opacity:1; transform:none; } }
      @media (prefers-reduced-motion: reduce){ .merci-overlay{ animation:none; } }
    `;
    document.head.appendChild(s);
  }

  // Appelé par onboarding.html après l'enregistrement du profil. Va ensuite vers `next` (index.html).
  window.showMerciThenGo = async function(next){
    const go = () => { window.location.href = next; };
    try { await Promise.race([ready, new Promise(r => setTimeout(r, 1500))]); } catch(e){}
    if (!firstTime) return go();
    try { localStorage.setItem(KEY + window.__merciUser, "1"); } catch(e){}
    injectStyles();
    const o = document.createElement("div");
    o.className = "merci-overlay";
    o.setAttribute("role", "dialog");
    o.setAttribute("aria-modal", "true");
    o.setAttribute("aria-labelledby", "merci-title");
    o.innerHTML = `
      <div class="merci-card">
        <img class="merci-logo" src="calosport-icon-192.png" alt="">
        <div class="merci-eyebrow">Bienvenue</div>
        <h1 id="merci-title">Merci d'avoir rejoint Calosport <span aria-hidden="true">💚</span></h1>
        <p>Ça nous fait vraiment plaisir de t'avoir avec nous.</p>
        <p>Tes objectifs sont prêts. On t'accompagne repas après repas, séance après séance, à ton rythme.</p>
        <ul class="merci-list">
          <li class="only-nut">🍽️ Note tes repas en quelques secondes</li>
          <li class="only-sport">🏋️ Suis tes séances et tes progrès</li>
          <li>🎯 Avance vers ton objectif, sans pression</li>
        </ul>
        <button type="button" class="merci-go" id="merci-go">C'est parti !</button>
      </div>`;
    document.body.appendChild(o);
    const btn = o.querySelector("#merci-go");
    btn.addEventListener("click", go);
    btn.focus();
    document.addEventListener("keydown", e => { if (e.key === "Escape") go(); });
  };
})();
