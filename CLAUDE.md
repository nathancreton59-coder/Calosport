# Calosport

Application web de suivi des calories (nutrition) et des séances de sport. Propriétaire : Nathan, qui ne code pas lui-même : tout le développement passe par Claude. Réponds-lui en français, simplement, sans jargon inutile.

## Stack

- Site **statique** : HTML + CSS + JavaScript pur (pas de framework, pas de build, pas de npm).
- Backend : **Supabase** (Postgres, Auth, Storage, fonctions RPC). Le client est créé dans `config.js` (`supabaseClient`, global), avec la clé publique `anon`/publishable, faite pour être visible côté navigateur. La sécurité repose sur les règles RLS en base.
- Dépendances embarquées dans `vendor/` (supabase.js, html5-qrcode, polices) : ne pas les remplacer par des CDN.
- Pas de tests automatiques. Pour vérifier une page, la servir en local (`python3 -m http.server`) et l'ouvrir dans un navigateur.

## Organisation du code

- **Version des fichiers** : chaque `.css` et `.js` du site est chargé avec `?v=AAAAMMJJx` (ex. `index.css?v=20261201b`) pour que les navigateurs prennent la nouvelle version. **À chaque modification d'un .css ou .js, changer ce numéro partout** : `sed -i -E 's/\?v=[0-9a-z]+"/?v=NOUVEAU"/g' *.html`.
- Une page = un `.html` + son `.css` du même nom (`calories.html` / `calories.css`, `sport.html` / `sport.css`, etc.).
- Pages : `index`, `calories`, `sport`, `progress`, `objectifs`, `calendar`, `library`, `social`, `monthly-report`, `settings`, `onboarding`, `consent`, `legal`, `login`.
- Chaque page charge dans cet ordre : `vendor/supabase.js`, `config.js`, `pwa.js`, `auth-guard.js`, puis ses propres scripts.
- Application installable (PWA) : `manifest.webmanifest`, `sw.js` (service worker : cache « réseau d'abord » + affichage des notifications ; changer `CACHE` si on veut forcer le vidage), `pwa.js` (installation, abonnement push : `pushEnable`, `pushDisable`, `pushSendTest` ; et « version mobile forcée » : sur un téléphone qui reçoit une largeur d'ordinateur, par ex. option « Version pour ordinateur » de Chrome, recopie les règles `@media (max-width)` sous `html.force-mobile` et zoome la page ; réglable dans Réglages → Apparence, clé `localStorage` `calosport-layout`). Toute règle mobile doit rester dans un `@media (max-width: …px)` pour en profiter. Le réglage se fait dans la page Réglages → Notifications.
- Registre RGPD des traitements : `docs/registre-des-traitements.md` (à tenir à jour à chaque nouvelle donnée collectée).
- `auth-guard.js` : `requireAuth()` redirige vers `login.html` sans session, vers `consent.html` sans accord santé (RGPD), vers `onboarding.html` si le profil n'est pas terminé. Gère aussi unités et thème.
- La page Sport est découpée : `sport-main.js` (chargement, **à charger en dernier**), `sport-live.js` (séance en cours), `sport-planning.js`, `sport-history.js`, `sport-programs.js` (programmes préconstruits).
- `tuto.js` : tuto des nouveaux inscrits (voir « Fait récemment »).
- `nutrition-calc.js` : calculs nutritionnels / caloriques partagés. `legal-texts.js` : textes légaux (CGU, confidentialité) affichés par `legal.html` et `consent.html`.
- Thème clair/sombre : clés `localStorage` `calosport-theme-pref` et `calosport-theme-resolved`.

## Base Supabase

