# Boîtes APT

Site de commande de boîtes à munitions imprimées en 3D par Yoann et Florian, pour les licenciés du stand de tir APT Obernai. Retrait et paiement en main propre au stand, pas de paiement en ligne.

- Page de commande : https://goombana67.github.io/boites-apt/ (QR code à imprimer : `img/qr-commande.png`)
- Admin : https://goombana67.github.io/boites-apt/admin.html

## Administrer

1. Ouvrir l'admin et se connecter avec son compte Google (Yoann ou Florian).
2. **Commandes** : tableau de bord, puis chaque commande. Pour chaque ligne : statut (À faire / En cours / Fait) et imprimeur. Boutons Livrée / Payée, commentaire interne, Archiver, Supprimer (deux appuis).
3. **À imprimer** : lignes à faire et en cours, par imprimeur puis par couleur.
4. **Saisie** : enregistrer une commande reçue de vive voix au stand.
5. **Catalogue** : produits, prix, photos, calibres. **Réglages** : couleurs, imprimeurs, ouvrir/fermer les commandes.

Ajouter un admin : console Firebase → Firestore → collection `admins` → nouveau document dont l'identifiant est l'adresse Gmail.

Fonctionnement : pages statiques sur GitHub Pages + Firebase (Firestore et connexion Google, offre gratuite). La sécurité est dans `firestore.rules`. Détails, décisions et reste à faire : [docs/ETAT.md](docs/ETAT.md).
