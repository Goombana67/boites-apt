// Page de commande publique.
import { db, doc, setDoc, serverTimestamp } from "./firebase.js";
import { esc, chargerCatalogue, visuelProduit, normTel, genNumero, totalLignes, libelleTotal, LIMITES } from "./commun.js";
import { creerConfigurateur, rendrePanier, lignesPourEnvoi, descLigne } from "./panier.js";

const $ = (id) => document.getElementById(id);
const CLE = "boites-apt-panier";
let lignes = [];
try { lignes = JSON.parse(sessionStorage.getItem(CLE) || "[]"); } catch { lignes = []; }
const sauver = () => { try { sessionStorage.setItem(CLE, JSON.stringify(lignes)); } catch { /* stockage indisponible */ } };

let catalogue, conf;

async function demarrer() {
  try {
    catalogue = await chargerCatalogue();
  } catch (e) {
    console.error(e);
    $("chargement").textContent = "Impossible de charger le catalogue. Vérifie ta connexion et recharge la page.";
    return;
  }
  $("chargement").hidden = true;
  const p = catalogue.parametres;
  if (p.messageAccueil) { $("message-accueil").textContent = p.messageAccueil; $("message-accueil").hidden = false; }
  if (p.commandesOuvertes === false) { $("ferme").hidden = false; return; }
  $("ouvert").hidden = false;

  const actifs = catalogue.produits.filter((x) => x.actif !== false);
  $("catalogue").innerHTML = actifs.map((x) => `
    <button type="button" class="produit" data-produit="${esc(x.id)}">
      <span class="visuel">${visuelProduit(x)}</span>
      <span class="produit-nom">${esc(x.nom)}</span>
      <span class="produit-prix">${esc(x.libellePrix || "")}</span>
      ${x.description ? `<span class="produit-desc">${esc(x.description)}</span>` : ""}
    </button>`).join("");
  // Galeries de photos : le point actif suit le défilement.
  document.querySelectorAll(".galerie").forEach((g) => {
    const points = g.nextElementSibling?.children || [];
    const maj = () => { const i = Math.round(g.scrollLeft / g.clientWidth); [...points].forEach((p, j) => p.classList.toggle("on", i === j)); };
    g.addEventListener("scroll", maj, { passive: true });
    maj();
  });
  $("catalogue").addEventListener("click", (e) => {
    const b = e.target.closest("[data-produit]");
    if (!b) return;
    conf.ouvrir(b.dataset.produit);
    marquerChoix(b.dataset.produit);
    $("bloc-config").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  conf = creerConfigurateur($("config"), catalogue, {
    onAjout(ligne, index) {
      if (index === null || index === undefined) {
        if (lignes.length >= LIMITES.lignes) return alerteCoord(`${LIMITES.lignes} lignes maximum par commande.`);
        lignes.push(ligne);
      } else lignes[index] = ligne;
      sauver();
      majPanier();
      $("panier").scrollIntoView({ behavior: "smooth", block: "center" });
    },
  });
  $("config").addEventListener("change", (e) => { if (e.target.name === "produit") marquerChoix(e.target.value); });
  marquerChoix($("config").elements.produit.value);
  majPanier();
}

function marquerChoix(id) {
  document.querySelectorAll("[data-produit]").forEach((b) => b.classList.toggle("choisi", b.dataset.produit === id));
}

function majPanier() {
  rendrePanier($("panier"), lignes, {
    onModifier(i) {
      conf.ouvrir(lignes[i]._produitId || catalogue.produits.find((p) => p.nom === lignes[i].produit)?.id, lignes[i], i);
      marquerChoix($("config").elements.produit.value);
      $("bloc-config").scrollIntoView({ behavior: "smooth", block: "start" });
    },
    onSupprimer(i) { lignes.splice(i, 1); sauver(); majPanier(); },
  });
}

function alerteCoord(msg) {
  const e = document.querySelector("#coordonnees .erreur");
  e.textContent = msg || "";
  e.hidden = !msg;
}

$("coordonnees").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const bouton = $("envoyer");
  alerteCoord("");
  if (!lignes.length) return alerteCoord("Ajoute au moins une ligne au panier.");
  const nom = f.nom.value.trim().replace(/\s+/g, " ");
  const tel = normTel(f.telephone.value);
  const precisions = f.precisions.value.trim();
  if (nom.length < 2) return alerteCoord("Indique ton nom et prénom.");
  if (!tel) return alerteCoord("Numéro de téléphone invalide (exemple : 06 12 34 56 78).");
  if (lignes.some((l) => l._produitId === "sur-mesure") && !precisions) return alerteCoord("Pour la boîte sur mesure, décris l'objet et ses dimensions dans « Précisions ».");

  bouton.disabled = true;
  bouton.textContent = "Envoi en cours…";

  const envoi = lignesPourEnvoi(lignes);
  const { connu, aConfirmer } = totalLignes(envoi);
  const donnees = (numero) => ({
    numero,
    creeLe: serverTimestamp(),
    client: { nom, telephone: tel },
    lignes: envoi,
    precisions,
    totalConnu: connu,
    aConfirmer,
    livree: false,
    payee: false,
    archivee: false,
    commentaireInterne: "",
    source: "site",
  });

  // Champ piège rempli : un robot. On fait comme si tout allait bien, sans rien enregistrer.
  if (f.site_web.value) return afficherConfirmation(genNumero(), envoi, connu, aConfirmer);

  for (let essai = 0; essai < 4; essai++) {
    const numero = genNumero();
    try {
      await setDoc(doc(db, "commandes", numero), donnees(numero));
      lignes = [];
      sauver();
      return afficherConfirmation(numero, envoi, connu, aConfirmer);
    } catch (err) {
      console.error(err);
      // Un refus peut venir d'un numéro déjà pris : on réessaie avec un autre.
    }
  }
  bouton.disabled = false;
  bouton.textContent = "Valider ma commande";
  alerteCoord("La commande n'a pas pu être enregistrée. Vérifie ta connexion et réessaie ; sinon, parles-en au stand.");
});

function afficherConfirmation(numero, envoi, connu, aConfirmer) {
  $("ouvert").hidden = true;
  const c = $("confirmation");
  c.hidden = false;
  c.innerHTML = `
    <h2>Commande enregistrée, merci !</h2>
    <p>Ton numéro de commande :</p>
    <p class="numero">${esc(numero)}</p>
    <p><strong>Montre ce numéro au stand</strong> (fais une capture d'écran). Retrait et paiement en main propre.</p>
    <ul class="lignes recap">${envoi.map((l) => `<li class="ligne"><div class="ligne-txt"><strong>${l.quantite} × ${esc(l.produit)}</strong><span>${esc(descLigne(l))}</span></div></li>`).join("")}</ul>
    <p class="total">Total : <strong>${esc(libelleTotal(connu, aConfirmer))}</strong></p>
    <button type="button" class="btn" id="nouvelle">Passer une autre commande</button>`;
  $("nouvelle").onclick = () => location.reload();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

demarrer();
