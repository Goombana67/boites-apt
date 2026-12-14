// Composition d'une ligne (calibre → couleurs → personnalisation → quantité) avec aperçu du couvercle,
// et affichage du panier. Utilisé par la page de commande et par la saisie manuelle de l'admin.
import {
  esc, euros, AUTRE, AUTRE_CALIBRE, COUVERCLE_STANDARD, FAMILLES, LIMITES,
  calibresPour, famillesDe, totalLignes, libelleTotal, pastille, apercuCouvercle, formeDuProduit, contenance, TAILLES,
  estSurMesure, OBJET_LIGNE, groupesCalibres, calibresEnVente, estBoite, optionsContenance, nombresContenance, calibreSeul, choixDeLigne, prixBoite,
} from "./commun.js?v=41";

const OBJET = "__objet";
const NB_MESURE_MAX = 500;

// mode « fixe » : le produit est choisi ailleurs (page de commande) ; « liste » : menu des produits (admin).
export function creerConfigurateur(form, catalogue, { onAjout, mode = "liste", libelleAjout = "Ajouter au panier", onChangerTaille = null, prixAuBouton = libelleAjout === "Ajouter au panier" }) {
  const produits = () => catalogue.produits.filter((p) => p.actif !== false);
  let edition = null;
  let cleChoix = null;

  // Couleurs rangées par gamme (PLA Basic, PLA Matte…) avec un onglet par gamme ; « Autre » dans chaque gamme.
  const gammes = catalogue.parametres.gammes || {};
  const couleurs = catalogue.parametres.couleurs || [];
  const groupes = [...new Set(couleurs.map((c) => gammes[c] || ""))];
  const ronds = (liste, nom) => liste.map((c) => `<label class="teinte-choix" title="${esc(c)}"><input type="radio" name="${nom}" value="${esc(c)}">${pastille(c)}<span class="lecteur">${esc(c)}</span></label>`).join("")
    + `<label class="teinte-choix" title="Autre couleur"><input type="radio" name="${nom}" value="${AUTRE}"><span class="pastille autre" aria-hidden="true">?</span><span class="lecteur">Autre couleur</span></label>`;
  const grille = (nom) => groupes.length <= 1
    ? `<div class="teintes" role="radiogroup">${ronds(couleurs, nom)}</div>`
    : `<div class="gammes" role="group" aria-label="Gamme de filament">${groupes.map((g, i) => `<button type="button" class="puce-gamme ${i ? "" : "on"}" data-gamme="${esc(g)}" data-pour="${nom}" aria-pressed="${!i}">${esc(g || "Autres")}</button>`).join("")}</div>
      ${groupes.map((g, i) => `<div class="teintes" role="radiogroup" data-teintes-gamme="${esc(g)}" data-pour="${nom}" ${i ? "hidden" : ""}>${ronds(couleurs.filter((c) => (gammes[c] || "") === g), nom)}</div>`).join("")}`;

  // Côté admin (mode « liste »), on s'adresse à Yoann et Florian, pas au client.
  const client = mode === "fixe";
  form.innerHTML = `
    <label class="champ" data-bloc="produit" ${client ? "hidden" : ""}>Boîte
      <select name="produit"></select></label>
    <p class="avis-modif" data-role="avis-modif" role="status" hidden>${client ? "Tu modifies une boîte déjà dans ton panier" : "Modification d'une boîte déjà ajoutée"} : «&nbsp;Mettre à jour&nbsp;» la remplace.</p>
    <div class="apercu" aria-live="polite"></div>
    <label class="champ" data-bloc="calibre">Calibre
      <select name="calibre"></select></label>
    <p class="aide" data-bloc="aide-calibre" hidden>Ton calibre n'y est pas ? Cette taille n'existe pas encore pour lui : choisis une autre taille, ou la boîte sur mesure.</p>
    <p class="avis-taille" role="status" hidden></p>
    <fieldset class="champ" data-bloc="choix-nb" hidden>
      <legend>Nombre de cartouches</legend>
      <div class="choix-nb" role="radiogroup"></div>
    </fieldset>
    <p class="note-compacte" data-bloc="note-compacte" role="note" hidden><b>Bon à savoir :</b> en version compacte, les cartouches sont rangées un peu plus serrées dans la boîte. C'est tout le principe : la même boîte, en plus compact.</p>
    <p class="contenance" data-contenance hidden></p>
    <label class="champ" data-autre="calibre" hidden>Quel calibre ?
      <input name="calibreAutre" maxlength="30" autocomplete="off" placeholder="ex. 6,5×47 Lapua"></label>
    <label class="champ" data-bloc="nombre" hidden>${client ? "Combien de cartouches veux-tu ranger ?" : "Nombre de cartouches"}
      <input name="nombre" type="number" inputmode="numeric" min="1" max="${NB_MESURE_MAX}" placeholder="ex. 50">
      <span class="aide">${client ? "On te confirme le prix au stand." : "Prix à fixer ensuite dans la commande."}</span></label>
    <p class="aide" data-bloc="objet" hidden>Décris l'objet à ranger et ses dimensions dans « Précisions », en bas de la commande.</p>
    <fieldset class="champ" data-bloc="couleurs">
      <legend>Couleur de la boîte <b class="choix-nom" data-nom="couleurBoite"></b></legend>
      ${groupes.length > 1 ? `<p class="aide">Filaments Bambu Lab : PLA Basic légèrement brillant, PLA Matte mat.</p>` : ""}
      ${grille("couleurBoite")}
    </fieldset>
    <label class="champ" data-autre="couleurBoite" hidden>Quelle couleur pour la boîte ?
      <input name="couleurBoiteAutre" maxlength="${LIMITES.couleur - 8}" autocomplete="off"></label>
    <fieldset class="champ" data-bloc="couleurs">
      <legend>Couleur de l'écriture &amp; de l'insert <b class="choix-nom" data-nom="couleurCouvercle"></b></legend>
      <p class="aide">Texte et dessin de la munition sur le couvercle, et insert qui tient les cartouches.</p>
      ${grille("couleurCouvercle")}
    </fieldset>
    <label class="champ" data-autre="couleurCouvercle" hidden>Quelle couleur pour l'écriture et l'insert ?
      <input name="couleurCouvercleAutre" maxlength="${LIMITES.couleur - 8}" autocomplete="off"></label>
    <label class="champ" data-bloc="couleurs"><span>${client ? "Ton nom ou pseudo" : "Nom ou pseudo"} sur le couvercle <span class="facultatif">facultatif</span></span>
      <input name="texteCouvercle" maxlength="${LIMITES.texteCouvercle}" autocomplete="off" placeholder="ex. XENO">
      <span class="aide">Le calibre et le dessin de la munition sont toujours imprimés.</span></label>
    <p class="erreur" role="alert" hidden></p>
    <div class="ajout">
      <div class="stepper" role="group" aria-label="Quantité">
        <button type="button" data-q="-1" aria-label="Une de moins">−</button>
        <input name="quantite" type="number" inputmode="numeric" min="1" max="${LIMITES.quantite}" value="1" aria-label="Quantité">
        <button type="button" data-q="1" aria-label="Une de plus">+</button>
      </div>
      <button type="submit" class="btn action" data-role="ajouter">Ajouter</button>
    </div>
    <button type="button" class="btn lien" data-role="annuler" hidden>Annuler la modification</button>`;

  const $ = (sel) => form.querySelector(sel);
  const f = form.elements;
  // Ne réécrit une zone que si son contenu change : sinon, en quittant une case de texte (événement « change »),
  // le bouton touché au même moment était remplacé et l'appui perdu (ex. « Ajouter au panier » juste après le nom).
  const dejaEcrit = new WeakMap();
  const ecrire = (el, html) => { if (dejaEcrit.get(el) !== html) { el.innerHTML = html; dejaEcrit.set(el, html); } };
  const radio = (n) => form.querySelector(`input[name="${n}"]:checked`)?.value || "";
  const produitCourant = () => catalogue.produits.find((p) => p.id === f.produit.value);
  const personnalisable = (p) => p && p.avecCouvercle !== false;
  // Boîte sur mesure : tous les calibres, et un nombre de cartouches obligatoire (ou « autre chose » décrit dans Précisions).
  const surMesure = (p) => !!p && estSurMesure(p.id);
  const famsDe = (p) => (surMesure(p) ? Object.keys(FAMILLES) : famillesDe(p));
  // Page de commande : seulement les calibres qui ont un modèle dans cette taille. Saisie de l'admin : tous.
  const enVente = (p) => (mode === "fixe" ? calibresEnVente(p, catalogue.calibres) : calibresPour(p, catalogue.calibres));
  const calsDe = (p) => (surMesure(p) ? catalogue.calibres.filter((c) => c.actif !== false) : enVente(p));

  function remplirProduits() {
    f.produit.innerHTML = produits().map((p) => `<option value="${esc(p.id)}">${esc(p.nom)} — ${esc(p.libellePrix || "")}</option>`).join("");
  }

  function majProduit() {
    const p = produitCourant();
    if (!p) return;
    const fam = famsDe(p);
    $('[data-bloc="calibre"]').hidden = fam.length === 0;
    if (fam.length) {
      const liste = calsDe(p);
      const opt = (c) => { const n = nombresContenance(contenance(c, p.id)); return `<option value="${esc(c.nom)}">${esc(c.nom)}${n ? ` · ${esc(n)} cartouches` : ""}</option>`; };
      let html = `<option value="">Choisir le calibre…</option>`;
      const groupes = groupesCalibres(liste);
      if (groupes.length === 1) html += groupes[0][2].map(opt).join("");
      else for (const [, lib, g] of groupes) html += `<optgroup label="${esc(lib)}">${g.map(opt).join("")}</optgroup>`;
      html += `<option value="${AUTRE_CALIBRE}">${AUTRE_CALIBRE}</option>`;
      if (surMesure(p)) html += `<option value="${OBJET}">Autre chose que des cartouches</option>`;
      const ancien = f.calibre.value;
      f.calibre.innerHTML = html;
      if ([...f.calibre.options].some((o) => o.value === ancien)) f.calibre.value = ancien;
    }
    form.querySelectorAll('[data-bloc="couleurs"]').forEach((el) => (el.hidden = !personnalisable(p)));
    majAffichage();
  }

  function valeur(n) {
    const v = n === "calibre" ? f.calibre.value : radio(n);
    const special = n === "calibre" ? AUTRE_CALIBRE : AUTRE;
    return v === special ? (f[n + "Autre"].value.trim() ? "Autre : " + f[n + "Autre"].value.trim() : "") : v;
  }

  function majAffichage() {
    const p = produitCourant();
    if (!p) return;
    const perso = personnalisable(p);
    const fam = famsDe(p);
    const mesure = surMesure(p);
    $('[data-bloc="nombre"]').hidden = !(mesure && f.calibre.value && f.calibre.value !== OBJET);
    $('[data-bloc="objet"]').hidden = !(mesure && f.calibre.value === OBJET);
    $('[data-bloc="aide-calibre"]').hidden = !(mode === "fixe" && estBoite(p.id) && !f.calibre.value);
    $('[data-autre="calibre"]').hidden = !(fam.length && f.calibre.value === AUTRE_CALIBRE);
    for (const n of ["couleurBoite", "couleurCouvercle"]) {
      $(`[data-autre="${n}"]`).hidden = !(perso && radio(n) === AUTRE);
      $(`[data-nom="${n}"]`).textContent = radio(n) ? (radio(n) === AUTRE ? "autre" : radio(n)) : "";
    }
    const cal = fam.length && f.calibre.value !== OBJET ? valeur("calibre") : "";
    const calObj = catalogue.calibres.find((c) => c.nom === f.calibre.value);
    const zoneCont = $("[data-contenance]");
    zoneCont.hidden = !(fam.length && calObj);
    // Plusieurs modèles ou inserts pour cette taille et ce calibre : le client choisit son nombre de cartouches.
    const opts = estBoite(p.id) && calObj ? optionsContenance(contenance(calObj, p.id)) : [];
    const cle = opts.length > 1 ? `${p.id}|${calObj.id}` : "";
    if (cle !== cleChoix) {
      const avant = radio("nbCartouches");
      const pxs = opts.map((o) => prixBoite(p, calObj, o));
      const differents = new Set(pxs.map(String)).size > 1;
      $(".choix-nb").innerHTML = opts.length > 1 ? opts.map((o, k) => `<label class="nb-choix"><input type="radio" name="nbCartouches" value="${esc(o.libelle)}" ${o.libelle === avant ? "checked" : ""}><span><b>${esc(o.n)}</b><i>${o.note ? `version ${esc(o.note)}` : "cartouches"}</i>${differents && typeof pxs[k] === "number" ? `<em>${esc(euros(pxs[k]))}</em>` : ""}</span></label>`).join("") : "";
      cleChoix = cle;
    }
    $('[data-bloc="choix-nb"]').hidden = opts.length < 2;
    // Version compacte choisie (ou seule possible) : petit mot pour prévenir que les cartouches sont plus serrées.
    const optIci = opts.length === 1 ? opts[0] : opts.find((o) => o.libelle === radio("nbCartouches"));
    $('[data-bloc="note-compacte"]').hidden = !(optIci && /compact/i.test(optIci.note));
    if (fam.length && calObj) {
      const ici = contenance(calObj, p.id);
      const choisi = opts.find((o) => o.libelle === radio("nbCartouches"));
      // Seules les tailles réellement en vente pour ce calibre sont montrées (ex. pas de « Normale » en calibre 12) ;
      // chaque autre taille est un bouton : un appui change de boîte en gardant le reste.
      const ceux = TAILLES.filter(([k]) => calObj.capacites?.[k] && (k === formeDuProduit(p.id) || produitPourTaille(k, calObj)));
      const toutes = ceux.map(([k, l]) => {
        const nb = esc(nombresContenance(calObj.capacites[k]));
        if (k === formeDuProduit(p.id)) return `<span class="on">${l} : ${nb}</span>`;
        const cible = produitPourTaille(k, calObj);
        return `<button type="button" data-taille="${esc(cible.id)}" title="Passer à : ${esc(cible.nom)} (${esc(prixTaille(cible))})">${l} : ${nb}</button>`;
      }).join("");
      const nomCal = esc(calObj.nom.split(" / ")[0]);
      let html = mesure
        ? (toutes ? `Ou une boîte toute prête en ${nomCal} :<span class="contenances">${toutes}</span>` : "")
        : (choisi
          ? `Cette boîte contient <strong>${esc(choisi.n)} cartouches</strong>${choisi.note ? ` (version ${esc(choisi.note)})` : ""}.`
          : opts.length > 1
          ? `Cette boîte existe en <strong>${esc(nombresContenance(ici))} cartouches</strong> pour ce calibre : choisis ton nombre ci-dessus.`
          : ici
          ? `Cette boîte contient <strong>${esc(opts[0]?.n || ici)} cartouches</strong>${opts[0]?.note ? ` (version ${esc(opts[0].note)})` : ""}.`
          : `Contenance pour ce calibre : on te la confirme au stand.`)
          + (ceux.length > 1 ? `<span class="contenances">Selon la taille, en ${nomCal} : ${toutes}</span>` : "");
      if (toutes.includes("data-taille")) html += `<span class="contenances-aide">Touche une autre taille pour changer de boîte.</span>`;
      ecrire(zoneCont, html);
      zoneCont.hidden = !html;
    }
    const famCal = catalogue.calibres.find((c) => c.nom === f.calibre.value)?.categoriePrix || (fam.length === 1 ? fam[0] : "gros");
    $(".apercu").hidden = !perso;
    if (perso) {
      const forme = fam.length ? formeDuProduit(p.id) : "libre";
      $(".apercu").dataset.forme = forme;
      $(".apercu").innerHTML = apercuCouvercle({
        forme, couleurBoite: valeur("couleurBoite"), couleurEncre: valeur("couleurCouvercle"),
        calibre: cal, texte: f.texteCouvercle.value.trim(), famille: famCal,
      }) + `<p class="apercu-note">Aperçu indicatif de ${client ? "ta" : "la"} ${esc(p.nom.toLowerCase())}</p>`;
    }
    const q = parseInt(f.quantite.value, 10) || 1;
    const pu = prixCourant();
    const prix = typeof pu === "number" ? euros(pu * q)
      : !estBoite(p.id) && p.libellePrix ? p.libellePrix
      : estBoite(p.id) && f.calibre.value && optionsCourantes().length < 2 ? "prix à confirmer" : "";
    // Libellé et prix sur deux lignes, pour que le montant ne soit jamais coupé en deux sur téléphone.
    ecrire($('[data-role="ajouter"]'), `<span>${esc(edition === null ? libelleAjout : "Mettre à jour")}</span>${prixAuBouton && prix ? `<small class="prix-bouton">${esc(prix)}</small>` : ""}`);
  }

  // Produit en vente d'une taille donnée qui propose ce calibre (ex. normale petit / gros calibre).
  function produitPourTaille(taille, calObj) {
    return produits().find((x) => formeDuProduit(x.id) === taille && enVente(x).some((c) => c.id === calObj.id));
  }
  // Option de contenance choisie (ou unique) pour la ligne en cours, si la taille en a plusieurs.
  function optionsCourantes() {
    const p = produitCourant();
    const calObj = catalogue.calibres.find((c) => c.nom === f.calibre.value);
    return p && estBoite(p.id) && calObj ? optionsContenance(contenance(calObj, p.id)) : [];
  }
  // Prix unitaire de la ligne en cours : option choisie (ou unique), sinon prix de la taille pour ce calibre,
  // sinon prix du produit ; null si le prix dépend d'un nombre de cartouches pas encore choisi, ou à confirmer.
  function prixCourant() {
    const p = produitCourant();
    if (!p) return null;
    if (!estBoite(p.id)) return typeof p.prix === "number" ? p.prix : null;
    const calObj = catalogue.calibres.find((c) => c.nom === f.calibre.value);
    const opts = optionsCourantes();
    if (opts.length > 1) {
      const choisi = opts.find((o) => o.libelle === radio("nbCartouches"));
      if (choisi) return prixBoite(p, calObj, choisi);
      const pxs = new Set(opts.map((o) => prixBoite(p, calObj, o)));
      return pxs.size === 1 ? [...pxs][0] : null;
    }
    return prixBoite(p, calObj, opts[0] || null);
  }
  // Prix d'une taille pour le calibre en cours, en texte (« 10 € », « 5 à 10 € »), pour les changements de taille.
  function bornesTaille(p) {
    const calObj = catalogue.calibres.find((c) => c.nom === f.calibre.value);
    const opts = estBoite(p.id) && calObj ? optionsContenance(contenance(calObj, p.id)) : [];
    const v = (opts.length ? opts : [null]).map((o) => prixBoite(p, calObj, o)).filter((x) => typeof x === "number");
    return v.length ? [Math.min(...v), Math.max(...v)] : null;
  }
  const fourchette = (b, q = 1) => (b[0] === b[1] ? euros(b[0] * q) : `${b[0] * q} à ${euros(b[1] * q)}`);
  function prixTaille(p) {
    const b = bornesTaille(p);
    return b ? fourchette(b) : p.libellePrix || "prix à confirmer";
  }
  function lireLigne() {
    return {
      calibre: f.calibre.value === OBJET ? "" : valeur("calibre") || f.calibre.value, quantite: parseInt(f.quantite.value, 10) || 1,
      couleurBoite: valeur("couleurBoite"), couleurCouvercle: valeur("couleurCouvercle"), texteCouvercle: f.texteCouvercle.value.trim(),
    };
  }
  // Demande confirmation avant de changer de taille : avant / après, contenance, prix unitaire et total.
  function proposerTaille(id) {
    const avant = produitCourant();
    const apres = catalogue.produits.find((x) => x.id === id);
    const calObj = catalogue.calibres.find((c) => c.nom === f.calibre.value);
    if (!avant || !apres) return;
    const q = parseInt(f.quantite.value, 10) || 1;
    // Prix de la boîte actuelle : celui du choix en cours ; nouvelle boîte : prix de la taille pour ce calibre.
    const actuel = () => (p) => (p === avant ? prixCourant() : null);
    const prixU = (p) => { const u = actuel()(p); return typeof u === "number" ? euros(u) : prixTaille(p); };
    const total = (p) => { const u = actuel()(p); if (typeof u === "number") return euros(u * q); const b = bornesTaille(p); return b ? fourchette(b, q) : "à confirmer"; };
    // Boîte actuelle : le nombre déjà choisi s'il y en a un ; nouvelle boîte : les nombres possibles.
    const choixActuel = optionsCourantes().find((o) => o.libelle === radio("nbCartouches"));
    const cont = (p) => { const n = p === avant && choixActuel ? choixActuel.n : nombresContenance(contenance(calObj, p.id)); return n ? `${n} cartouches` : "à confirmer"; };
    const nomCal = calObj ? calObj.nom.split(" / ")[0] : "";
    const d = document.createElement("dialog");
    d.className = "dialogue-taille";
    d.innerHTML = `<form method="dialog">
      <h3>Changer de taille de boîte ?</h3>
      <table>
        <thead><tr><th></th><th>Actuelle</th><th>Nouvelle</th></tr></thead>
        <tbody>
          <tr><th>Boîte</th><td>${esc(avant.nom)}</td><td><strong>${esc(apres.nom)}</strong></td></tr>
          <tr><th>Contenance${nomCal ? ` en ${esc(nomCal)}` : ""}</th><td>${esc(cont(avant))}</td><td><strong>${esc(cont(apres))}</strong></td></tr>
          <tr><th>Prix pièce</th><td>${esc(prixU(avant))}</td><td><strong>${esc(prixU(apres))}</strong></td></tr>
          <tr><th>Total (× ${q})</th><td>${esc(total(avant))}</td><td><strong>${esc(total(apres))}</strong></td></tr>
        </tbody>
      </table>
      <p class="aide">Ton calibre, tes couleurs, ton nom ou pseudo et la quantité sont gardés.</p>
      <div class="actions">
        <button value="non" class="btn">Garder la ${esc(avant.nom.toLowerCase())}</button>
        <button value="oui" class="btn action">Passer à la ${esc(apres.nom.toLowerCase())}</button>
      </div>
    </form>`;
    document.body.appendChild(d);
    d.addEventListener("close", () => {
      if (d.returnValue === "oui") changerTaille(avant, apres);
      d.remove();
    });
    d.addEventListener("click", (e) => { if (e.target === d) d.close("non"); });
    d.showModal();
    d.querySelector('button[value="oui"]').focus();
  }
  function changerTaille(avant, apres) {
    const ligne = lireLigne();
    const idx = edition;
    if (onChangerTaille) onChangerTaille(apres.id, ligne, idx); else ouvrir(apres.id, ligne, idx);
    const calObj = catalogue.calibres.find((c) => c.nom === f.calibre.value);
    const n = nombresContenance(contenance(calObj, apres.id));
    const avis = $(".avis-taille");
    avis.innerHTML = `Boîte changée : <strong>${esc(apres.nom)}</strong>${n ? `, ${esc(n)} cartouches` : ""}, ${esc(prixTaille(apres))}.${optionsContenance(contenance(calObj, apres.id)).length > 1 ? " Choisis maintenant ton nombre de cartouches." : ""}`;
    avis.hidden = false;
  }

  function erreur(msg) {
    const e = $(".erreur");
    e.textContent = msg || "";
    e.hidden = !msg;
    if (msg) e.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]");
    if (b) {
      f.quantite.value = Math.min(LIMITES.quantite, Math.max(1, (parseInt(f.quantite.value, 10) || 1) + Number(b.dataset.q)));
      majAffichage();
    }
    if (e.target.closest('[data-role="annuler"]')) reinitialiser();
    const g = e.target.closest("[data-gamme]");
    if (g) montrerGamme(g.dataset.pour, g.dataset.gamme);
    const t = e.target.closest("[data-taille]");
    if (t) proposerTaille(t.dataset.taille);
  });
  function montrerGamme(nom, gamme) {
    form.querySelectorAll(`[data-gamme][data-pour="${nom}"]`).forEach((b) => { b.classList.toggle("on", b.dataset.gamme === gamme); b.setAttribute("aria-pressed", b.dataset.gamme === gamme); });
    form.querySelectorAll(`[data-teintes-gamme][data-pour="${nom}"]`).forEach((d) => (d.hidden = d.dataset.teintesGamme !== gamme));
  }
  form.addEventListener("change", (e) => {
    if (e.target === f.produit) majProduit(); else majAffichage();
    erreur("");
  });
  form.addEventListener("input", () => majAffichage());

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = produitCourant();
    const q = parseInt(f.quantite.value, 10);
    if (!p) return erreur("Choisis un produit.");
    const avecCal = famsDe(p).length > 0;
    const mesure = surMesure(p);
    const objet = mesure && f.calibre.value === OBJET;
    const nb = parseInt(f.nombre.value, 10);
    if (avecCal && !f.calibre.value) return erreur(mesure ? "Choisis ton calibre (ou « Autre chose que des cartouches »)." : "Choisis ton calibre.");
    if (avecCal && !objet && !valeur("calibre")) return erreur("Écris ton calibre.");
    if (mesure && !objet && !(nb >= 1 && nb <= NB_MESURE_MAX)) return erreur(`Indique combien de cartouches tu veux ranger (1 à ${NB_MESURE_MAX}).`);
    const plusieurs = !mesure && optionsCourantes().length > 1;
    if (plusieurs && !radio("nbCartouches")) return erreur("Choisis le nombre de cartouches de ta boîte.");
    const perso = personnalisable(p);
    if (perso && !radio("couleurBoite")) return erreur("Choisis la couleur de la boîte.");
    if (perso && !valeur("couleurBoite")) return erreur("Écris la couleur de la boîte.");
    if (perso && !radio("couleurCouvercle")) return erreur("Choisis la couleur de l'écriture et de l'insert.");
    if (perso && !valeur("couleurCouvercle")) return erreur("Écris la couleur de l'écriture et de l'insert.");
    if (!(q >= 1 && q <= LIMITES.quantite)) return erreur(`La quantité va de 1 à ${LIMITES.quantite}.`);
    const ligne = {
      produit: p.nom,
      calibre: objet ? OBJET_LIGNE : mesure ? `${valeur("calibre")} · ${nb} cartouches` : plusieurs ? `${valeur("calibre")} · ${radio("nbCartouches")}` : avecCal ? valeur("calibre") : "",
      quantite: q,
      couleurBoite: perso ? valeur("couleurBoite") : "",
      couleurCouvercle: perso ? valeur("couleurCouvercle") : "",
      couvercle: perso ? COUVERCLE_STANDARD : "",
      texteCouvercle: perso ? f.texteCouvercle.value.trim() : "",
      prixUnitaire: prixCourant(),
      statut: "À faire",
      imprimeur: "",
      _produitId: p.id,
    };
    const idx = edition;
    reinitialiser();
    onAjout(ligne, idx);
  });

  function reinitialiser() {
    edition = null;
    const pid = f.produit.value;
    form.reset();
    cleChoix = null;
    f.produit.value = pid;
    $('[data-role="annuler"]').hidden = true;
    $('[data-role="avis-modif"]').hidden = true;
    $(".avis-taille").hidden = true;
    majProduit();
    erreur("");
  }

  function cocher(n, v) {
    form.querySelectorAll(`input[name="${n}"]`).forEach((r) => (r.checked = false));
    if (!v) return;
    const brut = v.startsWith("Autre : ") ? v.slice(8) : null;
    const r = brut === null && [...form.querySelectorAll(`input[name="${n}"]`)].find((x) => x.value === v);
    if (r) { r.checked = true; const panneau = r.closest("[data-teintes-gamme]"); if (panneau) montrerGamme(n, panneau.dataset.teintesGamme); }
    else { form.querySelector(`input[name="${n}"][value="${AUTRE}"]`).checked = true; f[n + "Autre"].value = brut ?? v; }
  }

  function ouvrir(produitId, ligne = null, index = null) {
    remplirProduits();
    if (produitId) f.produit.value = produitId;
    reinitialiser();
    edition = index;
    $('[data-role="avis-modif"]').hidden = index === null;
    if (ligne) {
      let v = ligne.calibre || "";
      let choix = "";
      if (!surMesure(produitCourant())) { choix = choixDeLigne(v); v = calibreSeul(v); }
      if (surMesure(produitCourant())) {
        const m = v.match(/^(.*) · (\d+) cartouches$/);
        if (m) { v = m[1]; f.nombre.value = m[2]; }
        if (v === OBJET_LIGNE) v = OBJET;
      }
      if ([...f.calibre.options].some((o) => o.value === v)) f.calibre.value = v;
      else if (v && v !== OBJET) { f.calibre.value = AUTRE_CALIBRE; f.calibreAutre.value = v.replace(/^Autre : /, ""); }
      f.quantite.value = ligne.quantite;
      cocher("couleurBoite", ligne.couleurBoite);
      cocher("couleurCouvercle", ligne.couleurCouvercle);
      f.texteCouvercle.value = ligne.texteCouvercle || "";
      $('[data-role="annuler"]').hidden = index === null;
      if (choix) {
        majAffichage();
        const r = [...form.querySelectorAll('input[name="nbCartouches"]')].find((x) => x.value === choix);
        if (r) r.checked = true;
      }
    }
    majAffichage();
  }

  ouvrir(produits()[0]?.id);
  return { ouvrir, reinitialiser, get produitId() { return f.produit.value; } };
}

