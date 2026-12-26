# Publication des Reels sur Instagram (compte calosport.fr, 17841409351237382)

Marche à suivre pour chaque Reel (`NOM`) :
1. Vérifier avec `get_action_history` et `get_data` (media_caption, media_permalink) qu'il n'est PAS déjà publié. S'il l'est : ne rien faire.
2. Vidéo et couverture : `<dossier de travail>/neuf/NOM/calosport-reel-NOM.mp4` et `-couverture.png`. Absentes ? Les refaire : serveur local
   (`python3 -m http.server 8765` à la racine), puis `REEL=NOM bash outils/reel/fabriquer.sh <dossier hors du dépôt>`, et regarder des images de toute la vidéo avant de publier.
3. `instagram_upload_video` + `instagram_upload_image` (envoi par curl), puis `instagram_create_video_post` (video_url, cover_url, share_to_feed, caption ci-dessous).
4. Délai dépassé ou réponse floue : ne jamais relancer sans avoir vérifié l'historique (risque de double publication).
5. Donner le lien à Nathan. En cas d'échec : le lui dire, ne pas publier un autre Reel à la place.

## resolution — mardi 29 décembre 2026, 18 h 30
On connaît tous quelqu'un qui a dit ça l'année dernière. 😇
Envoie-lui, cette fois avec un plan.

Gratuit, lien en bio.

#bonnesresolutions #nouvelleannee #motivation #sport #programmesport #calosport

## sms — samedi 2 janvier 2027, 11 h
Elles ont vu l'escalier. C'est non. 🦵
Envoie ça à quelqu'un qui marche bizarrement aujourd'hui.

Gratuit, lien en bio.

#legday #courbatures #squat #humourmuscu #musculation #calosport

## roulette — mardi 5 janvier 2027, 18 h 30
Mets pause. Pas de triche. 🎰
Tu es tombé sur quoi ? Dis-le en commentaire.

Gratuit, lien en bio.

#onmangequoi #ideerepas #recettefacile #jeu #diner #calosport

## match — jeudi 7 janvier 2027, 18 h 30
Score final : 3–2. 🏆 Et toi, qui a gagné aujourd'hui ?
Envoie la convocation à ton coéquipier.

Gratuit, lien en bio.

#motivation #flemme #sport #musculation #humoursport #calosport

## courgette — dimanche 10 janvier 2027, 18 h
Elle avait toute la vie devant elle. 🥒
Envoie ça à quelqu'un dont le frigo est un cimetière.

Gratuit, lien en bio.

#antigaspi #humour #frigo #ideerepas #cuisinemaison #calosport

## docu — mercredi 13 janvier 2027, 18 h 30
« Plus qu'une série. » Il en restait 4. 🌾
Identifie le spécimen de ta salle.

Gratuit, lien en bio.

#salledesport #humourmuscu #musculation #documentaire #gymhumour #calosport
