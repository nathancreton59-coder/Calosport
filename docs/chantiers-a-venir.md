# Chantiers à venir (demandés par Nathan le 14 déc. 2026)

Nathan a demandé « fais tout » sur la liste d'idées d'amélioration (sauf le jeûne intermittent), plus le choix des heures de notification.
Les petites améliorations (copier hier, budget de la semaine, calculateur de disques, échauffement auto, raccourcis sur l'icône) sont faites
dans la session du 14 déc. Les chantiers ci-dessous restent à faire, **un par session** (plus économique et plus fiable).

Pour lancer : ouvrir une nouvelle session et écrire par exemple « Fais le chantier 1 de docs/chantiers-a-venir.md ».

Règles communes (voir CLAUDE.md) : depuis le 15 déc., Nathan autorise tous ces chantiers sans redemander : branche, vérifications, puis
fusion sur `main`, migration (vérifier le numéro libre avec `list_migrations`) et déploiement, en le prévenant après ; RLS sur toute
nouvelle table ; registre RGPD `docs/registre-des-traitements.md` ; numéro `?v=` changé partout à chaque modif de .css/.js ; tester avec la
simulation (`tests/simulation/`, `ONLY=…`, serveur `python3 -m http.server 8765`) et `node tests/simulation/tuto-check.js` si une page du tuto
change ; zones de toucher ≥ 44 px, `escHtml()` pour tout texte saisi, `appAlert` / `appConfirm` au lieu de alert / confirm.

> **Chantier 86 (rangement en onglets)** : voir `docs/chantier-86-rangement.md`, lancé le 25 déc. 2026.

## 1. Notifications : choix des heures et rappels intelligents — EN LIGNE le 14 déc. (schema_v35 exécutée, send-reminders redéployée)
- Réglages → Notifications : pour chaque rappel (repas matin / midi / soir, eau, séance, pesée), choisir l'heure ou le couper ; mode « Rappels intelligents » (par défaut).
- Rappels intelligents : seulement si utile (rien noté au déjeuner à 13 h 30, eau < 50 % à 16 h, séance prévue pas commencée à 18 h…), 3 par jour au maximum.
- Stockage des réglages (migration + RLS), adaptation et redéploiement de `send-reminders` (`supabase/functions/send-reminders/`, sans vérification JWT, clés dans le coffre : ne jamais les afficher).

## 2. Sport : minuteur de repos, remplacer un exercice, records, cardio — EN LIGNE le 14 déc. (schema_v34 exécutée)
- Minuteur de repos qui vibre et sonne, notification quand l'écran est éteint (via `sw.js`), son réglable.
- « Remplacer un exercice » en séance (`sport-live.js`) : 3 propositions du même muscle (`exercise_library.muscle_group`), séries conservées.
- Page / onglet Records : meilleure charge, 1RM estimé (`estimated1rm`), meilleur volume ; célébration quand un record tombe (`priorRecords`).
- Cardio : distance, durée, allure pour le groupe « Cardio » (migration si besoin).

## 3. Carte du corps — EN LIGNE le 14 déc.
- Fait : `body-map.js` (silhouette face + dos), carte dans Sport → « Muscles travaillés » (carte `#recovery-card`, `renderRecovery` de `sport-main.js`) ; séries faites des 7 derniers jours (hors échauffement), contour orangé si < 48 h ; muscles composés (« Jambes / Dos ») comptés pour les deux ; résumé lu par le lecteur d'écran (`aria-label`). Pas de nouvelle donnée ni migration.
- Silhouette SVG originale (face + dos) aux couleurs de l'appli, muscles colorés selon les séries de la semaine, « en récupération » si travaillé < 48 h (s'appuyer sur le calcul `recovery-row` de `sport-main.js`). Dans Progression et/ou Sport. Accessible au lecteur d'écran.

