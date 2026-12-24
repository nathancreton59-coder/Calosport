/* =====================================================================
   import-data.js — Réglages → « Importer mes données »
   ---------------------------------------------------------------------
   Importe des repas, des pesées et des séances (import-workouts.js) :
   - l'export d'une autre appli : un .zip ou ses fichiers CSV
       · résumé nutrition : Date,Meal,(Time),Calories,Fat (g),…,
         Carbohydrates (g),…,Protein (g),…,Note — UNE ligne par repas et
         par jour (totaux du repas, sans le nom des aliments) ;
       · résumé des mesures : Date,Body Fat %,Weight (kg ou lb, choisi
         dans l'aperçu) ;
       · résumé d'exercices sans détail des séries : ignoré.
   - un CSV générique (Excel, autre appli) : colonnes date + calories
     (+ repas, nom, protéines, glucides, lipides) et/ou date + poids ;
   - un CSV de séances : reconnu à ses colonnes.
   Le fichier est lu dans le navigateur uniquement (rien n'est envoyé
   ailleurs que les lignes acceptées, dans le compte de la personne).
   Toujours un aperçu avant d'importer. L'import AJOUTE seulement des
   lignes dans `meals` et `weight_logs`, sans doublon, et ne modifie ni
   ne supprime rien d'existant.
   ===================================================================== */
