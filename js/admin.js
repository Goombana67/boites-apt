// Page admin : connexion Google réservée aux admins, commandes en temps réel, catalogue et réglages.
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  app, db, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, runTransaction,
} from "./firebase.js";
import {
  esc, euros, fmtTel, normTel, genNumero, totalLignes, libelleTotal, dateFr, chargerCatalogue, visuelProduit,
  famillesDe, photosDe, STATUTS, PARAMETRES_DEFAUT, LIMITES, FAMILLES,
} from "./commun.js";
import { creerConfigurateur, rendrePanier, lignesPourEnvoi, descLigne } from "./panier.js";

const $ = (id) => document.getElementById(id);
const auth = getAuth(app);
auth.languageCode = "fr";

let commandes = [];
let catalogue = { produits: [], calibres: [], parametres: { ...PARAMETRES_DEFAUT } };
let desabonnements = [];
let rendreEnAttente = false;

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
  try { await fn(); if (ok) toast(ok); } catch (e) { console.error(e); toast("Échec : " + (e.code || e.message), true); }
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
$("deconnexion").onclick = () => signOut(auth);
getRedirectResult(auth).catch((e) => montrerErreurConnexion("Connexion impossible : " + (e.code || e.message)));

function montrerErreurConnexion(msg) {
  $("erreur-connexion").textContent = msg;
  $("erreur-connexion").hidden = false;
}

onAuthStateChanged(auth, async (user) => {
  desabonnements.forEach((f) => f());
  desabonnements = [];
  $("attente").hidden = true;
  $("espace").hidden = true;
  $("deconnexion").hidden = !user;
  $("compte").textContent = user ? user.email : "";
  if (!user) { $("ecran-connexion").hidden = false; return; }
  let autorise = false;
  try { autorise = user.emailVerified && (await getDoc(doc(db, "admins", user.email.toLowerCase()))).exists(); }
  catch { autorise = false; }
  if (!autorise) {
    $("ecran-connexion").hidden = false;
    montrerErreurConnexion(`Le compte ${user.email} n'est pas autorisé à accéder à l'admin. Connecte-toi avec le compte de Yoann ou de Florian.`);
    await signOut(auth);
    return;
  }
  $("ecran-connexion").hidden = true;
  $("espace").hidden = false;
  demarrerEspace();
});

/* ---------- Onglets ---------- */
document.querySelector(".onglets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-onglet]");
  if (!b) return;
  document.querySelectorAll("[data-onglet]").forEach((x) => x.classList.toggle("actif", x === b));
  document.querySelectorAll("[data-panneau]").forEach((p) => (p.hidden = p.dataset.panneau !== b.dataset.onglet));
  window.scrollTo({ top: 0 });
});

/* ---------- Données en temps réel ---------- */
function demarrerEspace() {
  desabonnements.push(onSnapshot(query(collection(db, "commandes"), orderBy("creeLe", "desc")), (s) => {
    commandes = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    rendreCommandes();
  }, (e) => toast("Lecture des commandes impossible : " + e.code, true)));
  desabonnements.push(onSnapshot(collection(db, "produits"), () => rechargerCatalogue()));
  desabonnements.push(onSnapshot(collection(db, "calibres"), () => rechargerCatalogue()));
  desabonnements.push(onSnapshot(doc(db, "parametres", "general"), () => rechargerCatalogue()));
}

let minuteurCatalogue;
function rechargerCatalogue() {
  clearTimeout(minuteurCatalogue);
  minuteurCatalogue = setTimeout(async () => {
    catalogue = await chargerCatalogue();
    remplirFiltreImprimeurs();
    rendreCommandes();
    rendreCatalogue();
    rendreReglages();
    preparerSaisie();
  }, 150);
}

/* ---------- Calculs ---------- */
const actives = () => commandes.filter((c) => !c.archivee);
const estNouvelle = (c) => (c.lignes || []).every((l) => !l.imprimeur);

