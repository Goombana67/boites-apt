// Composition d'une ligne (produit → calibre → quantité → couleurs → couvercle) et affichage du panier.
// Utilisé par la page de commande et par la saisie manuelle de l'admin.
import { esc, euros, AUTRE, COUVERCLES, COUVERCLE_DEFAUT, LIMITES, calibresPour, totalLignes, libelleTotal } from "./commun.js";

export function creerConfigurateur(form, catalogue, { onAjout }) {
  const produits = () => catalogue.produits.filter((p) => p.actif !== false);
  let edition = null; // index de la ligne en cours de modification

  form.innerHTML = `
    <label class="champ">Produit
      <select name="produit" required></select></label>
    <label class="champ" data-bloc="calibre">Calibre
      <select name="calibre" required></select></label>
    <div class="champ">Quantité
      <div class="stepper">
        <button type="button" data-q="-1" aria-label="Moins">−</button>
        <input name="quantite" type="number" inputmode="numeric" min="1" max="${LIMITES.quantite}" value="1" required>
        <button type="button" data-q="1" aria-label="Plus">+</button>
      </div></div>
    <label class="champ"><span data-lib="couleurBoite">Couleur de la boîte</span>
      <select name="couleurBoite" required></select></label>
    <label class="champ autre" data-autre="couleurBoite" hidden>Quelle couleur ?
      <input name="couleurBoiteAutre" maxlength="${LIMITES.couleur - 8}" autocomplete="off"></label>
    <label class="champ" data-bloc="couvercle">Couleur du couvercle
      <select name="couleurCouvercle" required></select></label>
    <label class="champ autre" data-autre="couleurCouvercle" hidden>Quelle couleur ?
      <input name="couleurCouvercleAutre" maxlength="${LIMITES.couleur - 8}" autocomplete="off"></label>
    <fieldset class="champ" data-bloc="couvercle"><legend>Marquage du couvercle</legend>
      ${COUVERCLES.map((c) => `<label class="radio"><input type="radio" name="couvercle" value="${esc(c)}" ${c === COUVERCLE_DEFAUT ? "checked" : ""}> ${esc(c)}</label>`).join("")}
    </fieldset>
    <label class="champ" data-bloc="texte" hidden>Texte du couvercle (nom, pseudo…)
      <input name="texteCouvercle" maxlength="${LIMITES.texteCouvercle}" autocomplete="off"></label>
    <p class="erreur" role="alert" hidden></p>
    <div class="actions">
      <button type="submit" class="btn principal" data-role="ajouter">Ajouter au panier</button>
      <button type="button" class="btn lien" data-role="annuler" hidden>Annuler la modification</button>
    </div>`;

  const $ = (sel) => form.querySelector(sel);
  const f = form.elements;

  function optionsCouleurs(sel) {
    sel.innerHTML = `<option value="">Choisir…</option>` +
      catalogue.parametres.couleurs.map((c) => `<option>${esc(c)}</option>`).join("") + `<option>${AUTRE}</option>`;
  }
  function remplirProduits() {
    f.produit.innerHTML = produits().map((p) => `<option value="${esc(p.id)}">${esc(p.nom)} — ${esc(p.libellePrix || "")}</option>`).join("");
  }
  function produitCourant() {
    return catalogue.produits.find((p) => p.id === f.produit.value);
  }
  function majProduit() {
    const p = produitCourant();
    if (!p) return;
    const avecCal = !!p.avecCalibre;
    $('[data-bloc="calibre"]').hidden = !avecCal;
    f.calibre.required = avecCal;
    if (avecCal) {
      const liste = calibresPour(p, catalogue.calibres);
      const opt = (c) => `<option value="${esc(c.nom)}">${esc(c.nom)}${c.capacite ? ` — ${c.capacite} cartouches` : ""}</option>`;
      let html = `<option value="">Choisir le calibre…</option>`;
      if (p.categorieCalibre) html += liste.map(opt).join("");
      else {
        const pe = liste.filter((c) => c.categoriePrix === "petit"), gr = liste.filter((c) => c.categoriePrix !== "petit");
        html += `<optgroup label="Petits calibres">${pe.map(opt).join("")}</optgroup><optgroup label="Gros calibres">${gr.map(opt).join("")}</optgroup>`;
      }
      const ancien = f.calibre.value;
      f.calibre.innerHTML = html;
      if ([...f.calibre.options].some((o) => o.value === ancien)) f.calibre.value = ancien;
    }
    const avecCouv = p.avecCouvercle !== false;
    form.querySelectorAll('[data-bloc="couvercle"]').forEach((el) => (el.hidden = !avecCouv));
    f.couleurCouvercle.required = avecCouv;
    $('[data-lib="couleurBoite"]').textContent = avecCouv ? "Couleur de la boîte" : "Couleur";
    majCouvercle();
    majAutres();
  }
  function majCouvercle() {
    const p = produitCourant();
    const perso = p && p.avecCouvercle !== false && form.querySelector('input[name="couvercle"]:checked')?.value === "Texte personnalisé";
    $('[data-bloc="texte"]').hidden = !perso;
    f.texteCouvercle.required = perso;
  }
  function majAutres() {
    for (const n of ["couleurBoite", "couleurCouvercle"]) {
      const bloc = $(`[data-autre="${n}"]`);
      const visible = f[n].value === AUTRE && !f[n].closest("[hidden]");
      bloc.hidden = !visible;
      f[n + "Autre"].required = visible;
    }
  }
  function erreur(msg) {
    const e = $(".erreur");
    e.textContent = msg || "";
    e.hidden = !msg;
  }
  function couleur(n) {
    const v = f[n].value;
    return v === AUTRE ? "Autre : " + f[n + "Autre"].value.trim() : v;
  }
  function selectionnerCouleur(n, valeur) {
    if (!valeur) { f[n].value = ""; return; }
    if (valeur.startsWith("Autre : ")) { f[n].value = AUTRE; f[n + "Autre"].value = valeur.slice(8); }
    else if ([...f[n].options].some((o) => o.value === valeur)) f[n].value = valeur;
    else { f[n].value = AUTRE; f[n + "Autre"].value = valeur; }
  }

  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]");
    if (b) {
      const q = Math.min(LIMITES.quantite, Math.max(1, (parseInt(f.quantite.value, 10) || 1) + Number(b.dataset.q)));
      f.quantite.value = q;
    }
    if (e.target.closest('[data-role="annuler"]')) reinitialiser();
  });
  form.addEventListener("change", (e) => {
    if (e.target === f.produit) majProduit();
    if (e.target.name === "couvercle") majCouvercle();
    if (e.target === f.couleurBoite || e.target === f.couleurCouvercle) majAutres();
    erreur("");
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = produitCourant();
    const q = parseInt(f.quantite.value, 10);
    if (!p) return erreur("Choisis un produit.");
    if (p.avecCalibre && !f.calibre.value) return erreur("Choisis le calibre dans la liste.");
    if (!(q >= 1 && q <= LIMITES.quantite)) return erreur(`La quantité va de 1 à ${LIMITES.quantite}.`);
    if (!f.couleurBoite.value) return erreur("Choisis la couleur.");
    if (f.couleurBoite.value === AUTRE && !f.couleurBoiteAutre.value.trim()) return erreur("Précise la couleur.");
    const avecCouv = p.avecCouvercle !== false;
    if (avecCouv && !f.couleurCouvercle.value) return erreur("Choisis la couleur du couvercle.");
    if (avecCouv && f.couleurCouvercle.value === AUTRE && !f.couleurCouvercleAutre.value.trim()) return erreur("Précise la couleur du couvercle.");
    const couvercle = avecCouv ? form.querySelector('input[name="couvercle"]:checked')?.value || COUVERCLE_DEFAUT : "";
    const texte = couvercle === "Texte personnalisé" ? f.texteCouvercle.value.trim() : "";
    if (couvercle === "Texte personnalisé" && !texte) return erreur("Écris le texte du couvercle.");
    const ligne = {
      produit: p.nom,
      calibre: p.avecCalibre ? f.calibre.value : "",
      quantite: q,
      couleurBoite: couleur("couleurBoite"),
      couleurCouvercle: avecCouv ? couleur("couleurCouvercle") : "",
      couvercle,
      texteCouvercle: texte,
      prixUnitaire: typeof p.prix === "number" ? p.prix : null,
      statut: "À faire",
      imprimeur: "",
      _produitId: p.id,
    };
    onAjout(ligne, edition);
    reinitialiser();
  });

  function reinitialiser() {
    edition = null;
    const pid = f.produit.value;
    form.reset();
    f.produit.value = pid;
    $('[data-role="ajouter"]').textContent = "Ajouter au panier";
    $('[data-role="annuler"]').hidden = true;
    majProduit();
    erreur("");
  }

  function ouvrir(produitId, ligne = null, index = null) {
    remplirProduits();
    if (produitId) f.produit.value = produitId;
    edition = index;
    majProduit();
    if (ligne) {
      if (ligne.calibre) f.calibre.value = ligne.calibre;
      f.quantite.value = ligne.quantite;
      selectionnerCouleur("couleurBoite", ligne.couleurBoite);
      selectionnerCouleur("couleurCouvercle", ligne.couleurCouvercle);
      const r = form.querySelector(`input[name="couvercle"][value="${CSS.escape(ligne.couvercle || COUVERCLE_DEFAUT)}"]`);
      if (r) r.checked = true;
      f.texteCouvercle.value = ligne.texteCouvercle || "";
      $('[data-role="ajouter"]').textContent = "Mettre à jour la ligne";
      $('[data-role="annuler"]').hidden = false;
      majCouvercle();
      majAutres();
    }
  }

  optionsCouleurs(f.couleurBoite);
  optionsCouleurs(f.couleurCouvercle);
  ouvrir(produits()[0]?.id);
  return { ouvrir, reinitialiser };
}

