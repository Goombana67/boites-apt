// Photos du site, sans dépendance à Firebase (le lecteur de documents est branché par chaque page).
// Une photo est :
//  - un chemin du site (« img/produits/x.jpg ») : miniature « img/produits/mini/x.jpg », vignette « img/produits/micro/x.jpg » ;
//  - une référence « fs:ID » vers la collection Firestore « images » : photo complète dans images/ID,
//    miniature (300 px, 16 Ko max) dans images/ID-mini, vignette (180 px, 7 Ko max) dans images/ID-micro. Ces documents ne changent jamais (nouvelle photo = nouvel ID) ;
//  - une ancienne photo intégrée (« data:… »), affichée telle quelle.
// Les photos « fs: » ne sont téléchargées que lorsqu'elles apparaissent à l'écran, puis gardées
// dans le cache du navigateur : à la visite suivante, elles s'affichent sans réseau.

const VIDE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const PREFIXE = "fs:";
const CACHE = "boites-apt-images-4";
// Photo complète (agrandissement) : assez fine pour un écran de téléphone en plein écran.
// Les vignettes (micro, mini) restent légères : seule la photo agrandie est lourde, et seulement quand on l'ouvre.
export const PHOTO_COTE = 1200;
export const PHOTO_KO = 220;
const echap = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const estRef = (u) => typeof u === "string" && u.startsWith(PREFIXE);
export const idRef = (u) => (estRef(u) ? u.slice(PREFIXE.length) : "");

// Attributs « src » d'une balise <img> pour une photo, selon la taille affichée :
// "micro" = petites vignettes (≈ 80 px : tailles, bandeau), true ou "mini" = miniature (≈ 100-130 px : exemples, galerie),
// rien = photo complète (visionneuse).
export function srcPhoto(u, taille = false) {
  const t = taille === true ? "mini" : taille || "";
  if (estRef(u)) return `src="${VIDE}" data-fs="${echap(idRef(u))}"${t ? ` data-fs-taille="${t}"` : ""}`;
  if (t && /^img\/produits\/[^/]+\.jpg$/.test(u || "")) return `src="${echap(u.replace("img/produits/", `img/produits/${t}/`))}"`;
  return `src="${echap(u || "")}"`;
}

let lireDoc = null; // (id) => Promise<string|null> : data URL du document images/id
const enCours = new Map(); // clé → Promise<string|null> (adresse à mettre dans src)

// Anciennes versions du cache de photos : effacées (photos complètes refaites en 1200 px le 11/12/2026).
try { if ("caches" in self) caches.keys().then((ks) => ks.filter((k) => k.startsWith("boites-apt-images-") && k !== CACHE).forEach((k) => caches.delete(k))); } catch { /* sans conséquence */ }
async function depuisCache(cle) {
  try {
    if (!("caches" in self)) return null;
    const c = await caches.open(CACHE);
    const r = await c.match(new Request(`./__images/${cle}`));
    return r ? URL.createObjectURL(await r.blob()) : null;
  } catch { return null; }
}
async function versCache(cle, blob) {
  try {
    if (!("caches" in self)) return;
    const c = await caches.open(CACHE);
    await c.put(new Request(`./__images/${cle}`), new Response(blob, { headers: { "Content-Type": blob.type || "image/jpeg" } }));
  } catch { /* cache indisponible : sans conséquence */ }
}
async function telecharger(cle) {
  const data = await lireDoc(cle);
  if (!data) return null;
  try {
    const blob = await (await fetch(data)).blob();
    versCache(cle, blob);
    return URL.createObjectURL(blob);
  } catch { return data; }
}
// Adresse affichable d'une image Firestore (cache d'abord, puis réseau).
// Taille absente : la vignette retombe sur la miniature, la miniature sur la photo complète.
const PLUS_GRANDE = { micro: "mini", mini: "" };
export function adresseImage(id, taille = "") {
  const cle = taille ? `${id}-${taille}` : id;
  if (!enCours.has(cle)) {
    enCours.set(cle, (async () => {
      const locale = await depuisCache(cle);
      if (locale) return locale;
      try {
        const u = await telecharger(cle);
        if (u) return u;
      } catch (e) { console.error(e); }
      return taille ? adresseImage(id, PLUS_GRANDE[taille] ?? "") : null;
    })().then((u) => { if (!u) enCours.delete(cle); return u; }));
  }
  return enCours.get(cle);
}

