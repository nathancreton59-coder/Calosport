// Outils communs aux nouveautés de Calosport+ (1er janv. 2027) : fenêtre, petits messages, réglages gardés sur l'appareil.
// Chargé dans le <head> juste après plus.js sur sport, recettes, calories et progress.
// Dans ces fenêtres, tous les textes passent par t() (translate="no") et tout texte saisi par escHtml().
(function(){
  let cur = null;
  // Fenêtre par-dessus la page. opts.full : plein écran sur téléphone. Rend l'élément <dialog>.
  // Un élément data-close la ferme. opts.guard() === false empêche de la fermer.
  window.pdOpen = function(html, label, opts = {}){
    if (cur){ cur.dataset.replaced = "1"; cur.remove(); }
    const d = document.createElement("dialog");
    d.className = "pd" + (opts.full ? " pd-full" : "") + (opts.cls ? " " + opts.cls : "");
    d.setAttribute("translate", "no"); d.setAttribute("aria-label", label);
    d.innerHTML = html;
    const ok = () => !opts.guard || opts.guard() !== false;
    d.addEventListener("click", e => {
      if (e.target.closest("[data-close]")){ if (ok()) d.close(); }
      else if (e.target === d && !opts.full && ok()) d.close();
    });
    d.addEventListener("cancel", e => { if (!ok()) e.preventDefault(); });
    d.addEventListener("close", () => { d.remove(); if (cur === d) cur = null; if (opts.onClose) opts.onClose(); });
    document.body.appendChild(d);
    cur = d; d.showModal();
    return d;
  };
  window.pdClose = () => { if (cur) cur.close(); };
  window.pdX = () => `<button type="button" class="pd-x" data-close aria-label="${t("Fermer")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`;
  // Choix exclusifs : items = [[valeur, libellé, petite ligne]]
  window.pdChips = (name, items, value, label) => `<div class="pd-chips" role="group" aria-label="${escHtml(label || "")}">${items.map(([v, l, s]) =>
    `<button type="button" class="pd-chip" data-${name}="${escHtml(String(v))}" aria-pressed="${String(v) === String(value)}"><b>${escHtml(l)}</b>${s ? `<small>${escHtml(s)}</small>` : ""}</button>`).join("")}</div>`;
  window.pdToast = function(msg){
    document.querySelectorAll(".pd-toast").forEach(e => e.remove());
    const el = document.createElement("div");
    el.className = "pd-toast"; el.setAttribute("role", "status"); el.setAttribute("translate", "no"); el.textContent = msg;
    document.body.appendChild(el); setTimeout(() => el.remove(), 4200);
  };
  // Réglages d'une nouveauté : localStorage calosport-<nom>-<id> (chaque nom est dans PRIVATE_KEYS d'offline.js)
  const key = name => "calosport-" + name + "-" + (currentUser ? currentUser.id : "x");
  window.pdRead = name => { try { return JSON.parse(localStorage.getItem(key(name)) || "null"); } catch (e){ return null; } };
  window.pdWrite = (name, v) => { try { v == null ? localStorage.removeItem(key(name)) : localStorage.setItem(key(name), JSON.stringify(v)); return true; } catch (e){ return false; } };
  // Lecture complète, 1 000 lignes à la fois. make() rend une requête neuve. null = lecture incomplète : ne rien en conclure.
  window.pdAll = async function(make){
    const out = [];
    for (let from = 0; from < 50000; from += 1000){
      const { data, error } = await make().range(from, from + 999);
      if (error || !data) return null;
      out.push(...data);
      if (data.length < 1000) break;
    }
    return out;
  };
  // Une liste d'identifiants par paquets (adresse trop longue sinon)
  window.pdIn = async function(ids, make){
    const parts = [];
    for (let i = 0; i < ids.length; i += 80) parts.push(ids.slice(i, i + 80));
    const res = await Promise.all(parts.map(p => pdAll(() => make(p))));
    return res.some(r => !r) ? null : res.flat();
  };

  const st = document.createElement("style");
  st.id = "pd-style";
  st.textContent = `
    .pd{ box-sizing:border-box; width:100%; max-width:min(520px, calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow:auto; overscroll-behavior:contain; padding:20px 18px 18px;
      border:1px solid var(--line); border-radius:22px; background:var(--surface); color:var(--text); font-family:'Work Sans', system-ui, sans-serif; font-size:14.5px; line-height:1.5; }
    .pd::backdrop{ background:var(--overlay, rgba(20,26,21,.55)); }
    .pd *{ box-sizing:border-box; } .pd [hidden]{ display:none !important; }
    .pd h2{ font-family:'Fraunces', serif; font-size:21px; line-height:1.25; margin:0 44px 6px 0; }
    .pd h3{ font-size:14px; font-weight:700; margin:18px 0 8px; }
    .pd p{ margin:0 0 10px; } .pd .sub, .pd small{ color:var(--text-muted); font-size:13px; }
    .pd-x{ float:right; width:44px; height:44px; margin:-8px -8px 0 0; display:grid; place-items:center; border:0; border-radius:50%; background:transparent; color:var(--text); cursor:pointer; }
    .pd-chips{ display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; }
    .pd-chip{ flex:1 1 84px; min-width:0; min-height:48px; padding:8px 10px; border-radius:14px; border:1px solid var(--line); background:var(--bg); color:var(--text); font:inherit; font-size:13.5px; line-height:1.3; cursor:pointer; overflow-wrap:anywhere; }
    .pd-chip b, .pd-chip small{ display:block; } .pd-chip small{ font-size:12px; }
    .pd-chip[aria-pressed=true]{ border-color:var(--lime); box-shadow:inset 0 0 0 1px var(--lime); }
    .pd-list{ list-style:none; margin:10px 0; padding:0; border-top:1px solid var(--line); }
    .pd-list li{ display:flex; gap:10px; align-items:center; justify-content:space-between; min-height:44px; padding:8px 0; border-bottom:1px solid var(--line); }
    .pd-list li > span:first-child{ flex:1 1 auto; min-width:0; overflow-wrap:anywhere; } .pd-list li > :last-child:not(:first-child){ flex-shrink:0; text-align:right; }
    .pd-list small{ display:block; } .pd-list li.off > span{ color:var(--text-muted); } .pd-list li.off > span:first-child{ text-decoration:line-through; }
    .pd-note{ padding:11px 13px; margin:12px 0; border-radius:14px; background:color-mix(in srgb, var(--lime) 10%, transparent); font-size:13.5px; }
    .pd-note.warn{ background:color-mix(in srgb, var(--gold) 16%, transparent); }
    .pd-act{ display:flex; gap:10px; flex-wrap:wrap; margin-top:16px; }
    .pd-btn{ flex:1 1 auto; min-height:46px; padding:0 18px; border-radius:999px; border:1px solid var(--line); background:transparent; color:var(--text); font:700 14px/1.25 'Work Sans', system-ui, sans-serif; cursor:pointer; }
    .pd-btn.ok{ background:var(--lime); border-color:var(--lime); color:var(--on-accent, #fff); }
    .pd-btn.small{ flex:0 0 auto; min-height:38px; padding:0 14px; font-size:13px; }
    .pd-btn:disabled{ opacity:.5; cursor:default; }
    .pd button:focus-visible, .pd input:focus-visible, .pd select:focus-visible, .pdc button:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
    .pd label.f{ display:block; margin:12px 0; } .pd label.f > span{ display:block; font-weight:600; font-size:13px; margin-bottom:5px; }
    .pd input[type=text], .pd input[type=search], .pd input[type=number], .pd input[type=time], .pd input[type=date], .pd label.f select{ width:100%; min-height:46px; padding:8px 12px; border:1px solid var(--line); border-radius:12px; background:var(--bg); color:var(--text); font:inherit; font-size:16px; }
    .pd-step{ display:inline-flex; align-items:center; gap:6px; } .pd-step b{ min-width:30px; text-align:center; }
    .pd-step button{ width:40px; height:40px; border-radius:50%; border:1px solid var(--line); background:var(--bg); color:var(--text); font-size:19px; cursor:pointer; } .pd-step button:disabled{ opacity:.4; }
    .pd-table{ width:100%; border-collapse:collapse; margin:12px 0; font-size:13.5px; font-variant-numeric:tabular-nums; }
    .pd-table th, .pd-table td{ padding:9px 4px; border-bottom:1px solid var(--line); text-align:right; vertical-align:top; } .pd-table th[scope=row], .pd-table tr > :first-child{ text-align:left; font-weight:600; overflow-wrap:anywhere; }
    .pd-table thead th{ font-size:12.5px; color:var(--text-muted); } .pd-table .d{ display:block; font-size:12px; color:var(--text-muted); } .pd-table .d.up{ color:var(--lime); font-weight:700; }
    .pdc{ background:var(--surface); border:1px solid var(--line); border-radius:18px; padding:15px 16px; margin-bottom:16px; color:var(--text); font-size:14px; line-height:1.5; }
    .pdc-t{ font-weight:700; font-size:15px; } .pdc p{ margin:4px 0 10px; color:var(--text-muted); font-size:13.5px; } .pdc .pd-act{ margin-top:10px; }
    @media (max-width: 600px){ .pd-full{ max-width:100vw; width:100vw; height:100dvh; max-height:100dvh; margin:0; border:0; border-radius:0; padding:calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)); } }
    .pd-toast{ position:fixed; left:50%; transform:translateX(-50%); bottom:calc(92px + env(safe-area-inset-bottom, 0px)); z-index:9100; box-sizing:border-box; width:max-content; max-width:calc(100vw - 32px);
      padding:12px 18px; border-radius:16px; background:var(--text); color:var(--bg); font:600 14px/1.4 'Work Sans', system-ui, sans-serif; box-shadow:0 8px 24px rgba(0,0,0,.25); }`;
  document.head.appendChild(st);
})();
