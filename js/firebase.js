// SDK Firebase complet (admin) : modules ES depuis le CDN officiel.
// Pour changer de version : modifier le numéro dans les URL ci-dessous, dans js/firebase-lite.js et js/admin.js.
// Cache local (IndexedDB) : à la réouverture, l'admin s'affiche aussitôt avec les données gardées sur le téléphone,
// puis Firestore n'envoie que ce qui a changé. Effacé à la déconnexion (voir admin.js).
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence,
  collection, doc, getDoc, getDocFromCache, getDocs, setDoc, updateDoc, deleteDoc,
  onSnapshot, query, orderBy, serverTimestamp, writeBatch, Timestamp, runTransaction, increment,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./config.js?v=35";

export const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
// Vide le cache local de ce téléphone (à la déconnexion). La page doit être rechargée ensuite.
export async function viderCacheLocal() {
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch (e) { console.error(e); }
}
export {
  collection, doc, getDoc, getDocFromCache, getDocs, setDoc, updateDoc, deleteDoc,
  onSnapshot, query, orderBy, serverTimestamp, writeBatch, Timestamp, runTransaction, increment,
};
