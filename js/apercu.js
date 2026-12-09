// Aperçu du couvercle (vue de dessus) et teintes des filaments. Module sans dépendance : testable hors navigateur.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Teintes approximatives des filaments (pastilles et aperçu). Couleur inconnue : null.
const TEINTES = {
  "noir": "#161616", "noir anthracite": "#3a3d40", "gris clair": "#c4c6c8", "gris": "#8e9194", "argent brillant": "#c9ccd1",
  "blanc": "#f7f7f5", "blanc ivoire": "#efe8d6", "crème / beige": "#dccfa9", "rouge": "#c1272d", "rouge bonbon brillant": "#d7263d",
  "rouge pailleté": "#a8202a", "rose": "#f08bb0", "rose lait": "#f2c6cf", "orange": "#f26b1d", "orange citrouille": "#e8771e",
  "abricot": "#f4a261", "jaune": "#f2c418", "or brillant": "#d4a937", "or pailleté": "#b8902c", "vert menthe": "#9fd8b5",
  "vert foncé": "#2f5a2c", "turquoise": "#2bb3b1", "bleu": "#1f57b8", "bleu clair": "#7fb3e6", "bleu brillant": "#2a6fe0",
  "bleu cobalt": "#0047ab", "bleu glacier": "#bfe1ef", "bleu bébé": "#a9cdf0", "violet": "#6a3fa0", "lilas": "#b9a2d8",
  "brun désert": "#8a7d55", "marron cuivré": "#8f4f2b", "marron foncé": "#4a2e1f", "marron": "#6b4226", "caramel": "#b07a3c",
  "marron latte": "#a07f62", "vert kaki": "#6b6a3a", "beige": "#d6c4a0", "bois": "#9a6b3f",
};
// Teintes définies dans les réglages (couleurs Bambu Lab) : prioritaires sur la table ci-dessus.
let teintesReglages = {};
export function definirTeintes(map) {
  teintesReglages = {};
  for (const [k, v] of Object.entries(map || {})) teintesReglages[k.toLowerCase().trim()] = v;
}
export function teinte(nom) {
  const k = String(nom || "").replace(/^Autre : /, "").toLowerCase().trim();
  return teintesReglages[k] || TEINTES[k] || null;
}
export const estPaillete = (nom) => /paillet/i.test(nom || "");
export const estBrillant = (nom) => /brillant/i.test(nom || "");
export function estClair(hex) {
  if (!hex) return true;
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 160;
}
export function pastille(nom, classe = "pastille") {
  const h = teinte(nom);
  const cl = [classe, h ? "" : "inconnue", estPaillete(nom) ? "paillete" : "", estBrillant(nom) ? "brillant" : "", h && estClair(h) ? "claire" : ""].filter(Boolean).join(" ");
  return `<span class="${cl}" style="${h ? `--teinte:${h}` : ""}" aria-hidden="true"></span>`;
}

// Libellé court du calibre, comme sur les couvercles : « 308 », « 22LR », « 357 MAG », « 12GA »…
export function etiquetteCalibre(nom) {
  let t = String(nom || "").split(" · ")[0].replace(/^Autre : /, "").split(" / ")[0].replace(/\s*\(.*\)\s*$/, "").trim();
  const chasse = t.match(/^Calibre (\d+)$/i);
  if (chasse) return chasse[1] + "GA";
  t = t.replace(/^\./, "").replace(/\s+(Win|Rem)$/i, "").replace(/\s*Magnum$/i, " MAG").replace(/\s+LR$/i, "LR").replace(/\s+mm$/i, "MM");
  return t.toUpperCase();
}