function rendreTableauBord() {
  const act = actives();
  const nouvelles = act.filter(estNouvelle).length;
  const aEncaisser = act.filter((c) => !c.payee);
  const montant = aEncaisser.reduce((s, c) => s + (c.totalConnu || 0), 0);
  const montantAConf = aEncaisser.some((c) => c.aConfirmer);
  const aLivrer = act.filter((c) => !c.livree).length;
  const parImp = {};
  let nonAttribuees = 0;
  for (const c of act) for (const l of c.lignes || []) {
    if (!l.imprimeur) { if (l.statut !== "Fait") nonAttribuees++; continue; }
    if (l.statut === "À faire" || l.statut === "En cours") {
      parImp[l.imprimeur] ??= { lignes: 0, boites: 0 };
      parImp[l.imprimeur].lignes++;
      parImp[l.imprimeur].boites += l.quantite || 0;
    }
  }
  const tuiles = [
    ["Nouvelles commandes", nouvelles, nouvelles ? "alerte" : ""],
    ["À encaisser", `${aEncaisser.length} · ${libelleTotal(montant, montantAConf)}`, ""],
    ["À livrer", aLivrer, ""],
    ["Lignes non attribuées", nonAttribuees, nonAttribuees ? "alerte" : ""],
  ];
  const imps = Object.entries(parImp).map(([n, v]) => `<li><strong>${esc(n)}</strong> : ${v.lignes} ligne${v.lignes > 1 ? "s" : ""} (${v.boites} pièce${v.boites > 1 ? "s" : ""})</li>`).join("");
  $("tableau-bord").innerHTML = tuiles.map(([t, v, cl]) => `<div class="tuile ${cl}"><span>${t}</span><strong>${esc(v)}</strong></div>`).join("") +
    `<div class="tuile large"><span>À imprimer (à faire + en cours)</span>${imps ? `<ul>${imps}</ul>` : "<strong>0</strong>"}</div>`;
}

/* ---------- Liste des commandes ---------- */
function remplirFiltreImprimeurs() {
  const sel = $("f-imprimeur");
  const v = sel.value;
  sel.innerHTML = `<option value="">Tous</option><option value="__aucun">Non attribuée</option>` +
    catalogue.parametres.imprimeurs.map((i) => `<option>${esc(i)}</option>`).join("");
  sel.value = v;
}
["f-nom", "f-statut", "f-imprimeur", "f-livree", "f-payee", "f-archivee"].forEach((id) => $(id).addEventListener("input", () => rendreCommandes(true)));

function filtrer() {
  const nom = $("f-nom").value.trim().toLowerCase();
  const st = $("f-statut").value, imp = $("f-imprimeur").value, liv = $("f-livree").value, pay = $("f-payee").value, arc = $("f-archivee").value;
  return commandes.filter((c) => {
    if (arc === "non" && c.archivee) return false;
    if (arc === "oui" && !c.archivee) return false;
    if (nom && !String(c.client?.nom || "").toLowerCase().includes(nom) && !String(c.numero || "").toLowerCase().includes(nom)) return false;
    if (st === "nouvelle" && !estNouvelle(c)) return false;
    if (st && st !== "nouvelle" && !(c.lignes || []).some((l) => l.statut === st)) return false;
    if (imp === "__aucun" && !(c.lignes || []).some((l) => !l.imprimeur)) return false;
    if (imp && imp !== "__aucun" && !(c.lignes || []).some((l) => l.imprimeur === imp)) return false;
    if (liv && (liv === "oui") !== !!c.livree) return false;
    if (pay && (pay === "oui") !== !!c.payee) return false;
    return true;
  });
}

const prixVariable = (l) => {
  const p = catalogue.produits.find((x) => x.nom === l.produit);
  return l.prixUnitaire === null || (p && typeof p.prix !== "number");
};

function htmlLigne(c, l, i, contexte = "") {
  const imps = catalogue.parametres.imprimeurs;
  return `<li class="ligne-admin statut-${esc(l.statut).replace(/\s/g, "-")}" data-cmd="${esc(c.id)}" data-ligne="${i}">
    <div class="ligne-txt"><strong>${l.quantite} × ${esc(l.produit)}</strong><span>${esc(descLigne(l))}</span>${contexte}</div>
    <div class="segments" role="group" aria-label="Statut">${STATUTS.map((s) => `<button type="button" data-statut="${esc(s)}" class="${l.statut === s ? "on" : ""}">${esc(s)}</button>`).join("")}</div>
    <div class="ligne-reglages">
      <label>Imprimeur <select data-imprimeur>
        <option value="">Non attribuée</option>
        ${imps.concat(l.imprimeur && !imps.includes(l.imprimeur) ? [l.imprimeur] : []).map((n) => `<option ${n === l.imprimeur ? "selected" : ""}>${esc(n)}</option>`).join("")}
      </select></label>
      ${prixVariable(l)
        ? `<label>Prix unitaire <input data-prix type="number" inputmode="decimal" min="0" step="0.5" value="${typeof l.prixUnitaire === "number" ? l.prixUnitaire : ""}" placeholder="à fixer"> €</label>`
        : `<span class="prix-ligne">${euros(l.prixUnitaire)} / pièce</span>`}
    </div>
  </li>`;
}

