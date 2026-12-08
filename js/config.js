// Configuration web Firebase : publique par conception (ce n'est pas une clé secrète).
// La sécurité repose entièrement sur les règles Firestore (firestore.rules).
export const firebaseConfig = {
  apiKey: "AIzaSyDQP4p-nGJ9QwbCSJdS_2OQQbNhex7Cle0",
  authDomain: "boites-apt.firebaseapp.com",
  projectId: "boites-apt",
  storageBucket: "boites-apt.firebasestorage.app",
  messagingSenderId: "939131407599",
  appId: "1:939131407599:web:95120c12ed1155b4809f1a",
};

// Notification « nouvelle commande » via l'appli ntfy (https://ntfy.sh), choisie par Yoann le 08/12/2026.
// Le message ne contient ni nom ni téléphone : seulement le numéro, le nombre de boîtes et le total.
export const ntfy = { serveur: "https://ntfy.sh", sujet: "boites-apt-7obbgc996ybb17" };
