// Lecture de Firestore sans SDK, par l'API web officielle (REST) : quelques lignes au lieu de ~270 Ko de SDK,
// donc la page de commande s'affiche sans attendre le téléchargement de Firebase. Mêmes règles de sécurité.
// Les lectures du catalogue sont lancées dès le début de la page (petit script dans index.html, window.__lectures),
// en même temps que le téléchargement des scripts ; ce module reprend ces lectures déjà en route.
// Les écritures (envoi d'une commande) passent toujours par le SDK officiel, chargé seulement quand il sert.
import { firebaseConfig } from "./config.js?v=38";

const BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/`;
const CLE = `key=${encodeURIComponent(firebaseConfig.apiKey)}`;

// Valeur typée de l'API REST → valeur JavaScript (comme le SDK).
function valeur(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) {
    const d = new Date(v.timestampValue);
    return { seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0, toDate: () => new Date(d), toMillis: () => d.getTime() };
  }
  if ("mapValue" in v) return champs(v.mapValue.fields || {});
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(valeur);
  if ("referenceValue" in v) return v.referenceValue;
  if ("geoPointValue" in v) return v.geoPointValue;
  if ("bytesValue" in v) return v.bytesValue;
  return null;
}
const champs = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, valeur(v)]));
const idDe = (name) => name.slice(name.lastIndexOf("/") + 1);

async function json(url) {
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error(`Firestore ${r.status}`), { code: r.status === 403 ? "permission-denied" : `http-${r.status}` });
  return r.json();
}
// Lecture déjà lancée par index.html (une seule fois), sinon lecture normale. En cas d'échec, une nouvelle tentative.
function lancee(cle, url) {
  const l = window.__lectures;
  const p = l && l[cle];
  if (!p) return json(url);
  delete l[cle];
  return p.catch(() => json(url));
}

export async function lireCollection(nom) {
  const docs = [];
  let page = "";
  for (let n = 0; n < 20; n++) {
    const url = `${BASE}${nom}?pageSize=300&${CLE}${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`;
    const r = (n === 0 ? await lancee(nom, url) : await json(url)) || {};
    for (const d of r.documents || []) docs.push({ id: idDe(d.name), donnees: champs(d.fields || {}) });
    page = r.nextPageToken || "";
    if (!page) break;
  }
  return docs;
}
// Données d'un document (chemin « collection/id »), ou null s'il n'existe pas.
export async function lireDocument(chemin) {
  const url = `${BASE}${chemin.split("/").map(encodeURIComponent).join("/")}?${CLE}`;
  const r = await lancee(chemin, url);
  return r ? champs(r.fields || {}) : null;
}

// Mêmes fonctions que le SDK pour les lectures de commun.js (chargerCatalogue, chargerVitrine).
export const FS_LECTURE = {
  db: null,
  collection: (_db, nom) => ({ nom }),
  doc: (_db, nom, id) => ({ chemin: `${nom}/${id}`, id }),
  async getDocs(ref) {
    const docs = (await lireCollection(ref.nom)).map((d) => ({ id: d.id, data: () => d.donnees }));
    return { docs, size: docs.length };
  },
  async getDoc(ref) {
    const d = await lireDocument(ref.chemin);
    return { id: ref.id, exists: () => d !== null, data: () => d || undefined };
  },
};