- Projet : ref `chudgiyvesnjftggbpyx` (région eu-west-1). Il peut être **en pause** (offre gratuite) : si les appels échouent, vérifier son statut et le relancer depuis le tableau de bord Supabase avant de chercher un bug.
- Tables utilisées par le code : `push_subscriptions`, `reminder_sends` (serveur seulement), `profiles`, `workouts`, `workout_blocks`, `exercises`, `workout_sets`, `exercise_library`, `favorite_exercises`, `meals`, `food_library`, `favorite_meals`, `recipes`, `recipe_items`, `weight_logs`, `water_logs`, `sleep_logs`, `body_measurements`, `progress_photos`, `user_supplements`, `supplement_logs`, `xp_events`, `friendships`.
- Fonctions RPC : `accept_friend_request`, `send_friend_request`, `delete_friendship`, `search_users_by_username`, `get_friends_list`, `get_friends_weekly_xp`, `get_feed`, `add_workout_comment`, `get_workout_comments`, `toggle_workout_reaction`, `award_xp`, `delete_user`.
- Aliments communs : lignes de `food_library` avec `user_id` NULL (lisibles par tous, non modifiables depuis l'appli). Pour en ajouter, faire une migration avec `insert … where not exists` sur `lower(name)`. `calories.html` les charge par paquets de 1 000 et la recherche ignore accents, majuscules et ordre des mots (`searchFoods`).
- Storage : bucket `progress-photos`.
- Connexion avec Google : bouton dans `login.html` (`signInWithOAuth`, retour sur `login.html`). Nécessite le fournisseur Google activé dans Supabase (Authentication → Sign In / Providers → Google, identifiants OAuth créés dans Google Cloud, URI de redirection `https://chudgiyvesnjftggbpyx.supabase.co/auth/v1/callback`) et l'adresse du site dans Authentication → URL Configuration. Un nouveau compte Google passe par `consent.html` (accord santé + conditions + 15 ans).
- Notifications : fonction Supabase `send-reminders` (code dans `supabase/functions/send-reminders/`, déployée sans vérification JWT car elle fait sa propre vérification). Appelée toutes les heures par la tâche pg_cron `calosport-send-reminders` ; rappels à 9 h, 11 h, 13 h, 15 h, 18 h et 20 h (heure de Paris). Clés VAPID et secret de la tâche dans le coffre Supabase (vault), lus via `get_push_config()` (réservé au serveur). Ne jamais afficher ni copier ces clés.
- Les migrations jusqu'à `schema_v32` ont été exécutées (v26 = `can_view_workouts_self_only`, v27 = `performance_rls_fk_indexes`, v28 = `push_notifications`, v29 = `pg_net_schema_extensions`, v30 = `aliments_communs` : 451 aliments communs ajoutés, 505 au total, v31 = `tutorial_done_at` dans `profiles`, v32 = `workout_notes_goal_auto` : `workouts.notes` + `profiles.goal_auto_adjusted_at`) ; la **prochaine est `schema_v33.sql`**. Seules v28 et suivantes sont dans `supabase/migrations/`. Les anciennes (v1 à v25) ont été lancées à la main dans Supabase et n'apparaissent pas dans `list_migrations`, qui ne montre que les plus récentes : vérifier avec cet outil avant d'en créer une, et ne jamais réutiliser un numéro.
- Toute nouvelle migration : la sauvegarder dans `supabase/migrations/` sous le nom `schema_vNN.sql`, puis l'exécuter via Supabase. Penser à activer RLS et à écrire les règles sur chaque nouvelle table.

## Règles de travail

- Demander avant tout gros chantier ambigu. Avancer par étapes courtes et ciblées (le coût compte).
- Plus besoin de livrer des fichiers à téléverser : modifier directement le dépôt, committer et pousser.
- **Mise en ligne (règle donnée par Nathan le 2 déc. 2026)** : les **petites corrections** (bug, texte, affichage, aliments à ajouter) peuvent être poussées directement sur `main`, en lui disant ce qui a été fait. Les **gros changements** (nouveau style, nouvelle fonctionnalité, base de données/migrations, paiement, données personnelles, textes légaux) passent par une branche et attendent son « oui, mets en ligne ».
- Économiser les tokens : avancer par petites étapes, ne pas relire de gros fichiers inutilement, proposer une nouvelle session quand la conversation devient très longue.
- Ne jamais supprimer ou modifier des données utilisateurs sans accord explicite.
- L'application doit respecter la CNIL / RGPD (données de santé, consentement, suppression de compte).
- Garder le style existant : français dans l'interface, commentaires en français, un `.css` par page.

## Tests : simulation d'utilisateurs

- Dossier `tests/simulation/` (voir son README) : fait tourner le vrai code dans un navigateur automatique avec une fausse base Supabase (aucun compte réel). 1 060 profils (14 types × 9 appareils), `SCALE=10` pour 10 600. ≈ 4,7 s par profil avec 4 processeurs (1 060 ≈ 1 h 25 ; 10 600 ≈ 14 h). Reprend où elle s'est arrêtée. Résumé : `node tests/simulation/resume.js`. Consomme peu de tokens : la simulation tourne seule, ne lire que le résumé.
- Tuto : `node tests/simulation/tuto-check.js` (serveur local sur le port 8765) vérifie chaque bulle sur les 9 appareils (cadre sur l'élément, bulle visible, élément non caché) ; à relancer après toute modification du tuto ou des pages qu'il montre (252 contrôles OK le 3 déc.).
- Rapport : https://claude.ai/artifact/SrwWqEQV73vBsY4qNR5a3o (1 060 profils parcourus le 2 déc. 2026, 1 h 29 ; calcul des objectifs vérifié sur les 1 060).

## Reste à faire (état au 3 déc. 2026)

**À corriger en priorité (trouvé par la simulation, voir le rapport)**
- Rien de bloquant. Simulation 10 600 profils faite le 4 déc. (rapport https://claude.ai/artifact/KhqsNtgD8BKLQmHqemJFJ6) ; ses 4 points corrigés le même jour (étiquettes Nutrition/Sport, liste d'exercices sur Galaxy Fold, clic pendant le chargement de l'accueil/onboarding, débordement Social). La relancer avant une publication sur les stores si de gros changements ont eu lieu.
- Simulation longue : les tâches de fond sont coupées à 2 h ; lancer `run.js` avec `timeout -s KILL 6900` et relancer, sinon les profils en cours au moment de la coupure sont marqués « faits » à tort (erreurs « robot … has been closed » à retirer de `done.txt`).

**En attente du « oui, mets en ligne » de Nathan**
- Maquettes validées par Nathan, pas encore construites : compléments + choix d'exercice (https://claude.ai/artifact/PCo7qrS2jXxW974zwvyqY7) ; maquette gratuit / Calosport+ (https://claude.ai/artifact/AAsa6Z7BEhDAhrZA9gZgXY). Page « Recettes pour sportifs » acceptée, pas commencée.

**Décidé, pas encore fait**
- Gagner de l'argent (rien de mis en place) : recommandation = gratuit + « Calosport+ » ≈ 19,99 €/an (ou 2,99 €/mois, achat à vie 29-39 €), sans publicité ; commencer par un bouton de dons ; plus tard offre coachs. Prérequis : statut (micro-entreprise), CGV, nom de l'éditeur, TVA, stores (15 %).

**À faire par Nathan**
- Renseigner le nom et le contact de l'éditeur dans `legal-texts.js` et `docs/registre-des-traitements.md` (hébergeur : GitHub Pages, https://nathancreton59-coder.github.io/Calosport/).
- Tester les notifications sur un vrai téléphone (Android et iPhone).
- Mots de passe : 12 caractères + minuscule/majuscule/chiffre/symbole déjà réglés dans Supabase ; la protection contre les mots de passe piratés demande l'offre Pro (non activée).

**Fait récemment** : message d'objectif ajusté différé après le tuto (14 déc. : il bloquait le tuto ; `window.tutoFinished` dans `tuto.js`, message gardé en `localStorage` jusqu'à lecture ; le robot de simulation ferme les messages `appAlert`), note de séance + ajustement automatique de l'objectif en ligne (13 déc. : `workouts.notes`, champ « Note » du formulaire Sport, privée ; `goal-auto.js` chargé sur index, progress, objectifs : recalcul à chaque pesée en gardant les corrections déjà faites, analyse repas + pesées appliquée seule depuis l'accueil au plus toutes les 2 semaines, ±300 kcal, date dans `profiles.goal_auto_adjusted_at`), menu de choix d'exercice en ligne (11 déc. : fenêtre `#exo-picker-overlay` dans `sport.html`, code en fin de `sport-planning.js` ; la liste `<select class="exo-select">` reste cachée et garde la valeur ; recherche, Récents / Favoris / Tous / muscles, création avec muscle), bouton « Enregistrer » de séance réparé (11 déc. : formulaire en `novalidate`, poids `step="any"` ; un poids à 2 décimales caché dans un exercice replié bloquait l'envoi en silence ; les anciens exercices ne sont supprimés qu'après l'enregistrement des nouveaux), progression automatique en ligne (11 déc. : `computeProgression()` dans `sport-history.js` : fourchette 8-12 reps, +1 rep puis +2,5 kg / +1 kg petits muscles, -10 % après 2 séances ratées ; pré-remplit les séries vides à la création et pendant la séance ; gratuit ou Calosport+ : à décider), choix du muscle à la création d'un exercice (11 déc. ; plus de « Perso », liste aussi dans Bibliothèque ; un exercice du même nom est réutilisé, 4 doublons de Nathan fusionnés avec son accord), « Mes recettes » renommé « Mes repas » + repas enregistrés rangés au bon moment de la journée, icône de notification Android `calosport-badge-96.png` (forme blanche transparente), nouvelle icône Nature (3 déc. : « C » crème sur vert sapin, flamme dorée ; `calosport-icon.svg` + PNG 32/192/512 + logos), changement de mot de passe avec mot de passe actuel + confirmation (masqué pour les comptes Google sans mot de passe), **tuto en ligne** (3 déc. : `tuto.js`, chargé sur index, calories, sport, objectifs, social, settings ; 4 écrans puis 7 bulles d'une page à l'autre via `sessionStorage` `calosport-tuto` ; vu une fois par compte via `profiles.tutorial_done_at` ; `restartTuto()` depuis Réglages → Apparence ; pour ajouter une bulle, compléter `STEPS` ; la simulation fait le tour complet pour les profils « nouveau »), **style F Nature en ligne** (2 déc. : polices Fraunces + Work Sans dans `vendor/fonts`, palettes vert sapin / crème dans chaque `.css`, couleurs JS via `themeColor()` dans `pwa.js`, bandeau vert de l'accueil, boutons arrondis ; planche https://claude.ai/artifact/DBGf8Dz2gXfmBemeYmssSy ; accessibilité : 48 `div` cliquables devenus `button.btn-reset`, zones de toucher 44 px sur écran tactile, `aria-label` sur les boutons icône ; `alert/confirm` remplacés par `appAlert` / `appConfirm` / `appPrompt` de `pwa.js` ; `escHtml()` de `pwa.js` à utiliser pour tout texte saisi inséré en HTML ; simulation 1 060 profils OK), nouveau calcul des objectifs (2 déc. : protéines/lipides sur le poids visé plafonné à un IMC de 25, protéines ≤ 2,2 g/kg, glucides ≥ 100 g, sèche 15-20 % de la dépense et 700 kcal max, plancher 1 200 F / 1 500 H, pas de sèche avant 18 ans ni IMC < 18,5, prise de masse « propre » avant 18 ans, alerte > 4 500 kcal ; les comptes existants gardent leurs objectifs jusqu'à un nouveau calcul ; à faire relire par un diététicien avant les stores), corrections du 2 déc. (dates en heure locale via `localISODate()` dans `auth-guard.js`, noms protégés dans Bibliothèques/Nutrition, débordements tablette Nutrition/Objectifs/Calendrier, identifiants uniques dans la simulation : la « séance en double » venait du générateur de test), PWA + notifications, version mobile forcée, accueil compact (bouton « + », bloc Aujourd'hui, blocs au choix), eau en quantité libre, connexion Google (fonctionne), 505 aliments communs + recherche sans accents, règles de mot de passe alignées sur Supabase, nom « Calosport » partout, comptes sans profil traités, registre RGPD, fonctions SECURITY DEFINER vérifiées.

**Abandonné / annulé** : Apple Health / Google Fit (probablement), score Lift Off, photo IA des repas, suivi nutritionnel détaillé.
