# Chantier 88 : « Signaler » (messages envoyés depuis l'appli à contact@calosport.fr)

En service depuis le 27 décembre 2026 : phrases validées par Nathan et reportées dans les textes légaux, base et fonction en place. Reste la clé Brevo (partie 3), que Nathan ajoute lui-même.

## 1. Phrases légales (validées le 27 décembre 2026)

Fichiers : `legal-texts.js` et `legal-texts-en.js` ; changer en même temps `LEGAL_UPDATED`, `LEGAL_EN_FOR` et `LEGAL_EN_DATE`. Conditions d'utilisation : rien à changer.

**A. Partie 2 (données enregistrées), nouvelle ligne à la fin de la liste**

> **Messages « Signaler »** : si tu nous écris depuis l'application, le type de message, ton texte, la date et, pour un bug, si tu laisses la case cochée, quelques informations techniques (version, page, navigateur, taille de l'écran, langue). Si tu signales une personne ou un commentaire depuis Social, nous enregistrons aussi la personne concernée et une copie du commentaire. La personne signalée n'est pas prévenue par Calosport et ne sait pas qui l'a signalée.

> **“Report” messages**: if you write to us from the app, the type of message, your text, the date and, for a bug, if you leave the box ticked, a few technical details (version, page, browser, screen size, language). If you report a person or a comment from Social, we also store the person concerned and a copy of the comment. The reported person is not notified by Calosport and does not know who reported them.

**B. Partie 4 (pourquoi), nouvelle ligne avant « Assurer la sécurité »**

