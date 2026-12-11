// Page de commande publique.
import { FS_LECTURE, lireDocument } from "./firestore-rest.js?v=40";
import { ntfy } from "./config.js?v=40";
import { activerImages, srcPhoto } from "./images.js?v=40";
import { brancherFirestore, esc, chargerCatalogue, visuelProduit, photosDe, normTel, genNumero, totalLignes, libelleTotal, LIMITES, contenance, FAMILLES, chargerVitrine, vitrineParDefaut, estSurMesure, OBJET_LIGNE, famillesDe, calibresEnVente, estBoite, TAILLES, formeDuProduit, optionsContenance, calibreSeul, groupesCalibres, prixBoite, fourchettePrix, euros } from "./commun.js?v=40";
import { creerConfigurateur, rendrePanier, lignesPourEnvoi, detailLigne, pastillesLigne } from "./panier.js?v=40";
import { ETAPES } from "./suivi.js?v=40";

const $ = (id) => document.getElementById(id);
// Fichiers du site gardés sur le téléphone (voir sw.js) : ouverture rapide, même avec peu de réseau.
if ("serviceWorker" in navigator && location.hostname.endsWith("github.io")) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e)));
}
// Lectures sans SDK (affichage immédiat) ; le SDK Firebase n'est téléchargé que pour envoyer une commande,
// et commence à se charger en arrière-plan dès que le visiteur compose sa boîte.
brancherFirestore(FS_LECTURE);
activerImages(async (id) => (await lireDocument(`images/${id}`))?.photo ?? null);
let sdk = null;
const chargerSdk = () => (sdk ??= import("./firebase-lite.js?v=40").catch((e) => { sdk = null; throw e; }));
const precharger = () => { chargerSdk().catch(() => { /* réessayé à l'envoi */ }); };
const CLE = "boites-apt-panier";
let lignes = [];
try { lignes = JSON.parse(sessionStorage.getItem(CLE) || "[]"); } catch { lignes = []; }
const sauver = () => { try { sessionStorage.setItem(CLE, JSON.stringify(lignes)); } catch { /* stockage indisponible */ } };

let catalogue, conf;