function htmlCommande(c) {
  const nouvelle = !c.archivee && estNouvelle(c);
  return `<article class="commande carte ${c.archivee ? "archivee" : ""}" data-id="${esc(c.id)}">
    <header class="commande-tete">
      <div><span class="num">${esc(c.numero || c.id)}</span>
        ${nouvelle ? `<span class="badge nouveau">Nouvelle</span>` : ""}
        ${c.source === "saisie manuelle" ? `<span class="badge">Saisie stand</span>` : ""}
        ${c.archivee ? `<span class="badge">Archivée</span>` : ""}</div>
      <span class="date">${esc(dateFr(c.creeLe))}</span>
    </header>
    <p class="client"><strong>${esc(c.client?.nom)}</strong>${c.client?.telephone ? ` · <a href="tel:${esc(c.client.telephone)}">${esc(fmtTel(c.client.telephone))}</a>` : ""}</p>
    ${c.precisions ? `<p class="precisions">« ${esc(c.precisions)} »</p>` : ""}
    <ul class="lignes">${(c.lignes || []).map((l, i) => htmlLigne(c, l, i)).join("")}</ul>
    <p class="total">Total : <strong>${esc(libelleTotal(c.totalConnu || 0, c.aConfirmer))}</strong></p>
    <div class="bascules">
      <button type="button" class="bascule ${c.livree ? "on" : ""}" data-bascule="livree">${c.livree ? "✓ Livrée" : "Non livrée"}</button>
      <button type="button" class="bascule ${c.payee ? "on" : ""}" data-bascule="payee">${c.payee ? "✓ Payée" : "Non payée"}</button>
    </div>
    <label class="champ commentaire">Commentaire interne
      <textarea data-commentaire rows="2" maxlength="500">${esc(c.commentaireInterne || "")}</textarea></label>
    <div class="actions">
      <button type="button" class="btn petit" data-archiver>${c.archivee ? "Désarchiver" : "Archiver"}</button>
      <button type="button" class="btn petit danger" data-supprimer>Supprimer</button>
    </div>
  </article>`;
}

function rendreCommandes(force = false) {
  rendreTableauBord();
  rendreAImprimer();
  const liste = $("liste-commandes");
  if (!force && liste.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    rendreEnAttente = true;
    return;
  }
  rendreEnAttente = false;
  const f = filtrer();
  $("compteur").textContent = `${f.length} commande${f.length > 1 ? "s" : ""} affichée${f.length > 1 ? "s" : ""}`;
  liste.innerHTML = f.length ? f.map(htmlCommande).join("") : `<p class="vide">Aucune commande pour ces filtres.</p>`;
}
document.addEventListener("focusout", () => setTimeout(() => {
  if (rendreEnAttente && !$("liste-commandes").contains(document.activeElement)) rendreCommandes();
}, 50));

// Modifie une ligne dans une transaction (évite d'écraser un changement simultané de l'autre admin).
function modifierLigne(id, i, patch) {
  return action(() => runTransaction(db, async (t) => {
    const ref = doc(db, "commandes", id);
    const s = await t.get(ref);
    if (!s.exists()) throw new Error("commande introuvable");
    const lignes = s.data().lignes.map((l, j) => (j === i ? { ...l, ...patch } : l));
    const { connu, aConfirmer } = totalLignes(lignes);
    t.update(ref, { lignes, totalConnu: connu, aConfirmer });
  }));
}

