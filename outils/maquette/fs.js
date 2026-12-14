const D = window.__DONNEES;
const enDocs = (liste) => ({ docs: liste.map((x) => ({ id: x.id, data: () => x, exists: () => true, ref: x })), size: liste.length });
export const getFirestore = () => ({});
export const initializeFirestore = () => ({});
export const persistentLocalCache = () => ({}); export const persistentMultipleTabManager = () => ({});
export async function terminate() {} export async function clearIndexedDbPersistence() {}
export const collection = (db, nom) => ({ nom });
export const doc = (a, nom, id) => (id ? { nom, id } : { nom: a.nom, id: "auto" + Math.random() });
export const query = (x) => x; export const orderBy = () => 0;
export const serverTimestamp = () => ({ seconds: Date.now() / 1000, toDate: () => new Date() });
export const Timestamp = { fromDate: (d) => ({ seconds: d / 1000, toDate: () => d }) };
export const increment = (n) => n;
export async function getDocs(c) { return enDocs(D[c.nom] || []); }
export async function getDocFromCache(r) { return getDoc(r); }
export async function getDoc(r) { const x = (D[r.nom] || []).find((y) => y.id === r.id) || (r.nom === "admins" ? { id: r.id } : r.nom === "parametres" ? D.parametres_general : null); return { exists: () => !!x, data: () => x, id: r.id }; }
export function onSnapshot(r, cb) { const f = () => (r.id ? getDoc(r) : getDocs(r)).then(cb); (window.__relancer ||= []).push(f); setTimeout(f, 30); return () => {}; }
export async function setDoc() {} export async function updateDoc() {} export async function deleteDoc() {}
export const writeBatch = () => ({ set() {}, update() {}, delete() {}, commit: async () => {} });
export async function runTransaction() {}