async function demarrer() {
  // Le bandeau de photos est demandé en même temps que le catalogue (et non après).
  const vitrineDemandee = chargerVitrine(null);
  try {
    catalogue = await chargerCatalogue();
  } catch (e) {
    console.error(e);
    $("chargement").textContent = "Le catalogue ne s'est pas chargé. Vérifie ta connexion et recharge la page.";
    return;
  }
  $("chargement").hidden = true;
  const p = catalogue.parametres;
  if (p.messageAccueil) { $("message-accueil").textContent = p.messageAccueil; $("message-accueil").hidden = false; }
  if (p.commandesOuvertes === false) { $("ferme").hidden = false; return; }
  $("ouvert").hidden = false;
  // Le SDK d'envoi se télécharge dès que le visiteur commence à composer (bien avant qu'il ait fini de remplir).
  if (lignes.length) precharger();
  $("ouvert").addEventListener("pointerdown", precharger, { once: true, passive: true });
  $("ouvert").addEventListener("focusin", precharger, { once: true });

  const actifs = catalogue.produits.filter((x) => x.actif !== false);
  // Vitrine : les photos de boîtes déjà imprimées, en tête de page.
  vitrineDemandee.then((v) => v || vitrineParDefaut(catalogue.produits)).then(afficherVitrine);
  // Contenance de chaque taille, tous calibres confondus (ex. « 10 à 32 cartouches selon le calibre »).
  const fourchette = (x) => {
    // Nombres de cartouches seulement (pas les prix ni les notes entre parenthèses).
    const n = calibresEnVente(x, catalogue.calibres).flatMap((c) => optionsContenance(contenance(c, x.id)).map((o) => Number(o.n)).filter((v) => v > 0));
    if (!n.length) return "";
    const a = Math.min(...n), b = Math.max(...n);
    return a === b ? `${a} cartouches` : `${a} à ${b} cartouches`;
  };
  $("catalogue").innerHTML = actifs.map((x) => {
    const photos = photosDe(x);
    return `<li class="taille" data-produit="${esc(x.id)}">
      <button type="button" class="taille-tete" aria-expanded="false" aria-controls="corps-${esc(x.id)}">
        <span class="taille-vignette">${visuelProduit({ ...x, photos: photos.slice(0, 1) })}</span>
        <span class="taille-texte">${nomTaille(x.nom)}${x.description ? `<span class="taille-desc">${esc(x.description)}</span>` : ""}${fourchette(x) ? `<span class="taille-contenance">${esc(fourchette(x))}</span>` : ""}</span>
        <span class="taille-prix">${esc(fourchettePrix(x, catalogue.calibres))}<span class="taille-ouvrir" aria-hidden="true"></span></span>
      </button>
      <div class="taille-corps" id="corps-${esc(x.id)}" hidden>
        ${photos.length ? `<div class="exemples">${photos.map((u, i) => `<button type="button" class="exemple" data-i="${i}" aria-label="Agrandir l'exemple ${i + 1}"><img ${srcPhoto(u, true)} alt="${esc(x.nom)}, exemple ${i + 1}" loading="lazy"></button>`).join("")}</div>
        <p class="exemples-note">${photos.length > 1 ? "Exemples déjà imprimés" : "Exemple déjà imprimé"}, touche pour agrandir.</p>` : ""}
      </div>
    </li>`;
  }).join("");

  preparerParCalibre(actifs);

  conf = creerConfigurateur($("config"), catalogue, {
    mode: "fixe",
    // Changement de taille depuis la contenance : on ouvre l'autre boîte dans la liste, avec les mêmes choix.
    onChangerTaille(id, ligne, index) { ouvrirTaille(id, ligne, index, false); },
    onAjout(ligne, index) {
      if (index === null || index === undefined) {
        if (lignes.length >= LIMITES.lignes) return alerteCoord(`${LIMITES.lignes} lignes maximum par commande : précise le reste dans « Précisions ».`);
        lignes.push(ligne);
      } else lignes[index] = ligne;
      sauver();
      majPanier();
      fermerTout();
      $("bloc-panier").scrollIntoView({ behavior: "smooth", block: "start" });
      const dernier = $("panier").querySelectorAll(".ligne")[index ?? lignes.length - 1];
      dernier?.classList.add("vient-ajouter");
    },
  });
  $("config").hidden = true;

  $("catalogue").addEventListener("click", (e) => {
    const ex = e.target.closest(".exemple");
    if (ex) {
      const x = catalogue.produits.find((p) => p.id === ex.closest(".taille").dataset.produit);
      return agrandir(photosDe(x).map((u, i) => ({ u, alt: `${x.nom}, exemple ${i + 1}` })), Number(ex.dataset.i));
    }
    const tete = e.target.closest(".taille-tete");
    if (!tete) return;
    const li = tete.closest(".taille");
    if (tete.getAttribute("aria-expanded") === "true") return fermerTout();
    ouvrirTaille(li.dataset.produit);
  });
  $("barre-aller").onclick = () => $("bloc-panier").scrollIntoView({ behavior: "smooth", block: "start" });
  $("ajouter-autre").onclick = () => $("t-boites").scrollIntoView({ behavior: "smooth", block: "start" });
  new IntersectionObserver((ent) => { visibles = ent[0].isIntersecting; majBarre(); }, { threshold: 0.05 }).observe($("bloc-panier"));
  majPanier();
}

// Nom d'une taille sur sa carte : « Boîte normale – petit calibre » → nom + précision en dessous, plus lisible sur téléphone.
function nomTaille(nom) {
  const m = String(nom).match(/^(.*?)\s[–-]\s(.+)$/);
  return m ? `<span class="taille-nom">${esc(m[1])} <span class="taille-qualif">${esc(m[2])}</span></span>` : `<span class="taille-nom">${esc(nom)}</span>`;
}

