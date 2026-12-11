// SDK Firestore « lite » pour la page de commande : 4 à 5 fois plus léger que le SDK complet,
// et de simples requêtes web au lieu d'un canal temps réel (plus rapide sur un réseau faible).
// Pas de temps réel ni de cache : la page de commande n'en a pas besoin. Même version que js/firebase.js.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, writeBatch, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-lite.js";
import { firebaseConfig } from "./config.js?v=40";

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export { collection, doc, getDoc, getDocs, writeBatch, serverTimestamp };
