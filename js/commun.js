// Fonctions et vocabulaire communs aux deux pages.
import { db, collection, doc, getDoc, getDocs } from "./firebase.js?v=34";

export const STATUTS = ["À faire", "En cours", "Fait"];
// Marquage standard du couvercle (calibre + dessin de la munition) ; le client peut ajouter un texte.
export const COUVERCLE_STANDARD = "Calibre + silhouette de munition";
export const AUTRE = "Autre (préciser)";
export const AUTRE_CALIBRE = "Autre calibre (préciser)";
// Boîte sur mesure : le nombre de cartouches est écrit dans le calibre de la ligne (« Calibre 12 · 50 cartouches »),
// ou ce texte quand il s'agit d'un autre objet (décrit dans Précisions). Aucun champ en plus : règles inchangées.
export const estSurMesure = (id) => /mesure/.test(id || "");
export const OBJET_LIGNE = "Autre objet (voir précisions)";
// Familles de calibres : elles décident quelles boîtes proposent quels calibres.
export const FAMILLES = { petit: "Armes de poing et .22", gros: "Carabine", chasse: "Fusil de chasse" };
export const LIMITES = { nom: 60, telephone: 20, precisions: 500, couleur: 40, texteCouvercle: 30, quantite: 20, lignes: 10 };

