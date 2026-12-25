// Page d'aide (chantier 81, aide.html) : questions fréquentes (aide-data.js) et « Signaler un problème ».
// Page publique, lisible sans compte et hors ligne : elle ne charge ni Supabase ni auth-guard.js et n'envoie rien.
// Le signalement ouvre seulement le logiciel de mail avec un texte que la personne voit et modifie avant d'envoyer.
// N'y ajouter que des informations techniques : jamais l'adresse complète de la page (elle peut contenir un identifiant),
// le compte, une donnée notée ou un texte tapé ailleurs.
(function(){
  const EN = window.i18nLang === "en";
  const MAIL = "calosport.app@gmail.com";
  const VERSION = (document.currentScript.src.match(/\?v=([0-9a-z]+)/) || [])[1] || "?";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const target = (id) => (window.SEARCH_INDEX || []).find(e => e.id === id && (!e.mode || appModeHas(e.mode)));
  const only = { nutrition: "only-nut", sport: "only-sport" };   // masqué par app-mode.js selon l'usage choisi

  // Session enregistrée sur cet appareil : on regarde seulement si elle existe
  let signedIn = false;
  try { signedIn = Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch (e) {}

  // ---------- questions ----------
  window.AIDE.forEach(th => {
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
  let from = "";   // nom de la page d'où l'on vient, sans ses paramètres
  try { const r = new URL(document.referrer); if (r.origin === location.origin) from = r.pathname.split("/").pop() || "index.html"; } catch (e) {}
  $("aide-back").href = signedIn ? "index.html" : "login.html";
  if (from && from !== "aide.html" && history.length > 1) $("aide-back").addEventListener("click", e => { e.preventDefault(); history.back(); });

  // ---------- signaler un problème ----------
  const PAGES = [["", "Je ne sais pas"], ["index.html", "Accueil"], ["calories.html", "Nutrition", "nutrition"], ["recettes.html", "Recettes", "nutrition"], ["sport.html", "Sport", "sport"],
    ["calendar.html", "Calendrier", "sport"], ["progress.html", "Progression"], ["objectifs.html", "Objectifs"], ["social.html", "Social"], ["library.html", "Bibliothèques"],
    ["monthly-report.html", "Bilan mensuel"], ["settings.html", "Réglages"], ["login.html", "Connexion"], ["onboarding.html", "Inscription"]];
  const sel = $("aide-page"), msg = $("aide-message");
  PAGES.filter(p => !p[2] || appModeHas(p[2])).forEach(([v, name]) => { const o = el("option", "", t(name)); o.value = v; sel.appendChild(o); });
  // Page d'où l'on vient, sauf les Réglages : ils ne sont le plus souvent que le chemin vers l'aide
  sel.value = from !== "settings.html" && [...sel.options].some(o => o.value === from) ? from : "";

  // Nom et numéro du navigateur seulement, pas la description complète envoyée aux sites
  function browser(){
    const u = navigator.userAgent, find = (list) => { for (const [re, n] of list){ const m = u.match(re); if (m) return n + (m[1] ? " " + m[1].replace(/_/g, ".") : ""); } return ""; };
    const name = find([[/(?:Edg|EdgA|EdgiOS)\/(\d+)/, "Edge"], [/SamsungBrowser\/(\d+)/, "Samsung Internet"], [/OPR\/(\d+)/, "Opera"], [/(?:Firefox|FxiOS)\/(\d+)/, "Firefox"],
      [/(?:Chrome|CriOS)\/(\d+)/, "Chrome"], [/Version\/(\d+)[\d.]* .*Safari/, "Safari"]]);
    const os = find([[/iPhone OS (\d+)/, "iPhone, iOS"], [/iPad.* OS (\d+)/, "iPad, iOS"], [/Android (\d+)/, "Android"], [/Windows/, "Windows"], [/CrOS/, "ChromeOS"], [/Mac OS X/, "Mac"], [/Linux/, "Linux"]]);
    return [name || t("inconnu"), os].filter(Boolean).join(" · ");
  }
  const colon = EN ? ": " : " : ";
  const pageLine = () => "Page" + colon + sel.options[sel.selectedIndex].text;
  msg.value = [
    t("Ce que je faisais") + colon, "", "",
    t("Ce qui s'est passé") + colon, "", "",
    `--- ${t("Informations techniques (tu peux les effacer)")} ---`,
    t("Version") + colon + VERSION,
    pageLine(),
    t("Navigateur") + colon + browser(),
    t("Écran") + colon + `${screen.width} × ${screen.height}`,
    t("Langue") + colon + (EN ? "English" : "français"),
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
