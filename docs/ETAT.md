# État du site Boîtes APT

Mémoire entre les sessions de travail : à lire avant toute modification. Prime sur 02_specifications pour tout ce qui a été décidé depuis.

## Reprendre dans un nouveau chat (lire en premier)

État au 09/12/2026 : **v7.3 en ligne (`?v=14`)**, testée en ligne. Rien en attente.

1. Cloner `Goombana67/boites-apt` (dépôt public, branche `main`, publié tel quel par GitHub Pages, pas de compilation). Pousser avec `git -c push.negotiate=true push`.
2. Pour situer le code : section « Fichiers » ci-dessous. Admin = `admin.html` + `js/admin.js` (onglets Commandes, Impressions, Stock, Photos, Saisie, Réglages). Client = `index.html` + `js/commande.js`. Suivi de commande (étapes, modèles de message) = `js/suivi.js`. Composition d'une boîte = `js/panier.js`. Aperçu du couvercle = `js/apercu.js`. Styles = `css/style.css` (commun + client) et `css/admin.css`.
3. **Après chaque modification de CSS/JS : augmenter le numéro de version partout** (`sed -i 's/?v=14/?v=15/g' index.html admin.html js/*.js`), sinon les téléphones gardent l'ancienne version.
4. **Aperçu local sans toucher aux vraies données** : `python3 outils/maquette/rendu.py '[["imp","admin.html",390,844,"document.querySelector(\"[data-onglet=imprimer]\").click()"],["client","index.html",390,844,""]]'` → captures dans `outils/maquette/captures/`, liste des erreurs JS affichée. Données inventées dans `rendu.py` (3 commandes, imprimeurs Yoann/Florian/Bernard), Firebase remplacé par des faux modules. Pratique et économe pour vérifier une mise en page avant de publier.
5. **Vérification en ligne** : page de commande vérifiable sans connexion. L'admin exige une connexion Google d'un admin : par le Chrome de Yoann (extension Claude, déjà connecté) ou par le navigateur intégré de l'appli si Yoann s'y est connecté. Les mots de passe restent à Yoann. Commandes de test : données inventées, à supprimer ensuite ; ne jamais toucher aux vraies commandes ni à l'article de stock réel.
6. **Règles Firestore** : modifier `firestore.rules`, puis les publier dans la console Firebase (Firestore → Règles), en remplaçant le texte de l'éditeur, par exemple en JS : `document.querySelector('.cm-content').cmView.view.dispatch({changes:{from:0,to:view.state.doc.length,insert:TEXTE}})`, puis « Publier ». Yoann autorise à cliquer soi-même sur « Publier » (09/12/2026). Garder la console identique au fichier. **Publier les règles avant de pousser du code qui en dépend.** Attention à la limite de 1 000 expressions par requête (voir « 10 lignes maximum »).
7. En fin de chat : mettre à jour ce fichier (Mises à jour, Décisions, Reste à faire) et pousser.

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
- `docs/catalogue-depart.json` : catalogue chargé le 08/12/2026, version 2 (référence ; la vérité est dans Firestore, modifiable dans l'admin).
- `outils/maquette/` : aperçu local avec des données inventées (outil de travail, pas publié comme page).
- `fonts/` : polices Barlow et Big Shoulders Stencil (licence OFL), hébergées avec le site.
- `img/produits/` : photos des boîtes de Yoann et Florian (recadrées en carré 720 px, ~100 Ko, métadonnées et GPS retirés).

## Décisions et raisons

- **Liste des admins dans Firestore, pas dans le code** : le dépôt est public, on évite d'y publier des adresses e-mail. Les règles vérifient `admins/{email}` (e-mail vérifié).
- **10 lignes maximum par commande (au lieu de 20)** : Firestore limite à 1 000 le nombre d'opérations évaluées par requête de règles. Mesuré le 08/12 : avec une vérification complète par ligne, refus dès 4 à 10 lignes. Vérification allégée (10 champs exactement, textes d'une ligne ≤ 250 caractères au total, quantité 1 à 20, statut « À faire », imprimeur vide) et plafond à 10 : 10 lignes maximales acceptées, 11 refusées. Les vraies commandes comptaient au plus 6 lignes ; quantité jusqu'à 20 par ligne.
- **Catalogue par taille (v2, 08/12/2026, d'après le Google Form modifié et les indications de Yoann)** : Mini boîte 5 € (10 cartouches) ; Petite boîte 10 € ; Boîte normale – petit calibre 10 € ; Boîte normale – gros calibre 15 € ; Grande boîte 20 € ; Drapeau de chambre vide 2 € (avec calibre, sans couleur) ; Boîte sur mesure sur devis. La normale est séparée en deux produits pour que le prix soit fixe et connu à la commande.
- **Familles de calibres** (`categoriePrix` des calibres) : `petit` (armes de poing et .22), `gros` (carabine), `chasse` (calibres 12, 16, 20). Chaque produit liste les familles qu'il propose (`categoriesCalibre`, tableau) ; les calibres de chasse ne sont proposés que dans la Grande boîte et le drapeau. Chaque liste se termine par « Autre calibre (préciser) », enregistré sous la forme `Autre : <texte>`. 28 calibres et 36 couleurs repris du Google Form.
- **Couleur de l'écriture & de l'insert** : nouveau libellé du champ `couleurCouvercle` (nom de champ inchangé pour ne pas toucher aux règles ni aux commandes existantes).
- **Marquage du couvercle** : le calibre et le dessin de la munition sont toujours imprimés (`couvercle` = « Calibre + silhouette de munition ») ; le client peut ajouter un texte (`texteCouvercle`, 30 caractères). Les trois choix de marquage de la v1 sont retirés, comme dans le Form.
- **Capacité des calibres** : plus affichée aux clients (elle dépend de la taille de boîte) ; le champ reste dans l'admin.
- **Champ `avecCouvercle`** des produits = « couleurs et personnalisation » (faux pour le drapeau).
- **Numéro de commande = identifiant du document** (4 caractères sans 0/O/1/I/L) : un numéro déjà pris est refusé par les règles et le site en tire un autre.
- **Prix variable** (grande boîte, sur mesure) : `prixUnitaire` null ; l'admin saisit le prix dans la ligne, le total se recalcule.
- **Couleur « Autre »** : enregistrée sous la forme `Autre : <texte>`.
- **Photos** : plusieurs par produit (champ `photos`, tableau, 5 max), défilables sur la carte. Photos de départ servies depuis `img/produits/` ; celles ajoutées dans l'admin sont redimensionnées dans le navigateur (800 px max), JPEG < 150 Ko, et stockées dans le produit (Firestore). Pas de Cloud Storage. Testé : ajout et retrait.
- **Suppressions à double appui** (« Supprimer » puis « Confirmer la suppression ») au lieu des boîtes de dialogue du navigateur.
- **App Check non activé** : demande reCAPTCHA et une configuration en plus ; anti-abus assuré par champ piège, bouton désactivé à l'envoi, limites dans les règles.
- **Modification d'une ligne en transaction** : évite qu'un changement de Florian écrase celui de Yoann au même moment.
- **Catalogue de départ** : 5 produits, 58 calibres (8 déjà commandés + calibres des boîtes BoxLoc de la collection Layer51 sur MakerWorld, relevés le 08/12/2026). Capacité = celle de la boîte standard Layer51, sauf .223/.308/6,5×55 SE (20) et .357 Magnum (25) d'après les notes du Sheet ; 6,5×47 à confirmer. Catégorie petit = armes de poing et percussion annulaire ; gros = carabine et fusil (dont calibres 12/16/20, 28, .410).
- **Visuels** : photos de Yoann et Florian ; à défaut, illustrations neutres en SVG (aucune image MakerWorld/Layer51).
- **Design (v3, 08/12/2026)** : couleurs tirées des boîtes (vert caisse #2F5A2C, sable #DCCFA9, gris béton #E4E6E1) ; orange du drapeau de chambre vide (#F26B1D, texte foncé dessus pour le contraste) réservé aux actions. Pochoir Big Shoulders Stencil pour la marque, les prix et les numéros ; Barlow pour le texte. Polices hébergées dans le dépôt plutôt que Google Fonts : aucun service tiers en plus.
- **Aperçu du couvercle** (`js/apercu.js`, module sans dépendance) : forme selon la boîte (mini quasi carrée sans munition, petite carrée, normale en long, grande à deux fermoirs, sur mesure sans calibre) ; munition au trait selon le calibre (carabine, poing, revolver, .22/percussion annulaire, chasse) ; calibre abrégé comme sur les couvercles (308, 22LR, 357 MAG, 12GA). Dessins originaux, inspirés du style au trait des couvercles, sans reprise d'image Layer51.
- **Page de commande** : liste des tailles qui s'ouvre sur place (le configurateur se déplace dans la boîte ouverte), aperçu du couvercle en direct (couleurs, calibre, pseudo), pastilles de couleur (teintes approximatives définies dans `js/commun.js`, couleur inconnue = pastille rayée), barre panier fixée en bas, ticket de confirmation.
- **Admin** : barre d'onglets en bas (Commandes, Impressions, Stock, Photos, Saisie, Réglages) ; tuiles du tableau de bord cliquables comme filtres ; puces de filtre ; commandes repliées en une ligne (dépliage conservé pendant les mises à jour en temps réel) ; catalogue et calibres rangés dans Réglages.
- **Banque de photos des impressions (admin seulement)** : bouton « Photo » sur chaque ligne de commande, ou « Ajouter une photo » dans l'onglet Photos. Miniature (320 px, ~25 Ko max) dans `bibliotheque/{id}` avec boîte, calibre, couleurs, texte, numéro de commande, ligne, date, auteur ; photo complète (1200 px, ~260 Ko max) dans `bibliothequePhotos/{id}`, chargée seulement à l'ouverture. Aucun nom de client dans la banque, pour pouvoir la montrer plus tard. Règles : lecture et écriture admins seulement.
- **Stock (admin seulement)** : onglet Stock, collection `stock/{id}` (boîte, produitId, calibre, famille, couleurs, texte, quantité). Ajout avec le même sélecteur que les clients et l'aperçu du couvercle ; une boîte identique déjà en stock augmente la quantité au lieu de créer une ligne. Boutons − / + et saisie directe de la quantité ; à 0, l'article reste grisé et peut être retiré. Les lignes de commande non faites affichent « En stock : N » quand une boîte identique (boîte, calibre, couleurs, texte) est en stock. Règles : admins seulement.
- **Grande boîte** : 20 à 30 € (prix variable, montant fixé par l'admin dans la ligne).
- **Notification des nouvelles commandes (choix de Yoann, 08/12/2026)** : appli ntfy (service tiers demandé). Après chaque commande passée sur le site, la page envoie un message au sujet ntfy `boites-apt-7obbgc996ybb17` sur https://ntfy.sh : numéro, nombre d'articles, total et détail des boîtes, sans nom ni téléphone ; un appui ouvre l'admin. Le sujet est forcément visible dans le code public (envoi depuis le navigateur du client, pas de serveur sur l'offre gratuite) : quelqu'un qui le lit pourrait s'y abonner ou envoyer de faux messages ; pour en changer, modifier `js/config.js` et se réabonner. Un échec d'envoi ne bloque jamais la commande. Les saisies au stand ne notifient pas. Historique : liste des notifications dans l'appli ntfy ; l'admin (filtre « Nouvelles ») reste la référence.
- **Couleurs** : 55 couleurs Bambu Lab (30 PLA Basic, 25 PLA Matte) relevées le 08/12/2026 dans les fiches « code hexadécimal » officielles des pages produits du store Bambu EU. Réglages : `couleurs` (noms en français), `teintes` (nom → #hex), `gammes` (nom → PLA Basic / PLA Matte), `refsBambu` (nom → nom anglais de la bobine, affiché dans À imprimer). Révision du 08/12 à la demande de Yoann : une seule palette de 53 couleurs rangées par teinte, sans distinction Basic / Matte pour le client (noir et blanc fusionnés), `gammes` vide ; la bobine exacte (gamme + nom Bambu) reste dans `refsBambu`, visible seulement dans À imprimer. Éditable dans Réglages, une ligne par couleur : `nom | #teinte | gamme | nom Bambu`. Les anciennes couleurs des commandes existantes gardent une teinte de secours.
- **Contenances** : champ `capacites` des calibres (`mini`, `petite`, `normale`, `grande`, texte). Relevées dans la collection Layer51 (titres des modèles), en faisant correspondre nos tailles aux leurs : Mini = « Pocket », Petite = « MINI », Normale = boîte standard, Grande = « double » / 100 cartouches. 6,5×55 SE (absent de Layer51) : petite 20 d'après le Sheet. Affichées au client dans la liste des calibres et sous le calibre choisi (avec la comparaison des tailles) ; vide = « on te la confirme au stand ». Les autres tailles disponibles pour le calibre sont des boutons : un appui ouvre cette boîte en gardant calibre, couleurs, texte et quantité (et la ligne en cours de modification), après une fenêtre de confirmation (élément `<dialog>`) qui compare la boîte actuelle et la nouvelle : nom, contenance pour le calibre, prix pièce et total ; une fois validé, la nouvelle boîte s'ouvre en haut de l'écran avec un court avis (09/12/2026). Testé sur ordinateur (clic souris) et en largeur téléphone. Remplace l'ancien champ `capacite`.
- **Stock, détenteur** : champ `detenteur` (liste des imprimeurs), choisi à l'ajout (par défaut l'admin connecté) et modifiable sur chaque boîte ; deux boîtes identiques chez deux personnes restent séparées ; le repère « En stock » des commandes indique chez qui.
- **Atelier des impressions (v6, 09/12/2026)** : l'onglet « Impressions » (ex « À imprimer ») ouvre par défaut sur « Mes impressions » (lignes dont l'imprimeur est l'admin connecté, reconnu par son prénom Google). En haut, une carte par imprimeur (pastille de couleur et initiale, nombre en cours / à faire) et une carte « Sans imprimeur » : un appui filtre. Vues : Mes impressions, Tout l'atelier, Sans imprimeur, ou une personne. Les lignes sont groupées par état (En cours puis À faire) puis par bobine de la boîte, pour enchaîner les impressions de même couleur. Chaque fiche : aperçu du couvercle, calibre et contenance, couleurs avec nom Bambu, texte, numéro de commande, repère stock, et une seule action principale (« Je m'en occupe » si personne, « Démarrer l'impression » si à faire, « Terminé » si en cours) ; photo, changement d'imprimeur et « Remettre à faire » en secondaire. Le compteur sur l'onglet = mes impressions restantes. Couleurs des imprimeurs fixes (Yoann vert, Florian orange, autres dans l'ordre de la liste). Aucun champ Firestore nouveau, règles inchangées.
- **Commandes (v6)** : tuile « N impressions pour toi » en tête du tableau de bord ; chaque commande repliée montre un jeton par ligne (initiale et couleur de l'imprimeur, plein = fait, cerclé = à faire, point = en cours, « ? » = personne) ; montant « + à confirmer » en petit sous le prix.
- **Page de commande (v6)** : trois étapes dans le bandeau (Compose / On l'imprime / Retrait et paiement au stand), bande de photos des boîtes, et sur chaque taille la fourchette de contenance (« 8 à 32 cartouches selon le calibre »).
- **Numéro de version des fichiers (`?v=9` au 09/12)** : ajouté aux liens CSS/JS des deux pages et à chaque `import` local, pour que téléphones et PC chargent la nouvelle version tout de suite au lieu de garder l'ancienne jusqu'à 10 minutes. À chaque mise à jour, augmenter le numéro partout (le même partout, sinon un module serait chargé deux fois) : `sed -i 's/?v=9/?v=10/g' index.html admin.html js/*.js`.
- **Suivi des commandes (v7, 09/12/2026, demande de Yoann)** :
  - Commande : champ `email` facultatif (validé, 100 caractères max ; règles : 12 champs, ou 13 si le 13e est un e-mail valide). Saisie au stand : e-mail facultatif aussi.
  - Champs admin de la commande : `receptionnee` / `receptionneeLe`, `prete` / `preteLe` (cases « Marquer réceptionnée » et « Marquer terminée »), `prevenuReception` et `prevenuPrete` = `{le, par, via}` (SMS, e-mail, copie, de vive voix) ou null.
  - Étape (`js/suivi.js`, `etapeDe`) : livrée > terminée > en cours (au moins une ligne En cours ou Fait, automatique) > réceptionnée > envoyée.
  - **Fiche publique `suivi/{numero}`** : `etape`, `lignes` [{produit, calibre, quantite, statut}], `creeLe`, `majLe`. Aucun nom, téléphone, e-mail ni texte de couvercle. Raison : les commandes restent illisibles aux visiteurs ; le client ne lit que cette fiche, par son numéro (lecture unitaire publique, liste interdite). Créée par le client dans le même lot que la commande (règles : 2 champs, étape « envoyee », la commande n'existait pas avant et existe après) ; ensuite tenue à jour par l'admin ouvert (`synchroniserSuivi` : n'écrit que ce qui change, comparaison champ par champ, garde-fou 30 envois/min ; crée aussi les fiches manquantes, ex. vieilles commandes). Supprimée avec la commande. Une fiche par numéro peut être devinée (≈ 900 000 numéros) : elle ne révèle que des boîtes et une étape.
  - Page de commande : encart « Suivre ma commande » en haut (numéro → étapes et état de chaque boîte), numéros passés sur ce téléphone en raccourcis (localStorage), lien direct `?suivi=NUM`, bouton « Suivre ma commande » sur le ticket.
  - Admin : bloc « Suivi client » dans chaque commande ; cocher ouvre une fenêtre avec le message prêt (modifiable) et les boutons SMS (lien `sms:`), E-mail (lien `mailto:`), Copier, « Déjà prévenu » ; l'envoi est noté (qui, quand, comment), annulable. Tuile et filtre « Clients à prévenir » (réceptionnée ou terminée sans message, ou toutes les boîtes faites mais pas marquée terminée). « Nouvelle » = ni réceptionnée ni attribuée ni démarrée.
  - Modèles de message éditables dans Réglages (stockés dans `prive/reglages.modeles`, repères {nom} {numero} {detail} {total} {lien} ; vide = texte d'origine).
  - **Envoi manuel plutôt qu'automatique** : sans serveur (offre gratuite), un service d'e-mail appelé depuis le navigateur exposerait sa clé dans le code public ; les liens sms:/mailto: font l'envoi en un appui depuis le téléphone, sans compte ni coût.
- **Compose ta boîte (v7.1, 09/12/2026, demande de Yoann)** : en tête de l'étape 1, le client choisit son calibre (liste par famille, + « Mon calibre n'est pas dans la liste ») ; s'affichent les tailles qui le prennent avec leur contenance et leur prix (vraies boîtes seulement : mini, petite, normale, grande) ; un appui ouvre la bonne boîte avec le calibre déjà choisi. Code : `preparerParCalibre` dans `js/commande.js`. L'encart « Suivre ma commande » est en bas de la page (demande de Yoann).
- **Volets de l'admin (v7.1)** : un parcours unique, chaque commande au bon endroit.
  - Nouvelles : ni réceptionnée, ni attribuée, ni démarrée.
  - En fabrication : prise en compte, au moins une boîte pas faite, pas marquée terminée.
  - Clients à prévenir : voir Suivi.
  - À livrer : prête (marquée terminée ou toutes les boîtes faites) et pas livrée.
  - À encaisser : pas payée et (prête ou déjà livrée) ; le montant des commandes en fabrication s'affiche à part (« à venir »).
  - Finies : livrées et payées ; sorties de la vue par défaut « En cours » (à archiver quand on veut).
  - Sur chaque commande, les puces « À livrer » / « À encaisser » n'apparaissent que si elles s'appliquent (plus de « Pas livrée / Pas payée » partout).
- **Bandeau de photos (v7.2, 09/12/2026, demande de Yoann)** : collection publique `vitrine/{id}` (`photo`, `legende`, `ordre`), lecture pour tous, écriture admins. Réglages → « Photos du bandeau » : ajout (plusieurs à la fois, réduites dans le navigateur à 480 px et 60 Ko max), ← → pour l'ordre, ✕ en double appui pour retirer, 12 maximum. Collection vide = photos des boîtes du catalogue (8 premières) ; à la première modification, cette liste par défaut est recopiée dans la collection puis modifiée (toute la liste est réécrite d'un coup, ordre 0, 1, 2…). Depuis le 09/12, la collection contient les 8 photos d'origine dans l'ordre d'origine. Code : `chargerVitrine` / `vitrineParDefaut` dans `js/commun.js`, `rendreVitrine` dans `js/admin.js`.
  - Depuis la banque de photos (v7.3) : bouton « Choisir dans nos photos » dans Réglages (grille de la banque, un appui = ajout) et « Mettre dans le bandeau » dans la visionneuse d'une photo. La photo complète est copiée et réduite (480 px, 60 Ko) ; champ `source` = id de la photo de la banque, pour afficher « ✓ Dans le bandeau » et éviter les doublons ; légende = boîte · calibre seulement (pas de nom de client ni de texte de couvercle). Retirer du bandeau ne supprime pas la photo de la banque.
- **Lien des fichiers 3D** : stocké dans `prive/reglages` (admins seulement), pas dans le dépôt public ; modifiable dans Réglages ; bouton « Fichiers 3D (Drive) » dans À imprimer.

## Tests réalisés le 08/12/2026 (en ligne, affichage 390 px de large)

- Commande de 3 lignes depuis la page publique : numéro affiché, téléphone invalide refusé.
- Admin : commande vue comme « nouvelle », tableau de bord juste ; statut, imprimeur, prix, livrée, payée, commentaire enregistrés ; mise à jour en temps réel ; vue « À imprimer » ; saisie manuelle ; modification d'un prix ; ajout/retrait de photo ; fermeture/réouverture des commandes (message de fermeture côté visiteur) ; export CSV ; suppression.
- Visiteur non connecté : lecture des commandes et des admins refusée ; modification/suppression de commande refusée ; modification du catalogue et des réglages refusée ; 15 commandes hors schéma refusées.
- Toutes les commandes de test supprimées.
- Non testé : refus d'un compte Google non autorisé (il faut un autre compte).

## Mises à jour

- 08/12/2026 (v2) : catalogue par taille, photos réelles, listes du Google Form, « couleur de l'écriture & de l'insert », personnalisation libre du couvercle, « Autre calibre ». Testé en ligne (390 px) : commande avec Autre calibre, texte de couvercle, grande boîte calibre 12 et drapeaux sans couleur ; affichage admin ; ajout/retrait de photo. Commande de test supprimée.

- 08/12/2026 (v3) : refonte visuelle client et admin, banque de photos, lien Drive. Testé en ligne (390 px) : commande 2 lignes (aperçu, pastilles, barre panier, ticket) ; admin (tableau de bord, dépliage, statut, imprimeur, photo d'impression ajoutée puis supprimée, visionneuse, À imprimer avec lien Drive, Saisie, Réglages) ; visiteur : banque de photos et lien Drive illisibles, écriture refusée. Commande et photo de test supprimées.

- 08/12/2026 (v4) : onglet Stock, grande boîte 20 à 30 €, nouveau lien des fichiers 3D (dans `prive/reglages`). Testé en ligne : ajout au stock, regroupement, −/+, repère « En stock » sur une commande, refus pour un visiteur. Commande et stock de test supprimés.

- 08/12/2026 (v5) : notification ntfy, couleurs Bambu, contenances, détenteur du stock, nouveau lien Drive. Testé en ligne : commande → notification reçue sur ntfy.sh (vérifiée par lecture du sujet) ; contenances et onglets de gammes côté client ; stock avec détenteur ; repère « En stock : 1 (Florian 1) » ; nom Bambu dans À imprimer. Commande et stock de test supprimés.

- 09/12/2026 (v6) : refonte de l'ergonomie admin (atelier des impressions, mes impressions, jetons par commande) et client (étapes, photos, contenances par taille). Vérifié sur une copie locale avec des données inventées (téléphone 390 px et ordinateur 1280 px, aucune erreur). En ligne (375 px) : page de commande vérifiée (étapes, photos, contenances, plus de contenance sur le drapeau, nouvelle version chargée sans forcer grâce à `?v=7`). Admin en ligne non vérifié : le navigateur utilisé n'était pas connecté au compte Google. Aucune commande de test créée.
- 09/12/2026 (v6.1, `?v=8`) : photos d'exemple de la boîte ouverte réduites en vignettes de 96 px (elles prenaient presque toute la largeur), note « Fais glisser » retirée. Étapes du bandeau : le décalage vu sur iPhone venait de l'ancienne feuille de style gardée en cache (avant `?v=`), la version en ligne est correcte ; numéro de version passé à 8.

- 09/12/2026 (v6.2, `?v=9`) : appui sur une vignette d'exemple = visionneuse plein écran (balise `dialog`, photos à faire glisser, compteur, « Fermer » ou appui sur le fond) ; pointillés entre les vignettes et l'aperçu du couvercle. Vérifié en local à 390 px, sans erreur.

- 09/12/2026 (v7, `?v=10` puis `?v=11`) : suivi des commandes (voir Décisions). Règles publiées avant le code. Testé en ligne (Chrome de Yoann, largeur PC : la fenêtre n'a pas pu être réduite ; mise en page téléphone vérifiée en local à 390 px) : commande avec e-mail → numéro, suivi « Envoyée » ; admin : Réceptionnée + fenêtre de message (SMS, e-mail, copie, de vive voix) + « prévenu » noté ; ligne En cours → suivi « En cours » ; tout fait → bouton « Tout est fait : marquer terminée », « À prévenir » ; Terminée → suivi « Terminée » vu par le lien direct. Visiteur : lecture d'une fiche OK ; liste, modification, suppression, création seule, étape « prete », lecture de commande, champ inconnu, e-mail invalide, `receptionnee:true` : refusés. Bug trouvé et corrigé en `?v=11` : comparaison sensible à l'ordre des champs → réécritures en boucle et fiche d'une commande supprimée recréée. Fiches de suivi des 3 vraies commandes créées automatiquement (commandes elles-mêmes inchangées). Commandes et fiches de test supprimées.

- 09/12/2026 (v7.1, `?v=12`) : « Compose ta boîte » par calibre, suivi en bas de page, volets de l'admin redéfinis. Vérifié en local (390 px, aucune erreur) puis en ligne : 28 calibres en 3 familles, 9 mm → 4 tailles avec contenance, appui → Petite boîte ouverte avec le calibre choisi ; admin avec les vraies commandes : BU4F seule dans À livrer et À encaisser (15 €, 145 € à venir), C5HJ et GX7H en fabrication. Aucune donnée modifiée, aucune commande de test.

- 09/12/2026 (v7.2, `?v=13`) : bandeau de photos modifiable. Règle `vitrine` publiée avant le code. Testé en ligne : déplacement (la liste par défaut devient la collection), ajout d'une photo de test (4 Ko après réduction) vue côté client (9 photos), retrait, ordre d'origine remis (8 photos) ; visiteur : écriture et suppression refusées.

- 09/12/2026 (v7.3, `?v=14`) : bandeau depuis la banque de photos. Testé en ligne : ajout d'une photo de la banque (26 Ko, légende boîte · calibre), « ✓ Dans le bandeau » dans le sélecteur et la visionneuse, « Mettre dans le bandeau » sur une autre, puis retrait : bandeau revenu à ses 8 photos.

## Données importées

- 08/12/2026 : 3 commandes reprises du Google Sheet (toutes non livrées, non payées), dans Firestore uniquement. Les 6 formulaires d'un même client regroupés en une commande. Points à vérifier notés dans le commentaire interne de chaque commande.
- Le Google Form et le Google Sheet restent en place, en secours.

## Reste à faire

- Vérifier la v6 en ligne (onglet Impressions sur téléphone : « Je m'en occupe », « Démarrer », « Terminé »), puis supprimer toute commande de test.
- Essayer le bouton SMS depuis un vrai téléphone (le message doit arriver pré-rempli ; sur certains iPhone anciens, le texte peut ne pas se remplir : utiliser « Copier »).
- Acquis : licence Layer51 en règle, QR code affiché au stand, prix, contenances, notifications ntfy et stock vérifiés (confirmé par Yoann).
- Rappel : la page elle-même (index.html, admin.html) peut rester en cache jusqu'à 10 minutes après une mise à jour ; Ctrl + F5 sur PC pour forcer.