> Lire les messages que tu nous envoies avec « Signaler », corriger les problèmes, protéger les utilisateurs contre les abus et te répondre si tu le demandes (base : notre intérêt légitime à faire fonctionner l'application et à protéger ses utilisateurs).

> To read the messages you send us with “Report”, fix problems, protect users against abuse and reply to you if you ask us to (legal basis: our legitimate interest in keeping the app working and protecting its users).

**C. Partie 5 (qui peut voir), Brevo : remplacer la ligne existante.** Brevo est déjà nommé, mais seulement pour les mails du compte, et la phrase « jamais tes données de suivi » deviendrait inexacte si quelqu'un écrit lui-même son poids dans un message.

> **Brevo**, le prestataire français qui envoie les e-mails liés à ton compte (validation de ton inscription, changement de mot de passe) et qui nous transmet par e-mail les messages que tu écris avec « Signaler ». Pour les e-mails du compte, il reçoit ton adresse e-mail et le contenu de ces messages. Pour « Signaler », il reçoit le contenu de ton message, le pseudo (ou le prénom) de la personne signalée et le commentaire concerné s'il y en a, et ton adresse e-mail seulement si tu demandes une réponse. Calosport n'y ajoute jamais tes données de suivi (repas, poids, séances). Ses serveurs sont situés dans l'Union européenne. Brevo agit comme sous-traitant.

> **Brevo**, the French provider that sends the emails related to your account (confirming your sign-up, changing your password) and forwards to us by email the messages you write with “Report”. For account emails, it receives your email address and the content of these messages. For “Report”, it receives the content of your message, the username (or first name) of the reported person and the comment concerned if there is one, and your email address only if you ask for a reply. Calosport never adds your tracking data (meals, weight, workouts). Its servers are located in the European Union. Brevo acts as a processor.

**D. Partie 5, paragraphe « Si tu nous écris par e-mail » : remplacer les deux premières phrases** (la suite, sur OVHcloud et Gmail, ne change pas)

> Si tu nous écris par e-mail ou avec « Signaler », nous recevons le contenu de ton message, et ton adresse si tu nous écris par e-mail ou si tu demandes une réponse. Nous les utilisons seulement pour te répondre, corriger le problème ou traiter le signalement, et nous les effaçons de notre boîte mail au plus tard un an après notre dernier échange.

> If you write to us by email or with “Report”, we receive the content of your message, and your address if you write by email or ask for a reply. We use them only to reply to you, fix the problem or handle the report, and we delete them from our mailbox at the latest one year after our last exchange.

**E. Partie 6 (mode hors ligne), phrase à ajouter à la fin**

> Un message « Signaler » écrit sans réseau est gardé de la même façon jusqu'à son envoi.

> A “Report” message written without a network is kept in the same way until it is sent.

**F. Partie 7 (durée), après la phrase sur le signalement d'un aliment**

> Un message envoyé avec « Signaler » est lié à ton compte dans notre base et effacé 90 jours après nous avoir été transmis par e-mail (6 mois au plus s'il n'a pas pu l'être), ou avec ton compte. Si la personne signalée supprime son compte, le lien avec elle et la copie de son commentaire sont effacés de notre base.

> A message sent with “Report” is linked to your account in our database and deleted 90 days after it was forwarded to us by email (6 months at most if it could not be), or with your account. If the reported person deletes their account, the link to them and the copy of their comment are deleted from our database.

## 2. Mise en service, dans cet ordre

1. Nathan valide les phrases ; les reporter dans les deux fichiers légaux.
2. Exécuter `supabase/migrations/schema_v87.sql` (vérifier d'abord avec `list_migrations` que v87 est libre).
3. Déployer la fonction `send-reports` (`supabase/functions/send-reports/`) **sans vérification JWT** (`verify_jwt: false`, comme `send-reminders` : elle vérifie elle-même le secret de la tâche planifiée, déjà dans le coffre).
4. Fusionner la branche sur `main` et changer le numéro `?v=`. Jamais avant l'étape 2 : la fenêtre dirait que le message n'est pas parti.
5. Nathan crée la clé (partie 3). Les messages écrits avant attendent et partent à ce moment-là.
6. Essai : un message de chaque type depuis un vrai compte, dont un avec « Je veux une réponse par mail ». Vérifier la réception (jusqu'à 5 min), les indésirables, et que « Répondre » vise la bonne adresse.

## 3. Ce que Nathan doit faire

Ne jamais coller la clé dans une conversation.

1. Sur Brevo : menu du compte, en haut à droite → **SMTP et API** → onglet **Clés API** → **Générer une nouvelle clé API**. Nom : « Calosport signalements ». Copier la clé (elle commence par `xkeysib-`). Ce n'est pas la clé SMTP déjà utilisée pour les mails du compte.
2. Sur Brevo : **Sécurité → Adresses IP autorisées** : désactiver le blocage pour les **clés API**. Les serveurs de Supabase changent d'adresse ; sinon, Brevo peut se mettre à refuser les envois après quelques semaines.
3. Sur Brevo : **Expéditeurs, domaines** : vérifier que `contact@calosport.fr` est un expéditeur validé, sinon l'ajouter (le code de validation arrive dans la boîte OVH).
4. Sur Supabase : projet Calosport → **Edge Functions → Secrets** → nom `BREVO_API_KEY`, valeur : la clé → **Save**.
5. Écrire un message depuis Réglages → « Signaler un problème », attendre 5 minutes.

Les noms exacts des menus de Brevo n'ont pas pu être vérifiés (site inaccessible depuis la session). Brevo limite le nombre de mails par jour selon l'offre, mails d'inscription compris : la base ne laisse partir que 60 signalements par 24 heures.

## 4. À savoir

- Retrouver un message, ou relancer un envoi : requêtes prêtes à la fin de `schema_v87.sql` (le numéro est dans l'objet du mail).
- Une demande d'accès (RGPD) d'une personne signalée se traite à la main, sans jamais révéler l'auteur du signalement.
- La boîte mail se vide à la main (un an au plus).
- Dans un cas rare (réponse de Brevo perdue juste après l'envoi), un même message peut arriver deux fois, avec le même numéro.

## 5. Texte à ajouter dans `CLAUDE.md`

- `report.js` + `tech-info.js` (chantier 88, chargés par `settings.html` et `social.html` ; `tech-info.js` aussi par `aide.html`) : « Signaler », `openReport()`, ou depuis Social `openReport({ userId, query, name } | { commentId, name, comment })`. Table fermée `reports` (`schema_v87`), RPC `send_report` (5 par 24 h, blocage dans la même demande), `get_my_reports` (export) ; `claim_reports`, `mark_report_sent`, `is_cron_secret` pour le serveur seulement. Mail par la fonction `send-reports` (tâche `calosport-send-reports`, 5 min, secret `BREVO_API_KEY`, 60 par 24 h) : texte toujours passé par `esc()`, jamais dans l'objet ; adresse de l'auteur seulement s'il demande une réponse. Hors ligne : `QUEUE_RPC` ; message refusé au retour du réseau = gardé par `stashReport` d'`offline.js` et rendu dans la fenêtre. La personne signalée ne doit jamais l'apprendre. Pas de déclencheur `refuse_blocked_pair` : on peut signaler quelqu'un qu'on a bloqué. Tests `node tests/simulation/signaler-check.js` (`PART=reglages|social|horsligne|affichage`) et `signaler-base-check.js` (vraie migration dans un Postgres local, faux Brevo).
