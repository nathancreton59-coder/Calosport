# Consignes communes à toutes les sessions de chantier

Lire d'abord `CLAUDE.md`, puis sa ligne dans `docs/plan-chantiers-57-83.md` et l'idée dans `docs/idees-fonctionnalites.md`.

- Nathan ne code pas : textes de l'app en français simple (tutoiement), traduits dans `i18n-en.js` (un seul bloc commenté « chantier N »).
- **Ne nommer aucune autre application** dans les textes, les données, les tests, la documentation et les commits.
- Local seulement : aucune requête vers la vraie base Supabase, aucun outil Supabase, aucune migration appliquée, aucun déploiement. Une définition manque dans le dépôt : la demander à la session principale.
- Dépôt PUBLIC : aucune donnée personnelle ni secret ; ne pas décrire une faille non corrigée.
- Pousser uniquement sur sa branche, jamais sur `main`, pas de pull request. Rebaser sur `origin/main` à la fin.
- Ne pas changer les `?v=` existants (nouveau fichier : reprendre le numéro actuel), ni `CLAUDE.md`, `docs/`, le README des tests : la session principale le fait. Changements ciblés, d'autres chantiers avancent en parallèle.
- Préférer un nouveau fichier `.js`. L'ajouter au cache de `sw.js` si nécessaire. Respecter la CSP, `escHtml` pour tout texte affiché, le mode hors ligne (`offline.js`), le mode d'usage (`only-nut` / `only-sport`), les pauses, les unités, le mobile (390 px), les thèmes clair et sombre. Regarder des captures d'écran.
- Migration seulement si nécessaire, avec le numéro réservé dans le plan : RLS, `security definer` + `search_path` vide pour les fonctions, droits explicites (rien n'est ouvert par défaut depuis `schema_v74`), testée dans un Postgres local si possible. Ne jamais modifier de données existantes.
- Textes légaux : ne pas y toucher. Si une nouvelle donnée est enregistrée, proposer la phrase exacte (FR + EN) : Nathan la valide avant la mise en ligne. Mieux vaut garder sur l'appareil ce qui peut l'être.
- Un test `tests/simulation/<nom>-check.js` (utiliser `fake-api.js`) et relance des tests des pages touchées, serveur local port 8765.
- À la fin, `send_message` à `@parent` : branche et commit, fichiers touchés, tests lancés et résultats exacts, ce qui n'est pas vérifié, migration et phrase légale éventuelles, texte à ajouter dans `CLAUDE.md`.
