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
- Les migrations jusqu'à `schema_v30` ont été exécutées (v26 = `can_view_workouts_self_only`, v27 = `performance_rls_fk_indexes`, v28 = `push_notifications`, v29 = `pg_net_schema_extensions`, v30 = `aliments_communs` : 451 aliments communs ajoutés, 505 au total) ; la **prochaine est `schema_v31.sql`**. Seules v28 et suivantes sont dans `supabase/migrations/`. Les anciennes (v1 à v25) ont été lancées à la main dans Supabase et n'apparaissent pas dans `list_migrations`, qui ne montre que les plus récentes : vérifier avec cet outil avant d'en créer une, et ne jamais réutiliser un numéro.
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
- Rapport de la nuit du 1er au 2 déc. 2026 : https://claude.ai/artifact/SrwWqEQV73vBsY4qNR5a3o (67 profils « débutant » parcourus avant un redémarrage du serveur ; calcul des objectifs vérifié sur les 1 060).

## Reste à faire (état au 2 déc. 2026)

**À corriger en priorité (trouvé par la simulation, voir le rapport)**
- Calcul des objectifs (`nutrition-calc.js`, onboarding, objectifs) : protéines et lipides calculés sur le poids total → pour les personnes en surpoids, ils dépassent l'objectif calorique et les glucides tombent à 0 g (27 profils sur 1 060), glucides < 50 g pour 14 %. Proposé : protéines/lipides sur le poids visé (ou poids « sain » si IMC > 30) avec plafond, plancher de 100 g de glucides, déficit en % (15-20 %) au lieu de 550 kcal fixes, plancher 1 200 kcal femmes / 1 500 hommes, pas de sèche avant 18 ans ni si IMC < 18,5, prise de masse limitée à « propre » avant 18 ans, alerte si objectif > 4 500 kcal.
- Dates en UTC : 21 endroits utilisent `toISOString().slice(0, 10)` pour « aujourd'hui » (index, progress, calories…) → entre minuit et 1 h (2 h en été), les saisies sont rangées sur la veille. Utiliser la date locale.
- Page Nutrition : débordement horizontal d'environ 155 px sur tablette (≈ 820 px) à cause des cartes `.suggest-card` (« Que manger ? ») ; `objectifs.html` `.preview-card` déborde de 10 px.
- `library.html` : `value="${item.name}"` sans échappement → un nom avec guillemet est coupé à la modification. Noms affichés sans échappement aussi dans `calories.html` (favoris, liste du jour).
- Accessibilité : nombreux `div` cliquables au lieu de boutons, boutons icône sans `aria-label`, zones de toucher < 30 px (« × » des rappels, « Ajouter », « Planifier », suppression d'exercice). Créer un exercice libre dans une séance déclenche une alerte au lieu de proposer de le créer. Remplacer `alert/confirm` par des fenêtres de l'appli.
- Relancer la simulation sur les 1 060 profils (seuls les « débutants » ont été parcourus), puis 10 600 avant une publication sur les stores.

**Décidé, pas encore fait**
- Restylisation : Nathan aime la **piste F Nature** (prototype envoyé le 1er déc.), à appliquer plus tard, sur une branche, à toute l'appli (en profiter pour l'accessibilité). 20 pistes sur le canevas https://claude.ai/artifact/C3rKwVo1rzL86Q131ZNQHF.
- Gagner de l'argent (rien de mis en place) : recommandation = gratuit + « Calosport+ » ≈ 19,99 €/an (ou 2,99 €/mois, achat à vie 29-39 €), sans publicité ; commencer par un bouton de dons ; plus tard offre coachs. Prérequis : statut (micro-entreprise), CGV, nom de l'éditeur, TVA, stores (15 %).

**À faire par Nathan**
- Renseigner le nom et le contact de l'éditeur dans `legal-texts.js` et `docs/registre-des-traitements.md` (hébergeur : GitHub Pages, https://nathancreton59-coder.github.io/Calosport/).
- Tester les notifications sur un vrai téléphone (Android et iPhone).
- Mots de passe : 12 caractères + minuscule/majuscule/chiffre/symbole déjà réglés dans Supabase ; la protection contre les mots de passe piratés demande l'offre Pro (non activée).

**Fait récemment** : PWA + notifications, version mobile forcée, accueil compact (bouton « + », bloc Aujourd'hui, blocs au choix), eau en quantité libre, connexion Google (fonctionne), 505 aliments communs + recherche sans accents, règles de mot de passe alignées sur Supabase, nom « Calosport » partout, comptes sans profil traités, registre RGPD, fonctions SECURITY DEFINER vérifiées.

**Abandonné / annulé** : Apple Health / Google Fit (probablement), score Lift Off, photo IA des repas, suivi nutritionnel détaillé.
