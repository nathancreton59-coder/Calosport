# Registre des activités de traitement — Calosport

Document tenu au titre de l'article 30 du RGPD, établi sur le modèle de la CNIL.
Il n'est pas publié dans l'application : il doit pouvoir être présenté à la CNIL sur demande.
À mettre à jour à chaque nouvelle fonction qui touche aux données personnelles.

- **Créé le** : 1er décembre 2026
- **Dernière mise à jour** : 1er janvier 2027 (traitement n° 10, Calosport+, **à partir de son lancement seulement**) ; 30 décembre 2026 (identité du responsable, localisation et garanties de l'hébergeur) ; 29 décembre 2026 (mails de conseils, à partir de leur mise en service) ; 28 décembre 2026 (objectif d'étirements par semaine) ; 27 décembre 2026 (messages « Signaler » écrits dans l'appli, à partir de leur mise en service) ; 26 décembre 2026 (nouvelle adresse de contact hébergée par OVHcloud) ; 24 décembre 2026 (messages reçus par e-mail, envoi des e-mails par Brevo, signalement d'aliment, pas, lettre à soi-même, humeur, cycle sur l'appareil, encouragements, défi d'équipe, choix de ce que voient les amis)

## Responsable du traitement

| | |
|---|---|
| Nom | Inscrit dans la copie privée du registre, conservée par l'éditeur (ce dépôt est public : ne pas l'écrire ici) |
| Statut | Personne physique, à titre non professionnel (à remplacer par le statut choisi au lancement de Calosport+) |
| Contact | contact@calosport.fr |
| Délégué à la protection des données (DPO) | Aucun (non obligatoire : pas d'organisme public, pas de traitement à grande échelle) |

## Sous-traitants et destinataires techniques

| Prestataire | Rôle | Données concernées | Localisation | Garanties |
|---|---|---|---|---|
| Supabase Inc. | Base de données, comptes, stockage des photos, fonctions serveur, tâches planifiées | Toutes les données de l'application | Union européenne (Irlande, région eu-west-1) | Contrat de sous-traitance (DPA) Supabase, clauses contractuelles types de la Commission européenne (société américaine) |
| Stripe Payments Europe, Ltd. (Irlande), au lancement de Calosport+ | Paiement, abonnements, factures, remboursements | Adresse e-mail, identifiant technique du compte, formule, données de paiement saisies sur sa page. Aucune donnée de suivi | UE ; traitement possible aux États-Unis | Contrat de sous-traitance et clauses contractuelles types de Stripe ; responsable de ses propres obligations (fraude, comptabilité) |
| Brevo (France) | Envoi des e-mails liés au compte (validation de l'inscription, changement de mot de passe) ; transmission à l'éditeur des messages « Signaler » (`schema_v87`) | Compte : adresse e-mail, contenu de ces messages. « Signaler » : texte du message, informations techniques, pseudo ou prénom de la personne signalée et commentaire visé ; adresse de l'auteur seulement s'il demande une réponse | Union européenne (France, Allemagne, Belgique) | Contrat de sous-traitance (DPA) Brevo |
| Hébergeur du site : GitHub, Inc. (GitHub Pages), 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis | Fourniture des pages du site | Adresse IP, journaux techniques | États-Unis et autres pays où GitHub et ses sous-traitants opèrent | Déclaration de confidentialité de GitHub : cadre de protection des données UE-États-Unis (Data Privacy Framework) et clauses contractuelles types de la Commission européenne |
| Services de notifications des navigateurs (Google FCM, Apple Push, Mozilla) | Acheminement des notifications | Adresse d'abonnement de l'appareil, texte du rappel | Monde (selon le navigateur) | Pas de donnée chiffrée de santé transmise : les textes restent génériques (« Pense à noter ton poids ») et le contenu est chiffré de bout en bout par le protocole Web Push |
| Google (Google Ireland Ltd) | Connexion « Continuer avec Google », si l'utilisateur la choisit | Google sait que la personne se connecte à Calosport ; Calosport reçoit nom, e-mail et photo de profil | UE / monde | Connexion standard OAuth (OpenID Connect) ; aucune donnée de suivi envoyée à Google |
| Open Food Facts (association) | Base publique de produits alimentaires | Code-barres scanné, adresse IP | France / UE | Aucune donnée de compte transmise |

Aucune donnée n'est vendue, louée ou cédée. Aucun outil de publicité ni de mesure d'audience.

---

## Traitement n° 1 — Gestion des comptes utilisateurs

| | |
|---|---|
| **Finalité** | Créer et sécuriser le compte, permettre la connexion, gérer la suppression du compte |
| **Base légale** | Exécution du contrat (conditions d'utilisation acceptées à l'inscription) |
| **Personnes concernées** | Utilisateurs de 15 ans et plus |
| **Données** | Adresse e-mail, mot de passe (haché, illisible), prénom, pseudo facultatif, dates d'acceptation des conditions et de l'accord santé, date à laquelle le tuto de présentation a été vu ; pour une connexion Google : nom, e-mail et photo de profil transmis par Google (pas de mot de passe) |
| **Destinataires** | L'éditeur (accès technique), Supabase (sous-traitant), Brevo (sous-traitant, envoi des e-mails du compte) ; Google pour les personnes qui choisissent de se connecter avec Google |
| **Transferts hors UE** | Non (hébergement en Irlande) ; Supabase étant américaine, un accès depuis les États-Unis reste possible dans le cadre des clauses contractuelles types |
| **Durée de conservation** | Tant que le compte existe ; suppression possible à tout moment par l'utilisateur ; un compte inactif depuis 2 ans peut être supprimé |
| **Sécurité** | Connexion chiffrée (HTTPS), mot de passe de 12 caractères minimum, règles RLS en base (chacun n'accède qu'à ses données), clé publique côté navigateur seulement |

## Traitement n° 2 — Suivi nutrition, sport et progression (données de santé)

| | |
|---|---|
| **Finalité** | Fournir le service : calcul des objectifs (recalculés automatiquement à chaque pesée et recalés au plus toutes les 2 semaines d'après les repas et pesées : ±300 kcal max, l'utilisateur est prévenu et peut refaire le calcul dans Objectifs), journal des repas, de l'eau, des compléments, séances de sport, pesées, mensurations, photos, sommeil, statistiques et bilans |
| **Base légale** | Consentement explicite (art. 9-2-a RGPD), recueilli séparément sur l'écran d'accord avant tout usage ; retirable dans Réglages → Confidentialité |
| **Personnes concernées** | Utilisateurs ayant donné leur accord |
| **Données** | Sexe, âge, taille, poids, niveau d'activité, objectif (dont l'option « calories selon le jour » `profiles.calorie_cycling`, depuis le 17 déc. 2026, coupée par défaut : objectif du jour calculé sur l'appareil d'après les séances prévues ou faites ce jour-là, rien d'autre n'est stocké) ; objectif d'étirements par semaine (depuis le 28 déc. 2026, colonne `profiles.flex_goal`, 0 à 7, facultatif, jamais visible des amis ; les routines faites sont comptées sur l'appareil seulement) ; **allergies, intolérances et régimes alimentaires** (depuis le 17 déc. 2026, colonne `profiles.diet_prefs`, facultatif, choisis par l'utilisateur dans Réglages → Allergies et régimes : sans gluten, sans lactose, sans porc, sans fruits à coque ni arachide, sans œuf, sans poisson ni fruits de mer, végétarien ; servent uniquement à filtrer les recettes et le plan de la semaine sur l'appareil ; jamais visibles des amis ; l'utilisateur est averti qu'il s'agit d'une aide et pas d'une garantie ; copie sur l'appareil pour l'affichage) ; repas, aliments (dont unité de portion facultative, ex. « 1 tranche = 35 g »), recettes (dont recettes personnelles : ingrédients, nombre de parts, temps, étapes, et version anglaise facultative du nom et des étapes saisie par l'utilisateur), repas habituels (table `recurring_meals`, depuis le 17 déc. 2026 : repas enregistré ou aliment choisi par l'utilisateur, moment de la journée, jours de la semaine, jour du dernier « Je l'ai mangé » / « Pas aujourd'hui » ; seulement proposés, jamais ajoutés au journal sans action de l'utilisateur), plan de repas de la semaine et liste de courses (table `meal_plans` : recettes choisies par repas, nombre de parts, articles et cases cochées ; copie sur l'appareil pour l'utiliser au magasin), plats préparés à l'avance (table `prepared_meals` : nom du plat, nombre de portions préparées et restantes, calories et macros par portion, date de préparation), eau, compléments ; séances, exercices, séries, charges, durée et distance du cardio, ressenti (RPE), note libre de séance (privée, non visible des amis), réglages des machines (table `machine_notes`, depuis le 18 déc. 2026, chantier 37 : nom de l'exercice et courte note libre de 80 caractères max, ex. « siège cran 4 », affichée dans la séance en cours ; privée, non visible des amis, copie sur l'appareil pour l'affichage hors ligne, incluse dans l'export, effacée avec le compte), objectifs de force (table `strength_goals`, depuis le 18 déc. 2026, chantier 38 : exercice, charge visée (1RM estimé), date visée, 1RM estimé de départ, date d'atteinte ; progression et date prévue calculées sur l'appareil à partir des séries déjà enregistrées ; privés, non visibles des amis, copie sur l'appareil, inclus dans l'export, effacés avec le compte), douleurs et blessures signalées (table `pain_reports`, depuis le 18 déc. 2026, chantier 28 : zone du corps choisie dans une liste, intensité légère / moyenne / forte, date de début et de fin ; sert seulement à marquer la zone sur la carte du corps et à avertir en séance sur les exercices qui la sollicitent ; aucun texte libre, aucun conseil médical, renvoi vers un professionnel si douleur forte ou qui dure), résultats des tests de forme (table `fitness_tests`, depuis le 23 déc. 2026 : pompes, gainage, distance courue en 12 minutes, avec la date ; facultatif, visible de l'utilisateur seul, effacé avec le compte, inclus dans l'export), forme du jour avant la séance (table `readiness_logs`, depuis le 17 déc. 2026 : sommeil, énergie et courbatures notés de 1 à 5, facultatif (« Passer »), séance concernée et allègement choisi : -1 série ou -10 % de charge ; visible de l'utilisateur seul, historique dans Progression, inclus dans l'export, effacé avec le compte) ; pesées, mensurations (dont le tour de cou, depuis le 19 déc. 2026, chantier 43 : avec le tour de taille, les hanches pour les femmes et la taille du profil, il sert à afficher une **masse grasse estimée** (formule de la marine américaine) dans Progression ; estimation calculée sur l'appareil, jamais enregistrée, présentée avec sa marge d'erreur (environ ±4 points) comme une estimation et non un diagnostic, aucun calcul avant 18 ans), photos de progression, sommeil ; points d'expérience et succès ; depuis le 24 déc. 2026 : **nombre de pas** saisi à la main (table `step_logs`, objectif `profiles.steps_goal`, facultatif, coupé au départ, aucune connexion au téléphone ni à une montre) ; **humeur du jour** (table `mood_logs` : niveau de 1 à 5 et date, sans texte libre ; coupée au départ, accord exprès daté `profiles.mood_consent_at` demandé à l'activation, saisie refusée par la base sans lui ; message avec contacts d'aide calculé sur l'appareil, personne n'est prévenu ; copie sur l'appareil `calosport-mood-<id>`) ; **lettre à soi-même** (table `self_letters` : texte, date, condition d'ouverture, date d'ouverture) ; **signalement d'erreur sur un aliment commun** (table `food_reports` : aliment, erreur, valeurs proposées, date, lu par l'éditeur pour vérifier l'aliment). Toutes visibles de l'utilisateur seul, incluses dans l'export. **Suivi du cycle** : dates de règles gardées uniquement sur l'appareil (`localStorage` `calosport-cycle-<id>`), jamais reçues par Calosport, absentes de l'export complet |
| **Catégorie particulière** | **Oui : données de santé** |
| **Destinataires** | L'utilisateur seul ; l'éditeur (accès technique, engagement de ne pas consulter sans nécessité) ; Supabase (sous-traitant) |
| **Transferts hors UE** | Non (voir traitement n° 1) |
| **Durée de conservation** | Tant que le compte existe ; effacement définitif, photos comprises, à la suppression du compte. **Douleurs et blessures** (`pain_reports`) : effacées dès que l'utilisateur appuie sur « C'est passé », à l'ouverture de la page Sport une fois la date de fin passée, et au plus tard par la tâche quotidienne `calosport-clean-pain-reports` (pg_cron, 3 h 17 UTC) le surlendemain de la date de fin ; date de fin choisie entre 3 et 30 jours (90 jours max en base) ; pas d'historique gardé. **Copie locale hors ligne** (depuis le 15 déc. 2026) : sur l'appareil de l'utilisateur seulement (IndexedDB `calosport-offline`), dernière copie des données lues et file des séances / repas notés sans réseau, envoyés dès le retour du réseau ; effacée à la déconnexion (l'utilisateur est prévenu si des envois sont en attente) et si un autre compte se connecte sur le même appareil ; **signalements d'aliments** : 12 mois au plus ; **lettres** : jusqu'à leur suppression par l'utilisateur ou celle du compte ; **humeur** : gardée si la carte est masquée ou l'accord retiré (plus aucune saisie), effacée avec le compte ; **cycle** (appareil) : effacé à la déconnexion après avertissement, si un autre compte se connecte, si la session est fermée à distance, à la suppression du compte depuis cet appareil ou par « Tout effacer » |
| **Sécurité** | Règles RLS sur chaque table ; photos dans un espace privé propre à chaque compte (bucket `progress-photos`) ; aucune décision automatisée produisant un effet juridique ; l'image de séance à partager (page Sport) et la comparaison avant / après (curseur) sont calculées sur l'appareil, rien n'est envoyé à un serveur, et l'image ne contient pas le poids corporel : c'est l'utilisateur qui choisit de la partager ; le partage de la liste de courses n'envoie que le texte de la liste (aucun objectif ni donnée de santé), par l'outil de partage du téléphone, à l'initiative de l'utilisateur ; le **bilan PDF** (Bilan mensuel → « 📄 Télécharger en PDF », depuis le 17 déc. 2026 : nom, poids, calories et protéines moyennes, séances, meilleures performances sur la période choisie) est mis en page sur l'appareil et enregistré par la fonction d'impression du navigateur : rien n'est envoyé à un serveur ; l'utilisateur est averti, avant de le créer et sur le document, qu'il contient des données de santé à ne partager qu'avec des personnes de confiance |

## Traitement n° 3 — Fonctions sociales

| | |
|---|---|
| **Finalité** | Ajouter des amis, voir leurs séances terminées, réagir et commenter, classement hebdomadaire de points, défis entre amis (créer un défi, inviter des amis, classement, gagnant), séance à deux en direct (inviter un ami pendant une séance, chacun voit les séries validées de l'autre), envoi d'une séance ou d'un programme à un ami qui peut la copier dans son Sport ; liste de courses partagée avec des amis (chacun voit, coche, ajoute et retire des articles de la même liste ; depuis le 19 déc. 2026, chantier 35) |
| **Base légale** | Exécution du contrat (fonction facultative, activée par l'utilisateur en choisissant un pseudo et en ajoutant des amis) |
| **Données** | Pseudo, prénom, code ami (8 signes tirés au hasard, renouvelable), demandes d'ami refusées (qui, à qui, date), date des recherches d'amis (sans le texte tapé), liste d'amis, séances terminées (exercices, volume, durée, calories brûlées, records), niveau et points, réactions, commentaires ; défis (titre, type, dates, participants invités / acceptés) et, pour chaque participant ayant accepté, un **score calculé** sur la période du défi : nombre de séances terminées, nombre de jours avec au moins un repas noté, litres d'eau bus ou points gagnés ; séance à deux : ami invité, état de l'invitation, et pour chaque série validée pendant la séance commune : nom de l'exercice, numéro de série, charge et répétitions (ou durée et distance) ; séance / programme envoyé : expéditeur, destinataire, nom, type, durée prévue, et par exercice nom, muscle, repos, séries, répétitions (ou durée et distance), charges seulement si l'expéditeur coche « Inclure mes charges », date d'envoi et de copie (jamais les notes, la date de la séance, le poids corporel) ; recette envoyée (depuis le 18 déc. 2026, chantier 42) : expéditeur, destinataire, nom (+ nom anglais facultatif), type, parts, temps, étapes (+ anglais), et par ingrédient nom, poids, calories, protéines, glucides, lipides, lien vers l'aliment seulement s'il est commun, date d'envoi et de copie (jamais les repas notés, le poids, les objectifs, les allergies et régimes) ; conservation 60 jours, effacée à la suppression par l'un des deux, au retrait de l'amitié ou à la suppression d'un des comptes ; liste de courses partagée : propriétaire, amis invités et état de l'invitation (invité / accepté), articles de la liste (nom, quantité, rayon, coché ou non, ajouté à la main ou non), date de création et de dernière modification, identifiants techniques des dernières modifications (pour éviter les doublons) ; jamais le plan de repas, les objectifs, les repas notés ni le poids ; personnes bloquées (qui, par qui, date, nom et pseudo au moment du blocage) ; depuis le 24 déc. 2026 : encouragements (table `cheers` : expéditeur, destinataire, phrase choisie dans une liste, date, vu ou non) ; défis d'équipe (équipe, objectif commun, part de chaque participant, résultat figé : tables `challenge_finals` et `challenge_final_scores`) ; choix de ce que voient les amis (`profiles.friend_sees`) et séances cachées (`workouts.friends_hidden`), série de semaines montrée seulement si l'utilisateur l'active |
| **Destinataires** | Toute personne qui tape le code ami ou le pseudo exact (pseudo et prénom seulement) ; commentaires : le propriétaire de la séance et ses amis ; les amis acceptés (séances terminées, niveau, points) ; les participants d'un défi (prénom/pseudo des autres participants et, seulement après avoir accepté le défi, le score de chacun) ; l'ami d'une séance à deux en direct (séries validées pendant cette séance seulement) ; le ou les amis choisis à chaque envoi d'une séance ou d'un programme (copie de son contenu + prénom/pseudo de l'expéditeur) ; les amis invités à une liste de courses partagée, après avoir accepté (articles de la liste : nom, quantité, rayon, coché ; prénom/pseudo de celui qui partage ; celui qui partage voit le prénom/pseudo des invités, un invité ne voit que le nombre des autres invités) ; blocages : la personne qui a bloqué seulement ; l'autre n'est pas informée ; encouragement : l'ami destinataire (l'expéditeur ne sait pas s'il a été vu) ; défi d'équipe : les participants, même s'ils ne sont pas amis entre eux, voient le prénom ou le pseudo et la part de chacun, ce que l'invitation annonce avant l'accord ; les amis ne voient que ce que l'utilisateur a laissé visible, tri fait par la base |
| **Données jamais partagées** | Détail des repas (aliments, calories), poids, mensurations, sommeil, photos, humeur, nombre de pas, cycle, lettres à soi-même, signalements d'aliments. Dans un défi, seul le score (un nombre) est transmis, jamais le détail ; un défi n'est visible qu'après l'avoir accepté, et on peut le quitter à tout moment |
| **Durée de conservation** | Jusqu'au retrait de l'ami ou à la suppression du compte ; code ami : jusqu'à son renouvellement ou la suppression du compte ; refus : 31 jours au plus ; dates de recherche : 2 jours au plus (tâche `calosport-clean-social`) ; commentaires : effaçables par leur auteur ou le propriétaire de la séance ; défis : jusqu'à ce qu'on le quitte, que son créateur le supprime, ou à la suppression du compte (`delete_user` retire la participation et les défis créés) ; séance à deux : invitation expirée après 15 min, séance à deux après 3 h ; séries partagées effacées dès la fin de la séance à deux, ligne de la séance effacée 1 h après (tables `duo_sessions` / `duo_sets`, effacées aussi avec le compte) ; envoi d'une séance / d'un programme : 60 jours au plus, effacé dès que l'expéditeur ou le destinataire le supprime, au retrait de l'amitié (déclencheur sur `friendships`) ou à la suppression d'un des comptes (cascade) ; une séance copiée devient une séance du destinataire (traitement n° 2) ; liste de courses partagée (tables `shopping_shares` / `shopping_share_members`) : jusqu'à ce que le propriétaire arrête le partage (la liste revient dans sa propre liste `meal_plans`, puis la liste commune est effacée), qu'un invité la quitte ou refuse, au retrait de l'amitié (déclencheur sur `friendships` : l'invité est retiré ; le partage s'arrête quand plus personne n'y est), ou à la suppression d'un des comptes (cascade) ; la liste personnelle d'un invité n'est jamais modifiée ; blocage : jusqu'au déblocage ou à la suppression de l'un des deux comptes (cascade) ; encouragements : 8 jours au plus (tâche `calosport-clean-cheers`), effacés aussi au retrait de l'amitié, au blocage ou avec l'un des comptes ; défi d'équipe : la part d'une personne est effacée si elle quitte le défi ou supprime son compte, seul le total sans nom peut rester jusqu'à la suppression du défi |
| **Sécurité** | Fonctions serveur qui vérifient l'identité et le lien d'amitié avant toute lecture ou écriture (`can_view_workouts`) ; défis : tables `challenges` / `challenge_participants` avec RLS (lecture par les seuls membres, aucune écriture directe), score calculé côté serveur par `get_challenge_scores`, invitation limitée aux amis acceptés (`schema_v37`) ; séance à deux : tables `duo_sessions` / `duo_sets` avec RLS (lecture par les deux participants seulement, aucune écriture directe), fonctions `duo_invite` (amis acceptés seulement, 20 invitations par jour), `duo_respond`, `duo_add_set`, `duo_end`, `duo_state` (`schema_v45`) ; envoi de séances : table `shared_workouts` avec RLS (lecture par l'expéditeur et le destinataire seulement, aucune écriture directe), fonction `share_workout` (amis acceptés seulement, 100 envois par jour, contenu nettoyé côté serveur : toute autre donnée est jetée), `get_shared_workouts`, `mark_shared_workout_copied`, `delete_shared_workout` (`schema_v52`) ; envoi de recettes : table `shared_recipes` avec RLS (lecture par l'expéditeur et le destinataire seulement, aucune écriture directe), fonction `share_recipe` (amis acceptés seulement, 100 envois par jour, contenu nettoyé côté serveur par `shared_clean_recipe`), `get_shared_recipes`, `mark_shared_recipe_copied`, `delete_shared_recipe` (`schema_v63`) ; liste de courses partagée : tables `shopping_shares` / `shopping_share_members` avec RLS (lecture de ses propres lignes seulement, aucune écriture directe), fonctions `get_shopping_share`, `shopping_share_invite` (amis acceptés seulement, 10 invités au plus), `shopping_share_respond`, `shopping_share_leave`, `shopping_share_apply` (articles nettoyés côté serveur, 300 au plus) (`schema_v71`) ; copie de la liste et modifications faites sans réseau gardées sur l'appareil (`localStorage`), effacées à la déconnexion ; table `user_blocks` sans accès direct, lue et écrite par fonctions ; aides internes dans un schéma non exposé (`schema_v75`) |

## Traitement n° 4 — Notifications de rappel

| | |
|---|---|
| **Finalité** | Envoyer des rappels utiles sur l'appareil : pesée, séance prévue, repas non notés, eau ; bilan de la semaine le dimanche soir (texte générique, les chiffres ne s'affichent que dans l'appli) |
| **Base légale** | Consentement : activation volontaire par appareil (autorisation du navigateur), désactivable à tout moment ; rappels réservés aux comptes ayant donné l'accord santé |
| **Données** | Adresse d'abonnement de l'appareil et clés de chiffrement associées (table `push_subscriptions`), type de navigateur ; réglages des rappels (mode intelligent ou heures choisies, colonne `profiles.notif_settings`) ; dates de pause / vacances (colonne `profiles.pause_periods`, 20 périodes au plus, copie sur l'appareil `calosport-pause-<id>` ; aucun rappel pendant une pause, séries protégées et ajustement automatique de l'objectif suspendu ; supprimées avec le compte, incluses dans l'export) ; journal des rappels envoyés (table `reminder_sends`) ; encouragement reçu : la notification contient le prénom ou le pseudo de l'ami et la phrase choisie (réglage `notif_settings.hours.cheers`) |
| **Destinataires** | Supabase (envoi) ; service de notifications du navigateur (acheminement) |
| **Durée de conservation** | Abonnement : jusqu'à la désactivation, la déconnexion, la désinstallation ou la suppression du compte. Journal : 7 jours, effacé automatiquement chaque nuit |
| **Sécurité** | Clés d'envoi (VAPID) générées et conservées dans le coffre chiffré de Supabase, jamais exposées ; contenu chiffré de bout en bout ; textes génériques sans chiffres de santé |

> Bilan de la semaine, séries et succès (chantier 4, déc. 2026) : **aucune nouvelle donnée collectée**. Ils sont calculés
> à l'affichage à partir des repas, séances, pesées, sommeil et eau déjà enregistrés ; les paliers de série donnent de l'XP
> (table `xp_events`, déjà existante). Sur l'appareil seulement (localStorage) : la semaine du dernier bilan affiché
> (`calosport-bilan-seen-<id>`) et la liste des succès déjà fêtés (`calosport-badges-seen-<id>`).

> Version anglaise (chantier 11, déc. 2026) : **aucune nouvelle donnée collectée**. La langue choisie est gardée sur
> l'appareil seulement (localStorage `calosport-lang`), comme le thème ; sans choix, l'appli suit la langue du navigateur.
> Les textes légaux anglais sont une traduction pour information, la version française fait foi.
>
> Notifications en anglais (déc. 2026, `schema_v40`) : la langue de l'appli (`fr` ou `en`) est aussi recopiée dans le
> profil (`profiles.lang`, `fr` par défaut) pour que les rappels envoyés par le serveur soient écrits dans cette langue.
> Donnée de **préférence** (pas une donnée de santé), base légale : exécution du service ; conservée avec le profil et
> effacée avec le compte ; sur l'appareil, un repère `calosport-lang-synced` évite de la renvoyer à chaque page.
>
> Choix de l'usage (chantier 46, 18 déc. 2026, `schema_v67`) : « Compteur de calories », « Carnet de sport » ou « Les deux »
> (`profiles.app_mode` : `nutrition` / `sport` / `both`, `both` par défaut et pour les comptes existants), demandé à l'onboarding
> et modifiable dans Réglages → « 🧭 Mon usage » ; copie sur l'appareil `calosport-app-mode`. Donnée de **préférence** (pas une
> donnée de santé), base légale : exécution du service ; sert à n'afficher que la partie utilisée et à ne pas envoyer de
> rappels de repas / eau / protéines (carnet de sport seul) ou de séance (compteur de calories seul). Aucune donnée supprimée
> quand on change d'usage ; conservée avec le profil et effacée avec le compte.
>
> Rappels de compléments (15 déc. 2026, sans migration) : à chaque horaire de prise d'un complément actif
> (`user_supplements.times`), si la prise n'est pas cochée (`supplement_logs`), une notification reprend le **nom et la dose
> saisis par l'utilisateur** (ex. « Créatine (5 g) : c'est l'heure. »). Aucune nouvelle donnée collectée ; désactivable
> dans Réglages → Notifications → « 💊 Compléments » (`notif_settings.hours.supplements` = null). Le contenu est chiffré de
> bout en bout (Web Push) : le service du navigateur ne peut pas le lire, mais le texte peut s'afficher sur l'écran verrouillé.
>
> Stock de compléments (18 déc. 2026, chantier 41, `schema_v62`) : facultatif, par complément (case « 📦 Suivre mon stock ») :
> taille du pot, unité (g / gélules / ml / doses), quantité par prise, quantité au départ et date de départ
> (`user_supplements.stock_pot`, `stock_qty`, `stock_dose`, `stock_unit`, `stock_since`). Le reste est calculé à partir des
> prises déjà cochées (`supplement_logs`), rien d'autre n'est collecté. Même table, mêmes règles RLS (propriétaire seul),
> incluse dans l'export, effacée avec le compte ou le complément. Alerte dans l'appli et, si les rappels de compléments sont
> activés, une notification à 10 h quand il reste 7 jours ou moins (nom du complément + nombre de jours, une fois par pot et
> par semaine, coupée pendant une pause sauf option « garder les rappels de compléments »). Couvert par « compléments » dans
> la politique de confidentialité et par l'exception déjà décrite (nom saisi visible dans la notification) : textes légaux inchangés.
> Depuis le 26 déc. 2026 (`schema_v86`) : la quantité est notée pour chaque horaire (`time_doses`, `dose_unit`) à la place du
> texte libre « dosage » ; même donnée, mieux rangée, mêmes règles, incluse dans l'export et effacée de la même façon.
>
> Rappel « protéines » (17 déc. 2026, chantier 12, sans migration) : le soir (19 h en mode intelligent, ou l'heure choisie),
> si au moins un repas est noté et que les protéines du jour (`meals.protein_g`) restent sous 80 % de l'objectif
> (`profiles.protein_goal_g`) avec au moins 20 g d'écart, une notification **générique sans chiffre** (« Il t'en manque encore
> un peu ») ouvre Nutrition ; le nombre de grammes manquants et les idées d'aliments ne s'affichent que dans l'appli.
> Aucune nouvelle donnée collectée ; désactivable dans Réglages → Notifications → « 🥩 Protéines »
> (`notif_settings.hours.protein` = null). Sur l'appareil, un repère `calosport-protein-hide-<id>` (date du jour) garde la
> carte masquée quand l'utilisateur la ferme.
>
> Rappel « photo du mois » (18 déc. 2026, chantier 44, sans migration) : le premier dimanche du mois (11 h en mode
> intelligent, ou l'heure choisie), si aucune photo de progression n'a été ajoutée depuis 25 jours (en mode intelligent :
> seulement si l'utilisateur a déjà pris au moins une photo), une notification **générique** (« C'est le moment de prendre
> ta photo de progression ») ouvre Progression → photos. Le serveur ne lit que les **dates** des photos (`progress_photos.taken_at`,
> `created_at`), jamais l'image ni le poids ; rien n'est envoyé pendant une pause ; compte dans la limite de 3 rappels par jour.
> Aucune nouvelle donnée collectée ; désactivable dans Réglages → Notifications → « 📸 Photo du mois » (`notif_settings.hours.photo` = null).

## Traitement n° 5 — Scan de codes-barres

| | |
|---|---|
| **Finalité** | Retrouver les valeurs nutritionnelles d'un produit |
| **Base légale** | Exécution du contrat (fonction facultative) |
| **Données** | Code-barres du produit ; adresse IP transmise à Open Food Facts |
| **Traitement local** | L'image de la caméra est analysée sur l'appareil et n'est jamais envoyée |
| **Durée de conservation** | Rien n'est conservé par Calosport hors du repas ajouté par l'utilisateur |

## Traitement n° 6 — Import de données depuis une autre application (fichier CSV)

| | |
|---|---|
| **Finalité** | Permettre à l'utilisateur de récupérer ses anciens repas, pesées et séances (portabilité, art. 20 RGPD) — Réglages → « Importer mes données » |
| **Base légale** | Consentement explicite déjà donné pour les données de santé (traitement n° 2) ; import lancé par l'utilisateur lui-même après un aperçu |
| **Données** | Date, type de repas, nom éventuel, calories, protéines, glucides, lipides ; date et poids ; séances : date, nom, durée, calories, notes, exercices, séries (charge, répétitions, durée, distance, effort). Les autres colonnes du fichier (sodium, vitamines, masse grasse…) sont ignorées et ne sont pas envoyées |
| **Traitement local** | Le fichier (.zip ou .csv) est lu et analysé sur l'appareil, jamais envoyé ni conservé : seules les lignes acceptées par l'utilisateur sont ajoutées à son compte (tables `meals`, `weight_logs`, `workouts`, `exercises`, `workout_sets`, `exercise_library`, mêmes règles RLS que le traitement n° 2) |
| **Destinataires / durée** | Identiques au traitement n° 2 |

---

## Traitement n° 7 — Messages reçus par e-mail (aide, signalements)

| | |
|---|---|
| **Finalité** | Répondre aux personnes qui écrivent et corriger les problèmes signalés |
| **Base légale** | Intérêt légitime (répondre aux demandes) |
| **Personnes concernées** | Toute personne qui écrit à contact@calosport.fr (ou à l'ancienne adresse calosport.app@gmail.com, gardée ouverte) |
| **Données** | Adresse e-mail, contenu du message, informations techniques facultatives (version, page, navigateur, écran, langue), visibles et effaçables avant l'envoi |
| **Destinataires** | L'éditeur ; OVHcloud (France, hébergement de la boîte contact@calosport.fr) ; Google (ancienne boîte Gmail) |
| **Transferts hors UE** | Possibles pour l'ancienne boîte seulement (Google) |
| **Durée de conservation** | Un an au plus après le dernier échange (effacement à la main par l'éditeur) |
| **Sécurité** | Validation en deux étapes conseillée sur la boîte ; la page d'aide n'envoie rien elle-même |

---

## Traitement n° 8 — Messages « Signaler » écrits dans l'appli (chantier 88, `schema_v87`)

| | |
|---|---|
| **Finalité** | Corriger les bugs, étudier les idées, traiter les abus entre utilisateurs, répondre si la personne le demande |
| **Base légale** | Intérêt légitime (bon fonctionnement de l'application, protection des utilisateurs) |
| **Personnes concernées** | Utilisateurs connectés qui écrivent un message ; personnes signalées |
| **Données** | Table `reports` : compte de l'auteur, type, texte (1 500 caractères au plus), date, demande de réponse oui / non ; pour un bug, informations techniques (version, page, navigateur, écran, langue) si la case reste cochée ; pour un signalement fait depuis Social, compte de la personne visée et copie du commentaire. Aucune donnée de santé ajoutée automatiquement ; la fenêtre demande de ne pas en écrire. L'adresse e-mail n'est pas copiée dans la table |
| **Destinataires** | L'éditeur ; Supabase (hébergement) ; Brevo (envoi du mail) ; OVHcloud (boîte contact@calosport.fr). Jamais la personne signalée ni les amis |
| **Transferts hors UE** | Aucun |
| **Durée de conservation** | Base : 90 jours après l'envoi du mail, 6 mois au plus s'il n'a pas pu partir (tâche `calosport-clean-reports`), ou suppression du compte de l'auteur. Suppression du compte de la personne visée : lien et copie du commentaire effacés de la base. Boîte mail : comme le traitement n° 7. Message écrit hors ligne : sur l'appareil jusqu'à l'envoi, effacé à la déconnexion |
| **Sécurité** | Table fermée, écrite seulement par une fonction qui vérifie longueurs, type, limite (5 par 24 h) et que la personne visée est bien visible par l'auteur ; clé d'envoi dans les secrets de Supabase ; texte neutralisé dans le mail ; rien de personnel dans les journaux |
| **Droits** | Ses propres messages sont dans l'export des données. Demande d'une personne signalée : traitée à la main, sans révéler l'auteur |

## Traitement n° 9 — Mails de conseils et de nouvelles (`schema_v91`, depuis le 29 déc. 2026)

| | |
|---|---|
| **Finalité** | Aider les personnes qui l'ont demandé à bien démarrer (4 mails au plus la première semaine), puis donner des nouvelles (1 mail par semaine au plus) |
| **Base légale** | Consentement : case facultative, jamais cochée d'avance ; date et endroit de l'accord gardés |
| **Personnes concernées** | Utilisateurs inscrits à ces mails, adresse confirmée |
| **Données** | Adresse e-mail (lue dans le compte, jamais recopiée), choix et date (case cochée en créant le compte : notée avec le compte, puis confirmée à la fin de l'inscription), historique des envois. Pour choisir le mail : usage de l'appli, langue, pause en cours, existence d'un repas ou d'une séance (oui / non), dernière visite. Aucun poids, repas ni séance dans les mails |
| **Destinataires** | Brevo (sous-traitant, UE) : adresse et texte du mail. Aucun suivi ajouté par Calosport ; suivi des ouvertures et des clics à couper dans Brevo |
| **Durée** | Tant que le compte existe ; refus gardé pour ne plus écrire ; effacement avec le compte |
| **Sécurité** | Tables fermées à l'appli, lecture par le serveur seulement ; désinscription par jeton aléatoire, sans connexion ; 100 mails par 24 h au plus |

## Traitement n° 10 — Calosport+ : essai, paiement, abonnement (`schema_v92`, à partir de son lancement)

| | |
|---|---|
| **Finalité** | Ouvrir les outils de Calosport+, gérer l'essai, le paiement, l'abonnement, la résiliation et la rétractation ; envoyer les mails prévus (membres fondateurs, renouvellement annuel, résiliation, rétractation) |
| **Base légale** | Exécution du contrat ; obligation légale pour les factures, le rappel de renouvellement et l'accusé de réception d'une rétractation |
| **Personnes concernées** | Utilisateurs qui essaient, achètent ou reçoivent Calosport+ |
| **Données** | Table `plus_accounts` : origine de l'accès (fondateur, cadeau), dates d'essai, d'achat, de fin et de rétractation, formule, état et numéros de client, d'abonnement et de paiement Stripe. Table `plus_picks` : recettes gratuites choisies et date du dernier échange. Table `plus_mails` : sorte de mail, dates, et pour une rétractation la déclaration (nom, adresse e-mail, formule, date et heure). Jamais de numéro de carte. Table `plus_orphans` : numéro d'un abonnement à arrêter après suppression d'un compte, sans lien avec la personne |
| **Destinataires** | L'éditeur ; Supabase (hébergement) ; Stripe (paiement) ; Brevo (envoi des mails) |
| **Transferts hors UE** | Possibles chez Stripe, encadrés par ses clauses contractuelles types |
| **Durée de conservation** | Jusqu'à la suppression du compte ; factures et preuves de paiement : 10 ans chez Stripe (obligation comptable) ; `plus_orphans` : 90 jours après l'arrêt |
| **Sécurité** | Tables fermées, écrites seulement par le serveur ; prix fixé par le serveur ; messages de Stripe vérifiés par signature ; clés dans les secrets de Supabase ; aucune donnée de santé envoyée à Stripe. Le coach de la semaine est calculé sur l'appareil, rien n'est enregistré |
| **Droits** | L'état de Calosport+ est dans l'export des données ; factures sur la page Calosport+ |

## Droits des personnes : comment ils s'exercent

| Droit | Moyen |
|---|---|
| Accès, portabilité | Réglages → Confidentialité → Exporter toutes mes données (fichier JSON complet + liens vers les photos) ; exports CSV repas et séances |
| Rectification | Directement dans l'application |
| Effacement | Réglages → Supprimer mon compte (effacement immédiat et définitif, photos comprises) |
| Retrait du consentement santé | Réglages → Confidentialité |
| Arrêt des notifications | Réglages → Notifications |
| Opposition, limitation, questions | Contact de l'éditeur (voir plus haut) |
| Réclamation | CNIL — cnil.fr |

## Analyse d'impact (AIPD)

Le traitement n° 2 porte sur des données de santé. Une AIPD est en principe requise quand au moins deux critères de la liste CNIL sont réunis (données sensibles, grande échelle, suivi systématique, personnes vulnérables…). À ce jour, l'application est utilisée à petite échelle, à titre non professionnel, avec consentement explicite. **À réévaluer avant toute ouverture au grand public ou publication sur les stores** : une AIPD deviendra alors probablement nécessaire.

## Violations de données

En cas de fuite ou d'accès non autorisé : noter l'incident (date, nature, données et personnes touchées, mesures prises) dans ce document, notifier la CNIL sous 72 h si un risque existe pour les personnes, et prévenir les utilisateurs concernés si le risque est élevé (données de santé : le cas le plus probable).

### Journal des incidents

_Aucun incident à ce jour._
