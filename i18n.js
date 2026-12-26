/* =====================================================================
   i18n.js — langue de l'interface (français par défaut, anglais en option)
   ---------------------------------------------------------------------
   Principe : les pages restent écrites en français. Si l'anglais est
   choisi, ce fichier remplace à l'affichage chaque texte français connu
   du dictionnaire (i18n-en.js) par sa traduction, y compris les textes
   ajoutés plus tard par le JavaScript (observateur du DOM).
   Un texte absent du dictionnaire reste en français : jamais de clé brute.

   - Langue : localStorage "calosport-lang" ("fr" | "en"). Sans choix,
     on suit la langue du navigateur (anglais si elle est anglaise, sinon
     français). Robots des moteurs de recherche : toujours français.
   - Dictionnaire : i18nAdd({ "Texte français": "English text" }).
     Avec des trous : i18nAdd({ "{n} kcal restantes": "{n} kcal left" }) ;
     {n} {a} {b} {c} {g} {h} {r} {s} = nombre, autre nom ({x}, {e}…) = texte libre.
   - Dans le JS : t("Texte français", { n: 3 }) renvoie la bonne langue.
   - Ne pas traduire un élément : attribut translate="no" ou classe notranslate.
   ===================================================================== */
(function () {
  var KEY = "calosport-lang";

  function detect() {
    try { var s = localStorage.getItem(KEY); if (s === "fr" || s === "en") return s; } catch (e) {}
    /* Robots des moteurs de recherche : ils n'ont pas de langue à eux et se déclarent souvent en anglais.
       On leur montre la page telle qu'elle est écrite, en français (une seule adresse pour les deux langues). */
    if (/Googlebot|Google-InspectionTool|bingbot|DuckDuckBot|Applebot|YandexBot|Qwant/i.test(navigator.userAgent)) return "fr";
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || "fr"];
    for (var i = 0; i < list.length; i++) {
      var l = String(list[i] || "").toLowerCase();
      if (l.indexOf("fr") === 0) return "fr";
      if (l.indexOf("en") === 0) return "en";
    }
    return "fr";
  }

  var LANG = detect();
  window.i18nLang = LANG;
  try { document.documentElement.setAttribute("lang", LANG); } catch (e) {}

  /* Normalise un texte pour la recherche : espaces regroupés, apostrophes droites */
  function norm(s) { return String(s).replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim(); }

  var EXACT = Object.create(null);
  var PATTERNS = [];
  var TPL = Object.create(null);

  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  /* Ajoute des traductions anglaises (clé = texte français) */
  window.i18nAdd = function (dict) {
    for (var fr in dict) {
      if (!Object.prototype.hasOwnProperty.call(dict, fr)) continue;
      var k = norm(fr), en = dict[fr];
      if (!k || en == null) continue;
      if (/\{\w+\}/.test(k)) {
        var names = [];
        /* {n} {a} {b} {c} {g} {h} {r} {s} = un nombre ; les autres noms ({x}, {e}, {u}…) = n'importe quel texte */
        var src = escRe(k).replace(/\\\{(\w+)\\\}/g, function (_, n) {
          names.push(n);
          return /^[abcghnrs]$/.test(n) ? "([−+\\-]?\\d[\\d\\s.,]*)" : "([\\s\\S]+?)";
        });
        PATTERNS.push({ re: new RegExp("^" + src + "$"), names: names, en: en });
        TPL[k] = en;
      } else {
        EXACT[k] = en;
      }
    }
    if (LANG === "en" && document.body) scan(document.documentElement);
  };

  function fill(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, n) { return vars && vars[n] != null ? vars[n] : m; });
  }

  /* Traduction d'un texte (null si inconnu) */
  function tr(s) {
    var k = norm(s);
    if (!k) return null;
    var v = EXACT[k];
    if (v != null) return v;
    for (var i = 0; i < PATTERNS.length; i++) {
      var p = PATTERNS[i], m = p.re.exec(k);
      if (!m) continue;
      var vars = {};
      for (var j = 0; j < p.names.length; j++) {
        var part = m[j + 1], sub = EXACT[norm(part)];
        /* Trou de texte libre ({x}) : on traduit aussi un morceau qui suit un modèle (« Fer 3 ») */
        if (sub == null && !/^[abcghnrs]$/.test(p.names[j]) && norm(part) !== k) sub = tr(part);
        vars[p.names[j]] = sub != null ? sub : part;
      }
      return fill(p.en, vars);
    }
    /* Emoji ou symbole devant (« 📅 Calendrier »), deux-points derrière (« Poids : ») */
    var m2 = /^([^\p{L}\p{N}«]+)?([\s\S]*?)(\s*:)?$/u.exec(k);
    if (m2 && (m2[1] || m2[3]) && m2[2]) {
      var core = tr(m2[2]);
      if (core != null) return (m2[1] || "") + core + (m2[3] ? ":" : "");
    }
    return null;
  }

  /* Pour le JS : t("Texte", {vars}) → texte dans la langue choisie */
  window.t = function (fr, vars) {
    if (LANG === "en") {
      var k = norm(fr), v = EXACT[k] != null ? EXACT[k] : TPL[k];
      if (v != null) return fill(v, vars);
      if (vars) { var done = tr(fill(fr, vars)); if (done != null) return done; }
    }
    return fill(fr, vars);
  };
  window.i18nTr = function (s) { return LANG === "en" ? tr(s) : null; };

  /* Noms des aliments / exercices communs (names-en.js, colonnes name_en en base).
     nameEn(nom) : nom anglais si l'anglais est choisi et que le nom est exactement
     celui d'un aliment ou exercice commun ; sinon le nom tel quel (noms des
     utilisateurs inchangés). Les données enregistrées ne changent jamais. */
  var NAMES = Object.create(null), UNITS = Object.create(null);
  window.i18nAddNames = function (dict, isUnits) {
    for (var fr in dict) {
      if (!Object.prototype.hasOwnProperty.call(dict, fr) || !dict[fr]) continue;
      var k = norm(fr);
      if (isUnits) { UNITS[k] = dict[fr]; continue; }
      NAMES[k] = dict[fr];
      /* Texte affiché seul (ex. <span>Riz blanc cuit</span>) : traduit par l'observateur */
      if (LANG === "en" && EXACT[k] == null) EXACT[k] = dict[fr];
    }
  };
  /* Lignes lues dans food_library / exercise_library : on prend name_en des lignes communes */
  window.i18nNamesFromRows = function (rows) {
    if (!rows || !rows.length) return;
    var d = {}, u = {};
    rows.forEach(function (r) {
      if (!r || r.user_id) return;
      if (r.name && r.name_en) d[r.name] = r.name_en;
      if (r.unit_label && r.unit_label_en) u[r.unit_label] = r.unit_label_en;
    });
    window.i18nAddNames(d);
    window.i18nAddNames(u, true);
  };
  window.nameEn = function (name) {
    if (LANG !== "en" || name == null) return name;
    var v = NAMES[norm(name)];
    return v != null ? v : name;
  };
  window.unitEn = function (label) {
    if (LANG !== "en" || label == null) return label;
    var v = UNITS[norm(label)];
    return v != null ? v : label;
  };
  /* Nom affiché d'une ligne de food_library / exercise_library : anglais pour une ligne
     commune (user_id NULL), nom tel quel pour une ligne créée par un utilisateur */
  window.libName = function (row) {
    if (!row) return "";
    if (LANG !== "en" || row.user_id) return row.name;
    return row.name_en || window.nameEn(row.name);
  };
  /* Les deux noms (français + anglais) pour la recherche */
  window.nameBoth = function (name) {
    if (LANG !== "en") return name || "";
    var en = NAMES[norm(name || "")];
    return en ? name + " " + en : (name || "");
  };

  /* Change la langue puis recharge la page */
  window.setAppLang = function (l) {
    if (l !== "fr" && l !== "en") return;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    location.reload();
  };

  if (LANG !== "en") return;

  /* Dates : "fr-FR" devient "en-GB" (jour mois année, mois en anglais) */
  ["toLocaleDateString", "toLocaleTimeString", "toLocaleString"].forEach(function (fn) {
    var orig = Date.prototype[fn];
    Date.prototype[fn] = function (loc, opts) {
      if (loc === "fr-FR" || loc === "fr" || loc == null) loc = "en-GB";
      return orig.call(this, loc, opts);
    };
  });

  var SKIP = "script,style,textarea,noscript,code,pre,[translate='no'],.notranslate,[contenteditable='true']";
  var ATTRS = ["placeholder", "title", "aria-label", "alt"];

  function skipEl(el) { return !el || (el.closest && el.closest(SKIP)); }

  function doText(node) {
    var s = node.nodeValue;
    if (!s || !/[A-Za-zÀ-ÿ]/.test(s)) return;
    if (skipEl(node.parentElement)) return;
    var en = tr(s);
    if (en == null || norm(en) === norm(s)) return;
    var m = /^(\s*)[\s\S]*?(\s*)$/.exec(s);
    node.nodeValue = m[1] + en + m[2];
  }

  function doAttrs(el) {
    if (skipEl(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var v = el.getAttribute(a), en = tr(v);
      if (en != null && en !== v) el.setAttribute(a, en);
    }
    if (el.tagName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value) {
      var ev = tr(el.value);
      if (ev != null && ev !== el.value) el.value = ev;
    }
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) { if (skipEl(root)) return; doAttrs(root); }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n);
      else doAttrs(n);
    }
  }
  window.i18nScan = scan;

  var obs = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.type === "childList") { for (var j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]); }
      else if (r.type === "characterData") doText(r.target);
      else if (r.type === "attributes") doAttrs(r.target);
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener("DOMContentLoaded", function () { scan(document.documentElement); });
})();
