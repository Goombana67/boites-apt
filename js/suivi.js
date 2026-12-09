// Suivi de commande : vocabulaire commun à la page de commande et à l'admin.
// Le client lit seulement suivi/{numero} (étape et boîtes, sans nom ni téléphone) ;
// l'admin tient ce document à jour à partir de la commande (voir synchroniserSuivi dans admin.js).

// Étapes dans l'ordre, telles que le client les voit.
export const ETAPES = [
  ["envoyee", "Envoyée", "On a bien ta commande, on la regarde très vite."],
  ["receptionnee", "Réceptionnée", "On a pris ta commande en compte."],
  ["en-cours", "En cours", "On imprime tes boîtes."],
  ["prete", "Terminée", "Tout est prêt : passe la récupérer au stand, paiement sur place."],
  ["livree", "Récupérée", "Commande remise. Merci et bons tirs !"],
];
export const libelleEtape = (e) => (ETAPES.find((x) => x[0] === e) || ETAPES[0])[1];

// Étape d'une commande, déduite de ses champs :
// livrée > terminée (cochée par un admin) > en cours (au moins une boîte démarrée) > réceptionnée (cochée) > envoyée.
export function etapeDe(c) {
  if (c.livree) return "livree";
  // Terminée : cochée par un admin, ou automatiquement quand toutes les boîtes sont faites.
  if (c.prete || ((c.lignes || []).length && c.lignes.every((l) => l.statut === "Fait"))) return "prete";
  if ((c.lignes || []).some((l) => l.statut === "En cours" || l.statut === "Fait")) return "en-cours";
  if (c.receptionnee) return "receptionnee";
  return "envoyee";
}

// Contenu public du document suivi/{numero} : aucune donnée personnelle (ni nom, ni téléphone, ni e-mail, ni texte du couvercle).
export function suiviPublic(c) {
  return {
    etape: etapeDe(c),
    lignes: (c.lignes || []).map((l) => ({ produit: l.produit || "", calibre: l.calibre || "", quantite: l.quantite || 0, statut: l.statut || "À faire" })),
  };
}

// Lien direct vers le suivi d'une commande (à mettre dans les messages).
export function lienSuivi(numero, base = location.href) {
  return new URL(`./?suivi=${encodeURIComponent(numero)}`, base).href;
}

// Modèles de message par défaut (modifiables dans Réglages de l'admin).
// Repères remplacés : {nom} {numero} {detail} {total} {lien}
export const MODELES_DEFAUT = {
  reception: `Salut {nom} ! Ici Yoann et Florian (Boîtes APT).
On a bien reçu ta commande {numero} :
{detail}
Total : {total}

On s'y met et on te prévient dès qu'elle est prête. Tu peux suivre son avancement ici : {lien}
À bientôt au stand !`,
  prete: `Salut {nom} ! Bonne nouvelle : ta commande {numero} est terminée et prête à être récupérée.
{detail}
À régler au stand : {total}

Dis-nous quand tu passes à l'APT Obernai pour la récupérer (paiement en main propre).
Suivi : {lien}
Yoann et Florian (Boîtes APT)`,
};

export function remplirModele(modele, valeurs) {
  return String(modele || "").replace(/\{(nom|numero|detail|total|lien)\}/g, (_, k) => valeurs[k] ?? "");
}