// Silhouettes au trait, dessinées dans une boîte de 100 de haut centrée sur x = 0 (pointe en haut, culot en bas).
const MUNITIONS = {
  // Carabine : ogive, collet, épaulement, corps légèrement conique, gorge d'extraction, culot.
  carabine: {
    demiLargeur: 9,
    trace: "M0 0C1.4 3 4.6 13 4.6 25L4.6 31L5.3 31L5.3 39L8.4 47L8.8 88L7 90L7 93L8.8 95L8.8 100L-8.8 100L-8.8 95L-7 93L-7 90L-8.8 88L-8.4 47L-5.3 39L-5.3 31L-4.6 31L-4.6 25C-4.6 13 -1.4 3 0 0Z",
    details: "M-5.3 31H5.3M-8.8 95H8.8",
  },
  // Arme de poing : balle à bout rond, étui droit, gorge.
  poing: {
    demiLargeur: 15.5,
    trace: "M0 0C8 0 14 16 14 42L15.5 42L15.5 89L13 91.5L13 95L15.5 96.5L15.5 100L-15.5 100L-15.5 96.5L-13 95L-13 91.5L-15.5 89L-15.5 42L-14 42C-14 16 -8 0 0 0Z",
    details: "M-15.5 42H15.5",
  },
  // Revolver : étui droit à bourrelet.
  revolver: {
    demiLargeur: 18,
    trace: "M-4.5 0L4.5 0C9 3 13.5 14 13.5 36L15 36L15 93L18 93L18 100L-18 100L-18 93L-15 93L-15 36L-13.5 36C-13.5 14 -9 3 -4.5 0Z",
    details: "M-15 36H15",
  },
  // Percussion annulaire (.22 LR) : balle à rainures, étui fin, bourrelet.
  annulaire: {
    demiLargeur: 13,
    trace: "M0 0C5 0 9.5 10 9.5 26L9.5 40L10.5 40L10.5 93L13 94.5L13 100L-13 100L-13 94.5L-10.5 93L-10.5 40L-9.5 40L-9.5 26C-9.5 10 -5 0 0 0Z",
    details: "M-9.5 30.5H9.5M-9.5 35H9.5M-10.5 40H10.5",
  },
  // Fusil de chasse : douille à nervures, culot laiton.
  chasse: {
    demiLargeur: 16,
    trace: "M-14 6Q-14 0 -8 0L8 0Q14 0 14 6L14 72L14.5 72L14.5 95L16 95L16 100L-16 100L-16 95L-14.5 95L-14.5 72L-14 72Z",
    details: "M-7 12V64M0 12V64M7 12V64M-14.5 72H14.5M-14.5 80H14.5M-14.5 95H14.5",
  },
};
export function typeMunition(nomCalibre, famille) {
  const n = String(nomCalibre || "").split(" · ")[0].toLowerCase();
  if (/hornet/.test(n)) return "carabine";
  if (famille === "chasse" || /^calibre \d+|\bga\b|\.410/.test(n)) return "chasse";
  if (/22 ?lr|hmr|wmr|\.17\b|17 hmr/.test(n)) return "annulaire";
  if (famille === "petit") return /357|\.38|\b38 sp|\.44|45 colt|454/.test(n) ? "revolver" : "poing";
  return "carabine";
}

// Formes de couvercle (largeur, hauteur) d'après les boîtes réelles.
const FORMES = {
  mini: { l: 150, h: 138, croix: false, fermoirs: 1, munition: false },
  petite: { l: 172, h: 164, croix: true, fermoirs: 1, munition: true },
  normale: { l: 140, h: 252, croix: true, fermoirs: 1, munition: true },
  grande: { l: 228, h: 196, croix: true, fermoirs: 2, munition: true },
  libre: { l: 184, h: 150, croix: true, fermoirs: 1, munition: false },
};
export function formeDuProduit(id) {
  if (/^mini/.test(id)) return "mini";
  if (/^normale/.test(id)) return "normale";
  if (/^grande/.test(id)) return "grande";
  if (/^petite/.test(id)) return "petite";
  if (/mesure/.test(id)) return "libre";
  return "petite";
}

function croix(x, y) {
  return `<path d="M${x - 6} ${y}h12M${x} ${y - 6}v12" stroke-width="4" stroke-linecap="round"/>`;
}

