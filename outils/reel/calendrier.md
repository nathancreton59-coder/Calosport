# Publication des Reels sur Instagram (compte calosport.fr, 17841409351237382)

Versions du 27 déc. 2026 (12 à 18 s) : plans dans `montage.json`, musique `musique.py` (Python avec le paquet `earshot`, voir `fabriquer.sh`). Publier uniquement celles-ci, jamais les versions d'avant.

Marche à suivre pour chaque Reel (`NOM`) :
1. Vérifier avec `get_action_history` et `get_data` (media_caption, media_permalink) qu'il n'est PAS déjà publié. S'il l'est : ne rien faire.
2. Vidéo et couverture : `<dossier de travail>/neuf/NOM/calosport-reel-NOM.mp4` et `-couverture.png`. Absentes ? Les refaire : serveur local
   (`python3 -m http.server 8765` à la racine), puis `REEL=NOM bash outils/reel/fabriquer.sh <dossier hors du dépôt>`, et regarder des images de toute la vidéo avant de publier.
3. `instagram_upload_video` + `instagram_upload_image` (envoi par curl), puis `instagram_create_video_post` (video_url, cover_url, share_to_feed, caption ci-dessous).
4. Délai dépassé ou réponse floue : ne jamais relancer sans avoir vérifié l'historique (risque de double publication).
5. Donner le lien à Nathan. En cas d'échec : le lui dire, ne pas publier un autre Reel à la place.

## roulette — PUBLIÉ le dimanche 27 décembre 2026 (ne pas republier)
Mets pause. Pas de triche. 🎰
Tu es tombé sur quoi ? Dis-le en commentaire.

Gratuit, lien en bio.

#onmangequoi #ideerepas #recettefacile #jeu #diner #calosport

## resolution — REMPLACÉ par le dessin animé d’une autre conversation (29 décembre) : ne pas publier cette version
On connaît tous quelqu'un qui a dit ça l'année dernière. 😇
Envoie-lui, cette fois avec un plan.

Gratuit, lien en bio.

#bonnesresolutions #nouvelleannee #motivation #sport #programmesport #calosport

## sms — samedi 2 janvier 2027, 11 h
Elles ont vu l'escalier. C'est non. 🦵
Envoie ça à quelqu'un qui marche bizarrement aujourd'hui.

Gratuit, lien en bio.

#legday #courbatures #squat #humourmuscu #musculation #calosport

## docu — mardi 5 janvier 2027, 18 h 30
« Plus qu'une série. » Il en restait 4. 🌾
Identifie le spécimen de ta salle.

Gratuit, lien en bio.

#salledesport #humourmuscu #musculation #documentaire #gymhumour #calosport

## crime — jeudi 7 janvier 2027, 18 h 30
Trois suspects. Un yaourt. Zéro remords. 🕵️
Envoie ça au suspect n° 1 de ta maison.

Gratuit, lien en bio.

#enquete #yaourt #frigo #humour #colocation #calosport

## courgette — dimanche 10 janvier 2027, 18 h
Elle avait toute la vie devant elle. 🥒
Envoie ça à quelqu'un dont le frigo est un cimetière.

Gratuit, lien en bio.

#antigaspi #humour #frigo #ideerepas #cuisinemaison #calosport

## match — mercredi 13 janvier 2027, 18 h 30
Score final : 3–2. 🏆 Et toi, qui a gagné aujourd'hui ?
Envoie la convocation à ton coéquipier.

Gratuit, lien en bio.

#motivation #flemme #sport #musculation #humoursport #calosport

## vol — samedi 16 janvier 2027, 11 h
Le vol Canapé → Salle a (encore) du retard. ✈️
Envoie sa carte d'embarquement à ton partenaire.

Gratuit, lien en bio.

#flemme #motivation #salledesport #humoursport #partenairedesport #calosport

## dico — mardi 19 janvier 2027, 18 h 30
« Plus qu'une ! » (Il en reste quatre.) 📖
Il dit quoi d'autre, ton pote de salle ?

Gratuit, lien en bio.

#potedesalle #humourmuscu #musculation #salledesport #gymhumour #calosport

## pixel — jeudi 21 janvier 2027, 18 h 30
Boss final : le canapé. 🎮
Joueur 2, à toi : envoie la manette à ton partenaire de salle.

Gratuit, lien en bio.

#retrogaming #pixelart #flemme #motivation #salledesport #calosport

## meteo — dimanche 24 janvier 2027, 18 h
Avis de tempête sur les cuisses. ⛈️ Escaliers fortement déconseillés.
Envoie ce bulletin à ton pote de séance jambes.

Gratuit, lien en bio.

#legday #courbatures #meteo #humourmuscu #musculation #calosport

## karaoke — mercredi 27 janvier 2027, 18 h 30
Karaoké de la séance jambes. 🎤 À toi de chanter.
Envoie ça à la personne qui chante faux entre deux séries.

Gratuit, lien en bio.

#karaoke #legday #squat #humourmuscu #musculation #calosport

## disques — samedi 30 janvier 2027, 11 h
87,5 kg en 3 secondes, tu l'avais ? 🏋️
Et 112,5 kg ? Ta réponse en commentaire, sans aide.

Gratuit, lien en bio.

#musculation #squat #salledesport #calculmental #defi #calosport

## bananes — mardi 2 février 2027, 18 h 30
Test d'attention : combien de bananes ? 🍌
Dis ton score en commentaire, et sois honnête pour la fin.

Gratuit, lien en bio.

#test #defi #concentration #jeu #fruits #calosport

## mois — vendredi 5 février 2027, 18 h 30
Ton mois de naissance choisit ta séance. 🎂
Commente ton mois. Et pardon à ceux de novembre.

Gratuit, lien en bio.

#moisdenaissance #defi #sportalamaison #miniseance #motivation #calosport

## journee — lundi 8 février 2027, 18 h 30
Une journée de repas en accéléré. ⏱️
Enregistre la vidéo et essaie demain, dès le petit-déjeuner.

Gratuit, lien en bio.

#journeedansmonassiette #ideerepas #nutrition #porridge #calories #calosport
