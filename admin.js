// Calosport — espace administrateur. Lecture seule : un seul appel, get_admin_stats (schema_v92), qui vérifie le compte côté serveur.
// Connexion à part de l'appli : session gardée dans cet onglet seulement (sessionStorage), jamais mélangée au compte personnel
// connecté sur le même appareil. Rien n'est copié hors ligne. Textes venus de la base : toujours textContent.
const $ = id => document.getElementById(id);
const client = supabase.createClient("https://chudgiyvesnjftggbpyx.supabase.co", "sb_publishable_QDQvVoRo42uwxTvH_vUAFA_0ay9nXqh", {
  auth: { storage: window.sessionStorage, storageKey: "calosport-admin-auth", flowType: "pkce", detectSessionInUrl: false },
});
// Couleurs des graphiques (charts.js), d'ordinaire dans pwa.js
window.themeColor = name => getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim() || "#888";

// Nom affiché de chaque fonctionnalité comptée par get_admin_stats
const FEATURES = {
  meals: "Repas notés", workouts: "Séances terminées", planned: "Séances prévues à l'avance", water: "Eau", weight: "Pesées", sleep: "Sommeil",
  steps: "Nombre de pas", mood: "Humeur du jour", pain: "Douleurs et blessures", readiness: "Forme avant la séance", measures: "Mensurations",
  photos: "Photos de progression", letter: "Lettre à moi-même", supplements: "Compléments", fitness_tests: "Tests de forme",
  strength_goals: "Objectifs de force", machine_notes: "Réglages des machines", fav_exercises: "Exercices favoris", own_exercises: "Exercices créés",
  fav_meals: "Aliments favoris", own_foods: "Aliments créés ou scannés", my_meals: "Mes repas", my_recipes: "Mes recettes", recurring: "Repas habituels",
  prepared: "Plats préparés", meal_plan: "Plan de la semaine et courses", shop_share: "Courses partagées", friends: "Demandes d'ami",
  cheers: "Encouragements", comments: "Commentaires", reactions: "Réactions", challenges: "Défis entre amis", month_challenge: "Défi du mois",
  duo: "Séance à deux", send_workout: "Séance envoyée à un ami", send_recipe: "Recette envoyée à un ami",
};
const STEP = { created: "Compte créé", consent: "Inscription en cours", ready: "Inscription terminée", used: "A utilisé l'appli" };
const WRONG = { calories: "calories", proteines: "protéines", glucides: "glucides", lipides: "lipides", nom: "nom", portion: "portion" };
const day = (d, o) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", ...(o || { day: "numeric", month: "short", year: "numeric" }) });
const nb = (n, one, many) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
function el(tag, text, cls){ const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
function fill(id, items){ $(id).replaceChildren(...items); }

let days = 30, shown = 10, last = null, ask = 0;
function show(what){ for (const id of ["login", "wait", "board"]) $(id).hidden = id !== what; $("out").hidden = what === "login"; }

function barRow(name, value, share){
  const li = el("li"), d = el("div"); d.append(el("span", name), el("b", value)); li.append(d);
  const i = el("i"); i.style.setProperty("--w", Math.round(share * 100) + "%"); li.append(i); return li;
}
function table(id, head, rows, nums){
  const line = (cells, tag) => { const tr = el("tr"); cells.forEach((c, i) => tr.append(el(tag, c, nums.includes(i) ? "num" : ""))); return tr; };
  const h = el("thead"), b = el("tbody"); h.append(line(head, "th")); b.append(...rows.map(r => line(r, "td"))); fill(id, [h, b]);
}
// [nom, valeur, à surveiller ?]
function list(id, rows){ fill(id, rows.map(([n, v, bad]) => { const d = el("div"); d.append(el("dt", n), el("dd", bad ? "⚠️ " + v : v, bad ? "bad" : "")); return d; })); }
const people = n => n == null ? "moins de 5" : nb(n, "personne", "personnes");

function render(s){
  const before = (now, b) => now === b ? "comme la période d'avant" : `${now > b ? "+" : "−"}${Math.abs(now - b)} par rapport à la période d'avant`;
  const tile = (name, value, sub) => { const t = el("div", null, "tile"); t.append(el("span", name), el("b", value.toLocaleString("fr-FR")), el("small", sub)); return t; };
  fill("tiles", [
    tile("Comptes", s.total, "au total"),
    tile("Nouveaux inscrits", s.new, before(s.new, s.new_before)),
    tile("Personnes actives", s.active, before(s.active, s.active_before)),
    tile("Actives aujourd'hui", s.today, "personnes ayant noté quelque chose"),
    tile("Devenues inactives", s.away, "plus venues depuis 14 jours"),
    tile("Messages reçus", s.todo.messages, "avec « Signaler », sur la période"),
    tile("Aliments signalés", s.todo.foods, "à vérifier"),
    tile("Notifications activées", s.settings.push, `sur ${nb(s.total, "compte", "comptes")}`),
  ]);
  const pts = k => s.chart.map(c => ({ label: (s.unit === "week" ? "sem. du " : "") + day(c.d + "T12:00:00Z", { day: "numeric", month: "short" }), value: c[k] }));
  $("chart-new").innerHTML = barChartSvg(pts("new"), themeColor("lime"), 0, { digits: 0, height: 200, whole: true });
  $("chart-active").innerHTML = barChartSvg(pts("active"), themeColor("volt"), 0, { digits: 0, height: 200, whole: true });

  // Classement par nombre de personnes, puis par nombre d'utilisations. « Moins de 5 » est placé comme 1 : entre zéro et le reste.
  const rank = f => f.people == null ? 1 : f.people, feats = s.features.filter(f => FEATURES[f.k])
    .sort((a, b) => rank(b) - rank(a) || (b.uses || 0) - (a.uses || 0) || FEATURES[a.k].localeCompare(FEATURES[b.k], "fr"));
  const trend = f => f.people == null || f.before == null || f.people === f.before ? "" : `${f.people > f.before ? "+" : "−"}${Math.abs(f.people - f.before)}`;
  const base = Math.max(s.active, 1), row = f => { const li = barRow(FEATURES[f.k], people(f.people), Math.min(1, rank(f) / base));
    if (trend(f)) li.querySelector("b").append(el("small", trend(f))); return li; };
  const used = feats.filter(f => f.people !== 0), cut = Math.min(8, used.length);
  $("feat-sub").textContent = `Nombre de personnes différentes sur les ${s.days} derniers jours, parmi ${nb(s.active, "personne active", "personnes actives")}. Petit chiffre : évolution par rapport à la période d'avant.`;
  fill("top", cut ? used.slice(0, cut).map(row) : [el("li", "Rien sur cette période.")]);
  const low = feats.slice(cut).reverse().slice(0, 8), rest = feats.filter(f => f.people === 0 && !low.includes(f)).length;
  fill("low", low.map(row).concat(rest ? [el("li", `… et ${nb(rest, "autre", "autres")} à zéro (liste complète ci-dessous).`, "muted")] : []));
  $("active-title").textContent = "Personnes actives par " + (s.unit === "week" ? "semaine" : "jour");
  table("all", ["Fonctionnalité", "Personnes", "Période d'avant", "Utilisations", "Depuis le début"],
    feats.map(f => [FEATURES[f.k], f.people == null ? "moins de 5" : f.people, f.before == null ? "moins de 5" : f.before, f.uses == null ? "–" : f.uses.toLocaleString("fr-FR"), f.ever == null ? "moins de 5" : f.ever]), [1, 2, 3, 4]);

  renderPeople(s);
  const st = s.steps, all = Math.max(st.accounts, 1), pct = (n, t) => `${n} sur ${t}`;
  fill("steps", [
    barRow("Inscription terminée", pct(st.onboarded, st.accounts), st.onboarded / all),
    barRow("Premier repas ou première séance", pct(st.first, st.accounts), st.first / all),
    barRow("Revenus après une semaine", pct(st.back, st.old), st.back / Math.max(st.old, 1)),
    barRow("Revenus après un mois", st.old30 ? pct(st.back30, st.old30) : "trop tôt", st.back30 / Math.max(st.old30, 1)),
  ]);
  list("stages", [["Compte créé, accord santé pas encore donné", s.stages.created], ["Accord donné, inscription pas finie", s.stages.consent],
    ["Inscription finie, rien noté", s.stages.ready], ["Au moins un repas ou une séance", s.stages.used]].map(([n, v]) => [n, v || 0]));
  const bars = (id, labels, values) => { $(id).innerHTML = barChartSvg(labels.map((label, i) => ({ label, value: values[i] })), themeColor("lime"), 0, { digits: 0, height: 180, whole: true }); };
  bars("chart-week", ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."], s.week);
  bars("chart-hours", ["0-3 h", "3-6 h", "6-9 h", "9-12 h", "12-15 h", "15-18 h", "18-21 h", "21-24 h"], s.hours);
  const num = (v, u) => v == null ? "" : `${v.toLocaleString("fr-FR")} ${u}`, foods = s.todo.food_list;
  $("foods").hidden = !foods.length; $("foods-none").hidden = !!foods.length;
  table("foods", ["Aliment", "Ce qui est faux", "Valeurs proposées (pour 100 g)", "Date"], foods.map(f => [f.food, f.wrong.map(w => WRONG[w] || w).join(", "),
    [num(f.kcal, "kcal"), num(f.protein, "g de protéines"), num(f.carbs, "g de glucides"), num(f.fat, "g de lipides"), f.name ? `nom : ${f.name}` : "",
      f.unit_g ? `${f.unit || "portion"} : ${num(f.unit_g, "g")}` : ""].filter(Boolean).join(" · ") || "–", day(f.since)]), []);
  const big = n => n.toLocaleString("fr-FR");
  list("totals", [["Repas notés", big(s.totals.meals)], ["Séances terminées", big(s.totals.workouts)], ["Litres d'eau", big(s.totals.litres)], ["Amitiés", big(s.totals.friends)]]);
  list("kinds", [["Bugs", "bug"], ["Idées", "idea"], ["Personnes signalées", "person"], ["Autres", "other"]].map(([n, k]) => [n, s.todo.kinds[k] || 0]));
  // Place occupée : limites de l'offre gratuite de Supabase (500 Mo de base, 1 Go de fichiers)
  const mo = (v, max) => `${v ? Math.max(1, Math.round(v / 1048576)) : 0} Mo sur ${max}`;
  const late = { "calosport-send-reminders": 2, "calosport-send-reports": 1, "calosport-send-mails": 14 };   // heures sans passage avant l'alerte
  const job = k => { const j = (s.state.jobs || []).find(x => x.k === k); if (!j || !j.at) return ["jamais passé", true];
    return [new Date(j.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), new Date(s.at) - new Date(j.at) > late[k] * 3600000]; };
  list("state", [["Dernier passage des rappels", ...job("calosport-send-reminders")], ["Dernier passage des messages « Signaler »", ...job("calosport-send-reports")],
    ["Dernier passage des mails de conseils", ...job("calosport-send-mails")], ["Envois en erreur (6 dernières heures)", s.state.refused, s.state.refused > 0],
    ["Rappels envoyés en 7 jours", s.state.reminders], ["Mails de conseils envoyés en 7 jours", s.state.mails],
    ["Base de données", mo(s.state.db, "500 Mo"), s.state.db > 400 * 1048576], ["Photos", mo(s.state.files, "1 Go"), s.state.files > 800 * 1048576]]);
  const c = s.settings;
  list("settings", [["Nutrition et sport", c.both], ["Calories seulement", c.nutrition], ["Sport seulement", c.sport], 
    ["Mails de conseils acceptés", c.mails], ["Calories selon le jour", c.cycling], ["Appli en anglais", c.english], ["Compte Google", c.google]]);
  $("foot").textContent = `Chiffres du ${new Date(s.at).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}. Les comptes supprimés et ton compte administrateur ne sont pas comptés.`
    + (s.todo.unsent ? ` Attention : ${nb(s.todo.unsent, "message « Signaler » n'a", "messages « Signaler » n'ont")} pas encore pu partir par mail.` : "");
  for (const b of document.querySelectorAll(".period button")) b.setAttribute("aria-pressed", String(+b.dataset.days === s.days));
}
function renderPeople(s){
  table("people", ["Prénom", "Inscription", "Dernière visite", "Où en est la personne", "E-mail"], s.people.slice(0, shown).map(p =>
    [p.name || "–", day(p.since), p.seen ? day(p.seen + "T12:00:00Z") : "–", STEP[p.step] || "", p.mail + (p.google ? " (Google)" : "")]), []);
  $("more").hidden = s.people.length <= shown;
}

async function signOut(text){ ask++; last = null; await client.auth.signOut({ scope: "local" }).catch(() => {}); fill("people", []); show("login"); $("msg").textContent = text || ""; }
async function load(){
  const mine = ++ask;
  $("err").textContent = "";
  if (last) $("board").classList.add("busy"); else show("wait");
  const { data, error } = await client.rpc("get_admin_stats", { p_days: days }).then(r => r, e => ({ error: e }));
  if (mine !== ask) return;
  $("board").classList.remove("busy");
  if (error){
    if (error.code === "42501") return signOut("Ce compte n'a pas accès à l'espace administrateur.");
    if (/JWT|PGRST30/.test((error.code || "") + (error.message || ""))) return signOut("Ta session est terminée. Reconnecte-toi.");
    show("board"); $("err").textContent = "Les chiffres n'ont pas pu être lus. Vérifie ta connexion, puis choisis une période pour réessayer."; return;
  }
  last = data; show("board"); render(data);
}

$("login").addEventListener("submit", async e => {
  e.preventDefault(); $("msg").textContent = ""; $("go").disabled = true;
  const { error } = await client.auth.signInWithPassword({ email: $("mail").value.trim(), password: $("pass").value }).then(r => r, x => ({ error: x }));
  $("go").disabled = false; $("pass").value = "";
  if (error) $("msg").textContent = /invalid login/i.test(error.message) ? "E-mail ou mot de passe incorrect."
    : /rate limit/i.test(error.message) ? "Trop d'essais. Attends quelques minutes." : "Connexion impossible. Vérifie ta connexion Internet et réessaie.";
  else load();
});
$("out").addEventListener("click", () => signOut());
$("more").addEventListener("click", () => { shown += 30; if (last) renderPeople(last); });
document.querySelector(".period").addEventListener("click", e => { const b = e.target.closest("[data-days]"); if (b){ days = +b.dataset.days; load(); } });
client.auth.getSession().then(({ data }) => data.session ? load() : show("login"), () => show("login"));
