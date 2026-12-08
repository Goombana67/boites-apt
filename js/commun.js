// Fonctions et vocabulaire communs aux deux pages.
import { db, collection, doc, getDoc, getDocs } from "./firebase.js";

export const STATUTS = ["À faire", "En cours", "Fait"];
// Marquage standard du couvercle (calibre + dessin de la munition) ; le client peut ajouter un texte.
export const COUVERCLE_STANDARD = "Calibre + silhouette de munition";
export const AUTRE = "Autre (préciser)";
export const AUTRE_CALIBRE = "Autre calibre (préciser)";
// Familles de calibres : elles décident quelles boîtes proposent quels calibres.
export const FAMILLES = { petit: "Armes de poing et .22", gros: "Carabine", chasse: "Fusil de chasse" };
export const LIMITES = { nom: 60, telephone: 20, precisions: 500, couleur: 40, texteCouvercle: 30, quantite: 20, lignes: 10 };

export const PARAMETRES_DEFAUT = {
  couleurs: ["Noir", "Gris", "Blanc", "Vert foncé", "Bleu", "Rouge", "Orange", "Jaune", "Crème / beige"],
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

// Familles de calibres proposées pour un produit (liste vide = pas de calibre à choisir).
export function famillesDe(produit) {
  if (Array.isArray(produit.categoriesCalibre)) return produit.categoriesCalibre;
  if (!produit.avecCalibre) return [];
  return produit.categorieCalibre ? [produit.categorieCalibre] : Object.keys(FAMILLES);
}
// Calibres proposés pour un produit.
export function calibresPour(produit, calibres, inclureInactifs = false) {
  const fam = famillesDe(produit);
  return calibres.filter((c) => (inclureInactifs || c.actif !== false) && fam.includes(c.categoriePrix));
}
export function photosDe(produit) {
  if (Array.isArray(produit.photos)) return produit.photos.filter(Boolean);
  return produit.photo ? [produit.photo] : [];
}

// Teintes approximatives des filaments (pour les pastilles et l'aperçu). Couleur inconnue : null.
const TEINTES = {
  "noir": "#161616", "noir anthracite": "#3a3d40", "gris clair": "#c4c6c8", "gris": "#8e9194", "argent brillant": "#c9ccd1",
  "blanc": "#f7f7f5", "blanc ivoire": "#efe8d6", "crème / beige": "#dccfa9", "rouge": "#c1272d", "rouge bonbon brillant": "#d7263d",
  "rouge pailleté": "#a8202a", "rose": "#f08bb0", "rose lait": "#f2c6cf", "orange": "#f26b1d", "orange citrouille": "#e8771e",
  "abricot": "#f4a261", "jaune": "#f2c418", "or brillant": "#d4a937", "or pailleté": "#b8902c", "vert menthe": "#9fd8b5",
  "vert foncé": "#2f5a2c", "turquoise": "#2bb3b1", "bleu": "#1f57b8", "bleu clair": "#7fb3e6", "bleu brillant": "#2a6fe0",
  "bleu cobalt": "#0047ab", "bleu glacier": "#bfe1ef", "bleu bébé": "#a9cdf0", "violet": "#6a3fa0", "lilas": "#b9a2d8",
  "brun désert": "#8a7d55", "marron cuivré": "#8f4f2b", "marron foncé": "#4a2e1f", "marron": "#6b4226", "caramel": "#b07a3c",
  "marron latte": "#a07f62", "vert kaki": "#6b6a3a", "beige": "#d6c4a0", "bois": "#9a6b3f",
};
export function teinte(nom) {
  return TEINTES[String(nom || "").replace(/^Autre : /, "").toLowerCase().trim()] || null;
}
export const estPaillete = (nom) => /paillet/i.test(nom || "");
export const estBrillant = (nom) => /brillant/i.test(nom || "");
// Clair ou foncé : pour choisir une couleur de texte lisible sur une teinte.
export function estClair(hex) {
  if (!hex) return true;
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 160;
}
export function pastille(nom, classe = "pastille") {
  const h = teinte(nom);
  const cl = [classe, h ? "" : "inconnue", estPaillete(nom) ? "paillete" : "", estBrillant(nom) ? "brillant" : "", h && estClair(h) ? "claire" : ""].filter(Boolean).join(" ");
  return `<span class="${cl}" style="${h ? `--teinte:${h}` : ""}" aria-hidden="true"></span>`;
}

// Silhouette de munition selon la famille du calibre (dessin au trait, comme sur les couvercles).
function silhouette(famille, encre) {
  const t = `fill="none" stroke="${encre}" stroke-width="3" stroke-linejoin="round"`;
  if (famille === "chasse") return `<g ${t}><rect x="86" y="26" width="28" height="58" rx="2"/><path d="M94 30v40M100 30v40M106 30v40"/><rect x="84" y="78" width="32" height="10" rx="1"/></g>`;
  if (famille === "petit") return `<g ${t}><path d="M88 52c0-14 5-24 12-24s12 10 12 24z"/><rect x="88" y="52" width="24" height="32"/><rect x="85" y="84" width="30" height="5" rx="1"/></g>`;
  return `<g ${t}><path d="M96 10c0 0 4 8 4 20v8h-8v-8c0-12 4-20 4-20z" transform="translate(4 4)"/><path d="M92 42h16l4 10v34H88V52z"/><rect x="86" y="86" width="28" height="5" rx="1"/></g>`;
}

// Aperçu du couvercle vu de dessus : couleur de boîte, couleur d'écriture, calibre et texte personnalisé.
export function apercuCouvercle({ couleurBoite, couleurEncre, calibre, texte, famille, sansCalibre } = {}) {
  const fond = teinte(couleurBoite) || "#c9ccc4";
  const encre = teinte(couleurEncre) || (estClair(fond) ? "#2f5a2c" : "#efe8d6");
  const cal = esc(String(calibre || "").replace(/^Autre : /, "").replace(/\s*\(.*\)$/, "").split(" / ")[0]).slice(0, 14);
  const perso = esc(texte || "").slice(0, 16);
  const paillettes = estPaillete(couleurBoite)
    ? `<g fill="#fff" opacity=".35">${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 47) % 190 + 5}" cy="${(i * 29) % 150 + 5}" r="${i % 3 ? 0.8 : 1.3}"/>`).join("")}</g>` : "";
  return `<svg viewBox="0 0 200 170" role="img" aria-label="Aperçu du couvercle" xmlns="http://www.w3.org/2000/svg">
  <rect x="6" y="14" width="188" height="150" rx="20" fill="${fond}" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>
  ${paillettes}
  <rect x="62" y="6" width="22" height="12" rx="3" fill="${fond}" stroke="rgba(0,0,0,.25)"/><rect x="116" y="6" width="22" height="12" rx="3" fill="${fond}" stroke="rgba(0,0,0,.25)"/>
  <g fill="none" stroke="rgba(0,0,0,.22)" stroke-width="2.5"><path d="M22 32h10m-5-5v10M168 32h10m-5-5v10M22 146h10m-5-5v10M168 146h10m-5-5v10"/></g>
  ${perso ? `<text x="100" y="${sansCalibre ? 98 : 38}" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="700" font-size="${sansCalibre ? 22 : 13}" letter-spacing="2" fill="${encre}">${perso}</text>` : ""}
  ${sansCalibre ? "" : `<g transform="translate(20 ${perso ? 34 : 28}) scale(.8)">${silhouette(famille, encre)}</g>`}
  ${sansCalibre ? "" : `<text x="100" y="136" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="700" font-size="${cal.length > 8 ? 17 : 22}" letter-spacing="1.5" fill="${encre}">${cal || "calibre"}</text>`}
  <rect x="70" y="150" width="60" height="16" rx="4" fill="${fond}" stroke="rgba(0,0,0,.3)"/>
