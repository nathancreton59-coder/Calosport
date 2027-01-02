// « J'ai un code » sur la page Calosport+ (plus.html), schema_v94. À charger juste avant plus-page.js au lancement de Calosport+.
// Le code est vérifié par la base (use_plus_code) ; plus.html?code=ABCD le remplit d'avance, sans jamais l'utiliser tout seul.
(function(){
  const en = window.i18nLang === "en", box = document.createElement("section");
  const T = en ? { title: "I have a code", label: "Your code", go: "Use this code", wait: "One moment…", off: "You need an internet connection for this.",
      net: "No answer from the server. Check your connection and try again.", life: "Done! Calosport+ is yours for life.", until: "Done! Calosport+ is free for you until {x}.",
      closed: "Calosport+ isn't open yet.", tries: "Too many tries. Try again in an hour.", unknown: "This code doesn't exist. Check the letters and numbers.",
      used: "You've already used this code.", ended: "This code has expired.", full: "This code has already been used by the maximum number of people.",
      already: "You already have Calosport+ for life.", sub: "You already have a subscription: keep your code for later." }
    : { title: "J'ai un code", label: "Ton code", go: "Utiliser ce code", wait: "Un instant…", off: "Il faut une connexion internet pour ça.",
      net: "Pas de réponse du serveur. Vérifie ta connexion puis réessaie.", life: "C'est fait ! Calosport+ t'est offert à vie.", until: "C'est fait ! Calosport+ t'est offert jusqu'au {x}.",
      closed: "Calosport+ n'est pas encore ouvert.", tries: "Trop d'essais. Réessaie dans une heure.", unknown: "Ce code n'existe pas. Vérifie les lettres et les chiffres.",
      used: "Tu as déjà utilisé ce code.", ended: "Ce code n'est plus valable.", full: "Ce code a déjà été utilisé par toutes les personnes prévues.",
      already: "Tu as déjà Calosport+ à vie.", sub: "Tu as déjà un abonnement : garde ton code pour plus tard." };
  box.id = "px-code"; box.hidden = true; box.setAttribute("translate", "no");
  box.innerHTML = `<details class="px-q"><summary>${T.title}</summary><form>
    <label for="px-code-in" style="display:block;font-weight:600;margin:6px 0">${T.label}</label>
    <input id="px-code-in" maxlength="60" autocomplete="off" autocapitalize="characters" spellcheck="false" required
      style="width:100%;min-height:50px;padding:0 16px;margin-bottom:12px;border:1.5px solid var(--line);border-radius:14px;background:var(--surface);color:var(--text);font:600 17px 'Work Sans',sans-serif;text-transform:uppercase">
    <button class="px-btn" type="submit">${T.go}</button></form></details><div class="px-msg" role="status" hidden></div>`;
  document.getElementById("px-offers").after(box);
  const form = box.querySelector("form"), input = box.querySelector("input"), btn = box.querySelector("button"), msg = box.querySelector(".px-msg");
  const say = (text, bad) => { msg.hidden = !text; msg.className = "px-msg" + (bad ? " bad" : ""); msg.textContent = text; };
  let won = false;
  function sync(){   // rien à proposer avant le lancement, ni à qui a déjà tout
    const s = window.plusState && plusState(), ok = !!s && s.launched && !["founder", "gift", "life", "sub"].includes(s.source);
    box.hidden = !ok && !won; box.querySelector("details").hidden = !ok;
  }
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (btn.disabled) return;
    if (navigator.onLine === false) return say(T.off, true);
    btn.disabled = true; say(T.wait);
    const { data, error } = await supabaseClient.rpc("use_plus_code", { p_code: input.value }).then(r => r, x => ({ error: x }));
    btn.disabled = false;
    if (error || !data) return say(T.net, true);
    if (!data.ok) return say(T[data.error] || T.net, true);
    won = true; input.value = ""; plusSet(data.state);
    document.dispatchEvent(new CustomEvent("calosport-plus", { cancelable: true, detail: {} }));   // plus-page.js redessine l'en-tête
    sync(); box.querySelector("details").open = false;
    say(data.months ? T.until.replace("{x}", new Date(data.state.until).toLocaleDateString(en ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" })) : T.life);
  });
  const given = new URLSearchParams(location.search).get("code");
  if (given){ input.value = given.slice(0, 60); box.querySelector("details").open = true; }
  new MutationObserver(sync).observe(document.getElementById("px-title"), { childList: true, characterData: true, subtree: true });   // plus-page.js vient de lire l'état
  sync();
})();
