// Page d'aide (chantier 81, aide.html) : questions fréquentes (aide-data.js) et « Signaler un problème ».
// Page publique, lisible sans compte et hors ligne : elle ne charge ni Supabase ni auth-guard.js et n'envoie rien.
// Le signalement ouvre seulement le logiciel de mail avec un texte que la personne voit et modifie avant d'envoyer.
// Informations techniques : tech-info.js. Connecté, un bouton mène d'abord à la fenêtre « Signaler » de l'appli (report.js).
(function(){
  const EN = window.i18nLang === "en";
  const MAIL = "contact@calosport.fr";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const target = (id) => (window.SEARCH_INDEX || []).find(e => e.id === id && (!e.mode || appModeHas(e.mode)));
  const only = { nutrition: "only-nut", sport: "only-sport" };   // masqué par app-mode.js selon l'usage choisi

  // Session enregistrée sur cet appareil : on regarde seulement si elle existe
  let signedIn = false;
  try { signedIn = Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch (e) {}

  // Calosport+ lancé ? Lu dans la copie gardée par plus.js : le thème n'apparaît pas avant
  let plusOn = false;
  try { plusOn = Object.keys(localStorage).some(k => /^calosport-plus-/.test(k) && ((JSON.parse(localStorage.getItem(k)) || {}).s || {}).launched === true); } catch (e) {}

  // ---------- questions ----------
  window.AIDE.filter(th => !th.plus || plusOn).forEach(th => {
    const link = el("a", only[th.mode] || "", `${th.icon} ${EN ? th.en : th.name}`);
    link.href = "#" + th.id;
    $("aide-nav").appendChild(link);
    const sec = el("section", only[th.mode] || ""), h = el("h2", "", `${th.icon} ${EN ? th.en : th.name}`);
    sec.id = th.id; h.tabIndex = -1; sec.appendChild(h);
    th.list.forEach(x => {
      const d = el("details", "aide-q " + (only[x.mode] || "")), a = el("div", "aide-a");
      d.id = x.id;
      d.appendChild(el("summary", "", EN ? x.qe : x.q));
      (EN ? x.ae : x.a).split("\n").forEach(p => a.appendChild(el("p", "", p)));
      const go = x.go && signedIn && target(x.go);
      if (go){
        const e = el("a", "", EN ? "Show me →" : "Me montrer →");
        e.href = go.page + "#go=p:" + go.id;
        e.setAttribute("aria-label", (EN ? "Show me: " : "Me montrer : ") + (EN ? x.qe : x.q));
        a.appendChild(e);
      }
      d.appendChild(a); sec.appendChild(d);
    });
    $("aide-themes").appendChild(sec);
  });
  const report = el("a", "", EN ? "✉️ Report a problem" : "✉️ Signaler un problème");
  report.href = "#signaler";
  $("aide-nav").appendChild(report);

  // ---------- aller à un thème ou à une question ----------
  function show(id, mark){
    const t = document.getElementById(id);
    if (!t || !t.closest("#aide-themes, #signaler")) return false;
    if (t.tagName === "DETAILS") t.open = true;
    const focus = t.querySelector("summary, h2") || t;
    focus.focus({ preventScroll: true });
    t.scrollIntoView();
    if (mark){ t.classList.add("srch-hit"); setTimeout(() => t.classList.remove("srch-hit"), 4000); }
    return true;
  }
  // Sans ajouter d'étape à l'historique : « Retour » quitte l'aide du premier coup
  $("aide-nav").addEventListener("click", e => {
    const a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute("href").slice(1);
    history.replaceState(null, "", "#" + id);
    show(id);
  });
  function fromHash(){
    const go = location.hash.match(/^#go=p:([\w-]+)$/);   // arrivée depuis « Recherche partout » (search.js)
    if (go){
      history.replaceState(null, "", location.pathname);
      if (go[1] === "signaler-probleme") show("signaler", true);
    } else if (/^#[\w-]+$/.test(location.hash)) show(location.hash.slice(1));
  }
  addEventListener("hashchange", fromHash);
  addEventListener("pageshow", fromHash);

  // ---------- retour ----------
  const from = techInfo.fromPage();   // nom de la page d'où l'on vient, sans ses paramètres
  $("aide-back").href = signedIn ? "index.html" : "login.html";
  if (from && from !== "aide.html" && history.length > 1) $("aide-back").addEventListener("click", e => { e.preventDefault(); history.back(); });

  // ---------- signaler un problème ----------
  // Connecté : la fenêtre de l'appli d'abord, le mail en second choix
  if (signedIn){ $("aide-app").hidden = $("aide-bymail-title").hidden = false; $("aide-bymail").open = false; }
  const sel = $("aide-page"), msg = $("aide-message");
  techInfo.fillPages(sel, from);
  const tech = () => techInfo.lines(sel.value, false);
  const colon = EN ? ": " : " : ";
  const pageLine = () => tech()[1];
  msg.value = [
    t("Ce que je faisais") + colon, "", "",
    t("Ce qui s'est passé") + colon, "", "",
    `--- ${t("Informations techniques (tu peux les effacer)")} ---`,
    ...tech(),
  ].join("\n");
  let lastPage = pageLine();

  function refresh(){
    // « %0D%0A » : saut de ligne attendu dans un lien mailto
    $("aide-mail").href = `mailto:${MAIL}?subject=${encodeURIComponent(t("Calosport : signaler un problème"))}&body=${encodeURIComponent(msg.value.replace(/\r?\n/g, "\r\n"))}`;
  }
  sel.addEventListener("change", () => {   // la ligne « Page » suit le choix, sauf si elle a été effacée ou modifiée
    const lines = msg.value.split("\n"), i = lines.lastIndexOf(lastPage);
    lastPage = pageLine();
    if (i >= 0){ lines[i] = lastPage; msg.value = lines.join("\n"); }
    refresh();
  });
  msg.addEventListener("input", refresh);
  addEventListener("pageshow", refresh);   // retour arrière : le navigateur peut remettre l'ancien texte
  refresh();

  let timer = null;
  function say(text){
    const s = $("aide-status");
    s.textContent = ""; clearTimeout(timer);
    timer = setTimeout(() => { s.textContent = text; }, 30);   // relu par un lecteur d'écran même si c'est la même phrase
  }
  async function copy(text, done, select){
    try { await navigator.clipboard.writeText(text); say(done); return; } catch (e) {}
    select();   // copie refusée par le navigateur : le texte est sélectionné, prêt à copier
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    say(ok ? done : t("Copie impossible ici : le texte est sélectionné, copie-le à la main."));
  }
  $("aide-copy-message").addEventListener("click", () => copy(msg.value, t("Message copié ✓"), () => { msg.focus(); msg.select(); }));
  $("aide-copy-address").addEventListener("click", () => copy(MAIL, t("Adresse copiée ✓"), () => getSelection().selectAllChildren($("aide-address"))));
})();
