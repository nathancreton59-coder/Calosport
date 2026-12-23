// Repas de la journée (chantier 84). Chargé par calories.html, recettes.html et index.html juste après auth-guard.js.
// Seul endroit qui dit dans quel repas va un ajout en un appui (boisson, plat préparé, recette, suggestion…).
// Goûter de 15 h à 18 h ; la Collation reste au choix de la personne. Les anciens aliments notés en Collation n'y bougent pas.
const MEAL_TYPE_LABEL = { "petit-dejeuner": "petit-déjeuner", dejeuner: "déjeuner", gouter: "goûter", diner: "dîner", collation: "collation" };

function mealTypeNow(){
  const h = new Date().getHours();
  return h < 11 ? "petit-dejeuner" : h < 15 ? "dejeuner" : h < 18 ? "gouter" : "diner";
}
