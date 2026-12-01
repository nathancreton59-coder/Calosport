# Calosport

Application web de suivi des calories (nutrition) et des séances de sport. Propriétaire : Nathan, qui ne code pas lui-même : tout le développement passe par Claude. Réponds-lui en français, simplement, sans jargon inutile.

## Stack

- Site **statique** : HTML + CSS + JavaScript pur (pas de framework, pas de build, pas de npm).
- Backend : **Supabase** (Postgres, Auth, Storage, fonctions RPC). Le client est créé dans `config.js` (`supabaseClient`, global), avec la clé publique `anon`/publishable, faite pour être visible côté navigateur. La sécurité repose sur les règles RLS en base.
- Dépendances embarquées dans `vendor/` (supabase.js, html5-qrcode, polices) : ne pas les remplacer par des CDN.
- Pas de tests automatiques. Pour vérifier une page, la servir en local (`python3 -m http.server`) et l'ouvrir dans un navigateur.

## Organisation du code

- Une page = un `.html` + son `.css` du même nom (`calories.html` / `calories.css`, `sport.html` / `sport.css`, etc.).
- Pages : `index`, `calories`, `sport`, `progress`, `objectifs`, `calendar`, `library`, `social`, `monthly-report`, `settings`, `onboarding`, `consent`, `legal`, `login`.
- Chaque page charge dans cet ordre : `vendor/supabase.js`, `config.js`, `auth-guard.js`, puis ses propres scripts.
- `auth-guard.js` : `requireAuth()` redirige vers `login.html` sans session, vers `consent.html` sans accord santé (RGPD), vers `onboarding.html` si le profil n'est pas terminé. Gère aussi unités et thème.
- La page Sport est découpée : `sport-main.js` (chargement, **à charger en dernier**), `sport-live.js` (séance en cours), `sport-planning.js`, `sport-history.js`, `sport-programs.js` (programmes préconstruits).
- `nutrition-calc.js` : calculs nutritionnels / caloriques partagés. `legal-texts.js` : textes légaux (CGU, confidentialité) affichés par `legal.html` et `consent.html`.
- Thème clair/sombre : clés `localStorage` `calosport-theme-pref` et `calosport-theme-resolved`.

## Base Supabase

- Projet : ref `chudgiyvesnjftggbpyx` (région eu-west-1). Il peut être **en pause** (offre gratuite) : si les appels échouent, vérifier son statut et le relancer depuis le tableau de bord Supabase avant de chercher un bug.
- Tables utilisées par le code : `profiles`, `workouts`, `workout_blocks`, `exercises`, `workout_sets`, `exercise_library`, `favorite_exercises`, `meals`, `food_library`, `favorite_meals`, `recipes`, `recipe_items`, `weight_logs`, `water_logs`, `sleep_logs`, `body_measurements`, `progress_photos`, `user_supplements`, `supplement_logs`, `xp_events`, `friendships`.
- Fonctions RPC : `accept_friend_request`, `send_friend_request`, `delete_friendship`, `search_users_by_username`, `get_friends_list`, `get_friends_weekly_xp`, `get_feed`, `add_workout_comment`, `get_workout_comments`, `toggle_workout_reaction`, `award_xp`, `delete_user`.
- Storage : bucket `progress-photos`.
- Les fichiers de migration SQL ne sont pas dans ce dépôt. Les migrations jusqu'à `schema_v27` ont été exécutées (v26 = `can_view_workouts_self_only`, v27 = `performance_rls_fk_indexes`) ; la **prochaine est `schema_v28.sql`**. Les anciennes (v1 à v25) ont été lancées à la main dans Supabase et n'apparaissent pas dans `list_migrations`, qui ne montre que les plus récentes : vérifier avec cet outil avant d'en créer une, et ne jamais réutiliser un numéro.
- Toute nouvelle migration : la sauvegarder dans `supabase/migrations/` (à créer) sous le nom `schema_vNN.sql`, puis l'exécuter via Supabase. Penser à activer RLS et à écrire les règles sur chaque nouvelle table.

## Règles de travail

- Demander avant tout gros chantier ambigu. Avancer par étapes courtes et ciblées (le coût compte).
- Plus besoin de livrer des fichiers à téléverser : modifier directement le dépôt, committer et pousser. Ne jamais pousser sur `main` sans que Nathan l'ait demandé ; passer par une branche quand c'est un changement important.
- Ne jamais supprimer ou modifier des données utilisateurs sans accord explicite.
- L'application doit respecter la CNIL / RGPD (données de santé, consentement, suppression de compte).
- Garder le style existant : français dans l'interface, commentaires en français, un `.css` par page.

## Reste à faire (état au 14 nov. 2026)

- 3 comptes sans profil à traiter (créer les profils ou supprimer les comptes).
- Renseigner le nom et le contact de l'éditeur dans `legal-texts.js`.
- Régler la politique de mot de passe dans Supabase.
- Rédiger le registre des traitements (RGPD).
- Passer l'application web en application native, puis ajouter les notifications push (VAPID + service worker + fonction Supabase). Apple Health / Google Fit : probablement abandonné.
- Restylisation de l'app évoquée, pas décidée.
- Annulé : score Lift Off, photo IA des repas, suivi nutritionnel détaillé.
