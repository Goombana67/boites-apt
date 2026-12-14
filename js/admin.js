// Page admin : connexion Google réservée aux admins, commandes en temps réel, impression, banque de photos,
// saisie au stand, catalogue et réglages.
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  app, db, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp,
  runTransaction, writeBatch, increment, getDocFromCache, viderCacheLocal,
} from "./firebase.js?v=41";
import {
  esc, euros, fmtTel, normTel, genNumero, totalLignes, dateFr, construireCatalogue, brancherFirestore, visuelProduit, srcPhoto,
  famillesDe, photosDe, pastille, reduireImage, vitrineParDefaut, VITRINE_MAX, apercuCouvercle, formeDuProduit, contenance, TAILLES, calibreSeul, choixDeLigne, nombresContenance, STATUTS, PARAMETRES_DEFAUT, LIMITES, FAMILLES,
} from "./commun.js?v=41";
import { creerConfigurateur, rendrePanier, lignesPourEnvoi, detailLigne, pastillesLigne } from "./panier.js?v=41";
import { activerImages, enregistrerImage, supprimerImage, estRef, PHOTO_COTE, PHOTO_KO } from "./images.js?v=41";
import { ETAPES, etapeDe, libelleEtape, suiviPublic, lienSuivi, MODELES_DEFAUT, remplirModele } from "./suivi.js?v=41";

const $ = (id) => document.getElementById(id);
// Fichiers du site gardés sur le téléphone (voir sw.js) : ouverture rapide, même avec peu de réseau.
if ("serviceWorker" in navigator && location.hostname.endsWith("github.io")) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e)));
}
const FS = { db, collection, doc, getDoc, getDocs, writeBatch };
brancherFirestore(FS);
activerImages(async (id) => { const s = await getDoc(doc(db, "images", id)); return s.exists() ? s.data().photo : null; });
const auth = getAuth(app);
auth.languageCode = "fr";

let commandes = [];
let photos = [];
let stock = [];
let prive = {};
let suivis = null; // fiches de suivi publiques (suivi/{numero}), null tant qu'elles ne sont pas chargées
let commandesChargees = false;
let vitrine = [];
let vitrineChargee = false;
let catalogue = { produits: [], calibres: [], parametres: { ...PARAMETRES_DEFAUT } };
let desabonnements = [];
let utilisateur = null;
const ouvertes = new Set(); // commandes dépliées, conservées entre deux mises à jour
const filtres = { vue: "actives", imprimeur: "", imprimerVue: "moi", imprimerQui: "" };

/* ---------- Utilitaires d'interface ---------- */
let minuteurToast;
function toast(msg, erreur = false) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("erreur-toast", erreur);
  t.hidden = false;
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => (t.hidden = true), erreur ? 5000 : 1800);
}
async function action(fn, ok = "Enregistré") {
  try { await fn(); if (ok) toast(ok); return true; } catch (e) { console.error(e); toast("Échec : " + (e.code || e.message), true); return false; }
}
// Bouton à double appui (pas de boîte de dialogue du navigateur) : 1er appui arme, 2e appui confirme.
function doubleAppui(bouton, libelleConfirm, fn) {
  if (bouton.dataset.arme === "1") { bouton.dataset.arme = ""; fn(); return; }
  const libelle = bouton.textContent;
  bouton.dataset.arme = "1";
  bouton.classList.add("arme");
  bouton.textContent = libelleConfirm;
  setTimeout(() => { bouton.dataset.arme = ""; bouton.classList.remove("arme"); bouton.textContent = libelle; }, 4000);
}
// Une liste n'est pas redessinée pendant une saisie, ni pendant qu'un doigt ou la souris appuie : sinon le bouton
// touché pouvait être remplacé entre l'appui et le relâché, et l'appui était perdu (ex. commentaire tapé puis un bouton).
let appuiEnCours = false, finAppui = 0;
const saisieEnCours = (zone) => appuiEnCours || (zone.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
document.addEventListener("pointerdown", () => {
  appuiEnCours = true;
  clearTimeout(finAppui);
  finAppui = setTimeout(relacher, 2000); // filet de sécurité si le relâché n'arrive jamais
}, true);
for (const ev of ["pointerup", "pointercancel"]) document.addEventListener(ev, () => { clearTimeout(finAppui); finAppui = setTimeout(relacher, 0); }, true);
function relacher() { appuiEnCours = false; rendreEnAttente(); }

/* ---------- Connexion ---------- */
const fournisseur = new GoogleAuthProvider();
fournisseur.setCustomParameters({ prompt: "select_account" });

$("connexion").onclick = async () => {
  $("erreur-connexion").hidden = true;
  try { await signInWithPopup(auth, fournisseur); }
  catch (e) {
    if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(e.code)) return signInWithRedirect(auth, fournisseur);
    if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") montrerErreurConnexion("Connexion impossible : " + (e.code || e.message));
  }
};
// Déconnexion : on efface aussi les données gardées sur ce téléphone (commandes, clients), puis on recharge.
$("deconnexion").onclick = async () => { await signOut(auth); await viderCacheLocal(); location.reload(); };
getRedirectResult(auth).catch((e) => montrerErreurConnexion("Connexion impossible : " + (e.code || e.message)));

function montrerErreurConnexion(msg) {
  $("erreur-connexion").textContent = msg;
  $("erreur-connexion").hidden = false;
}

onAuthStateChanged(auth, async (user) => {
  desabonnements.forEach((f) => f());
  desabonnements = [];
  utilisateur = user;
  $("attente").hidden = true;
  $("espace").hidden = true;
  $("onglets").hidden = true;
  $("deconnexion").hidden = !user;
  $("compte").textContent = user ? `Salut ${(user.displayName || user.email).split(" ")[0]}` : "";
  if (!user) { $("ecran-connexion").hidden = false; return; }
  let autorise = false;
  // Déjà vérifié sur ce téléphone : on ouvre tout de suite (les règles Firestore protègent quand même chaque lecture).
  const refAdmin = doc(db, "admins", (user.email || "").toLowerCase());
  try { autorise = user.emailVerified && (await getDocFromCache(refAdmin)).exists(); } catch { autorise = false; }
  if (!autorise) {
    try { autorise = user.emailVerified && (await getDoc(refAdmin)).exists(); }
    catch { autorise = false; }
  }
  if (!autorise) {
    $("ecran-connexion").hidden = false;
    montrerErreurConnexion(`Le compte ${user.email} n'est pas autorisé. Connecte-toi avec le compte de Yoann ou de Florian.`);
    await signOut(auth);
    return;
  }
  $("ecran-connexion").hidden = true;
  $("espace").hidden = false;
  $("onglets").hidden = false;
  demarrerEspace();
});

/* ---------- Onglets ---------- */
$("onglets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-onglet]");
  if (b) montrerOnglet(b.dataset.onglet);
});
function montrerOnglet(nom) {
  document.querySelectorAll("[data-onglet]").forEach((x) => x.classList.toggle("actif", x.dataset.onglet === nom));
  document.querySelectorAll("[data-panneau]").forEach((p) => (p.hidden = p.dataset.panneau !== nom));
  window.scrollTo({ top: 0 });
}

/* ---------- Données en temps réel ---------- */
function demarrerEspace() {
  const erreur = (quoi) => (e) => toast(`Lecture ${quoi} impossible : ${e.code}`, true);
  desabonnements.push(onSnapshot(query(collection(db, "commandes"), orderBy("creeLe", "desc")), (s) => {
    commandes = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    commandesChargees = true;
    rendreTout();
    synchroniserSuivi();
  }, erreur("des commandes")));
  desabonnements.push(onSnapshot(collection(db, "suivi"), (s) => {
    suivis = new Map(s.docs.map((d) => [d.id, d.data()]));
    synchroniserSuivi();
  }, erreur("du suivi")));
  desabonnements.push(onSnapshot(query(collection(db, "bibliotheque"), orderBy("ajouteLe", "desc")), (s) => {
    photos = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    rendreGalerie();
    rendreVitrine();
    rendreCatalogue();
    rendreCommandes();
  }, erreur("des photos")));
  desabonnements.push(onSnapshot(collection(db, "stock"), (s) => {
    stock = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    rendreStock();
    rendreCommandes();
    rendreAImprimer();
  }, erreur("du stock")));
  desabonnements.push(onSnapshot(doc(db, "prive", "reglages"), (s) => {
    prive = s.exists() ? s.data() : {};
    majLienFichiers();
    rendreReglages();
  }, erreur("des réglages privés")));
  desabonnements.push(onSnapshot(collection(db, "vitrine"), (s) => {
    vitrine = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
    vitrineChargee = true;
    rendreVitrine();
  }, erreur("du bandeau")));
  // Le catalogue est construit à partir de ces trois abonnements : pas de seconde lecture des mêmes documents.
  desabonnements.push(onSnapshot(collection(db, "produits"), (s) => { sources.produits = s.docs; rechargerCatalogue(); }, erreur("du catalogue")));
  desabonnements.push(onSnapshot(collection(db, "calibres"), (s) => { sources.calibres = s.docs; rechargerCatalogue(); }, erreur("des calibres")));
  desabonnements.push(onSnapshot(doc(db, "parametres", "general"), (s) => { sources.general = s.exists() ? s.data() : {}; rechargerCatalogue(); }, erreur("des paramètres")));
}

const sources = { produits: null, calibres: null, general: null };
let minuteurCatalogue;
function rechargerCatalogue() {
  if (!sources.produits || !sources.calibres || !sources.general) return;
  clearTimeout(minuteurCatalogue);
  minuteurCatalogue = setTimeout(async () => {
    catalogue = construireCatalogue(sources.produits, sources.calibres, sources.general);
    rendreTout();
    rendreCatalogue();
    rendreReglages();
    rendreVitrine();
    preparerSaisie();
    preparerStock();
    preparerFormPhoto();
  }, 150);
}
function rendreTout() {
  rendreTableauBord();
  rendrePuces();
  rendreCommandes();
  rendreAImprimer();
}

/* ---------- Calculs ---------- */
const actives = () => commandes.filter((c) => !c.archivee);
const estNouvelle = (c) => !c.archivee && !c.receptionnee && !c.prete && (c.lignes || []).every((l) => !l.imprimeur && l.statut === "À faire");
const toutFait = (c) => (c.lignes || []).length > 0 && c.lignes.every((l) => l.statut === "Fait");
// Client à prévenir : commande réceptionnée, ou terminée (cochée ou toutes les boîtes faites), sans message envoyé pour cette étape.
function aPrevenir(c) {
  if (c.archivee || c.livree) return false;
  if (c.prete || toutFait(c)) return !c.prevenuPrete;
  return !!c.receptionnee && !c.prevenuReception;
}
const enImpression = (c) => (c.lignes || []).some((l) => l.statut !== "Fait");
// Parcours d'une commande (un seul volet de fabrication à la fois, puis livraison et paiement) :
// Nouvelle → En fabrication → (toutes les boîtes faites ou « Terminée ») À livrer → À encaisser → Finie (livrée et payée).
const estPrete = (c) => !!c.prete || toutFait(c);
const estFinie = (c) => !!c.livree && !!c.payee;
const enFabrication = (c) => !c.archivee && !c.livree && !estNouvelle(c) && !estPrete(c);
const aLivrer = (c) => !c.archivee && estPrete(c) && !c.livree;
// À encaisser : seulement ce qui est prêt ou déjà remis ; les commandes en fabrication sont comptées à part (« à venir »).
const aEncaisser = (c) => !c.archivee && !c.payee && (estPrete(c) || !!c.livree);
const photosLigne = (c, i) => photos.filter((p) => p.commande === c.numero && p.ligne === i);

