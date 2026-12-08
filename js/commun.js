// Fonctions et vocabulaire communs aux deux pages.
import { db, collection, doc, getDoc, getDocs } from "./firebase.js";

export const STATUTS = ["À faire", "En cours", "Fait"];
export const COUVERCLES = ["Calibre + silhouette de munition", "Texte personnalisé", "Sans marquage"];
export const COUVERCLE_DEFAUT = COUVERCLES[0];
export const AUTRE = "Autre (préciser)";
export const LIMITES = { nom: 60, telephone: 20, precisions: 500, couleur: 40, texteCouvercle: 30, quantite: 20, lignes: 20 };

export const PARAMETRES_DEFAUT = {
  couleurs: ["Noir", "Gris", "Blanc", "Vert kaki", "Vert foncé", "Bleu", "Rouge", "Orange", "Jaune", "Beige", "Bois"],
  imprimeurs: ["Yoann", "Florian", "Bernard"],
  commandesOuvertes: true,
  messageAccueil: "",
};

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function euros(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return "";
  return (Math.round(n * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) + " €";
}

// Téléphone français : accepte 06 12 34 56 78, 06.12.34.56.78, +33 6 12 34 56 78, 0033…
// Renvoie la forme normalisée 0612345678, ou null si invalide.
export function normTel(s) {
  let t = String(s || "").replace(/[\s.\-()]/g, "");
  if (t.startsWith("+33")) t = "0" + t.slice(3);
  else if (t.startsWith("0033")) t = "0" + t.slice(4);
  return /^0[1-9]\d{8}$/.test(t) ? t : null;
}
export function fmtTel(t) {
  return /^\d{10}$/.test(t || "") ? t.replace(/(\d{2})(?=\d)/g, "$1 ") : (t || "");
}

export function totalLignes(lignes) {
  let connu = 0, aConfirmer = false;
  for (const l of lignes || []) {
    if (typeof l.prixUnitaire === "number") connu += l.prixUnitaire * (l.quantite || 0);
    else aConfirmer = true;
  }
  return { connu: Math.round(connu * 100) / 100, aConfirmer };
}
export function libelleTotal(connu, aConfirmer) {
  if (aConfirmer && !connu) return "Montant à confirmer";
  return euros(connu) + (aConfirmer ? " + montant à confirmer" : "");
}

// Numéro court lisible au stand : 4 caractères sans 0/O/1/I/L.
export function genNumero() {
  const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint32Array(4));
  return Array.from(r, (x) => a[x % a.length]).join("");
}

export async function chargerCatalogue() {
  const [p, c, g] = await Promise.all([
    getDocs(collection(db, "produits")),
    getDocs(collection(db, "calibres")),
    getDoc(doc(db, "parametres", "general")),
  ]);
  const tri = (a, b) => (a.ordre ?? 999) - (b.ordre ?? 999) || String(a.nom).localeCompare(String(b.nom), "fr");
  return {
    produits: p.docs.map((d) => ({ id: d.id, ...d.data() })).sort(tri),
    calibres: c.docs.map((d) => ({ id: d.id, ...d.data() })).sort(tri),
    parametres: { ...PARAMETRES_DEFAUT, ...(g.exists() ? g.data() : {}) },
  };
}

// Calibres proposés pour un produit (filtrés par catégorie de prix si le produit en a une).
export function calibresPour(produit, calibres, inclureInactifs = false) {
  return calibres.filter((c) => (inclureInactifs || c.actif !== false) && (!produit.categorieCalibre || c.categoriePrix === produit.categorieCalibre));
}

const TEINTES = {
  noir: "#23252a", gris: "#8a8d91", blanc: "#f3f3ef", "vert kaki": "#6b6a3a", "vert foncé": "#2f4a2c", bleu: "#2c5aa0",
  rouge: "#b3322c", orange: "#e07b26", jaune: "#e8c33a", beige: "#d6c4a0", bois: "#9a6b3f",
};
export function teinte(nom) {
  return TEINTES[String(nom || "").toLowerCase().trim()] || null;
}

// Visuel neutre : une boîte stylisée avec un libellé sur le couvercle.
export function visuelBoite(libelle, couleur = "#4b5320") {
  const t = esc(libelle).slice(0, 18);
  return `<svg viewBox="0 0 160 110" role="img" aria-label="${t}" xmlns="http://www.w3.org/2000/svg">
  <rect x="14" y="38" width="132" height="62" rx="8" fill="${couleur}"/>
  <rect x="10" y="22" width="140" height="24" rx="7" fill="${couleur}" stroke="rgba(0,0,0,.25)"/>
  <rect x="70" y="40" width="20" height="16" rx="3" fill="#c8a03c" stroke="rgba(0,0,0,.3)"/>
  <rect x="26" y="62" width="108" height="26" rx="4" fill="rgba(255,255,255,.88)"/>
  <text x="80" y="80" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="14" fill="#1f2316">${t}</text>
</svg>`;
}
export function visuelDrapeau() {
  return `<svg viewBox="0 0 160 110" role="img" aria-label="Drapeau de chambre vide" xmlns="http://www.w3.org/2000/svg">
  <rect x="20" y="48" width="110" height="12" rx="6" fill="#e07b26"/>
  <rect x="112" y="24" width="30" height="60" rx="6" fill="#e07b26"/>
  <text x="127" y="58" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="12" fill="#fff" transform="rotate(-90 127 58)">VIDE</text>
</svg>`;
}
export function visuelProduit(p) {
  if (p.photo) return `<img src="${esc(p.photo)}" alt="${esc(p.nom)}" loading="lazy">`;
  if (p.id === "drapeau" || !p.avecCouvercle) return visuelDrapeau();
  const lib = p.id === "sur-mesure" ? "Sur mesure" : p.categorieCalibre === "petit" ? "9 mm" : p.categorieCalibre === "gros" ? ".308" : "XL";
  return visuelBoite(lib);
}

export function dateFr(ts) {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  return d ? d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
}