// « Compose ta boîte » : le client choisit son calibre, voit les tailles qui le prennent avec leur contenance,
// et un appui ouvre la bonne boîte avec le calibre déjà choisi.
function preparerParCalibre(actifs) {
  // Seules les vraies boîtes (pas le drapeau ni le sur-mesure), comme pour les contenances.
  // Une taille n'est proposée dans un calibre que si un modèle existe (contenance connue) ; sinon : sur mesure.
  const enVente = (p) => calibresEnVente(p, catalogue.calibres);
  const boites = actifs.filter((p) => estBoite(p.id) && enVente(p).length);
  const proposes = catalogue.calibres.filter((c) => c.actif !== false && boites.some((p) => enVente(p).some((x) => x.id === c.id)));
  if (!proposes.length) return;
  const mesure = actifs.find((p) => estSurMesure(p.id));
  // Tuile « Sur mesure » : pour un autre nombre de cartouches, que le client devra indiquer.
  const tuileMesure = () => mesure ? `<button type="button" class="pc-mesure" data-produit="${esc(mesure.id)}">
      <span class="pc-plus" aria-hidden="true">+</span>
      <span class="pc-mesure-txt"><b>Sur mesure</b><span>autre nombre de cartouches</span></span>
      <span class="pc-prix">${esc(mesure.libellePrix || "Sur devis")}</span>
    </button>` : "";
  $("pc-calibre").innerHTML = `<option value="">Choisis ton calibre…</option>` + groupesCalibres(proposes).map(([, lib, liste]) =>
    `<optgroup label="${esc(lib)}">${liste.map((c) => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join("")}</optgroup>`).join("") + `<option value="__autre">Mon calibre n'est pas dans la liste</option>`;
  $("par-calibre").hidden = false;
  $("ou-taille").hidden = false;

  $("pc-calibre").addEventListener("change", () => {
    const zone = $("pc-tailles");
    const v = $("pc-calibre").value;
    if (!v) { zone.innerHTML = ""; return; }
    if (v === "__autre") {
      zone.innerHTML = `<p class="pc-note">Pas de souci : choisis une taille ci-dessous, puis « Autre calibre » et écris le tien. On te confirme la contenance au stand.</p>${tuileMesure()}`;
      return;
    }
    const cal = catalogue.calibres.find((c) => c.id === v);
    const options = boites.filter((p) => enVente(p).some((c) => c.id === cal.id));
    // Tailles vendues ailleurs mais sans modèle pour ce calibre : on le dit, et on renvoie vers le sur-mesure.
    const tailles = new Set(options.map((p) => formeDuProduit(p.id)));
    // Les formats suivent la taille du modèle Layer51 (barème v7) : toute taille absente pour ce calibre est signalée.
    const manquent = TAILLES.filter(([k]) => !tailles.has(k) && boites.some((p) => formeDuProduit(p.id) === k)).map(([, l]) => l);
    const nomCal = esc(cal.nom.split(" / ")[0]);
    const noteMesure = manquent.length && mesure
      ? `<p class="pc-note pc-manque">${manquent.length > 1 ? `${manquent.slice(0, -1).join(", ")} et ${manquent.at(-1)}` : manquent[0]} : pas de modèle tout prêt en ${nomCal}, mais c'est faisable <strong>sur mesure</strong>. Touche « Sur mesure » et indique ton nombre de cartouches.</p>` : "";
    // Une ligne par taille, un bouton par modèle ou insert (nombre de cartouches) : le choix est gardé dans la boîte.
    zone.innerHTML = `<p class="pc-note">Combien de cartouches veux-tu ranger ? Touche ton nombre.</p>
      <div class="pc-lignes">${options.map((p) => {
        const opts = optionsContenance(contenance(cal, p.id));
        // Prix par nombre de cartouches : en tête de ligne s'il est le même partout, sinon sur chaque bouton.
        const pxs = opts.map((o) => prixBoite(p, cal, o));
        const nums = pxs.filter((x) => typeof x === "number");
        const unique = new Set(pxs.map(String)).size === 1;
        const tete = !nums.length ? (p.libellePrix || "") : unique ? euros(nums[0]) : `${Math.min(...nums)} à ${euros(Math.max(...nums))}`;
        return `<div class="pc-ligne">
          <p class="pc-tete"><span class="pc-nom">${esc(p.nom.replace(/\s[–-]\s.*$/, ""))}</span><span class="pc-prix">${esc(tete)}</span></p>
          <div class="pc-nbs">${opts.map((o, k) => `<button type="button" class="pc-nbb" data-produit="${esc(p.id)}" data-choix="${opts.length > 1 ? esc(o.libelle) : ""}" aria-label="${esc(p.nom)}, ${esc(o.libelle)}${typeof pxs[k] === "number" ? `, ${esc(euros(pxs[k]))}` : ""}">
            <b>${esc(o.n)}</b><i>${o.note ? `version ${esc(o.note)}` : "cartouches"}</i>${!unique && typeof pxs[k] === "number" ? `<em>${esc(euros(pxs[k]))}</em>` : ""}</button>`).join("")}</div>
        </div>`;
      }).join("")}</div>${tuileMesure()}${noteMesure}`;
  });
  $("pc-tailles").addEventListener("click", (e) => {
    const b = e.target.closest("[data-produit]");
    if (!b) return;
    const cal = catalogue.calibres.find((c) => c.id === $("pc-calibre").value);
    const choix = b.dataset.choix || "";
    ouvrirTaille(b.dataset.produit, { calibre: cal ? (choix ? `${cal.nom} · ${choix}` : cal.nom) : "", quantite: 1 });
  });
}

