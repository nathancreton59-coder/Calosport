// « Recherche partout » (chantier 80) : liste des pages et des réglages proposés par la barre de recherche (search.js).
//
// AJOUTER UNE PAGE OU UN RÉGLAGE = UNE LIGNE ICI. Champs :
//   id     nom court unique (lettres, chiffres, tirets)
//   name   nom affiché en français ; en : nom affiché en anglais
//   words  autres mots qui doivent la trouver, français et anglais (sans se soucier des accents ni des majuscules)
//   mi     (facultatif) icône de menu-icons.js ; sans elle, celle de la page ou des réglages
//   short, shortEn  (facultatif) nom plus court dans les raccourcis
//   kind   "page" (page, onglet, outil) ou "setting" (réglage)
//   page   fichier de la page
//   mode   "nutrition" ou "sport" si la ligne ne sert qu'à cette partie (choix de l'usage, app-mode.js) ; rien = tout le monde
//   click  (facultatif) élément de la page à toucher à l'arrivée : onglet, bouton qui ouvre une fenêtre
//   opens  (facultatif) fenêtre qui doit alors être ouverte
//   wait   (facultatif) attendre des données avant de toucher « click » : voir WAITS dans search.js
//   show   (facultatif) élément à montrer : la page défile jusqu'à lui et il est mis en valeur
//   plus   (facultatif) true = seulement une fois Calosport+ lancé (plus.js)
//   top    (facultatif) true = proposé avant de taper quoi que ce soit
// Ne jamais mettre dans « click » une action qui modifie, envoie ou supprime quelque chose (déconnexion, export,
// suppression…) : utiliser « show », la personne appuie elle-même.
// Chaque ligne est vérifiée par tests/simulation/recherche-check.js (la cible existe et s'affiche).
window.SEARCH_INDEX = [
  // ---------- Accueil ----------
  { id: "accueil", name: "Accueil", en: "Home", words: "debut tableau de bord aujourd'hui start dashboard today", kind: "page", page: "index.html" },
  { id: "eau", name: "Hydratation : noter de l'eau", en: "Hydration: log water", words: "boire verre bouteille litre ml drink glass bottle", kind: "page", page: "index.html", mode: "nutrition", show: "#block-water", mi: "drop", short: "Noter de l'eau", shortEn: "Log water", top: true },
  { id: "sommeil", name: "Sommeil : noter ma nuit", en: "Sleep: log my night", words: "dormir nuit coucher reveil fatigue bedtime wake", kind: "page", page: "index.html", show: "#block-sleep" },
  { id: "pas", name: "Nombre de pas du jour", en: "Daily step count", words: "marche marcher podometre montre compteur walk walking pedometer watch", kind: "page", page: "index.html", wait: "steps", show: "#block-steps" },
  { id: "humeur", name: "Humeur du jour", en: "Mood of the day", words: "moral emotion visage smiley sentiment 3114 mental feeling face emotions", kind: "page", page: "index.html", wait: "mood", show: "#block-mood" },
  { id: "semaine-bilan", name: "Bilan de ma semaine", en: "My weekly summary", words: "recap resume hebdo 30 secondes week recap", kind: "page", page: "index.html", show: "#week-recap" },
  { id: "coach", name: "Coach de la semaine", en: "Coach of the week", words: "conseil conseils ameliorer progresser analyse advice tips improve", kind: "page", page: "index.html", plus: true, wait: "coach", show: "#block-coach" },
  { id: "prochaine-seance", name: "Prochaine séance", en: "Next workout", words: "entrainement prevu reporter planned training", kind: "page", page: "index.html", mode: "sport", show: "#block-workout" },

  // ---------- Nutrition ----------
  { id: "nutrition", name: "Nutrition", en: "Nutrition", words: "calories repas journal macros manger meals food diary", kind: "page", page: "calories.html", mode: "nutrition" },
  { id: "ajouter-aliment", name: "Ajouter un aliment", en: "Add a food", words: "repas noter manger scanner scan code barres barcode log meal ajout rapide quick", kind: "page", page: "calories.html", mode: "nutrition", click: "#add-meal-header-btn", opens: "#modal-overlay", wait: "foods", mi: "plus", top: true },
  { id: "jour-passe", name: "Compléter un jour passé", en: "Fill in a past day", words: "hier oublie date ancien repas yesterday forgot previous", kind: "page", page: "calories.html", mode: "nutrition", show: "#day-prev" },
  { id: "boissons", name: "Boissons", en: "Drinks", words: "alcool cafe the soda jus biere vin cafeine expresso cola alcohol caffeine coffee tea juice beer wine", kind: "page", page: "calories.html", mode: "nutrition", show: "#drinks-card" },
  { id: "resto", name: "Je mange au resto", en: "I'm eating out", words: "restaurant reserver calories sortie soir eating out dinner book", kind: "page", page: "calories.html", mode: "nutrition", plus: true },
  { id: "suggestions", name: "Suggestion de repas", en: "Meal suggestions", words: "que manger idee what to eat idea", kind: "page", page: "calories.html", mode: "nutrition", show: ".suggest-card" },
  { id: "plats-prepares", name: "Mes plats préparés", en: "My prepared meals", words: "batch cooking portions boite frigo congelateur leftovers meal prep", kind: "page", page: "calories.html", mode: "nutrition", show: "#prepared-section" },
  { id: "mes-repas", name: "Mes repas enregistrés", en: "My saved meals", words: "favoris repas types saved favourites", kind: "page", page: "calories.html", mode: "nutrition", show: "#recipes-list" },
  { id: "repas-habituels", name: "Repas habituels", en: "Usual meals", words: "recurrent tous les jours habitude recurring every day", kind: "page", page: "calories.html", mode: "nutrition", show: "#recurring-list" },
  { id: "recopier-jour", name: "Recopier un autre jour", en: "Copy another day", words: "hier veille copier dupliquer repas yesterday duplicate same", kind: "page", page: "calories.html", mode: "nutrition", show: "#copy-day-row" },
  { id: "complements", name: "Compléments", en: "Supplements", words: "proteine whey creatine vitamine omega magnesium gelule stock pot vitamins pills", kind: "page", page: "calories.html", mode: "nutrition", click: "#tab-supplements-btn", show: "#tab-panel-supplements" },

  // ---------- Recettes ----------
  { id: "session-cuisine", name: "Session cuisine", en: "Cooking session", words: "batch cooking meal prep cuisiner plusieurs plats semaine minuteur avance", kind: "page", page: "recettes.html", mode: "nutrition", plus: true, click: "#tabbtn-plan", show: "#mp-cook-btn" },
  { id: "remplacer-ingredient", name: "Remplacer un ingrédient", en: "Swap an ingredient", words: "changer substitution allergie manque swap replace substitute", kind: "page", page: "recettes.html", mode: "nutrition", plus: true },
  { id: "recettes", name: "Recettes", en: "Recipes", words: "cuisine cuisiner plat dessert petit dejeuner cook cooking", kind: "page", page: "recettes.html", mode: "nutrition", mi: "recipes", top: true },
  { id: "creer-recette", name: "Créer ma recette", en: "Create my recipe", words: "nouvelle ajouter new add", kind: "page", page: "recettes.html", mode: "nutrition", click: "[onclick=\"openRecipeForm()\"]", opens: "#rf-overlay" },
  { id: "frigo", name: "Mon frigo", en: "My fridge", words: "ingredients restes que cuisiner avec ce que j'ai leftovers", kind: "page", page: "recettes.html", mode: "nutrition", click: "#tabbtn-frigo", show: "#tab-frigo" },
  { id: "peremption", name: "Dates de péremption (Mon frigo)", en: "Use-by dates (My fridge)", words: "perime dlc ddm consommer avant jeter gaspillage expiry expired best before waste", kind: "page", page: "recettes.html", mode: "nutrition", click: "#tabbtn-frigo", show: "#tab-frigo" },
  { id: "plan-repas", name: "Ma semaine de repas", en: "My meal plan", words: "plan menu planning organiser weekly", kind: "page", page: "recettes.html", mode: "nutrition", click: "#tabbtn-plan", show: "#tab-plan" },
  { id: "courses", name: "Liste de courses", en: "Shopping list", words: "acheter magasin supermarche partager groceries buy store", kind: "page", page: "recettes.html", mode: "nutrition", click: "#tabbtn-courses", show: "#tab-courses", mi: "cart", top: true },

  // ---------- Sport ----------
  { id: "sport", name: "Sport", en: "Training", words: "seance entrainement musculation salle workout gym exercise", kind: "page", page: "sport.html", mode: "sport" },
  { id: "nouvelle-seance", name: "Nouvelle séance", en: "New workout", words: "creer ajouter entrainement create add training", kind: "page", page: "sport.html", mode: "sport", click: ".goal-btn", opens: "#workout-modal-overlay", mi: "sport", top: true },
  { id: "creer-programme", name: "Créer mon programme", en: "Build my program", words: "generateur sur mesure plan generator custom programme", kind: "page", page: "sport.html", mode: "sport", click: "[onclick=\"openProgramGenerator()\"]", opens: "#programs-overlay" },
  { id: "programme-course", name: "Programme de course : 5 km, 10 km", en: "Running program: 5K, 10K", words: "courir running run footing jogging debuter couch to 5k plan", kind: "page", page: "sport.html", mode: "sport", plus: true, click: "#rpg-btn", opens: "dialog.pd" },
  { id: "recalculer-programme", name: "Recalculer mon programme", en: "Recalculate my program", words: "rate manque retard fatigue adapter decaler missed late tired adapt", kind: "page", page: "sport.html", mode: "sport", plus: true, show: "#pa-btn" },
  { id: "equilibre-muscles", name: "Équilibre des muscles", en: "Muscle balance", words: "oublie faible point faible desequilibre volume weak neglected imbalance", kind: "page", page: "sport.html", mode: "sport", plus: true, show: "#balance-card" },
  { id: "peu-de-temps", name: "J'ai peu de temps : séance raccourcie", en: "Short on time: shorter workout", words: "court rapide 20 30 45 minutes presse quick express busy", kind: "page", page: "sport.html", mode: "sport", plus: true, show: "#workout-hero-container" },
  { id: "programmes", name: "Programmes préconstruits", en: "Ready-made programs", words: "ppl push pull legs 5x5 full body upper lower split programme", kind: "page", page: "sport.html", mode: "sport", click: "[onclick=\"openProgramsOverlay()\"]", opens: "#programs-overlay" },
  { id: "chrono", name: "Chrono d'intervalles", en: "Interval timer", words: "tabata emom hiit minuteur cardio stopwatch", kind: "page", page: "sport.html", mode: "sport", click: "[onclick=\"openIntervalTimer()\"]", opens: "#it-overlay" },
  { id: "zones-course", name: "Zones de course", en: "Running zones", words: "courir allure endurance footing vma marathon 10 km jogging pace run", kind: "page", page: "sport.html", mode: "sport", click: "#rz-toggle", show: "#run-zones-card" },
  { id: "etirements", name: "Étirements et mobilité", en: "Stretching and mobility", words: "souplesse routine recuperation yoga stretch flexibility", kind: "page", page: "sport.html", mode: "sport", click: "[onclick=\"openMobility()\"]", opens: "#mob-overlay" },
  { id: "records", name: "Mes records", en: "My records", words: "charge max 1rm pr performance best personal", kind: "page", page: "sport.html", mode: "sport", click: "[onclick=\"openRecords()\"]", opens: "#records-overlay", mi: "trophy", top: true },
  { id: "objectifs-force", name: "Objectifs de force", en: "Strength goals", words: "1rm charge but target lift", kind: "page", page: "sport.html", mode: "sport", show: "#strength-goals-card" },
  { id: "eau-tableau", name: "Eau bue : heures et quantités", en: "Water drunk: times and amounts", words: "hydratation tableau historique boire litre ml quand semaine drink history table when", kind: "page", page: "calories.html", mode: "nutrition", show: "#day-water", mi: "drop" },
  { id: "tests-forme", name: "Tests de forme", en: "Fitness tests", words: "pompes gainage planche course 12 minutes endurance niveau progression push-ups plank run test", kind: "page", page: "sport.html", mode: "sport", click: "#ft-open", opens: "#ft-overlay" },
  { id: "carte-corps", name: "Carte du corps et récupération", en: "Body map and recovery", words: "muscles travailles courbatures trained sore", kind: "page", page: "sport.html", mode: "sport", show: "#body-map" },
  { id: "douleur", name: "Signaler une douleur", en: "Report pain", words: "blessure mal dos epaule genou injury hurt", kind: "page", page: "sport.html", mode: "sport", click: ".pain-add-btn", opens: "#pain-overlay" },
  { id: "historique", name: "Historique des séances", en: "Workout history", words: "anciennes passees dernieres past previous", kind: "page", page: "sport.html", mode: "sport", show: "#history-list" },
  { id: "calendrier", name: "Calendrier", en: "Calendar", words: "planning mois date seances month schedule", kind: "page", page: "calendar.html", mode: "sport" },

  // ---------- Progression ----------
  { id: "comparer", name: "Comparer deux séances", en: "Compare two workouts", words: "difference evolution cote a cote versus compare", kind: "page", page: "progress.html", mode: "sport", plus: true, click: "#cmp-btn", opens: "dialog.pd" },
  { id: "comparer-mois", name: "Comparer deux mois", en: "Compare two months", words: "difference evolution mois cote a cote month versus compare", kind: "page", page: "progress.html", plus: true, click: "#cmp-month-btn", opens: "dialog.pd" },
  { id: "progression", name: "Progression", en: "Progress", words: "statistiques graphiques niveau evolution stats charts level", kind: "page", page: "progress.html" },
  { id: "poids", name: "Mon poids : noter une pesée", en: "My weight: log a weigh-in", words: "balance kg peser courbe scale weigh", kind: "page", page: "progress.html", show: "#weight-input", mi: "scale", short: "Noter une pesée", shortEn: "Log a weigh-in", top: true },
  { id: "poids-habitudes", name: "Ton poids et tes habitudes", en: "Your weight and your habits", words: "lien comparer semaines constat analyse compare weeks insight", kind: "page", page: "progress.html", show: "#habit-card" },
  { id: "mesures", name: "Mesures corporelles", en: "Body measurements", words: "tour de taille bras hanches cou mensurations waist arm hips", kind: "page", page: "progress.html", show: "#measure-chips" },
  { id: "masse-grasse", name: "Masse grasse estimée", en: "Estimated body fat", words: "graisse pourcentage img percentage", kind: "page", page: "progress.html", show: "#bf-card" },
  { id: "lettre", name: "Lettre à moi-même", en: "Letter to myself", words: "message ecrire courrier enveloppe motivation futur write envelope future mail", kind: "page", page: "progress.html", show: "#letter-card" },
  { id: "photos", name: "Photos de progression", en: "Progress photos", words: "avant apres image before after picture", kind: "page", page: "progress.html", show: "#photos" },
  { id: "succes", name: "Succès", en: "Achievements", words: "badges trophees medailles trophies", kind: "page", page: "progress.html", show: "#badge-grid" },
  { id: "quetes", name: "Quêtes", en: "Quests", words: "xp defis du jour experience daily", kind: "page", page: "progress.html", show: "#quests-daily" },
  { id: "regularite", name: "Calendrier de régularité", en: "Consistency calendar", words: "assiduite annee serie streak year", kind: "page", page: "progress.html", show: "#reg-card" },
  { id: "tendances", name: "Tendances", en: "Trends", words: "7 jours 30 jours duree volume", kind: "page", page: "progress.html", mode: "sport", show: "#trend-7d" },
  { id: "calories-graphique", name: "Calories consommées (graphique)", en: "Calories eaten (chart)", words: "courbe moyenne kcal average", kind: "page", page: "progress.html", mode: "nutrition", show: "#cal-chart" },
  { id: "charge-exercice", name: "Charge par exercice (graphique)", en: "Load per exercise (chart)", words: "courbe progres poids souleve lifted", kind: "page", page: "progress.html", mode: "sport", show: "#exo-chart" },
  { id: "volume-muscle", name: "Volume par muscle (graphique)", en: "Volume per muscle (chart)", words: "courbe series sets", kind: "page", page: "progress.html", mode: "sport", show: "#muscle-chart" },
  { id: "forme-seance", name: "Forme avant la séance", en: "Readiness before workouts", words: "energie courbatures sommeil energy soreness", kind: "page", page: "progress.html", mode: "sport", show: "#readiness-history" },
  { id: "bilan-mensuel", name: "Bilan mensuel", en: "Monthly report", words: "mois resume month summary", kind: "page", page: "monthly-report.html" },
  { id: "bilan-pdf", name: "Bilan en PDF à partager", en: "PDF report to share", words: "medecin coach imprimer telecharger doctor print download", kind: "page", page: "monthly-report.html", click: "[onclick=\"openPdfDialog()\"]", opens: "#pdf-overlay" },

  // ---------- Objectifs ----------
  { id: "objectifs", name: "Mes objectifs", en: "My goals", words: "seche maintien prise de masse maigrir grossir perdre du poids calories cut bulk lose weight gain", kind: "setting", page: "objectifs.html", mi: "target", top: true },
  { id: "activite", name: "Niveau d'activité", en: "Activity level", words: "metier sedentaire actif job sedentary active", kind: "setting", page: "objectifs.html", show: "#activity-level" },
  { id: "macros", name: "Répartition des macros", en: "Macro split", words: "proteines glucides lipides protein carbs fat", kind: "setting", page: "objectifs.html", mode: "nutrition", show: "#protein-range" },
  { id: "calories-jour", name: "Calories selon le jour", en: "Calories by day type", words: "seance repos cycle training rest cycling", kind: "setting", page: "objectifs.html", mode: "nutrition", show: "#pill-cycle-on" },
  { id: "objectif-eau", name: "Objectif d'hydratation", en: "Hydration goal", words: "eau litres boire water drink", kind: "setting", page: "objectifs.html", mode: "nutrition", show: "#water-goal" },
  { id: "objectif-seances", name: "Objectif de séances par semaine", en: "Weekly workout goal", words: "sport nombre entrainements training number", kind: "setting", page: "objectifs.html", mode: "sport", show: "#weekly-goal" },
  { id: "objectif-sommeil", name: "Objectif de sommeil", en: "Sleep goal", words: "heures dormir nuit hours night", kind: "setting", page: "objectifs.html", show: "#sleep-goal" },
  { id: "prevision-poids", name: "Prévision de poids", en: "Weight forecast", words: "date objectif estimation prediction", kind: "page", page: "objectifs.html", show: "#wf-main" },

  // ---------- Social ----------
  { id: "social", name: "Social : flux des amis", en: "Social: friends' feed", words: "actualite commentaires reactions recus news received", kind: "page", page: "social.html" },
  { id: "amis", name: "Mes amis", en: "My friends", words: "ajouter inviter pseudo code ami bloquer demande encourager add invite block request cheer", kind: "page", page: "social.html", click: "#social-tab-amis", show: "#social-panel-amis" },
  { id: "defis", name: "Défis entre amis", en: "Challenges with friends", words: "competition defi du mois monthly contest equipe 2 contre 2 objectif commun groupe team goal", kind: "page", page: "social.html", click: "#social-tab-defis", show: "#social-panel-defis" },
  { id: "classement", name: "Classement", en: "Leaderboard", words: "xp rang podium ranking", kind: "page", page: "social.html", click: "#social-tab-classement", show: "#social-panel-classement" },

  // ---------- Bibliothèques ----------
  { id: "mes-aliments", name: "Mes aliments créés", en: "Foods I created", words: "bibliotheque modifier supprimer library edit", kind: "page", page: "library.html", mode: "nutrition", click: "#tab-food", show: "#lib-list" },
  { id: "mes-exercices", name: "Mes exercices créés", en: "Exercises I created", words: "bibliotheque modifier supprimer library edit", kind: "page", page: "library.html", mode: "sport", click: "#tab-exo", show: "#lib-list" },

  // ---------- Réglages ----------
  { id: "reglages", name: "Réglages", en: "Settings", words: "parametres options preferences compte account", kind: "page", page: "settings.html" },
  { id: "profil", name: "Modifier mon profil", en: "Edit my profile", words: "nom prenom pseudo compte name username account", kind: "setting", page: "settings.html", click: "[onclick=\"openEditProfileModal()\"]", opens: "#edit-profile-overlay", wait: "settings" },
  { id: "mot-de-passe", name: "Modifier mon mot de passe", en: "Change my password", words: "mdp securite connexion security login", kind: "setting", page: "settings.html", click: "[onclick=\"openPasswordModal()\"]", opens: "#password-overlay", wait: "settings" },
  { id: "deconnexion", name: "Déconnexion", en: "Log out", words: "se deconnecter quitter sortir compte sign out logout", kind: "setting", page: "settings.html", show: ".settings-row[onclick=\"logout()\"]" },
  { id: "deconnexion-partout", name: "Me déconnecter partout", en: "Log out everywhere", words: "appareils telephone perdu vole devices lost stolen", kind: "setting", page: "settings.html", show: "#signout-all-row" },
  { id: "supprimer-compte", name: "Supprimer mon compte", en: "Delete my account", words: "effacer desinscrire fermer remove close", kind: "setting", page: "settings.html", show: "#delete-account-row" },
  { id: "usage", name: "Mon usage : calories, sport ou les deux", en: "How I use it: calories, training or both", words: "mode masquer nutrition carnet hide", kind: "setting", page: "settings.html", show: "#usage" },
  { id: "allergies", name: "Allergies et régimes", en: "Allergies and diets", words: "gluten lactose porc oeuf poisson noix vegetarien pork egg fish nuts vegetarian intolerance", kind: "setting", page: "settings.html", mode: "nutrition", show: "#diet" },
  { id: "notifications", name: "Notifications sur cet appareil", en: "Notifications on this device", words: "alertes push activer couper alerts enable disable", kind: "setting", page: "settings.html", show: "#push-device" },
  { id: "rappels", name: "Rappels : heures et choix", en: "Reminders: times and choices", words: "eau repas petit dejeuner diner seance pesee photo bilan complements proteines intelligents water meals weigh smart", kind: "setting", page: "settings.html", show: "#notif-reminders" },
  { id: "mails", name: "Conseils et nouvelles par mail", en: "Tips and news by email", words: "mail email newsletter lettre desabonner desinscrire unsubscribe couper", kind: "setting", page: "settings.html", show: "#news-wrap" },
  { id: "encouragements", name: "Encouragements d'amis : notifications", en: "Cheers from friends: notifications", words: "encourager motivation soutien couper cheer support mute", kind: "setting", page: "settings.html", show: "#notif-row-cheers" },
  { id: "pause", name: "Mode pause / vacances", en: "Pause / holiday mode", words: "conges malade arret vacation sick break", kind: "setting", page: "settings.html", show: "#pause" },
  { id: "cycle", name: "Suivi du cycle", en: "Cycle tracking", words: "regles menstruel menstruation retention periode period menstrual", kind: "setting", page: "settings.html", show: "#cycle" },
  { id: "son-repos", name: "Son de fin de repos", en: "End-of-rest sound", words: "sonnerie bip minuteur alarme muet ringtone beep timer mute", kind: "setting", page: "settings.html", mode: "sport", show: "#rest-sound-select" },
  { id: "alerte-ecran", name: "Alerte écran éteint", en: "Alert with the screen off", words: "repos notification minuteur rest timer", kind: "setting", page: "settings.html", mode: "sport", show: "#rest-notif-sub" },
  { id: "coach-vocal", name: "Coach vocal", en: "Voice coach", words: "voix parler annonce speak talk", kind: "setting", page: "settings.html", mode: "sport", show: "#voice-coach" },
  { id: "ma-salle", name: "Ma salle : barre, disques, haltères", en: "My gym: bar, plates, dumbbells", words: "materiel equipement poids machines equipment weights", kind: "setting", page: "settings.html", mode: "sport", show: "#gym" },
  { id: "unite-poids", name: "Unité de poids (kg ou lb)", en: "Weight unit (kg or lb)", words: "livres kilos pounds", kind: "setting", page: "settings.html", show: "#unit-weight" },
  { id: "unite-distance", name: "Unité de distance (km ou mi)", en: "Distance unit (km or mi)", words: "kilometres miles", kind: "setting", page: "settings.html", show: "#unit-distance" },
  { id: "unite-energie", name: "Unité d'énergie (kcal ou kJ)", en: "Energy unit (kcal or kJ)", words: "calories kilojoules", kind: "setting", page: "settings.html", show: "#unit-energy" },
  { id: "langue", name: "Langue", en: "Language", words: "francais anglais traduire french english translate", kind: "setting", page: "settings.html", show: "#lang-pref" },
  { id: "theme", name: "Thème clair ou sombre", en: "Light or dark theme", words: "mode nuit couleur apparence noir blanc night color appearance", kind: "setting", page: "settings.html", show: "#theme-dark" },
  { id: "couleurs", name: "Couleurs de l'appli", en: "App colours", words: "ocean prune terracotta ardoise foret bleu violet rose gris vert personnaliser color theme blue purple", kind: "setting", page: "settings.html", plus: true, show: "#color-group" },
  { id: "taille-texte", name: "Taille du texte", en: "Text size", words: "grand gros agrandir lisible lire vue police zoom loupe large bigger font accessibility accessibilite", kind: "setting", page: "settings.html", show: "#text-size-row" },
  { id: "contrastes", name: "Contrastes renforcés", en: "Higher contrast", words: "contraste gris fonce lisible vue bordures contrast readable accessibility accessibilite", kind: "setting", page: "settings.html", show: "#contrast-row" },
  { id: "tuto", name: "Revoir le tuto", en: "Replay the tour", words: "aide presentation comment ca marche help tutorial how", kind: "setting", page: "settings.html", show: "[onclick=\"restartTuto()\"]" },
  { id: "affichage", name: "Affichage sur cet appareil", en: "Layout on this device", words: "version mobile ordinateur telephone desktop phone", kind: "setting", page: "settings.html", show: "#layout-pref" },
  { id: "modifier-accueil", name: "Modifier l'accueil", en: "Edit home screen", words: "ordre blocs masquer afficher disposition personnaliser order hide layout customize", kind: "page", page: "index.html", click: "#home-edit-btn", show: "#home-edit-bar" },
  { id: "blocs-accueil", name: "Blocs de l'accueil", en: "Home screen blocks", words: "ordre masquer afficher personnaliser order hide customize", kind: "setting", page: "settings.html", show: "#home-blocks-list" },
  { id: "reglage-pas", name: "Nombre de pas : activer, objectif", en: "Step count: turn on, goal", words: "marche podometre carte accueil masquer walk pedometer card hide", kind: "setting", page: "settings.html", show: '.home-block-row[data-key="steps"]' },
  { id: "reglage-humeur", name: "Humeur du jour : activer ou masquer", en: "Mood of the day: turn on or off", words: "moral emotion carte accueil afficher couper card home hide feeling", kind: "setting", page: "settings.html", wait: "settings", show: '.home-block-row[data-key="mood"]' },
  { id: "donnees", name: "Gestion des données personnelles", en: "Managing my personal data", words: "confidentialite rgpd vie privee privacy gdpr", kind: "setting", page: "settings.html", click: "[onclick=\"openPrivacyInfoModal()\"]", opens: "#privacy-info-overlay" },
  { id: "amis-voient", name: "Ce que mes amis voient", en: "What my friends see", words: "cacher masquer seances passees importees charges records niveau serie visible prive confidentialite apercu hide workout loads level streak private privacy preview", kind: "setting", page: "settings.html", show: "#privacy-group", wait: "settings" },
  { id: "exporter", name: "Exporter mes données", en: "Export my data", words: "telecharger sauvegarde fichier json csv download backup file", kind: "setting", page: "settings.html", show: "[onclick=\"exportAllData()\"]" },
  { id: "importer", name: "Importer mes données", en: "Import my data", words: "csv fichier autre application transferer file other app transfer", kind: "setting", page: "settings.html", click: "[onclick=\"openImportModal()\"]", opens: "#import-overlay", wait: "settings" },
  { id: "accord-sante", name: "Accord sur mes données de santé", en: "Consent for my health data", words: "consentement retirer rgpd withdraw gdpr", kind: "setting", page: "settings.html", show: "[onclick=\"openModal('withdraw-consent-overlay')\"]" },
  { id: "confidentialite", name: "Politique de confidentialité", en: "Privacy policy", words: "legal rgpd donnees gdpr data", kind: "setting", page: "settings.html", click: "[onclick=\"openPolicyModal()\"]", opens: "#policy-overlay" },
  { id: "conditions", name: "Conditions d'utilisation", en: "Terms of use", words: "cgu legal", kind: "setting", page: "settings.html", click: "[onclick=\"openTermsModal()\"]", opens: "#terms-overlay" },
  { id: "calosport-plus", name: "Calosport+ : formules et abonnement", en: "Calosport+: plans and subscription", words: "premium payant prix tarif essai gratuit abonner resilier facture carte paiement price trial subscribe cancel invoice", kind: "page", page: "plus.html", plus: true },
  { id: "aide", name: "Aide et questions fréquentes", en: "Help and common questions", words: "faq question comment probleme support how help problem", kind: "page", page: "aide.html" },
  { id: "signaler-probleme", name: "Signaler un problème", en: "Report a problem", words: "bug erreur panne marche pas aide mail contact idee suggestion proposer personne commentaire abus insulte harcelement error broken help idea feedback person comment abuse", kind: "setting", page: "settings.html", wait: "settings", click: "[onclick=\"openReport()\"]", opens: "#report-overlay" },
  { id: "contact", name: "Nous contacter", en: "Contact us", words: "aide mail email adresse support help address", kind: "setting", page: "settings.html", show: "[onclick*=\"mailto:\"]" },
];
