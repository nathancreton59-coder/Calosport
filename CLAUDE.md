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
- Plus besoin de livrer des fichiers à téléverser : modifier directement le dépôt, committer et pousser. Ne jamais pousser sur `main` sans que Nathan l'ait demandé ; passer par une branche quand c'est un changement important.
- Ne jamais supprimer ou modifier des données utilisateurs sans accord explicite.
- L'application doit respecter la CNIL / RGPD (données de santé, consentement, suppression de compte).
- Garder le style existant : français dans l'interface, commentaires en français, un `.css` par page.

## Reste à faire (état au 1er déc. 2026)

- Renseigner le nom et le contact de l'éditeur dans `legal-texts.js` et dans `docs/registre-des-traitements.md` (ainsi que l'hébergeur du site). Nathan veut le faire plus tard.
- Supabase → Authentication : activer la protection contre les mots de passe piratés et fixer la longueur minimale à 12 (à faire par Nathan dans le tableau de bord, pas possible depuis Claude).
- PWA + notifications faites et fusionnées dans `main` le 1er déc. 2026 : à tester sur un vrai téléphone Android et iPhone. Si ça fonctionne bien, étape suivante : publication sur les stores (Capacitor ; Mac nécessaire pour iPhone, comptes développeur Apple 99 €/an et Google 25 €). Refaire alors le point sur l'analyse d'impact RGPD (AIPD).
- Restylisation : 10 pistes (A à J) proposées le 1er déc. 2026 sur un canevas Claude (https://claude.ai/artifact/C3rKwVo1rzL86Q131ZNQHF), en attente du choix de Nathan.
- Fait aussi : le nom « Calosport » (C majuscule) remplace « Suivi fitness » dans les titres et le menu.
- Apple Health / Google Fit : probablement abandonné.
- Fait : comptes sans profil (plus aucun), registre des traitements, vérification des fonctions SECURITY DEFINER (toutes contrôlent l'utilisateur ; aucune n'est appelable sans être connecté).
- Annulé : score Lift Off, photo IA des repas, suivi nutritionnel détaillé.
