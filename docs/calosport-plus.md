# Calosport+ : mode d'emploi

État : **codé, pas en ligne**. Tout est sur une branche. Rien n'est fait dans Supabase, aucun mail n'est parti, aucun compte de paiement n'existe.

Aperçu privé pour vérifier (la vraie appli, avec de fausses données) : https://claude.ai/artifact/LrLh4W2WV77UhYydHpqFSZ, refait par `outils/apercu-plus/build.py`.

## Ce qui a été décidé (Nathan, 27 déc. 2026)

- Prix : 2,99 € par mois, 19,99 € par an, 49,99 € à vie. Essai de 14 jours, une fois par compte, sans carte bancaire.
- Paiement par Stripe.
- Les comptes déjà inscrits le jour du lancement deviennent « Membre fondateur » : tout gratuit à vie, avec un mail de remerciement.
- Si Calosport s'arrête : trois mois de préavis et remboursement des achats à vie de moins d'un an (accord de Nathan le 28 déc. 2026).
- Recettes gratuites : chacun choisit ses 12, puis un échange par mois (28 déc. 2026).
- Défis entre amis et rappels de compléments : gratuits. Exporter ses données et supprimer son compte : toujours gratuits.

| | Gratuit | Calosport+ |
|---|---|---|
| Recettes | 12 choisies par la personne (un échange par mois ensuite), plus les siennes | toutes |
| Semaine de repas | non (liste de courses à la main : oui) | oui |
| Repas enregistrés, photos | 5 de chaque | sans limite |
| Programmes | Full body | tous, plus « Créer mon programme » |
| Pendant la séance | séries de la dernière fois reprises | charges et répétitions proposées |
| Objectif ajusté, calories selon le jour | non | oui |
| Prévision de poids, habitudes, volume par muscle, records par répétitions | non | oui |
| Bilan du mois | simple | complet, plus PDF |
| « J'ai peu de temps », programme recalculé, programme de course, équilibre des muscles | non | oui |
| Session cuisine, remplacer un ingrédient, « Je mange au resto » | non | oui |
| Comparer deux séances ou deux mois | non | oui |
| Coach de la semaine, couleurs de l'appli (nouveautés) | non | oui |

Les 8 nouveautés du 1er janv. 2027 (trois lignes « J'ai peu de temps », « Session cuisine », « Comparer ») ne demandent ni migration ni fonction serveur. Avant de lancer, relire la liste des fonctions des conditions de vente si elle doit les citer (accord de Nathan).

Ce que la personne a déjà enregistré n'est jamais caché ni supprimé quand elle repasse en gratuit.

## À faire par Nathan avant le lancement

1. **Un statut** pour vendre (micro-entreprise par exemple) : sans SIRET, on ne peut pas encaisser.
2. **Un médiateur de la consommation** : adhésion obligatoire quand on vend à des particuliers.
3. **Donner à Claude** les informations de `LEGAL_SELLER` (`legal-texts.js`) : nom, adresse, SIRET, téléphone, médiateur. Elles seront visibles de tous : une adresse de domiciliation évite de publier son adresse personnelle.
4. **Relire les conditions de vente** (`legal.html#vente`), si possible avec un professionnel. Point à confirmer : « TVA non applicable, article 293 B » (vrai seulement en franchise de TVA).
5. **Créer le compte Stripe**, au nom de l'entreprise, puis :
   - Développeurs → Clés API : copier la clé secrète (`sk_live_…`) ;
   - Développeurs → Webhooks → Ajouter : adresse `https://chudgiyvesnjftggbpyx.supabase.co/functions/v1/plus`, événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed` ; copier le secret de signature (`whsec_…`) ;
   - Paramètres → Facturation : si un paiement échoue plusieurs fois, « annuler l'abonnement » ; activer les reçus par mail ; mettre le nom, l'adresse et la mention de TVA sur les factures.
6. **Coller les deux clés dans Supabase** (Edge Functions → Secrets), sous les noms `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET`. Jamais dans une conversation ni dans le dépôt, qui est public.

Les produits et les prix n'ont pas à être créés à la main : la fonction le fait au premier achat.

## Essayer avant de lancer

Stripe a un mode test : clés `sk_test_…` et `whsec_…` du mode test dans les secrets, puis carte `4242 4242 4242 4242`. L'achat n'est possible qu'une fois Calosport+ lancé, donc l'essai complet se fait sur une copie de la base (branche Supabase), pas sur la vraie.

## Lancer (par Claude, seulement après « oui, mets en ligne »)

Dans cet ordre, le même jour :

1. Vérifier que `LEGAL_SELLER` est rempli, mettre à jour `LEGAL_UPDATED`, `LEGAL_EN_FOR` et `LEGAL_EN_DATE`, puis relancer `node tests/simulation/plus-check.js` et `plus-base-check.js`.
2. Exécuter `supabase/migrations/schema_v92.sql` (vérifier le numéro avec `list_migrations`). Rien ne change pour les gens.
3. Déployer la fonction `plus` **sans vérification JWT** (`index.ts` + `mails.ts`).
4. Fusionner la branche sur `main`. Tant que l'étape 5 n'est pas faite, l'appli ne montre rien de Calosport+.
5. Lancer : `select private.plus_launch();`. Les inscrits deviennent fondateurs et leurs mails partent dans le quart d'heure.
6. Dans `outils/pages-publiques.js`, retirer le filtre `!th.plus` et relancer le script (questions de l'aide visibles par les moteurs de recherche).
7. Faire un vrai achat avec un autre compte, vérifier la facture, puis « Renoncer au contrat ici » : l'argent doit revenir.

Revenir en arrière : `update private.plus_config set launched_at = null;`. Tout redevient ouvert à tous ; les abonnements déjà pris continuent chez Stripe et sont à arrêter là-bas.

## Au quotidien

- Offrir Calosport+ : requête 3 à la fin de `schema_v92.sql`. Compter les comptes par formule : requête 4.
- Rembourser quelqu'un après les 14 jours : dans Stripe, sur le paiement. L'accès s'arrête tout seul pour un achat à vie ; pour un abonnement, l'annuler aussi.
- Changer un prix : `OFFERS` (`supabase/functions/plus/index.ts`), `PLUS_PRICES` (`plus.js`), `mails.ts` et les conditions de vente, tous ensemble. Les abonnés en cours gardent leur prix.

## Limites connues

- Seules les limites de photos et de repas enregistrés sont vérifiées par la base. Les autres verrous sont dans l'appli : une personne technique peut les contourner sur son propre appareil. Elle n'accède à rien qui appartienne à quelqu'un d'autre.
- Une vente depuis une appli de l'App Store ou de Google Play a ses propres règles et commissions : ce paiement est prévu pour le site.
- Modification d'un abonnement (mensuel vers annuel) : pas encore possible directement, il faut résilier puis reprendre à la fin de la période. Passer « à vie » est possible à tout moment.