// Bandeau : 4 photos au plus sont chargées ; s'il y en a davantage, la 4e affiche « +N » et ouvre la galerie,
// qui ne charge les autres miniatures qu'à son ouverture. Toucher une photo l'agrandit (photo complète).
const VITRINE_MAX = 4;
function afficherVitrine(vitrine) {
  const photos = vitrine.map((v, i) => ({ u: v.photo, alt: v.legende || `Boîte imprimée ${i + 1}` }));
  const reste = photos.length - VITRINE_MAX + 1;
  const visibles = photos.length > VITRINE_MAX ? photos.slice(0, VITRINE_MAX) : photos;
  $("vitrine").innerHTML = visibles.map((p, i) => {
    const plus = photos.length > VITRINE_MAX && i === VITRINE_MAX - 1;
    return `<button type="button" class="vitrine-photo${plus ? " vitrine-plus" : ""}" data-i="${i}"
      aria-label="${plus ? `Voir toutes les photos (${photos.length})` : `Agrandir : ${esc(p.alt)}`}">
      <img ${srcPhoto(p.u, "micro")} alt="">${plus ? `<span class="vitrine-plus-texte" aria-hidden="true"><b>+${reste}</b>photos</span>` : ""}</button>`;
  }).join("");
  $("vitrine").hidden = !photos.length;
  $("vitrine").onclick = (e) => {
    const b = e.target.closest(".vitrine-photo");
    if (!b) return;
    if (b.classList.contains("vitrine-plus")) return ouvrirGalerie(photos);
    agrandir(photos, Number(b.dataset.i));
  };
}

