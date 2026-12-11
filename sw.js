// Service worker de Boîtes APT : garde sur le téléphone les fichiers du site (pages, styles, scripts, polices,
// photos, SDK Firebase) et la dernière copie du catalogue, pour que la page s'ouvre vite, même avec peu de réseau.
// - Pages (HTML) : réseau d'abord, pour avoir toujours la dernière version ; copie gardée si le réseau
//   ne répond pas en 2,5 secondes ou est coupé.
// - Catalogue (lecture Firestore des produits, calibres, bandeau et paramètres) : réseau d'abord ; si le réseau
//   ne répond pas en 3 secondes, dernière copie reçue (la réponse du réseau met la copie à jour en arrière-plan).
// - Fichiers versionnés (?v=N), polices, SDK Firebase (version dans l'adresse) : copie gardée d'abord.
//   Une nouvelle version du site change le numéro ?v=N, donc l'adresse : pas de vieux fichier servi.
// - Photos du site (img/) : copie gardée, rafraîchie en arrière-plan.
// - Envoi de commande, connexion Google, admin (temps réel), ntfy : jamais interceptés (toujours en direct).
// Dès l'installation, les fichiers de la page de commande sont mis de côté : la 2e visite s'ouvre sans réseau.
const VERSION = "boites-apt-site-1";
const ACTUELLE = new URL("js/commande.js?v=39", self.location).searchParams.get("v");
const SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
const PRECHARGES = [
  "./",
  "css/style.css?v=39",
  "js/commande.js?v=39", "js/firestore-rest.js?v=39", "js/config.js?v=39", "js/images.js?v=39", "js/commun.js?v=39",
  "js/apercu.js?v=39", "js/panier.js?v=39", "js/suivi.js?v=39", "js/firebase-lite.js?v=39",
  "fonts/barlow-latin-400-normal.woff2", "fonts/barlow-latin-600-normal.woff2", "fonts/barlow-latin-700-normal.woff2",
  "fonts/big-shoulders-stencil-display-latin-700-normal.woff2", "fonts/big-shoulders-stencil-display-latin-800-normal.woff2",
  "img/favicon.svg",
  "img/produits/micro/grande-12ga.jpg", "img/produits/micro/mini-308.jpg", "img/produits/micro/normale-22lr.jpg",
  "img/produits/micro/normale-308.jpg", "img/produits/micro/petite-223.jpg", "img/produits/micro/petite-357.jpg",
  `${SDK}firebase-app.js`, `${SDK}firebase-firestore-lite.js`,
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  // Un par un : un fichier qui échoue n'empêche pas les autres (le cache HTTP du navigateur évite de les retélécharger).
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(PRECHARGES.map((u) => c.add(new Request(u, { cache: "default" })).catch(() => {})))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("boites-apt-site-") && k !== VERSION) await caches.delete(k);
    // Fichiers d'anciennes versions (?v= différent) : retirés.
    const c = await caches.open(VERSION);
    for (const r of await c.keys()) {
      const v = new URL(r.url).searchParams.get("v");
      if (v && v !== ACTUELLE) await c.delete(r);
    }
    await self.clients.claim();
  })());
});

const garder = async (req, rep) => {
  if (rep && rep.ok) { const c = await caches.open(VERSION); await c.put(req, rep.clone()); }
  return rep;
};

async function reseauDAbord(e, req, delaiMs, options) {
  const reseau = fetch(req).then((r) => garder(req, r));
  e.waitUntil(reseau.catch(() => null)); // la copie est mise à jour même si la page a déjà reçu l'ancienne
  const delai = new Promise((ok) => setTimeout(ok, delaiMs));
  const vite = await Promise.race([reseau.catch(() => null), delai.then(() => null)]);
  if (vite) return vite;
  const copie = await caches.match(req, options);
  return copie || reseau; // pas de copie : on attend le réseau
}
async function copieDAbord(req) {
  const copie = await caches.match(req);
  return copie || fetch(req).then((r) => garder(req, r));
}
async function copiePuisMaj(e, req) {
  const copie = await caches.match(req);
  const maj = fetch(req).then((r) => garder(req, r)).catch(() => null);
  e.waitUntil(maj);
  return copie || (await maj) || fetch(req);
}

// Lectures publiques du catalogue par l'API web de Firestore (voir js/firestore-rest.js et index.html).
const CATALOGUE = /\/v1\/projects\/[^/]+\/databases\/\(default\)\/documents\/(produits|calibres|vitrine|parametres\/general)$/;

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(new URL("./", self.location).pathname)) return;
    if (url.pathname.includes("/__images/")) return; // cache des photos géré par la page (images.js)
    if (req.mode === "navigate") return e.respondWith(reseauDAbord(e, req, 2500, { ignoreSearch: true }));
    if (url.searchParams.has("v") || url.pathname.includes("/fonts/")) return e.respondWith(copieDAbord(req));
    if (url.pathname.includes("/img/")) return e.respondWith(copiePuisMaj(e, req));
    return;
  }
  if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) return e.respondWith(copieDAbord(req));
  if (url.hostname === "firestore.googleapis.com" && CATALOGUE.test(url.pathname)) return e.respondWith(reseauDAbord(e, req, 3000));
});