export function descLigne(l) {
  const parts = [];
  if (l.calibre) parts.push(l.calibre);
  if (l.couleurBoite && l.couleurCouvercle) parts.push(`boîte ${l.couleurBoite}, écriture & insert ${l.couleurCouvercle}`);
  else if (l.couleurBoite) parts.push(l.couleurBoite);
  if (l.texteCouvercle) parts.push(`« ${l.texteCouvercle} »`);
  if (l.couvercle && l.couvercle !== COUVERCLE_STANDARD) parts.push(l.couvercle.toLowerCase());
  return parts.join(" · ");
}

// Pastilles des deux couleurs d'une ligne (boîte + écriture).
export function pastillesLigne(l) {
  if (!l.couleurBoite) return "";
  return `<span class="duo-teintes">${pastille(l.couleurBoite, "pastille mini")}${l.couleurCouvercle ? pastille(l.couleurCouvercle, "pastille mini") : ""}</span>`;
}

// Détail d'une ligne sur plusieurs lignes courtes (calibre, couleurs, texte), plus facile à relire que descLigne.
export function detailLigne(l) {
  const parts = [];
  if (l.calibre) parts.push(`<span class="dl-calibre">${esc(l.calibre)}</span>`);
  if (l.couleurBoite) parts.push(`<span>Boîte ${esc(l.couleurBoite)}${l.couleurCouvercle ? ` · écriture & insert ${esc(l.couleurCouvercle)}` : ""}</span>`);
  if (l.texteCouvercle) parts.push(`<span>Sur le couvercle : « ${esc(l.texteCouvercle)} »</span>`);
  if (l.couvercle && l.couvercle !== COUVERCLE_STANDARD) parts.push(`<span>${esc(l.couvercle.toLowerCase())}</span>`);
  return parts.join("");
}

