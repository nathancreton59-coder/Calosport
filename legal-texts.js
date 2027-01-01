// Calosport — textes légaux (politique de confidentialité, conditions d'utilisation, conditions de vente de Calosport+).
// Source unique : affichés dans les réglages, sur legal.html et sur l'écran d'accord.
// Pour modifier un texte, c'est ici, et il faut mettre à jour LEGAL_UPDATED.

const LEGAL_UPDATED = "29 décembre 2026";

// Vendeur de Calosport+ : la loi demande ces informations. À REMPLIR AVANT LE LANCEMENT (docs/calosport-plus.md), pour les deux langues.
const LEGAL_SELLER = {
  name: "[À COMPLÉTER : nom et prénom]",
  address: "[À COMPLÉTER : adresse postale]",
  siret: "[À COMPLÉTER : numéro SIRET]",
  phone: "[À COMPLÉTER : téléphone]",
  mediator: "[À COMPLÉTER : nom, adresse et site du médiateur de la consommation]",
};

const LEGAL_POLICY_HTML = `
  <p class="legal-date">Dernière mise à jour : ${LEGAL_UPDATED}</p>

  <h4>1. Qui est responsable de tes données</h4>
  <p>Calosport est édité par son créateur (« l'éditeur »), qui est le responsable du traitement de tes données. Son identité figure dans les <a href="legal.html#vente">conditions de vente</a>. Pour toute question ou pour exercer tes droits, écris à <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>.</p>

  <h4>2. Les données que Calosport enregistre</h4>
  <ul>
    <li><b>Compte</b> : adresse e-mail, mot de passe (enregistré sous forme chiffrée, illisible par l'éditeur), prénom, pseudo si tu en choisis un. Si tu te connectes avec Google : ton nom, ton adresse e-mail et ta photo de profil Google (pas de mot de passe).</li>
    <li><b>Profil</b> : sexe, âge, taille, poids, niveau d'activité, objectif, préférences d'unités, de langue, de thème et de rappels.</li>
    <li><b>Notifications</b> : si tu les actives, l'adresse technique d'abonnement de chaque appareil (fournie par ton navigateur) et l'historique des rappels envoyés sur les 7 derniers jours.</li>
    <li><b>Mails de conseils</b> : si tu coches la case (facultative, jamais cochée d'avance), ton choix, sa date et l'historique des mails envoyés.</li>
    <li><b>Nutrition</b> : repas, aliments et recettes que tu crées, repas favoris, hydratation, compléments, et si tu les indiques, tes allergies, intolérances ou régime (sans gluten, sans lactose, sans porc, sans fruits à coque ni arachide, sans œuf, sans poisson ni fruits de mer, végétarien), et si tu signales une erreur sur un aliment de la bibliothèque commune, ce signalement (aliment, ce qui est faux, valeurs que tu proposes, date).</li>
    <li><b>Sport</b> : séances, exercices, séries, charges, répétitions, ressenti (RPE), exercices favoris, ton objectif d'étirements par semaine, si tu en choisis un, et, si tu choisis de la noter au lancement d'une séance, ta <b>forme du jour</b> (sommeil, énergie et courbatures, chacun de 1 à 5) avec l'allègement éventuellement choisi, et si tu les signales, tes <b>douleurs ou blessures</b> (zone du corps, intensité, période). Si tu fais les tests de forme : leur date et leur résultat (nombre de pompes, sur les pieds ou sur les genoux, temps de gainage, distance courue en 12 minutes).</li>
    <li><b>Progression</b> : pesées, mensurations, photos de progression, sommeil, points d'expérience et succès, et, si tu choisis de le noter, ton <b>nombre de pas</b> par jour (saisi à la main, avec ton objectif ; Calosport ne se connecte ni à ton téléphone ni à ta montre pour le lire). Si tu actives la carte « Humeur du jour » : ton <b>humeur</b> de chaque jour noté (un niveau de 1 à 5 et la date, sans texte libre).</li>
    <li><b>Lettre à moi-même</b> : si tu en écris une, son texte, sa date, la condition d'ouverture (poids visé ou jour choisi) et la date où tu l'ouvres. Elle est enregistrée avec ton compte pour que tu la retrouves si tu changes de téléphone. Tes amis ne la voient jamais. Tu peux la supprimer à tout moment ; elle est aussi effacée avec ton compte.</li>
    <li><b>Social</b> : liste d'amis, réactions et commentaires, défis entre amis (nom du défi, type, dates, participants), séances à deux en direct (ami invité, séries validées pendant la séance commune, effacées à la fin), séances et programmes envoyés à un ami ou reçus d'un ami (nom, exercices, séries, répétitions, charges si tu choisis de les inclure), recettes envoyées à un ami ou reçues d'un ami (nom, parts, temps, ingrédients avec leurs quantités et valeurs nutritionnelles, étapes), liste de courses partagée avec des amis (articles de la liste : nom, quantité, rayon, coché ou non), encouragements envoyés à un ami ou reçus d'un ami (phrase choisie dans une liste, date, vu ou non), personnes que tu as bloquées (leur nom et leur pseudo au moment du blocage, la date ; visibles par toi seul, gardés jusqu'au déblocage ou à la suppression de l'un des deux comptes ; la personne n'est pas prévenue).</li>
    <li><b>Messages « Signaler »</b> : si tu nous écris depuis l'application, le type de message, ton texte, la date et, pour un bug, si tu laisses la case cochée, quelques informations techniques (version, page, navigateur, taille de l'écran, langue). Si tu signales une personne ou un commentaire depuis Social, nous enregistrons aussi la personne concernée et une copie du commentaire. La personne signalée n'est pas prévenue par Calosport et ne sait pas qui l'a signalée.</li>
  </ul>
  <p><b>Calosport+</b> (offre facultative) : si tu l'essaies, l'achètes ou le reçois en cadeau, nous enregistrons ta formule, les dates d'achat, de fin d'essai et de fin d'abonnement, et ton numéro de client chez Stripe, le prestataire de paiement. Dans la version gratuite, nous enregistrons les 12 recettes que tu choisis et la date de ton dernier échange. Si tu renonces à ton achat, nous gardons aussi ta déclaration (nom, adresse e-mail, date et heure). Calosport ne voit et n'enregistre jamais ton numéro de carte.</p>
  <p>Calosport n'enregistre que ce que tu saisis toi-même. Il n'y a ni publicité, ni traceur publicitaire, ni mesure d'audience, et tes données ne sont ni vendues ni cédées.</p>

  <h4>3. Des données de santé</h4>
  <p>Ton poids, tes mensurations, tes photos, ton sommeil, ta forme du jour avant les séances, ton humeur du jour, ton nombre de pas, tes résultats aux tests de forme, tes allergies ou intolérances alimentaires, tes douleurs ou blessures, croisés avec ton alimentation et ton activité, renseignent sur ton état de santé : la loi les considère comme des données sensibles. Calosport ne les traite qu'avec ton accord explicite, demandé séparément à la première utilisation. Tu peux retirer cet accord à tout moment dans Réglages → Confidentialité.</p>

  <h4>4. Pourquoi ces données sont utilisées</h4>
  <ul>
    <li>Te fournir le service : calcul de tes objectifs, suivi, historique, statistiques, rappels dans l'application et, si tu les actives, notifications sur ton appareil (base : exécution du service que tu as demandé ; pour les données de santé : ton accord explicite).</li>
    <li>Faire fonctionner les fonctions sociales, si tu ajoutes des amis (dont les défis entre amis et leur classement, les séances à deux en direct, l'envoi de séances, de programmes ou de recettes à un ami et la liste de courses partagée).</li>
    <li>Lire les messages que tu nous envoies avec « Signaler », corriger les problèmes, protéger les utilisateurs contre les abus et te répondre si tu le demandes (base : notre intérêt légitime à faire fonctionner l'application et à protéger ses utilisateurs).</li>
    <li>Si tu choisis Calosport+ : gérer ton essai, ton paiement, ton abonnement et tes demandes de remboursement (base : exécution du contrat), t'envoyer les e-mails prévus par la loi et garder les factures (base : obligation légale).</li>
    <li>T'envoyer des conseils et des nouvelles de Calosport par mail, seulement si tu l'as demandé (base : ton consentement). Pour choisir le bon mail, Calosport regarde seulement ton usage de l'appli (nutrition, sport ou les deux), ta langue, si une pause est en cours, si tu as déjà noté un repas ou une séance, et ta dernière visite. Tu peux arrêter à tout moment, en un clic en bas de chaque mail ou dans Réglages → Notifications.</li>
    <li>Assurer la sécurité et le bon fonctionnement de l'application.</li>
  </ul>
  <p>Aucune décision automatisée produisant un effet juridique n'est prise à partir de tes données. Les suggestions (objectif calorique, charge conseillée) sont de simples calculs indicatifs.</p>

  <h4>5. Qui peut voir tes données</h4>
  <ul>
    <li><b>Toi seul</b>, pour tes repas, ton poids, tes mensurations, ton sommeil, ton nombre de pas, ta forme du jour, ton humeur, tes résultats aux tests de forme, tes douleurs ou blessures, tes lettres à toi-même et tes photos.</li>
    <li><b>Les autres utilisateurs</b> qui recherchent ton pseudo voient ton pseudo et ton prénom. <b>Tes amis</b> voient en plus tes séances terminées (exercices, volume, durée, calories brûlées, records), ton niveau et tes points. Dans Réglages → Confidentialité, tu choisis ce que tes amis voient : tes séances, tes charges, tes records, ton niveau et tes points. Tu peux aussi cacher une séance précise : ses réactions et commentaires ne sont alors visibles que de toi. Ta série de semaines d'entraînement n'est montrée à tes amis que si tu l'actives. Une séance cachée compte toujours dans tes points et dans le score des défis que tu as acceptés. Nous enregistrons ces choix avec ton compte.</li>
    <li><b>Code ami :</b> un code tiré au hasard est créé pour toi. La personne à qui tu le donnes peut t'envoyer une demande d'ami et voit ton prénom et ton pseudo. Tu peux le changer à tout moment.</li>
    <li><b>Contre les abus :</b> nous gardons les demandes d'ami refusées (31 jours au plus) et la date de tes recherches d'amis (2 jours au plus), sans ce que tu as tapé.</li>
    <li><b>Commentaires :</b> ils sont visibles par le propriétaire de la séance et par ses amis. Lui et toi pouvez les supprimer.</li>
    <li><b>Les participants d'un défi</b> que tu as accepté voient ton prénom ou ton pseudo et ton <b>score</b> sur la durée du défi : nombre de séances terminées, nombre de jours où tu as noté au moins un repas, litres d'eau bus ou points gagnés, selon le type de défi. Seul ce nombre est partagé, jamais le détail de tes repas ou de tes séances. Tant que tu n'as pas accepté une invitation, personne ne voit ton score. Dans un défi d'équipe (2 contre 2 ou objectif commun), les participants peuvent ne pas être amis entre eux : ceux qui ne sont pas tes amis voient seulement ton prénom ou ton pseudo et ta part, un simple nombre. L'invitation te l'indique avant que tu acceptes. Le résultat est enregistré après la fin du défi ; si tu quittes le défi ou supprimes ton compte, ta part est effacée et seul le total du groupe ou des équipes peut rester, sans ton nom.</li>
    <li><b>L'ami que tu encourages</b> (bouton « 💪 Encourager ») voit ton prénom, ton nom ou ton pseudo, la phrase que tu as choisie dans une liste et la date. S'il a activé les notifications, il peut recevoir une notification avec ton prénom ou ton pseudo et cette phrase, affichable sur son écran verrouillé. Tu ne sais pas s'il l'a vue ni s'il a coupé ces notifications. Les encouragements sont effacés au bout de 8 jours au plus, si vous n'êtes plus amis, si l'un de vous bloque l'autre ou supprime son compte.</li>
    <li><b>L'ami avec qui tu fais une séance à deux en direct</b> voit, pendant cette séance seulement, les séries que tu valides (nom de l'exercice, charge et répétitions, ou durée et distance pour le cardio). Rien d'autre n'est partagé. Ces séries partagées sont effacées dès que la séance à deux se termine (l'un de vous la quitte ou la termine, ou au bout de 3 heures) ; tes séries restent dans ton historique, visible de toi seul.</li>
    <li><b>L'ami à qui tu envoies une séance ou un programme</b> (bouton « Envoyer à un ami ») reçoit une copie de son nom, de son type et de sa durée prévue, et pour chaque exercice : nom, muscle, temps de repos, séries et répétitions (ou durée et distance pour le cardio), et tes charges seulement si tu coches « Inclure mes charges ». Il voit aussi ton prénom ou ton pseudo. Rien d'autre n'est envoyé : ni tes notes, ni la date, ni ton poids, ni tes repas. Tu choisis à chaque fois le ou les amis destinataires, parmi tes amis acceptés. L'envoi est effacé dès que l'un de vous le supprime, au bout de 60 jours, si vous n'êtes plus amis ou si l'un de vous supprime son compte ; une séance que ton ami a copiée dans son Sport devient la sienne et reste dans son compte.</li>
    <li><b>L'ami à qui tu envoies une de tes recettes</b> (bouton « Envoyer à un ami » sur une de « Mes recettes ») reçoit une copie de son nom (et de sa version anglaise si tu l'as remplie), de son type, du nombre de parts, du temps de préparation, des étapes et, pour chaque ingrédient : nom, poids, calories, protéines, glucides et lipides. Il voit aussi ton prénom ou ton pseudo. Rien d'autre n'est envoyé : ni tes repas notés, ni ton poids, ni tes objectifs, ni tes allergies et régimes. Tu choisis à chaque fois le ou les amis destinataires, parmi tes amis acceptés. L'envoi est effacé dès que l'un de vous le supprime, au bout de 60 jours, si vous n'êtes plus amis ou si l'un de vous supprime son compte ; une recette que ton ami a copiée dans ses recettes devient la sienne et reste dans son compte.</li>
    <li><b>Les amis avec qui tu partages ta liste de courses</b> (page Recettes → « 🛒 Courses » → « Partager avec un ami ») voient les articles de cette liste (nom, quantité, rayon, coché ou non) et peuvent en cocher, en ajouter ou en retirer. L'ami qui t'invite voit ton prénom ou ton pseudo, et tu vois le sien ; les amis invités à une même liste ne voient pas les noms des autres invités, seulement leur nombre. Rien d'autre n'est partagé : ni ton plan de repas, ni tes objectifs, ni tes repas notés, ni ton poids. Tu choisis les amis invités parmi tes amis acceptés, et un ami ne voit la liste qu'après avoir accepté l'invitation. Le partage s'arrête dès que celui qui partage sa liste le décide (il garde la liste), qu'un ami la quitte (il retrouve sa propre liste, qui n'est jamais modifiée), que vous n'êtes plus amis ou que l'un de vous supprime son compte.</li>
    <li><b>L'éditeur</b> a un accès technique à la base de données pour la maintenance. Il s'engage à ne pas consulter tes données sans nécessité.</li>
    <li><b>Supabase</b>, le prestataire qui héberge la base de données et les photos, sur des serveurs situés dans l'Union européenne (Irlande). Supabase est une société américaine qui agit comme sous-traitant.</li>
    <li><b>Stripe</b>, seulement si tu achètes Calosport+ : ce prestataire de paiement (Stripe Payments Europe, Ltd., Irlande) reçoit ton adresse e-mail, un identifiant technique de ton compte, la formule choisie et les informations de paiement que tu saisis sur sa page. Il peut les traiter aussi hors de l'Union européenne, avec les garanties prévues par la loi, et il a ses propres obligations (lutte contre la fraude, comptabilité). Calosport ne lui envoie aucune donnée de suivi (repas, poids, séances).</li>
    <li><b>Brevo</b>, le prestataire français qui envoie les e-mails liés à ton compte (validation de ton inscription, changement de mot de passe, e-mails de Calosport+) et qui nous transmet par e-mail les messages que tu écris avec « Signaler ». Pour les e-mails du compte, il reçoit ton adresse e-mail et le contenu de ces messages. Si tu as demandé les mails de conseils, il reçoit aussi ton adresse e-mail et le texte de ces mails, le même pour toutes les personnes qui ont le même usage de l'appli. Pour « Signaler », il reçoit le contenu de ton message, le pseudo (ou le prénom) de la personne signalée et le commentaire concerné s'il y en a, et ton adresse e-mail seulement si tu demandes une réponse. Calosport n'y ajoute jamais tes données de suivi (repas, poids, séances). Ses serveurs sont situés dans l'Union européenne. Brevo agit comme sous-traitant.</li>
    <li><b>L'hébergeur du site</b>, GitHub, Inc. (88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis), reçoit, comme pour tout site web, ton adresse IP lorsque tu charges les pages.</li>
    <li><b>Google</b>, seulement si tu choisis « Continuer avec Google » : Google sait que tu te connectes à Calosport et nous transmet ton nom, ton e-mail et ta photo de profil. Calosport n'envoie aucune de tes données de suivi à Google.</li>
    <li><b>Le service de notifications de ton navigateur</b> (Google pour Chrome et Android, Apple pour Safari et iPhone, Mozilla pour Firefox), si tu actives les rappels : il achemine le texte du rappel jusqu'à ton appareil (par exemple « Pense à noter ton poids »), sans tes chiffres de poids ni tes repas. Seule exception : le rappel de compléments reprend le nom et la dose que tu as saisis (par exemple « Créatine (5 g) »), qui peuvent donc s'afficher sur ton écran verrouillé ; tu peux couper ce rappel dans Réglages → Notifications.</li>
    <li><b>Open Food Facts</b> reçoit le code-barres (et ton adresse IP) lorsque tu scannes un produit, pour en renvoyer les valeurs nutritionnelles. L'image de la caméra est analysée sur ton appareil et n'est pas envoyée.</li>
  </ul>
  <p>Si tu nous écris par e-mail ou avec « Signaler », nous recevons le contenu de ton message, et ton adresse si tu nous écris par e-mail ou si tu demandes une réponse. Nous les utilisons seulement pour te répondre, corriger le problème ou traiter le signalement, et nous les effaçons de notre boîte mail au plus tard un an après notre dernier échange. Notre boîte mail est hébergée par OVHcloud, une entreprise française. Notre ancienne adresse, hébergée par Google (Gmail), reste ouverte pour les messages qui y arrivent encore.</p>

  <h4>6. Ce qui est stocké sur ton appareil</h4>
  <p>Calosport n'utilise pas de cookies publicitaires. Ton navigateur conserve uniquement ce qui est nécessaire au fonctionnement : ta session de connexion, ton thème d'affichage, quelques réglages d'interface (rappels masqués, date du dernier ajustement d'objectif, langue, son du minuteur de repos, compteur d'étirements du mois, et temps de référence en course à pied si tu en saisis un ; ces deux derniers sont effacés quand tu te déconnectes), si tu appuies sur « Garder ce résultat » dans le calculateur de calories, tes réponses (sexe, poids, taille, âge, activité, objectif), pour préremplir ton inscription : elles sont effacées dès qu'elle est terminée, ou à ta première visite après 24 heures ; et, pour que l'application s'ouvre même sans réseau, une copie des pages du site.</p>
  <p><b>Mode hors ligne</b> : pour que tu puisses utiliser Calosport sans réseau (par exemple à la salle), ton navigateur garde aussi sur ton appareil une copie des dernières données que tu as consultées (repas, séances, pesées…) ainsi que les repas, séances, pesées et verres d'eau notés sans réseau (et, si tu partages une liste de courses, une copie de cette liste et les changements faits sans réseau), en attendant de les envoyer dès que la connexion revient. Cette copie reste sur ton appareil, n'est partagée avec personne et est effacée quand tu te déconnectes (Calosport te prévient si des éléments n'ont pas encore été envoyés) ou quand un autre compte se connecte sur le même appareil. Un message « Signaler » écrit sans réseau est gardé de la même façon jusqu'à son envoi.</p>
  <p><b>Prix de ta liste de courses</b> : si tu notes le prix d'un article, il est gardé uniquement sur ton appareil, avec le nom de l'article. Il n'est envoyé ni à Calosport ni à tes amis. Il reste sur l'appareil quand tu te déconnectes ; il est effacé si un autre compte s'y connecte, si tu fermes la session à distance ou si tu supprimes ton compte depuis cet appareil.</p>
  <p><b>Suivi du cycle</b> (facultatif, coupé au départ) : si tu l'actives, les dates de règles que tu notes sont gardées uniquement sur ton appareil. Elles ne sont envoyées ni à Calosport ni à personne d'autre, et Calosport ne peut ni les lire ni les récupérer. Elles sont effacées quand tu te déconnectes (Calosport te prévient avant), si un autre compte se connecte sur l'appareil, si ta session est fermée à distance, si tu supprimes ton compte depuis cet appareil ou si tu appuies sur « Tout effacer » dans les Réglages. Si tu les enregistres dans un fichier, ce fichier n'est pas protégé et c'est toi qui le gardes. Ce suivi n'est ni un avis médical ni un moyen de contraception.</p>

  <h4>7. Combien de temps elles sont conservées</h4>
  <p>Tes données sont conservées tant que ton compte existe. Quand tu supprimes ton compte, elles sont effacées de façon définitive, photos comprises. Une douleur ou blessure que tu signales est effacée automatiquement après la date de fin que tu as choisie (au plus tard le surlendemain), ou dès que tu appuies sur « C'est passé ». Une liste de courses partagée est effacée du serveur dès que le partage s'arrête ; celui qui l'a partagée la garde dans sa propre liste. Un signalement d'erreur sur un aliment est lié à ton compte, lu seulement par l'éditeur pour vérifier l'aliment, et effacé au bout de 12 mois ou avec ton compte. Un message envoyé avec « Signaler » est lié à ton compte dans notre base et effacé 90 jours après nous avoir été transmis par e-mail (6 mois au plus s'il n'a pas pu l'être), ou avec ton compte. Ton choix sur les mails de conseils et leur historique sont gardés tant que ton compte existe ; si tu arrêtes ces mails, ton refus est gardé pour ne plus t'écrire. Si la personne signalée supprime son compte, le lien avec elle et la copie de son commentaire sont effacés de notre base. Un compte resté inactif pendant deux ans pourra être supprimé par l'éditeur.</p>
  <p>Si tu as acheté Calosport+, les factures et les preuves de paiement sont gardées 10 ans, comme la loi l'impose, même si tu supprimes ton compte. L'état de ton abonnement dans Calosport est effacé avec ton compte ; seul le numéro de l'abonnement, sans lien avec toi, est gardé 90 jours au plus pour vérifier qu'il est bien arrêté.</p>

  <h4>8. Tes droits</h4>
  <p>Tu peux à tout moment :</p>
  <ul>
    <li><b>consulter et corriger</b> tes données directement dans l'application ;</li>
    <li><b>en obtenir une copie</b> : Réglages → Confidentialité → Exporter toutes mes données ;</li>
    <li><b>retirer ton accord</b> sur les données de santé : Réglages → Confidentialité ;</li>
    <li><b>arrêter les notifications</b> à tout moment : Réglages → Notifications ;</li>
    <li><b>tout effacer</b> : Réglages → Confidentialité → Supprimer mes données ;</li>
    <li>demander la limitation d'un traitement ou t'y opposer, en contactant l'éditeur.</li>
  </ul>
  <p>Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la CNIL (cnil.fr).</p>

  <h4>9. Sécurité</h4>
  <p>Les échanges avec l'application sont chiffrés. Chaque table de la base est protégée par des règles qui n'autorisent un utilisateur à lire et modifier que ses propres données. Les photos sont rangées dans un espace privé propre à chaque compte.</p>

  <h4>10. Mineurs</h4>
  <p>Calosport est réservé aux personnes de 15 ans et plus.</p>

  <h4>11. Évolution de cette politique</h4>
  <p>Cette politique peut évoluer. La date en haut de la page indique la version en vigueur. Si un changement modifie l'usage de tes données de santé, ton accord te sera redemandé.</p>
`;

