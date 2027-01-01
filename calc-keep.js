// « Garde ton résultat » : les réponses du calculateur de calories préremplissent l'inscription.
// Gardées sur l'appareil seulement (localStorage calosport-calc), à l'appui sur le bouton ; effacées à la fin de l'inscription,
// ou par display-prefs.js (chargé sur toutes les pages) après 24 heures. Chargé par calculateur-calories.html et onboarding.html.
(function(){
  const KEY = "calosport-calc", IDS = ["weight", "height", "age"];
  const LIM = { weight: [30, 300], height: [120, 230], age: [18, 100] }, ACT = ["sedentaire", "leger", "modere", "eleve", "tres_eleve"];
  window.calcKeep = v => { try { localStorage.setItem(KEY, JSON.stringify({ ...v, at: Date.now() })); } catch (e){} };
  window.calcForget = () => { try { localStorage.removeItem(KEY); } catch (e){} };
  window.calcRead = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (!v || !(Date.now() - v.at < 86400000) || !IDS.every(k => Number(v[k]) >= LIM[k][0] && Number(v[k]) <= LIM[k][1])) return null;
      return ["homme", "femme"].includes(v.sex) && ACT.includes(v.activity) && ["seche", "maintien", "prise_masse"].includes(v.goal) ? v : null;
    } catch (e){ return null; }
  };
})();
