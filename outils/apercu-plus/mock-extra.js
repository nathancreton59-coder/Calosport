// Aperçu : ce que le serveur de Calosport+ ferait, imité dans le navigateur. Aucun paiement, aucun mail, aucun appel réseau.
(function(){
  const S = window.__APERCU, day = n => new Date(Date.now() + n * 864e5).toISOString();
  const read = () => JSON.parse(localStorage.getItem("simdb")), cur = () => { const d = read(); return d.__plus || S[d.__apercu] || S.founder; };
  window.__apercuPlus = cur;
  window.__apercuSet = (s) => { window.__simPut("__plus", s); window.__apercuTell(); return s; };
  window.__apercuPick = (id, drop) => {   // mêmes règles que pick_recipe
    const s = cur(), p = s.picks || [], n = new Date(), next = new Date(n.getFullYear(), n.getMonth() + 1, 1).toLocaleDateString("sv");
    if (p.includes(id)) return { ok: true, state: s };
    if (p.length < 12) return { ok: true, state: __apercuSet({ ...s, picks: [...p, id] }) };
    if (s.swap_on || !p.includes(drop)) return { ok: false, error: s.swap_on ? "Tu as déjà fait ton échange ce mois-ci." : "Tes 12 recettes sont déjà choisies.", state: s };
    return { ok: true, state: __apercuSet({ ...s, picks: p.map(x => x === drop ? id : x), swap_on: next }) };
  };
  const real = window.fetch.bind(window);
  const answer = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
  window.fetch = async (u, o) => {
    const url = String(u && u.url || u);
    if (!/^https?:/.test(url) || url.startsWith(location.origin + "/")) return real(u, o);
    if (!url.includes("/functions/v1/plus")) throw new TypeError("Aperçu : pas de réseau");
    const b = JSON.parse(o.body), s = cur(); await new Promise(r => setTimeout(r, 400));
    if (b.action === "checkout") return answer({ url: "https://checkout.stripe.com/apercu?plan=" + b.plan });
    if (b.action === "portal") return answer({ url: "https://billing.stripe.com/apercu" });
    if (b.action === "cancel") __apercuSet({ ...s, cancel: true });
    if (b.action === "resume") __apercuSet({ ...s, cancel: false });
    if (b.action === "withdraw") __apercuSet({ ...S.free, trial_used: true, withdraw: false, withdrawn: true, billing: true, plan: s.plan, bought: s.bought });
    return answer({ ok: true });
  };
})();