export const PARAMETRES_DEFAUT = {
  couleurs: ["Noir", "Gris", "Blanc jade", "Vert gui", "Bleu", "Rouge", "Orange", "Jaune", "Sable désert mat"],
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
  const parametres = { ...PARAMETRES_DEFAUT, ...(g.exists() ? g.data() : {}) };
  definirTeintes(parametres.teintes);
  return {
    parametres,
    produits: p.docs.map((d) => ({ id: d.id, ...d.data() })).sort(tri),
    calibres: c.docs.map((d) => ({ id: d.id, ...d.data() })).sort(tri),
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

// Teintes, pastilles et aperçu du couvercle : voir apercu.js (module sans dépendance).
export { teinte, estPaillete, estBrillant, estClair, pastille, apercuCouvercle, formeDuProduit, etiquetteCalibre, definirTeintes } from "./apercu.js?v=34";
import { definirTeintes, formeDuProduit as forme_ } from "./apercu.js?v=34";

// Contenance d'une taille de boîte pour un calibre (texte, ex. « 50 » ou « 20 ou 25 »), ou "" si inconnue.
export const TAILLES = [["mini", "Mini"], ["petite", "Petite"], ["normale", "Normale"], ["grande", "Grande"]];
// Rangement des calibres dans les listes du client : armes de poing, percussion annulaire (.22, .17 HMR),
// carabine, fusil de chasse ; dans chaque groupe, l'ordre du catalogue (du plus petit au plus gros).
// Les familles de prix ne changent pas : la percussion annulaire reste dans la famille « petit ».
const ANNULAIRE = /22 ?lr|wmr|hmr/i;
export const GROUPES_CALIBRES = [
  ["poing", "Armes de poing", (c) => c.categoriePrix === "petit" && !ANNULAIRE.test(c.nom)],
  ["annulaire", "Percussion annulaire (.22 LR, .17 HMR…)", (c) => c.categoriePrix === "petit" && ANNULAIRE.test(c.nom)],
  ["carabine", "Carabine", (c) => c.categoriePrix === "gros"],
  ["chasse", "Fusil de chasse", (c) => c.categoriePrix === "chasse"],
];
export function groupesCalibres(liste) {
  const tri = [...liste].sort((a, b) => (a.ordre ?? 999) - (b.ordre ?? 999) || String(a.nom).localeCompare(String(b.nom), "fr"));
  return GROUPES_CALIBRES.map(([k, lib, f]) => [k, lib, tri.filter(f)]).filter(([, , l]) => l.length);
}
// Vraie boîte (mini, petite, normale, grande), par opposition au drapeau et au sur-mesure.
export const estBoite = (id) => /^(mini|petite|normale|grande)/.test(id || "");
// Calibres en vente pour un produit côté client : une boîte n'est proposée dans un calibre que si un modèle
// existe pour cette taille (contenance connue) ; sinon le client passe par le sur-mesure.
export function calibresEnVente(produit, calibres) {
  const liste = calibresPour(produit, calibres);
  return estBoite(produit.id) ? liste.filter((c) => contenance(c, produit.id)) : liste;
}
// Contenance découpée en modèles : « 25 ou 50 (compacte, 10 €) » → 25, puis 50 en version compacte à 10 €.
// Séparateurs : virgule ou « ou » (hors parenthèses). Entre parenthèses après un nombre : la variante du modèle
// (« compacte », « double compacte ») et/ou son prix s'il diffère du prix de la taille (« 15 € »).
// Texte qui ne se découpe pas (« 25 à 49 ») = un seul choix, tel quel.
export function optionsContenance(texte) {
  const t = String(texte || "").trim();
  if (!t) return [];
  const morceaux = [];
  let cur = "", prof = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === "(") prof++;
    if (ch === ")") prof = Math.max(0, prof - 1);
    if (!prof && ch === ",") { morceaux.push(cur); cur = ""; continue; }
    if (!prof && t.slice(i, i + 4) === " ou ") { morceaux.push(cur); cur = ""; i += 3; continue; }
    cur += ch;
  }
  morceaux.push(cur);
  const opts = morceaux.map((m) => {
    const x = m.trim().match(/^(\d+)\s*(?:\(([^)]+)\))?$/);
    if (!x) return null;
    let prix = null;
    const notes = [];
    for (const bout of (x[2] || "").split(",").map((b) => b.trim()).filter(Boolean)) {
      const pr = bout.match(/^(\d+(?:[.,]\d+)?)\s*€$/);
      if (pr) prix = Number(pr[1].replace(",", ".")); else notes.push(bout);
    }
    const note = notes.join(", ");
    return { n: x[1], note, prix, libelle: `${x[1]} cartouches${note ? `, version ${note}` : ""}`, court: note ? `${x[1]} · ${note}` : x[1] };
  });
  if (opts.some((o) => !o)) return [{ n: t, note: "", prix: null, libelle: `${t} cartouches`, court: t }];
  return opts;
}
// Prix d'une boîte pour un calibre et un choix de contenance : prix de l'option, sinon prix de la taille
// pour ce calibre (champ « prix » du calibre), sinon prix du produit. null = à confirmer.
export function prixBoite(produit, calibre, option = null) {
  if (!produit) return null;
  if (estBoite(produit.id) && calibre) {
    if (option && typeof option.prix === "number") return option.prix;
    const p = calibre.prix?.[forme_(produit.id)];
    if (typeof p === "number") return p;
  }
  return typeof produit.prix === "number" ? produit.prix : null;
}
// Fourchette de prix d'un produit sur les calibres en vente (« 5 à 10 € »), sinon son libellé.
export function fourchettePrix(produit, calibres) {
  if (!estBoite(produit.id)) return produit.libellePrix || "";
  const v = [];
  for (const c of calibresEnVente(produit, calibres)) {
    const opts = optionsContenance(contenance(c, produit.id));
    for (const o of opts.length ? opts : [null]) { const p = prixBoite(produit, c, o); if (typeof p === "number") v.push(p); }
  }
  if (!v.length) return produit.libellePrix || "";
  const a = Math.min(...v), b = Math.max(...v);
  return a === b ? euros(a) : `${String(a).replace(".", ",")} à ${euros(b)}`;
}
// Nombres seuls, pour un affichage court : « 25 ou 50 ».
export function nombresContenance(texte) {
  const o = [...new Set(optionsContenance(texte).map((x) => x.n))];
  return o.length > 1 ? `${o.slice(0, -1).join(", ")} ou ${o.at(-1)}` : o[0] || "";
}
// Calibre d'une ligne sans le nombre de cartouches choisi (« 9 mm (9×19) · 50 cartouches » → « 9 mm (9×19) »).
export const calibreSeul = (s) => String(s || "").split(" · ")[0];
export const choixDeLigne = (s) => String(s || "").split(" · ").slice(1).join(" · ");
export function contenance(calibre, produitId) {
  // Seules les vraies boîtes ont une contenance (pas le drapeau ni le sur-mesure).
  if (!/^(mini|petite|normale|grande)/.test(produitId || "")) return "";
  const t = forme_(produitId || "");
  return (calibre && calibre.capacites && calibre.capacites[t]) || "";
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

// Bandeau de photos de la page de commande : collection « vitrine » (ordre, photo), gérée dans Réglages.
// Vide = photos des boîtes du catalogue (comportement d'origine).
export const VITRINE_MAX = 12;
export function vitrineParDefaut(produits) {
  return produits.filter((x) => x.actif !== false).flatMap((x) => photosDe(x).map((u) => ({ photo: u, legende: x.nom }))).slice(0, 8);
}
export async function chargerVitrine(produits) {
  try {
    const s = await getDocs(collection(db, "vitrine"));
    const liste = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
    if (liste.length) return liste;
  } catch (e) { console.error(e); }
  return vitrineParDefaut(produits);
}