</svg>`;
}

// Réduit une photo dans le navigateur : côté max en pixels, JPEG sous un poids max (Ko).
export async function reduireImage(fichier, cote = 800, poidsKo = 150) {
  const url = URL.createObjectURL(fichier);
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
  URL.revokeObjectURL(url);
  for (let essai = 0; essai < 6; essai++) {
    const r = Math.min(1, cote / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * r);
    cv.height = Math.round(img.height * r);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    for (const q of [0.82, 0.72, 0.62, 0.52]) {
      const data = cv.toDataURL("image/jpeg", q);
      if (data.length * 0.75 < poidsKo * 1024) return data;
    }
    cote = Math.round(cote * 0.8);
  }
  throw new Error("photo trop lourde");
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
// Visuel d'un produit : ses photos (défilables si plusieurs), sinon une illustration neutre.
export function visuelProduit(p) {
  const ph = photosDe(p);
  if (ph.length === 1) return `<img src="${esc(ph[0])}" alt="${esc(p.nom)}" loading="lazy">`;
  if (ph.length > 1) {
    return `<span class="galerie">${ph.map((u, i) => `<img src="${esc(u)}" alt="${esc(p.nom)} – photo ${i + 1}" loading="lazy">`).join("")}</span>` +
      `<span class="galerie-points" aria-hidden="true">${ph.map(() => "<i></i>").join("")}</span>`;
  }
  if (p.id === "drapeau") return visuelDrapeau();
  return visuelBoite(p.id === "sur-mesure" ? "Sur mesure" : p.nom.replace(/^Boîte /, ""));
}

export function dateFr(ts) {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  return d ? d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
}