function ouvrirGalerie(photos) {
  const d = document.createElement("dialog");
  d.className = "galerie-client";
  d.setAttribute("aria-label", "Nos boîtes imprimées");
  d.innerHTML = `<div class="galerie-client-tete">
      <div><h2>Nos boîtes imprimées</h2><p>${photos.length} photos · touche une photo pour l'agrandir</p></div>
      <button type="button" class="galerie-client-fermer" aria-label="Fermer la galerie">✕</button>
    </div>
    <div class="galerie-client-grille" tabindex="-1" autofocus>${photos.map((p, i) => `<button type="button" data-i="${i}" aria-label="Agrandir : ${esc(p.alt)}"><img ${srcPhoto(p.u, true)} alt=""></button>`).join("")}</div>`;
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => {
    if (e.target === d || e.target.closest(".galerie-client-fermer")) return d.close();
    const b = e.target.closest("[data-i]");
    if (b) agrandir(photos, Number(b.dataset.i));
  });
  d.showModal();
}

// Visionneuse : les photos d'exemple en grand (photo complète, les vignettes ne montrent que la miniature),
// à faire glisser ; fermer par le bouton ou en touchant le fond.
function agrandir(imgs, depart) {
  const d = document.createElement("dialog");
  d.className = "visionneuse";
  d.innerHTML = `<div class="visionneuse-defile">${imgs.map((im) => `<img ${srcPhoto(im.u)} alt="${esc(im.alt)}">`).join("")}</div>
    <p class="visionneuse-pied"><span class="visionneuse-num"></span><button type="button" class="btn visionneuse-fermer">Fermer ✕</button></p>`;
  document.body.append(d);
  const defile = d.querySelector(".visionneuse-defile"), num = d.querySelector(".visionneuse-num");
  const majNum = () => { num.textContent = imgs.length > 1 ? `${Math.round(defile.scrollLeft / defile.clientWidth) + 1} / ${imgs.length}` : ""; };
  defile.addEventListener("scroll", majNum, { passive: true });
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest(".visionneuse-fermer")) d.close(); });
  d.showModal();
  defile.scrollLeft = depart * defile.clientWidth;
  majNum();
}

function fermerTout() {
  document.querySelectorAll(".taille").forEach((li) => {
    li.classList.remove("ouverte");
    li.querySelector(".taille-tete").setAttribute("aria-expanded", "false");
    li.querySelector(".taille-corps").hidden = true;
  });
  $("config").hidden = true;
}

function ouvrirTaille(id, ligne = null, index = null, defiler = true) {
  fermerTout();
  const li = document.querySelector(`.taille[data-produit="${CSS.escape(id)}"]`);
  if (!li) return;
  li.classList.add("ouverte");
  li.querySelector(".taille-tete").setAttribute("aria-expanded", "true");
  const corps = li.querySelector(".taille-corps");
  corps.hidden = false;
  corps.appendChild($("config"));
  $("config").hidden = false;
  conf.ouvrir(id, ligne, index);
  // Après fermeture de l'ancienne boîte, on place la nouvelle en haut de l'écran (en-tête et aperçu visibles).
  li.scrollIntoView({ behavior: defiler ? "smooth" : "instant", block: "start" });
}

let visibles = false;
function majBarre() {
  const n = lignes.reduce((s, l) => s + l.quantite, 0);
  const { connu, aConfirmer } = totalLignes(lignes);
  $("barre-resume").innerHTML = `<b>${n} article${n > 1 ? "s" : ""}</b> · ${esc(libelleTotal(connu, aConfirmer))}`;
  $("barre-panier").hidden = !lignes.length || visibles;
}

function majPanier() {
  rendrePanier($("panier"), lignes, {
    onModifier(i) {
      const id = lignes[i]._produitId || catalogue.produits.find((p) => p.nom === lignes[i].produit)?.id;
      ouvrirTaille(id, lignes[i], i);
    },
    onSupprimer(i) { lignes.splice(i, 1); sauver(); majPanier(); },
  });
  // Coordonnées demandées seulement une fois le panier commencé : la page reste courte au début.
  $("ajouter-autre").hidden = !lignes.length || lignes.length >= LIMITES.lignes;
  $("coord-attente").hidden = !!lignes.length;
  $("coordonnees").hidden = !lignes.length;
  majBarre();
}