function rendreTableauBord() {
  const act = actives();
  const nouvelles = act.filter(estNouvelle).length;
  const encaisser = act.filter(aEncaisser);
  const montant = encaisser.reduce((s, c) => s + (c.totalConnu || 0), 0);
  const aVenir = act.filter((c) => !c.payee && !aEncaisser(c)).reduce((s, c) => s + (c.totalConnu || 0), 0);
  const nbLivrer = act.filter(aLivrer).length;
  const nbFab = act.filter(enFabrication).length;
  const nonAttribuees = act.reduce((s, c) => s + (c.lignes || []).filter((l) => !l.imprimeur && l.statut !== "Fait").length, 0);
  const moiMeme = moi();
  const miennes = lignesActives().filter((x) => x.l.imprimeur === moiMeme);
  const mesEnCours = miennes.filter((x) => x.l.statut === "En cours").length;
  const tuileMoi = moiMeme ? `<button type="button" class="tuile large moi" data-aller="imprimer" style="--c:${couleurImprimeur(moiMeme)}">
      ${avatar(moiMeme)}<span class="tm-texte"><strong>${miennes.length ? `${pluriel(miennes.length, "impression")} pour toi` : "Rien à imprimer pour toi"}</strong>
      <span>${miennes.length ? `${mesEnCours} en cours · ${miennes.length - mesEnCours} à faire` : "Regarde s'il y a des impressions sans imprimeur"}</span></span><span class="fleche" aria-hidden="true">›</span></button>` : "";
  // Dans l'ordre du parcours d'une commande ; chaque tuile filtre la liste (second appui : retour à « En cours »).
  const tuiles = [
    ["nouvelles", "Nouvelles", nouvelles, nouvelles > 0, "pas encore prises en compte"],
    ["en-fabrication", "En fabrication", nbFab, false, "boîtes à imprimer ou en cours"],
    ["a-prevenir", "Clients à prévenir", act.filter(aPrevenir).length, act.some(aPrevenir), "message à envoyer"],
    ["a-livrer", "À livrer", nbLivrer, false, "prêtes, pas encore remises"],
    ["a-encaisser", "À encaisser", euros(montant), false, (encaisser.some((c) => c.aConfirmer) ? "+ montants à confirmer · " : "") + (aVenir ? `${euros(aVenir)} à venir` : "prêtes ou remises")],
    ["non-attribuees", "Lignes sans imprimeur", nonAttribuees, nonAttribuees > 0, "à attribuer"],
  ];
  // Une tuile à zéro (rien à faire) est atténuée, pour que l'œil aille d'abord sur ce qui attend.
  $("tableau-bord").innerHTML = tuileMoi + tuiles.map(([vue, lib, val, alerte, aide]) =>
    `<button type="button" class="tuile ${alerte ? "alerte" : ""} ${filtres.vue === vue ? "on" : ""} ${val === 0 || (vue === "a-encaisser" && !montant) ? "zero" : ""}" data-vue="${vue}"><strong>${esc(val)}</strong><span>${lib}</span><small>${esc(aide)}</small></button>`).join("");
  const n = $("compte-nouvelles");
  n.textContent = nouvelles;
  n.hidden = !nouvelles;
}
$("tableau-bord").addEventListener("click", (e) => {
  if (e.target.closest("[data-aller]")) { filtres.imprimerVue = moi() ? "moi" : "tout"; rendreAImprimer(); return montrerOnglet("imprimer"); }
  const b = e.target.closest("[data-vue]");
  if (!b) return;
  filtres.vue = filtres.vue === b.dataset.vue ? "actives" : b.dataset.vue;
  rendreTout();
});

const VUES = [["actives", "En cours"], ["nouvelles", "Nouvelles"], ["en-fabrication", "En fabrication"], ["a-prevenir", "À prévenir"], ["a-livrer", "À livrer"], ["a-encaisser", "À encaisser"], ["finies", "Finies"], ["archivees", "Archivées"], ["toutes", "Toutes"]];
function rendrePuces() {
  $("f-vue").innerHTML = VUES.map(([v, l]) => `<button type="button" class="puce ${filtres.vue === v ? "on" : ""}" data-v="${v}">${l}</button>`).join("");
  const imps = ["", ...catalogue.parametres.imprimeurs, "__aucun"];
  $("f-imprimeur").innerHTML = imps.map((i) => `<button type="button" class="puce petite ${filtres.imprimeur === i ? "on" : ""}" data-i="${esc(i)}">${i === "" ? "Tous les imprimeurs" : i === "__aucun" ? "Sans imprimeur" : esc(i)}</button>`).join("");
}
$("f-vue").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { filtres.vue = b.dataset.v; rendreTout(); } });
$("f-imprimeur").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) { filtres.imprimeur = b.dataset.i; rendreTout(); } });
$("f-nom").addEventListener("input", () => rendreCommandes(true));

function filtrer() {
  const nom = $("f-nom").value.trim().toLowerCase();
  const v = filtres.vue, imp = filtres.imprimeur;
  return commandes.filter((c) => {
    if (v === "archivees" ? !c.archivee : v !== "toutes" && c.archivee) return false;
    // « En cours » = tout ce qui n'est pas fini (livré et payé) ; les commandes finies ont leur propre volet.
    if (v === "actives" && estFinie(c)) return false;
    if (v === "finies" && !estFinie(c)) return false;
    if (v === "en-fabrication" && !enFabrication(c)) return false;
    if (v === "nouvelles" && !estNouvelle(c)) return false;
    if (v === "a-prevenir" && !aPrevenir(c)) return false;
    if (v === "en-impression" && !enImpression(c)) return false;
    if (v === "a-livrer" && !aLivrer(c)) return false;
    if (v === "a-encaisser" && !aEncaisser(c)) return false;
    if (v === "non-attribuees" && !(c.lignes || []).some((l) => !l.imprimeur && l.statut !== "Fait")) return false;
    if (nom && !String(c.client?.nom || "").toLowerCase().includes(nom) && !String(c.numero || "").toLowerCase().includes(nom)) return false;
    if (imp === "__aucun" && !(c.lignes || []).some((l) => !l.imprimeur)) return false;
    if (imp && imp !== "__aucun" && !(c.lignes || []).some((l) => l.imprimeur === imp)) return false;
    return true;
  });
}

const prixVariable = (l) => {
  const p = catalogue.produits.find((x) => x.nom === l.produit);
  return l.prixUnitaire === null || (p && typeof p.prix !== "number");
};

function htmlLigne(c, l, i, contexte = "") {
  const imps = catalogue.parametres.imprimeurs;
  const ph = photosLigne(c, i);
  return `<li class="ligne-admin statut-${esc(l.statut).replace(/\s/g, "-")}" data-cmd="${esc(c.id)}" data-ligne="${i}">
    <div class="ligne-haut">
      ${pastillesLigne(l)}
      <div class="ligne-txt"><strong>${l.quantite} × ${esc(l.produit)}</strong>${detailLigne(l)}${contexte}
        ${l.statut !== "Fait" && enStock(l) ? `<span class="en-stock">En stock : ${enStock(l)}</span>` : ""}</div>
    </div>
    <div class="segments" role="group" aria-label="Statut">${STATUTS.map((s) => `<button type="button" data-statut="${esc(s)}" class="${l.statut === s ? "on" : ""}" aria-pressed="${l.statut === s}">${esc(s)}</button>`).join("")}</div>
    <div class="ligne-reglages">
      <select data-imprimeur aria-label="Imprimeur">
        <option value="">Sans imprimeur</option>
        ${imps.concat(l.imprimeur && !imps.includes(l.imprimeur) ? [l.imprimeur] : []).map((n) => `<option ${n === l.imprimeur ? "selected" : ""}>${esc(n)}</option>`).join("")}
      </select>
      ${prixVariable(l)
        ? `<label class="prix-saisie"><input data-prix type="number" inputmode="decimal" min="0" step="0.5" value="${typeof l.prixUnitaire === "number" ? l.prixUnitaire : ""}" placeholder="prix" aria-label="Prix unitaire"> €</label>`
        : `<span class="prix-ligne">${euros(l.prixUnitaire)} pièce</span>`}
      <label class="btn petit photo-btn" title="Ajouter une photo de l'impression"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg>Photo${ph.length ? ` · ${ph.length}` : ""}<input type="file" accept="image/*" data-photo-ligne hidden></label>
    </div>
    ${ph.length ? `<div class="ligne-photos">${ph.slice(0, 4).map((p) => `<button type="button" data-voir="${esc(p.id)}"><img src="${esc(p.miniature)}" alt="Photo de l'impression"></button>`).join("")}</div>` : ""}
  </li>`;
}