const LEGAL_TERMS_HTML = `
  <p class="legal-date">Dernière mise à jour : ${LEGAL_UPDATED}</p>
  <h4>1. Ce qu'est Calosport</h4>
  <p>Calosport est une application de suivi de l'alimentation, des séances de sport et de la progression physique. Elle est proposée par son créateur (« l'éditeur »). L'essentiel est gratuit et sans publicité. Une offre payante et facultative, Calosport+, ajoute des outils : si tu l'achètes, les <a href="legal.html#vente">conditions de vente</a> s'appliquent aussi. En créant un compte, tu acceptes les présentes conditions.</p>

  <h4>2. Ton compte</h4>
  <p>Tu dois avoir au moins 15 ans pour créer un compte. Tu t'engages à fournir une adresse e-mail valide, à garder ton mot de passe confidentiel et à ne pas partager ton compte. Tu es responsable de ce qui est fait depuis ton compte. Préviens l'éditeur si tu penses que quelqu'un d'autre y a eu accès.</p>

  <h4>3. Calosport n'est pas un avis médical</h4>
  <p>Les objectifs caloriques, les estimations de dépense, les suggestions de charge, les programmes et les prévisions de poids sont des calculs automatiques à titre indicatif. Ils ne remplacent pas l'avis d'un médecin, d'un diététicien ou d'un professionnel du sport. Demande un avis médical avant de commencer un régime ou un programme d'entraînement, en particulier si tu as un problème de santé, si tu es enceinte ou si tu es mineur. Tu pratiques ton activité physique sous ta seule responsabilité. La proposition d'alléger une séance quand ta forme du jour est basse n'est qu'une aide : en cas de douleur forte ou qui dure, consulte un professionnel de santé.</p>
  <p>Les avertissements affichés quand tu signales une douleur ou une blessure (page Sport) sont un simple rappel fondé sur les muscles travaillés par chaque exercice : ce n'est ni un diagnostic ni un traitement. En cas de douleur forte, inhabituelle ou qui dure, arrête l'exercice et consulte un professionnel de santé.</p>
  <p>Les tests de forme (page Sport) servent seulement à te comparer à toi-même : ce ne sont pas des examens médicaux. Ils demandent un effort important : demande un avis médical avant de les faire si tu as une maladie du cœur ou de la tension, si tu es enceinte ou viens d'accoucher, ou si tu reprends après un long arrêt, une opération ou une blessure, et arrête-toi en cas de douleur ou de malaise.</p>
  <p>La carte « Humeur du jour » est un simple carnet personnel : ce n'est ni un test ni un diagnostic. Si tu notes plusieurs fois de suite l'humeur la plus basse, l'application affiche un message avec des contacts d'aide. Ce calcul se fait sur ton appareil et personne n'est prévenu. Calosport n'est pas un service d'urgence.</p>
  <p>Les filtres « Allergies et régimes » et la mention « Contient » des recettes sont établis d'après les ingrédients des recettes : c'est une aide, pas une garantie. Les produits du commerce peuvent contenir d'autres allergènes ou des traces. En cas d'allergie, vérifie toujours les étiquettes et suis l'avis de ton médecin.</p>

  <h4>4. Ce que tu peux et ne peux pas faire</h4>
  <p>L'application est réservée à un usage personnel. Tu t'engages à ne pas :</p>
  <ul>
    <li>tenter d'accéder aux données d'un autre utilisateur ou de contourner les protections de l'application ;</li>
    <li>perturber son fonctionnement, l'utiliser de façon automatisée ou en extraire les données en masse ;</li>
    <li>publier, dans ton pseudo, ton nom ou tes commentaires, un contenu insultant, haineux, à caractère sexuel, trompeur ou contraire à la loi ;</li>
    <li>harceler d'autres utilisateurs ou usurper l'identité de quelqu'un.</li>
  </ul>

  <h4>5. Fonctions sociales</h4>
  <p>Si tu choisis un pseudo, les autres utilisateurs peuvent te trouver en le recherchant et voient alors ton pseudo et ton nom. Quand tu acceptes une demande d'ami, cette personne voit tes séances terminées (exercices, volume, durée, calories brûlées, records), ton niveau et tes points, et peut y réagir ou les commenter. Tes repas, ton poids, tes mensurations, ton sommeil et tes photos ne sont jamais visibles par les autres. Tu peux retirer un ami à tout moment.</p>
  <p><b>Défis entre amis</b> : tu peux lancer un défi à tes amis (par exemple le plus de séances sur une semaine) ou accepter celui d'un ami. Les participants qui ont accepté voient le score de chacun (un simple nombre : séances, jours avec repas notés, litres d'eau ou points), jamais le détail. Tu peux refuser une invitation ou quitter un défi à tout moment ; celui qui a créé le défi peut le supprimer. Si tu supprimes ton compte, ta participation et les défis que tu as créés sont effacés.</p>
  <p><b>Séance à deux en direct</b> : pendant une séance, tu peux inviter un ami à s'entraîner « avec toi » à distance. S'il accepte, chacun de vous voit les séries que l'autre valide, en direct, jusqu'à la fin de la séance. Une invitation expire au bout de 15 minutes et une séance à deux au bout de 3 heures. Tu peux refuser une invitation ou quitter la séance à deux à tout moment ; quitter ou terminer ta séance y met fin pour vous deux, et les séries partagées sont alors effacées.</p>
  <p><b>Envoyer une séance ou un programme à un ami</b> : depuis le détail d'une séance ou un programme, tu peux en envoyer une copie à un ou plusieurs de tes amis acceptés (exercices, séries, répétitions, et tes charges seulement si tu le choisis). Ton ami la voit dans Social et peut la copier dans son Sport ; elle devient alors sa propre séance. N'envoie que des séances que tu as le droit de partager. Un envoi reçu peut être supprimé à tout moment ; il est effacé automatiquement au bout de 60 jours.</p>
  <p><b>Envoyer une recette à un ami</b> : depuis une de tes recettes (« Mes recettes » de la page Recettes), tu peux en envoyer une copie à un ou plusieurs de tes amis acceptés (nom, parts, temps, ingrédients avec leurs quantités et leurs valeurs nutritionnelles, étapes). Ton ami la voit dans Social et sur la page Recettes, et peut la copier dans ses recettes ; elle devient alors sa propre recette. N'envoie que des recettes que tu as le droit de partager (pas de recette recopiée d'un livre ou d'un site sans autorisation). Les valeurs nutritionnelles d'une recette reçue sont celles saisies par ton ami : vérifie-les si besoin. Un envoi reçu peut être supprimé à tout moment ; il est effacé automatiquement au bout de 60 jours.</p>
  <p><b>Liste de courses partagée</b> : depuis la page Recettes → « 🛒 Courses », tu peux inviter un ou plusieurs de tes amis acceptés à partager ta liste de courses. Un ami qui accepte voit la même liste que toi ; chacun peut cocher, ajouter ou retirer des articles, et les changements se voient chez les autres. N'ajoute à une liste partagée rien que tu ne voudrais pas montrer à ces amis. Tu peux arrêter le partage à tout moment et garder ta liste ; un ami peut la quitter à tout moment et retrouve alors sa propre liste. L'invitation et l'accès à la liste disparaissent si vous n'êtes plus amis ou si l'un de vous supprime son compte.</p>

  <h4>6. Tes contenus</h4>
  <p>Les données que tu saisis et les photos que tu ajoutes restent les tiennes. Tu autorises seulement l'éditeur à les stocker et à les afficher dans l'application pour te fournir le service. L'éditeur peut supprimer un contenu qui ne respecte pas ces conditions.</p>

  <h4>7. Disponibilité du service</h4>
  <p>Calosport est fourni « en l'état », sans garantie de disponibilité ni d'absence d'erreur. L'application peut évoluer, être interrompue pour maintenance ou être arrêtée. Les valeurs nutritionnelles viennent en partie de sources extérieures (Open Food Facts) et de tes propres saisies : elles peuvent être inexactes. Pense à exporter tes données si tu veux en garder une copie. Pour Calosport+, ces règles ne réduisent en rien la garantie légale de conformité, expliquée dans les conditions de vente.</p>

  <h4>8. Responsabilité</h4>
  <p>Dans les limites permises par la loi, l'éditeur ne peut pas être tenu responsable d'une blessure, d'un problème de santé ou d'une perte de données liés à l'utilisation de l'application ou aux indications qu'elle fournit. Rien dans ces conditions ne limite les droits que la loi te reconnaît en tant que consommateur.</p>

  <h4>9. Données personnelles</h4>
  <p>L'utilisation de tes données est décrite dans la rubrique « Politique de confidentialité » des réglages. Tu peux exporter toutes tes données et supprimer ton compte depuis la rubrique « Confidentialité ».</p>

  <h4>10. Fin du compte</h4>
  <p>Tu peux supprimer ton compte à tout moment depuis les réglages : tes données sont alors effacées de façon définitive. L'éditeur peut suspendre ou supprimer un compte qui ne respecte pas ces conditions.</p>

  <h4>11. Évolution de ces conditions</h4>
  <p>Ces conditions peuvent être modifiées. La date en haut de cette page indique la dernière version en vigueur.</p>

  <h4>12. Droit applicable et contact</h4>
  <p>Ces conditions sont soumises au droit français. Pour toute question ou réclamation, écris à <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>.</p>
    
`;

