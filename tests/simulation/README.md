# Simulation d'utilisateurs (tests)

Fait tourner le **vrai code de Calosport** dans un navigateur automatique (Playwright), branché sur une
**fausse base Supabase** (`mock-supabase.js`) : aucun compte réel n'est créé, rien n'est écrit dans la vraie base.
Ce dossier n'est pas chargé par l'application.

- `personas.js` : 1 060 profils (14 types d'utilisateurs × 9 appareils, unités, thèmes, texte agrandi) et leur historique.
- `run.js` : chaque profil fait un parcours (4 à 6 pages, actions principales + clics au hasard et saisies piégées).
  Relève erreurs JS, textes « NaN/undefined », débordements d'écran, boutons trop petits, requêtes vers des colonnes
  inexistantes (le schéma réel est dans `schema.json`), lenteurs.
- `calc.js` : vérifie le calcul des objectifs (`nutrition-calc.js`) sur tous les profils.
- `resume.js` : résumé des résultats, problème par problème.
- `ref.json` : aliments et exercices communs (copie de la base, données de référence non personnelles).
- `resultats/` : sorties (non versionnées). La simulation **reprend où elle s'était arrêtée** (`done.txt`) ;
  supprimer `resultats/` pour repartir de zéro.

## Lancer

Depuis la racine du dépôt, dans deux terminaux :

```bash
python3 -m http.server 8765
```

```bash
SCALE=1 WORKERS=4 node tests/simulation/run.js && node tests/simulation/resume.js
```

- `SCALE` : multiplie le nombre de profils (1 = 1 060, 10 = 10 600).
- `WORKERS` : profils joués en parallèle (≈ nombre de processeurs).
- `ONLY=0-9,1000-1003` : ne jouer que ces profils (essai rapide).
- Durée mesurée : ≈ 4,7 s par profil avec 4 processeurs → 1 060 profils ≈ 1 h 25.

Si `schema.json` ou `ref.json` deviennent anciens (nouvelle colonne, nouveaux aliments), les régénérer depuis Supabase.

## Semaine de décharge

`node tests/simulation/deload-check.js` (serveur local sur le port 8765) : faux historique de 6 semaines, vérifie la proposition,
Refuser / Accepter / Arrêter, les séries allégées en séance, la progression sans les séances de décharge, la version anglaise.

`node tests/simulation/voice-check.js` (serveur local sur le port 8765) : coach vocal (chantier 27), voix remplacée par un enregistreur : réglage coupé par défaut, exemple, annonce des séries, « 10 secondes », « C'est reparti », français et anglais.

`node tests/simulation/year-check.js` (serveur local sur le port 8765) : récap « Ton année » (chantier 32) : période 20 déc. → 15 janv., chiffres calculés (séances, kilos hors échauffement, records, aliment, série, mois), défilement des écrans, français / anglais, 3 largeurs d'écran, image sans poids corporel, compte vide.

`node tests/simulation/souvenir-check.js` (serveur local sur le port 8765) : souvenirs « Il y a un an » (chantier 50) : calcul (± 3 jours, sinon 6 mois, compte de moins d'un an, compte vide, poids seulement avec objectif et en progrès, charge seulement en hausse), carte de l'accueil FR / EN sur 3 largeurs, ✕ et une fois par semaine, modes sport / calories, pause, `?souvenir=1`.

`node tests/simulation/drinks-check.js` (serveur local sur le port 8765) : boissons et alcool (chantier 48) : carte visible, tailles, ligne `meals` (calories, glucides, ml), affichage français / anglais, bilan de la semaine (la semaine dernière ignorée), hors ligne envoyé une seule fois, carte cachée en « carnet de sport » seul, 2 largeurs d'écran.

`node tests/simulation/offline-style-check.js` : hors ligne avec une ancienne feuille de style en cache et sans copie des repas : boutons des boissons stylés, boisson comptée et affichée, envoyée une seule fois, page relue au retour du réseau.

`node tests/simulation/securite-check.js` : déconnexion complète, changement de compte, accord santé, suppression avec mot de passe, code ami, commentaires, liens de connexion piégés, cadre d'un autre site, règles CSP sur toutes les pages (`fake-api.js` = fausse API partagée avec `xss-check.js`).

`node tests/simulation/xss-check.js` : pseudo, titre, commentaire et recette piégés envoyés par un autre utilisateur : aucun code injecté dans Social, Défis, Recettes, Sport et Nutrition.

## Nouveautés ensemble (chantiers 12 à 27)

`node tests/simulation/nouveautes-check.js` (serveur local sur le port 8765) : un même compte enchaîne protéines manquantes,
repas habituels, plats préparés, ajout rapide, fast-food, calories selon le jour, prévision de poids, allergies (Réglages + Recettes),
chrono d'intervalles, échauffement, coach vocal, séance à deux, bilan PDF ; français / anglais × téléphone / ordinateur ;
à chaque page : erreurs JS, colonnes inexistantes, « NaN / undefined », débordement, phrases françaises restées en anglais.
`LANG_ONLY=fr` ou `en` pour une seule langue.

`node tests/simulation/nouveautes-offline-check.js` : les mêmes nouveautés hors ligne (téléphone, FR puis EN, vrai `offline.js`) :
plat préparé, repas habituel, ajout rapide, idée de protéines, échauffement + série, coach vocal, chrono ; au retour du réseau,
tout est envoyé une seule fois.

`node tests/simulation/frigo-check.js` (serveur local sur le port 8765) : « Qu'est-ce que je cuisine avec ce que j'ai ? » (chantier 49) : onglet ouvert par `?tab=frigo`, recherche, classement par ingrédients manquants, « Tu as tout », liste de courses = seulement les manquants, fiche recette, cases gardées après rechargement, filtre végétarien, rien d'envoyé au serveur, français / anglais, 3 largeurs d'écran.

## Nouveautés ensemble (chantiers 38 à 50)

`node tests/simulation/nouveautes2-check.js` (serveur local sur le port 8765) : un même compte, dans les 3 usages (les deux / compteur de calories / carnet de sport)
× français / anglais × téléphone / ordinateur : souvenir « Il y a un an », blocs et liens masqués selon l'usage, boissons (ajout + bilan), alerte de stock
des compléments, Mon frigo, objectif de force, sonneries de Réglages, Progression `?photo=1` ; à chaque page : erreurs JS, colonnes inexistantes,
« NaN / undefined », débordement, français resté en anglais. `MODE_ONLY=both|nutrition|sport` et `LANG_ONLY=fr|en` pour réduire (500 contrôles le 19 déc.).

## Chantiers 51 à 59 et 83 (décembre 2026)

Serveur local sur le port 8765, puis :

- `node tests/simulation/import-seances-check.js` : import des séances depuis un CSV (chantier 51).
- `node tests/simulation/annuler-check.js` : annuler une suppression, en ligne, hors ligne, réponse perdue, refus du serveur (chantier 52).
- `node tests/simulation/reporter-check.js` : reporter une séance ou décaler toute la suite (chantier 53).
- `node tests/simulation/bloquer-check.js` : bloquer une personne (chantier 54).
- `node tests/simulation/ecran-eau-check.js` : écran allumé pendant la séance, raccourci « verre d'eau » (chantiers 55 et 56).
- `node tests/simulation/jours-passes-check.js` : jours passés, 4 parties en parallèle (chantier 57).
- `node tests/simulation/etirements-check.js` : étirements et mobilité (chantier 59).
- `node tests/simulation/deconnexion-check.js` : me déconnecter partout, session refusée, saisies en attente (chantier 83).
- `node tests/simulation/zones-course-check.js` : zones de course (chantier 63).
- `node tests/simulation/peremption-check.js` : dates de péremption du frigo, `PART=1` à `5` (chantier 68).
- `node tests/simulation/machine-occupee-check.js` : machine occupée (chantier 58).
- `node tests/simulation/records-reps-check.js` : records par nombre de répétitions (chantier 61).
- `node tests/simulation/refaire-check.js` : refaire une séance passée (chantier 65).
- `node tests/simulation/recopier-check.js` : recopier les repas d'un autre jour (chantier 66).
- `node tests/simulation/portions-check.js` : portions pour plusieurs (chantier 70).
- `JSQR=/chemin/node_modules/jsqr node tests/simulation/qr-ami-check.js` : QR code ami (chantier 76).
- `node tests/simulation/recherche-check.js` : recherche partout (chantier 80).
- `node tests/simulation/tempo-check.js` : tempo des répétitions (chantier 62).
- `node tests/simulation/cafeine-check.js` : caféine du jour (chantier 67).
- `node tests/simulation/poids-habitudes-check.js` : lien poids / habitudes (chantier 74).
- `node tests/simulation/tests-forme-check.js` : tests de forme (chantier 60).
- `node tests/simulation/accueil-rapide-check.js` : accueil, lectures lancées ensemble, même affichage.
- `node tests/simulation/barre-du-bas-check.js` : barre du bas sur téléphone, les 5 boutons sur chaque page.
- `node tests/simulation/prix-check.js` : prix de la liste de courses (chantier 69).
- `node tests/simulation/signaler-check.js` : « Signaler » dans l'appli (chantier 88) ; `signaler-base-check.js` : migration v87 dans un Postgres local et fonction d'envoi, avec un faux service de mail.
- `node tests/simulation/signaler-aliment-check.js` : signaler un aliment faux (chantier 71).
- `node tests/simulation/pas-check.js` : nombre de pas (chantier 64).
- `node tests/simulation/humeur-check.js` : humeur du jour (chantier 72).
- `node tests/simulation/cycle-check.js` : suivi du cycle (chantier 73).
- `node tests/simulation/lettre-check.js` : lettre à moi-même (chantier 75).
- `node tests/simulation/encourager-check.js` : encourager un ami (chantier 77).
- `node tests/simulation/defi-equipe-check.js` : défi d'équipe (chantier 78).
- `node tests/simulation/amis-voient-check.js` : ce que mes amis voient (chantier 79).
- `node tests/simulation/listes-check.js` : listes de choix et repas habituels par repas.
- `node tests/simulation/courbes-check.js` : graphiques.
- `node tests/simulation/gouter-check.js` : section Goûter (chantier 84).
- `node tests/simulation/texte-piege-check.js [page]` : texte piégé dans toutes les tables et toutes les réponses, 17 écrans parcourus, boutons cliqués : aucun code exécuté (`EN=1` pour l'anglais, `ERRS=1` pour voir les erreurs JS).
- `node tests/simulation/rappels-charge-check.js` : un compte surchargé ne fausse pas les rappels des autres (vrai code de `send-reminders`, sans navigateur).