function htmlCommande(c) {
  const nouvelle = estNouvelle(c);
  const lignes = c.lignes || [];
  const faites = lignes.filter((l) => l.statut === "Fait").length;
  const nbPieces = lignes.reduce((s, l) => s + (l.quantite || 0), 0);
  return `<details class="commande ${c.archivee ? "archivee" : ""} ${nouvelle ? "nouvelle" : ""}" data-id="${esc(c.id)}" ${ouvertes.has(c.id) ? "open" : ""}>
    <summary>
      <span class="num">${esc(c.numero || c.id)}</span>
      <span class="resume">
        <span class="client-nom">${esc(c.client?.nom)}</span>
        <span class="jetons" aria-label="Lignes : imprimeur et état">${lignes.map((l) => `<span class="jeton ${l.statut === "Fait" ? "fait" : l.statut === "En cours" ? "en-cours" : "a-faire"} ${l.imprimeur ? "" : "personne"}" style="--c:${couleurImprimeur(l.imprimeur)}" title="${esc(`${l.quantite} × ${l.produit} ${l.calibre} : ${l.imprimeur || "sans imprimeur"}, ${l.statut}`)}">${l.statut === "Fait" ? "✓" : esc((l.imprimeur || "?").slice(0, 1).toUpperCase())}</span>`).join("")}</span>
        <span class="etats">
          ${nouvelle ? `<i class="etat neuf">Nouvelle</i>` : `<i class="etat etape-${etapeDe(c)}">${esc(libelleEtape(etapeDe(c)))}</i>`}
          ${aPrevenir(c) && !aFaire(c).startsWith("Prévenir") ? `<i class="etat prevenir">À prévenir</i>` : ""}
          <i class="etat">${estPrete(c) ? "" : `${faites}/${lignes.length} faites · `}${nbPieces} pièce${nbPieces > 1 ? "s" : ""}</i>
          ${c.livree ? `<i class="etat ok">Livrée</i>` : aLivrer(c) ? `<i class="etat alivrer">À livrer</i>` : ""}
          ${c.payee ? `<i class="etat ok">Payée</i>` : aEncaisser(c) ? `<i class="etat alivrer">À encaisser</i>` : ""}
        </span>
        ${aFaire(c) ? `<span class="prochaine">→ ${esc(aFaire(c))}</span>` : ""}
        ${derniereAction(c) ? `<span class="derniere">Dernière action : ${esc(derniereAction(c))}</span>` : ""}
      </span>
      <span class="montant">${esc(euros(c.totalConnu || 0))}${c.aConfirmer ? "<small>+ à confirmer</small>" : ""}</span>
    </summary>
    <div class="commande-corps">
      <p class="client">${c.client?.telephone ? `<a class="btn petit" href="tel:${esc(c.client.telephone)}">Appeler ${esc(fmtTel(c.client.telephone))}</a>` : "Pas de téléphone"}
        ${c.email ? `<a class="btn petit" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ""}
        <span class="date">${esc(dateFr(c.creeLe))}${c.source === "saisie manuelle" ? " · saisie au stand" : ""}</span></p>
      ${c.precisions ? `<p class="precisions">${esc(c.precisions)}</p>` : ""}
      <ul class="lignes">${lignes.map((l, i) => htmlLigne(c, l, i)).join("")}</ul>
      ${htmlSuiviAdmin(c)}
      <label class="champ commentaire"><span>Commentaire interne</span>
        <textarea data-commentaire rows="2" maxlength="500" placeholder="Visible seulement par Yoann et Florian">${esc(c.commentaireInterne || "")}</textarea></label>
      <div class="actions">
        <button type="button" class="btn petit ${estFinie(c) && !c.archivee ? "action" : ""}" data-archiver>${c.archivee ? "Sortir des archives" : estFinie(c) ? "Finie : archiver" : "Archiver"}</button>
        <button type="button" class="btn petit danger" data-supprimer>Supprimer</button>
      </div>
    </div>
  </details>`;
}

function rendreCommandes(force = false) {
  const liste = $("liste-commandes");
  if (!force && saisieEnCours(liste)) { liste.dataset.attente = "1"; return; }
  liste.dataset.attente = "";
  const f = filtrer();
  $("compteur").textContent = `${f.length} commande${f.length > 1 ? "s" : ""}`;
  liste.innerHTML = f.length ? f.map(htmlCommande).join("") : `<p class="vide bloc">Aucune commande ici.</p>`;
}
// Listes mises en attente pendant une saisie ou un appui : redessinées dès que c'est fini.
function rendreEnAttente() {
  if ($("liste-commandes").dataset.attente === "1" && !saisieEnCours($("liste-commandes"))) rendreCommandes();
  if ($("a-imprimer").dataset.attente === "1" && !saisieEnCours($("a-imprimer"))) rendreAImprimer();
  if ($("stock-liste").dataset.attente === "1" && !saisieEnCours($("stock-liste"))) rendreStock();
}
document.addEventListener("focusout", () => setTimeout(rendreEnAttente, 50));
$("liste-commandes").addEventListener("toggle", (e) => {
  const d = e.target.closest("details.commande");
  if (d) d.open ? ouvertes.add(d.dataset.id) : ouvertes.delete(d.dataset.id);
}, true);

// Modifie une ligne dans une transaction (évite d'écraser un changement simultané de l'autre admin).
// Quand la dernière boîte passe à « Fait », la commande devient « Terminée » (qui, quand) et la fenêtre
// pour prévenir le client s'ouvre ; si une boîte repart en fabrication, la fin automatique est annulée.
async function modifierLigne(id, i, patch) {
  let devientTerminee = null;
  const ok = await action(() => runTransaction(db, async (t) => {
    devientTerminee = null;
    const ref = doc(db, "commandes", id);
    const s = await t.get(ref);
    if (!s.exists()) throw new Error("commande introuvable");
    const c = s.data();
    const lignes = c.lignes.map((l, j) => (j === i ? { ...l, ...patch } : l));
    const { connu, aConfirmer } = totalLignes(lignes);
    const maj = { lignes, totalConnu: connu, aConfirmer };
    const avant = c.lignes.every((l) => l.statut === "Fait"), apres = lignes.every((l) => l.statut === "Fait");
    if (apres && !avant && !c.prete) {
      Object.assign(maj, { prete: true, preteAuto: true, preteLe: serverTimestamp(), pretePar: moiNom() });
      devientTerminee = { id: s.id, ...c, ...maj };
    } else if (!apres && avant && c.preteAuto) {
      Object.assign(maj, { prete: false, preteAuto: false, preteLe: null, pretePar: "" });
    }
    t.update(ref, maj);
  }));
  if (ok && devientTerminee && !devientTerminee.livree) {
    toast(`Commande ${devientTerminee.numero} terminée`);
    ouvrirPrevenir(devientTerminee, "prete");
  }
  return ok;
}

function gererClicCommandes(e) {
  const voir = e.target.closest("[data-voir]");
  if (voir) return ouvrirPhoto(voir.dataset.voir);
  const li = e.target.closest("[data-ligne]");
  const seg = e.target.closest("[data-statut]");
  if (li && seg) return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { statut: seg.dataset.statut });
  const prendre = e.target.closest("[data-prendre]");
  if (li && prendre) return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { imprimeur: prendre.dataset.prendre });
  const art = e.target.closest("details.commande");
  if (!art) return;
  const id = art.dataset.id;
  const c = commandes.find((x) => x.id === id);
  const etape = e.target.closest("[data-etape]");
  if (etape) return basculerEtape(c, etape.dataset.etape, true);
  const annul = e.target.closest("[data-annuler-etape]");
  if (annul) return doubleAppui(annul, "Confirmer l'annulation", () => basculerEtape(c, annul.dataset.annulerEtape, false));
  const prev = e.target.closest("[data-prevenir]");
  if (prev) return ouvrirPrevenir(c, prev.dataset.prevenir);
  if (e.target.closest("[data-archiver]")) return action(() => updateDoc(doc(db, "commandes", id), { archivee: !c.archivee }), c.archivee ? "Sortie des archives" : "Archivée");
  const sup = e.target.closest("[data-supprimer]");
  if (sup) doubleAppui(sup, "Confirmer la suppression", () => action(async () => {
    // La fiche de suivi publique part avec la commande.
    supprimees.add(id);
    const lot = writeBatch(db);
    lot.delete(doc(db, "commandes", id));
    lot.delete(doc(db, "suivi", id));
    await lot.commit();
  }, "Commande supprimée"));
}
function gererChangementCommandes(e) {
  const li = e.target.closest("[data-ligne]");
  if (li && e.target.matches("[data-photo-ligne]")) {
    const c = commandes.find((x) => x.id === li.dataset.cmd);
    const i = Number(li.dataset.ligne);
    return ajouterPhoto(e.target.files[0], { ...c.lignes[i], commande: c.numero, ligne: i });
  }
  if (li && e.target.matches("[data-imprimeur]")) return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { imprimeur: e.target.value });
  if (li && e.target.matches("[data-prix]")) {
    const v = e.target.value === "" ? null : Math.round(parseFloat(e.target.value.replace(",", ".")) * 100) / 100;
    if (v !== null && !(v >= 0)) return toast("Prix invalide", true);
    return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { prixUnitaire: v });
  }
  const art = e.target.closest("details.commande");
  if (art && e.target.matches("[data-commentaire]")) return action(() => updateDoc(doc(db, "commandes", art.dataset.id), { commentaireInterne: e.target.value.trim() }));
}
for (const id of ["liste-commandes", "a-imprimer"]) {
  $(id).addEventListener("click", gererClicCommandes);
  $(id).addEventListener("change", gererChangementCommandes);
}

/* ---------- Vue « À imprimer » ---------- */
const refBobine = (coul) => {
  const p = catalogue.parametres;
  const ref = p.refsBambu?.[coul];
  return ref ? ` <span class="ref-bobine">Bambu ${esc(ref)}</span>` : "";
};
function majLienFichiers() {
  const a = $("lien-fichiers");
  a.hidden = !prive.lienFichiers3D;
  if (prive.lienFichiers3D) a.href = prive.lienFichiers3D;
}
// Qui suis-je parmi les imprimeurs ? (prénom du compte Google connecté)
function moi() {
  const prenom = (utilisateur?.displayName || "").split(" ")[0].toLowerCase();
  return catalogue.parametres.imprimeurs.find((i) => i.toLowerCase() === prenom) || "";
}
const COULEURS_IMPRIMEURS = ["#2f5a2c", "#c4520f", "#1f57b8", "#6a3fa0", "#8a7d55", "#b3261e"];
function couleurImprimeur(nom) {
  const i = catalogue.parametres.imprimeurs.indexOf(nom);
  return i >= 0 ? COULEURS_IMPRIMEURS[i % COULEURS_IMPRIMEURS.length] : "#8e9194";
}
const avatar = (nom, classe = "avatar") => `<span class="${classe}" style="--c:${couleurImprimeur(nom)}" aria-hidden="true">${esc((nom || "?").slice(0, 1).toUpperCase())}</span>`;

// Toutes les lignes pas encore faites des commandes en cours.
function lignesActives() {
  const out = [];
  for (const c of actives()) (c.lignes || []).forEach((l, i) => { if (l.statut !== "Fait") out.push({ c, l, i }); });
  return out;
}
const ordreFiche = (a, b) => (a.l.statut === "En cours" ? 0 : 1) - (b.l.statut === "En cours" ? 0 : 1)
  || String(a.l.couleurBoite).localeCompare(String(b.l.couleurBoite), "fr")
  || (a.c.creeLe?.seconds || 0) - (b.c.creeLe?.seconds || 0);
const pieces = (liste) => liste.reduce((n, x) => n + x.l.quantite, 0);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// Fiche d'impression : aperçu du couvercle, tout ce qu'il faut pour lancer l'impression, une action principale.
function htmlFiche({ c, l, i }) {
  const p = catalogue.produits.find((x) => x.nom === l.produit);
  const calObj = catalogue.calibres.find((x) => x.nom === calibreSeul(l.calibre));
  const forme = p ? (famillesDe(p).length ? formeDuProduit(p.id) : "libre") : "petite";
  const apercu = l.couleurBoite ? apercuCouvercle({ forme, couleurBoite: l.couleurBoite, couleurEncre: l.couleurCouvercle, calibre: l.calibre, famille: calObj?.categoriePrix, texte: l.texteCouvercle }) : "";
  const ph = photosLigne(c, i);
  const stockIci = enStock(l);
  const imps = catalogue.parametres.imprimeurs;
  const moiMeme = moi();
  // Nombre choisi par le client (dans la ligne) ; sinon la contenance de la taille.
  const cont = choixDeLigne(l.calibre) ? "" : calObj && p ? nombresContenance(contenance(calObj, p.id)) : "";
  let principal = "";
  if (!l.imprimeur) principal = moiMeme ? `<button type="button" class="btn action" data-prendre="${esc(moiMeme)}">Je m'en occupe</button>` : "";
  else if (l.statut === "À faire") principal = `<button type="button" class="btn action" data-statut="En cours">Démarrer l'impression</button>`;
  else principal = `<button type="button" class="btn ok" data-statut="Fait">✓ Terminé</button>`;
  const refs = catalogue.parametres.refsBambu || {};
  const teinteLigne = (nom, role) => nom ? `<span class="teinte-ligne">${pastille(nom, "pastille mini")}<span><b>${role}</b> ${esc(nom)}${refs[nom] ? `<i>Bambu ${esc(refs[nom])}</i>` : ""}</span></span>` : "";
  return `<article class="fiche-imp etat-${l.statut === "En cours" ? "en-cours" : "a-faire"}" data-cmd="${esc(c.id)}" data-ligne="${i}">
    <div class="fiche-apercu">${apercu || `<span class="sans-apercu">${esc(l.produit)}</span>`}</div>
    <div class="fiche-corps">
      <div class="fiche-titre"><strong>${l.quantite} × ${esc(l.produit)}</strong><span class="statut-puce">${esc(l.statut)}</span></div>
      ${l.calibre ? `<p class="fiche-calibre">${esc(calibreSeul(l.calibre))}${choixDeLigne(l.calibre) ? ` <span class="${/compact/i.test(l.calibre) ? "fiche-compacte" : ""}">· ${esc(choixDeLigne(l.calibre))}</span>` : cont ? ` <span>· ${esc(cont)} cartouches</span>` : ""}</p>` : ""}
      <div class="fiche-teintes">${teinteLigne(l.couleurBoite, "Boîte")}${teinteLigne(l.couleurCouvercle, "Écriture")}</div>
      ${l.texteCouvercle ? `<p class="fiche-texte">Texte « ${esc(l.texteCouvercle)} »</p>` : ""}
      <p class="fiche-ref">Commande <b>${esc(c.numero)}</b> · ${esc(c.client?.nom)}${stockIci ? ` · <span class="en-stock">En stock : ${esc(stockIci)}</span>` : ""}</p>
    </div>
    <div class="fiche-actions">
      ${principal}
      <label class="btn petit photo-btn" title="Photo de l'impression"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg>${ph.length ? ph.length : "Photo"}<input type="file" accept="image/*" data-photo-ligne hidden></label>
      <select data-imprimeur aria-label="Imprimeur" class="choix-imprimeur">
        <option value="">Sans imprimeur</option>
        ${imps.concat(l.imprimeur && !imps.includes(l.imprimeur) ? [l.imprimeur] : []).map((n) => `<option ${n === l.imprimeur ? "selected" : ""}>${esc(n)}</option>`).join("")}
      </select>
      ${l.statut === "En cours" ? `<button type="button" class="btn lien" data-statut="À faire">Remettre à faire</button>` : ""}
    </div>
  </article>`;
}

// Fiches groupées : « En cours » puis « À faire », et par couleur de boîte (pour enchaîner une même bobine).
function htmlFiches(liste) {
  const enCours = liste.filter((x) => x.l.statut === "En cours").sort(ordreFiche);
  const aFaire = liste.filter((x) => x.l.statut !== "En cours").sort(ordreFiche);
  const bloc = (titre, items, classe) => items.length ? `<h4 class="sous-groupe ${classe}">${titre} <span>${pluriel(pieces(items), "pièce")}</span></h4>
    ${items.map((x, k) => ((k === 0 || items[k - 1].l.couleurBoite !== x.l.couleurBoite) && x.l.couleurBoite
      ? `<p class="bobine">${pastille(x.l.couleurBoite, "pastille mini")} Bobine ${esc(x.l.couleurBoite)}</p>` : "") + htmlFiche(x)).join("")}` : "";
  return bloc("En cours", enCours, "en-cours") + bloc("À faire", aFaire, "a-faire");
}

