// Calosport — espace administrateur, rubrique « Paiements » (schema_v94) : offrir Calosport+, codes promo, offre aux premiers inscrits.
// Chargé après admin.js. Chaque action passe par la base, qui revérifie le compte et le code à usage unique, et la note dans l'historique.
// Calosport+ pas installé (fonction absente) : un message, rien d'autre. Toujours textContent pour un texte venu de la base.
const PLAN = { founder: "Membre fondateur (à vie)", gift: "Offert à vie", life: "Acheté à vie", month: "Abonnement mensuel", year: "Abonnement annuel", trial: "Essai ou mois offerts", free: "Gratuit" };
const PRICE = { month: 2.99, year: 19.99 };   // mêmes prix que plus.js
const length = m => m ? `${m} mois` : "à vie", btn = (text, fn) => { const b = el("button", text, "ghost"); b.type = "button"; b.addEventListener("click", fn); return b; };
let pay = null, payShown = 5, paying = false;

function payClear(){ pay = null; for (const id of ["pay-people", "codes", "actions"]) fill(id, []); $("pq").value = ""; $("pay").hidden = true; $("pay-note").textContent = ""; if ($("dlg").open) $("dlg").close(); }
async function payLoad(){
  if (paying) return;
  paying = true; if (!pay) $("pay-note").textContent = "Chargement…"; $("pay-note").hidden = !!pay;
  const { data, error } = await client.rpc("get_admin_plus").then(r => r, e => ({ error: e })); paying = false;
  if (!last) return;   // déconnecté entre-temps
  if (data) return payRender(data);
  if (pay) return;
  $("pay-note").hidden = false; $("pay").hidden = true;
  $("pay-note").textContent = error.code === "PGRST202" ? "Calosport+ n'est pas encore installé. Cette rubrique s'ouvrira au moment de sa mise en ligne." : "Cette rubrique n'a pas pu être lue. Vérifie ta connexion et recharge la page.";
}
// Une action : bloquée pendant l'envoi, puis tout est redessiné avec la réponse de la base
async function payDo(fn, args, where, done){
  if (paying) return false;
  paying = true; $("pay").classList.add("busy"); $(where).textContent = "";
  const { data, error } = await client.rpc(fn, args).then(r => r, e => ({ error: e }));
  paying = false; $("pay").classList.remove("busy");
  if (!last) return false;
  if (error){ $(where).textContent = error.code === "P0001" ? error.message : "Ça n'a pas marché. Vérifie ta connexion, recharge la page et regarde l'historique avant de recommencer."; $(where).scrollIntoView({ block: "center" }); return false; }
  payRender(data); if (done) done(); return true;
}
function askFor(title, text, ok, withLength){
  const d = $("dlg"); $("dlg-title").textContent = title; $("dlg-text").textContent = text; $("dlg-ok").textContent = ok; $("dlg-len").hidden = !withLength;
  d.returnValue = ""; d.showModal();
  return new Promise(r => d.addEventListener("close", () => r(d.returnValue === "ok"), { once: true }));
}
const monthsOf = id => +$(id).value || null;

