# État du site Boîtes APT

Mémoire entre les sessions de travail : à lire avant toute modification. Prime sur 02_specifications pour tout ce qui a été décidé depuis.

## En ligne

- Page de commande : https://goombana67.github.io/boites-apt/
- Admin : https://goombana67.github.io/boites-apt/admin.html (connexion Google)
- QR code à imprimer : `img/qr-commande.png` (pointe vers la page de commande)
- Dépôt : https://github.com/Goombana67/boites-apt (public), publié par GitHub Pages depuis `main`, racine.

## Configuration

- Firebase : projet `boites-apt`, offre Spark (gratuite). Google Analytics et Gemini désactivés.
- Firestore : base `(default)`, emplacement `europe-west9` (Paris), édition standard, créée en mode production.
- Authentication : fournisseur Google activé ; domaine autorisé ajouté : `goombana67.github.io`.
- SDK web Firebase 13.4.0 depuis le CDN gstatic (version vérifiée dans les notes de version officielles le 08/12/2026). Version à changer dans `js/firebase.js` et `js/admin.js`.
- Règles : `firestore.rules` est la référence. Elles se publient en collant le fichier dans la console Firebase (Firestore → Règles → Publier), faute de CLI connectée. Toujours garder la console identique au fichier.
- Admins : collection Firestore `admins`, un document par e-mail en minuscules (2 documents : Yoann et Florian). Se gère dans la console Firebase (Firestore → Données → admins). Ajouter un admin = ajouter un document dont l'identifiant est son e-mail Gmail.

## Fichiers

- `index.html` + `js/commande.js` : page de commande. `admin.html` + `js/admin.js` : admin.
- `js/panier.js` : composition d'une ligne et panier (partagé par la commande et la saisie manuelle).
- `js/commun.js` : vocabulaire (statuts, couvercles), limites, prix, téléphone, visuels neutres.
- `js/config.js` : configuration web Firebase (publique par conception, pas un secret).
- `docs/catalogue-depart.json` : catalogue chargé le 08/12/2026 (référence ; la vérité est dans Firestore, modifiable dans l'admin).

## Décisions et raisons

- **Liste des admins dans Firestore, pas dans le code** : le dépôt est public, on évite d'y publier des adresses e-mail. Les règles vérifient `admins/{email}` (e-mail vérifié).
- **10 lignes maximum par commande (au lieu de 20)** : Firestore limite à 1 000 le nombre d'opérations évaluées par requête de règles. Mesuré le 08/12 : avec une vérification complète par ligne, refus dès 4 à 10 lignes. Vérification allégée (10 champs exactement, textes d'une ligne ≤ 250 caractères au total, quantité 1 à 20, statut « À faire », imprimeur vide) et plafond à 10 : 10 lignes maximales acceptées, 11 refusées. Les vraies commandes comptaient au plus 6 lignes ; quantité jusqu'à 20 par ligne.
- **Produits « Boîte petit calibre » / « Boîte gros calibre »** : champ `categorieCalibre` ajouté aux produits pour filtrer la liste des calibres ; « Grande boîte » propose tous les calibres. Champ `avecCouvercle` ajouté (le drapeau n'a ni couvercle ni marquage).
- **Numéro de commande = identifiant du document** (4 caractères sans 0/O/1/I/L) : un numéro déjà pris est refusé par les règles et le site en tire un autre.
- **Prix variable** (grande boîte, sur mesure) : `prixUnitaire` null ; l'admin saisit le prix dans la ligne, le total se recalcule.
- **Couleur « Autre »** : enregistrée sous la forme `Autre : <texte>`.
- **Photos** : redimensionnées dans le navigateur (800 px max), JPEG < 150 Ko, stockées dans le champ `photo` du produit (Firestore). Pas de Cloud Storage. Testé : image 2400×1600 → 800×533, 113 Ko.
- **Suppressions à double appui** (« Supprimer » puis « Confirmer la suppression ») au lieu des boîtes de dialogue du navigateur.
- **App Check non activé** : demande reCAPTCHA et une configuration en plus ; anti-abus assuré par champ piège, bouton désactivé à l'envoi, limites dans les règles.
- **Modification d'une ligne en transaction** : évite qu'un changement de Florian écrase celui de Yoann au même moment.
- **Catalogue de départ** : 5 produits, 58 calibres (8 déjà commandés + calibres des boîtes BoxLoc de la collection Layer51 sur MakerWorld, relevés le 08/12/2026). Capacité = celle de la boîte standard Layer51, sauf .223/.308/6,5×55 SE (20) et .357 Magnum (25) d'après les notes du Sheet ; 6,5×47 à confirmer. Catégorie petit = armes de poing et percussion annulaire ; gros = carabine et fusil (dont calibres 12/16/20, 28, .410).
- **Visuels** : illustrations neutres en SVG (aucune image MakerWorld/Layer51).

## Tests réalisés le 08/12/2026 (en ligne, affichage 390 px de large)

- Commande de 3 lignes depuis la page publique : numéro affiché, téléphone invalide refusé.
- Admin : commande vue comme « nouvelle », tableau de bord juste ; statut, imprimeur, prix, livrée, payée, commentaire enregistrés ; mise à jour en temps réel ; vue « À imprimer » ; saisie manuelle ; modification d'un prix ; ajout/retrait de photo ; fermeture/réouverture des commandes (message de fermeture côté visiteur) ; export CSV ; suppression.
- Visiteur non connecté : lecture des commandes et des admins refusée ; modification/suppression de commande refusée ; modification du catalogue et des réglages refusée ; 15 commandes hors schéma refusées.
- Toutes les commandes de test supprimées.
- Non testé : refus d'un compte Google non autorisé (il faut un autre compte).

## Données importées

- 08/12/2026 : 3 commandes reprises du Google Sheet (toutes non livrées, non payées), dans Firestore uniquement. Les 6 formulaires d'un même client regroupés en une commande. Points à vérifier notés dans le commentaire interne de chaque commande.
- Le Google Form et le Google Sheet restent en place, en secours.

## Reste à faire

- Yoann : valider les prix (petit/gros calibre par calibre, grande boîte), les capacités « à confirmer » et le statut de licence Layer51.
- Remplacer les visuels neutres par des photos (Admin → Catalogue → Ajouter une photo).
- Imprimer le nouveau QR code et le mettre sur l'affiche.
- Après une mise à jour du site, un téléphone peut garder l'ancienne version jusqu'à 10 minutes (cache de GitHub Pages).