function rendreAImprimer() {
  const zone = $("a-imprimer");
  const toutes = lignesActives();
  const imps = catalogue.parametres.imprimeurs;
  const moiMeme = moi();
  const de = (nom) => toutes.filter((x) => (x.l.imprimeur || "") === nom);
  const nbSans = de("").length;
  if (!moiMeme && filtres.imprimerVue === "moi") filtres.imprimerVue = "tout";
  const v = filtres.imprimerVue;

  // Bandeau atelier : une carte par imprimeur ; la toucher affiche ses impressions.
  $("atelier").innerHTML = imps.map((n) => {
    const l = de(n), enCours = l.filter((x) => x.l.statut === "En cours").length;
    const actif = (v === "personne" && filtres.imprimerQui === n) || (v === "moi" && n === moiMeme);
    return `<button type="button" class="carte-imprimeur ${actif ? "on" : ""} ${l.length ? "" : "libre"}" data-qui="${esc(n)}" style="--c:${couleurImprimeur(n)}" aria-pressed="${actif}">
      ${avatar(n)}<span class="ci-nom">${esc(n)}${n === moiMeme ? " · moi" : ""}</span>
      <span class="ci-stats">${l.length ? `<b>${enCours}</b> en cours · <b>${l.length - enCours}</b> à faire` : "Rien en attente"}</span>
    </button>`;
  }).join("") + `<button type="button" class="carte-imprimeur sans ${v === "sans" ? "on" : ""} ${nbSans ? "alerte" : "libre"}" data-qui="__sans" aria-pressed="${v === "sans"}">
      ${avatar("?", "avatar vide")}<span class="ci-nom">Sans imprimeur</span>
      <span class="ci-stats">${nbSans ? `<b>${nbSans}</b> à attribuer` : "Tout est attribué"}</span>
    </button>`;

  const vues = [...(moiMeme ? [["moi", "Mes impressions"]] : []), ["tout", "Tout l'atelier"], ["sans", `Sans imprimeur${nbSans ? ` <b class="vue-compte">${nbSans}</b>` : ""}`]];
  $("imp-vue").innerHTML = vues.map(([k, l]) => `<button type="button" class="${v === k ? "on" : ""}" data-vue-imp="${k}" aria-pressed="${v === k}">${l}</button>`).join("")
    + (v === "personne" ? `<button type="button" class="on" aria-pressed="true">${esc(filtres.imprimerQui)}</button>` : "");
  const mien = moiMeme ? de(moiMeme).length : 0;
  $("compte-miennes").textContent = mien;
  $("compte-miennes").hidden = !mien;

  if (saisieEnCours(zone)) { zone.dataset.attente = "1"; return; }
  zone.dataset.attente = "";
  const vide = (msg) => `<div class="vide-atelier">${msg}</div>`;
  if (v === "moi" || v === "personne") {
    const qui = v === "moi" ? moiMeme : filtres.imprimerQui;
    const liste = de(qui);
    zone.innerHTML = liste.length ? htmlFiches(liste)
      : vide(v === "moi"
        ? `<p>Rien à imprimer pour toi.</p>${nbSans ? `<button type="button" class="btn action" data-vue-imp="sans">Voir les ${pluriel(nbSans, "impression")} sans imprimeur</button>` : ""}`
        : `<p>Rien en attente pour ${esc(qui)}.</p>`);
  } else if (v === "sans") {
    const liste = de("");
    zone.innerHTML = liste.length ? `<p class="aide">Touche « Je m'en occupe » pour prendre une impression, ou choisis l'imprimeur dans la liste.</p>${htmlFiches(liste)}` : vide("<p>Tout est attribué.</p>");
  } else {
    const groupes = [...imps, ""].map((n) => [n, de(n)]).filter(([, l]) => l.length);
    zone.innerHTML = groupes.length ? groupes.map(([n, l]) => `<section class="groupe-imprimeur" style="--c:${couleurImprimeur(n)}">
        <h3>${n ? avatar(n) : avatar("?", "avatar vide")} ${n ? esc(n) : "Sans imprimeur"} <span>${pluriel(pieces(l), "pièce")}</span></h3>
        ${htmlFiches(l)}</section>`).join("") : vide("<p>Rien à imprimer pour le moment.</p>");
  }
}
function choisirVueImp(e) {
  const b = e.target.closest("[data-vue-imp]");
  if (b) { filtres.imprimerVue = b.dataset.vueImp; rendreAImprimer(); }
}
$("imp-vue").addEventListener("click", choisirVueImp);
$("a-imprimer").addEventListener("click", choisirVueImp);
$("atelier").addEventListener("click", (e) => {
  const b = e.target.closest("[data-qui]");
  if (!b) return;
  const q = b.dataset.qui;
  if (q === "__sans") filtres.imprimerVue = "sans";
  else if (q === moi()) filtres.imprimerVue = "moi";
  else { filtres.imprimerVue = "personne"; filtres.imprimerQui = q; }
  rendreAImprimer();
});

/* ---------- Stock ---------- */
const cleArticle = (a) => [a.produit, a.calibre, a.couleurBoite, a.couleurCouvercle, (a.texteCouvercle || "").toUpperCase()].join("|");
// Boîtes en stock identiques à une ligne de commande (même boîte, calibre, couleurs et texte), avec qui les détient.
const enStock = (l) => {
  const parQui = {};
  for (const a of stock) if (a.quantite > 0 && cleArticle(a) === cleArticle(l)) parQui[a.detenteur || "?"] = (parQui[a.detenteur || "?"] || 0) + a.quantite;
  const n = Object.values(parQui).reduce((x, y) => x + y, 0);
  return n ? `${n} (${Object.entries(parQui).map(([q, k]) => `${q} ${k}`).join(", ")})` : "";
};
function remplirDetenteurs() {
  const sel = $("stock-detenteur");
  const v = sel.value;
  const prenom = utilisateur?.displayName?.split(" ")[0] || "";
  sel.innerHTML = catalogue.parametres.imprimeurs.map((i) => `<option>${esc(i)}</option>`).join("");
  sel.value = v || (catalogue.parametres.imprimeurs.includes(prenom) ? prenom : catalogue.parametres.imprimeurs[0] || "");
}

let stockConf = null;
function preparerStock() {
  remplirDetenteurs();
  if (stockConf) return;
  stockConf = creerConfigurateur($("stock-config"), catalogue, {
    libelleAjout: "Ajouter au stock",
    async onAjout(l) {
      const famille = catalogue.calibres.find((c) => c.nom === calibreSeul(l.calibre))?.categoriePrix || "";
      const detenteur = $("stock-detenteur").value;
      const existant = stock.find((a) => cleArticle(a) === cleArticle(l) && (a.detenteur || "") === detenteur);
      const ok = await action(async () => {
        if (existant) await updateDoc(doc(db, "stock", existant.id), { quantite: increment(l.quantite), majLe: serverTimestamp() });
        else await setDoc(doc(collection(db, "stock")), {
          produit: l.produit, produitId: l._produitId, calibre: l.calibre, famille, couleurBoite: l.couleurBoite,
          couleurCouvercle: l.couleurCouvercle, texteCouvercle: l.texteCouvercle, quantite: l.quantite, detenteur,
          ajouteLe: serverTimestamp(), majLe: serverTimestamp(),
        });
      }, existant ? `Stock mis à jour (+${l.quantite}, chez ${detenteur})` : `Ajouté au stock, chez ${detenteur}`);
      if (ok) $("stock-form-bloc").hidden = true;
    },
  });
}
$("stock-nouveau").onclick = () => { $("stock-form-bloc").hidden = false; $("stock-form-bloc").scrollIntoView({ behavior: "smooth" }); };
$("stock-fermer").onclick = () => { $("stock-form-bloc").hidden = true; };
$("stock-recherche").addEventListener("input", () => rendreStock());

function rendreStock() {
  const zone = $("stock-liste");
  const q = $("stock-recherche").value.trim().toLowerCase();
  const liste = stock
    .filter((a) => !q || [a.produit, a.calibre, a.couleurBoite, a.couleurCouvercle, a.texteCouvercle, a.detenteur].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (b.quantite > 0) - (a.quantite > 0) || String(a.produit).localeCompare(b.produit, "fr") || String(a.calibre).localeCompare(b.calibre, "fr"));
  const total = stock.reduce((n, a) => n + (a.quantite || 0), 0);
  $("stock-compteur").textContent = stock.length ? `${total} boîte${total > 1 ? "s" : ""} en stock` : "";
  if (saisieEnCours(zone)) { zone.dataset.attente = "1"; return; }
  zone.dataset.attente = "";
  zone.innerHTML = liste.length ? liste.map((a) => `
    <div class="article-stock ${a.quantite > 0 ? "" : "epuise"}" data-stock="${esc(a.id)}">
      <span class="mini-apercu">${apercuCouvercle({ forme: formeDuProduit(a.produitId || ""), couleurBoite: a.couleurBoite, couleurEncre: a.couleurCouvercle, calibre: a.calibre, famille: a.famille, texte: a.texteCouvercle })}</span>
      <div class="article-infos">
        <strong>${esc(a.produit)}${a.calibre ? ` · ${esc(a.calibre)}` : ""}</strong>
        <span class="desc">${a.couleurBoite ? `boîte ${esc(a.couleurBoite)}, écriture & insert ${esc(a.couleurCouvercle)}` : ""}${a.texteCouvercle ? ` · « ${esc(a.texteCouvercle)} »` : ""}</span>
        <label class="chez">Chez <select data-detenteur aria-label="Chez qui">${[...new Set([...catalogue.parametres.imprimeurs, a.detenteur].filter(Boolean))].map((i) => `<option ${i === a.detenteur ? "selected" : ""}>${esc(i)}</option>`).join("")}${a.detenteur ? "" : `<option selected value="">?</option>`}</select></label>
        <div class="article-actions">
          <div class="stepper" role="group" aria-label="Quantité en stock">
            <button type="button" data-delta="-1" aria-label="Une de moins">−</button>
            <input type="number" min="0" inputmode="numeric" value="${a.quantite || 0}" data-qte aria-label="Quantité">
            <button type="button" data-delta="1" aria-label="Une de plus">+</button>
          </div>
          ${a.quantite > 0 ? "" : `<button type="button" class="btn petit danger" data-retirer-stock>Retirer de la liste</button>`}
        </div>
      </div>
    </div>`).join("")
    : `<p class="vide bloc">${stock.length ? "Rien pour ce filtre." : "Le stock est vide. Touche « Ajouter au stock » pour enregistrer une boîte imprimée d'avance."}</p>`;
}
$("stock-liste").addEventListener("click", (e) => {
  const art = e.target.closest("[data-stock]");
  if (!art) return;
  const id = art.dataset.stock;
  const a = stock.find((x) => x.id === id);
  const d = e.target.closest("[data-delta]");
  if (d) {
    const delta = Number(d.dataset.delta);
    if ((a.quantite || 0) + delta < 0) return;
    return action(() => updateDoc(doc(db, "stock", id), { quantite: increment(delta), majLe: serverTimestamp() }), delta > 0 ? "+1 en stock" : "−1 en stock");
  }
  const r = e.target.closest("[data-retirer-stock]");
  if (r) doubleAppui(r, "Confirmer", () => action(() => deleteDoc(doc(db, "stock", id)), "Retiré de la liste"));
});
$("stock-liste").addEventListener("change", (e) => {
  const art = e.target.closest("[data-stock]");
  if (art && e.target.matches("[data-detenteur]")) return action(() => updateDoc(doc(db, "stock", art.dataset.stock), { detenteur: e.target.value, majLe: serverTimestamp() }), `Boîte notée chez ${e.target.value}`);
  if (!art || !e.target.matches("[data-qte]")) return;
  const v = Math.max(0, parseInt(e.target.value, 10) || 0);
  action(() => updateDoc(doc(db, "stock", art.dataset.stock), { quantite: v, majLe: serverTimestamp() }));
});