function payRender(s){
  pay = s; $("pay").hidden = false;
  $("pay-note").hidden = s.launched;
  if (!s.launched) $("pay-note").textContent = "Calosport+ n'est pas encore lancé : pour l'instant, tout le monde a tout. Au lancement, les personnes déjà inscrites deviennent membres fondateurs, à vie. Ce que tu prépares ici servira ensuite.";
  const p = k => s.plans[k] || 0, tile = (n, v, sub) => { const t = el("div", null, "tile"); t.append(el("span", n), el("b", v), el("small", sub)); return t; };
  const money = s.paying.month * PRICE.month + s.paying.year * PRICE.year / 12;
  fill("pay-tiles", [
    tile("Abonnés qui paient", s.paying.month + s.paying.year, `${s.paying.month} au mois, ${s.paying.year} à l'année`),
    tile("Revenu par mois", money.toLocaleString("fr-FR", { style: "currency", currency: "EUR" }), "environ, abonnements seuls, avant frais"),
    tile("Achats à vie", p("life"), "depuis le début"),
    tile("Accès offerts à vie", p("gift") + p("founder"), `dont ${nb(p("founder"), "membre fondateur", "membres fondateurs")}`),
  ]);
  list("plans", Object.entries(PLAN).map(([k, n]) => [n, p(k)]).concat([["Abonnements résiliés, pas encore finis", s.paying.stopping], ["Paiements refusés par la banque", s.paying.late, s.paying.late > 0]]));
  const when = d => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
  list("actions", s.actions.length ? s.actions.map(a => [when(a.at), a.what]) : [["Aucune action pour l'instant.", ""]]);
  payPeople();

  const STATE = { on: "Actif", stopped: "Arrêté", ended: "Date passée", full: "Toutes les places sont prises" };
  fill("codes", s.codes.map(c => { const li = el("li"), d = el("div");
    d.append(el("b", c.code), el("small", `${c.months ? length(c.months) + " offerts" : "Offert à vie"} · ${nb(c.uses, "personne", "personnes")}${c.max ? " sur " + c.max : ""} · ${c.ends ? "jusqu'au " + day(new Date(c.ends) - 1000) : "sans date de fin"} · ${STATE[c.state]}`)); li.append(d);
    if (c.state === "on") li.append(btn("Copier le lien", async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText("https://calosport.fr/plus.html?code=" + c.code); b.textContent = "Lien copié"; } catch (x){ $("code-msg").textContent = "Lien à copier : https://calosport.fr/plus.html?code=" + c.code; } }),
      btn("Arrêter", async () => { if (await askFor(`Arrêter le code ${c.code} ?`, "Plus personne ne pourra l'utiliser. Les personnes qui l'ont déjà utilisé gardent leur accès.", "Arrêter le code")) payDo("admin_plus_code_stop", { p_id: c.id }, "code-msg"); }));
    return li; }));

  const e = s.early, left = Math.max(0, e.places - e.used);
  $("early-now").textContent = e.active ? `Offre active : ${length(e.months)} pour les ${e.places} premiers. ${nb(e.used, "place prise", "places prises")}, ${nb(left, "place restante", "places restantes")}. Chaque nouvel inscrit la reçoit tout seul.`
    : `Offre arrêtée. ${nb(e.used, "place est déjà comptée", "places sont déjà comptées")} (membres fondateurs compris).`;
  if (!$("early-form").contains(document.activeElement)){ $("e-places").value = e.places; $("e-months").value = e.months || ""; }
  $("e-on").textContent = e.active ? "Modifier l'offre" : "Activer l'offre"; $("e-off").hidden = !e.active;
}
function payPeople(){
  const q = plain($("pq").value), found = pay.people.filter(p => matches(p, q));
  fill("pay-people", found.length ? found.slice(0, payShown).map(p => { const li = el("li"), d = el("div"), who = `${p.name || "Sans prénom"}, ${p.mail}`;
    d.append(el("b", p.name || "–"), " " + p.mail, el("small", PLAN[p.plan] + (p.until ? `, jusqu'au ${day(p.until)}` : ""))); li.append(d);
    const act = (text, fn) => { const b = btn(text, fn); b.setAttribute("aria-label", `${text} : ${who}`); li.append(b); };
    if (p.plan === "free" || p.plan === "trial") act("Offrir", async () => { if (await askFor("Offrir Calosport+", `À ${who}. Les mois offerts s'ajoutent à ce qui lui reste.`, "Offrir", true)) payDo("admin_plus_give", { p_user: p.id, p_months: monthsOf("dlg-months") }, "err"); });
    if (p.plan === "gift" || p.plan === "trial") act("Retirer", async () => { if (await askFor("Retirer l'accès offert ?", `${who} repasse à la version gratuite tout de suite. Ses données restent.`, "Retirer")) payDo("admin_plus_take", { p_user: p.id }, "err"); });
    return li; }) : [el("li", "Aucun compte ne correspond.", "muted")]);
  $("pay-more").hidden = found.length <= payShown;
}

$("pq").addEventListener("input", () => { payShown = 5; if (pay) payPeople(); });
$("pay-more").addEventListener("click", () => { payShown += 20; payPeople(); });
$("c-gen").addEventListener("click", () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; $("c-code").value = [...crypto.getRandomValues(new Uint8Array(10))].map(x => A[x % 32]).join(""); });   // sans O, 0, I, 1
$("code-form").addEventListener("submit", e => { e.preventDefault();
  payDo("admin_plus_code", { p_code: $("c-code").value, p_months: monthsOf("c-months"), p_max: +$("c-max").value || null, p_ends: $("c-ends").value || null }, "code-msg", () => $("code-form").reset()); });
$("early-form").addEventListener("submit", async e => { e.preventDefault();
  const places = +$("e-places").value, months = monthsOf("e-months");
  if (await askFor("Activer cette offre ?", `Les ${places} premiers inscrits reçoivent Calosport+ (${length(months)}). S'il reste des places, les personnes déjà inscrites qui n'ont rien sont servies d'abord, tout de suite.`, "Activer")) payDo("admin_plus_early", { p_active: true, p_places: places, p_months: months }, "early-msg"); });
$("e-off").addEventListener("click", async () => { if (await askFor("Arrêter l'offre ?", "Les prochains inscrits ne la recevront plus. Ceux qui l'ont déjà la gardent.", "Arrêter"))
  payDo("admin_plus_early", { p_active: false, p_places: pay.early.places, p_months: pay.early.months }, "early-msg"); });