(function () {
  "use strict";

  var MAX_BYTES = 25 * 1024 * 1024;  // 25 Mo par fichier
  var MAX_ROWS = 60000;              // lignes lues au maximum (tous fichiers)
  var BATCH = 500;                   // lignes envoyées par requête
  var MEAL_HOURS = { "petit-dejeuner": [8, 0], "dejeuner": [12, 30], "gouter": [16, 30], "collation": [16, 0], "diner": [19, 30] };
  var MEAL_LABELS = { "petit-dejeuner": "Petit-déjeuner", "dejeuner": "Déjeuner", "gouter": "Goûter", "collation": "Collation", "diner": "Dîner" };
  var LB = 0.45359237;

  var T = function (s, p) { return (typeof window.t === "function") ? window.t(s, p) : fill(s, p); };
  function fill(s, p) { return p ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return p[k] != null ? p[k] : m; }) : s; }
  var esc = function (s) {
    if (typeof window.escHtml === "function") return window.escHtml(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };

  /* ---------- outils texte ---------- */
  function normHeader(h) {
    return String(h || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/\(.*?\)/g, " ").replace(/[_\-.%]/g, " ").replace(/\s+/g, " ").trim();
  }
  function cleanText(s, max) {
    // retire caractères de contrôle et chevrons (affiché ensuite avec escHtml de toute façon)
    return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 120);
  }

  /* ---------- nombres : « 1,5 », « 1 234,5 », « 1,234.5 » ---------- */
  function parseNum(v) {
    if (v == null) return null;
    var s = String(v).replace(/[\s  ]/g, "").replace(/[^0-9,.\-]/g, "");
    if (!s || s === "-" ) return null;
    var c = s.lastIndexOf(","), d = s.lastIndexOf(".");
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else if (c >= 0) {
      var parts = s.split(",");
      // « 1,234,567 » ou « 1,234 » (milliers à l'anglaise) ; sinon virgule décimale : « 72,5 »
      var thousands = parts.length > 2 || (parts[1].length === 3 && parts[0] !== "0" && parts[0] !== "-0" && parts[0].length <= 3);
      s = thousands ? parts.join("") : s.replace(",", ".");
    }
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  /* ---------- CSV (RFC 4180 : guillemets, ; ou , ou tabulation) ---------- */
  function detectSep(text) {
    var line = "", q = false;
    for (var i = 0; i < text.length && i < 5000; i++) { var ch = text[i]; if (ch === '"') q = !q; if (!q && (ch === "\n" || ch === "\r")) break; line += q ? "" : ch; }
    var best = ",", n = -1;
    [",", ";", "\t"].forEach(function (s) { var k = line.split(s).length - 1; if (k > n) { n = k; best = s; } });
    return best;
  }
  function parseCsv(text, maxRows) {
    text = String(text || "").replace(/^﻿/, "");
    var sep = detectSep(text), rows = [], row = [], field = "", q = false, i = 0, L = text.length;
    maxRows = maxRows || MAX_ROWS;
    while (i < L) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } q = false; i++; continue; }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === "") { q = true; i++; continue; }
      if (ch === sep) { row.push(field); field = ""; i++; continue; }
      if (ch === "\r" || ch === "\n") {
        row.push(field); field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
        if (rows.length > maxRows) break;
        if (ch === "\r" && text[i + 1] === "\n") i++;
        i++; continue;
      }
      field += ch; i++;
    }
    if (field !== "" || row.length) { row.push(field); if (row.length > 1 || row[0] !== "") rows.push(row); }
    return { sep: sep, header: rows.shift() || [], rows: rows, truncated: rows.length >= maxRows };
  }

  /* ---------- dates ---------- */
  // Renvoie {y,m,d,h,mi} ou null. order : "dmy" (défaut) ou "mdy" pour 03/04/2025.
  function parseDate(v, order) {
    var s = String(v || "").trim(), m, y, mo, d, h = null, mi = 0;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/))) { y = +m[1]; mo = +m[2]; d = +m[3]; if (m[4] != null) { h = +m[4]; mi = +m[5]; } }
    else if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2}))?/))) {
      var a = +m[1], b = +m[2]; y = +m[3]; if (y < 100) y += 2000;
      if (order === "mdy") { mo = a; d = b; } else { d = a; mo = b; }
      if (m[4] != null) { h = +m[4]; mi = +m[5]; }
    } else return null;
    if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null; // 31/02 refusé
    if (y < 1990) return null;
    var tomorrow = new Date(); tomorrow.setHours(23, 59, 59, 999); tomorrow.setDate(tomorrow.getDate() + 1);
    if (dt > tomorrow) return null;
    if (h != null && (h > 23 || mi > 59)) h = null;
    return { y: y, m: mo, d: d, h: h, mi: mi };
  }
  // 03/04/2025 : jour/mois (France) sauf si le fichier contient 04/25/2025 et jamais 25/04/2025
  function guessOrder(values) {
    var dmy = 0, mdy = 0;
    for (var i = 0; i < values.length && i < 5000; i++) {
      var m = String(values[i] || "").trim().match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/);
      if (!m) continue;
      if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++;
    }
    return (mdy > 0 && dmy === 0) ? "mdy" : "dmy";
  }
  function parseTime(v) {
    var m = String(v || "").trim().match(/^(\d{1,2})[:h](\d{2})?\s*([ap]\.?m\.?)?/i);
    if (!m) return null;
    var h = +m[1], mi = +(m[2] || 0), ap = (m[3] || "").toLowerCase();
    if (ap) { if (h === 12) h = 0; if (ap[0] === "p") h += 12; }
    if (h > 23 || mi > 59) return null;
    return [h, mi];
  }
  function isoDay(o) { return o.y + "-" + String(o.m).padStart(2, "0") + "-" + String(o.d).padStart(2, "0"); }
  function localDay(ts) { var d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  /* ---------- repas ---------- */
  function mealType(v) {
    var s = normHeader(v);
    if (/petit|breakfast|matin|desayuno|fruhstuck/.test(s)) return "petit-dejeuner";
    if (GOUTER_RE.test(s)) return "gouter";
    return mealTypeNoSnack(s);
  }
  // Classement d'avant le Goûter (chantier 84) : sert aussi à reconnaître un fichier déjà importé à cette époque
  var GOUTER_RE = /gouter|merienda|apres ?midi|afternoon/;
  function mealTypeNoSnack(v) {
    var s = normHeader(v);
    if (/dejeuner|lunch|midi|almuerzo|mittag/.test(s)) return "dejeuner";
    if (/diner|dinner|souper|soir|supper|cena|abend/.test(s)) return "diner";
    return "collation";
  }

  /* ---------- colonnes ---------- */
  var ALIASES = {
    date: ["date", "jour", "day", "datum", "fecha", "date heure", "datetime", "logged at"],
    time: ["time", "heure", "hour"],
    meal: ["meal", "repas", "moment", "meal type", "type de repas", "type", "categorie"],
    name: ["name", "nom", "aliment", "food", "food name", "description", "produit", "item"],
    calories: ["calories", "kcal", "energie", "energy", "cal", "calories kcal", "energie kcal"],
    protein: ["protein", "proteines", "proteine", "prot", "protein g", "proteines g"],
    carbs: ["carbohydrates", "carbs", "glucides", "carbohydrate", "glucide"],
    fat: ["fat", "lipides", "graisses", "matieres grasses", "lipide", "total fat"],
    weight: ["weight", "poids", "masse", "body weight", "weight kg", "poids kg", "weight lbs", "weight lb", "poids corporel"],
  };
  function mapColumns(header) {
    var n = header.map(normHeader), cols = {};
    Object.keys(ALIASES).forEach(function (k) {
      for (var i = 0; i < n.length; i++) if (ALIASES[k].indexOf(n[i]) >= 0) { cols[k] = i; break; }
    });
    // unité de poids écrite dans l'en-tête : « Weight (lbs) », « poids_lb »
    if (cols.weight != null) {
      var raw = String(header[cols.weight]).toLowerCase();
      cols.weightUnit = /\blbs?\b|pound|livre/.test(raw) ? "lb" : (/\bkg\b|kilo/.test(raw) ? "kg" : null);
    }
    return cols;
  }

  /* ---------- analyse d'un fichier CSV ---------- */
  // Renvoie { kind, meals:[…], weights:[…], skipped:{raison:n}, note, workoutCsv }
  function analyseCsv(fileName, text) {
    var res = { file: fileName, kind: "inconnu", meals: [], weights: [], skipped: {}, note: "" };
    var skip = function (why) { res.skipped[why] = (res.skipped[why] || 0) + 1; };
    var csv = parseCsv(text);
    if (csv.truncated) res.note = T("Fichier très long : seules les {n} premières lignes sont lues.", { n: MAX_ROWS });
    var W = window.CalosportWorkoutImport, wk = W ? W.detect(csv.header) : null;
    if (wk === "sets") { res.kind = "seances"; res.workoutCsv = csv; return res; }
    if (wk === "summary") {
      res.kind = "exercice"; res.note = T("Résumé d'exercices sans le détail des séries : non importé."); return res;
    }
    var cols = mapColumns(csv.header);
    if (cols.date == null || (cols.calories == null && cols.weight == null)) {
      res.kind = "illisible";
      res.note = T("Colonnes non reconnues : il faut au moins une colonne « date » et une colonne « calories » ou « poids ».");
      return res;
    }
    res.kind = cols.calories != null ? (cols.weight != null ? "mixte" : "repas") : "poids";
    res.weightUnit = cols.weightUnit || null;
    var order = guessOrder(csv.rows.map(function (r) { return r[cols.date]; }));

    csv.rows.forEach(function (r) {
      if (r.length === 1 && String(r[0]).trim() === "") return;
      var dt = parseDate(r[cols.date], order);
      if (!dt) { skip(T("date illisible ou dans le futur")); return; }
      var hm = cols.time != null ? parseTime(r[cols.time]) : null;
      if (!hm && dt.h != null) hm = [dt.h, dt.mi];

      if (cols.calories != null) {
        var kcal = parseNum(r[cols.calories]);
        if (kcal == null || String(r[cols.calories]).trim() === "") { if (cols.weight == null) skip(T("calories manquantes")); }
        else if (kcal <= 0) skip(T("0 kcal"));
        else if (kcal > 10000) skip(T("calories impossibles (> 10 000)"));
        else {
          var type = cols.meal != null ? mealType(r[cols.meal]) : "collation";
          var name = cols.name != null ? cleanText(r[cols.name]) : "";
          var auto = !name; // pas de nom dans le fichier : « Repas importé · Déjeuner »
          if (auto) name = T("Repas importé") + " · " + MEAL_LABELS[type];
          var hh = hm || MEAL_HOURS[type];
          var macro = function (c) { if (c == null) return 0; var x = parseNum(r[c]); return (x == null || x < 0 || x > 1000) ? 0 : Math.round(x * 10) / 10; };
          res.meals.push({ day: isoDay(dt), h: hh[0], mi: hh[1], meal_type: type, oldType: type === "gouter" ? mealTypeNoSnack(r[cols.meal]) : null, name: name, auto: auto, calories: Math.round(kcal),
            protein_g: macro(cols.protein), carbs_g: macro(cols.carbs), fat_g: macro(cols.fat) });
        }
      }
      if (cols.weight != null) {
        var w = parseNum(r[cols.weight]);
        if (w == null || String(r[cols.weight]).trim() === "") { if (cols.calories == null) skip(T("poids manquant")); }
        else if (w <= 0 || w > 800) skip(T("poids impossible"));
        else res.weights.push({ day: isoDay(dt), h: hm ? hm[0] : 8, mi: hm ? hm[1] : 0, value: w });
      }
    });
    return res;
  }

  /* ---------- .zip : lu avec DecompressionStream ---------- */
  async function unzipCsvs(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), out = [];
    // fin du répertoire central
    var eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error(T("Fichier .zip illisible."));
    var count = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
    for (var k = 0; k < count && p + 46 <= u8.length; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
      var nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      var local = dv.getUint32(p + 42, true);
      var name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + elen + clen;
      if (!/\.csv$/i.test(name) || /(^|\/)__MACOSX\//.test(name)) continue;
      if (usize > MAX_BYTES) throw new Error(T("Fichier trop gros dans le .zip (25 Mo maximum)."));
      if (dv.getUint32(local, true) !== 0x04034b50) continue;
      var start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      var data = u8.subarray(start, start + csize), text;
      if (method === 0) text = new TextDecoder().decode(data);
      else if (method === 8) {
        if (typeof DecompressionStream === "undefined") throw new Error(T("Ce navigateur ne sait pas ouvrir les .zip : décompresse le fichier et choisis les fichiers .csv."));
        var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        text = await new Response(stream).text();
      } else continue;
      out.push({ name: name.split("/").pop(), text: text });
    }
    return out;
  }

  async function readFiles(fileList) {
    var texts = [];
    for (var i = 0; i < fileList.length; i++) {
      var f = fileList[i];
      if (f.size > MAX_BYTES) throw new Error(T("« {x} » est trop gros (25 Mo maximum).", { x: cleanText(f.name, 60) }));
      var buf = await f.arrayBuffer(), u8 = new Uint8Array(buf);
      if (u8[0] === 0x50 && u8[1] === 0x4b) { (await unzipCsvs(buf)).forEach(function (x) { texts.push(x); }); continue; }
      var text = new TextDecoder("utf-8").decode(u8);
      if (text.indexOf("�") >= 0) { try { text = new TextDecoder("windows-1252").decode(u8); } catch (e) {} } // Excel français
      if (/\u0000/.test(text.slice(0, 2000))) throw new Error(T("« {x} » n'est pas un fichier CSV.", { x: cleanText(f.name, 60) }));
      texts.push({ name: f.name, text: text });
    }
    return texts;
  }

  /* ---------- doublons + préparation ---------- */
  function mealKey(m, type) { return m.day + "|" + (type || m.meal_type) + "|" + m.name.toLowerCase() + "|" + m.calories; }
  // Repas sans nom dans le fichier : le nom donné par l'import a changé (et dépend de la langue), donc
  // « … · Déjeuner » est comparé sans ce qui précède, pour qu'un fichier déjà importé ne revienne pas en double
  function autoKey(day, type, name, kcal) {
    var l = " · " + MEAL_LABELS[type], n = String(name || "");
    return MEAL_LABELS[type] && n.length > l.length && n.slice(-l.length) === l ? day + "|" + type + "|" + kcal : null;
  }
  function toTs(day, h, mi) { var p = day.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], h, mi, 0).toISOString(); }

  async function fetchAll(table, cols, userId, fromDay, toDay) {
    var out = [], from = new Date(fromDay + "T00:00:00"), to = new Date(toDay + "T23:59:59.999");
    from.setDate(from.getDate() - 1); to.setDate(to.getDate() + 1); // marge fuseaux horaires
    for (var page = 0; page < 200; page++) {
      var r = await supabaseClient.from(table).select(cols).eq("user_id", userId)
        .gte("logged_at", from.toISOString()).lte("logged_at", to.toISOString())
        .order("logged_at", { ascending: true }).range(page * 1000, page * 1000 + 999);
      if (r.error) throw new Error(r.error.message);
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < 1000) break;
    }
    return out;
  }

  var STATE = null;

  async function prepare(analyses, userId) {
    var meals = [], weights = [], skipped = {}, notes = [], unit = null, wkFiles = [];
    analyses.forEach(function (a) {
      if (a.note) notes.push(a.file + " : " + a.note);
      Object.keys(a.skipped).forEach(function (k) { skipped[k] = (skipped[k] || 0) + a.skipped[k]; });
      if (a.workoutCsv) wkFiles.push({ csv: a.workoutCsv });
      meals = meals.concat(a.meals); weights = weights.concat(a.weights);
      if (a.weightUnit) unit = a.weightUnit;
    });
    var addSkip = function (k, n) { if (n) skipped[k] = (skipped[k] || 0) + n; };
    // doublons dans le(s) fichier(s)
    var seen = {}, m2 = [];
    meals.forEach(function (m) { var k = mealKey(m); if (seen[k]) return; seen[k] = 1; m2.push(m); });
    addSkip(T("en double dans le fichier"), meals.length - m2.length);
    var wseen = {}, w2 = [];
    weights.forEach(function (w) { if (wseen[w.day]) return; wseen[w.day] = 1; w2.push(w); });
    addSkip(T("pesée en double le même jour"), weights.length - w2.length);
    // doublons avec le compte
    var days = m2.map(function (m) { return m.day; }).concat(w2.map(function (w) { return w.day; })).sort();
    var existingMeals = 0, existingW = 0;
    if (days.length) {
      if (m2.length) {
        var md = m2.map(function (m) { return m.day; }).sort();
        var have = {}, haveAuto = {};
        (await fetchAll("meals", "name, meal_type, calories, logged_at", userId, md[0], md[md.length - 1])).forEach(function (r) {
          have[localDay(r.logged_at) + "|" + r.meal_type + "|" + String(r.name || "").toLowerCase() + "|" + r.calories] = 1;
          var ak = autoKey(localDay(r.logged_at), r.meal_type, r.name, r.calories); if (ak) haveAuto[ak] = 1;
        });
        // Goûter déjà importé avant que la section existe : il est dans le compte sous son ancien repas (sauf si cette ligne
        // du compte correspond à une autre ligne du fichier)
        var inFile = {}, inFileAuto = {};
        m2.forEach(function (m) { inFile[mealKey(m)] = 1; if (m.auto) inFileAuto[m.day + "|" + m.meal_type + "|" + m.calories] = 1; });
        var asOld = function (m) {
          if (!m.oldType) return false;
          var k = mealKey(m, m.oldType), ka = m.day + "|" + m.oldType + "|" + m.calories;
          return (have[k] && !inFile[k]) || (m.auto && haveAuto[ka] && !inFileAuto[ka]);
        };
        var before = m2.length; m2 = m2.filter(function (m) { return !have[mealKey(m)] && !(m.auto && haveAuto[autoKey(m.day, m.meal_type, m.name, m.calories)]) && !asOld(m); }); existingMeals = before - m2.length;
      }
      if (w2.length) {
        var wd = w2.map(function (w) { return w.day; }).sort();
        var haveW = {};
        (await fetchAll("weight_logs", "logged_at", userId, wd[0], wd[wd.length - 1])).forEach(function (r) { haveW[localDay(r.logged_at)] = 1; });
        var b2 = w2.length; w2 = w2.filter(function (w) { return !haveW[w.day]; }); existingW = b2 - w2.length;
      }
    }
    addSkip(T("repas déjà dans Calosport"), existingMeals);
    addSkip(T("jour déjà pesé dans Calosport"), existingW);
    m2.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.h - b.h; });
    w2.sort(function (a, b) { return a.day < b.day ? -1 : 1; });
    // unité de poids : en-tête, sinon kg (on peut changer dans l'aperçu)
    if (!unit) {
      var vals = w2.map(function (w) { return w.value; }).sort(function (a, b) { return a - b; });
      var med = vals.length ? vals[Math.floor(vals.length / 2)] : 0;
      unit = med > 180 ? "lb" : "kg";
    }
    var wk = wkFiles.length ? await window.CalosportWorkoutImport.prepare(wkFiles, userId) : null;
    return { meals: m2, weights: w2, skipped: skipped, notes: notes, unit: unit, wk: wk };
  }

  function weightKg(v, unit) { return Math.round((unit === "lb" ? v * LB : v) * 10) / 10; }
  function validWeights(st) { return st.weights.filter(function (w) { var k = weightKg(w.value, st.unit); return k >= 25 && k <= 350; }); }
  function frDay(day) { var p = day.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function shortDay(day) { var p = day.split("-"); return p[2] + "/" + p[1] + "/" + p[0].slice(2); }

  /* ---------- affichage ---------- */
  function $(id) { return document.getElementById(id); }
  function setMsg(txt, ok) { var el = $("import-msg"); if (!el) return; el.textContent = txt || ""; el.className = "modal-msg" + (ok ? " ok" : ""); }

  function renderPreview() {
    var st = STATE, box = $("import-preview"); if (!box || !st) return;
    var ws = validWeights(st), badW = st.weights.length - ws.length;
    var html = "";
    if (st.wk) html += window.CalosportWorkoutImport.html(st.wk);
    var nWk = st.wk ? st.wk.sessions.length : 0;
    html += '<div class="import-sum">';
    if (st.meals.length) {
      html += "<div>🍽️ <b>" + st.meals.length + "</b> " + esc(T("repas")) + " · " + esc(T("du {a} au {b}", { a: frDay(st.meals[0].day), b: frDay(st.meals[st.meals.length - 1].day) })) + "</div>";
    }
    if (st.weights.length) {
      html += "<div>⚖️ <b>" + ws.length + "</b> " + esc(T("pesées")) + (ws.length ? " · " + esc(T("du {a} au {b}", { a: frDay(ws[0].day), b: frDay(ws[ws.length - 1].day) })) : "") + "</div>";
    }
    if (!st.meals.length && !ws.length && !nWk) html += "<div>" + esc(T("Rien de nouveau à importer.")) + "</div>";
    html += "</div>";

    if (st.weights.length) {
      html += '<div class="import-unit"><label for="import-unit">' + esc(T("Unité du poids dans le fichier")) + '</label>' +
        '<select id="import-unit" onchange="importSetUnit(this.value)">' +
        '<option value="kg"' + (st.unit === "kg" ? " selected" : "") + ">kg</option>" +
        '<option value="lb"' + (st.unit === "lb" ? " selected" : "") + ">" + esc(T("livres (lb)")) + "</option></select></div>";
      if (ws.length) html += '<div class="import-hint">' + esc(T("Vérifie : ta dernière pesée du fichier donnerait {n} kg.", { n: String(weightKg(ws[ws.length - 1].value, st.unit)).replace(".", ",") })) + "</div>";
      if (badW) html += '<div class="import-hint warn">' + esc(T("{n} pesée(s) hors de 25-350 kg ignorée(s) : vérifie l'unité.", { n: badW })) + "</div>";
    }

    if (st.meals.length) {
      html += '<div class="import-table-title">' + esc(T("Aperçu des repas")) + '</div><div class="import-table-wrap"><table class="import-table" translate="no"><thead><tr><th>' +
        esc(T("Date")) + "</th><th>" + esc(T("Repas")) + "</th><th>kcal</th><th>P</th><th>G</th><th>L</th></tr></thead><tbody>";
      st.meals.slice(-8).forEach(function (m) {
        html += "<tr><td>" + esc(shortDay(m.day)) + "</td><td>" + esc(m.name) + "</td><td>" + m.calories + "</td><td>" + m.protein_g + "</td><td>" + m.carbs_g + "</td><td>" + m.fat_g + "</td></tr>";
      });
      html += "</tbody></table></div>";
      if (st.meals.length > 8) html += '<div class="import-hint">' + esc(T("(les 8 plus récents sur {n})", { n: st.meals.length })) + "</div>";
    }
    if (ws.length) {
      html += '<div class="import-table-title">' + esc(T("Aperçu des pesées")) + '</div><div class="import-table-wrap"><table class="import-table" translate="no"><thead><tr><th>' +
        esc(T("Date")) + "</th><th>" + esc(T("Poids")) + "</th></tr></thead><tbody>";
      ws.slice(-5).forEach(function (w) { html += "<tr><td>" + esc(shortDay(w.day)) + "</td><td>" + String(weightKg(w.value, st.unit)).replace(".", ",") + " kg</td></tr>"; });
      html += "</tbody></table></div>";
    }
    var skipped = Object.assign({}, st.skipped);
    if (st.wk) Object.keys(st.wk.skipped).forEach(function (k) { skipped[k] = (skipped[k] || 0) + st.wk.skipped[k]; });
    var sk = Object.keys(skipped);
    if (sk.length || st.notes.length) {
      html += '<div class="import-table-title">' + esc(T("Lignes laissées de côté")) + '</div><ul class="import-skip">';
      sk.forEach(function (k) { html += "<li>" + esc(k) + " : " + skipped[k] + "</li>"; });
      st.notes.forEach(function (n) { html += "<li>" + esc(n) + "</li>"; });
      html += "</ul>";
    }
    box.innerHTML = html;
    var total = st.meals.length + ws.length, btn = $("import-go");
    if (btn) {
      btn.disabled = !total && !nWk;
      btn.textContent = nWk ? (total ? T("Tout importer") : nWk === 1 ? T("Importer 1 séance") : T("Importer {n} séances", { n: nWk })) : total ? T("Importer {n} lignes", { n: total }) : T("Importer");
    }
  }
  window.importRefresh = renderPreview;                          // appelés par import-workouts.js
  window.importShowError = function (msg) { setMsg(msg); };

  window.importSetUnit = function (u) { if (STATE) { STATE.unit = u === "lb" ? "lb" : "kg"; renderPreview(); } };

  window.openImportModal = function () {
    STATE = null;
    var f = $("import-file"); if (f) f.value = "";
    $("import-preview").innerHTML = "";
    $("import-step-pick").style.display = "";
    $("import-step-preview").style.display = "none";
    setMsg("");
    if (typeof openModal === "function") openModal("import-overlay"); else $("import-overlay").classList.add("open");
  };
  window.closeImportModal = function () {
    if (STATE && STATE.busy) return;
    STATE = null;
    if (typeof closeModal === "function") closeModal("import-overlay"); else $("import-overlay").classList.remove("open");
  };

  window.importFilesChosen = async function (input) {
    var files = input && input.files; if (!files || !files.length) return;
    setMsg(T("Lecture du fichier…"), true);
    try {
      var texts = await readFiles(files);
      if (!texts.length) throw new Error(T("Aucun fichier .csv trouvé."));
      var analyses = texts.map(function (x) { return analyseCsv(x.name, x.text); });
      var user = (typeof currentUser !== "undefined" && currentUser) ? currentUser : (await supabaseClient.auth.getUser()).data.user;
      if (!user) throw new Error(T("Session expirée : reconnecte-toi."));
      STATE = await prepare(analyses, user.id);
      STATE.userId = user.id;
      $("import-step-pick").style.display = "none";
      $("import-step-preview").style.display = "";
      setMsg("");
      renderPreview();
    } catch (e) {
      STATE = null;
      setMsg(e && e.message ? e.message : T("Fichier illisible."));
    }
  };

  window.importBack = function () { if (STATE && STATE.busy) return; window.openImportModal(); };

  window.importRun = async function () {
    var st = STATE; if (!st || st.busy) return;
    var ws = validWeights(st);
    var mealRows = st.meals.map(function (m) {
      return { user_id: st.userId, name: m.name, meal_type: m.meal_type, calories: m.calories, protein_g: m.protein_g,
        carbs_g: m.carbs_g, fat_g: m.fat_g, logged_at: toTs(m.day, m.h, m.mi) };
    });
    var wRows = ws.map(function (w) { return { user_id: st.userId, weight_kg: weightKg(w.value, st.unit), logged_at: toTs(w.day, w.h, w.mi) }; });
    var total = mealRows.length + wRows.length, nWk = st.wk ? st.wk.sessions.length : 0; if ((!total && !nWk) || (st.wk && st.wk.busy)) return;
    st.busy = true;
    var btn = $("import-go"); if (btn) btn.disabled = true;
    var done = 0, wkRes = null, inWk = false;
    var lock = function (on) { document.querySelectorAll("#import-preview select, #import-preview input").forEach(function (s) { s.disabled = on; }); };
    lock(true);
    try {
      var jobs = [["meals", mealRows], ["weight_logs", wRows]];
      for (var j = 0; j < jobs.length; j++) {
        for (var i = 0; i < jobs[j][1].length; i += BATCH) {
          var part = jobs[j][1].slice(i, i + BATCH);
          var r = await supabaseClient.from(jobs[j][0]).insert(part);
          if (r.error) throw new Error(r.error.message);
          done += part.length;
          setMsg(T("Import… {n} / {a}", { n: done, a: total }), true);
        }
      }
      if (nWk) {
        inWk = true;
        setMsg(T("Import des séances… {n} / {a}", { n: 0, a: nWk }), true);
        wkRes = await window.CalosportWorkoutImport.run(st.wk, function (n, a) { setMsg(T("Import des séances… {n} / {a}", { n: n, a: a }), true); });
      }
      st.busy = false; STATE = null;
      $("import-preview").innerHTML = "";
      $("import-step-preview").style.display = "none";
      $("import-step-pick").style.display = "";
      setMsg([wkRes ? (wkRes.done === 1 ? T("✓ 1 séance importée.") : T("✓ {n} séances importées.", { n: wkRes.done })) : "",
        total ? T("✓ {a} repas et {b} pesées importés.", { a: mealRows.length, b: wRows.length }) : ""].filter(Boolean).join(" "), true);
    } catch (e) {
      st.busy = false; lock(false);
      if (inWk) {
        st.meals = []; st.weights = []; // déjà importés : ne pas les renvoyer si on réessaie
        setMsg((total ? T("✓ {a} repas et {b} pesées importés.", { a: mealRows.length, b: wRows.length }) + " " : "") +
          T("Import des séances arrêté : {n} importée(s) sur {a}.", { n: e.done || 0, a: e.total || nWk }) + " " +
          (e.dirty ? T("Le dernier envoi n'a pas pu être annulé : il sera nettoyé au prochain import.") : T("Aucune séance n'est importée à moitié.")) + " " +
          T("Tu peux réessayer : les séances déjà ajoutées ne seront pas ajoutées deux fois.") + " (" + (e.message || "?") + ")");
      } else setMsg(T("Erreur après {n} lignes importées : {x}. Relance l'import : les lignes déjà ajoutées seront reconnues comme doublons.", { n: done, x: e.message || "?" }));
      if (btn) btn.disabled = false;
    }
  };

  // pour les tests (node / navigateur)
  window.CalosportImport = { parseCsv: parseCsv, parseNum: parseNum, parseDate: parseDate, analyseCsv: analyseCsv, unzipCsvs: unzipCsvs, mealType: mealType };

  /* ---------- traductions anglaises ---------- */
  if (typeof window.i18nAdd === "function") window.i18nAdd({
    "Importer mes données": "Import my data",
    "Le fichier est lu sur ton appareil uniquement. Tu verras un aperçu avant l'import. Rien d'existant n'est modifié ni supprimé, et les lignes déjà présentes ne sont pas ajoutées deux fois.":
      "The file is read on your device only. You will see a preview before importing. Nothing existing is changed or deleted, and rows already present are not added twice.",
    "Choisir un fichier": "Choose a file",
    "Aperçu avant import": "Preview before import",
    "Retour": "Back",
    "Fermer": "Close",
    "Importer": "Import",
    "Importer {n} lignes": "Import {n} rows",
    "Lecture du fichier…": "Reading file…",
    "repas": "meals",
    "pesées": "weigh-ins",
    "du {a} au {b}": "from {a} to {b}",
    "Rien de nouveau à importer.": "Nothing new to import.",
    "Unité du poids dans le fichier": "Weight unit in the file",
    "livres (lb)": "pounds (lb)",
    "Vérifie : ta dernière pesée du fichier donnerait {n} kg.": "Check: your latest weigh-in in the file would be {n} kg.",
    "{n} pesée(s) hors de 25-350 kg ignorée(s) : vérifie l'unité.": "{n} weigh-in(s) outside 25-350 kg skipped: check the unit.",
    "Aperçu des repas": "Meals preview",
    "Aperçu des pesées": "Weigh-ins preview",
    "Date": "Date", "Repas": "Meal", "Poids": "Weight",
    "(les 8 plus récents sur {n})": "(the 8 most recent of {n})",
    "Lignes laissées de côté": "Rows left out",
    "date illisible ou dans le futur": "unreadable or future date",
    "calories manquantes": "missing calories",
    "0 kcal": "0 kcal",
    "calories impossibles (> 10 000)": "impossible calories (> 10,000)",
    "poids manquant": "missing weight",
    "poids impossible": "impossible weight",
    "en double dans le fichier": "duplicate in the file",
    "pesée en double le même jour": "duplicate weigh-in on the same day",
    "repas déjà dans Calosport": "meal already in Calosport",
    "jour déjà pesé dans Calosport": "day already weighed in Calosport",
    "Repas importé": "Imported meal",
    "Aucun fichier .csv trouvé.": "No .csv file found.",
    "Fichier illisible.": "Unreadable file.",
    "Fichier .zip illisible.": "Unreadable .zip file.",
    "Session expirée : reconnecte-toi.": "Session expired: please log in again.",
    "Import… {n} / {a}": "Importing… {n} / {a}",
    "✓ {a} repas et {b} pesées importés.": "✓ {a} meals and {b} weigh-ins imported.",
    "Colonnes non reconnues : il faut au moins une colonne « date » et une colonne « calories » ou « poids ».": "Columns not recognised: you need at least a “date” column and a “calories” or “weight” column.",
    "Fichier très long : seules les {n} premières lignes sont lues.": "Very long file: only the first {n} rows are read.",
    "Fichier trop gros dans le .zip (25 Mo maximum).": "File too big inside the .zip (25 MB max).",
    "Ce navigateur ne sait pas ouvrir les .zip : décompresse le fichier et choisis les fichiers .csv.": "This browser can't open .zip files: unzip it and choose the .csv files.",
    "« {x} » est trop gros (25 Mo maximum).": "“{x}” is too big (25 MB max).",
    "« {x} » n'est pas un fichier CSV.": "“{x}” is not a CSV file.",
    "Erreur après {n} lignes importées : {x}. Relance l'import : les lignes déjà ajoutées seront reconnues comme doublons.": "Error after {n} rows imported: {x}. Run the import again: rows already added will be recognised as duplicates.",
  });
})();