/* ---------- Banque de photos ---------- */
// Miniature légère dans « bibliotheque » (liste rapide), photo complète dans « bibliothequePhotos » (chargée à l'ouverture).
async function ajouterPhoto(fichier, infos) {
  if (!fichier) return false;
  toast("Préparation de la photo…");
  return action(async () => {
    const [miniature, photo] = await Promise.all([reduireImage(fichier, 320, 24), reduireImage(fichier, 1200, 260)]);
    const ref = doc(collection(db, "bibliotheque"));
    const b = writeBatch(db);
    b.set(ref, {
      miniature, produit: infos.produit || "", calibre: infos.calibre || "", couleurBoite: infos.couleurBoite || "",
      couleurCouvercle: infos.couleurCouvercle || "", texteCouvercle: infos.texteCouvercle || "",
      commande: infos.commande || "", ligne: Number.isInteger(infos.ligne) ? infos.ligne : null,
      ajouteLe: serverTimestamp(), ajoutePar: utilisateur?.displayName?.split(" ")[0] || "",
    });
    b.set(doc(db, "bibliothequePhotos", ref.id), { photo });
    await b.commit();
  }, "Photo ajoutée à la banque");
}

function rendreGalerie() {
  const q = $("photo-recherche").value.trim().toLowerCase();
  const liste = photos.filter((p) => !q || [p.produit, p.calibre, p.couleurBoite, p.couleurCouvercle, p.texteCouvercle, p.commande].join(" ").toLowerCase().includes(q));
  $("photo-compteur").textContent = photos.length ? `${liste.length} photo${liste.length > 1 ? "s" : ""}` : "";
  $("galerie").innerHTML = liste.length ? liste.map((p) => `
    <button type="button" class="vignette-photo" data-voir="${esc(p.id)}">
      <img src="${esc(p.miniature)}" alt="" loading="lazy">
      <span class="legende">${pastillesLigne(p)}<span>${esc(p.calibre || p.produit || "Sans détail")}</span></span>
    </button>`).join("")
    : `<p class="vide bloc">${photos.length ? "Aucune photo pour ce filtre." : "Pas encore de photo. Ajoute la première avec le bouton ci-dessus, ou avec « Photo » sur une ligne de commande imprimée."}</p>`;
}
$("photo-recherche").addEventListener("input", rendreGalerie);
$("galerie").addEventListener("click", (e) => { const b = e.target.closest("[data-voir]"); if (b) ouvrirPhoto(b.dataset.voir); });

async function ouvrirPhoto(id) {
  const p = photos.find((x) => x.id === id);
  if (!p) return;
  const v = $("visionneuse");
  v.hidden = false;
  v.innerHTML = `<div class="visionneuse-in">
    <img src="${esc(p.miniature)}" alt="Photo de l'impression" id="visionneuse-img">
    <div class="visionneuse-infos">
      <p><strong>${esc(p.produit || "Boîte")}</strong>${p.calibre ? ` · ${esc(p.calibre)}` : ""}</p>
      ${p.couleurBoite ? `<p class="avec-teintes">${pastillesLigne(p)} boîte ${esc(p.couleurBoite)}${p.couleurCouvercle ? `, écriture & insert ${esc(p.couleurCouvercle)}` : ""}</p>` : ""}
      ${p.texteCouvercle ? `<p>Texte « ${esc(p.texteCouvercle)} »</p>` : ""}
      <p class="aide">${p.commande ? `Commande ${esc(p.commande)} · ` : ""}${esc(dateFr(p.ajouteLe))}${p.ajoutePar ? ` · ${esc(p.ajoutePar)}` : ""}</p>
      <div class="actions"><button type="button" class="btn" data-fermer>Fermer</button>${boutonBandeau(id)}<button type="button" class="btn petit" data-vers-produit>Mettre sur un produit</button><button type="button" class="btn petit danger" data-supprimer-photo>Supprimer la photo</button></div>
    </div></div>`;
  v.onclick = (e) => {
    if (e.target === v || e.target.closest("[data-fermer]")) { v.hidden = true; v.innerHTML = ""; return; }
    if (e.target.closest("[data-vers-produit]")) return choisirProduitPour(id);
    const band = e.target.closest("[data-bandeau]");
    if (band) {
      band.disabled = true;
      return ajouterAuBandeau(id).then((ok) => { band.outerHTML = ok ? `<span class="btn petit ok-bandeau">✓ Dans le bandeau</span>` : boutonBandeau(id); });
    }
    const s = e.target.closest("[data-supprimer-photo]");
    if (s) doubleAppui(s, "Confirmer la suppression", async () => {
      const ok = await action(async () => {
        const b = writeBatch(db);
        b.delete(doc(db, "bibliotheque", id));
        b.delete(doc(db, "bibliothequePhotos", id));
        await b.commit();
      }, "Photo supprimée");
      if (ok) { v.hidden = true; v.innerHTML = ""; }
    });
  };
  try {
    const s = await getDoc(doc(db, "bibliothequePhotos", id));
    const img = $("visionneuse-img");
    if (s.exists() && img) img.src = s.data().photo;
  } catch (e) { console.error(e); }
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("visionneuse").hidden) { $("visionneuse").hidden = true; $("visionneuse").innerHTML = ""; } });

function preparerFormPhoto() {
  const f = $("photo-form").elements;
  const v = f.produit.value;
  f.produit.innerHTML = `<option value="">—</option>` + catalogue.produits.map((p) => `<option>${esc(p.nom)}</option>`).join("");
  f.produit.value = v;
  $("liste-calibres").innerHTML = catalogue.calibres.map((c) => `<option value="${esc(c.nom)}">`).join("");
  $("liste-couleurs").innerHTML = catalogue.parametres.couleurs.map((c) => `<option value="${esc(c)}">`).join("");
}
$("photo-ajouter").onclick = () => { $("photo-form").hidden = false; $("photo-form").scrollIntoView({ behavior: "smooth" }); };
$("photo-annuler").onclick = () => { $("photo-form").reset(); $("photo-form").hidden = true; };
$("photo-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const err = e.target.querySelector(".erreur");
  if (!f.fichier.files[0]) { err.textContent = "Choisis une photo."; err.hidden = false; return; }
  err.hidden = true;
  const ok = await ajouterPhoto(f.fichier.files[0], {
    produit: f.produit.value, calibre: f.calibre.value.trim(), couleurBoite: f.couleurBoite.value.trim(),
    couleurCouvercle: f.couleurCouvercle.value.trim(), texteCouvercle: f.texteCouvercle.value.trim(),
  });
  if (ok) { e.target.reset(); e.target.hidden = true; }
});