export function descLigne(l) {
  const parts = [];
  if (l.calibre) parts.push(l.calibre);
  if (l.couleurBoite) parts.push(l.couleurCouvercle ? `boîte ${l.couleurBoite}, couvercle ${l.couleurCouvercle}` : l.couleurBoite);
  if (l.couvercle) parts.push(l.couvercle === "Texte personnalisé" ? `texte « ${l.texteCouvercle} »` : l.couvercle.toLowerCase());
  return parts.join(" · ");
}

export function rendrePanier(el, lignes, { onModifier, onSupprimer } = {}) {
  if (!lignes.length) {
    el.innerHTML = `<p class="vide">Ton panier est vide.</p>`;
    return;
  }
  const { connu, aConfirmer } = totalLignes(lignes);
  el.innerHTML = `<ul class="lignes">${lignes.map((l, i) => `
    <li class="ligne">
      <div class="ligne-txt"><strong>${l.quantite} × ${esc(l.produit)}</strong>
        <span>${esc(descLigne(l))}</span></div>
      <div class="ligne-prix">${typeof l.prixUnitaire === "number" ? euros(l.prixUnitaire * l.quantite) : "à confirmer"}</div>
      <div class="ligne-actions">
        ${onModifier ? `<button type="button" class="btn petit" data-modifier="${i}">Modifier</button>` : ""}
        ${onSupprimer ? `<button type="button" class="btn petit danger" data-supprimer="${i}">Supprimer</button>` : ""}
      </div>
    </li>`).join("")}</ul>
    <p class="total">Total : <strong>${esc(libelleTotal(connu, aConfirmer))}</strong></p>`;
  el.onclick = (e) => {
    const m = e.target.closest("[data-modifier]");
    const s = e.target.closest("[data-supprimer]");
    if (m && onModifier) onModifier(Number(m.dataset.modifier));
    if (s && onSupprimer) onSupprimer(Number(s.dataset.supprimer));
  };
}

// Prépare les lignes pour Firestore (retire les champs internes).
export function lignesPourEnvoi(lignes) {
  return lignes.map(({ _produitId, ...l }) => l);
}
