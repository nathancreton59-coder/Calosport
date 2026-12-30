# Publication du dessin animé « résolutions » (remplace l'ancien Reel `resolution` de `calendrier.md`)

Accord de Nathan le 29 déc. 2026 : publier le mardi 29 décembre 2026 à 18 h 30 (heure de Paris) sur Instagram calosport.fr (17841409351237382). Une seule fois, jamais l'ancienne vidéo.

1. `get_action_history` : si une vidéo « résolutions » est déjà publiée, ne rien faire.
2. Vidéo `calosport-reel-resolution.mp4` (38,5 s, 1080 × 1920, 1156 images) et `calosport-reel-resolution-couverture.png` dans le dossier de travail `anime2`. Absentes ? Les refaire en 2 minutes :
   `python3 -m venv <dossier>/ve && <dossier>/ve/bin/pip install "earshot @ git+https://github.com/Leonxlnx/earshot@613c86743cc912c1dbbbf7a8c54ac472184b5b05" soundfile scipy numpy`, puis
   `EARSHOT=<dossier>/ve/bin/python bash outils/reel/histoire/fabriquer.sh <dossier>/anime2`, et regarder des images de toute la vidéo avant de publier. Les voix sont déjà dans `voix/`.
3. `instagram_upload_video` et `instagram_upload_image` (envoi par curl), puis `instagram_create_video_post` (video_url, cover_url, share_to_feed, `is_ai_generated: true`, légende ci-dessous). L'étiquette « Infos IA » est demandée par Nathan (29 déc.) et ne peut pas être ajoutée après coup : ne pas l'oublier.
4. Réponse floue ou délai dépassé : vérifier l'historique avant toute nouvelle tentative. En cas d'échec : le dire à Nathan, ne rien publier d'autre à la place.

Légende :

On connaît tous quelqu'un qui a dit ça l'année dernière. 😇
Envoie-lui, cette fois avec un plan.

Gratuit, lien en bio.

Voix de synthèse.

#bonnesresolutions #nouvelleannee #motivation #sport #programmesport #calosport

**Publié le 29 déc. 2026 à 18 h 32** (https://www.instagram.com/reel/DhinvJMOe-p/, publication 18128557025604853, étiquette « Infos IA » demandée à l'envoi). Ne pas republier.
- L'envoi de la vidéo peut répondre « Windsor.ai is keeping as many uploaded videos as it can » : attendre une minute et renvoyer au même lien.
