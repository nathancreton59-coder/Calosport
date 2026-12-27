// « Signaler » (chantier 88) : un bug, une personne ou un contenu, une idée, autre chose, sans quitter l'appli.
// Chargé par settings.html et social.html, après tech-info.js. openReport() ; depuis Social : openReport({ userId | commentId, … }).
//
// Le message part par la RPC send_report (schema_v87), puis arrive par mail (fonction Supabase « send-reports »).
// Hors ligne : il attend dans la file d'offline.js ; son numéro (p_id) empêche tout doublon. Si le serveur le refuse au
// retour du réseau, offline.js le met de côté et il est repris dans la fenêtre à la prochaine ouverture.
// La personne signalée n'est jamais prévenue : ne rien afficher qui le lui laisse deviner.
(function(){
  const MAIL = "contact@calosport.fr", MAX = 1500, MIN = 5;
  const KINDS = [["bug", "🐞", "Un bug"], ["person", "👤", "Une personne ou un contenu"], ["idea", "💡", "Une idée"], ["other", "💬", "Autre chose"]];
  const drafts = {};                 // texte pas encore envoyé, gardé tant que la page est ouverte
  let box = null, cur = null, sending = false, opener = null;
  const $ = (id) => document.getElementById(id);
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : offlineUndo.uuid();
  const clean = (s) => String(s || "").replace(/\r\n?/g, "\n").trim();

  function build(){
    const st = document.createElement("style");
    st.textContent = `
      .rep-overlay{ display:none; position:fixed; inset:0; z-index:7000; align-items:center; justify-content:center; padding:16px; box-sizing:border-box; background:var(--overlay, rgba(20,26,21,.55)); }
      .rep-overlay.open{ display:flex; }
      .rep-sheet{ width:100%; max-width:480px; max-height:100%; overflow-y:auto; overscroll-behavior:contain; box-sizing:border-box; padding:22px 20px; border:1px solid var(--line); border-radius:24px;
        background:var(--bg); color:var(--text); font-family:'Work Sans', system-ui, sans-serif; box-shadow:0 20px 50px rgba(0,0,0,.25); }
      .rep-sheet:focus{ outline:none; }
      .rep-sheet h2{ margin:0 0 14px; font-family:'Fraunces'; font-weight:700; font-size:21px; line-height:1.25; }
      .rep-text, .rep-sub{ font-size:14px; line-height:1.55; color:var(--text-muted); }
      .rep-text{ margin:0 0 14px; } .rep-sub{ display:block; margin-top:3px; font-size:13px; font-weight:400; }
      .rep-about, .rep-note{ margin:0 0 14px; padding:12px 14px; border:1px solid var(--line); border-radius:14px; background:var(--surface); font-size:14px; line-height:1.5; overflow-wrap:anywhere; }
      .rep-quote{ display:block; margin-top:4px; color:var(--text-muted); white-space:pre-line; }
      .rep-kinds{ display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; margin:0 0 14px; padding:0; border:0; min-width:0; }
      .rep-kinds legend, .rep-label{ display:block; margin:0 0 6px; padding:0; font-size:13px; font-weight:600; }
      .rep-kind{ position:relative; display:flex; align-items:center; gap:8px; min-height:50px; padding:8px 12px; box-sizing:border-box; border:1px solid var(--line); border-radius:14px; background:var(--surface);
        font-size:14px; font-weight:600; line-height:1.3; cursor:pointer; overflow-wrap:anywhere; }
      .rep-kind input{ position:absolute; opacity:0; inset:0; width:100%; height:100%; margin:0; cursor:pointer; }
      .rep-kind:has(:checked){ background:var(--lime-dim); border-color:var(--lime); }
      .rep-kind:has(:focus-visible){ outline:2px solid var(--lime); outline-offset:2px; }
      .rep-field{ margin-bottom:14px; }
      .rep-field textarea, .rep-field select{ display:block; width:100%; box-sizing:border-box; padding:11px 13px; border:1px solid var(--line); border-radius:14px; background:var(--surface); color:var(--text);
        font-family:inherit; font-size:16px; line-height:1.5; }
      .rep-field select{ min-height:46px; } .rep-field textarea{ min-height:110px; resize:vertical; }
      .rep-check{ display:flex; align-items:flex-start; gap:12px; min-height:44px; padding:8px 0; box-sizing:border-box; font-size:14.5px; font-weight:600; line-height:1.4; cursor:pointer; }
      .rep-check input{ flex:none; width:22px; height:22px; margin:0; accent-color:var(--lime); }
      .rep-err{ margin:8px 0 0; color:var(--flame); font-size:14px; font-weight:600; line-height:1.45; } .rep-err:empty{ display:none; } .rep-err a{ color:inherit; }
      .rep-actions{ display:flex; gap:10px; margin-top:16px; }
      .rep-actions button{ flex:1; min-height:48px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--surface); color:var(--text); font:inherit; font-size:14.5px; font-weight:700; cursor:pointer; }
      .rep-actions .main{ background:var(--lime); border-color:var(--lime); color:var(--on-accent, #fff); }
      .rep-actions button:disabled{ opacity:.55; cursor:default; }
      .rep-overlay :is(button, textarea, select, .rep-check input):focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
      @media (max-width: 380px){ .rep-kinds{ grid-template-columns:minmax(0, 1fr); } }`;
    document.head.appendChild(st);
    box = document.createElement("div");
    box.className = "rep-overlay"; box.id = "report-overlay";
    box.innerHTML = `<div class="rep-sheet" role="dialog" aria-modal="true" aria-labelledby="rep-title" tabindex="-1"></div>`;
    document.body.appendChild(box);
    let down = null;   // un texte sélectionné en glissant hors de la fenêtre ne doit pas la fermer
    box.addEventListener("pointerdown", e => { down = e.target; });
    box.addEventListener("click", e => { if (e.target === box && down === box) close(); });
    box.addEventListener("keydown", e => {
      if (e.key === "Escape"){ e.stopPropagation(); close(); return; }
      if (e.key !== "Tab") return;
      const all = [...box.querySelectorAll("button, input, textarea, select, a[href]")].filter(x => !x.disabled && x.getClientRects().length && !(x.type === "radio" && !x.checked));
      const first = all[0], end = all[all.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || !all.includes(a))){ e.preventDefault(); end.focus(); }
      else if (!e.shiftKey && a === end){ e.preventDefault(); first.focus(); }
    });
  }
  const sheet = () => box.firstElementChild;

  function keepDraft(){
    if (!cur || !$("rep-msg")) return;
    drafts[cur.key] = { message: $("rep-msg").value, kind: kind(), reply: $("rep-reply").checked, block: !!($("rep-block") && $("rep-block").checked) };
  }
  function close(){
    if (sending || !box) return;
    keepDraft();
    box.classList.remove("open");
    document.documentElement.style.overflow = "";
    cur = null;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }
  const kind = () => { if (cur.userId || cur.commentId) return "person"; const r = box.querySelector("[name=rep-kind]:checked"); return r ? r.value : ""; };

  // o : { userId, query } ou { commentId, comment }, avec name ; blocked = déjà bloquée ; done(bloquée) après un envoi
  window.openReport = async function(o){
    if (!box) build();
    if (box.classList.contains("open")) return;
    opener = document.activeElement;
    cur = Object.assign({ key: "" }, o || {}, { id: newId() });
    cur.key = cur.userId || cur.commentId || "";
    box.classList.add("open");
    document.documentElement.style.overflow = "hidden";
    form(null);
    sheet().scrollTop = 0; sheet().focus();
    // Message refusé au retour du réseau : on le rend, pour qu'il puisse être corrigé ou renvoyé
    if (cur.key) return;
    const mine = cur, back = (await offlineReports.list())[0];
    if (back && cur === mine && !clean($("rep-msg").value)) form(back);
  };

  function form(back){
    const target = cur.userId || cur.commentId;
    const draft = back ? { message: back.args.p_message, kind: back.args.p_kind, reply: back.args.p_wants_reply } : drafts[cur.key] || {};
    cur.back = back || null;
    const check = (id, label, sub, on) => `<label class="rep-check"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span>${t(label)}<span class="rep-sub" id="${id}-sub">${sub ? t(sub) : ""}</span></span></label>`;
    sheet().innerHTML = `
      <h2 id="rep-title">${t(cur.commentId ? "Signaler un commentaire" : cur.userId ? "Signaler une personne" : "Signaler")}</h2>
      ${back ? `<div class="rep-note" role="status">${t("Ce message n'est pas parti :")} <span id="rep-why"></span> ${t("Tu peux le corriger et le renvoyer.")}</div>` : ""}
      ${target ? `<div class="rep-about"><b id="rep-who" translate="no"></b><span class="rep-quote" id="rep-quote" translate="no"></span></div>
        <p class="rep-text">${t("Cette personne ne saura pas que tu l'as signalée.")}</p>`
      : `<fieldset class="rep-kinds"><legend>${t("De quoi s'agit-il ?")}</legend>${KINDS.map(([v, ico, label]) =>
          `<label class="rep-kind"><input type="radio" name="rep-kind" value="${v}" ${draft.kind === v ? "checked" : ""}><span aria-hidden="true">${ico}</span><span>${t(label)}</span></label>`).join("")}</fieldset>
        <p class="rep-text" id="rep-hint" hidden>${t("Indique son pseudo. Le plus simple : ouvre Social, puis touche « Signaler » à côté de son nom ou de son commentaire. La personne n'est pas prévenue.")}</p>`}
      <div class="rep-field">
        <label class="rep-label" for="rep-msg">${t("Ton message")}</label>
        <textarea id="rep-msg" rows="4" maxlength="${MAX}" aria-describedby="rep-msg-help" spellcheck="true"></textarea>
        <span class="rep-sub" id="rep-msg-help">${t("N'écris ni mot de passe ni information de santé.")}</span>
      </div>
      <div id="rep-bug" hidden>
        <div class="rep-field"><label class="rep-label" for="rep-page">${t("Page concernée")}</label><select id="rep-page"></select></div>
        ${check("rep-tech", "Joindre les informations techniques", "", true)}
      </div>
      ${target && !cur.blocked ? check("rep-block", "Bloquer aussi cette personne", "Vous ne pourrez plus vous trouver ni rien voir l'un de l'autre. Si vous êtes amis, vous ne le serez plus. Tu peux la débloquer plus tard.", draft.block) : ""}
      ${check("rep-reply", "Je veux une réponse par mail", "Ton adresse sera jointe au message. Sinon, le mail n'indique ni ton nom ni ton adresse.", draft.reply)}
      <p class="rep-err" id="rep-err" role="alert"></p>
      <div class="rep-actions"><button type="button" id="rep-cancel">${t("Annuler")}</button><button type="button" class="main" id="rep-send">${t("Envoyer")}</button></div>`;
    // Textes venus de la base ou de la personne : jamais dans le HTML
    if (target){
      $("rep-who").textContent = cur.name || t("cette personne");
      $("rep-quote").textContent = cur.comment ? "« " + cur.comment + " »" : "";
    }
    if (back) $("rep-why").textContent = t(back.why);
    $("rep-msg").value = draft.message || "";
    techInfo.fillPages($("rep-page"), techInfo.fromPage());
    const refresh = () => {
      $("rep-bug").hidden = kind() !== "bug";
      if ($("rep-hint")) $("rep-hint").hidden = kind() !== "person";
      $("rep-tech-sub").textContent = techInfo.lines($("rep-page").value, false).join(" · ");
      say("");
    };
    box.querySelectorAll("[name=rep-kind]").forEach(r => r.addEventListener("change", refresh));
    $("rep-page").addEventListener("change", refresh);
    $("rep-msg").addEventListener("input", () => say(""));
    $("rep-cancel").onclick = close;
    $("rep-send").onclick = send;
    refresh();
  }
  function say(text, byMail){
    const e = $("rep-err");
    e.textContent = text;
    if (byMail){
      const a = document.createElement("a");
      a.href = `mailto:${MAIL}?subject=${encodeURIComponent(t("Calosport : signaler un problème"))}&body=${encodeURIComponent($("rep-msg").value.replace(/\r?\n/g, "\r\n"))}`;
      a.textContent = MAIL; a.translate = false;
      e.append(" ", a);
    }
    if (text) e.scrollIntoView({ block: "nearest" });
  }

  async function send(){
    if (sending) return;
    const k = kind(), message = clean($("rep-msg").value);
    if (!k){ say(t("Choisis d'abord de quoi il s'agit.")); return; }
    if (message.length < MIN){ say(t("Écris quelques mots pour expliquer.")); $("rep-msg").focus(); return; }
    const reply = $("rep-reply").checked, block = !!($("rep-block") && $("rep-block").checked), btn = $("rep-send");
    sending = true; btn.disabled = $("rep-cancel").disabled = true; btn.textContent = t("Envoi…"); say("");
    let res;
    try {
      res = await supabaseClient.rpc("send_report", {
        p_id: cur.id, p_kind: k, p_message: message, p_wants_reply: reply,
        p_tech: k === "bug" && $("rep-tech").checked ? techInfo.lines($("rep-page").value, true).join(" · ") : null,
        p_lang: window.i18nLang === "en" ? "en" : "fr",
        p_user_id: cur.commentId ? null : cur.userId || null, p_comment_id: cur.commentId || null, p_query: cur.query || null, p_block: block,
      });
    } catch (e){ res = { error: e }; }
    sending = false; btn.disabled = $("rep-cancel").disabled = false; btn.textContent = t("Envoyer");
    const { data, error } = res;
    if (error){ say(t("Ton message n'est pas parti. Réessaie dans un moment, ou écris-nous à cette adresse :"), true); return; }
    if (data && !data.ok){ say(t(data.error)); return; }
    // Réponse vide : elle vient de la file hors ligne, rien n'est encore parti
    const waiting = !data;
    if (cur.back) await offlineReports.drop(cur.back.k);
    delete drafts[cur.key];
    done(waiting, reply, block, data);
  }

  function done(waiting, reply, block, data){
    const mail = typeof currentUser !== "undefined" && currentUser && currentUser.email || "", after = cur.done;
    const more = [];
    if (reply) more.push(mail ? t("La réponse arrivera à cette adresse : {x}", { x: mail }) : t("La réponse arrivera par mail."));
    if (block) more.push(waiting ? t("La personne sera bloquée en même temps.") : data.already || data.blocked ? t("La personne est bloquée. Elle n'est pas prévenue.")
      : t("La personne n'a pas pu être bloquée. Utilise « Bloquer » dans Social → Amis."));
    sheet().innerHTML = `<h2 id="rep-title"></h2><div id="rep-done"></div><div class="rep-actions"><button type="button" class="main" id="rep-close">${t("Fermer")}</button></div>`;
    $("rep-title").textContent = waiting ? t("📴 Message gardé sur cet appareil") : t("✅ Message envoyé, merci !");
    [waiting ? t("Tu es hors ligne : il partira tout seul au retour du réseau, quand Calosport est ouvert. Ne te déconnecte pas avant.") : t("Il sera lu par une personne, pas par un robot."), ...more].forEach(x => {
      const p = document.createElement("p"); p.className = "rep-text"; p.translate = false; p.textContent = x; $("rep-done").appendChild(p);
    });
    $("rep-close").onclick = close;
    sheet().scrollTop = 0; sheet().focus();   // lu par un lecteur d'écran : la fenêtre porte le nouveau titre
    if (!after || !block) return;
    if (waiting) addEventListener("calosport-synced", after, { once: true });
    else if (data.blocked || data.already) after();
  }
})();
