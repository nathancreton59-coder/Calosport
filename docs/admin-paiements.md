# Rubrique « Paiements » de l'espace administrateur

Demandée par Nathan le 2 janvier 2027. **Codée, pas en ligne.** Elle ne sert qu'avec Calosport+ (branche `claude/project-thread-4exlv6`).
Sans Calosport+, l'espace administrateur marche normalement et la rubrique affiche « pas encore installé ».

## Ce qu'elle fait

- Offrir Calosport+ à un compte (1 à 24 mois, ou à vie), ou retirer un accès offert. Jamais un membre fondateur ni un achat.
- Codes promo : un nombre de mois ou à vie, avec ou sans date de fin, avec ou sans nombre maximal. La personne entre le code sur `plus.html`, ou ouvre `plus.html?code=CODE`.
- Offre aux premiers inscrits : nombre de places et durée réglables. Les membres fondateurs prennent une place. Donnée à la fin de l'inscription.
- Chiffres (abonnés, revenu estimé, formules) et historique des actions.

Les mois offerts allongent `plus_accounts.trial_until` : l'appli et le paiement les comprennent sans changement. Conséquence : un compte qui utilise un code n'a plus l'essai de 14 jours à part, et `plus.html` écrit « Ton essai est en cours ».

## À faire au lancement de Calosport+

1. Renommer la migration de Calosport+ en `schema_v93.sql`, l'exécuter, puis `schema_v94.sql` (après `schema_v92` = espace administrateur).
2. Dans `plus.html`, ajouter `<script src="plus-code.js?v=…"></script>` juste avant `plus-page.js`.
3. Conditions de vente, confidentialité et registre : ajouter les codes promo et les accès offerts (accord de Nathan).
4. Lancer `node tests/simulation/admin-check.js`, `plus-check.js` et `plus-base-check.js`.

## Pas fait

Les codes de réduction (« -20 % sur l'abonnement ») : ils passent par Stripe, dont le compte n'existe pas encore.
