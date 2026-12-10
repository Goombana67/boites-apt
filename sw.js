// Service worker de Boîtes APT : garde sur le téléphone les fichiers du site (pages, styles, scripts, polices,
// photos, SDK Firebase) pour que la page s'ouvre vite, même avec peu de réseau au stand.
// - Pages (HTML) : réseau d'abord, pour avoir toujours la dernière version ; copie gardée si le réseau
//   ne répond pas en 4 secondes ou est coupé.
// - Fichiers versionnés (?v=N), polices, SDK Firebase (version dans l'adresse) : copie gardée d'abord.
//   Une nouvelle version du site change le numéro ?v=N, donc l'adresse : pas de vieux fichier servi.
// - Photos du site (img/) : copie gardée, rafraîchie en arrière-plan.
// - Firestore, connexion Google, ntfy : jamais interceptés (toujours en direct).
const VERSION = "boites-apt-site-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("boites-apt-site-") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

const garder = async (req, rep) => {
  if (rep && rep.ok) { const c = await caches.open(VERSION); await c.put(req, rep.clone()); }
  return rep;
};

async function reseauDAbord(req) {
  const reseau = fetch(req).then((r) => garder(req, r));
  const delai = new Promise((ok) => setTimeout(ok, 4000));
  const vite = await Promise.race([reseau.catch(() => null), delai.then(() => null)]);
  if (vite) return vite;
  const copie = await caches.match(req, { ignoreSearch: true });
  return copie || reseau; // pas de copie : on attend le réseau
}
async function copieDAbord(req) {
  const copie = await caches.match(req);
  return copie || fetch(req).then((r) => garder(req, r));
}
async function copiePuisMaj(req) {
  const copie = await caches.match(req);
  const maj = fetch(req).then((r) => garder(req, r)).catch(() => null);
  return copie || (await maj) || fetch(req);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(new URL("./", self.location).pathname)) return;
    if (url.pathname.includes("/__images/")) return; // cache des photos géré par la page (images.js)
    if (req.mode === "navigate") return e.respondWith(reseauDAbord(req));
    if (url.searchParams.has("v") || url.pathname.includes("/fonts/")) return e.respondWith(copieDAbord(req));
    if (url.pathname.includes("/img/")) return e.respondWith(copiePuisMaj(req));
    return;
  }
  if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) return e.respondWith(copieDAbord(req));
});
