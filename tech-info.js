// Informations techniques jointes à un signalement : aide.js (mail) et report.js (« Signaler » dans l'appli).
// N'y ajouter que des informations techniques : jamais l'adresse complète d'une page (elle peut contenir un identifiant),
// le compte, une donnée notée ou un texte tapé ailleurs.
(function(){
  const VERSION = (document.currentScript.src.match(/\?v=([0-9a-z]+)/) || [])[1] || "?";
  // adresse, nom, usage concerné (app-mode.js)
  const PAGES = [["", "Je ne sais pas"], ["index.html", "Accueil"], ["calories.html", "Nutrition", "nutrition"], ["recettes.html", "Recettes", "nutrition"], ["sport.html", "Sport", "sport"],
    ["calendar.html", "Calendrier", "sport"], ["progress.html", "Progression"], ["objectifs.html", "Objectifs"], ["social.html", "Social"], ["library.html", "Bibliothèques"],
    ["monthly-report.html", "Bilan mensuel"], ["settings.html", "Réglages"], ["login.html", "Connexion"], ["onboarding.html", "Inscription"]];

  // Nom et numéro du navigateur seulement, pas la description complète envoyée aux sites
  function browser(unknown){
    const u = navigator.userAgent, find = (list) => { for (const [re, n] of list){ const m = u.match(re); if (m) return n + (m[1] ? " " + m[1].replace(/_/g, ".") : ""); } return ""; };
    const name = find([[/(?:Edg|EdgA|EdgiOS)\/(\d+)/, "Edge"], [/SamsungBrowser\/(\d+)/, "Samsung Internet"], [/OPR\/(\d+)/, "Opera"], [/(?:Firefox|FxiOS)\/(\d+)/, "Firefox"],
      [/(?:Chrome|CriOS)\/(\d+)/, "Chrome"], [/Version\/(\d+)[\d.]* .*Safari/, "Safari"]]);
    const os = find([[/iPhone OS (\d+)/, "iPhone, iOS"], [/iPad.* OS (\d+)/, "iPad, iOS"], [/Android (\d+)/, "Android"], [/Windows/, "Windows"], [/CrOS/, "ChromeOS"], [/Mac OS X/, "Mac"], [/Linux/, "Linux"]]);
    return [name || unknown, os].filter(Boolean).join(" · ");
  }
  // Page d'où l'on vient, sans ses paramètres ("" si elle est inconnue ou sur un autre site)
  function fromPage(){
    try { const r = new URL(document.referrer); if (r.origin === location.origin) return r.pathname.split("/").pop() || "index.html"; } catch (e) {}
    return "";
  }
  // Remplit la liste « Page concernée » ; les Réglages et l'aide ne sont le plus souvent que le chemin vers le formulaire
  function fillPages(sel, from){
    PAGES.filter(p => !p[2] || appModeHas(p[2])).forEach(([v, name]) => { const o = document.createElement("option"); o.value = v; o.textContent = t(name); sel.appendChild(o); });
    sel.value = from !== "settings.html" && [...sel.options].some(o => o.value === from) ? from : "";
  }
  // Une information par ligne. fr = true : toujours en français (mail lu par l'éditeur), sinon dans la langue de l'appli
  function lines(page, fr){
    const T = fr ? (s) => s : t, en = window.i18nLang === "en", colon = !fr && en ? ": " : " : ";
    const name = (PAGES.find(p => p[0] === page) || PAGES[0])[1];
    return [["Version", VERSION], ["Page", T(name)], ["Navigateur", browser(T("inconnu"))], ["Écran", `${screen.width} × ${screen.height}`], ["Langue", en ? (fr ? "anglais" : "English") : "français"]]
      .map(([k, v]) => T(k) + colon + v);
  }
  window.techInfo = { fromPage, fillPages, lines };
})();
