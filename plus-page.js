// Page Calosport+ (plus.html) : offre, essai, paiement, gestion de l'abonnement. L'état vient de plus.js (my_plus), relu à chaque ouverture.
// Tout ce qui touche à l'argent se passe dans la fonction Supabase « plus » et chez Stripe : ici, on n'envoie qu'un choix (month, year, life).
// « Renoncer au contrat ici » et « Confirmer la rétractation » : mots demandés par la loi (article D221-5), ne pas les changer.
(function(){
  const $ = (id) => document.getElementById(id), P = PLUS_PRICES, en = window.i18nLang === "en";
  const q = new URLSearchParams(location.search), from = Object.hasOwn(PLUS_FEATURES, q.get("de") || "") ? q.get("de") : null;
  const euro = (n) => en ? "€" + n.toFixed(2) : n.toFixed(2).replace(".", ",") + " €";
  const day = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  if (location.hash.startsWith("#go=")) history.replaceState(null, "", location.pathname + location.search);   // arrivée depuis la recherche

  // Où aller essayer chaque fonction
  const OPEN = { plan: ["recettes.html?tab=plan", "Voir ma semaine de repas"], recipes: ["recettes.html", "Voir toutes les recettes"], programs: ["sport.html#go=p:programmes", "Voir les programmes"],
    generator: ["sport.html#go=p:creer-programme", "Créer mon programme"], progression: ["sport.html", "Préparer ma séance"], autogoal: ["objectifs.html", "Voir mes objectifs"], daycal: ["objectifs.html", "Voir mes objectifs"],
    stats: ["progress.html", "Voir ma progression"], report: ["monthly-report.html", "Voir mon bilan du mois"], photos: ["progress.html#photos", "Ajouter une photo"], meals: ["calories.html", "Voir mes repas enregistrés"],
    coach: ["index.html", "Voir mon coach"], colors: ["settings.html#couleurs", "Choisir ma couleur"],
    short: ["sport.html", "Ouvrir la page Sport"], batch: ["recettes.html?tab=plan", "Lancer une session cuisine"], resto: ["calories.html", "Ouvrir la page Nutrition"], balance: ["sport.html?tab=resultats", "Voir mes résultats"],
    adapt: ["sport.html?tab=programmes", "Recalculer mon programme"], swap: ["recettes.html", "Voir toutes les recettes"], compare: ["progress.html?tab=sport", "Comparer"], running: ["sport.html?tab=programmes", "Programme de course"] };

  // Tableau : [texte, gratuit, Calosport+, fonction] ; true = oui, false = non
  const TABLE = [
    ["Nutrition"],
    ["Repas, scan des produits, eau, compléments", true, true],
    ["Recettes avec calories et étapes", "12 au choix", t("Plus de {n}", { n: 250 }), "recipes"],
    ["Tes propres recettes", true, true],
    ["Semaine de repas et liste de courses automatique", false, true, "plan"],
    ["Repas enregistrés", "5", "Sans limite", "meals"],
    ["Cuisiner plusieurs plats en une fois", false, true, "batch"],
    ["Remplacer un ingrédient d'une recette", false, true, "swap"],
    ["Resto : les autres repas s'adaptent", false, true, "resto"],
    ["Objectif ajusté à tes vrais résultats", false, true, "autogoal"],
    ["Calories selon le jour (séance ou repos)", false, true, "daycal"],
    ["Sport"],
    ["Séances, minuteur, records, tempo, zones de course", true, true],
    ["Charge et répétitions proposées", false, true, "progression"],
    ["Programmes prêts à suivre", "1", "4", "programs"],
    ["Programme créé pour toi", false, true, "generator"],
    ["Programme recalculé si tu rates des séances", false, true, "adapt"],
    ["Programme de course, 5 km puis 10 km", false, true, "running"],
    ["Séance raccourcie si tu as peu de temps", false, true, "short"],
    ["Muscle trop peu travaillé repéré", false, true, "balance"],
    ["Progression"],
    ["Poids, mesures, régularité, masse grasse", true, true],
    ["Coach de la semaine", false, true, "coach"],
    ["Prévision de poids, habitudes, volume par muscle", false, true, "stats"],
    ["Comparer deux séances ou deux mois", false, true, "compare"],
    ["Bilan du mois", "Simple", "Complet + PDF", "report"],
    ["Photos de progression", "5", "Sans limite", "photos"],
    ["L'appli"],
    ["Amis, défis, rappels, mode hors ligne", true, true],
    ["Export et suppression de tes données", true, true],
    ["Couleurs de l'appli", "1", "5", "colors"],
    ["Sans publicité", true, true],
  ];
  function table(){
    const cell = (v, p) => v === true ? `<td${p}><span aria-hidden="true">✓</span><span class="vh">Oui</span></td>` : v === false ? `<td${p}><span class="no" aria-hidden="true">–</span><span class="vh">Non</span></td>` : `<td${p}>${v}</td>`;
    $("px-table").insertAdjacentHTML("beforeend", "<tbody>" + TABLE.map(([n, f, p, id]) => f === undefined ? `<tr class="g"><th scope="colgroup" colspan="3">${n}</th></tr>`
      : `<tr${id && id === from ? ' class="hit"' : ""}><th scope="row">${n}</th>${cell(f, "")}${cell(p, ' class="p"')}</tr>`).join("") + "</tbody>");
  }

  function say(text, bad){ const m = $("px-msg"); m.hidden = !text; m.className = "px-msg" + (bad ? " bad" : ""); m.textContent = text ? t(text) : ""; if (text) m.scrollIntoView({ block: "nearest" }); }
  async function call(action, more){
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch(SUPABASE_URL + "/functions/v1/plus", { method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + (session ? session.access_token : "") },
      body: JSON.stringify({ action, lang: en ? "en" : "fr", ...more }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Le service de paiement ne répond pas. Réessaie dans quelques minutes.");
    return body;
  }
  // Un bouton pendant une demande : bloqué, pour ne jamais la faire deux fois
  async function working(btn, fn){
    if (btn.disabled) return;
    if (navigator.onLine === false) return say("Il faut une connexion internet pour ça.", true);
    btn.disabled = true; btn.setAttribute("aria-busy", "true"); say("");
    try { await fn(); } catch (e){ say(e instanceof TypeError ? "Pas de réponse du serveur. Vérifie ta connexion puis réessaie." : e.message, true); }
    btn.disabled = false; btn.removeAttribute("aria-busy");
  }

  const actions = (list) => { const box = $("px-actions"); box.textContent = ""; list.filter(Boolean).forEach(([text, go, line]) => {
    const b = document.createElement(typeof go === "string" ? "a" : "button"); b.className = "px-btn" + (line ? " line" : ""); b.textContent = t(text);
    if (typeof go === "string") b.href = go; else { b.type = "button"; b.onclick = () => go(b); }
    box.appendChild(b); }); };
  const hero = (title, text, small) => { $("px-title").textContent = t(title); $("px-text").textContent = text || ""; $("px-small").textContent = small || ""; };
  const openIt = from ? [t(OPEN[from][1]), OPEN[from][0]] : null;
  const toOffers = ["Voir les formules", () => $("px-offers").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), true];

  function render(){
    const s = plusState(), src = s && s.source, active = plusActive();
    const offers = !!s && s.launched && !["founder", "gift", "life", "sub"].includes(src);
    $("px-offers").hidden = !offers;
    if (!s){ hero("Calosport+", t("Impossible de lire l'état de ton compte pour le moment. Vérifie ta connexion puis recharge la page.")); actions([]); }
    else if (!s.launched){ hero("Tout est ouvert", t("Calosport+ n'est pas encore lancé. Pour l'instant, tu profites de toutes les fonctions, gratuitement.")); actions([["Aller à l'accueil", "index.html"]]); }
    else if (src === "founder"){ hero("Tu es membre fondateur", t("Tu étais là avant tout le monde. Pour te remercier, Calosport+ t'est offert à vie : rien à payer, rien à renouveler."), t("Ce cadeau est lié à ton compte : si tu le supprimes, il ne pourra pas être récupéré.")); actions([openIt || ["Aller à l'accueil", "index.html"]]); }
    else if (src === "gift"){ hero("Calosport+ t'est offert", t("Tu as accès à tout, à vie. Rien à payer, rien à renouveler.")); actions([openIt || ["Aller à l'accueil", "index.html"]]); }
    else if (src === "life"){ hero("Calosport+ est à toi, à vie", t("Merci de soutenir Calosport. Tu as accès à tout, sans rien à renouveler.")); actions([openIt || ["Aller à l'accueil", "index.html"]]); }
    else if (src === "sub"){ hero("Tu as Calosport+", t(s.cancel ? "Ton abonnement est résilié. Tu gardes l'accès à tout jusqu'au {x}." : "Merci de soutenir Calosport. Tu as accès à tout.", { x: day(s.until) })); actions([openIt || ["Aller à l'accueil", "index.html"]]); }
    else if (src === "trial" && active){
      const left = Math.max(1, Math.ceil((Date.parse(s.until) - Date.now()) / 864e5));
      hero("Ton essai est en cours", t("Tu as accès à tout jusqu'au {x}.", { x: day(s.until) }) + " " + (left > 1 ? t("Il te reste {n} jours.", { n: left }) : t("C'est ton dernier jour.")), t("Il s'arrête tout seul, sans rien te débiter."));
      actions([openIt, toOffers]);
    }
    else if (!s.trial_used){
      hero(from ? PLUS_FEATURES[from].t : "Va plus loin, à ton rythme", t(from ? PLUS_FEATURES[from].d : "Tes repas de la semaine prêts d'avance, la bonne charge à chaque série, et des conseils tirés de tes propres résultats."), t("Sans carte bancaire. L'essai s'arrête tout seul au bout de 14 jours."));
      actions([["Essayer 14 jours gratuitement", (b) => working(b, startTrial)], toOffers]);
    }
    else { hero(from ? PLUS_FEATURES[from].t : "Reprends là où tu en étais", t(from ? PLUS_FEATURES[from].d : "Ton essai est terminé. Tes données sont toujours là : choisis une formule pour rouvrir tous les outils.")); actions([toOffers]); }
    $("px-offers-title").textContent = t(src === "trial" && active ? "Continuer après l'essai" : "Choisis ta formule");
    manage(s);
    plan();
  }

  // ---------- offres ----------
  function plan(){
    const v = new FormData($("px-form")).get("plan"), s = plusState() || {};
    const later = v !== "life" && s.source === "trial" && Date.parse(s.trial_until) > Date.now() + 49 * 36e5;   // même règle que la fonction « plus »
    $("px-pay").textContent = v === "life" ? t("Acheter pour {x}", { x: euro(P.life) }) : v === "year" ? t("S'abonner pour {x} par an", { x: euro(P.year) }) : t("S'abonner pour {x} par mois", { x: euro(P.month) });
    $("px-terms").textContent = (v === "life" ? t("Un seul paiement de {x}, TTC.", { x: euro(P.life) })
      : v === "year" ? t("{x} TTC par an, renouvelé automatiquement chaque année. On te prévient par mail plus d'un mois avant.", { x: euro(P.year) }) : t("{x} TTC par mois, renouvelé automatiquement chaque mois.", { x: euro(P.month) }))
      + (later ? " " + t("Premier paiement à la fin de ton essai, le {x}.", { x: day(s.trial_until) }) : "")
      + (v === "life" ? "" : " " + t("Tu résilies quand tu veux, ici même."));
  }
  const pay = () => working($("px-pay"), async () => {
    const { url } = await call("checkout", { plan: new FormData($("px-form")).get("plan") });
    if (!/^https:\/\/checkout\.stripe\.com\//.test(url || "")) throw new Error("Le service de paiement ne répond pas. Réessaie dans quelques minutes.");
    location.href = url;
    await new Promise(r => setTimeout(r, 8000));
  });
  async function startTrial(){
    const { data, error } = await supabaseClient.rpc("start_plus_trial");
    if (error || !data) throw new TypeError();
    if (!data.ok){ await plusRefresh(true); render(); return say(data.error, true); }
    plusSet(data.state); render();
    say(from ? "C'est parti ! Tout est ouvert pendant 14 jours." : "C'est parti ! Tout est ouvert pendant 14 jours. Commence par ta semaine de repas ou par ton programme.");
  }

  // ---------- mon abonnement ----------
  function manage(s){
    const box = $("px-manage-body"), sub = s && s.launched && s.source === "sub", late = sub && s.status === "past_due";
    $("px-manage").hidden = !(s && s.launched && (sub || s.billing));
    if ($("px-manage").hidden) return;
    const lines = [];
    if (sub){
      const name = s.plan === "year" ? "Formule annuelle" : "Formule mensuelle", x = day(s.until);
      lines.push(t(name) + ". " + (s.cancel ? t("Résiliée : elle s'arrête le {x}. Tu ne seras plus débité.", { x }) : s.status === "trialing" ? t("Premier paiement le {x}.", { x }) : t("Prochain renouvellement le {x}.", { x })));
      if (late) lines.push(t("Le dernier paiement n'est pas passé. Mets à jour ta carte pour garder Calosport+."));
    } else lines.push(t("Retrouve ici tes factures et tes paiements."));
    if (s.withdrawn) lines.push(t("Ta rétractation est enregistrée. Le remboursement est en cours."));
    else if (s.withdraw) lines.push(t("Tu changes d'avis ? Tu as 14 jours après ton premier paiement pour renoncer et être remboursé en entier."));
    box.innerHTML = lines.map(l => `<p>${escHtml(l)}</p>`).join("") + `<div class="px-row"></div>`;
    const row = box.lastElementChild, add = (text, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.className = "px-line " + (cls || ""); b.textContent = t(text); b.onclick = () => fn(b); row.appendChild(b); };
    add(late ? "Mettre à jour ma carte" : "Factures et moyen de paiement", (b) => working(b, async () => {
      const { url } = await call("portal");
      if (!/^https:\/\/billing\.stripe\.com\//.test(url || "")) throw new Error("Le service de paiement ne répond pas. Réessaie dans quelques minutes.");
      location.href = url;
      await new Promise(r => setTimeout(r, 8000));
    }));
    if (sub && !s.cancel && !s.withdrawn) add("Résilier mon abonnement", async (b) => {
      if (!(await appConfirm(t("Résilier ton abonnement ?") + "\n\n" + t("Tu gardes Calosport+ jusqu'au {x}, puis ton compte repasse à la version gratuite. Aucune de tes données n'est supprimée.", { x: day(s.until) }), { ok: "Résilier", cancel: "Garder Calosport+", danger: true }))) return;
      await working(b, async () => { await call("cancel"); await plusRefresh(true); render(); say("Ton abonnement est résilié. Un mail de confirmation arrive dans quelques minutes."); });
    }, "danger");
    if (s.withdraw) add("Renoncer au contrat ici", async (b) => {
      const mail = currentUser.email || "", name = (currentUser.user_metadata || {}).full_name;
      const plan = t(s.source === "life" ? "à vie" : s.plan === "year" ? "formule annuelle" : "formule mensuelle");
      const lines = [name ? t("Nom : {x}", { x: name }) : "", t("Contrat : Calosport+, {x}, achat du {y}", { x: plan, y: day(s.bought) }), t("Accusé de réception envoyé à : {x}", { x: mail })].filter(Boolean);
      if (!(await appConfirm(t("Renoncer à ton achat ?") + "\n\n" + lines.join("\n") + "\n\n" + t("Tu es remboursé en entier et Calosport+ s'arrête tout de suite. Aucune de tes données n'est supprimée."), { ok: "Confirmer la rétractation", cancel: "Garder Calosport+" }))) return;
      await working(b, async () => { await call("withdraw"); await plusRefresh(true); render(); say("Ta rétractation est enregistrée. L'accusé de réception arrive par mail dans quelques minutes, et tu es remboursé en entier."); });
    }, "danger");
    if (sub && s.cancel && !s.withdrawn) add("Reprendre mon abonnement", (b) => working(b, async () => { await call("resume"); await plusRefresh(true); render(); say("Ton abonnement continue comme avant."); }));
  }

  // ---------- retour de la page de paiement ----------
  async function back(){
    const r = q.get("paiement"); if (!r) return;
    history.replaceState(null, "", "plus.html");
    if (r !== "ok") return say("Paiement annulé : rien n'a été débité.");
    $("px-offers").hidden = true; hero("On vérifie ton paiement…", t("Quelques secondes suffisent.")); actions([]);
    for (const wait of [0, 2000, 3000, 5000, 8000, 12000]){
      await new Promise(x => setTimeout(x, wait));
      try { await call("sync"); } catch (e){}
      const s = await plusRefresh(true);
      if (s && ["sub", "life"].includes(s.source)){ render(); return say("Merci ! Ton paiement est confirmé et tout est ouvert. Ta facture est plus bas, dans « Mon abonnement »."); }
    }
    render(); $("px-offers").hidden = true;
    say("Ton paiement n'est pas encore confirmé. Ne paie pas une deuxième fois : reviens sur cette page dans quelques minutes, ou écris à contact@calosport.fr.", true);
  }

  (async () => {
    table();
    $("px-year").innerHTML = `${euro(P.year)}<small>${escHtml(t("par an"))}</small>`; $("px-month").innerHTML = `${euro(P.month)}<small>${escHtml(t("par mois"))}</small>`;
    $("px-life").innerHTML = `${euro(P.life)}<small>${escHtml(t("une fois"))}</small>`;
    $("px-year-sub").textContent = t("Soit {x} par mois", { x: euro(Math.ceil(P.year / 12 * 100) / 100) });
    $("px-save").textContent = t("Économise {n} %", { n: Math.floor(100 - P.year / (P.month * 12) * 100) });
    $("px-form").addEventListener("change", plan);
    $("px-form").addEventListener("submit", (e) => { e.preventDefault(); pay(); });
    // Retour : la page d'où l'on vient, sinon les Réglages
    $("px-back").addEventListener("click", (e) => { try { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1){ e.preventDefault(); history.back(); } } catch (err){} });
    if (!(await requireAuth())) return;
    if (plusState() && !q.get("paiement")) render();
    await plusRefresh(true);
    render(); document.addEventListener("calosport-plus", (e) => { e.preventDefault(); render(); });
    await back();
  })();
})();