export function apercuCouvercle({ forme = "petite", couleurBoite, couleurEncre, calibre, famille, texte } = {}) {
  const F = FORMES[forme] || FORMES.petite;
  const fond = teinte(couleurBoite) || "#c9ccc4";
  const encre = teinte(couleurEncre) || (estClair(fond) ? "#2f5a2c" : "#efe8d6");
  const sombre = estClair(fond) ? "rgba(0,0,0,.16)" : "rgba(0,0,0,.28)";
  const X = 10, Y = 12, L = F.l, H = F.h, W = L + 20, HT = H + 26;
  const cx = X + L / 2;
  const etiquette = etiquetteCalibre(calibre);
  const perso = esc(String(texte || "").toUpperCase()).slice(0, 18);
  const avecCalibre = F.munition !== false || forme === "mini";
  const montrerCalibre = forme !== "libre";

  // Empilement vertical : pseudo, munition, calibre.
  const tCal = forme === "mini" ? Math.min(40, (L - 30) / Math.max(etiquette.length, 3) * 1.6) : Math.min(26, (L - 34) / Math.max(etiquette.length, 3) * 1.55);
  const tPerso = forme === "libre" && !montrerCalibre ? 24 : 14;
  const zoneHaut = Y + 20, zoneBas = Y + H - 20;
  const hPerso = perso ? tPerso + 8 : 0;
  const hCal = montrerCalibre ? tCal + 6 : 0;
  const m = MUNITIONS[typeMunition(calibre, famille)];
  let hMun = F.munition ? zoneBas - zoneHaut - hPerso - hCal - 10 : 0;
  if (F.munition) hMun = Math.min(hMun, (L - 40) / (2 * m.demiLargeur) * 100, forme === "normale" ? 150 : 110);
  const total = hPerso + hMun + (hMun ? 10 : 0) + hCal;
  let y = zoneHaut + (zoneBas - zoneHaut - total) / 2;

  const morceaux = [];
  if (perso) { morceaux.push(`<text x="${cx}" y="${y + tPerso * 0.82}" font-size="${tPerso}" letter-spacing="2.5">${perso}</text>`); y += hPerso; }
  if (hMun > 0) {
    const s = hMun / 100;
    morceaux.push(`<g transform="translate(${cx} ${y}) scale(${s.toFixed(3)})" fill="none" stroke="${encre}" stroke-width="${(2.2 / s).toFixed(2)}" stroke-linejoin="round"><path d="${m.trace}"/><path d="${m.details}"/></g>`);
    y += hMun + 10;
  }
  if (montrerCalibre && avecCalibre) morceaux.push(`<text x="${cx}" y="${y + tCal * 0.82}" font-size="${tCal.toFixed(1)}" letter-spacing="1.5">${esc(etiquette || "CALIBRE")}</text>`);

  const charnieres = [0.3, 0.7].map((p) => `<rect x="${X + L * p - 12}" y="${Y - 8}" width="24" height="14" rx="3"/>`).join("");
  const fermoirs = (F.fermoirs === 2 ? [0.28, 0.72] : [0.5]).map((p) => `<path d="M${X + L * p - 26} ${Y + H - 4}h52v10a8 8 0 0 1-8 8h-36a8 8 0 0 1-8-8z"/>`).join("");
  const paillettes = estPaillete(couleurBoite)
    ? `<g fill="#fff" opacity=".35">${Array.from({ length: Math.round(L * H / 700) }, (_, i) => `<circle cx="${X + ((i * 47) % L)}" cy="${Y + ((i * 29) % H)}" r="${i % 3 ? 0.8 : 1.3}"/>`).join("")}</g>` : "";
  const brillance = estBrillant(couleurBoite) ? `<rect x="${X}" y="${Y}" width="${L}" height="${H}" rx="22" fill="url(#reflet)"/>` : "";

  return `<svg viewBox="0 0 ${W} ${HT}" role="img" aria-label="Aperçu du couvercle" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="reflet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <g fill="${fond}" stroke="rgba(0,0,0,.28)" stroke-width="1.5">${charnieres}${fermoirs}</g>
  <rect x="${X}" y="${Y}" width="${L}" height="${H}" rx="22" fill="${fond}" stroke="rgba(0,0,0,.28)" stroke-width="1.5"/>
  ${paillettes}${brillance}
  ${F.croix ? `<g stroke="${sombre}">${croix(X + 20, Y + 20)}${croix(X + L - 20, Y + 20)}${croix(X + 20, Y + H - 20)}${croix(X + L - 20, Y + H - 20)}</g>` : ""}
  <g fill="${encre}" font-family="Barlow, 'Arial Narrow', sans-serif" font-weight="700" text-anchor="middle">${morceaux.join("")}</g>
</svg>`;
}