export function rendrePanier(el, lignes, { onModifier, onSupprimer, texteVide = "Ton panier est vide. Choisis une boîte ci-dessus pour commencer." } = {}) {
  if (!lignes.length) {
    el.innerHTML = `<p class="vide">${esc(texteVide)}</p>`;
    return;
  }
  const { connu, aConfirmer } = totalLignes(lignes);
  el.innerHTML = `<ul class="lignes">${lignes.map((l, i) => `
    <li class="ligne">
      ${pastillesLigne(l)}
      <div class="ligne-txt"><strong>${l.quantite} × ${esc(l.produit)}</strong>
        ${detailLigne(l)}</div>
      <div class="ligne-prix">${typeof l.prixUnitaire === "number" ? euros(l.prixUnitaire * l.quantite) : "à confirmer"}</div>
      <div class="ligne-actions">
        ${onModifier ? `<button type="button" class="btn petit" data-modifier="${i}">Modifier</button>` : ""}
        ${onSupprimer ? `<button type="button" class="btn petit discret" data-supprimer="${i}">Retirer</button>` : ""}
      </div>
    </li>`).join("")}</ul>
    <p class="total"><span>Total</span><strong>${esc(libelleTotal(connu, aConfirmer))}</strong></p>`;
  el.onclick = (e) => {
    const m = e.target.closest("[data-modifier]");
    const s = e.target.closest("[data-supprimer]");
    if (m && onModifier) onModifier(Number(m.dataset.modifier));
    if (s && onSupprimer) onSupprimer(Number(s.dataset.supprimer));
  };
}

export function lignesPourEnvoi(lignes) {
  return lignes.map(({ _produitId, ...l }) => l);
}