function alerteCoord(msg) {
  const e = document.querySelector("#coordonnees .erreur");
  e.textContent = msg || "";
  e.hidden = !msg;
  if (msg) e.scrollIntoView({ behavior: "smooth", block: "center" });
}

$("coordonnees").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const bouton = $("envoyer");
  alerteCoord("");
  if (!lignes.length) {
    if ($("pc-calibre").value) {
      alerteCoord("Ton panier est vide : sous ton calibre, touche la taille de boîte qui te va, puis « Ajouter au panier ».");
      return $("par-calibre").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return alerteCoord("Ton panier est vide : choisis au moins une boîte.");
  }
  // Garde-fou : aucune boîte sans taille, sans calibre ou (sur mesure) sans nombre de cartouches.
  const incomplete = lignes.findIndex((l) => {
    const p = catalogue.produits.find((x) => x.id === l._produitId) || catalogue.produits.find((x) => x.nom === l.produit);
    if (!p || p.actif === false) return true;
    if (estSurMesure(p.id)) return !(l.calibre === OBJET_LIGNE || / · \d+ cartouches$/.test(l.calibre || ""));
    if (famillesDe(p).length > 0 && !l.calibre) return true;
    const calObj = catalogue.calibres.find((c) => c.nom === calibreSeul(l.calibre));
    return estBoite(p.id) && calObj && optionsContenance(contenance(calObj, p.id)).length > 1 && !l.calibre.includes(" · ");
  });
  if (incomplete >= 0) return alerteCoord(`La boîte n° ${incomplete + 1} de ton panier est incomplète : touche « Modifier » pour choisir la taille, le calibre et le nombre de cartouches, ou « Retirer ».`);
  const nom = f.nom.value.trim().replace(/\s+/g, " ");
  const tel = normTel(f.telephone.value);
  const precisions = f.precisions.value.trim();
  const email = f.email.value.trim().toLowerCase();
  if (nom.length < 2) return alerteCoord("Indique ton nom et ton prénom.");
  if (!tel) return alerteCoord("Ce numéro de téléphone n'est pas valide. Exemple : 06 12 34 56 78.");
  if (email && (email.length > 100 || !EMAIL.test(email))) return alerteCoord("Cette adresse e-mail n'est pas valide. Tu peux aussi laisser le champ vide : il n'est pas obligatoire.");
  if (lignes.some((l) => l.calibre === OBJET_LIGNE) && !precisions) return alerteCoord("Pour la boîte sur mesure, décris l'objet à ranger et ses dimensions dans « Précisions ».");

  bouton.disabled = true;
  bouton.textContent = "Envoi en cours…";
  let db, doc, writeBatch, serverTimestamp;
  try { ({ db, doc, writeBatch, serverTimestamp } = await chargerSdk()); }
  catch (err) {
    console.error(err);
    bouton.disabled = false;
    bouton.textContent = "Envoyer ma commande";
    return alerteCoord("La commande n'est pas partie : la connexion est trop faible. Vérifie ton réseau et touche de nouveau « Envoyer ma commande ».");
  }

  const envoi = lignesPourEnvoi(lignes);
  const { connu, aConfirmer } = totalLignes(envoi);
  const donnees = (numero) => ({
    numero, creeLe: serverTimestamp(), client: { nom, telephone: tel }, lignes: envoi, precisions,
    totalConnu: connu, aConfirmer, livree: false, payee: false, archivee: false, commentaireInterne: "", source: "site",
    ...(email ? { email } : {}),
  });

  // Champ piège rempli : un robot. On fait comme si tout allait bien, sans rien enregistrer.
  if (f.site_web.value) return afficherConfirmation(genNumero(), envoi, connu, aConfirmer);

  for (let essai = 0; essai < 4; essai++) {
    const numero = genNumero();
    try {
      // La commande et sa fiche de suivi publique (étape seulement) sont créées ensemble, ou pas du tout.
      const lot = writeBatch(db);
      lot.set(doc(db, "commandes", numero), donnees(numero));
      lot.set(doc(db, "suivi", numero), { etape: "envoyee", creeLe: serverTimestamp() });
      await lot.commit();
      memoriser(numero);
      lignes = [];
      sauver();
      notifier(numero, envoi, connu, aConfirmer);
      return afficherConfirmation(numero, envoi, connu, aConfirmer);
    } catch (err) {
      console.error(err); // un numéro déjà pris est refusé : on en tire un autre
    }
  }
  bouton.disabled = false;
  bouton.textContent = "Envoyer ma commande";
  alerteCoord("La commande n'a pas été enregistrée. Vérifie ta connexion et réessaie, ou passe commande au stand.");
});

