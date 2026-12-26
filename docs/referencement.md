# Référencement de Calosport (chantier 87)

État au 26 décembre 2026. But : que Google comprenne bien https://calosport.fr et puisse le proposer.
Personne ne peut garantir une position dans Google. Un site tout neuf met du temps à apparaître, et les premières places sont tenues par des sites installés depuis longtemps.

## 0. Nathan : ce que tu dois faire (liste courte)

Le détail de chaque étape est en partie 2. Tu peux demander à Claude de t'accompagner pas à pas.

- [ ] **1. Google** : ouvrir Search Console, choisir « Domaine », taper `calosport.fr`, copier le texte donné (5 min)
- [ ] **2. OVH** : ajouter une entrée TXT avec ce texte, sans toucher aux autres lignes (5 min)
- [ ] **3. Google** : cliquer sur « Valider » (jusqu'à 24 h d'attente si ça ne passe pas tout de suite)
- [ ] **4. Google** : envoyer le plan du site `https://calosport.fr/sitemap.xml`, puis demander l'indexation des pages publiques
- [ ] **5. www** : ouvrir `www.calosport.fr` et vérifier qu'on arrive sur le site
- [ ] **6. Relire** les trois nouvelles pages (programmes, chrono, étirements) et dire « mets en ligne » ou non
- [ ] **7. Plus tard** : faire relire le calculateur et les recettes par un diététicien

## 1. Où on en est

- **Partie technique : en ligne (vérifié dans la nuit du 26 au 27 décembre 2026).** Vérifié sur le site : un robot réglé en anglais arrive sur la page de bienvenue en français. La bienvenue pèse 99 Ko au lieu de 190.
- **Cinq pages publiques : mises en ligne le 27 décembre 2026** avec l'accord de Nathan (partie 4).
- **Trois pages de plus, prêtes mais pas en ligne** : programmes de musculation, chrono Tabata / HIIT / EMOM, étirements.
- **Aide** : ses questions sont maintenant lisibles aussi par les robots sans JavaScript (pas encore en ligne).

**À décider par Nathan**
- Faire relire le calculateur et les recettes par un diététicien : prudent, pas obligatoire.
- Plus tard : viser aussi l'anglais ? Il faudrait des adresses séparées. Conseil : attendre les premiers résultats.

## 2. À faire par Nathan, pas à pas

Tout peut se faire dès maintenant. Les noms des boutons peuvent changer un peu.

