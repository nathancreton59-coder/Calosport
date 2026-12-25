# Chantier 85 : ranger les pages trop longues (modèle A « onglets », choisi par Nathan le 25 déc. 2026)

Principe : ce qui sert tous les jours en haut, le reste dans des onglets. **Rien n'est supprimé.** Aspect de l'appli inchangé (mêmes cartes,
couleurs, polices) ; barre d'onglets comme celle de Nutrition / Recettes (≥ 44 px, `role="tablist"`, flèches du clavier, tient à 360 px).

## Sport (4 écrans aujourd'hui)
- **Ma séance** (par défaut) : séance du jour, exercices, activité de la semaine et compteurs, récupération (muscles fatigués seulement, « Voir la carte du corps » et « Signaler une douleur » pour le reste), historique.
- **Programmes** : créer mon programme, préconstruits, chrono d'intervalles, étirements et mobilité.
- **Résultats** : mes records, objectifs de force, tests de forme, zones de course.

## Progression (9,2 écrans aujourd'hui)
- **Corps** (par défaut) : poids, mesures, masse grasse, photos, lettre à moi-même.
- **Sport** : entraînements, charge par exercice, volume par muscle, forme avant la séance, bilan mensuel.
- **Habitudes** : calendrier de régularité, tendances, meilleure semaine, poids et habitudes, calories.
- **Succès** : niveau, quêtes, succès (prochains d'abord, « Voir les 30 succès » pour la liste entière).
- Mode « nutrition seulement » ou « sport seulement » : pas d'onglet vide.

## Nutrition (4,6 écrans aujourd'hui)
- **Mon jour** (par défaut) : date, anneau et macros côte à côte (compact), repas du jour (un repas vide tient sur une ligne avec « ＋ » ; un repas rempli garde toutes ses actions), protéines manquantes, suggestion.
- **Raccourcis** : recopier un jour, mes repas, repas habituels, plats préparés, boissons et caféine.
- **Compléments** : inchangé (`?tab=supplements` doit continuer à marcher).
- Les repas habituels du jour restent proposés dans « Mon jour », au bon repas.

## Pages à raccourcir sans onglets
- **Réglages** (7,4 écrans) : liste courte de rubriques qui s'ouvrent. **Recettes** (9,5) : 10 recettes puis « Voir plus ». **Objectifs** (3,7) : réglages avancés repliés. **Accueil** (3,3) : blocs plus compacts, sans rien cacher d'important.

## À ne pas casser
- Liens et raccourcis vers une partie précise : `search-index.js` / `search.js` (`show`, `click`, `opens`), `tuto.js`, `aide-data.js`, `?start=1`, `?tab=`, ancres `#diet`…, notifications, icône de l'appli : l'onglet ou la rubrique doit s'ouvrir tout seul.
- Un graphique dessiné dans un onglet caché a une largeur nulle : le dessiner à l'ouverture de l'onglet.
- Retour arrière / rechargement : rester sur le même onglet pendant la visite. Changer d'onglet remonte en haut du contenu.
- Mode hors ligne, texte agrandi, contrastes, français et anglais, clair et sombre, tests existants (à adapter sans les affaiblir).