// Prévient Yoann et Florian sur leur téléphone (appli ntfy). Sans effet sur la commande si l'envoi échoue.
function notifier(numero, envoi, connu, aConfirmer) {
  const n = envoi.reduce((s, l) => s + l.quantite, 0);
  const detail = envoi.map((l) => `${l.quantite} × ${l.produit}${l.calibre ? " " + l.calibre.replace(/^Autre : /, "") : ""}`).join("\n");
  try {
    fetch(ntfy.serveur, {
      method: "POST",
      keepalive: true,
      body: JSON.stringify({
        topic: ntfy.sujet,
        title: `Nouvelle commande ${numero}`,
        message: `${n} article${n > 1 ? "s" : ""} · ${libelleTotal(connu, aConfirmer)}\n${detail}`,
        tags: ["package"],
        priority: 4,
        click: new URL("admin.html", location.href).href,
      }),
    }).catch(() => {});
  } catch { /* notification facultative */ }
}

function afficherConfirmation(numero, envoi, connu, aConfirmer) {
  $("ouvert").hidden = true;
  $("barre-panier").hidden = true;
  const c = $("confirmation");
  c.hidden = false;
  c.innerHTML = `
    <p class="ticket-titre">Commande envoyée</p>
    <p class="ticket-label">Ton numéro</p>
    <p class="numero">${esc(numero)}</p>
    <p class="ticket-consigne">Montre ce numéro au stand. Fais une capture d'écran pour le garder.</p>
    <ul class="lignes recap">${envoi.map((l) => `<li class="ligne">${pastillesLigne(l)}<div class="ligne-txt"><strong>${l.quantite} × ${esc(l.produit)}</strong>${detailLigne(l)}</div></li>`).join("")}</ul>
    <p class="total"><span>Total</span><strong>${esc(libelleTotal(connu, aConfirmer))}</strong></p>
    <p class="ticket-consigne">Retrait et paiement en main propre au stand. Yoann ou Florian te préviennent quand c'est prêt.</p>
    <p class="ticket-consigne">Tu peux suivre ta commande à tout moment sur cette page, avec ton numéro.</p>
    <button type="button" class="btn" id="voir-suivi">Suivre ma commande</button>
    <button type="button" class="btn lien" id="nouvelle">Passer une autre commande</button>`;
  $("nouvelle").onclick = () => { location.href = location.pathname; };
  $("voir-suivi").onclick = () => { $("suivi-numero").value = numero; montrerSuivi(numero); };
  afficherMes();
  c.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Suivi de commande ---------- */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CLE_MES = "boites-apt-mes-commandes";
function mesCommandes() { try { return JSON.parse(localStorage.getItem(CLE_MES) || "[]"); } catch { return []; } }
// Les derniers numéros passés sur ce téléphone, pour les retrouver d'un appui.
function memoriser(numero) {
  try { localStorage.setItem(CLE_MES, JSON.stringify([numero, ...mesCommandes().filter((n) => n !== numero)].slice(0, 5))); } catch { /* stockage indisponible */ }
}
function afficherMes() {
  const mes = mesCommandes();
  $("suivi-mes").hidden = !mes.length;
  $("suivi-mes").innerHTML = mes.length ? `Mes commandes : ${mes.map((n) => `<button type="button" class="puce-num" data-num="${esc(n)}">${esc(n)}</button>`).join("")}` : "";
}
$("suivi-mes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-num]");
  if (b) { $("suivi-numero").value = b.dataset.num; montrerSuivi(b.dataset.num); }
});
$("suivi-form").addEventListener("submit", (e) => { e.preventDefault(); montrerSuivi($("suivi-numero").value); });