/* ---------- Export CSV ---------- */
$("export-csv").onclick = () => {
  const ent = ["Numéro", "Date", "Nom", "Téléphone", "Source", "Produit", "Calibre", "Quantité", "Couleur boîte", "Couleur écriture & insert", "Marquage", "Texte couvercle", "Prix unitaire", "Statut", "Imprimeur", "Livrée", "Payée", "Archivée", "Total connu", "À confirmer", "Précisions", "Commentaire interne", "E-mail", "Étape du suivi", "Prévenu réception", "Prévenu fin"];
  const cell = (v) => { const s = String(v ?? ""); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const ouiNon = (b) => (b ? "oui" : "non");
  const rows = [ent];
  for (const c of commandes) for (const l of c.lignes || []) rows.push([
    c.numero, dateFr(c.creeLe), c.client?.nom, fmtTel(c.client?.telephone), c.source, l.produit, l.calibre, l.quantite, l.couleurBoite, l.couleurCouvercle,
    l.couvercle, l.texteCouvercle, typeof l.prixUnitaire === "number" ? String(l.prixUnitaire).replace(".", ",") : "", l.statut, l.imprimeur,
    ouiNon(c.livree), ouiNon(c.payee), ouiNon(c.archivee), String(c.totalConnu ?? "").replace(".", ","), ouiNon(c.aConfirmer), c.precisions, c.commentaireInterne,
    c.email || "", libelleEtape(etapeDe(c)), textePrevenu(c.prevenuReception), textePrevenu(c.prevenuPrete),
  ]);
  const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `commandes-boites-apt-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

/* ---------- Saisie au stand ---------- */
let saisieLignes = [];
let saisieConf = null;
function preparerSaisie() {
  if (saisieConf) return;
  saisieConf = creerConfigurateur($("saisie-config"), catalogue, {
    libelleAjout: "Ajouter à la commande",
    prixAuBouton: true,
    onAjout(l, index) {
      if (index === null || index === undefined) saisieLignes.push(l); else saisieLignes[index] = l;
      rendreSaisie();
    },
  });
  rendreSaisie();
}
function rendreSaisie() {
  rendrePanier($("saisie-panier"), saisieLignes, {
    onModifier: (i) => saisieConf.ouvrir(saisieLignes[i]._produitId, saisieLignes[i], i),
    onSupprimer: (i) => { saisieLignes.splice(i, 1); rendreSaisie(); },
    texteVide: "Aucune boîte pour l'instant : compose-la ci-dessus, puis « Ajouter à la commande ».",
  });
}
$("saisie-client").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const err = e.target.querySelector(".erreur");
  const montrer = (m) => { err.textContent = m; err.hidden = !m; };
  montrer("");
  if (!saisieLignes.length) return montrer("Ajoute au moins une ligne.");
  if (saisieLignes.length > LIMITES.lignes) return montrer(`${LIMITES.lignes} lignes maximum.`);
  const nom = f.nom.value.trim();
  if (!nom) return montrer("Indique le nom du client.");
  let tel = "";
  if (f.telephone.value.trim()) { tel = normTel(f.telephone.value); if (!tel) return montrer("Ce numéro de téléphone n'est pas valide."); }
  const email = f.email.value.trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return montrer("Cette adresse e-mail n'est pas valide.");
  const lignes = lignesPourEnvoi(saisieLignes);
  const { connu, aConfirmer } = totalLignes(lignes);
  const numero = genNumero();
  await action(async () => {
    await setDoc(doc(db, "commandes", numero), {
      numero, creeLe: serverTimestamp(), client: { nom, telephone: tel }, lignes, precisions: f.precisions.value.trim(),
      totalConnu: connu, aConfirmer, livree: false, payee: false, archivee: false,
      commentaireInterne: f.commentaire.value.trim(), source: "saisie manuelle",
      ...(email ? { email } : {}),
    });
    saisieLignes = [];
    e.target.reset();
    rendreSaisie();
  }, `Commande ${numero} enregistrée`);
});

/* ---------- Catalogue ---------- */
function rendreCatalogue() {
  const zoneP = $("admin-produits");
  if (!zoneP.contains(document.activeElement)) {
    zoneP.innerHTML = catalogue.produits.map((p) => `
      <div class="fiche" data-produit="${esc(p.id)}">
        <div class="fiche-tete"><span class="fiche-visuel">${visuelProduit({ ...p, photos: photosDe(p).slice(0, 1) })}</span>
          <label class="champ">Nom<input data-champ="nom" value="${esc(p.nom)}" maxlength="60"></label></div>
        <label class="champ">Description<input data-champ="description" value="${esc(p.description || "")}" maxlength="160"></label>
        <div class="duo">
          <label class="champ">Prix (€)<input data-champ="prix" type="number" step="0.5" min="0" value="${typeof p.prix === "number" ? p.prix : ""}" placeholder="sur devis"></label>
          <label class="champ">Libellé du prix<input data-champ="libellePrix" value="${esc(p.libellePrix || "")}" maxlength="30"></label>
        </div>
        <fieldset class="champ"><legend>Calibres proposés</legend>
          <div class="cases">${Object.entries(FAMILLES).map(([k, lib]) => `<label class="case"><input type="checkbox" data-famille="${k}" ${famillesDe(p).includes(k) ? "checked" : ""}> ${esc(lib)}</label>`).join("")}</div>
        </fieldset>
        <div class="cases">
          <label class="case"><input type="checkbox" data-champ="avecCouvercle" ${p.avecCouvercle !== false ? "checked" : ""}> Couleurs et pseudo</label>
          <label class="case"><input type="checkbox" data-champ="actif" ${p.actif !== false ? "checked" : ""}> En vente</label>
        </div>
        <label class="champ ordre">Position dans la liste<input data-champ="ordre" type="number" value="${p.ordre ?? ""}"></label>
        <div class="photos-admin">
          ${photosDe(p).map((u, i) => `<span class="vignette"><img ${srcPhoto(u, true)} alt=""><button type="button" class="btn petit danger" data-retirer-photo="${i}" aria-label="Retirer la photo ${i + 1}">✕</button></span>`).join("")}
          ${photosDe(p).length < 5 ? `<label class="btn petit">Ajouter une photo<input type="file" accept="image/*" data-photo hidden></label>${photos.length ? `<button type="button" class="btn petit" data-banque-produit>Choisir dans nos photos</button>` : ""}` : ""}
        </div>
      </div>`).join("");
  }
  const zoneC = $("admin-calibres");
  if (!zoneC.contains(document.activeElement)) {
    zoneC.innerHTML = Object.entries(FAMILLES).map(([fam, lib]) => `
      <p class="couleur-titre">${esc(lib)}</p>
      ${catalogue.calibres.filter((c) => c.categoriePrix === fam).map((c) => `
      <div class="calibre ${c.actif === false ? "inactif" : ""}" data-calibre="${esc(c.id)}">
        <input data-champ="actif" type="checkbox" ${c.actif !== false ? "checked" : ""} aria-label="Proposé">
        <input data-champ="nom" value="${esc(c.nom)}" maxlength="40" aria-label="Nom">
        <select data-champ="categoriePrix" aria-label="Famille">${Object.entries({ petit: "Poing/.22", gros: "Carabine", chasse: "Chasse" }).map(([k, l]) => `<option value="${k}" ${c.categoriePrix === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <div class="capacites">${TAILLES.map(([k, l]) => `<div class="capacite"><label>${l}<input data-capacite="${k}" value="${esc(c.capacites?.[k] || "")}" maxlength="80" placeholder="—"></label><label class="capacite-prix">Prix €<input data-prix-taille="${k}" type="number" inputmode="decimal" min="0" step="0.5" value="${typeof c.prix?.[k] === "number" ? c.prix[k] : ""}" placeholder="—" aria-label="Prix ${l} en euros"></label></div>`).join("")}</div>
      </div>`).join("")}`).join("");
  }
}

$("admin-produits").addEventListener("change", async (e) => {
  const fiche = e.target.closest("[data-produit]");
  if (!fiche) return;
  const id = fiche.dataset.produit;
  const p = catalogue.produits.find((x) => x.id === id);
  if (e.target.matches("[data-photo]")) {
    const fichier = e.target.files[0];
    if (!fichier) return;
    toast("Préparation de la photo…");
    return action(async () => {
      const ref = await enregistrerImage(FS, await reduireImage(fichier, PHOTO_COTE, PHOTO_KO));
      const q = catalogue.produits.find((x) => x.id === id) || p;
      await updateDoc(doc(db, "produits", id), { photos: [...photosDe(q), ref].slice(0, 5), photosSources: [...sourcesDe(q), ""].slice(0, 5), photo: "" });
    }, "Photo ajoutée");
  }
  if (e.target.matches("[data-famille]")) {
    const fam = [...fiche.querySelectorAll("[data-famille]:checked")].map((x) => x.dataset.famille);
    return action(() => updateDoc(doc(db, "produits", id), { categoriesCalibre: fam, avecCalibre: fam.length > 0 }));
  }
  const champ = e.target.dataset.champ;
  let maj;
  if (champ === "prix") maj = { prix: e.target.value === "" ? null : Number(e.target.value) };
  else if (champ === "ordre") maj = { ordre: Number(e.target.value) || 0 };
  else if (champ === "actif" || champ === "avecCouvercle") maj = { [champ]: e.target.checked };
  else maj = { [champ]: e.target.value.trim() };
  action(() => updateDoc(doc(db, "produits", id), maj));
});
$("admin-produits").addEventListener("click", (e) => {
  const banque = e.target.closest("[data-banque-produit]");
  if (banque) return choisirPourProduit(banque.closest("[data-produit]").dataset.produit);
  const b = e.target.closest("[data-retirer-photo]");
  if (!b) return;
  const id = b.closest("[data-produit]").dataset.produit;
  const p = catalogue.produits.find((x) => x.id === id);
  const i = Number(b.dataset.retirerPhoto);
  doubleAppui(b, "Retirer ?", () => action(async () => {
    const retiree = photosDe(p)[i];
    await updateDoc(doc(db, "produits", id), { photos: photosDe(p).filter((_, j) => j !== i), photosSources: sourcesDe(p).filter((_, j) => j !== i), photo: "" });
    await libererPhoto(retiree, id);
  }, "Photo retirée"));
});
// Photos enregistrées dans la collection « images » : une photo retirée est effacée de Firestore
// si plus aucun produit (hors celui d'où on la retire) ni le bandeau ne l'utilise.
async function libererPhoto(u, ignorerProduit = "", ignorerBandeau = false) {
  if (!estRef(u)) return;
  const utilisee = catalogue.produits.some((p) => p.id !== ignorerProduit && photosDe(p).includes(u))
    || (!ignorerBandeau && vitrine.some((v) => v.photo === u));
  if (!utilisee) try { await supprimerImage(FS, u); } catch (e) { console.error(e); }
}

/* ---------- Banque de photos → photo d'un produit ---------- */
// photosSources : tableau aligné sur photos, id de la photo de la banque d'origine ("" = ajout direct).
// Sert à afficher « ✓ Déjà sur ce produit » et à éviter les doublons. La page de commande l'ignore.
const sourcesDe = (p) => photosDe(p).map((_, i) => (Array.isArray(p.photosSources) && p.photosSources[i]) || "");
// Photo complète de la banque (à défaut la miniature), en image réduite par reduireImage.
async function photoDeLaBanque(id, cote, poidsKo) {
  const p = photos.find((x) => x.id === id);
  let source = p?.miniature;
  try { const s = await getDoc(doc(db, "bibliothequePhotos", id)); if (s.exists()) source = s.data().photo; } catch (e) { console.error(e); }
  if (!source) throw new Error("photo introuvable");
  return reduireImage(await (await fetch(source)).blob(), cote, poidsKo);
}
// Ajoute une photo de la banque (pid) au produit (id). Renvoie true si c'est fait (ou déjà fait).
async function ajouterAuProduit(id, pid) {
  const produit = () => catalogue.produits.find((x) => x.id === id);
  const p = produit();
  if (!p || photosDe(p).length >= 5) { toast("5 photos maximum par produit.", true); return false; }
  if (sourcesDe(p).includes(pid)) return true;
  toast("Préparation de la photo…");
  return action(async () => {
    // Mêmes réglages qu'un ajout direct : 800 px, 150 Ko max.
    const photo = await enregistrerImage(FS, await photoDeLaBanque(pid, PHOTO_COTE, PHOTO_KO));
    const q = produit();
    const maj = { photos: [...photosDe(q), photo].slice(0, 5), photosSources: [...sourcesDe(q), pid].slice(0, 5), photo: "" };
    await updateDoc(doc(db, "produits", id), maj);
    // Le catalogue se recharge en différé : on l'avance tout de suite pour que les fenêtres affichent le bon compte.
    Object.assign(q, maj);
  }, "Photo ajoutée au produit");
}
// Même boîte ? Noms comparés sans majuscules, accents ni tirets, et l'un peut prolonger l'autre
// (« Petite boîte » sur une ancienne photo = « Petite boîte - Petit et Gros Calibre » au catalogue).
const nomBoite = (t) => String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const memeBoite = (a, b) => { const x = nomBoite(a), y = nomBoite(b); return !!x && !!y && (x === y || x.startsWith(y + " ") || y.startsWith(x + " ")); };
// Depuis la visionneuse d'une photo : liste des produits, un appui = la photo va sur ce produit.
function choisirProduitPour(pid) {
  const ph = photos.find((x) => x.id === pid);
  const d = document.createElement("dialog");
  d.className = "dialogue-taille choix-banque";
  const rendre = () => {
    // La boîte de la photo d'abord, puis l'ordre du catalogue.
    const liste = [...catalogue.produits].sort((a, b) => memeBoite(b.nom, ph?.produit) - memeBoite(a.nom, ph?.produit));
    return `<form method="dialog">
    <h3>Mettre sur un produit</h3>
    <p class="aide">Touche un produit : la photo s'ajoute à ses photos sur la page de commande (5 maximum par produit).</p>
    <div class="choix-produits">${liste.map((p) => {
      const n = photosDe(p).length;
      const deja = sourcesDe(p).includes(pid);
      const etat = deja ? "✓ Déjà sur ce produit" : n >= 5 ? "Complet (5 / 5)" : `${n} / 5 photo${n > 1 ? "s" : ""}`;
      return `<button type="button" class="choix-produit ${deja ? "deja" : ""}" data-vers="${esc(p.id)}" ${deja || n >= 5 ? "disabled" : ""}>
        <span class="mini-visuel">${visuelProduit({ ...p, photos: photosDe(p).slice(0, 1) })}</span>
        <span><strong>${esc(p.nom)}</strong><small>${etat}${p.actif === false ? " · pas en vente" : ""}</small></span></button>`;
    }).join("")}</div>
    <button type="submit" class="btn">Fermer</button></form>`;
  };
  d.innerHTML = rendre();
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", async (e) => {
    if (e.target === d) return d.close();
    const b = e.target.closest("[data-vers]");
    if (!b) return;
    b.disabled = true;
    await ajouterAuProduit(b.dataset.vers, pid);
    d.innerHTML = rendre();
  });
  d.showModal();
}
function choisirPourProduit(id) {
  const produit = () => catalogue.produits.find((x) => x.id === id);
  if (!produit()) return;
  ouvrirChoixBanque({
    // Les photos de cette boîte d'abord.
    tri: (a, b) => memeBoite(b.produit, produit()?.nom) - memeBoite(a.produit, produit()?.nom),
    aide: () => `Touche une photo pour l'ajouter à « ${esc(produit()?.nom || "")} » (${photosDe(produit() || {}).length} / 5). Les photos de cette boîte sont en premier.`,
    deja: (pid) => sourcesDe(produit() || {}).includes(pid),
    libelleDeja: "✓ Déjà sur ce produit",
    plein: () => photosDe(produit() || {}).length >= 5,
    choisir: (pid) => ajouterAuProduit(id, pid),
  });
}
$("admin-calibres").addEventListener("change", (e) => {
  const ligne = e.target.closest("[data-calibre]");
  if (!ligne) return;
  if (e.target.matches("[data-capacite]")) return action(() => updateDoc(doc(db, "calibres", ligne.dataset.calibre), { [`capacites.${e.target.dataset.capacite}`]: e.target.value.trim() }));
  if (e.target.matches("[data-prix-taille]")) {
    const n = e.target.value.trim() === "" ? null : Number(e.target.value.replace(",", "."));
    if (n !== null && !(n >= 0)) return;
    return action(() => updateDoc(doc(db, "calibres", ligne.dataset.calibre), { [`prix.${e.target.dataset.prixTaille}`]: n }));
  }
  const champ = e.target.dataset.champ;
  let v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  if (champ === "nom") v = v.trim();
  action(() => updateDoc(doc(db, "calibres", ligne.dataset.calibre), { [champ]: v }));
});

const slug = (s) => s.normalize("NFKD").replace(/×/g, "x").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || genNumero().toLowerCase();
$("nouveau-calibre").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const nom = f.nom.value.trim();
  const ordre = Math.max(0, ...catalogue.calibres.map((c) => c.ordre || 0)) + 10;
  action(async () => {
    await setDoc(doc(db, "calibres", slug(nom)), { nom, categoriePrix: f.categoriePrix.value, capacite: null, actif: true, ordre });
    e.target.reset();
  }, "Calibre ajouté");
});
$("nouveau-produit").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const nom = f.nom.value.trim();
  const prix = f.prix.value === "" ? null : Number(f.prix.value);
  const ordre = Math.max(0, ...catalogue.produits.map((p) => p.ordre || 0)) + 10;
  action(async () => {
    await setDoc(doc(db, "produits", slug(nom)), {
      nom, description: "", prix, libellePrix: f.libellePrix.value.trim() || (prix === null ? "Sur devis" : euros(prix)),
      avecCalibre: true, categoriesCalibre: ["petit", "gros"], avecCouvercle: true, actif: true, ordre, photos: [],
    });
    e.target.reset();
  }, "Produit ajouté");
});

