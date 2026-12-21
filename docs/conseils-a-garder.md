# Conseils à garder (3 vidéos vues par Nathan, 21 déc. 2026)

Demande de Nathan : garder ces conseils au cas où Calosport serait concerné un jour.
**À relire avant tout chantier qui touche à un cas de la colonne « Quand ».**
Vidéos regardées image par image (textes affichés), sans le son. La colonne « Que faire » est notre traduction pour Calosport.

## 1. Sécurité : ce qu'un pirate essaie (14 points)

| # | Ce qu'il essaie | Quand | Que faire |
|---|---|---|---|
| 1 | Taper `/admin` | Si une page admin est créée | Vérifier le rôle côté serveur, pas seulement cacher la page |
| 2 | Changer l'identifiant dans l'adresse | Toujours (chaque nouvelle table ou fonction) | RLS par propriétaire + contrôle `auth.uid()` |
| 3 | Clé d'API visible dans le navigateur | Dès qu'un service payant ou privé est branché | Clé secrète seulement dans une Edge Function |
| 4 | Modifier le prix | Paiement (Calosport+, dons) | Le prix vient du serveur, jamais de la page |
| 5 | Commander −1 article | Paiement ou quantités | Refuser les valeurs négatives ou absurdes côté serveur |
| 6 | Simuler un paiement | Paiement | Activer l'offre seulement après confirmation signée du prestataire (webhook) |
| 7 | Utiliser un code promo 100 fois | Codes promo, parrainage | Usage unique par compte, compté côté serveur |
| 8 | S'inscrire comme admin | Si des rôles existent (admin, coach) | Rôle jamais choisi ni modifiable par l'utilisateur |
| 9 | Deviner le code de connexion | Connexion par code, mot de passe oublié (chantier 30) | Limiter les essais, code court en durée, Turnstile (chantier 31) |
| 10 | Dire à l'IA d'ignorer ses consignes | Si une IA est ajoutée | Aucun secret ni droit spécial donné à l'IA, limiter l'usage |
| 11 | Mettre un script dans le pseudo | Toujours (tout texte affiché) | `escHtml()` ; test `tests/simulation/xss-check.js` |
| 12 | Envoyer un faux fichier | Tout envoi de fichier | Types et taille limités sur le stockage |
| 13 | Trouver le `.env` dans git | Toujours | Aucun secret dans le dépôt |
| 14 | Envoyer une requête à la base (`DROP TABLE`) | Toute nouvelle fonction SQL | Pas de SQL construit avec du texte de l'utilisateur |

## 2. Page de tarifs (6 points)

Seulement si Nathan relance Calosport+ (en pause : ne pas le relancer nous-mêmes).

1. Montrer seulement les fonctionnalités les plus importantes, le détail dans un tableau comparatif.
2. Prix grand et lisible.
3. Une seule offre mise en avant (« Le plus choisi »), sans multiplier les étiquettes. Ne l'écrire que si c'est vrai.
4. Choix mensuel / annuel bien visible, avec l'économie affichée.
5. Boutons clairs qui disent ce qui se passe (« Créer mon compte », « Essayer 14 jours »), pas « Commencer » partout.
6. Rassurer sous les offres (paiement sécurisé, sans engagement, remboursement) : seulement ce qui est réellement proposé.

## 3. Ergonomie (10 points)

À regarder pour chaque nouvel écran.

1. Une petite pulsation pour confirmer une action.
2. Agrandir l'élément touché au lieu de le remplacer.
3. Changer d'icône avec un léger flou.
4. Un effet élastique au bout d'une liste.
5. Révéler une image avec un masque plutôt qu'un simple fondu.
6. Un seul point focal : le fond s'efface derrière une fenêtre.
7. Action fréquente = moins d'animation, voire aucune.
8. Loi de Fitts : boutons importants gros et proches (chez nous : 36 px au moins).
9. Loi de Hick : peu de choix à la fois.
10. Seuil de Doherty : réponse en moins de 400 ms, afficher le résultat sans attendre le serveur.

Toujours respecter `prefers-reduced-motion` pour les animations.
