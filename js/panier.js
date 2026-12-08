// Composition d'une ligne (produit → calibre → quantité → couleurs → personnalisation) et affichage du panier.
// Utilisé par la page de commande et par la saisie manuelle de l'admin.
import {
  esc, euros, AUTRE, AUTRE_CALIBRE, COUVERCLE_STANDARD, FAMILLES, LIMITES,
  calibresPour, famillesDe, totalLignes, libelleTotal,
} from "./commun.js";

export function creerConfigurateur(form, catalogue, { onAjout }) {
  const produits = () => catalogue.produits.filter((p) => p.actif !== false);
  let edition = null; // index de la ligne en cours de modification

  form.innerHTML = `
    <label class="champ">Produit
      <select name="produit" required></select></label>
    <label class="champ" data-bloc="calibre">Calibre
      <select name="calibre" required></select></label>
    <label class="champ autre" data-autre="calibre" hidden>Quel calibre ?
      <input name="calibreAutre" maxlength="30" autocomplete="off" placeholder="ex. 6,5×47 Lapua"></label>
    <div class="champ">Quantité
      <div class="stepper">
        <button type="button" data-q="-1" aria-label="Moins">−</button>
        <input name="quantite" type="number" inputmode="numeric" min="1" max="${LIMITES.quantite}" value="1" required>
        <button type="button" data-q="1" aria-label="Plus">+</button>
      </div></div>
    <label class="champ" data-bloc="couleurs">Couleur de la boîte
      <select name="couleurBoite" required></select></label>
    <label class="champ autre" data-autre="couleurBoite" hidden>Quelle couleur ?
      <input name="couleurBoiteAutre" maxlength="${LIMITES.couleur - 8}" autocomplete="off"></label>
    <label class="champ" data-bloc="couleurs">Couleur de l'écriture &amp; de l'insert
      <span class="aide">Texte et dessin de la munition sur le couvercle, et insert qui tient les cartouches.</span>
      <select name="couleurCouvercle" required></select></label>
    <label class="champ autre" data-autre="couleurCouvercle" hidden>Quelle couleur ?
      <input name="couleurCouvercleAutre" maxlength="${LIMITES.couleur - 8}" autocomplete="off"></label>
    <label class="champ" data-bloc="couleurs"><span>Personnalisation du couvercle <span class="facultatif">(facultatif)</span></span>
      <span class="aide">Le calibre et le dessin de la munition sont toujours imprimés sur le couvercle. Tu peux ajouter un nom ou un pseudo.</span>
      <input name="texteCouvercle" maxlength="${LIMITES.texteCouvercle}" autocomplete="off" placeholder="Nom, pseudo…"></label>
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
  const produitCourant = () => catalogue.produits.find((p) => p.id === f.produit.value);
  const personnalisable = (p) => p && p.avecCouvercle !== false;

  function majProduit() {
    const p = produitCourant();
    if (!p) return;
    const fam = famillesDe(p);
    const avecCal = fam.length > 0;
    $('[data-bloc="calibre"]').hidden = !avecCal;
    f.calibre.required = avecCal;
    if (avecCal) {
      const liste = calibresPour(p, catalogue.calibres);
      const opt = (c) => `<option value="${esc(c.nom)}">${esc(c.nom)}</option>`;
      let html = `<option value="">Choisir le calibre…</option>`;
      if (fam.length === 1) html += liste.map(opt).join("");
      else for (const k of fam) {
        const g = liste.filter((c) => c.categoriePrix === k);
        if (g.length) html += `<optgroup label="${esc(FAMILLES[k] || k)}">${g.map(opt).join("")}</optgroup>`;
      }
      html += `<option value="${AUTRE_CALIBRE}">${AUTRE_CALIBRE}</option>`;
      const ancien = f.calibre.value;
      f.calibre.innerHTML = html;
      if ([...f.calibre.options].some((o) => o.value === ancien)) f.calibre.value = ancien;
    }
    form.querySelectorAll('[data-bloc="couleurs"]').forEach((el) => (el.hidden = !personnalisable(p)));
    f.couleurBoite.required = f.couleurCouvercle.required = personnalisable(p);
    majAutres();
  }
  function majAutres() {
    const regles = [["calibre", AUTRE_CALIBRE], ["couleurBoite", AUTRE], ["couleurCouvercle", AUTRE]];
    for (const [n, val] of regles) {
      const visible = f[n].value === val && !f[n].closest("[hidden]");
      $(`[data-autre="${n}"]`).hidden = !visible;
      f[n + "Autre"].required = visible;
    }
  }
  function erreur(msg) {
    const e = $(".erreur");
    e.textContent = msg || "";
    e.hidden = !msg;
  }
  const valeur = (n, val) => (f[n].value === val ? "Autre : " + f[n + "Autre"].value.trim() : f[n].value);
  function selectionner(n, v, val) {
    if (!v) { f[n].value = ""; return; }
    const brut = v.startsWith("Autre : ") ? v.slice(8) : null;
    if (brut === null && [...f[n].options].some((o) => o.value === v)) f[n].value = v;
    else { f[n].value = val; f[n + "Autre"].value = brut ?? v; }
  }

  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]");
    if (b) f.quantite.value = Math.min(LIMITES.quantite, Math.max(1, (parseInt(f.quantite.value, 10) || 1) + Number(b.dataset.q)));
    if (e.target.closest('[data-role="annuler"]')) reinitialiser();
  });
  form.addEventListener("change", (e) => {
    if (e.target === f.produit) majProduit();
    if ([f.calibre, f.couleurBoite, f.couleurCouvercle].includes(e.target)) majAutres();
    erreur("");
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = produitCourant();
    const q = parseInt(f.quantite.value, 10);
    if (!p) return erreur("Choisis un produit.");
    const avecCal = famillesDe(p).length > 0;
    if (avecCal && !f.calibre.value) return erreur("Choisis le calibre dans la liste.");
    if (avecCal && f.calibre.value === AUTRE_CALIBRE && !f.calibreAutre.value.trim()) return erreur("Précise le calibre.");
    if (!(q >= 1 && q <= LIMITES.quantite)) return erreur(`La quantité va de 1 à ${LIMITES.quantite}.`);
    const perso = personnalisable(p);
    if (perso && !f.couleurBoite.value) return erreur("Choisis la couleur de la boîte.");
    if (perso && f.couleurBoite.value === AUTRE && !f.couleurBoiteAutre.value.trim()) return erreur("Précise la couleur de la boîte.");
    if (perso && !f.couleurCouvercle.value) return erreur("Choisis la couleur de l'écriture et de l'insert.");
    if (perso && f.couleurCouvercle.value === AUTRE && !f.couleurCouvercleAutre.value.trim()) return erreur("Précise la couleur de l'écriture et de l'insert.");
    const ligne = {
      produit: p.nom,
      calibre: avecCal ? valeur("calibre", AUTRE_CALIBRE) : "",
      quantite: q,
      couleurBoite: perso ? valeur("couleurBoite", AUTRE) : "",
      couleurCouvercle: perso ? valeur("couleurCouvercle", AUTRE) : "",
      couvercle: perso ? COUVERCLE_STANDARD : "",
      texteCouvercle: perso ? f.texteCouvercle.value.trim() : "",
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
      selectionner("calibre", ligne.calibre, AUTRE_CALIBRE);
      f.quantite.value = ligne.quantite;
      selectionner("couleurBoite", ligne.couleurBoite, AUTRE);
      selectionner("couleurCouvercle", ligne.couleurCouvercle, AUTRE);
      f.texteCouvercle.value = ligne.texteCouvercle || "";
      $('[data-role="ajouter"]').textContent = "Mettre à jour la ligne";
      $('[data-role="annuler"]').hidden = false;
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
  if (l.couleurBoite && l.couleurCouvercle) parts.push(`boîte ${l.couleurBoite}, écriture & insert ${l.couleurCouvercle}`);
  else if (l.couleurBoite) parts.push(l.couleurBoite);
  if (l.texteCouvercle) parts.push(`texte « ${l.texteCouvercle} »`);
  if (l.couvercle && l.couvercle !== COUVERCLE_STANDARD) parts.push(l.couvercle.toLowerCase());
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