// Aperçu déjà sur le téléphone (miniature ou vignette vue juste avant), sans rien télécharger.
async function apercuLocal(id) {
  for (const t of ["mini", "micro"]) {
    const cle = `${id}-${t}`;
    const p = enCours.get(cle);
    if (p) { const u = await p; if (u) return u; }
    const u = await depuisCache(cle);
    if (u) return u;
  }
  return null;
}
function charger(img) {
  if (img.dataset.fsCharge) return;
  img.dataset.fsCharge = "1";
  const taille = img.dataset.fsTaille || "";
  let fini = false;
  // Photo agrandie : on montre tout de suite la miniature déjà chargée, remplacée par la photo nette dès qu'elle arrive.
  if (!taille) apercuLocal(img.dataset.fs).then((u) => { if (u && !fini) img.src = u; });
  adresseImage(img.dataset.fs, taille).then((u) => {
    fini = true;
    if (u) img.src = u; else delete img.dataset.fsCharge;
  });
}

// À appeler une fois par page : surveille les <img data-fs> ajoutées et les charge quand elles approchent de l'écran
// (peu de marge sur les côtés : avec peu de réseau, les photos visibles du bandeau passent d'abord).
export function activerImages(lecteur) {
  lireDoc = lecteur;
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((entrees) => entrees.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); charger(e.target); } }), { rootMargin: "300px 40px" })
    : null;
  const voir = (racine) => {
    const imgs = racine.matches?.("img[data-fs]") ? [racine] : [...(racine.querySelectorAll?.("img[data-fs]") || [])];
    for (const img of imgs) {
      if (img.dataset.fsCharge) continue;
      // Les images d'une boîte de dialogue (visionneuse) sont chargées tout de suite.
      if (io && !img.closest("dialog")) io.observe(img); else charger(img);
    }
  };
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && voir(n)))).observe(document.body, { childList: true, subtree: true });
  voir(document.body);
}

// Réduit une image (fichier ou data URL) : côté max en pixels, JPEG sous un poids max (Ko).
export async function reduireImage(source, cote = PHOTO_COTE, poidsKo = PHOTO_KO) {
  const fichier = typeof source === "string" ? await (await fetch(source)).blob() : source;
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

// Enregistre une photo (data URL déjà réduite), sa miniature et sa vignette dans « images ». Renvoie la référence « fs:ID ».
// fs = { db, collection, doc, writeBatch } du SDK Firestore de la page.
export async function enregistrerImage(fs, data) {
  const mini = await reduireImage(data, 300, 16);
  const micro = await reduireImage(data, 180, 7);
  const ref = fs.doc(fs.collection(fs.db, "images"));
  const lot = fs.writeBatch(fs.db);
  lot.set(ref, { photo: data });
  lot.set(fs.doc(fs.db, "images", `${ref.id}-mini`), { photo: mini });
  lot.set(fs.doc(fs.db, "images", `${ref.id}-micro`), { photo: micro });
  await lot.commit();
  return PREFIXE + ref.id;
}
// Supprime une photo « fs: » (avec sa miniature et sa vignette). Sans effet pour les autres photos.
export async function supprimerImage(fs, u) {
  if (!estRef(u)) return;
  const id = idRef(u);
  const lot = fs.writeBatch(fs.db);
  lot.delete(fs.doc(fs.db, "images", id));
  lot.delete(fs.doc(fs.db, "images", `${id}-mini`));
  lot.delete(fs.doc(fs.db, "images", `${id}-micro`));
  await lot.commit();
}
