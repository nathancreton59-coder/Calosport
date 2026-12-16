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

## 10. Import depuis MyFitnessPal et autres applis — EN LIGNE le 15 déc. (pas de migration)
- Réglages → « Importer mes données » : CSV d'export MyFitnessPal (repas, poids) et CSV générique, lus dans le navigateur uniquement, aperçu puis import sans doublons dans `meals` et `weight_logs`. Vérifier le format exact de l'export avant de coder.
- Fait : `import-data.js` + fenêtre `#import-overlay` de `settings.html`. Format vérifié (plusieurs sources concordantes) : `.zip` contenant `Nutrition-Summary-…csv` (`Date,Meal,[Time],Calories,Fat (g),…,Carbohydrates (g),…,Protein (g),…,Note`, une ligne = totaux d'un repas d'un jour, sans nom d'aliment → ligne « MyFitnessPal · Déjeuner »), `Measurement-Summary-…csv` (`Date,Body Fat %,Weight`, unité kg/lb choisie dans l'aperçu), `Exercise-Summary` ignoré. CSV générique : `,` `;` ou tabulation, virgule décimale, dates AAAA-MM-JJ ou JJ/MM/AAAA. Doublons : même jour + repas + nom + kcal ; une seule pesée par jour (jour déjà pesé ignoré). Non vérifié sur un vrai export de Nathan (il faut un compte Premium).

## 11. Version anglaise — FAIT le 15 déc. (pas de migration)
- Fait : `i18n.js` + `i18n-en.js` (voir CLAUDE.md), choix de langue dans Réglages → Apparence et sur la page de connexion, connexion / accord / onboarding / menus / tuto / Réglages traduits, textes légaux en anglais « pour information » (`legal-texts-en.js`).
- Toutes les pages traduites : accueil, Objectifs, Social, puis (suite du 15 déc.) Nutrition, Sport (séance en cours, programmes, records, carte du corps, image à partager), Progression (succès, quêtes, image « Ma progression »), Calendrier, Bibliothèques, Recettes (+ Ma semaine, Courses), Bilan mensuel.
- Fait aussi le 15 déc. : contenu des 52 recettes (`recettes-data-en.js`), ingrédients de la liste de courses, notifications (`send-reminders`, `profiles.lang`, schema_v40), version anglaise facultative des recettes perso (schema_v36), noms des aliments / exercices communs (`names-en.js`, schema_v41). Vérification finale de `main` le 15 déc. au soir : hors ligne OK, tuto 252 contrôles OK, simulation FR + EN.
- Fait le 16 déc. : version anglaise de « Mes repas » (bouton ✏️ pour modifier le nom, nom anglais facultatif `recipes.name_en`) ; traduction des textes légaux relue (date anglaise corrigée, mention des rappels de compléments ajoutée dans les deux langues). Une relecture par un juriste reste conseillée avant les stores.

## En attente d'informations de Nathan
- **Bouton de dons** : il faut un lien de paiement à son nom (PayPal.me, Ko-fi, Stripe, Lydia Pro…).
- **Parrainage** : dépend de Calosport+ (paiement pas encore en place).
- **Espace coach** : gros chantier (RGPD : accord explicite du client, accès révocable) ; à planifier après Calosport+.