function gererClicCommandes(e) {
  const li = e.target.closest("[data-ligne]");
  const seg = e.target.closest("[data-statut]");
  if (li && seg) return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { statut: seg.dataset.statut });
  const art = e.target.closest("[data-id]");
  if (!art) return;
  const id = art.dataset.id;
  const c = commandes.find((x) => x.id === id);
  const bas = e.target.closest("[data-bascule]");
  if (bas) return action(() => updateDoc(doc(db, "commandes", id), { [bas.dataset.bascule]: !c[bas.dataset.bascule] }));
  if (e.target.closest("[data-archiver]")) return action(() => updateDoc(doc(db, "commandes", id), { archivee: !c.archivee }), c.archivee ? "Désarchivée" : "Archivée");
  const sup = e.target.closest("[data-supprimer]");
  if (sup) doubleAppui(sup, "Confirmer la suppression", () => action(() => deleteDoc(doc(db, "commandes", id)), "Commande supprimée"));
}
function gererChangementCommandes(e) {
  const li = e.target.closest("[data-ligne]");
  if (li && e.target.matches("[data-imprimeur]")) return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { imprimeur: e.target.value });
  if (li && e.target.matches("[data-prix]")) {
    const v = e.target.value === "" ? null : Math.round(parseFloat(e.target.value.replace(",", ".")) * 100) / 100;
    if (v !== null && !(v >= 0)) return toast("Prix invalide", true);
    return modifierLigne(li.dataset.cmd, Number(li.dataset.ligne), { prixUnitaire: v });
  }
  const art = e.target.closest("[data-id]");
  if (art && e.target.matches("[data-commentaire]")) return action(() => updateDoc(doc(db, "commandes", art.dataset.id), { commentaireInterne: e.target.value.trim() }));
}
for (const id of ["liste-commandes", "a-imprimer"]) {
  $(id).addEventListener("click", gererClicCommandes);
  $(id).addEventListener("change", gererChangementCommandes);
}

/* ---------- Vue « À imprimer » ---------- */
function rendreAImprimer() {
  const groupes = {};
  for (const c of actives()) (c.lignes || []).forEach((l, i) => {
    if (l.statut === "Fait") return;
    const imp = l.imprimeur || "Non attribuée";
    const coul = l.couleurBoite || "—";
    ((groupes[imp] ??= {})[coul] ??= []).push({ c, l, i });
  });
  const ordre = [...catalogue.parametres.imprimeurs, "Non attribuée"];
  const noms = Object.keys(groupes).sort((a, b) => (ordre.indexOf(a) + 1 || 99) - (ordre.indexOf(b) + 1 || 99));
  if (!noms.length) { $("a-imprimer").innerHTML = `<p class="vide carte">Rien à imprimer. 🎯</p>`; return; }
  if ($("a-imprimer").contains(document.activeElement) && document.activeElement.tagName !== "BUTTON") return;
  $("a-imprimer").innerHTML = noms.map((imp) => {
    const couleurs = Object.keys(groupes[imp]).sort((a, b) => a.localeCompare(b, "fr"));
    const total = couleurs.reduce((s, k) => s + groupes[imp][k].reduce((t, x) => t + x.l.quantite, 0), 0);
    return `<div class="carte groupe-imp"><h2>${esc(imp)} <span class="facultatif">· ${total} pièce${total > 1 ? "s" : ""}</span></h2>
      ${couleurs.map((coul) => `<h3 class="couleur-titre">${esc(coul)}</h3>
        <ul class="lignes">${groupes[imp][coul].map(({ c, l, i }) => htmlLigne(c, l, i, `<span class="ref">Cde ${esc(c.numero)} · ${esc(c.client?.nom)}</span>`)).join("")}</ul>`).join("")}
    </div>`;
  }).join("");
}