/* ---------- Réglages ---------- */
function rendreReglages() {
  const f = $("reglages");
  if (f.contains(document.activeElement)) return;
  const p = catalogue.parametres;
  f.elements.commandesOuvertes.checked = p.commandesOuvertes !== false;
  f.elements.messageAccueil.value = p.messageAccueil || "";
  f.elements.couleurs.value = (p.couleurs || []).map((c) => [c, p.teintes?.[c], p.gammes?.[c], p.refsBambu?.[c]].filter(Boolean).length > 1
    ? [c, p.teintes?.[c] || "", p.gammes?.[c] || "", p.refsBambu?.[c] || ""].join(" | ").replace(/( \| )+$/, "") : c).join("\n");
  f.elements.imprimeurs.value = (p.imprimeurs || []).join("\n");
  f.elements.lienFichiers3D.value = prive.lienFichiers3D || "";
  f.elements.modeleReception.value = modele("reception");
  f.elements.modelePrete.value = modele("prete");
}
$("reglages").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const liste = (t) => [...new Set(t.split("\n").map((x) => x.trim()).filter(Boolean))];
  const lien = f.lienFichiers3D.value.trim();
  if (lien && !/^https:\/\//.test(lien)) return toast("Le lien doit commencer par https://", true);
  const couleurs = [], teintes = {}, gammes = {}, refsBambu = {};
  for (const ligne of f.couleurs.value.split("\n")) {
    const [nom, hex, gamme, ref] = ligne.split("|").map((x) => (x || "").trim());
    if (!nom || couleurs.includes(nom)) continue;
    couleurs.push(nom);
    if (/^#[0-9a-f]{6}$/i.test(hex || "")) teintes[nom] = hex.toUpperCase();
    if (gamme) gammes[nom] = gamme;
    if (ref) refsBambu[nom] = ref;
  }
  action(async () => {
    await updateDoc(doc(db, "parametres", "general"), {
      commandesOuvertes: f.commandesOuvertes.checked,
      messageAccueil: f.messageAccueil.value.trim(),
      couleurs, teintes, gammes, refsBambu,
      imprimeurs: liste(f.imprimeurs.value),
    });
    // Un modèle vidé revient au texte par défaut.
    await setDoc(doc(db, "prive", "reglages"), {
      lienFichiers3D: lien,
      modeles: { reception: f.modeleReception.value.trim() || MODELES_DEFAUT.reception, prete: f.modelePrete.value.trim() || MODELES_DEFAUT.prete },
    }, { merge: true });
  }, "Réglages enregistrés");
});

/* ---------- Suivi client ---------- */
const modele = (cle) => prive.modeles?.[cle] || MODELES_DEFAUT[cle];
const textePrevenu = (p) => (p ? `${dateFr(p.le)}${p.par ? " par " + p.par : ""}${p.via ? " (" + p.via + ")" : ""}` : "");

// Parcours d'une commande, étape par étape : ce qui est fait (quand, par qui), ce qui reste,
// et une seule action mise en avant (la prochaine à faire).
const ETAPES_ADMIN = { receptionnee: "Réceptionnée", prete: "Terminée", livree: "Livrée", payee: "Payée" };
const moiNom = () => moi() || (utilisateur?.displayName || "").split(" ")[0] || "";
const quandQui = (le, par) => [dateFr(le), par].filter(Boolean).join(" · ");
function prochaineAction(c) {
  if (c.archivee) return "";
  const prete = estPrete(c);
  if (!c.receptionnee && !prete && !c.livree) return "receptionnee";
  if (c.receptionnee && !prete && !c.livree && !c.prevenuReception) return "prevenir-reception";
  if (prete && !c.livree && !c.prevenuPrete) return "prevenir-prete";
  if (prete && !c.livree) return "livree";
  if (c.livree && !c.payee) return "payee";
  if (estFinie(c)) return "archiver";
  return "";
}
// Ce qu'il reste à faire sur la commande, en clair, pour le résumé replié (« → Prévenir le client »).
function aFaire(c) {
  const lignes = c.lignes || [];
  const faites = lignes.filter((l) => l.statut === "Fait").length;
  switch (prochaineAction(c)) {
    case "receptionnee": return "Réceptionner et prévenir le client";
    case "prevenir-reception": return "Prévenir le client : commande reçue";
    case "prevenir-prete": return "Prévenir le client : c'est prêt";
    case "livree": return "Remettre au client";
    case "payee": return `Encaisser${c.totalConnu ? ` ${euros(c.totalConnu)}` : ""}${c.aConfirmer ? " + à confirmer" : ""}`;
    case "archiver": return "Finie : à archiver";
    default: return !c.archivee && !estPrete(c) && lignes.length ? `Imprimer les boîtes (${faites} sur ${lignes.length} faite${faites > 1 ? "s" : ""})` : "";
  }
}
// Dernière action notée, pour le résumé replié (« Livrée · 09/12 14:02 · Florian »).
function derniereAction(c) {
  const ev = [
    ["Réceptionnée", c.receptionnee && c.receptionneeLe, c.receptionneePar],
    ["Client prévenu", c.prevenuReception?.le, c.prevenuReception?.par],
    ["Terminée", c.prete && c.preteLe, c.pretePar],
    ["Client prévenu (fin)", c.prevenuPrete?.le, c.prevenuPrete?.par],
    ["Livrée", c.livree && c.livreeLe, c.livreePar],
    ["Payée", c.payee && c.payeeLe, c.payeePar],
  ].filter((x) => x[1]?.toDate || x[1]?.seconds);
  if (!ev.length) return "";
  ev.sort((a, b) => (b[1].seconds || 0) - (a[1].seconds || 0));
  const [quoi, le, par] = ev[0];
  return [quoi, dateFr(le), par].filter(Boolean).join(" · ");
}
function htmlSuiviAdmin(c) {
  const lignes = c.lignes || [];
  const faites = lignes.filter((l) => l.statut === "Fait").length;
  const prete = estPrete(c);
  const suite = prochaineAction(c);
  const bouton = (etape, libelle) => `<button type="button" class="btn petit ${suite === etape ? "action" : ""}" data-etape="${etape}">${libelle}</button>`;
  const annuler = (etape) => `<button type="button" class="btn lien annuler" data-annuler-etape="${etape}">Annuler</button>`;
  const prevenu = (cle, p) => p
    ? `<span class="pv ok">✓ Client prévenu · ${esc(quandQui(p.le, p.par))}${p.via ? ` (${esc(p.via)})` : ""} <button type="button" class="btn lien" data-prevenir="${cle}">Renvoyer</button></span>`
    : `<span class="pv attente">Client pas encore prévenu <button type="button" class="btn petit ${suite === "prevenir-" + cle ? "action" : ""}" data-prevenir="${cle}">Prévenir le client</button></span>`;
  const ligne = (fait, titre, detail, extra = "") => `<li class="${fait ? "fait" : ""}"><span class="pc-point" aria-hidden="true">${fait ? "✓" : ""}</span>
    <div><p class="pc-titre"><b>${titre}</b>${detail ? ` <span>${detail}</span>` : ""}</p>${extra}</div></li>`;
  return `<div class="suivi-admin">
    <p class="suivi-admin-titre">Suivi de la commande <span>· le client voit l'étape avec son numéro (${esc(libelleEtape(etapeDe(c)))})</span></p>
    <ol class="parcours">
      ${ligne(true, "Reçue", esc(dateFr(c.creeLe)) + (c.source === "saisie manuelle" ? " · saisie au stand" : " · site"))}
      ${ligne(c.receptionnee, "Réceptionnée",
        c.receptionnee ? esc(quandQui(c.receptionneeLe, c.receptionneePar)) : "",
        c.receptionnee ? (!prete && !c.livree ? `<p class="pc-sous">${prevenu("reception", c.prevenuReception)} ${annuler("receptionnee")}</p>` : c.prevenuReception ? `<p class="pc-sous">${prevenu("reception", c.prevenuReception)}</p>` : "")
          : !prete && !c.livree ? `<p class="pc-sous">${bouton("receptionnee", "Réceptionner et prévenir le client")}</p>` : "")}
      ${ligne(lignes.length && faites === lignes.length, "Fabrication", `${faites} / ${lignes.length} boîte${lignes.length > 1 ? "s" : ""} faite${faites > 1 ? "s" : ""}`)}
      ${ligne(prete, "Terminée",
        prete ? (c.preteLe ? esc(quandQui(c.preteLe, c.pretePar)) : "toutes les boîtes sont faites") : "automatique quand toutes les boîtes sont faites",
        prete ? `<p class="pc-sous">${c.livree && !c.prevenuPrete ? "" : prevenu("prete", c.prevenuPrete)} ${c.prete && !c.preteAuto && !toutFait(c) ? annuler("prete") : ""}</p>`
          : `<p class="pc-sous">${bouton("prete", "Marquer terminée maintenant")} <span class="pc-aide">(ex. boîte prise dans le stock)</span></p>`)}
      ${ligne(c.livree, "Livrée", c.livree ? esc(quandQui(c.livreeLe, c.livreePar)) : "", c.livree ? `<p class="pc-sous">${annuler("livree")}</p>` : `<p class="pc-sous">${bouton("livree", "Marquer livrée")}</p>`)}
      ${ligne(c.payee, "Payée", c.payee ? esc(quandQui(c.payeeLe, c.payeePar)) + (c.totalConnu ? ` · ${esc(euros(c.totalConnu))}` : "") : "", c.payee ? `<p class="pc-sous">${annuler("payee")}</p>` : `<p class="pc-sous">${bouton("payee", `Marquer payée${c.totalConnu ? ` (${euros(c.totalConnu)}${c.aConfirmer ? " + à confirmer" : ""})` : ""}`)}</p>`)}
    </ol>
    ${!c.email && !c.client?.telephone ? `<p class="pc-aide">Ni téléphone ni e-mail : à prévenir de vive voix (« Prévenir le client » → « Déjà prévenu »).</p>` : ""}
  </div>`;
}

// Marquer une étape : noté avec la date et le prénom de l'admin. Réceptionnée et Terminée ouvrent la fenêtre du message.
async function basculerEtape(c, champ, valeur = true) {
  if (!valeur && champ === "prete" && toutFait(c)) return toast("Toutes les boîtes sont faites : remets une boîte « En cours » pour annuler.", true);
  const maj = { [champ]: valeur, [champ + "Le"]: valeur ? serverTimestamp() : null, [champ + "Par"]: valeur ? moiNom() : "" };
  if (champ === "prete") maj.preteAuto = false;
  const ok = await action(() => updateDoc(doc(db, "commandes", c.id), maj), valeur ? `${ETAPES_ADMIN[champ]} · noté` : "Annulé");
  if (ok && valeur && champ === "receptionnee") ouvrirPrevenir({ ...c, receptionnee: true }, "reception");
  if (ok && valeur && champ === "prete" && !c.livree) ouvrirPrevenir({ ...c, prete: true }, "prete");
}

