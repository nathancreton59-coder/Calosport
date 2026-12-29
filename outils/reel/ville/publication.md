# Reel « Dans ma ville » (dessin animé, 29 déc. 2026)

Demandé par Nathan (« Créer un réel dans le style dans ma ville »). **Pas encore autorisé à être publié : attendre son accord, avec le jour et l'heure.**

- Format : les vidéos « Dans ma ville, y'a un gars qui… », racontées d'un ton plat. Le conteur est le chat ; il est caché dans chaque tableau et se montre à la fin (de quoi donner envie de regarder une deuxième fois).
- L'appli n'apparaît que comme élément de l'histoire : l'encouragement de Léa (`cheers.js`) et le rappel de séance (`send-reminders`, réglable dès 6 h). Textes identiques à ceux de l'appli.
- Fabrication : `EARSHOT=<python avec earshot> bash outils/reel/ville/fabriquer.sh <dossier hors du dépôt>` (1 min 30) → `calosport-reel-dans-ma-ville.mp4` (41 s, 1080 × 1920) et sa couverture. Dessin et mixage : outils de `../histoire/`. Durées, voix et sous-titres : `temps.json`. Changer une voix : `prises.json` + `REEL=$PWD python ../histoire/voix.py <dossier des prises>`, puis replacer les « mots ». Textes et consignes : `repliques.json` (VoxCPM2, voix du chat inventée, aucune personne réelle).
- Publication : même marche à suivre que `../histoire/publication.md` (historique d'abord, une seule fois, `is_ai_generated: true`).

Légende proposée :

Et dans ta ville, y'a qui ? 👇
(Le chat est caché dans toutes les scènes. Tu l'avais vu ?)

Envoie ça à quelqu'un qui commence lundi.

Voix de synthèse.

#dansmaville #motivation #sport #humour #calosport