/* ---------- Export CSV ---------- */
$("export-csv").onclick = () => {
  const ent = ["Numéro", "Date", "Nom", "Téléphone", "Source", "Produit", "Calibre", "Quantité", "Couleur boîte", "Couleur écriture & insert", "Marquage", "Texte couvercle", "Prix unitaire", "Statut", "Imprimeur", "Livrée", "Payée", "Archivée", "Total connu", "À confirmer", "Précisions", "Commentaire interne"];
  const cell = (v) => { const s = String(v ?? ""); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const ouiNon = (b) => (b ? "oui" : "non");
  const rows = [ent];
  for (const c of commandes) for (const l of c.lignes || []) rows.push([
    c.numero, dateFr(c.creeLe), c.client?.nom, fmtTel(c.client?.telephone), c.source, l.produit, l.calibre, l.quantite, l.couleurBoite, l.couleurCouvercle,
    l.couvercle, l.texteCouvercle, typeof l.prixUnitaire === "number" ? String(l.prixUnitaire).replace(".", ",") : "", l.statut, l.imprimeur,
    ouiNon(c.livree), ouiNon(c.payee), ouiNon(c.archivee), String(c.totalConnu ?? "").replace(".", ","), ouiNon(c.aConfirmer), c.precisions, c.commentaireInterne,
  ]);
  const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `commandes-boites-apt-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

/* ---------- Saisie manuelle ---------- */
let saisieLignes = [];
let saisieConf = null;
function preparerSaisie() {
  if (saisieConf) return;
  saisieConf = creerConfigurateur($("saisie-config"), catalogue, {
    onAjout(l, index) {
      if (index === null || index === undefined) saisieLignes.push(l); else saisieLignes[index] = l;
      rendreSaisie();
    },
  });
  $("saisie-config").querySelector('[data-role="ajouter"]').textContent = "Ajouter la ligne";
  rendreSaisie();
}
function rendreSaisie() {
  rendrePanier($("saisie-panier"), saisieLignes, {
    onModifier: (i) => saisieConf.ouvrir(saisieLignes[i]._produitId, saisieLignes[i], i),
    onSupprimer: (i) => { saisieLignes.splice(i, 1); rendreSaisie(); },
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
  if (f.telephone.value.trim()) { tel = normTel(f.telephone.value); if (!tel) return montrer("Téléphone invalide."); }
  const lignes = lignesPourEnvoi(saisieLignes);
  const { connu, aConfirmer } = totalLignes(lignes);
  const numero = genNumero();
  await action(async () => {
    await setDoc(doc(db, "commandes", numero), {
      numero, creeLe: serverTimestamp(), client: { nom, telephone: tel }, lignes, precisions: f.precisions.value.trim(),
      totalConnu: connu, aConfirmer, livree: false, payee: false, archivee: false,
      commentaireInterne: f.commentaire.value.trim(), source: "saisie manuelle",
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
        <div class="fiche-visuel visuel">${visuelProduit(p)}</div>
        <div class="fiche-champs">
          <label class="champ">Nom<input data-champ="nom" value="${esc(p.nom)}" maxlength="60"></label>
          <label class="champ">Description<input data-champ="description" value="${esc(p.description || "")}" maxlength="160"></label>
          <div class="duo">
            <label class="champ">Prix (€)<input data-champ="prix" type="number" step="0.5" min="0" value="${typeof p.prix === "number" ? p.prix : ""}" placeholder="variable"></label>
            <label class="champ">Libellé du prix<input data-champ="libellePrix" value="${esc(p.libellePrix || "")}" maxlength="30"></label>
          </div>
          <fieldset class="champ familles"><legend>Calibres proposés</legend>
            ${Object.entries(FAMILLES).map(([k, lib]) => `<label class="case"><input type="checkbox" data-famille="${k}" ${famillesDe(p).includes(k) ? "checked" : ""}> ${esc(lib)}</label>`).join("")}
          </fieldset>
          <label class="case"><input type="checkbox" data-champ="avecCouvercle" ${p.avecCouvercle !== false ? "checked" : ""}> Couleurs et personnalisation du couvercle</label>
          <label class="case"><input type="checkbox" data-champ="actif" ${p.actif !== false ? "checked" : ""}> Proposé à la commande</label>
          <label class="champ">Ordre d'affichage<input data-champ="ordre" type="number" value="${p.ordre ?? ""}"></label>
          <div class="photos-admin">
            ${photosDe(p).map((u, i) => `<span class="vignette"><img src="${esc(u)}" alt=""><button type="button" class="btn petit danger" data-retirer-photo="${i}" aria-label="Retirer la photo ${i + 1}">✕</button></span>`).join("")}
            ${photosDe(p).length < 5 ? `<label class="btn petit">📷 Ajouter une photo<input type="file" accept="image/*" data-photo hidden></label>` : ""}
          </div>
        </div>
      </div>`).join("");
  }
  const zoneC = $("admin-calibres");
  if (!zoneC.contains(document.activeElement)) {
    zoneC.innerHTML = `<div class="calibres-tete"><span>Nom</span><span>Famille</span><span>Capacité</span><span>Ordre</span><span>Actif</span></div>` +
      catalogue.calibres.map((c) => `
      <div class="calibre ${c.actif === false ? "inactif" : ""}" data-calibre="${esc(c.id)}">
        <input data-champ="nom" value="${esc(c.nom)}" maxlength="40" aria-label="Nom">
        <select data-champ="categoriePrix" aria-label="Famille">${Object.entries({ petit: "Poing/.22", gros: "Carabine", chasse: "Chasse" }).map(([k, l]) => `<option value="${k}" ${c.categoriePrix === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <input data-champ="capacite" type="number" min="1" value="${c.capacite ?? ""}" placeholder="?" aria-label="Capacité">
        <input data-champ="ordre" type="number" value="${c.ordre ?? ""}" aria-label="Ordre">
        <input data-champ="actif" type="checkbox" ${c.actif !== false ? "checked" : ""} aria-label="Actif">
      </div>`).join("");
  }
}

$("admin-produits").addEventListener("change", async (e) => {
  const fiche = e.target.closest("[data-produit]");
  if (!fiche) return;
  const id = fiche.dataset.produit;
  if (e.target.matches("[data-photo]")) {
    const fichier = e.target.files[0];
    if (!fichier) return;
    toast("Préparation de la photo…");
    const p = catalogue.produits.find((x) => x.id === id);
    return action(async () => updateDoc(doc(db, "produits", id), { photos: [...photosDe(p), await reduireImage(fichier)].slice(0, 5), photo: "" }), "Photo ajoutée");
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
  const b = e.target.closest("[data-retirer-photo]");
  if (!b) return;
  const id = b.closest("[data-produit]").dataset.produit;
  const p = catalogue.produits.find((x) => x.id === id);
  const i = Number(b.dataset.retirerPhoto);
  doubleAppui(b, "Retirer ?", () => action(() => updateDoc(doc(db, "produits", id), { photos: photosDe(p).filter((_, j) => j !== i), photo: "" }), "Photo retirée"));
});
$("admin-calibres").addEventListener("change", (e) => {
  const ligne = e.target.closest("[data-calibre]");
  if (!ligne) return;
  const champ = e.target.dataset.champ;
  let v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  if (champ === "capacite") v = v === "" ? null : Number(v);
  if (champ === "ordre") v = Number(v) || 0;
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
    await setDoc(doc(db, "calibres", slug(nom)), { nom, categoriePrix: f.categoriePrix.value, capacite: f.capacite.value ? Number(f.capacite.value) : null, actif: true, ordre });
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

// Photo : redimensionnée dans le navigateur (800 px max) et compressée sous 150 Ko, stockée dans Firestore.
async function reduireImage(fichier) {
  const url = URL.createObjectURL(fichier);
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
  URL.revokeObjectURL(url);
  let cote = 800;
  for (let essai = 0; essai < 6; essai++) {
    const r = Math.min(1, cote / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * r);
    cv.height = Math.round(img.height * r);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    for (const q of [0.82, 0.72, 0.62, 0.52]) {
      const data = cv.toDataURL("image/jpeg", q);
      if (data.length * 0.75 < 150 * 1024) return data;
    }
    cote = Math.round(cote * 0.8);
  }
  throw new Error("photo trop lourde");
}

/* ---------- Réglages ---------- */
function rendreReglages() {
  const f = $("reglages");
  if (f.contains(document.activeElement)) return;
  const p = catalogue.parametres;
  f.elements.commandesOuvertes.checked = p.commandesOuvertes !== false;
  f.elements.messageAccueil.value = p.messageAccueil || "";
  f.elements.couleurs.value = (p.couleurs || []).join("\n");
  f.elements.imprimeurs.value = (p.imprimeurs || []).join("\n");
}
$("reglages").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const liste = (t) => [...new Set(t.split("\n").map((x) => x.trim()).filter(Boolean))];
  action(() => setDoc(doc(db, "parametres", "general"), {
    commandesOuvertes: f.commandesOuvertes.checked,
    messageAccueil: f.messageAccueil.value.trim(),
    couleurs: liste(f.couleurs.value),
    imprimeurs: liste(f.imprimeurs.value),
  }, { merge: true }), "Réglages enregistrés");
});