// Conditions de vente de Calosport+. Prix : les mêmes que dans plus.js (PLUS_PRICES) et supabase/functions/plus/index.ts (OFFERS).
const LEGAL_SALE_HTML = `
  <p class="legal-date">Dernière mise à jour : ${LEGAL_UPDATED}</p>

  <h4>1. Qui vend Calosport+</h4>
  <p>Calosport+ est vendu par ${LEGAL_SELLER.name}, entrepreneur individuel, ${LEGAL_SELLER.address}. SIRET : ${LEGAL_SELLER.siret}. E-mail : <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>. Téléphone : ${LEGAL_SELLER.phone}. TVA non applicable, article 293 B du code général des impôts.</p>

  <h4>2. Ce que tu achètes</h4>
  <p>Calosport+ ouvre des outils en plus dans l'application Calosport : semaine de repas, toutes les recettes, tous les programmes et le programme créé pour toi, charges proposées, objectif ajusté à tes résultats, calories selon le jour, statistiques avancées, coach de la semaine, bilan du mois complet et PDF, photos et repas enregistrés sans limite, couleurs de l'application. La liste à jour est sur la page <a href="plus.html">Calosport+</a>.</p>
  <p>Noter tes repas, tes séances et ton poids, exporter tes données et supprimer ton compte restent gratuits. Il te faut un compte Calosport, un navigateur récent et une connexion internet ; une partie de l'application marche aussi hors ligne. Calosport+ n'est pas un avis médical : les limites données dans les conditions d'utilisation s'appliquent.</p>

  <h4>3. Prix</h4>
  <ul>
    <li>Formule mensuelle : <b>2,99 € par mois</b>.</li>
    <li>Formule annuelle : <b>19,99 € par an</b>.</li>
    <li>À vie : <b>49,99 €</b>, un seul paiement.</li>
  </ul>
  <p>Les prix sont en euros, toutes taxes comprises, sans autre frais. S'ils changent, ton abonnement en cours garde son prix.</p>

  <h4>4. Essai gratuit</h4>
  <p>Tu peux essayer Calosport+ pendant 14 jours, une fois par compte, sans carte bancaire. L'essai s'arrête tout seul et ne se transforme jamais en abonnement. Si tu t'abonnes pendant l'essai, tu gardes les jours qui restent et le premier paiement a lieu à la fin ; s'il reste environ deux jours ou moins, le paiement a lieu tout de suite.</p>

  <h4>5. Commande et paiement</h4>
  <p>Tu choisis une formule, tu vérifies le prix, puis tu paies sur la page sécurisée de Stripe. Le contrat est conclu quand le paiement, ou l'abonnement pris pendant l'essai, est confirmé. Calosport+ s'ouvre alors tout de suite. Tes factures sont sur la page Calosport+, dans « Mon abonnement ». Si tu as moins de 18 ans, demande d'abord l'accord d'un parent ou de ton responsable légal.</p>

  <h4>6. Durée, renouvellement et résiliation</h4>
  <p>La formule mensuelle dure un mois et la formule annuelle un an. Elles se renouvellent toutes seules pour la même durée. Pour la formule annuelle, un e-mail te prévient entre trois mois et un mois avant la date de renouvellement ; si tu ne le reçois pas à temps, tu peux arrêter l'abonnement à tout moment après le renouvellement et être remboursé de la période restante.</p>
  <p>Tu peux résilier quand tu veux, gratuitement : page Calosport+ → « Résilier mon abonnement ». Tu gardes l'accès jusqu'à la fin de la période payée et un e-mail confirme la résiliation. Si un paiement échoue, Stripe réessaie pendant quelques jours, puis l'abonnement s'arrête.</p>
  <p>« À vie » veut dire : tant que l'application Calosport existe. Si tu prends la formule à vie alors que tu es abonné, l'abonnement s'arrête tout de suite. Si tu supprimes ton compte, Calosport+ s'arrête aussi, sans remboursement de la période en cours : si tu es encore dans les 14 jours, renonce d'abord à ton achat (point 7).</p>

  <h4>7. Changer d'avis : 14 jours pour être remboursé</h4>
  <p>Tu as 14 jours pour renoncer à ton achat, sans donner de raison et sans frais. Ce délai part de ton premier paiement. Sur la page Calosport+, appuie sur « Renoncer au contrat ici », puis sur « Confirmer la rétractation » : tu reçois un accusé de réception par e-mail. Tu peux aussi nous écrire, par exemple avec ce modèle :</p>
  <p>« À l'attention de ${LEGAL_SELLER.name}, ${LEGAL_SELLER.address}, contact@calosport.fr : je vous notifie ma rétractation du contrat Calosport+ commandé le (date). Nom, adresse, adresse e-mail du compte, date (et signature si le message est sur papier). »</p>
  <p>Tu es remboursé en entier, même si tu as déjà utilisé Calosport+, au plus tard 14 jours après ta demande, sur le moyen de paiement utilisé.</p>

  <h4>8. Garantie légale de conformité</h4>
  <p>Le consommateur a droit à la mise en œuvre de la garantie légale de conformité en cas d'apparition d'un défaut de conformité durant toute la période de fourniture du service numérique. Durant ce délai légal, le consommateur n'est tenu d'établir que l'existence du défaut de conformité et non la date d'apparition de celui-ci.</p>
  <p>La garantie légale de conformité emporte obligation de fournir toutes les mises à jour nécessaires au maintien de la conformité du service numérique. Elle donne au consommateur droit à la mise en conformité du service sans retard injustifié suivant sa demande, sans frais et sans inconvénient majeur pour lui.</p>
  <p>Le consommateur peut obtenir une réduction du prix en conservant le service numérique, ou mettre fin au contrat en se faisant rembourser intégralement contre renoncement au service, si : 1° le professionnel refuse de mettre le service en conformité ; 2° la mise en conformité est retardée de manière injustifiée ; 3° elle ne peut intervenir sans frais imposés au consommateur ; 4° elle lui occasionne un inconvénient majeur ; 5° la non-conformité persiste malgré la tentative de mise en conformité du professionnel. Il a aussi droit à une réduction du prix ou à la fin du contrat, sans demander d'abord la mise en conformité, quand le défaut est si grave qu'il le justifie immédiatement. Si le défaut est mineur, le contrat ne peut être annulé que s'il ne prévoit pas le paiement d'un prix.</p>
  <p>Toute période d'indisponibilité du service en vue de sa remise en conformité suspend la garantie qui restait à courir jusqu'à la fourniture du service de nouveau conforme. Ces droits résultent des articles L. 224-25-1 à L. 224-25-31 du code de la consommation. Le professionnel qui fait obstacle de mauvaise foi à la mise en œuvre de cette garantie encourt une amende civile d'un montant maximal de 300 000 euros, qui peut être porté jusqu'à 10 % du chiffre d'affaires moyen annuel (article L. 242-18-1 du même code). Le consommateur bénéficie également de la garantie légale des vices cachés (articles 1641 à 1649 du code civil), pendant deux ans à compter de la découverte du défaut.</p>
  <p>Pour la faire jouer, écris à <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>.</p>

  <h4>9. Si Calosport change ou s'arrête</h4>
  <p>Les outils de Calosport+ peuvent évoluer, sans frais pour toi. Si un changement réduit nettement ce que tu as acheté, tu es prévenu à l'avance et tu peux arrêter sans frais, avec le remboursement de la période restante. Si l'application devait s'arrêter, tu serais prévenu au moins trois mois avant, les abonnements seraient remboursés pour la période restante, et un achat à vie de moins de douze mois serait remboursé en entier.</p>

  <h4>10. Une réclamation</h4>
  <p>Écris d'abord à <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>. Si la réponse ne te convient pas, ou sans réponse au bout de deux mois, tu peux saisir gratuitement le médiateur de la consommation : ${LEGAL_SELLER.mediator}.</p>

  <h4>11. Droit applicable</h4>
  <p>Ces conditions sont soumises au droit français. Si tu habites dans un autre pays de l'Union européenne, tu gardes la protection des règles obligatoires de ton pays. Les conditions acceptées le jour de ton achat s'appliquent à celui-ci ; tu peux les demander à tout moment à contact@calosport.fr.</p>
`;