async function montrerSuivi(saisie) {
  const zone = $("suivi-resultat");
  const numero = String(saisie || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z2-9]{4}$/.test(numero)) {
    zone.innerHTML = `<p class="suivi-erreur">Le numéro fait 4 caractères (lettres et chiffres), par exemple K7MX. Tu le trouves sur ton ticket de commande.</p>`;
    return;
  }
  zone.innerHTML = `<p class="note">Recherche…</p>`;
  let s;
  try { const d = await lireDocument(`suivi/${numero}`); s = { exists: () => d !== null, data: () => d }; }
  catch (err) { console.error(err); zone.innerHTML = `<p class="suivi-erreur">Le suivi ne s'est pas chargé. Vérifie ta connexion et réessaie.</p>`; return; }
  if (!s.exists()) {
    zone.innerHTML = `<p class="suivi-erreur">Aucune commande ${esc(numero)}. Vérifie le numéro (il n'y a jamais de 0, O, 1, I ni L). Si tu as commandé au stand, demande à Yoann ou Florian.</p>`;
    return;
  }
  memoriser(numero);
  afficherMes();
  const d = s.data();
  const ici = Math.max(0, ETAPES.findIndex((x) => x[0] === d.etape));
  const ls = Array.isArray(d.lignes) ? d.lignes : [];
  const faites = ls.filter((l) => l.statut === "Fait").reduce((n, l) => n + (l.quantite || 0), 0);
  const total = ls.reduce((n, l) => n + (l.quantite || 0), 0);
  zone.innerHTML = `<div class="suivi-carte">
    <p class="suivi-num">Commande <b>${esc(numero)}</b></p>
    <ol class="suivi-etapes">${ETAPES.map(([cle, lib, texte], i) => `<li class="${i < ici ? "faite" : i === ici ? "actuelle" : ""}">
      <span class="suivi-point" aria-hidden="true">${i < ici ? "✓" : ""}</span>
      <span><b>${esc(lib)}</b>${i === ici ? `<span class="suivi-texte">${esc(texte)}${cle === "en-cours" && total ? ` Boîtes terminées : ${faites} sur ${total}.` : ""}</span>` : ""}</span>
      ${i === ici ? `<span class="lecteur">(étape actuelle)</span>` : ""}</li>`).join("")}</ol>
    ${ls.length ? `<ul class="suivi-lignes">${ls.map((l) => `<li><span>${esc(l.quantite)} × ${esc(l.produit)}${l.calibre ? ` · ${esc(String(l.calibre).replace(/^Autre : /, ""))}` : ""}</span>
      <i class="${l.statut === "Fait" ? "ok" : l.statut === "En cours" ? "cours" : ""}">${l.statut === "Fait" ? "✓ Faite" : esc(l.statut)}</i></li>`).join("")}</ul>` : ""}
  </div>`;
  zone.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

afficherMes();
// Lien direct depuis un message : ?suivi=K7MX
const depuisLien = new URLSearchParams(location.search).get("suivi");
if (depuisLien) {
  $("suivi-numero").value = depuisLien.toUpperCase();
  montrerSuivi(depuisLien).then(() => $("suivi").scrollIntoView({ block: "start" }));
}

demarrer();
