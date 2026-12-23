/* =====================================================================
   import-workouts.js — Réglages → « Importer mes données » : les séances
   (chantier 51 ; chargé avant import-data.js, qui lit les fichiers,
   ouvre la fenêtre et appelle window.CalosportWorkoutImport)
   ---------------------------------------------------------------------
   - Un CSV de séances est reconnu à ses colonnes (une ligne par série,
     ou une ligne par séance de cardio), en français ou en anglais.
   - Tout est lu dans le navigateur ; rien n'est écrit avant l'appui sur
     « Importer ». L'import AJOUTE seulement : workouts (terminées),
     exercises, workout_sets, et les exercices à créer.
   - Doublon = une séance qui commence à la même minute existe déjà.
   - Envoi par petits lots : en cas d'erreur, le lot en cours est retiré,
     jamais de séance à moitié importée.
   ===================================================================== */
(function () {
  "use strict";

  var LB = 0.45359237, MILE = 1.609344;
  var BATCH_SESSIONS = 20, BATCH_SETS = 400;
  var JOURNAL = "calosport-import-encours";
  // Mêmes groupes que la page Sport (sport-planning.js)
  var MUSCLES = ["Pectoraux", "Dos", "Épaules", "Biceps", "Triceps", "Avant-bras", "Abdominaux",
    "Jambes", "Quadriceps", "Ischios", "Fessiers", "Mollets", "Cardio", "Autre"];

  function T(s, p) {
    if (typeof window.t === "function") return window.t(s, p);
    return p ? s.replace(/\{(\w+)\}/g, function (m, k) { return p[k] != null ? p[k] : m; }) : s;
  }
  function esc(s) { return window.escHtml(s); }
  // Coupe sans laisser une moitié d'emoji (refusée par la base)
  function cut(s, max) { return s.slice(0, max).replace(/[\ud800-\udbff]$/, "").trim(); }
  function clean(s, max) {
    return cut(String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim(), max);
  }
  function plain(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe"); }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.from(b).map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  /* ---------- colonnes ---------- */
  var UNITS = { kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", lb: "lb", lbs: "lb", livres: "lb", pounds: "lb",
    km: "km", kilometres: "km", kilometers: "km", mi: "mi", mile: "mi", miles: "mi", m: "m", metres: "m", meters: "m",
    min: "min", mins: "min", minutes: "min", s: "s", sec: "s", secs: "s", seconds: "s", secondes: "s", h: "h", heures: "h", hours: "h",
    kcal: "kcal", cal: "kcal", kj: "kj" };
  // « Poids (kg) », « weight_lbs », « duration_seconds » → { key: "poids", unit: "kg" }
  function headerInfo(raw) {
    var s = plain(raw), unit = null;
    s = s.replace(/[(\[]([^)\]]*)[)\]]/g, function (m, x) { var u = UNITS[x.replace(/[.\s]/g, "")]; if (u) unit = unit || u; return " "; });
    var words = s.replace(/[^a-z0-9]+/g, " ").trim().split(" ");
    if (!unit && words.length > 1 && UNITS[words[words.length - 1]]) unit = UNITS[words.pop()];
    return { key: words.join(" "), unit: unit };
  }
  var ALIASES = {
    date: ["date", "jour", "day", "workout date", "date de la seance", "date seance", "date heure", "date et heure", "datetime"],
    start: ["start time", "start", "start date", "started at", "debut", "heure de debut", "heure debut", "date de debut", "time", "heure"],
    end: ["end time", "end", "end date", "ended at", "fin", "heure de fin", "heure fin", "date de fin"],
    session: ["workout name", "nom de seance", "nom de la seance", "seance", "workout", "workout title", "title", "titre", "session", "session name",
      "nom de l entrainement", "entrainement", "routine", "activity", "activity type", "activity name", "activite", "type d activite", "sport"],
    duration: ["duree", "duration", "workout duration", "duree de la seance", "duree seance", "duree de seance", "duree totale", "elapsed time", "moving time"],
    setDuration: ["seconds", "secondes", "duree de la serie", "duree de serie", "duree serie", "duree d une serie", "set duration", "exercise duration"],
    energy: ["energie", "energy", "calories", "kcal", "kcal brulees", "calories brulees", "calories burned", "energie active", "active energy", "energy burned"],
    exercise: ["exercice", "exercise", "exercise name", "exercise title", "nom de l exercice", "nom exercice", "mouvement"],
    superset: ["superset", "superset id", "supersets"],
    setNo: ["n de serie", "n serie", "no serie", "no de serie", "numero de serie", "numero serie", "serie", "set", "set index", "set order", "set number", "ordre de la serie"],
    setCount: ["series", "sets", "nombre de series", "nb series", "nb de series"],
    setType: ["type de serie", "type serie", "set type"],
    reps: ["reps", "rep", "repetitions", "repetition", "nombre de repetitions"],
    weight: ["poids", "weight", "charge", "load"],
    weightUnit: ["weight unit", "unite de poids", "unite poids", "unite du poids"],
    distance: ["distance"],
    distanceUnit: ["distance unit", "unite de distance", "unite distance"],
    incline: ["inclinaison", "incline", "pente"],
    steps: ["pas", "steps", "nombre de pas"],
    effort: ["effort", "rpe", "difficulte", "difficulty", "ressenti", "intensite", "intensity"],
    sessionNotes: ["workout notes", "description", "notes de seance", "notes de la seance", "note de seance"],
    notes: ["notes", "note", "commentaire", "commentaires"],
    exNotes: ["exercise notes", "exercise note", "notes de l exercice", "notes exercice"],
    done: ["terminee", "termine", "completed"],
    summary: ["exercise calories", "exercise minutes", "reps per set"],
    food: ["meal", "repas", "aliment", "food", "protein", "proteines", "carbs", "carbohydrates", "glucides", "fat", "lipides"]
  };
  function mapColumns(header) {
    var info = header.map(headerInfo), cols = { units: {} };
    Object.keys(ALIASES).forEach(function (k) {
      var best = -1, rank = 1e9;
      info.forEach(function (h, i) { var r = ALIASES[k].indexOf(h.key); if (r >= 0 && r < rank) { rank = r; best = i; } });
      if (best >= 0) { cols[k] = best; cols.units[k] = info[best].unit; }
    });
    return cols;
  }
  // "sets" = séances, "summary" = résumé d'exercices sans détail des séries, null = autre fichier
  function detect(header) {
    var c = mapColumns(header), has = function (k) { return c[k] != null; };
    if (!has("date") && !has("start")) return null;
    if (has("summary")) return "summary";
    if (has("exercise")) return ["setNo", "setCount", "reps", "weight", "setDuration", "distance", "duration"].some(has) ? "sets" : "summary";
    if (has("session") && !has("food") && (has("duration") || has("distance") || (has("start") && has("end")))) return "sets";
    return null;
  }

  /* ---------- valeurs ---------- */
  // Poids, distances, répétitions : une seule virgule = virgule décimale (« 62,125 »)
  function num(v) {
    var s = String(v == null ? "" : v).replace(/[^0-9,.\-]/g, "");
    if (!/\d/.test(s)) return null;
    var c = s.lastIndexOf(","), d = s.lastIndexOf(".");
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else s = s.replace(",", ".");
    var n = Number(s); return isFinite(n) ? n : null;
  }
  // « 1h 5m », « 45 min », « 1:05:00 », « 65 » (unité de l'en-tête, sinon `dflt`) → secondes
  function seconds(v, unit, dflt) {
    var s = plain(v).trim(), m; if (!s) return null;
    if ((m = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2})(?:[.,]\d+)?)?$/)))
      return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : (unit === "h" ? +m[1] * 3600 + +m[2] * 60 : +m[1] * 60 + +m[2]);
    var tot = 0, found = false;
    s.replace(/(\d+(?:[.,]\d+)?)\s*(heures?|hours?|hrs?|h|minutes?|mins?|mn|m|secondes?|seconds?|secs?|s)(?![a-z])/g, function (x, n, u) {
      found = true; tot += num(n) * (u[0] === "h" ? 3600 : u[0] === "m" ? 60 : 1); return "";
    });
    if (found) { if ((m = s.match(/h\s*(\d{1,2})$/))) tot += +m[1] * 60; return Math.round(tot); } // « 1h05 »
    var n = num(s); if (n == null || n < 0) return null;
    unit = unit || dflt; return Math.round(n * (unit === "h" ? 3600 : unit === "min" ? 60 : 1));
  }
  var MONTHS = ["jan", "fe", "mar", "a[pv]", "ma[iy]", "ju(?:n|in)", "ju(?:l|il)", "ao?u", "sep", "oct", "nov", "dec"];
  function parseDay(v, order) { // → { y, m, d, rest } ; rest = ce qui suit la date (l'heure)
    var s = plain(v).trim(), m, y, mo, d;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/))) {
      y = +m[3] < 100 ? +m[3] + 2000 : +m[3]; mo = order === "mdy" ? +m[1] : +m[2]; d = order === "mdy" ? +m[2] : +m[1];
    } else {
      var name;
      if ((m = s.match(/^(?:[a-z]+\.?,?\s+)?(\d{1,2})(?:er|st|nd|rd|th)?[\s-]+([a-z]+)\.?,?[\s-]+(\d{4})(?!\d)/))) { d = +m[1]; name = m[2]; y = +m[3]; }
      else if ((m = s.match(/^(?:[a-z]+,\s+)?([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/))) { name = m[1]; d = +m[2]; y = +m[3]; }
      else return null;
      mo = MONTHS.findIndex(function (x) { return new RegExp("^" + x).test(name); }) + 1;
    }
    var dt = new Date(y, mo - 1, d);
    if (!mo || dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || y < 1990) return null; // 31/02 refusé
    return { y: y, m: mo, d: d, rest: s.slice(m[0].length) };
  }
  function parseClock(v) {
    var m = plain(v).match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?(?::\d{2}(?:\.\d+)?)?\s*([ap])?\.?(?:m\.?)?(?![a-z0-9])/);
    if (!m || (m[2] == null && !m[3] && !/\dh/.test(plain(v).replace(/\s/g, "")))) return null;
    var h = +m[1], mi = +(m[2] || 0);
    if (m[3]) { if (h === 12) h = 0; if (m[3] === "p") h += 12; }
    return h > 23 || mi > 59 ? null : [h, mi];
  }
  // Date + heure en heure locale de l'appareil (sauf si le fichier précise un fuseau)
  function parseStart(dateV, timeV, order) {
    var s = String(dateV || "").trim(), out;
    if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$/.test(s)) {
      out = new Date(s.replace(" ", "T").replace(/([+-]\d\d)(\d\d)$/, "$1:$2")); if (isNaN(out)) return null; out.setSeconds(0, 0);
    } else {
      var day = parseDay(s, order); if (!day) return null;
      var hm = (timeV && parseClock(timeV)) || parseClock(day.rest) || [12, 0];
      out = new Date(day.y, day.m - 1, day.d, hm[0], hm[1], 0, 0);
    }
    return out.getFullYear() < 1990 || out.getTime() > Date.now() + 86400000 ? null : out;
  }
  // 03/04/2025 : jour/mois, sauf preuve du contraire ; ambiguous = la personne choisit dans l'aperçu
  function guessOrder(values) {
    var dmy = false, mdy = false, any = false, ampm = false;
    values.forEach(function (v) {
      var m = String(v || "").trim().match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}(.*)$/); if (!m) return;
      any = true; if (+m[1] > 12) dmy = true; else if (+m[2] > 12) mdy = true; if (/[ap]\.?m/i.test(m[3])) ampm = true;
    });
    return { order: (mdy && !dmy) || (ampm && !dmy) ? "mdy" : "dmy", ambiguous: any && !dmy && !mdy };
  }
  function effort(v) {
    var s = plain(v).trim(); if (!s) return null;
    var n = /^\d+([.,]\d+)?(\s*\/\s*10)?$/.test(s) ? num(s.split("/")[0]) : null;
    if (n != null) return n >= 1 && n <= 10 ? Math.round(n) : null; // la base veut un entier de 1 à 10
    if (/max/.test(s)) return 10;
    if (/(tres|very|extreme).*(dur|diff|hard)|extreme/.test(s)) return 9;
    if (/diffic|dur|hard/.test(s)) return 8;
    if (/moder|moyen|medium/.test(s)) return 7;
    if (/facil|easy|leger|light/.test(s)) return 6;
    return null;
  }
  // Type de série : "warmup", "drop", "work" ou null (ligne qui n'est pas une série : minuteur, note)
  function setKind(type, no) {
    var s = plain(type).trim() || plain(no).trim();
    if (/echauf|warm|^w$|^e$/.test(s)) return "warmup";
    if (/drop|degress|^d$/.test(s)) return "drop";
    if (/rest|repos|timer|minuteur|^notes?$/.test(s)) return null;
    return "work";
  }

  /* ---------- lecture des séances d'un fichier ---------- */
  function analyse(csv, forcedOrder) {
    var c = mapColumns(csv.header), rows = csv.rows, U = c.units;
    var res = { sessions: [], skipped: {}, extras: {}, needWeightUnit: false, needDistUnit: false };
    var skip = function (why, n) { res.skipped[why] = (res.skipped[why] || 0) + (n || 1); };
    var dateCol = c.date != null ? c.date : c.start, timeCol = c.date != null && c.start != null ? c.start : null;
    var g = guessOrder(rows.map(function (r) { return r[dateCol]; }));
    res.order = forcedOrder || g.order; res.ambiguous = g.ambiguous;
    var at = function (r, k) { return c[k] == null || r[c[k]] == null ? "" : String(r[c[k]]).trim(); };
    // « duration » à côté d'une heure de fin, ou en plus d'une durée de séance = durée de la série
    var durIsSet = c.duration != null && c.setDuration == null && c.end != null && c.exercise != null;
    var byKey = new Map(), last = null;

    rows.forEach(function (r) {
      if (r.every(function (x) { return !String(x).trim(); })) return;
      var start = parseStart(r[dateCol], timeCol != null ? r[timeCol] : "", res.order);
      if (!start) { skip(T("date illisible ou dans le futur")); return; }
      if (/^(non|no|false|0)$/.test(plain(at(r, "done")))) { skip(T("séance pas terminée")); return; }
      var exName = clean(at(r, "exercise"), 200), name = clean(at(r, "session"), 200);
      var key = start.getTime() + "|" + name.toLowerCase(), s = byKey.get(key);
      if (!s) {
        s = { start: start, min: start.getTime(), name: name, sec: null, kcal: null, notes: [], exNotes: [], exos: new Map(), bare: [] };
        byKey.set(key, s);
      }
      last = key;
      // infos de la séance (répétées sur chaque ligne)
      if (s.sec == null) {
        var sec = null;
        if (c.end != null && at(r, "end")) {
          var e = parseStart(at(r, "end"), "", res.order), hm = e ? null : parseClock(at(r, "end"));
          if (hm) { e = new Date(start); e.setHours(hm[0], hm[1], 0, 0); if (e < start) e.setDate(e.getDate() + 1); }
          if (e && e > start) sec = (e - start) / 1000;
        }
        if (sec == null && !durIsSet) sec = seconds(at(r, "duration"), U.duration, "min");
        if (sec > 0 && sec < 86400) s.sec = sec;
      }
      if (s.kcal == null) { var kc = num(at(r, "energy")); if (kc > 0) { kc = Math.round(U.energy === "kj" ? kc / 4.184 : kc); if (kc > 0 && kc <= 20000) s.kcal = kc; } }
      if (num(at(r, "incline")) > 0) res.extras.incline = 1;
      if (num(at(r, "steps")) > 0) res.extras.steps = 1;
      if (at(r, "superset")) res.extras.superset = 1;
      var note = clean(at(r, "notes"), 1000), exNote = clean(at(r, "exNotes"), 1000);
      var sNote = clean(at(r, "sessionNotes"), 1000);
      if (sNote) s.notes.push({ ex: "", txt: sNote });
      if (note) s.notes.push({ ex: exName, txt: note });
      if (exNote) s.exNotes.push({ ex: exName, txt: exNote });

      // la série
      var kind = setKind(at(r, "setType"), at(r, "setNo"));
      if (!kind) { skip(T("ligne sans série (repos, note)")); return; }
      var wu = UNITS[plain(at(r, "weightUnit"))] || U.weight, du = UNITS[plain(at(r, "distanceUnit"))] || U.distance;
      var set = { kind: kind, reps: num(at(r, "reps")), w: num(at(r, "weight")), wu: wu === "kg" || wu === "lb" ? wu : null,
        dist: num(at(r, "distance")), du: du === "km" || du === "mi" || du === "m" ? du : null,
        sec: c.setDuration != null ? seconds(at(r, "setDuration"), U.setDuration, "s") : durIsSet ? seconds(at(r, "duration"), U.duration, "s") : null,
        rpe: effort(at(r, "effort")) };
      if (set.w != null && (set.w < 0 || set.w > 2300)) { set.w = null; skip(T("charge impossible (série gardée sans charge)")); }
      if (!(set.dist > 0)) set.dist = null;
      if (!(set.sec > 0) || set.sec >= 86400) set.sec = null;
      set.reps = set.reps != null && set.reps >= 0.5 && set.reps <= 10000 ? Math.round(set.reps) : null;
      if (!exName) { s.bare.push(set); return; }
      if (set.reps == null && set.dist == null && set.sec == null) { skip(T("série vide")); return; }
      if (set.w > 0 && !set.wu) res.needWeightUnit = true;
      if (set.dist != null && !set.du) res.needDistUnit = true;
      var ek = plain(exName);
      if (!s.exos.has(ek)) s.exos.set(ek, { key: ek, name: exName, sets: [] });
      var count = c.setNo == null && c.setCount != null ? Math.min(50, Math.max(1, Math.round(num(at(r, "setCount")) || 1))) : 1;
      for (var i = 0; i < count; i++) s.exos.get(ek).sets.push(set);
    });
    // Fichier coupé (trop long) : la dernière séance lue est peut-être incomplète
    if (csv.truncated && last != null) byKey.delete(last);

    byKey.forEach(function (s) {
      if (!s.exos.size) {
        // Séance sans exercice (marche, course…) : gardée si on connaît la durée ou la distance
        var b = s.bare[0], sec = b ? b.sec || s.sec : null, dist = b ? b.dist : null;
        if (!s.name || (!sec && !dist)) { skip(T("séance sans exercice ni durée")); return; }
        if (dist && !b.du) res.needDistUnit = true;
        s.exos.set(plain(s.name), { key: plain(s.name), name: s.name, cardio: true,
          sets: [{ kind: "work", reps: null, w: null, wu: null, dist: dist, du: b.du, sec: sec, rpe: b.rpe }] });
      }
      s.note = sessionNote(s);
      res.sessions.push(s);
    });
    res.sessions.sort(function (a, b) { return a.min - b.min; });
    return res;
  }
  function sessionNote(s) {
    var all = s.notes, same = all.length && all.every(function (n) { return n.txt === all[0].txt; }), out = [];
    var add = function (x) { if (out.indexOf(x) < 0) out.push(x); };
    if (same && (all.length > 1 || s.exos.size < 2)) add(all[0].txt);
    else all.forEach(function (n) { add(n.ex ? n.ex + " : " + n.txt : n.txt); });
    s.exNotes.forEach(function (n) { add(n.ex ? n.ex + " : " + n.txt : n.txt); });
    return cut(out.join("\n"), 1000) || null;
  }

  /* ---------- correspondance des exercices ---------- */
  var STOP = { de: 1, du: 1, des: 1, la: 1, le: 1, les: 1, a: 1, au: 1, aux: 1, en: 1, l: 1, d: 1, with: 1, the: 1, on: 1, avec: 1, et: 1, and: 1 };
  function words(name) {
    var s = plain(name).replace(/[^a-z0-9]+/g, " ").replace(/\b(push|pull|chin|sit|step)(ups?|downs?)\b/g, "$1 $2").replace(/\bskullcrushers?\b/g, "skull crusher").trim();
    return s.split(" ").filter(function (w) { return w && !STOP[w]; })
      .map(function (w) { return w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; });
  }
  function nameKey(name) { return Array.from(new Set(words(name))).sort().join(" "); }
  // Autres écritures sûres des exercices communs. Une variante absente d'ici (inclinaison, prise, machine…)
  // n'est pas rapprochée : mieux vaut proposer de la créer qu'une mauvaise correspondance.
  var SYN = {
    "Développé couché": ["bench press barbell", "flat bench press barbell", "flat bench press", "developpe couche barre"],
    "Développé couché haltères": ["flat dumbbell bench press", "developpe couche avec halteres", "developpe couche haltere"],
    "Développé incliné haltères": ["incline bench press dumbbell", "incline press dumbbell", "developpe incline avec halteres"],
    "Écarté couché haltères": ["chest fly dumbbell", "fly dumbbell", "ecarte haltere", "ecartes halteres"],
    "Pompes": ["push up", "pompe", "pompes poids du corps"],
    "Dips": ["dip", "dips poids du corps"],
    "Squat": ["squat barbell", "barbell back squat", "back squat", "squat barre", "back squat barre"],
    "Squat gobelet": ["goblet squat dumbbell", "goblet squat", "goblet squat haltere", "squat goblet haltere"],
    "Presse à cuisses": ["leg press machine", "presse cuisse", "presse a cuisses machine"],
    "Fentes": ["lunge dumbbell", "fente", "fentes halteres"],
    "Soulevé de terre": ["deadlift barbell", "conventional deadlift", "souleve de terre barre"],
    "Soulevé de terre roumain": ["romanian deadlift barbell", "souleve de terre roumain barre", "rdl"],
    "Extension des jambes": ["leg extension machine", "extension jambe", "leg extension", "extension des jambes machine"],
    "Leg curl": ["leg curl machine"],
    "Mollets debout": ["standing calf raise", "standing calf raise machine", "mollets debout machine", "extension mollets debout"],
    "Tractions": ["pull up", "traction", "tractions poids du corps"],
    "Tirage vertical": ["lat pulldown cable", "lat pulldown machine", "lat pull down", "tirage vertical poulie", "tirage vertical machine"],
    "Rowing barre": ["bent over row barbell", "barbell bent over row", "row barbell", "rowing barre penche"],
    "Rowing haltère": ["dumbbell row", "row dumbbell", "one arm dumbbell row", "rowing halteres"],
    "Tirage horizontal": ["seated row cable", "seated cable row", "tirage horizontal poulie"],
    "Développé épaules haltères": ["shoulder press dumbbell", "seated shoulder press dumbbell", "developpe epaule haltere"],
    "Développé militaire": ["overhead press barbell", "military press", "military press barbell", "developpe militaire barre"],
    "Élévations latérales": ["lateral raise dumbbell", "lateral raise", "elevations laterales halteres", "side lateral raise"],
    "Élévations frontales": ["front raise dumbbell", "elevations frontales halteres"],
    "Oiseau haltères": ["reverse fly dumbbell", "rear delt fly dumbbell", "rear delt reverse fly dumbbell", "oiseau"],
    "Curl biceps barre": ["bicep curl barbell", "biceps curl barbell", "curl barre"],
    "Curl biceps haltères": ["bicep curl dumbbell", "biceps curl dumbbell", "curl halteres"],
    "Curl marteau": ["hammer curl dumbbell", "curl marteau halteres"],
    "Extensions triceps poulie": ["triceps pushdown cable", "triceps push down", "triceps pushdown cable straight bar", "extension triceps poulie"],
    "Extension triceps haltère": ["triceps extension dumbbell", "extension triceps halteres"],
    "Barre au front": ["skullcrusher", "skullcrusher barbell", "skull crusher barbell"],
    "Gainage (planche)": ["plank", "planche", "gainage"],
    "Relevé de jambes": ["leg raise", "releve jambe"],
    "Course à pied": ["running", "run", "course"],
    "Vélo": ["cycling", "biking", "velo"],
    "Rameur": ["rowing machine", "rameur"],
    "Corde à sauter": ["jump rope", "skipping rope"]
  };
  var SYN_KEYS = {};
  Object.keys(SYN).forEach(function (fr) { SYN[fr].forEach(function (s) { SYN_KEYS[nameKey(s)] = fr; }); });

  function findMatch(name, lib) {
    var k = nameKey(name), p = plain(name).trim(), i;
    if (!k) return null;
    var pick = function (test) { return lib.find(function (l) { return l.user_id && test(l); }) || lib.find(function (l) { return !l.user_id && test(l); }); };
    var hit = pick(function (l) { return plain(l.name).trim() === p; })
      || pick(function (l) { return l.k === k || l.kEn === k; });
    if (hit) return hit;
    i = SYN_KEYS[k]; return i ? lib.find(function (l) { return !l.user_id && l.name === i; }) || null : null;
  }
  var MUSCLE_HINTS = [
    ["Avant-bras", /farmer|wrist|poignet|avant bras|forearm|grip/], ["Fessiers", /fess|glute|hip thrust|abduct|pont/],
    ["Ischios", /leg curl|ischio|hamstring|romanian|roumain|good morning/], ["Quadriceps", /leg extension|extension jambe|quad|sissy/],
    ["Mollets", /mollet|calf|calve/], ["Jambes", /squat|lunge|fente|leg press|presse|step up|adduct|jambe arriere/],
    ["Abdominaux", /crunch|abdo|ab wheel|gainage|planche|plank|sit up|releve jambe|leg raise|knee raise|twist|oblique|core/],
    ["Cardio", /\brun|\bcourse|\bvelo|\bbike|\bcycl|\bmarche|\bwalk|tread|tapis|ellipti|rameur|rowing machine|swim|natation|corde|jump rope|stair|hik|randonn|cardio/],
    ["Triceps", /tricep|push down|skull|barre front|kickback/], ["Épaules", /epaule|shoulder|lateral raise|front raise|elevation|militaire|overhead press|delt|oiseau|face pull|arnold|upright|reverse fly/],
    ["Dos", /\bdo\b|\bdos\b|\bback|\brow|tirage|traction|pull|chin up|\blat\b|deadlift|souleve|shrug|lombaire|hyperextension/],
    ["Biceps", /bicep|curl/], ["Pectoraux", /pec|chest|bench|couche|incline|ecarte|fly|push up|pompe|dip/]
  ];
  function guessMuscle(name, cardio) {
    var s = words(name).join(" ");
    for (var i = 0; i < MUSCLE_HINTS.length; i++) if (MUSCLE_HINTS[i][1].test(s)) return MUSCLE_HINTS[i][0];
    return cardio ? "Cardio" : "Autre";
  }
  var BODYWEIGHT = /pull up|chin up|traction|\bdip\b|push up|pompe|gainage|planche|plank|crunch|sit up|leg raise|knee raise|releve jambe|muscle up|burpee|pistol|air squat|inverted row|mountain climber|hyperextension|poid corp|bodyweight/;

  /* ---------- préparation de l'aperçu ---------- */
  function kg(set, wk) { return set.w == null ? null : (set.wu || wk.weightUnit) === "lb" ? set.w * LB : set.w; }
  function km(set, wk) { var u = set.du || wk.distUnit; return set.dist == null ? null : set.dist * (u === "mi" ? MILE : u === "m" ? 0.001 : 1); }

  async function readAll(build) {
    var out = [];
    for (var page = 0; page < 100; page++) {
      var r = await build().range(page * 1000, page * 1000 + 999);
      if (r.error) throw new Error(r.error.message);
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < 1000) break;
    }
    return out;
  }
  // Minutes de début déjà prises. Le filtre sur un id au hasard rend la demande unique : jamais de vieille
  // copie du mode hors ligne ici (sinon une séance déjà importée pourrait revenir en double).
  async function takenMinutes(userId, sessions) {
    if (!sessions.length) return new Set();
    var from = new Date(sessions[0].min).toISOString(), to = new Date(sessions[sessions.length - 1].min + 59999).toISOString(), rnd = uuid();
    var rows = await readAll(function () {
      return supabaseClient.from("workouts").select("id, scheduled_at").eq("user_id", userId).neq("id", rnd)
        .gte("scheduled_at", from).lte("scheduled_at", to).order("scheduled_at", { ascending: true }).order("id");
    });
    return new Set(rows.map(function (w) { return Math.floor(Date.parse(w.scheduled_at) / 60000); }));
  }
  async function requireNetwork() {
    var pending = window.offlinePendingCount ? await window.offlinePendingCount() : 0;
    if (pending && navigator.onLine !== false && window.offlineFlush) { await window.offlineFlush(); pending = await window.offlinePendingCount(); }
    if (navigator.onLine === false || pending) throw new Error(T("Il faut une connexion Internet pour importer des séances. Réessaie quand tu auras du réseau."));
  }
  // Un seul import à la fois, même avec deux onglets
  function withLock(fn) {
    if (!navigator.locks || !navigator.locks.request) return fn();
    return navigator.locks.request("calosport-import", { ifAvailable: true }, function (l) {
      if (!l) throw new Error(T("Un import est déjà en cours dans un autre onglet."));
      return fn();
    });
  }
  // Page fermée en plein envoi : les séances de ce lot restées sans aucune série sont retirées, pour pouvoir être réimportées
  async function cleanInterrupted(userId) {
    var j = null; try { j = JSON.parse(localStorage.getItem(JOURNAL) || "null"); } catch (e) {}
    if (!j || j.uid !== userId || !Array.isArray(j.ids) || !j.ids.length) return;
    var ex = await supabaseClient.from("exercises").select("id, workout_id").in("workout_id", j.ids).neq("id", uuid());
    if (ex.error) throw new Error(ex.error.message);
    var full = {}, exIds = (ex.data || []).map(function (e) { return e.id; });
    for (var i = 0; i < exIds.length; i += 100) {
      var st = await supabaseClient.from("workout_sets").select("exercise_id").in("exercise_id", exIds.slice(i, i + 100)).neq("id", uuid());
      if (st.error) throw new Error(st.error.message);
      (st.data || []).forEach(function (s) { full[s.exercise_id] = 1; });
    }
    var keep = {}; (ex.data || []).forEach(function (e) { if (full[e.id]) keep[e.workout_id] = 1; });
    var gone = j.ids.filter(function (id) { return !keep[id]; });
    if (gone.length) { var d = await supabaseClient.from("workouts").delete().in("id", gone).eq("user_id", userId); if (d.error) throw new Error(d.error.message); }
    try { localStorage.removeItem(JOURNAL); } catch (e) {}
  }

  // files : [{ csv }]
  async function prepare(files, userId) {
    await requireNetwork();
    await withLock(function () { return cleanInterrupted(userId); });
    var r = await supabaseClient.from("exercise_library").select("id, user_id, name, name_en, muscle_group, equipment").order("name").limit(1000);
    if (r.error) throw new Error(r.error.message);
    var lib = (r.data || []).filter(function (l) { return !l.user_id || l.user_id === userId; });
    lib.forEach(function (l) { l.k = nameKey(l.name); l.kEn = l.name_en ? nameKey(l.name_en) : null; });
    var bw = await supabaseClient.from("weight_logs").select("weight_kg, logged_at").eq("user_id", userId).order("logged_at", { ascending: false }).limit(1000);
    var pr = await supabaseClient.from("profiles").select("weight_kg").eq("id", userId).maybeSingle();
    var wk = { files: files, userId: userId, lib: lib, order: null, weightUnit: window.userUnits && window.userUnits.weight === "lb" ? "lb" : "kg", distUnit: "km", touched: {},
      body: (bw.data || []).map(function (b) { return { t: Date.parse(b.logged_at), kg: Number(b.weight_kg) }; }),
      bodyNow: pr.data && pr.data.weight_kg ? Number(pr.data.weight_kg) : null };
    await rebuild(wk);
    return wk;
  }
  async function rebuild(wk) {
    var sessions = [], seen = {}, dup = 0;
    wk.skipped = {}; wk.extras = {}; wk.ambiguous = wk.needWeightUnit = wk.needDistUnit = false;
    wk.files.forEach(function (f) {
      var a = analyse(f.csv, wk.order), mine = {};
      Object.keys(a.skipped).forEach(function (k) { wk.skipped[k] = (wk.skipped[k] || 0) + a.skipped[k]; });
      Object.assign(wk.extras, a.extras);
      wk.ambiguous = wk.ambiguous || a.ambiguous; wk.shownOrder = a.order;
      wk.needWeightUnit = wk.needWeightUnit || a.needWeightUnit; wk.needDistUnit = wk.needDistUnit || a.needDistUnit;
      a.sessions.forEach(function (s) { if (seen[s.min]) { dup++; return; } mine[s.min] = 1; sessions.push(s); });
      Object.assign(seen, mine);
    });
    if (dup) wk.skipped[T("séance en double dans les fichiers")] = dup;
    sessions.sort(function (a, b) { return a.min - b.min; });
    var taken = await takenMinutes(wk.userId, sessions);
    wk.total = sessions.length;
    wk.sessions = sessions.filter(function (s) { return !taken.has(s.min / 60000); });
    wk.already = wk.total - wk.sessions.length;
    buildExos(wk);
  }
  function bodyAt(wk, t) {
    var best = null; wk.body.forEach(function (b) { if (!best || Math.abs(b.t - t) < Math.abs(best.t - t)) best = b; });
    return best ? best.kg : wk.bodyNow;
  }
  function buildExos(wk) {
    var map = new Map();
    wk.sessions.forEach(function (s) {
      s.exos.forEach(function (e) {
        var x = map.get(e.key);
        if (!x) { x = { key: e.key, name: e.name, sets: 0, reps: 0, loads: [], cardio: false }; map.set(e.key, x); }
        e.sets.forEach(function (st) {
          x.sets++; if (st.reps != null) x.reps++;
          if (st.w > 0) x.loads.push({ st: st, t: s.min });
          if (e.cardio || (st.reps == null && st.dist != null)) x.cardio = true;
        });
      });
    });
    wk.exos = Array.from(map.values());
    wk.exos.forEach(function (x) {
      var old = wk.touched[x.key] || {}, hit = findMatch(x.name, wk.lib);
      x.match = old.match !== undefined ? old.match : hit ? hit.id : "";
      x.muscle = old.muscle || guessMuscle(x.name, x.cardio);
      setBodyweight(wk, x);
    });
    // Ce qui est à vérifier (exercices à créer) d'abord
    wk.exos.sort(function (a, b) { return (a.match ? 1 : 0) - (b.match ? 1 : 0) || a.name.localeCompare(b.name, "fr"); });
  }
  function libOf(wk, id) { return id ? wk.lib.find(function (l) { return l.id === id; }) : null; }
  function setBodyweight(wk, x) {
    var l = libOf(wk, x.match), old = wk.touched[x.key] || {};
    x.isBw = BODYWEIGHT.test(words(x.name).join(" ")) || !!(l && l.equipment === "Poids du corps");
    // Charge du fichier = poids de la personne (à 7 % près, sur toutes les séries) → ce n'est pas du lest
    x.auto = x.isBw && x.loads.length > 0 && x.loads.every(function (o) { var b = bodyAt(wk, o.t); return b > 0 && Math.abs(kg(o.st, wk) - b) <= b * 0.07; });
    x.zero = old.zero !== undefined ? old.zero : x.auto;
  }

  /* ---------- aperçu ---------- */
  var CUR = null;
  function day(ms) { return new Date(ms).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }); }
  function option(v, label, on) { return '<option value="' + esc(v) + '"' + (on ? " selected" : "") + ">" + esc(label) + "</option>"; }
  function selectRow(id, label, field, opts) {
    return '<div class="import-unit"><label for="' + id + '">' + esc(label) + '</label><select id="' + id + '" onchange="importWkSet(\'' + field + "', this.value)\">" + opts + "</select></div>";
  }
  function libOptions(wk, chosen) {
    var groups = {}, html = option("", "➕ " + T("Créer cet exercice"), !chosen);
    var show = function (l) { return window.libName ? window.libName(l) : l.name; };
    wk.lib.forEach(function (l) { var g = l.muscle_group || "Autre"; (groups[g] = groups[g] || []).push(l); });
    Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, "fr"); }).forEach(function (g) {
      html += '<optgroup label="' + esc(T(g)) + '">' + groups[g].map(function (l) { return option(l.id, show(l), l.id === chosen); }).join("") + "</optgroup>";
    });
    return html;
  }
  function exoHtml(wk, i) {
    var x = wk.exos[i], html = '<div class="imw-exo" id="imw-' + i + '"><div class="imw-name"><b translate="no">' + esc(x.name) + "</b> <span>" + esc(T("{n} série(s)", { n: x.sets })) + "</span></div>";
    html += '<select class="imw-match" translate="no" aria-label="' + esc(T("Exercice dans Calosport")) + '" onchange="importWkExo(' + i + ",'match',this.value)\">" + libOptions(wk, x.match) + "</select>";
    if (!x.match) html += '<select class="imw-muscle" translate="no" aria-label="' + esc(T("Muscle travaillé")) + '" onchange="importWkExo(' + i + ",'muscle',this.value)\">" +
      MUSCLES.map(function (m) { return option(m, T(m), m === x.muscle); }).join("") + "</select>";
    if (x.isBw && x.loads.length) html += '<select class="imw-bw" translate="no" aria-label="' + esc(T("Charge")) + '" onchange="importWkExo(' + i + ",'zero',this.value)\">" +
      option("1", T("Charge = mon poids du corps : mettre 0 kg"), x.zero) + option("0", T("Charge = lest ajouté : garder"), !x.zero) + "</select>";
    return html + "</div>";
  }
  function html(wk) {
    CUR = wk;
    var ss = wk.sessions, h = '<div class="import-sum"><div>🏋️ <b>' + ss.length + "</b> " + esc(ss.length === 1 ? T("séance à importer") : T("séances à importer"));
    if (ss.length) h += " · " + esc(T("du {a} au {b}", { a: day(ss[0].min), b: day(ss[ss.length - 1].min) }));
    h += "</div>";
    if (wk.already) h += "<div>" + esc(T("{n} séance(s) déjà dans Calosport, ignorée(s)", { n: wk.already })) + "</div>";
    h += "</div>";
    if (wk.ambiguous) h += selectRow("imw-order", T("Ordre des dates du fichier"), "order",
      option("dmy", T("jour / mois / année"), wk.shownOrder === "dmy") + option("mdy", T("mois / jour / année"), wk.shownOrder === "mdy"));
    if (!ss.length) return h;
    if (wk.needWeightUnit) h += selectRow("imw-weight", T("Unité des charges dans le fichier"), "weightUnit",
      option("kg", "kg", wk.weightUnit === "kg") + option("lb", T("livres (lb)"), wk.weightUnit === "lb"));
    if (wk.needDistUnit) h += selectRow("imw-dist", T("Unité des distances dans le fichier"), "distUnit",
      option("km", "km", wk.distUnit === "km") + option("mi", T("miles"), wk.distUnit === "mi") + option("m", T("mètres"), wk.distUnit === "m"));
    if (typeof fvReady === "function" && fvReady()) // friend-view.js
      h += '<label class="fv-check"><input type="checkbox" id="imw-hidden"' + (wk.hidden ? " checked" : "") + ' onchange="importWkSet(\'hidden\', this.checked)"><span>' + esc(T("🙈 Cacher ces séances à mes amis")) + "</span></label>";
    var news = wk.exos.filter(function (x) { return !x.match; }).length;
    h += '<div class="import-table-title">' + esc(T("Exercices du fichier")) + '</div><div class="import-hint" id="imw-count">' + countText(wk.exos.length, news) + "</div>";
    h += '<div class="imw-list">' + wk.exos.map(function (x, i) { return exoHtml(wk, i); }).join("") + "</div>";
    h += '<div class="import-table-title">' + esc(T("Aperçu des séances")) + '</div><div class="import-table-wrap"><table class="import-table" translate="no"><thead><tr><th>' +
      esc(T("Date")) + "</th><th>" + esc(T("Séance")) + "</th><th>" + esc(T("Exos")) + "</th><th>" + esc(T("Séries")) + "</th></tr></thead><tbody>";
    ss.slice(-6).forEach(function (s) {
      var n = 0; s.exos.forEach(function (e) { n += e.sets.length; });
      h += "<tr><td>" + esc(day(s.min).slice(0, 6) + day(s.min).slice(-2)) + "</td><td>" + esc(s.name || T("Séance importée")) + "</td><td>" + s.exos.size + "</td><td>" + n + "</td></tr>";
    });
    h += "</tbody></table></div>";
    if (ss.length > 6) h += '<div class="import-hint">' + esc(T("(les 6 plus récentes sur {n})", { n: ss.length })) + "</div>";
    if (Object.keys(wk.extras).length) h += '<div class="import-hint">' + esc(T("Les supersets, l'inclinaison et les pas du fichier ne sont pas repris.")) + "</div>";
    return h;
  }
  function countText(n, news) { return esc(T("{a} reconnu(s), {b} à créer. Vérifie, puis change ce qui ne va pas.", { a: n - news, b: news })); }

  window.importWkExo = function (i, field, value) {
    var wk = CUR, x = wk && wk.exos[i]; if (!x || wk.busy) return;
    var tch = wk.touched[x.key] = wk.touched[x.key] || {};
    if (field === "match") { tch.match = x.match = libOf(wk, value) ? value : ""; setBodyweight(wk, x); }
    if (field === "muscle" && MUSCLES.indexOf(value) >= 0) tch.muscle = x.muscle = value;
    if (field === "zero") tch.zero = x.zero = value === "1";
    if (field !== "match") return;
    document.getElementById("imw-" + i).outerHTML = exoHtml(wk, i);
    document.querySelector("#imw-" + i + " .imw-match").focus();
    document.getElementById("imw-count").innerHTML = countText(wk.exos.length, wk.exos.filter(function (e) { return !e.match; }).length);
  };
  window.importWkSet = async function (field, value) {
    var wk = CUR; if (!wk || wk.busy) return;
    if (field === "weightUnit") { wk.weightUnit = value === "lb" ? "lb" : "kg"; wk.exos.forEach(function (x) { setBodyweight(wk, x); }); }
    if (field === "hidden") { wk.hidden = !!value; return; }
    if (field === "distUnit") wk.distUnit = ["km", "mi", "m"].indexOf(value) >= 0 ? value : "km";
    if (field === "order") {
      wk.order = value === "mdy" ? "mdy" : "dmy"; wk.busy = true;
      try { await rebuild(wk); } catch (e) { wk.busy = false; window.importShowError(e.message); return; }
      wk.busy = false;
    }
    window.importRefresh();
  };

  /* ---------- envoi ---------- */
  // Séries d'un exercice telles que l'appli les enregistre (échauffement et séries de travail numérotés à part)
  function setRows(wk, x, e, cardio, iso) {
    var warm = 0, work = 0;
    var noLoad = !x.loads.length && x.reps > 0; // aucune charge dans tout le fichier : exercice au poids du corps
    return e.sets.map(function (s) {
      var w = kg(s, wk), warmup = s.kind === "warmup", d = km(s, wk);
      if (x.zero || (w == null && s.reps != null && (x.isBw || noLoad))) w = 0;
      if (w === 0 && s.reps == null) w = null;
      var timed = cardio || s.reps == null; // durée d'une série de musculation : pas gardée (l'appli afficherait le temps à la place des reps)
      return { id: uuid(), exercise_id: null, set_number: warmup ? ++warm : ++work, is_warmup: warmup,
        weight_kg: w == null || w > 1000 ? null : Math.round(w * 100) / 100, reps: s.reps,
        distance_km: timed && d != null && d > 0 && d < 1000 ? Math.round(d * 1000) / 1000 : null, duration_sec: timed ? s.sec : null,
        rpe: warmup ? null : s.rpe, completed: true, completed_at: iso, no_rest_before: s.kind === "drop" && work > 1 };
    });
  }
  function sessionRows(wk, s, target) {
    var wid = uuid(), iso = s.start.toISOString(), exRows = [], sets = [], allCardio = true, pos = 0;
    s.exos.forEach(function (e) {
      var x = wk.byKey[e.key], l = target[e.key], cardio = l.muscle_group === "Cardio", eid = uuid();
      if (!cardio) allCardio = false;
      var rows = setRows(wk, x, e, cardio, iso), work = rows.filter(function (r) { return !r.is_warmup; });
      rows.forEach(function (r) { r.exercise_id = eid; sets.push(r); });
      exRows.push({ id: eid, workout_id: wid, exercise_library_id: l.id, name: l.name, sets: work.length || rows.length,
        reps: (work[0] || rows[0]).reps, position: pos++, done: false });
    });
    var hidden = typeof fvReady === "function" && fvReady() ? { friends_hidden: !!wk.hidden } : {};
    return { workout: Object.assign(hidden, { id: wid, user_id: wk.userId, name: s.name || "Séance importée", workout_type: allCardio ? "Cardio" : "Force",
      duration_min: s.sec ? Math.max(1, Math.round(s.sec / 60)) : null, calories_burned: s.kcal, scheduled_at: iso, completed: true, notes: s.note }),
      exercises: exRows, sets: sets };
  }
  function check(r) { if (r.error) throw new Error(r.error.message); }

  // onProgress(faites, total) ; renvoie { done, total } ou lève une erreur avec .done
  function run(wk, onProgress) { return withLock(function () { return doRun(wk, onProgress); }); }
  async function doRun(wk, onProgress) {
    var done = 0, created = [], used = {}, todo = [];
    var warn = function (e) { e.preventDefault(); e.returnValue = ""; };
    wk.busy = true;
    window.addEventListener("beforeunload", warn);
    try {
      await requireNetwork();
      var taken = await takenMinutes(wk.userId, wk.sessions); // une autre page a pu en ajouter depuis l'aperçu
      todo = wk.sessions.filter(function (s) { return !taken.has(s.min / 60000); });
      wk.byKey = {}; wk.exos.forEach(function (x) { wk.byKey[x.key] = x; });

      // Exercices à créer (un même nom, ou un nom déjà dans la bibliothèque, n'est créé qu'une fois)
      var needed = {}, target = {}, fresh = {};
      todo.forEach(function (s) { s.exos.forEach(function (e) { needed[e.key] = 1; }); });
      wk.exos.forEach(function (x) {
        if (!needed[x.key]) return;
        var p = plain(x.name).trim(), l = libOf(wk, x.match) || wk.lib.find(function (y) { return plain(y.name).trim() === p; }) || fresh[p];
        if (!l) { l = fresh[p] = { id: uuid(), user_id: wk.userId, name: x.name, muscle_group: x.muscle }; created.push(l); }
        target[x.key] = l;
      });
      for (var c = 0; c < created.length; c += 200) check(await supabaseClient.from("exercise_library").insert(created.slice(c, c + 200)));

      for (var i = 0; i < todo.length;) {
        var ws = [], ex = [], st = [], n = 0;
        while (i + n < todo.length && n < BATCH_SESSIONS) {
          var b = sessionRows(wk, todo[i + n], target);
          // une même minute reste dans le même lot (sinon la reprise prendrait la 2e pour un doublon)
          if (n && st.length + b.sets.length > BATCH_SETS && todo[i + n].min !== todo[i + n - 1].min) break;
          ws.push(b.workout); ex = ex.concat(b.exercises); st = st.concat(b.sets); n++;
        }
        while (i + n < todo.length && todo[i + n].min === todo[i + n - 1].min) {
          var b2 = sessionRows(wk, todo[i + n], target); ws.push(b2.workout); ex = ex.concat(b2.exercises); st = st.concat(b2.sets); n++;
        }
        await sendBatch(wk, ws, ex, st);
        ex.forEach(function (e) { used[e.exercise_library_id] = 1; });
        i += n; done += n;
        onProgress(done, todo.length);
        if (window.offlinePendingCount && await window.offlinePendingCount()) {
          throw new Error(T("connexion coupée : la fin de cet envoi partira toute seule au retour du réseau"));
        }
      }
      await quietStreaks(wk.userId);
      return { done: done, total: todo.length };
    } catch (e) {
      // exercices créés pour rien : on les retire
      var orphan = created.filter(function (l) { return !used[l.id]; }).map(function (l) { return l.id; });
      try { for (var o = 0; o < orphan.length; o += 100) await supabaseClient.from("exercise_library").delete().in("id", orphan.slice(o, o + 100)).eq("user_id", wk.userId); } catch (x) {}
      created.forEach(function (l) { if (used[l.id]) { l.k = nameKey(l.name); wk.lib.push(l); } });
      if (done) await quietStreaks(wk.userId);
      e.done = done; e.total = todo.length || wk.sessions.length;
      throw e;
    } finally {
      wk.busy = false;
      window.removeEventListener("beforeunload", warn);
    }
  }
  async function sendBatch(wk, ws, ex, st) {
    var ids = ws.map(function (w) { return w.id; });
    try { localStorage.setItem(JOURNAL, JSON.stringify({ uid: wk.userId, ids: ids })); } catch (e) {}
    try {
      check(await supabaseClient.from("workouts").insert(ws));
      check(await supabaseClient.from("exercises").insert(ex));
      check(await supabaseClient.from("workout_sets").insert(st));
    } catch (e) {
      // Les séances du lot sont retirées (avec leurs exercices) ; si même ça échoue, le journal reste pour le prochain import
      var ok = false;
      for (var k = 0; k < 2 && !ok; k++) { try { ok = !(await supabaseClient.from("workouts").delete().in("id", ids).eq("user_id", wk.userId)).error; } catch (x) {} }
      if (ok) try { localStorage.removeItem(JOURNAL); } catch (x) {}
      e.dirty = !ok;
      throw e;
    }
    try { localStorage.removeItem(JOURNAL); } catch (e) {}
  }
  // Pas d'XP ni de félicitations pour des séances importées : les paliers de la série de semaines sont marqués
  // comme déjà vus (0 XP), et les succès de Progression seront repris sans être fêtés sur cet appareil.
  async function quietStreaks(userId) {
    try { localStorage.removeItem("calosport-badges-seen-" + userId); } catch (e) {}
    try {
      if (typeof computeStreaks !== "function") return;
      var s = await computeStreaks(userId);
      for (var i = 0; i < WEEK_STREAK_STEPS.length; i++)
        if (s.weekCur >= WEEK_STREAK_STEPS[i].n && s.weekStart) await awardXp("week_streak_" + WEEK_STREAK_STEPS[i].n, s.weekStart, 0);
    } catch (e) { console.error("import séances", e); }
  }

  window.CalosportWorkoutImport = { detect: detect, analyse: analyse, prepare: prepare, html: html, run: run,
    findMatch: findMatch, nameKey: nameKey, seconds: seconds, parseStart: parseStart, effort: effort, guessMuscle: guessMuscle };
})();
