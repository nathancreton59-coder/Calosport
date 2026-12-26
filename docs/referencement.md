# Référencement de Calosport (chantier 87)

État au 26 décembre 2026. But : que Google comprenne bien https://calosport.fr et puisse le proposer.
Personne ne peut garantir une position dans Google. Un site tout neuf met du temps à apparaître, et les premières places sont tenues par des sites installés depuis longtemps.

## 1. À décider par Nathan

**Quelles pages publiques créer ?** (détail en partie 4, aucune n'est écrite)

Mon conseil : commencer par **deux pages**, A (calculateur de calories) et B (recettes), attendre 2 à 3 mois de chiffres dans Search Console, puis choisir la suite.

Autres choix, moins pressés :
- **Anglais** : aujourd'hui, seul le français peut apparaître dans Google. Pour viser aussi l'anglais, il faudrait des adresses séparées. Conseil : plus tard.
- **Notes de travail en ligne** : le dossier `docs/` et `CLAUDE.md` s'ouvrent sur calosport.fr. Les robots sont maintenant priés de ne pas les lire. Pour les retirer vraiment du site, voir « Pour la coordination » en partie 3.

## 2. À faire par Nathan, pas à pas

À faire **après la mise en ligne** de ce chantier. Les noms des boutons peuvent changer un peu.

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
2. Dans la barre du haut, colle `https://calosport.fr/bienvenue.html`, puis « Demander une indexation ». Une seule fois suffit.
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
| **http → https** | Renvoi définitif 301. | Rien à faire. |

Limites qui restent :
- La page de bienvenue tient sur un écran : elle contient peu de texte. Elle répondra surtout à la recherche « Calosport ». Pour les autres recherches, il faut des pages dédiées (partie 4).
- L'aide et les textes légaux sont affichés par du JavaScript. Google sait les lire, d'autres robots non.
- Une adresse inexistante affiche la page d'erreur de GitHub, en anglais. Une page `404.html` en français serait un petit plus.

**Pour la coordination**
- Nouvelle page publique : l'ajouter à `sitemap.xml` et à `PUBLIC` dans `tests/simulation/referencement-check.js`, avec titre, description et `canonical`. Nouvelle page privée : `<meta name="robots" content="noindex">`. Ne jamais bloquer une page privée dans `robots.txt` : le robot ne verrait plus le `noindex`.
- Proposition non appliquée, car non testable ici : un fichier `_config.yml` contenant `exclude: [CLAUDE.md, README.md, docs, tests, supabase]` retirerait ces fichiers du site publié. Le dépôt resterait public.
- `sport-programs.js` : un programme porte entre parenthèses le nom d'une autre application (« 5×5 (…) »), contraire à la consigne. À renommer avant toute page publique sur les programmes, en gardant la reconnaissance des séances déjà enregistrées.

## 4. Pages proposées (rien n'est écrit)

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

### Pages, par ordre conseillé

**A. Calculateur de calories et de macros** — `calculateur-calories.html`
- Pour : « calcul besoins caloriques », « calculer ses macros », « calories prise de masse / sèche ».
- Contenu : le vrai calcul de l'appli, sans compte et sans rien envoyer ; la formule expliquée ; ses limites ; puis « Garder ces objectifs dans Calosport ».
- Déjà là : `nutrition-calc.js`, avec ses protections (mineurs, poids trop bas, planchers).
- Attention : rester sur une estimation, jamais un conseil médical. Relecture par un diététicien souhaitable.

**B. Recettes pour sportifs** — `recettes-sportives.html`, puis une adresse par recette si ça prend
- Pour : « recette protéinée », « recette prise de masse », « petit-déjeuner protéiné ».
- Contenu : une dizaine de recettes complètes pour commencer, avec calories et macros par part.
- Déjà là : 52 recettes et leurs calculs dans `recettes-data.js`.
- Attention : il n'y a pas de photos. Google en exige une pour ses encadrés de recettes ; sans photo, la page apparaît comme un résultat normal. Relecture par un diététicien souhaitable.

**C. Calculateur de charge maximale (1RM)** — `calcul-1rm.html`
- Contenu : charge et répétitions → estimation et tableau des pourcentages, avec rappel de sécurité.
- Déjà là : le calcul de `sport-history.js`. La page la plus rapide à faire.

**D. Allures de course** — `allures-course.html`
- Contenu : un temps sur 3, 5, 10 km ou semi → allures d'entraînement et temps estimés.
- Déjà là : `run-zones.js`.

**E. Carnet de musculation à imprimer** — `carnet-musculation.html`
- Contenu : une feuille vierge à imprimer, un programme full body, et la version dans l'appli.
- Déjà là : `sport-programs.js`. À faire après C.

À éviter : des dizaines de pages presque identiques (une par aliment, une par exercice), des textes sans outil ni contenu propre, et des comparatifs d'applications.

Règles pour chaque page : lisible sans compte et sans JavaScript, un seul sujet, un lien vers l'inscription, un lien discret depuis la bienvenue ou l'aide (à placer sans casser l'écran unique).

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