// Fenêtre « Prévenir le client » : message prêt (modifiable), SMS, e-mail ou copie ; l'envoi est noté (qui, quand, comment).
function ouvrirPrevenir(c, cle) {
  const champ = cle === "prete" ? "prevenuPrete" : "prevenuReception";
  const tel = c.client?.telephone || "";
  const detail = (c.lignes || []).map((l) => `- ${l.quantite} × ${l.produit}${l.calibre ? " " + String(l.calibre).replace(/^Autre : /, "") : ""}`).join("\n");
  const { connu, aConfirmer } = totalLignes(c.lignes);
  const total = aConfirmer ? (connu ? `${euros(connu)} + montant à confirmer` : "montant à confirmer ensemble") : euros(connu);
  const texte = remplirModele(modele(cle), { nom: c.client?.nom || "", numero: c.numero || c.id, detail, total, lien: lienSuivi(c.numero || c.id) });
  const sujet = cle === "prete" ? `Ta commande ${c.numero} est prête – Boîtes APT` : `Commande ${c.numero} bien reçue – Boîtes APT`;
  const telIntl = tel ? "+33" + tel.slice(1) : "";

  const d = document.createElement("dialog");
  d.className = "dialogue-taille dialogue-prevenir";
  d.innerHTML = `<form method="dialog">
    <h3>Prévenir ${esc(c.client?.nom || "le client")}</h3>
    <p class="aide">${cle === "prete" ? "Commande terminée" : "Commande réceptionnée"} · ${esc(c.numero)}. Tu peux modifier le message avant de l'envoyer.</p>
    <textarea rows="11" class="message-client" aria-label="Message au client">${esc(texte)}</textarea>
    <div class="envois">
      ${tel ? `<a class="btn action" data-via="SMS" href="#">SMS au ${esc(fmtTel(tel))}</a>` : ""}
      ${c.email ? `<a class="btn action" data-via="e-mail" href="#">E-mail à ${esc(c.email)}</a>` : ""}
      <button type="button" class="btn" data-via="copie">Copier le message</button>
      <button type="button" class="btn discret" data-via="de vive voix">Déjà prévenu (de vive voix, autre)</button>
    </div>
    <p class="note-prevenu" aria-live="polite"></p>
    <button type="submit" class="btn lien">Fermer</button>
  </form>`;
  document.body.append(d);
  const zone = d.querySelector(".message-client"), note = d.querySelector(".note-prevenu");
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", async (e) => {
    if (e.target === d) return d.close();
    const annuler = e.target.closest("[data-annuler]");
    if (annuler) {
      e.preventDefault();
      await action(() => updateDoc(doc(db, "commandes", c.id), { [champ]: null }), "Annulé");
      note.textContent = "";
      return;
    }
    const b = e.target.closest("[data-via]");
    if (!b) return;
    const msg = zone.value;
    const via = b.dataset.via;
    // Les liens sms: et mailto: ouvrent l'appli du téléphone avec le message déjà rempli.
    if (via === "SMS") b.href = `sms:${telIntl}?&body=${encodeURIComponent(msg)}`;
    else if (via === "e-mail") b.href = `mailto:${c.email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(msg)}`;
    else if (via === "copie") {
      // Copie : jamais bloquante (le navigateur peut la refuser ou tarder) ; en secours, le texte est sélectionné.
      const secours = () => { try { zone.focus(); zone.select(); document.execCommand("copy"); } catch { /* sélection laissée à l'utilisateur */ } };
      try { await Promise.race([navigator.clipboard.writeText(msg), new Promise((_, ko) => setTimeout(ko, 1500))]); }
      catch { secours(); }
    }
    const ok = await action(() => updateDoc(doc(db, "commandes", c.id), { [champ]: { le: serverTimestamp(), par: moi() || (utilisateur?.displayName || "").split(" ")[0], via } }),
      via === "copie" ? "Message copié, client noté comme prévenu" : "Client noté comme prévenu");
    if (ok) note.innerHTML = `✓ Noté : client prévenu (${esc(via)}). <button type="button" class="btn lien" data-annuler>Annuler</button>`;
  });
  d.showModal();
}

// Tient à jour les fiches de suivi publiques (suivi/{numero}) à partir des commandes.
// N'écrit que ce qui a changé ; plusieurs admins connectés écrivent la même chose, sans conflit.
let minuteurSuivi;
let envoisSuivi = [];
const supprimees = new Set(); // commandes supprimées depuis cette page : leur fiche ne doit pas revenir
const empreinte = (ls) => (ls || []).map((l) => [l.produit, l.calibre, l.quantite, l.statut].join("¦")).join("§");
function synchroniserSuivi() {
  clearTimeout(minuteurSuivi);
  minuteurSuivi = setTimeout(async () => {
    if (!commandesChargees || !suivis) return;
    const lot = writeBatch(db);
    let n = 0;
    for (const c of commandes) {
      const voulu = suiviPublic(c);
      const actuel = suivis.get(c.id);
      if (supprimees.has(c.id)) continue;
      // Comparaison champ par champ : Firestore ne rend pas les champs dans l'ordre où on les a écrits.
      if (actuel && actuel.etape === voulu.etape && empreinte(actuel.lignes) === empreinte(voulu.lignes)) continue;
      lot.set(doc(db, "suivi", c.id), { ...voulu, majLe: serverTimestamp(), ...(actuel?.creeLe ? {} : { creeLe: c.creeLe || serverTimestamp() }) }, { merge: true });
      if (++n >= 400) break; // limite d'un lot Firestore : le reste passera au tour suivant
    }
    if (!n) return;
    // Garde-fou : jamais plus de 30 envois de suivi par minute depuis une page (évite toute boucle d'écritures).
    const maintenant = Date.now();
    envoisSuivi = envoisSuivi.filter((t) => maintenant - t < 60000);
    if (envoisSuivi.length >= 30) { console.warn("suivi : trop d'envois, pause d'une minute"); return; }
    envoisSuivi.push(maintenant);
    try { await lot.commit(); } catch (e) { console.error("suivi", e); }
  }, 600);
}

/* ---------- Photos du bandeau (page de commande) ---------- */
// Liste affichée : la collection « vitrine », ou à défaut les photos des boîtes du catalogue.
const vitrineAffichee = () => (vitrine.length ? vitrine : vitrineParDefaut(catalogue.produits));
function rendreVitrine() {
  if (!vitrineChargee) return;
  const liste = vitrineAffichee();
  $("vitrine-defaut").hidden = !!vitrine.length;
  $("vitrine-boutons").hidden = liste.length >= VITRINE_MAX;
  $("vitrine-banque").hidden = !photos.length;
  $("vitrine-admin").innerHTML = liste.length ? liste.map((v, i) => `<figure class="vignette-vitrine" data-i="${i}">
      <img ${srcPhoto(v.photo, true)} alt="Photo ${i + 1} du bandeau">
      <figcaption>
        <button type="button" class="btn petit" data-vit="gauche" ${i === 0 ? "disabled" : ""} aria-label="Déplacer à gauche">←</button>
        <button type="button" class="btn petit" data-vit="droite" ${i === liste.length - 1 ? "disabled" : ""} aria-label="Déplacer à droite">→</button>
        <button type="button" class="btn petit danger" data-vit="retirer" aria-label="Retirer la photo">✕</button>
      </figcaption></figure>`).join("") : `<p class="vide">Aucune photo : le bandeau est masqué.</p>`;
}

// Première modification : la liste par défaut est recopiée dans la collection, puis modifiée.
// Toute la liste est réécrite d'un coup (ordre 0, 1, 2…) : simple et sans trou.
async function enregistrerVitrine(nouvelle) {
  const lot = writeBatch(db);
  const gardes = new Set(nouvelle.filter((v) => v.id).map((v) => v.id));
  for (const v of vitrine) if (!gardes.has(v.id)) lot.delete(doc(db, "vitrine", v.id));
  nouvelle.forEach((v, ordre) => {
    const ref = v.id ? doc(db, "vitrine", v.id) : doc(collection(db, "vitrine"));
    lot.set(ref, { photo: v.photo, legende: v.legende || "", ordre, ...(v.source ? { source: v.source } : {}) });
  });
  const retirees = vitrine.filter((v) => !gardes.has(v.id) && !nouvelle.some((n) => n.photo === v.photo)).map((v) => v.photo);
  await lot.commit();
  for (const u of retirees) await libererPhoto(u, "", true);
}
$("vitrine-admin").addEventListener("click", (e) => {
  const b = e.target.closest("[data-vit]");
  if (!b) return;
  const i = Number(b.closest("[data-i]").dataset.i);
  const liste = [...vitrineAffichee()];
  if (b.dataset.vit === "retirer") {
    return doubleAppui(b, "Retirer ?", () => { liste.splice(i, 1); action(() => enregistrerVitrine(liste), "Photo retirée"); });
  }
  const j = b.dataset.vit === "gauche" ? i - 1 : i + 1;
  [liste[i], liste[j]] = [liste[j], liste[i]];
  action(() => enregistrerVitrine(liste), "Ordre enregistré");
});
$("vitrine-fichiers").addEventListener("change", async (e) => {
  const fichiers = [...e.target.files];
  e.target.value = "";
  const liste = [...vitrineAffichee()];
  const place = VITRINE_MAX - liste.length;
  if (fichiers.length > place) toast(`${VITRINE_MAX} photos maximum : seules les ${place} premières sont ajoutées.`, true);
  toast("Réduction des photos…");
  try {
    // 480 px et 60 Ko max : le bandeau les affiche en petit, la page reste légère sur téléphone.
    for (const f of fichiers.slice(0, place)) liste.push({ photo: await enregistrerImage(FS, await reduireImage(f, PHOTO_COTE, PHOTO_KO)), legende: "Boîte imprimée" });
  } catch (err) { console.error(err); return toast("Une photo n'a pas pu être lue.", true); }
  action(() => enregistrerVitrine(liste), fichiers.length > 1 ? "Photos ajoutées" : "Photo ajoutée");
});

/* ---------- Banque de photos → bandeau ---------- */
const dansBandeau = (id) => vitrine.some((v) => v.source === id);
function boutonBandeau(id) {
  if (dansBandeau(id)) return `<span class="btn petit ok-bandeau">✓ Dans le bandeau</span>`;
  if (vitrineAffichee().length >= VITRINE_MAX) return "";
  return `<button type="button" class="btn petit" data-bandeau>Mettre dans le bandeau</button>`;
}
// Copie une photo de la banque dans le bandeau : photo complète réduite comme un ajout direct (480 px, 60 Ko).
// La légende ne reprend que la boîte et le calibre (jamais de nom de client ni de texte du couvercle).
async function ajouterAuBandeau(id) {
  const p = photos.find((x) => x.id === id);
  if (!p) return false;
  if (dansBandeau(id)) { toast("Déjà dans le bandeau"); return true; }
  const liste = [...vitrineAffichee()];
  if (liste.length >= VITRINE_MAX) { toast(`${VITRINE_MAX} photos maximum dans le bandeau.`, true); return false; }
  toast("Préparation de la photo…");
  return action(async () => {
    const photo = await enregistrerImage(FS, await photoDeLaBanque(id, PHOTO_COTE, PHOTO_KO));
    liste.push({ photo, legende: [p.produit, p.calibre].filter(Boolean).join(" · ") || "Boîte imprimée", source: id });
    await enregistrerVitrine(liste);
  }, "Ajoutée au bandeau");
}
// Sélecteur de la banque de photos (fenêtre), partagé par le bandeau et les produits : un appui = ajout.
function ouvrirChoixBanque({ titre = "Choisir dans nos photos", aide, deja, libelleDeja, plein, choisir, tri }) {
  const d = document.createElement("dialog");
  d.className = "dialogue-taille choix-banque";
  const rendre = () => {
    const liste = tri ? [...photos].sort(tri) : photos;
    return `<form method="dialog">
    <h3>${esc(titre)}</h3>
    <p class="aide">${aide()}</p>
    <div class="grille-banque">${liste.map((p) => `<button type="button" class="vignette-photo ${deja(p.id) ? "deja" : ""}" data-choix="${esc(p.id)}" ${deja(p.id) ? "disabled" : ""}>
      <img src="${esc(p.miniature)}" alt="" loading="lazy"><span class="legende"><span>${deja(p.id) ? libelleDeja : esc([p.calibre, p.produit].filter(Boolean).join(" · ") || "Sans détail")}</span></span></button>`).join("")}</div>
    <button type="submit" class="btn">Fermer</button></form>`;
  };
  d.innerHTML = rendre();
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", async (e) => {
    if (e.target === d) return d.close();
    const b = e.target.closest("[data-choix]");
    if (!b) return;
    b.disabled = true;
    const ok = await choisir(b.dataset.choix);
    if (ok && plein()) return d.close();
    d.innerHTML = rendre();
  });
  d.showModal();
}
// Dans Réglages : les photos de la banque vers le bandeau.
$("vitrine-banque").addEventListener("click", () => ouvrirChoixBanque({
  aide: () => `Touche une photo pour l'ajouter au bandeau (${vitrineAffichee().length} / ${VITRINE_MAX}).`,
  deja: dansBandeau,
  libelleDeja: "✓ Déjà dans le bandeau",
  plein: () => vitrineAffichee().length >= VITRINE_MAX,
  choisir: ajouterAuBandeau,
}));