## 4. Bilan du dimanche, séries de jours et badges — EN LIGNE le 15 déc. (send-reminders redéployée, pas de migration)
- Fait : `weekly-bilan.js` (fenêtre « Ta semaine en 30 secondes » : calories, séances, poids, sommeil, eau, moments forts, un conseil ; bouton « ⏱ En 30 s » du bloc « Ta semaine » de l'accueil, ouverture seule le dimanche dès 17 h et le lundi une fois par semaine, ou `index.html?bilan=1`) ; `streaks.js` (séries : jours d'affilée avec un repas noté, semaines d'affilée avec une séance ; pastilles sous « Bonjour » ; paliers 3/7/14/30/60/100/200/365 jours et 2/4/8/12/26/52 semaines = XP `meal_streak_N` / `week_streak_N` + confettis) ; 6 succès en plus dans Progression et fête des succès nouvellement débloqués ; rappel « 📊 Bilan du dimanche » (19 h, `weekly` dans `notif_settings`, hors limite de 3 par jour) dans `send-reminders` et Réglages → Notifications. Pas de migration. 
- « Ta semaine en 30 secondes » (calories vs objectif, séances, poids, sommeil, eau, conseil), notification le dimanche soir (avec le chantier 1). Réutiliser le style de `monthly-report.html`.
- Séries (jours avec repas notés, semaines avec séances) et badges, célébration ; voir `xp_events` / `award_xp`.

## 5. Photos avant / après et partage de séance en image — EN LIGNE le 15 déc. (pas de migration)
- `progress.html` : comparer deux photos (`progress_photos`, bucket privé `progress-photos`) avec un curseur, écart de poids entre les dates.
- Image de fin de séance (canvas, style Calosport) à partager (Web Share API avec fichier, sinon téléchargement) ; pas de poids corporel par défaut.

## 6. Défis entre amis — EN LIGNE le 15 déc. (schema_v37 exécutée)
- Dans `social.html` : créer un défi (séances, jours notés, eau…), inviter des amis, classement, fin avec gagnant. Nouvelles tables + RLS stricte (seul le score est visible des amis), nettoyage dans `delete_user`, registre RGPD.

## 7. Liste de courses et plan de repas de la semaine — EN LIGNE le 15 déc. (schema_v38 exécutée : table `meal_plans`)
- Liste de courses depuis les recettes (`recettes-data.js` + « Mes recettes » en base), ingrédients additionnés, cases à cocher, partage.
- Plan de 7 jours ajusté aux objectifs (`profiles`, `nutrition-calc.js`), « changer ce repas », bouton liste de courses. Candidat Calosport+ plus tard.

## 8. Portions en unités — EN LIGNE le 15 déc. (schema_v39 exécutée)
- « 1 œuf (55 g) », « 1 tranche (35 g) », « 1 pot (125 g) »… dans l'ajout d'aliment (`calories.html`) ; colonnes d'unité sur `food_library` (migration, mise à jour des aliments communs), unité personnalisable pour ses aliments.

## 9. Mode hors ligne fiable à la salle — EN LIGNE le 15 déc. (pas de migration)
- Pages principales ouvrables sans réseau, file d'attente locale (IndexedDB) des écritures de séance et de repas, envoi automatique au retour du réseau sans doublon, bandeau « hors ligne », session expirée gérée, file vidée à la déconnexion. Changer `CACHE` dans `sw.js`.

## 10. Import depuis une autre appli — EN LIGNE le 15 déc. (pas de migration)
- Réglages → « Importer mes données » : CSV d'export d'une autre appli (repas, poids) et CSV générique, lus dans le navigateur uniquement, aperçu puis import sans doublons dans `meals` et `weight_logs`. Vérifier le format exact de l'export avant de coder.
- Fait : `import-data.js` + fenêtre `#import-overlay` de `settings.html`. Format vérifié (plusieurs sources concordantes) : `.zip` contenant `Nutrition-Summary-…csv` (`Date,Meal,[Time],Calories,Fat (g),…,Carbohydrates (g),…,Protein (g),…,Note`, une ligne = totaux d'un repas d'un jour, sans nom d'aliment → ligne « une autre appli · Déjeuner »), `Measurement-Summary-…csv` (`Date,Body Fat %,Weight`, unité kg/lb choisie dans l'aperçu), `Exercise-Summary` ignoré. CSV générique : `,` `;` ou tabulation, virgule décimale, dates AAAA-MM-JJ ou JJ/MM/AAAA. Doublons : même jour + repas + nom + kcal ; une seule pesée par jour (jour déjà pesé ignoré). Non vérifié sur un vrai export de Nathan (il faut un compte Premium).

## 11. Version anglaise — FAIT le 15 déc. (pas de migration)
- Fait : `i18n.js` + `i18n-en.js` (voir CLAUDE.md), choix de langue dans Réglages → Apparence et sur la page de connexion, connexion / accord / onboarding / menus / tuto / Réglages traduits, textes légaux en anglais « pour information » (`legal-texts-en.js`).
- Toutes les pages traduites : accueil, Objectifs, Social, puis (suite du 15 déc.) Nutrition, Sport (séance en cours, programmes, records, carte du corps, image à partager), Progression (succès, quêtes, image « Ma progression »), Calendrier, Bibliothèques, Recettes (+ Ma semaine, Courses), Bilan mensuel.
- Fait aussi le 15 déc. : contenu des 52 recettes (`recettes-data-en.js`), ingrédients de la liste de courses, notifications (`send-reminders`, `profiles.lang`, schema_v40), version anglaise facultative des recettes perso (schema_v36), noms des aliments / exercices communs (`names-en.js`, schema_v41). Vérification finale de `main` le 15 déc. au soir : hors ligne OK, tuto 252 contrôles OK, simulation FR + EN.
- Fait le 16 déc. : version anglaise de « Mes repas » (bouton ✏️ pour modifier le nom, nom anglais facultatif `recipes.name_en`) ; traduction des textes légaux relue (date anglaise corrigée, mention des rappels de compléments ajoutée dans les deux langues). Une relecture par un juriste reste conseillée avant les stores.

## Chantiers du 17 déc. 2026 (12 à 20)

Demandés par Nathan le 17 déc. (« fait chaque nouveau chantier dans une nouvelle session ») : mêmes règles qu'au-dessus, une session par chantier,
autorisation de mise en ligne sans redemander. Plusieurs sessions tournent en même temps : **avant de fusionner, `git fetch origin main` et
rebaser** (conflits fréquents sur `i18n-en.js`, `CLAUDE.md`, les `?v=`) ; reprendre un numéro `?v=` neuf après le rebase. Numéros de migration
**réservés** (n'en prendre aucun autre) : 12 → `schema_v42`, 13 → `schema_v43`, 14 → `schema_v44`, 20 → `schema_v45`. Chaque nouveau texte
affiché doit être traduit dans `i18n-en.js`. Mettre à jour ce fichier (titre « — EN LIGNE le … ») et « Fait récemment » de CLAUDE.md.

## 12. « Il te manque des protéines » (Nutrition + notification) — EN LIGNE le 17 déc. (pas de migration, `schema_v42` non utilisée ; send-reminders redéployée)
- Le soir (vers 19 h-20 h, réglable comme les autres rappels), si les protéines du jour sont nettement sous l'objectif : carte dans Nutrition
  et sur l'accueil « Il te manque X g de protéines » + 2-3 idées tirées des aliments que la personne mange souvent (`meals` des 30 derniers jours,
  riches en protéines) ou des aliments communs, avec ajout en un appui (rangé au bon repas).
- Notification `protein` dans `send-reminders` (texte générique SANS chiffre, voir registre RGPD), interrupteur dans Réglages → Notifications
  (`notif_settings.hours.protein`), compte dans la limite de 3 par jour en mode intelligent. Redéployer la fonction.

## 13. Repas récurrents — `schema_v43` — EN LIGNE le 17 déc. (schema_v43 exécutée)
- Fait : table `recurring_meals` (RLS), `recurring-meals.js` chargé par `calories.html` : section « 🔁 Repas habituels » sous « Mes repas » (+ Ajouter : choix parmi Mes repas, favoris, aliments notés aujourd'hui ; repas du jour ; jours, tous par défaut ; modifier / supprimer), bouton 🔁 sur chaque ligne de « Mes repas » ; proposition en pointillés dorés dans le bon repas les jours choisis (« ✓ Je l'ai mangé » = ajout au journal + `done_on`, « Pas aujourd'hui » = `skipped_on`, réaffiché le lendemain) ; table ajoutée à `QUEUE_TABLES` (marche hors ligne). Supprimer un repas enregistré supprime ses repas habituels.
- Marquer un repas enregistré (« Mes repas ») ou un aliment comme habituel pour certains jours / un moment de la journée (ex. petit-déj tous les
  jours). Il apparaît alors pré-proposé dans Nutrition à ce moment-là : « ✓ Je l'ai mangé » en un appui, « Pas aujourd'hui » pour le masquer.
  Jamais ajouté automatiquement sans appui.

## 14. Batch cooking / plats préparés — EN LIGNE le 17 déc. (schema_v44 exécutée : table `prepared_meals`)
- « J'ai préparé N portions » à partir d'une recette (page Recettes, Mes recettes) ou d'aliments : le plat garde ses macros par portion et un
  stock de portions ; dans Nutrition, « 🍱 Mes plats préparés » pour en manger une (le stock baisse), date de préparation et rappel doux après
  3-4 jours (conservation au frigo). Supprimer quand vide.

## 15. Semaine de décharge (Sport) — EN LIGNE le 17 déc. (pas de migration)
- Détecter 5-6 semaines de progression continue ou une stagnation sur plusieurs exercices (`computeProgression()` de `sport-history.js`) et
  proposer une semaine plus légère (≈ -40 % de volume, mêmes charges ou -10 %) : bandeau Accepter / Refuser (refus gardé comme
  `calosport-adaptive-refused-…`), propositions de séries ajustées pendant la semaine acceptée.

## 16. Chrono d'intervalles HIIT / EMOM / Tabata (Sport) — EN LIGNE le 17 déc. (pas de migration)
- Minuteur plein écran : effort / repos / tours (préréglages Tabata 20/10 × 8, EMOM, personnalisé), bips avec le son choisi dans Réglages → Séance
  (`calosport-rest-sound`), vibration, écran gardé allumé (Wake Lock), notification de fin si écran éteint (comme `restNotifyNow` de
  `sport-live.js`). Accessible depuis la séance en cours et depuis Sport. Peut enregistrer la durée en cardio.

## 17. Échauffement en un appui (Sport) — EN LIGNE le 17 déc. (pas de migration)
- Fait : bouton « + Ajouter l'échauffement » (`liveWarmupBtnHtml`, `addLiveWarmup`, `liveWarmupSteps`, `liveFirstHeavyIdx` dans `sport-live.js`), 1 min de repos après une série d'échauffement.
- Existe déjà : le calcul d'échauffement dans « 🏋️ Disques et échauffement » (`liveToolsHtml` de `sport-live.js`). À faire : bouton
  « + Ajouter l'échauffement » qui insère ces séries dans l'exercice en cours comme séries d'échauffement (exclues des records, de la
  progression, du volume et de l'image partagée, comme les échauffements actuels), pour le premier exercice lourd de la séance.

## 18. Bilan PDF à partager — EN LIGNE le 17 déc. (pas de migration)
- Depuis le Bilan mensuel (`monthly-report.html`) : « 📄 Télécharger en PDF » (impression du navigateur avec une feuille de style `@media print`
  propre, ou génération sur l'appareil sans service extérieur) : poids, calories et protéines moyennes, séances, records, sur la période choisie.
  Rien n'est envoyé à un serveur. Avertir que le document contient des données de santé.
- Fait : `bilan-pdf.js` (chargé par `monthly-report.html`) : fenêtre « 📄 Bilan PDF à partager » (période : mois affiché, 3, 6 ou 12 derniers
  mois ; avertissement données de santé), bilan mis en page dans `#pdf-report` (visible seulement à l'impression, classe `body.pdf-printing`,
  styles `.pdf-*` de `monthly-report.css`) puis `window.print()` → « Enregistrer au format PDF ». Records = meilleur 1RM estimé par exercice
  sur la période, « 🏆 Record » s'il bat tout ce qui précède. Textes traduits, registre RGPD (traitement n° 2) complété.

## 19. Prévision réaliste de l'objectif de poids — EN LIGNE le 17 déc. (pas de migration)
- Sur Objectifs et Progression : « À ce rythme, tu atteins X kg vers le … » à partir de la tendance réelle des pesées (moyenne lissée sur 2-4
  semaines) et, en complément, du bilan calories réelles vs dépense. Fourchette honnête, message adapté si la tendance va dans le mauvais sens ou
  s'il manque des pesées. Pas de prévision sous 18 ans ni si IMC < 18,5 avec objectif de perte (même règles que le calcul des objectifs).

## 20. Séance à deux en direct (Social + Sport) — EN LIGNE le 17 déc. (`schema_v45` exécutée ; textes légaux validés par Nathan)
- Fait (17 déc.) : `duo.js` (bouton « 👥 Séance à deux » dans la séance en cours, invitation d'un ami accepté, bandeau d'invitation reçue sur la page Sport, séries de l'ami relues toutes les 5 s, fin pour les deux en quittant / terminant sa séance), tables `duo_sessions` / `duo_sets` + fonctions `duo_*` (invitation 15 min, séance à deux 3 h, séries partagées effacées à la fin), textes légaux FR/EN et registre préparés (`LEGAL_UPDATED` = 17 déc.), test `node tests/simulation/duo-check.js` (52 contrôles).
- Inviter un ami accepté à une séance commune : chacun voit en direct les séries validées de l'autre (Supabase Realtime ou relecture régulière),
  accès limité aux deux participants et à la durée de la séance (RLS), fin automatique. Données personnelles : compléter la politique de
  confidentialité, les CGU (en français ET `legal-texts-en.js`, dates `LEGAL_UPDATED` / `LEGAL_EN_FOR` / `LEGAL_EN_DATE`) et le registre RGPD :
  **textes légaux = demander l'accord de Nathan avant de les mettre en ligne.**

## Chantiers du 17 déc. 2026, 2e série (21 à 29)

Mêmes règles que la série 12-20 (une session par chantier, mise en ligne sans redemander, `git fetch origin main` + rebase avant de fusionner,
nouveau `?v=` après le rebase, traductions dans `i18n-en.js`, ce fichier et CLAUDE.md mis à jour). Migrations **réservées** : 22 → `schema_v46`,
23 → `schema_v47`, 24 → `schema_v48`, 25 → `schema_v49`, 26 → `schema_v50`, 28 → `schema_v51`, 29 → `schema_v52` (21 et 27 : pas de
migration). **Textes légaux (26 et 28 = nouvelles données de santé, 29 = partage) : accord de Nathan obligatoire avant mise en ligne.**

## 21. Ajout rapide (Nutrition) — EN LIGNE le 17 déc. (pas de migration)
- Dans l'ajout d'aliment : « ⚡ Ajout rapide » = nom facultatif + kcal (obligatoire) + protéines / glucides / lipides facultatifs, rangé au repas
  choisi, ligne `meals` sans `food_library_id` ni poids (vérifier que les écrans qui affichent des grammes le gèrent). Marche hors ligne.

## 22. Fast-food et restaurants (aliments communs) — `schema_v46`
- Ajouter les plats principaux des grandes chaînes en France (McDonald's, Burger King, KFC, Subway, Quick, O'Tacos, Domino's, Master Poulet si
  dispo…) comme aliments communs, unité « 1 portion / 1 menu » (`unit_label` / `unit_g`) et `name_en`, + `names-en.js`.
  **Uniquement des valeurs publiées par les enseignes (pages nutrition officielles) ou Open Food Facts : ne jamais inventer.** Si une source est
  inaccessible depuis la session, ne pas ajouter la chaîne et le dire dans le résumé. Noter la source de chaque chaîne dans la migration.
- **Fait le 17 déc.** (`schema_v46` exécutée) : 39 plats ajoutés, nom « Plat (Enseigne) », unité burger / boîte / portion / pot…
  Burger King : 23 plats depuis la carte officielle burgerking.fr ; McDonald's (9) et KFC (7) : fiches Open Food Facts (mcdonalds.fr et
  kfc.fr refusent les accès automatiques). **Pas ajoutés** : Quick (valeurs seulement dans un PDF sur assets.quick.fr, site non autorisé),
  Subway (redirige vers subwayfrance.fr, non autorisé), Domino's (valeurs non affichées sans choisir un magasin), O'Tacos (site refusé,
  rien sur Open Food Facts), Master Poulet (aucune source). Pour les ajouter : autoriser ces sites dans le réseau de l'environnement.

## 23. Calories selon le jour (séance / repos) — `schema_v47` — EN LIGNE le 17 déc. (schema_v47 exécutée)
- Fait : `profiles.calorie_cycling` (coupé par défaut), carte « Calories selon le jour » dans Objectifs (+ aperçu séance / repos),
  calcul dans `day-goal.js` (`dayGoalFor`, `loadDayGoal`, `trainingDaySet`, `calorieCyclingPct`). Plan de la semaine (Recettes) et
  courbe de Progression gardent l'objectif moyen.
- Option dans Objectifs : objectif plus haut les jours de séance (`workouts` du jour) et plus bas les jours de repos, même moyenne sur la semaine
  (ex. +10 % / -7 % selon le nombre de séances prévues) ; surtout glucides qui bougent, protéines fixes. Affichage partout où l'objectif du jour
  est utilisé (accueil, Nutrition, budget de la semaine, suggestions, bilans). Désactivée par défaut.

## 24. Allergies et régimes (Recettes, plan de la semaine) — `schema_v48` — EN LIGNE le 17 déc. (schema_v48 exécutée, textes légaux mis à jour avec l'accord de Nathan)
- Préférences dans Réglages (sans gluten, sans lactose, sans porc, sans fruits à coque, sans œuf, sans poisson / fruits de mer, végétarien
  existant) ; recettes et plan de la semaine filtrés (tags par ingrédient de `recettes-data.js` / `NUTRI`), mention « contient » sur chaque recette.
  Avertir qu'il s'agit d'une aide et pas d'une garantie (allergies graves : vérifier les étiquettes). Allergies = donnée de santé : registre RGPD
  + textes légaux → accord de Nathan.

## 25. Générateur de programme (Sport) — EN LIGNE le 17 déc. (pas de migration, `schema_v49` non utilisée)
- 4 questions (objectif force / muscle / perte de poids / remise en forme, jours par semaine 2-6, matériel salle / haltères / poids du corps,
  niveau) → programme de plusieurs semaines (split adapté, exercices de `exercise_library`, séries / reps), ajouté comme les programmes
  préconstruits de `sport-programs.js` (séances planifiées dans le calendrier). Progression automatique existante réutilisée.
- Fait : `program-generator.js` (styles `.pg-*` dans `sport.css`), bouton « ✨ Créer mon programme » sur Sport et en tête des programmes.
  Répartition selon les jours (full body, PPL, haut / bas, + cardio pour perte de poids / remise en forme), exercices selon le matériel
  (salle, haltères, poids du corps), séries / reps / repos selon objectif et niveau. « Utiliser » = formulaire pré-rempli ; « Planifier »
  = séances `workouts` non terminées sur 4 / 6 / 8 semaines aux jours et à l'heure choisis (dernière semaine en décharge si ≥ 6 semaines),
  charges vides (proposées par la progression automatique). Réponses gardées en `localStorage` `calosport-gen-program-<id>`.
  Test : `node tests/simulation/program-check.js` (87 contrôles).

## 26. Forme du jour avant la séance (Sport) — `schema_v50` — EN LIGNE le 17 déc. (`schema_v50` exécutée ; textes légaux validés par Nathan le 17 déc.)
- Au lancement d'une séance : 3 curseurs rapides (sommeil, énergie, courbatures), facultatif (« Passer »). Si forme basse : proposer d'alléger
  (-1 série ou -10 % de charge). Historique visible dans Progression. Donnée de santé : RLS, registre RGPD, export / suppression du compte,
  textes légaux → accord de Nathan.
- Fait : `readiness.js` (chargé par `sport.html` et `progress.html`) ; fenêtre « Ta forme du jour » au lancement d'une séance pas encore commencée
  (`launchLiveSession` → `readinessAsk`), une seule fois par séance (`calosport-readiness-skip-<workoutId>`) ; forme basse (score sommeil + énergie
  + (6 - courbatures) ≤ 7, ou énergie à 1) hors semaine de décharge → « 1 série de moins par exercice » / « Charges -10 % » / « Garder ma séance »
  (`readinessApply`) ; séance allégée ignorée par la progression automatique (`readinessLightIds`) ; table `readiness_logs` (RLS, `QUEUE_TABLES`
  du mode hors ligne, export Réglages) ; carte « Forme avant la séance » dans Progression ; test `node tests/simulation/readiness-check.js`.

## 27. Coach vocal pendant la séance (Sport) — EN LIGNE le 17 déc. (pas de migration)
- Fait : `voice-coach.js` (chargé par `sport.html` et `settings.html`), interrupteur « 🗣️ Coach vocal » + « ▶️ Écouter un exemple » dans Réglages → Séance (clé `calosport-voice-coach`), appels depuis `sport-live.js` (`voiceUnlock`, `voiceRestTick`, `voiceAnnounce`) ; nom de l'exercice à sa 1re série ou quand il change, rien de dit écran éteint ; test `node tests/simulation/voice-check.js`.
- Option (Réglages → Séance, coupée par défaut) : la voix du téléphone (`speechSynthesis`, rien d'envoyé) annonce l'exercice et la série
  (« Série 3, 80 kilos, 8 répétitions »), « 10 secondes » et « C'est reparti » en fin de repos ; français / anglais selon la langue de l'appli.

## 28. Douleurs et blessures (Sport) — `schema_v51` — EN LIGNE le 18 déc. (`schema_v51` exécutée ; textes légaux validés par Nathan le 18 déc.) — FAIT le 17 déc. sur la branche `chantier-28-douleurs` (`schema_v51` exécutée), **en attente de l'accord de Nathan sur les textes légaux** avant fusion
- Signaler une zone douloureuse (carte du corps existante `body-map.js`) avec une date de fin ; pendant ce temps, avertir sur les exercices qui
  sollicitent cette zone et proposer un remplacement (« 🔄 Remplacer » existant). Pas de conseil médical (renvoyer vers un professionnel si
  douleur forte ou qui dure). Donnée de santé : RLS, registre, export / suppression, textes légaux → accord de Nathan.

## 29. Partager une séance ou un programme avec un ami (Social) — EN LIGNE le 18 déc. (`schema_v52` exécutée, textes légaux validés par Nathan)
- Depuis une séance ou un programme : « Envoyer à un ami » (amis acceptés) ; l'ami la voit dans Social et la copie dans son Sport en un appui
  (exercices, séries, reps, charges optionnelles). Rien d'autre n'est partagé. RLS + fonctions RPC comme les défis ; compléter politique de
  confidentialité / CGU (FR + EN) → accord de Nathan.
- **Fait le 17-18 déc., mis en ligne le 18 déc. après l'accord de Nathan sur les textes légaux (politique de confidentialité + CGU FR/EN au 18 déc.)** : `schema_v52` exécutée (table
  `shared_workouts`, RLS lecture expéditeur / destinataire, RPC `share_workout` (amis acceptés, contenu nettoyé par `shared_clean_payload`,
  100 envois / jour), `get_shared_workouts` (efface au-delà de 60 jours), `mark_shared_workout_copied`, `delete_shared_workout`, envois
  effacés au retrait de l'amitié). `shared-workouts.js` (sport + social) : « 👥 Envoyer à un ami » dans le détail d'une séance et dans un
  programme préconstruit (case « Inclure mes charges », décochée par défaut) ; Social → Flux → « 📥 Reçu de tes amis » : voir, « Copier dans
  mon Sport » (séance pour aujourd'hui ; programme : une séance un jour sur deux), Supprimer. Test `node tests/simulation/share-check.js`.

## Chantiers en attente (30 à 44), demandés par Nathan le 17 déc. 2026

À lancer **après la série 12-29** (une session par chantier, mêmes règles ; deux ou trois sessions à la fois pour ne pas atteindre la limite
d'utilisation). **Priorité : 32 (à mettre en ligne avant le 31 déc.)**, puis 30 dès que Brevo est branché. Numéros de migration à réserver
au lancement (prochain libre après `schema_v52`, vérifier `list_migrations`). Nouvelle donnée de santé ou partage entre utilisateurs →
textes légaux → accord de Nathan.

- **30. Mot de passe oublié** — page de connexion : « Mot de passe oublié ? » (`resetPasswordForEmail`, retour sur une page « nouveau mot de
  passe » avec les règles de `passwordProblem`), modèle de mail « Reset password » aux couleurs de Calosport (comme
  `docs/emails/confirmation-inscription.html`). **Fait le 24 déc., sur la branche
  `claude/chantier-30-mot-de-passe`, pas encore en ligne** : `mot-de-passe.html`, `email-link.js`, modèle `docs/emails/mot-de-passe-oublie.html`
  (à coller par Nathan dans Supabase), proposition `docs/emails/confirmation-inscription-v2.html` ; pas de migration ; test
  `node tests/simulation/mot-de-passe-check.js`.
- **31. Protection contre les robots** — captcha invisible à l'inscription / connexion / mot de passe oublié (Cloudflare Turnstile, gratuit,
  géré par Supabase Auth → Attack Protection). **Nathan doit créer le site Turnstile (clé de site publique + clé secrète à coller lui-même dans
  Supabase, jamais dans le chat).** Mentionner Cloudflare dans la politique de confidentialité → accord de Nathan.
- **32. « Ton année 2026 » (récap de fin d'année)** — **EN LIGNE le 18 déc. (pas de migration)** : `year-recap.js` (accueil, bouton sous « Bonjour » du 20 déc. au 15 janv., sauf comptes de moins de 14 jours ; `index.html?annee=1` l'ouvre à tout moment) ; écrans séances / heures / semaines d'affilée, kilos soulevés (hors échauffement) + charge la plus lourde, records battus + plus gros progrès, aliment le plus noté (« Ajout rapide » ignoré), plus longue série de jours avec repas, mois le plus actif ; image 1080 × 1350 sans poids corporel ; FR / EN ; test `node tests/simulation/year-check.js`. Demande d'origine : écrans à faire défiler : séances, kilos soulevés au total, records, aliment le plus noté,
  plus longue série de jours, mois le plus actif ; image à partager (comme `share-card.js`, sans poids corporel) ; visible du 20 déc. au 15 janv.
  depuis l'accueil. Calculé sur l'appareil. **Avant le 31 décembre.**
- **33. Ma salle (matériel disponible)** — Réglages → Séance : poids de barre, disques disponibles, pas des haltères, pas des machines ;
  charges proposées (progression, échauffement, décharge, générateur) arrondies au plus proche possible.
  **EN LIGNE le 18 déc. (pas de migration, `schema_v54` non utilisée)** : `gym-gear.js` (chargé par `sport.html` avant
  `sport-planning.js` et par `settings.html`) ; Réglages → Séance → « 🏋️ Ma salle » (`settings.html#gym`, bloc repliable) : barre
  (5 à 20 kg), disques disponibles (25 à 0,5 kg, en paires illimitées), écart entre deux haltères (1 / 2 / 2,5 / 5 kg) et entre deux
  charges des machines (1 à 10 kg) ; gardé sur l'appareil (`localStorage` `calosport-gym`), « Ne plus arrondir » l'efface. Sans réglage
  (ou poids en livres) : rien ne change. Type de matériel d'un exercice par `gymKind()` (colonne `exercise_library.equipment`, sinon le
  nom, sinon mouvements classiques à la barre ; poids du corps, kettlebell, cardio : pas d'arrondi). `gymRound(kg, nom, mode, réf)` :
  progression « up » = charge possible la plus proche au-dessus de l'ancienne (`computeProgression(…, name)`), « down » (-10 % après
  2 échecs) et décharge (`deloadProposal(…, name)`) = la plus proche en dessous ; échauffement (`warmupLoad` dans `sport-live.js`) au
  plus proche, jamais sous la barre ; « Disques et échauffement » utilise la barre et les disques réglés. Le générateur de programme ne
  propose pas de charge (rien à arrondir). Test `node tests/simulation/gym-check.js` (serveur port 8765, 29 contrôles FR / EN).
- **34. Défis du mois communs à tous** — un défi par mois pour tous les utilisateurs (ex. 20 séances, 1 000 pompes), progression personnelle,
  badge à la fin ; aucune donnée d'un autre utilisateur visible (au plus un nombre de participants).
  **EN LIGNE le 18 déc. (`schema_v56` exécutée, pas de nouvelle table, pas de texte légal touché)** : `monthly-challenge.js` (Social → Défis :
  carte en haut de l'onglet ; accueil : ligne courte `#mc-home` sous « Bonjour », proposée les 10 premiers jours du mois si pas inscrit).
  12 défis fixes (`MONTHLY_CHALLENGES`, un par mois : séances, pompes, squats, jours avec repas, litres d'eau, minutes de cardio).
  Progression calculée sur l'appareil à partir des propres données (séances terminées, séries validées hors échauffement, repas, eau).
  « Je participe » = `award_xp('monthly_join', 'AAAA-MM', 0)` ; badge = `award_xp('monthly_done', 'AAAA-MM', 150)` dès l'objectif atteint
  (mois précédent vérifié au chargement) ; « Tes badges du mois ». Serveur : seulement `get_monthly_challenge_count(p_month)` (nombre de
  participants, affiché à partir de 5, sinon « Sois parmi les premiers »). Test `node tests/simulation/monthly-check.js`.
- **35. Liste de courses partagée** — partager la liste de courses (`meal_plans.shopping`) avec un ami accepté ; chacun coche. RLS / RPC ;
  textes légaux → accord de Nathan.
  **EN LIGNE le 21 déc. (`schema_v71` exécutée, textes légaux FR/EN + registre validés par Nathan)** :
  `shopping-share.js` (onglet Courses, invitation → Rejoindre / Refuser, même liste pour tous, relecture 20 s, Quitter / Arrêter le partage,
  liste perso du membre intacte, hors ligne), `schema_v71` (tables `shopping_shares` / `shopping_share_members`, RPC, déclencheur sur `friendships`),
  textes légaux FR/EN + registre complétés ; test `node tests/simulation/shopshare-check.js`.
- **36. Mode pause / vacances** — dates de pause : rappels coupés, séries de jours (`streaks.js`) protégées, ajustement d'objectif suspendu.
  **EN LIGNE le 18 déc. (`schema_v55` exécutée, `send-reminders` redéployée)** : `pause.js` (chargé par accueil, Progression, Objectifs,
  Réglages) ; Réglages → « ⏸️ Mode pause / vacances » (`settings.html#pause`, du / au, 60 jours max, pas dans le passé, une pause en cours
  ou prévue à la fois : Reprendre maintenant / Changer la date de fin / Annuler) ; périodes dans `profiles.pause_periods` (jsonb, ≤ 20,
  pauses passées gardées pour protéger les séries) + copie `calosport-pause-<id>` ; `send-reminders` n'envoie rien les jours de pause
  (compléments compris) ; séries : jour / semaine (≥ 4 jours en pause) sans activité sautés sans casser la série (`streakRun(…, isPaused)`) ;
  accueil : bandeau « Mode pause jusqu'au … » + bouton Reprendre, rappels de l'accueil masqués ; `goal-auto.js` : statut `paused`
  (pas d'analyse ni de recalcul à la pesée pendant la pause, jours de pause ignorés ensuite). Test `node tests/simulation/pause-check.js`.
  **Option ajoutée le 18 déc. (demande de Nathan)** : case « 💊 Garder les rappels de compléments pendant la pause » (décochée par défaut :
  une pause reste « aucun rappel » sauf choix contraire), enregistrée dans la période elle-même (`supp: true`, pas de migration) ;
  modifiable pendant une pause en cours ou prévue (`pauseSetSupp`), gardée en changeant la date de fin ; `send-reminders` (version 8)
  continue `runSupplements` pour ces profils, les autres rappels restent coupés ; bandeau « rappels coupés (sauf compléments) ».
- **37. Réglages des machines** — note de réglage par exercice (« siège cran 4 »), affichée dans la séance en cours à chaque fois.
  **EN LIGNE le 18 déc. (`schema_v57` exécutée)** : `machine-notes.js` (chargé par `sport.html` après `pain.js`) ; séance en cours : sous le
  nom de l'exercice, encadré « 🔧 Réglage … ✏️ » ou bouton « 🔧 Noter le réglage de la machine » (fenêtre `appPrompt`, 80 caractères max,
  vide = effacé) ; une note par exercice (nom normalisé `normalizeExoName`), partagée par toutes les séances ; table `machine_notes`
  (RLS propriétaire, cascade à la suppression du compte, pas d'unicité en base : la plus récente gagne, doublons effacés au chargement),
  copie `localStorage` `calosport-machine-notes-<id>`, `QUEUE_TABLES` (hors ligne), export JSON. Donnée d'entraînement, pas de santé :
  textes légaux inchangés (couverts par « exercices »), registre RGPD complété. Test `node tests/simulation/machine-check.js`.
- **38. Objectifs de force** — objectif « X kg à tel exercice d'ici telle date », barre de progression sur le 1RM estimé, date prévue.
  **EN LIGNE le 18 déc. (`schema_v59` exécutée)** : `strength-goals.js` (chargé par `sport.html` après `machine-notes.js`, appelé par
  `loadSport`) ; page Sport : carte « 🎯 Objectifs de force » sous « Mes records » (`#strength-goals-card`), 5 objectifs en cours max,
  « + Ajouter un objectif » (fenêtre `#strength-goal-overlay` : exercice parmi ceux déjà faits avec charges et sans objectif en cours,
  1RM visé proposé à +10 %, date par défaut dans 8 semaines, entre demain et 2 ans ; aide « Il faudrait +X % par semaine » réaliste /
  ambitieux au-delà de 1,5 %) ; barre de progression du 1RM estimé de départ (`start_e1rm`) au 1RM visé, 1RM estimé actuel = meilleur
  de toutes les séances (Brzycki, hors échauffement) ; date prévue = droite de régression sur le meilleur 1RM estimé de chaque séance des
  10 dernières semaines (≥ 3 séances sur ≥ 14 jours), messages dans les temps / en retard de N semaines / ne monte plus / plus de 2 ans ;
  objectif atteint → `achieved_at` + message de félicitations une fois ; ✏️ (charge et date) et 🗑. Table `strength_goals` (RLS
  propriétaire, cascade), copie `localStorage` `calosport-strength-goals-<id>`, `QUEUE_TABLES` (hors ligne), export JSON. Donnée
  d'entraînement : textes légaux inchangés, registre RGPD complété. Test `node tests/simulation/strength-check.js`.
- **39. Calendrier de régularité** — grille de l'année (type GitHub) colorée selon l'activité du jour (séance, repas notés, pesée), dans Progression.
  **EN LIGNE le 18 déc. (pas de migration)** : `consistency-calendar.js` (chargé par `progress.html`, carte `#reg-card` sous la grille
  des séances) ; 53 semaines glissantes (lundi en haut), case = nombre d'habitudes du jour (séance terminée, au moins un repas noté,
  pesée : 0 à 3, 4 teintes), jours de pause (`pause.js`) hachurés, aujourd'hui encadré ; toucher un jour → détail ✓ / — ; chiffres :
  jours actifs, % des jours, jours parfaits (3/3), meilleure série et série en cours (pause = ne casse pas la série). Lecture seule de
  `workouts` / `meals` / `weight_logs` par pages de 1 000 lignes ; rien d'enregistré, textes légaux inchangés. Test `node tests/simulation/reg-check.js`.
- **40. Score protéines des aliments** — protéines pour 100 kcal affichées sur chaque aliment (recherche, bibliothèque, scan), avec 1 à 3 étoiles.
  **EN LIGNE le 18 déc. (pas de migration, rien d'enregistré, pas de texte légal touché)** : `protein-score.js` (chargé par
  `calories.html` et `library.html`) : `proteinScore(kcal, prot)` = g de protéines pour 100 kcal + étoiles (★★★ ≥ 10, ★★ ≥ 6, ★ ≥ 3,
  aucune en dessous ; pas de score sous 10 kcal / 100 g) ; `proteinScoreHtml()` = pastille « ★★★ 21 g prot. / 100 kcal » (titre « Très
  riche en protéines »…). Affichée dans la recherche de Nutrition (sous le nom), sur l'aliment choisi, en direct dans « nouvel aliment »
  (saisie et après un scan Open Food Facts, `updateCfPscore`) et dans Bibliothèque → Aliments. Toujours pour 100 kcal (même en kJ).
  Anglais : « g protein / 100 kcal », point décimal. Test `node tests/simulation/protein-check.js` (serveur port 8765, 44 contrôles FR / EN, 390 et 320 px).
- **41. Stock de compléments** — taille du pot et dose dans Compléments ; stock qui baisse à chaque prise cochée ; alerte 7 jours avant la fin.
  **EN LIGNE le 18 déc. (`schema_v62` exécutée, `send-reminders` déployée avec la version fusionnée du chantier 46, textes légaux inchangés)** : `supp-stock.js` (chargé par
  `calories.html`) ; fenêtre Ajouter / Modifier un complément : case « 📦 Suivre mon stock (facultatif) » → taille du pot, unité
  (g / gélules / ml / doses), par prise, « Il me reste » (vide = pot plein). Colonnes `user_supplements.stock_pot`, `stock_qty`, `stock_dose`,
  `stock_unit`, `stock_since` (null = non suivi). Le reste n'est jamais enregistré : `stock_qty − stock_dose × prises cochées depuis
  stock_since` (décocher remet la dose) ; jours = reste ÷ (dose × nombre d'horaires). Chaque enregistrement du formulaire repart de
  « Il me reste » maintenant (changer la dose ne réécrit pas le passé). « Mes compléments » : ligne « 📦 Reste 30 g · ≈ 6 jours » ;
  ≤ 7 jours : bandeau « 📦 Bientôt plus de stock » en haut de l'onglet + point sur l'onglet + bouton « 🔄 J'ai racheté un pot »
  (`stock_qty = reste + taille du pot`, `stock_since = maintenant`). `send-reminders` (`runSuppStock`, déploiement fait par la session du chantier 46) à 10 h (Paris), même
  interrupteur « 💊 Compléments » et même règle de pause (option `supp`), une notification par pot (code `stock:<id>` dans
  `reminder_sends`, gardé 7 jours → au plus une par semaine), hors limite de 3 par jour. Pas hors ligne (comme les compléments).
  Test `node tests/simulation/stock-check.js` (serveur port 8765, 33 contrôles FR / EN).
- **42. Partager une recette perso avec un ami** — même principe que le chantier 29 (envoyer, l'ami copie dans ses recettes) ; textes légaux.
  **EN LIGNE le 19 déc. (`schema_v63` exécutée, textes légaux validés par Nathan, politique de confidentialité + CGU FR/EN au 19 déc.)** :
  `shared-recipes.js` (chargé par `recettes.html` et `social.html`) ; fiche d'une de « Mes recettes » → « 👥 Envoyer à un ami » (amis
  acceptés) ; envoyés : nom (+ anglais), type, parts, temps, étapes (+ anglais), ingrédients (nom, poids, kcal, macros ; lien vers
  l'aliment gardé seulement s'il est commun). Reçu : « 📥 Recettes reçues de tes amis » dans Social → Flux et en haut de la page Recettes
  (seulement les non copiées), « 📥 Copier dans mes recettes » (nouvelle ligne `recipes` kind 'recette' + `recipe_items`, puis ouverte),
  Supprimer ; `recettes.html?cat=mine`. Table `shared_recipes` (RLS lecture expéditeur / destinataire, aucune écriture directe), RPC
  `share_recipe` (nettoyage `shared_clean_recipe`, 100 envois / jour), `get_shared_recipes` (efface au-delà de 60 jours),
  `mark_shared_recipe_copied`, `delete_shared_recipe` ; envois effacés au retrait de l'amitié et à la suppression du compte. Registre
  RGPD à jour. Correctif au passage (poussé sur main) : « Mes recettes » ne s'affichaient plus (variable `nameEn` qui masquait la
  fonction). Test `node tests/simulation/share-recipe-check.js` (102 contrôles).
- **43. Masse grasse estimée** — EN LIGNE le 19 déc. (pas de migration : `measure_type` est un texte libre, `schema_v64` non utilisée ;
  textes légaux inchangés : le tour de cou est une mensuration, déjà couverte ; registre RGPD complété). Progression : mesure « Cou »
  (`neck`) ajoutée aux mesures corporelles ; carte « Masse grasse estimée » (`body-fat.js`, `#bf-card`) : formule de la marine
  américaine en cm (homme : taille − cou ; femme : taille + hanches − cou ; taille du profil), une estimation par jour de mesure du
  tour de taille, cou / hanches pris à 60 jours près ; « ≈ X % », fourchette ±4 points, écart depuis la première, courbe ;
  avertissement « pas une mesure exacte ni un diagnostic » + conseils de mesure ; rien avant 18 ans ; sans sexe / taille, mesure
  manquante ou incohérente (résultat hors 3-60 %) : message. Rien d'enregistré. FR/EN. Test `node tests/simulation/bf-check.js`.
- **44. Rappel photo du mois** — EN LIGNE le 18 déc. (pas de migration, `schema_v65` non utilisée, textes légaux inchangés). Rappel `photo`
  de `send-reminders` : le premier dimanche du mois (jours 1-7), 11 h en mode intelligent ou l'heure choisie, seulement si aucune
  photo de progression depuis 25 jours (`progress_photos.taken_at` / `created_at`, dates seulement ; en intelligent : seulement si
  la personne a déjà pris une photo) ; texte générique FR / EN (« 📸 Ta photo du mois »), ouvre `progress.html?photo=1#photos`
  (la page descend à la carte `#photos`) ; compte dans la limite de 3 par jour ; rien pendant une pause ; pour tous les modes
  d'usage (chantier 46). Réglages → Notifications : ligne « 📸 Photo du mois » (`notif_settings.hours.photo`, défaut 11).
  Tests `node tests/simulation/photo-reminder-check.js` (vrai code du serveur avec un faux Supabase, 18 contrôles) et
  `photo-ui-check.js` (serveur port 8765, Réglages + Progression, FR / EN).

## Chantiers demandés par Nathan le 18 déc. 2026 au soir (45 et 46)

- **45. Merci à l'inscription** — EN LIGNE le 18 déc. (`merci.js`, pas de migration, `schema_v66` non utilisée ; test `node tests/simulation/merci-check.js`). Remercier la personne quand elle crée son compte : écran « Merci d'avoir rejoint Calosport » (fin de
  l'onboarding, avant le tuto, une seule fois par compte, FR / EN), et une phrase de remerciement dans le modèle de mail
  `docs/emails/confirmation-inscription.html` (Nathan le colle lui-même dans Supabase / Brevo). `schema_v66` réservée (normalement inutile).
- **46. Choix de l'usage : compteur de calories, carnet de sport ou les deux** — **EN LIGNE le 18 déc.** (`schema_v67` exécutée,
  `app-mode.js`, `send-reminders` déployée par le chantier 44 (version complète 41 + 46 + 44), test `node tests/simulation/usage-check.js`). Question à l'onboarding (défaut « Les deux ») et réglage
  modifiable dans Réglages ; selon le choix, les menus, l'accueil, le tuto et les rappels ne montrent que la partie utilisée (rien n'est
  supprimé, les pages restent accessibles) ; comptes existants = « Les deux ». `schema_v67` réservée (`profiles.app_mode`).
- **47. Plus de sonneries de fin de repos** — EN LIGNE le 18 déc. : `rest-sounds.js` (liste unique `REST_SOUNDS` de 11 sons : Bip, Double bip, Ding doux, Cloche, Carillon, Xylophone, Gong, Sifflet, Arcade, Alarme, Muet ; fabriqués avec Web Audio ; menu rempli depuis cette liste + « ▶ Écouter » dans Réglages → Séance ; même son pour le chrono d'intervalles ; test `node tests/simulation/sons-check.js`). Demande d'origine : aujourd'hui 3 choix (Bip, Cloche, Muet, `REST_SOUNDS` dans `sport-live.js`, Réglages → Séance) :
  en ajouter plusieurs (sons fabriqués sur l'appareil, pas de fichier à télécharger), bouton pour écouter avant de choisir ; aussi pour le
  chrono d'intervalles. Pas de migration (`localStorage` `calosport-rest-sound`).
- **48. Boissons et alcool** — EN LIGNE le 19 déc. : `drinks.js` (chargé par `calories.html`), carte « 🥤 Boissons » dans Nutrition → Suivi
  (classe `only-nut`) : 13 boissons (`DRINKS` : bière, bière sans alcool, vins rouge / blanc / rosé, champagne, cidre, cocktail, spiritueux,
  soda, soda zéro, jus de fruits, boisson énergisante ; valeurs moyennes pour 100 ml) et 2-3 tailles chacune (`DRINK_SIZES`) ; un appui
  ajoute une ligne `meals` au repas de l'heure (calories + glucides, `weight_g` = ml, sans `food_library_id`), hors ligne comme l'Ajout rapide ;
  nom enregistré en français « Bière (pinte 50 cl) », reconnu par `DRINK_BY_NAME` (bilan) et traduit à l'affichage (`drinkDisplayName`,
  appelé par `mealDisplayName`) ; bilan de la semaine (lundi → aujourd'hui) : nombre de boissons, calories bues, verres d'alcool, calculé
  sur l'appareil. Pas de migration ni de nouvelle table. Textes légaux inchangés : les boissons alcoolisées étaient déjà des aliments
  communs notés dans `meals`, aucune nouvelle donnée. Test `node tests/simulation/drinks-check.js`. Demande d'origine : boutons rapides dans Nutrition (bière, vin, cocktail,
  soda, jus…, taille du verre) qui ajoutent les calories au repas de l'heure ; petit bilan de la semaine (calories bues, nombre de verres
  d'alcool) ; ton neutre, sans jugement, pas de conseil médical. Vérifier si une nouvelle donnée de santé (alcool) touche les textes légaux
  → si oui, texte exact à faire valider par Nathan avant la mise en ligne.
- **49. « Qu'est-ce que je cuisine avec ce que j'ai ? »** — EN LIGNE le 19 déc. (`frigo.js`, onglet « 🧊 Mon frigo » de la page Recettes, `recettes.html?tab=frigo` ; 72 ingrédients des recettes Calosport rangés par rayon, recherche FR/EN, huile et eau comptées comme présentes ; recettes Calosport ayant au moins un ingrédient coché, classées par nombre de manquants (24 au plus), « ✓ Tu as tout » / « Il te manque : … », « 🛒 Ajouter à ma liste » n'ajoute que les manquants ; filtre allergies / régimes et « Tout afficher » respectés ; cases gardées en `localStorage` `calosport-frigo-<id>`, rien d'envoyé ; pas de migration, `schema_v69` non utilisée ; test `node tests/simulation/frigo-check.js`). Demande d'origine (18 déc.) : page Recettes : on coche les ingrédients qu'on a (liste tirée
  des clés NUTRI de `recettes-data.js`, recherche, ingrédients de base sel / poivre / huile / épices considérés comme présents) → recettes
  classées par nombre d'ingrédients manquants (« Il te manque : … », bouton « 🛒 Ajouter à ma liste ») ; filtres allergies / régimes respectés ;
  choix gardé sur l'appareil (`localStorage`) ; FR / EN. Pas de migration.
- **50. Souvenirs « Il y a un an »** (demandé le 18 déc. ; **EN LIGNE le 19 déc.** : `souvenir.js`, carte `#souvenir-home` sous « Bonjour », rien pour un compte de moins d'un an, en pause ou vide ; 6 mois seulement si rien d'il y a un an ; charge et poids montrés seulement en progrès ; `index.html?souvenir=1` pour tester ; test `node tests/simulation/souvenir-check.js`) — carte sur l'accueil quand il y a des données d'il y a environ un an (± 3 jours,
  sinon 6 mois) : charge d'alors vs aujourd'hui sur un exercice phare, nombre de séances depuis, poids d'alors seulement si la personne a
  un objectif de poids (ton positif, jamais culpabilisant) ; ✕ pour masquer, au plus une fois par semaine ; calculé sur l'appareil, rien
  d'enregistré, pas de migration ; respecter le mode d'usage du chantier 46 (calories / sport / les deux).

## Chantiers 51 à 84 (détail dans « Organisation du code » de CLAUDE.md)

- **EN LIGNE jusqu'au 23 déc.** : 51 à 63, 65 à 70, 74, 76, 80, 83.
- **EN LIGNE le 24 déc.** (textes légaux et registre validés par Nathan) : 64 pas (`schema_v79`), 71 signaler un aliment (`schema_v77`),
  72 humeur du jour (`schema_v84`), 73 suivi du cycle (sur l'appareil), 75 lettre à moi-même (`schema_v80`), 77 encourager (`schema_v81`,
  `send-reminders` version 12), 78 défi d'équipe (`schema_v82`), 79 ce que mes amis voient (`schema_v83`), 82 taille du texte et contrastes,
  84 goûter (`schema_v76`). Tests de forme (60) : table `schema_v78` créée le même jour.
- **24 déc.** : Brevo branché par Nathan (SMTP dans Supabase, testé : mail reçu hors indésirables). Adresse de Calosport : calosport.app@gmail.com (remplacée le 26 déc. par contact@calosport.fr, boîte OVH Zimbra ; domaine authentifié dans Brevo, SPF + DKIM + DMARC ; le Gmail est gardé en secours). Chantiers 30 et 81 débloqués.
- **81 page d'aide** : EN LIGNE le 24 déc. (`aide.html`, test `aide-check.js`).
- **30 mot de passe oublié** : EN LIGNE le 24 déc. (`mot-de-passe.html`, `email-link.js`, test `mot-de-passe-check.js`) ; Nathan colle `docs/emails/mot-de-passe-oublie.html` dans Supabase (Reset password).
- **En attente** : 31 protection contre les robots (clés Turnstile).

- **Changement d'adresse vers `calosport.fr`** (domaine acheté par Nathan chez OVH le 26 déc., 3 comptes à ce jour) : `sw.js` laisse le navigateur
  suivre la redirection (test `node tests/simulation/demenagement-check.js`). Ordre : DNS chez OVH → adresses autorisées dans Supabase →
  domaine dans GitHub Pages → https → modèles de mail (branche `claude/dazzling-brahmagupta-vmplpd`). Ensuite : bouton Google, clé Turnstile (31, reportée).

## En attente d'informations de Nathan
- **Bouton de dons** : il faut un lien de paiement à son nom (PayPal.me, Ko-fi, Stripe, Lydia Pro…).
- **Parrainage** : dépend de Calosport+ (paiement pas encore en place).
- **Espace coach** : gros chantier (RGPD : accord explicite du client, accès révocable) ; à planifier après Calosport+.