### Étape 1 : déclarer le site à Google (Search Console, gratuit)
1. Ouvre https://search.google.com/search-console et connecte-toi avec ton compte Google.
2. Choisis « Domaine » (pas « Préfixe de l'URL ») et tape `calosport.fr`.
3. Google affiche un texte qui commence par `google-site-verification=`. Copie-le et laisse la page ouverte.

### Étape 2 : prouver que le domaine est à toi (chez OVH)
1. Connecte-toi à l'espace client OVHcloud.
2. Va dans « Web Cloud », puis « Zones DNS » (ou « Noms de domaine »), puis `calosport.fr`.
3. Clique sur « Ajouter une entrée », puis choisis **TXT**.
4. Laisse « Sous-domaine » **vide** et colle le texte de Google dans la valeur.
5. Vérifie le résumé et valide. **Ne modifie et ne supprime aucune autre ligne** : elles font marcher le site et les mails.
6. Reviens chez Google et clique sur « Valider ». Si ça échoue, réessaie plus tard : la prise en compte peut demander jusqu'à 24 heures.
7. Laisse cette ligne en place ensuite.

### Étape 3 : donner la liste des pages
1. Dans Search Console, menu « Sitemaps », entre `https://calosport.fr/sitemap.xml` et envoie.
2. Dans la barre du haut, colle `https://calosport.fr/bienvenue.html`, puis « Demander une indexation ». Fais pareil pour `calculateur-calories.html`, `recettes-sportives.html`, `calcul-1rm.html`, `allures-course.html` et `carnet-musculation.html`. Une seule fois par page suffit.
3. Clique aussi sur « Tester l'URL en direct » et regarde l'image de la page : elle doit être **en français**. C'est le contrôle que je ne peux pas faire d'ici.

### Étape 4 : vérifier www
Ouvre `https://www.calosport.fr`. Tu dois arriver sur `https://calosport.fr`. Je n'ai pas pu le tester d'ici. Si ça ne marche pas, dis-le à Claude avant de toucher à la zone DNS : il manque sans doute une ligne `www` de type CNAME vers `nathancreton59-coder.github.io.`

### Étape 5 : Bing (facultatif)
https://www.bing.com/webmasters propose d'importer le site depuis Search Console.

### Ensuite
- Une fois par mois, regarde « Performances » : les mots réellement tapés par les gens et le nombre d'affichages. C'est la meilleure source pour choisir les pages suivantes.
- Mets le lien `https://calosport.fr` là où tu es déjà présent (profils, club, salle). Ne jamais acheter de liens ni d'avis.

## 3. Audit technique

| Sujet | Constat | Fait dans ce chantier |
|---|---|---|
| **Langue vue par les robots** | Le site suit la langue du navigateur. Avec un navigateur réglé en anglais, comme le sont souvent les robots, tout s'affichait en anglais. Google pouvait donc classer Calosport comme un site anglais. | `i18n.js` : les robots des moteurs voient la page d'origine, en français. Rien ne change pour les visiteurs. |
| **Page principale** | `calosport.fr` ouvre l'accueil de l'appli, qui envoie vers `bienvenue.html` en JavaScript. Google suit ce type de renvoi, mais préfère ceux du serveur, impossibles à régler ici chez GitHub Pages. | Les deux pages désignent `bienvenue.html` comme adresse officielle. Renvoi inchangé. |
| **Titre** | « Calosport : calories, repas et séances de sport » ne reprenait pas les mots cherchés. | « Calosport : compteur de calories et carnet de sport gratuit » (onglet et Google seulement). |
| **Pages privées** | Rien n'empêchait leur apparition dans Google. | `noindex` sur les pages de l'appli, la connexion et l'inscription. Jamais sur `index.html`. |
| **robots.txt, plan du site** | Absents (erreur 404). | Créés. |
| **Adresses en double** | `/aide` et `/aide.html` affichent la même page. | Adresse officielle indiquée sur chaque page publique. |
| **Aperçu de partage** | Petite icône carrée. | Image 1200 × 630 `calosport-partage.jpg`, aussi pour le partage du code ami. |
| **Données structurées** | Aucune. | Nom du site et type d'application, gratuite. Sans note ni avis, puisqu'il n'y en a pas : Google n'affichera donc pas d'étoiles. |
| **Vitesse** | Bienvenue : 190 Ko, dont 92 Ko de dictionnaire anglais inutile en français. Texte principal affiché en 1,6 à 1,9 s sur un téléphone lent simulé, sans décalage de l'écran. | Dictionnaire chargé seulement en anglais sur cette page : environ moitié moins à télécharger. |
| **Ancienne adresse** | `nathancreton59-coder.github.io/Calosport/…` renvoie bien vers la même page de calosport.fr (renvoi définitif 301). | Rien à faire. |
| **Adresse inexistante** | Page d'erreur de GitHub, en anglais, sans lien. | `404.html` : message en français et liens utiles. |
| **Notes de travail** | `docs/`, `CLAUDE.md` et les tests s'ouvraient sur calosport.fr. | `_config.yml` les retire du site publié. Le dépôt, lui, reste public. |
| **http → https** | Renvoi définitif 301. | Rien à faire. |

Limites qui restent :
- La page de bienvenue tient sur un écran : elle contient peu de texte. Elle répondra surtout à la recherche « Calosport ». Pour les autres recherches, il faut des pages dédiées (partie 4).
- Les textes légaux sont affichés par du JavaScript. Google sait les lire, d'autres robots non. Sans gravité : personne ne cherche ces pages.

**Pour la coordination**
- Nouvelle page publique : l'ajouter à `sitemap.xml` et à `PUBLIC` dans `tests/simulation/referencement-check.js`, avec titre, description et `canonical`. Nouvelle page privée : `<meta name="robots" content="noindex">`. Ne jamais bloquer une page privée dans `robots.txt` : le robot ne verrait plus le `noindex`.
- `_config.yml` : essayé avec Jekyll 3.10. Seuls `CLAUDE.md`, `README.md`, `docs`, `tests`, `supabase` et `outils` disparaissent du site construit. À vérifier après publication : `https://calosport.fr/CLAUDE.md` doit donner une erreur 404, et l'appli doit s'ouvrir.
- `outils/pages-publiques.js` fabrique les programmes, le chrono, les étirements, le texte de l'aide pour les robots et le menu du bas. Le relancer après une modification de `sport-programs.js`, `mobility.js`, `interval-timer.js`, `aide-data.js` ou des styles `.it-*` de `sport.css`.
- Une des douze recettes publiques modifiée dans `recettes-data.js` : relancer `node outils/recettes-publiques.js`. Programme full body, calcul des calories ou des allures modifié : corriger les tableaux des pages publiques. `referencement-check.js` échoue tant que ce n'est pas fait.
- `sport-programs.js` : un programme porte entre parenthèses le nom d'une autre application (« 5×5 (…) »), contraire à la consigne. Les pages publiques n'en parlent pas. À renommer en gardant la reconnaissance des séances déjà enregistrées.

## 4. Les pages publiques

### Ce que les gens cherchent
Je n'ai trouvé **aucun volume de recherche fiable** librement accessible : il n'y a donc pas de chiffre ici. J'ai regardé quels types de pages sortent pour chaque recherche. Cela montre qu'une demande existe et ce que les gens attendent, pas combien ils sont. Ces recherches ont été faites avec un outil basé aux États-Unis : l'ordre peut différer en France.

| Recherche | Ce qui sort surtout | Conclusion |
|---|---|---|
| compteur de calories gratuit | Fiches de magasins d'applications, grandes marques | Très disputé : pas la première cible |
| carnet de musculation gratuit | Fiches de magasins d'applications, un carnet à imprimer d'une académie | Disputé, mais le carnet à imprimer est une piste |
| calculer ses besoins caloriques, macros, prise de masse, sèche | Calculateurs et articles de sites de toutes tailles | Bonne cible : l'appli a déjà le calcul |
| recettes protéinées avec calories et macros | Blogs et marques, valeurs parfois absentes | Bonne cible : 52 recettes déjà chiffrées |
| calcul 1RM | Beaucoup de petits calculateurs | Possible, page simple |
| allure de course, VMA, 10 km, semi | Calculateurs de sites de course | Possible, page simple |
| programme full body débutant, 3 séances | Grandes enseignes, salles, blogs | Plus difficile |

### Ce qui est écrit

Toutes ces pages s'ouvrent sans compte. Leur texte se lit sans JavaScript. Elles n'envoient rien, ne suivent pas les visiteurs et ont un lien vers l'inscription. Elles sont en français seulement.

| Page | Recherches visées | Contenu |
|---|---|---|
| `calculateur-calories.html` | calcul besoins caloriques, calculer ses macros, calories sèche ou prise de masse | Le vrai calcul de l'appli, la méthode, des exemples, les limites. Adultes seulement. |
| `recettes-sportives.html` | recette protéinée, recette prise de masse, petit-déjeuner protéiné | Douze recettes complètes, avec calories et macros par part. |
| `calcul-1rm.html` | calcul 1RM, charge maximale développé couché | Le calcul, le tableau des pourcentages, la sécurité. |
| `allures-course.html` | calcul allure course, VMA, temps semi selon 10 km | Allures d'entraînement et temps estimés jusqu'au marathon. |
| `carnet-musculation.html` | carnet de musculation à imprimer, programme full body débutant | Trois fiches A4 à imprimer et le programme full body de l'appli. |

| `programmes-musculation.html` (à valider) | programme push pull legs, upper lower, 5×5 | Les programmes de l'appli, comment choisir. |
| `chrono-intervalles.html` (à valider) | chrono tabata, minuteur HIIT, EMOM en ligne | Le chrono de l'appli, utilisable sans compte. |
| `etirements.html` (à valider) | étirements après musculation, routine mobilité | Les six routines de l'appli, 28 mouvements expliqués. |

La page de bienvenue mène au calculateur et aux recettes, et chaque page mène à toutes les autres.

### Et ensuite ?

Attendre 2 à 3 mois et regarder dans Search Console quelles recherches font apparaître chaque page. Selon le résultat :
- **les recettes sont vues** : une adresse par recette, avec de vraies photos prises par Nathan. Google en exige une pour ses encadrés de recettes ;
- **le carnet est vu** : d'autres programmes et d'autres fiches ;
- **une page n'est jamais vue** : l'améliorer avant d'en écrire une autre.

Huit pages suffisent pour commencer : chacune est un outil ou un contenu que l'appli possède déjà. À éviter : des dizaines de pages presque identiques (une par aliment, une par exercice), des textes sans outil ni contenu propre, et des comparatifs d'applications.

## 5. Sources

Consultées par un outil de recherche, qui donne des extraits ; les pages n'ont pas pu être ouvertes en entier.
- Renvois : https://developers.google.com/search/docs/crawling-indexing/301-redirects
- `noindex` et `robots.txt` : https://developers.google.com/search/docs/crawling-indexing/block-indexing
- Pages selon la langue : https://developers.google.com/search/docs/specialty/international/locale-adaptive-pages et https://developers.google.com/search/blog/2015/01/crawling-and-indexing-of-locale
- Nom du site : https://developers.google.com/search/docs/appearance/site-names
- Règles des données structurées : https://developers.google.com/search/docs/appearance/structured-data/sd-policies
- Recettes : https://developers.google.com/search/docs/appearance/structured-data/recipe
- Valider un domaine : https://support.google.com/webmasters/answer/9008080?hl=fr
- Demander une nouvelle lecture : https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl?hl=fr
- Ligne TXT chez OVH : https://docs.ovhcloud.com/fr/guides/web-cloud/domains/dns-zone-txt-record-creation
- www chez GitHub Pages : https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- Carnet à imprimer (académie de Lyon) : https://eps.enseigne.ac-lyon.fr/spip/IMG/article_PDF/MUSCU-CARNET-COMPLET_a1475.pdf
- Mesures de vitesse et de renvois : faites le 26 décembre 2026 sur le site en ligne (téléphone 390 px, réseau 1,6 Mb/s, processeur ralenti 4 fois). Ce ne sont pas des mesures de vrais visiteurs.
