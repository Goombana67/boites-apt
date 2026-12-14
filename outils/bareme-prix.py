# Barème Boîtes APT : prix d'après le poids de plastique d'une boîte complète Layer51
# (un couvercle + loquet, un fond, un insert), relevé plateau par plateau sur MakerWorld le 09/12/2026.
# Seuils (g) : < 105 → 5 € ; < 185 → 10 € ; < 265 → 15 € ; < 345 → 20 € ; < 450 → 25 € ; sinon 30 €.
# Repères vérifiés : 9 mm normale 144 g → 10 € ; .22 LR normale 159 g → 10 €.
import json, sys

def prix(g):
    for seuil, p in ((105, 5), (185, 10), (265, 15), (345, 20), (450, 25)):
        if g < seuil: return p
    return 30

# calibre id -> taille -> liste d'options (nombre, note, poids en g)
T = {
 "5-7x28": {"normale": [(50, "", 167)], "grande": [(100, "", 289)]},
 "25-acp": {"petite": [(25, "", 90)]},
 "32-acp": {"petite": [(25, "", 85)]},
 "380-acp": {"mini": [(18, "", 63)], "petite": [(25, "", 88), (50, "compacte", 105)], "normale": [(50, "", 145)], "grande": [(150, "", 271)]},
 "9-mm-9x19": {"mini": [(10, "", 63), (15, "", 68), (18, "", 63)], "petite": [(25, "", 89), (50, "compacte", 109)],
               "normale": [(50, "", 144), (60, "", 146), (72, "", 146), (108, "double compacte", 207)], "grande": [(100, "", 281), (150, "", 273)]},
 "38-super": {"normale": [(50, "", 143)], "grande": [(100, "", 267)]},
 "38-tpc": {"normale": [(50, "", 146)]},
 "357-sig": {"normale": [(50, "", 143)]},
 "357-magnum-38-special": {"petite": [(25, "", 115)], "normale": [(50, "", 193)], "grande": [(100, "", 350)]},
 "40-s-w": {"petite": [(25, "", 93), (40, "compacte", 110)], "normale": [(50, "", 153)], "grande": [(100, "", 293)]},
 "10-mm": {"petite": [(25, "", 92)], "normale": [(50, "", 162)], "grande": [(100, "", 303)]},
 "44-magnum": {"normale": [(50, "", 184)]},
 "45-acp": {"petite": [(25, "", 88)], "normale": [(50, "", 155)], "grande": [(100, "", 291)]},
 "45-colt": {"normale": [(50, "", 181)]},
 "454-casull": {"normale": [(50, "", 201)]},
 "22-lr": {"mini": [(32, "", 67)], "petite": [(25, "", 90), (36, "", 90), (49, "", 90)],
           "normale": [(50, "compacte", 113), (60, "compacte", 115), (78, "compacte", 117), (105, "", 156), (112, "", 158), (120, "", 159)],
           "grande": [(300, "", 319)]},
 "22-wmr-22-mag": {"normale": [(120, "", 201)]},
 "17-hmr": {"normale": [(120, "", 186)]},
 "17-hornet": {"normale": [(105, "", 183)]},
 "204-ruger": {"petite": [(25, "", 146)], "normale": [(50, "", 223)]},
 "223-rem-5-56": {"mini": [(10, "", 124), (15, "", 124)], "petite": [(25, "", 144), (36, "", 144)],
                  "normale": [(50, "", 225), (60, "", 222)], "grande": [(100, "", 409), (152, "", 413)]},
 "22-arc": {"normale": [(50, "", 210)]},
 "22-250": {"normale": [(50, "", 227)]},
 "22-creedmoor": {"petite": [(20, "", 153), (25, "", 153)], "normale": [(50, "", 237)], "grande": [(100, "", 426)]},
 "243-win": {"mini": [(10, "", 113)], "normale": [(50, "", 241)], "grande": [(100, "", 429)]},
 "6-mm-arc": {"normale": [(50, "", 210)]},
 "6-mm-creedmoor": {"petite": [(20, "", 153), (25, "", 153)], "normale": [(50, "", 237)], "grande": [(100, "", 426)]},
 "25-06": {"normale": [(50, "", 267)]},
 "6-5-grendel": {"mini": [(10, "", 99)], "normale": [(50, "", 213)], "grande": [(100, "", 382)]},
 "6-5-creedmoor": {"petite": [(20, "", 153), (25, "", 153)], "normale": [(50, "", 237)], "grande": [(100, "", 426)]},
 "6-5x55-se": {"petite": [(20, "", 151)]},  # absent de Layer51 : estimé comme la MINI .308
 "6-5-prc": {"petite": [(16, "", 167)], "normale": [(36, "", 249)]},
 "7-mm-08": {"normale": [(50, "", 240)]},
 "280-ackley-improved": {"normale": [(50, "", 271)]},
 "7-mm-prc": {"petite": [(16, "", 186)], "normale": [(36, "", 313)]},
 "7-mm-rem-mag": {"normale": [(40, "", 304)]},
 "7-mm-rum": {"normale": [(36, "", 336)]},
 "7-62x39": {"normale": [(50, "", 217)], "grande": [(100, "", 391)]},
 "300-blackout": {"mini": [(10, "", 119), (15, "", 119)], "petite": [(25, "", 136)], "normale": [(50, "", 216)], "grande": [(100, "", 389)]},
 "30-30": {"mini": [(10, "", 109)], "petite": [(20, "", 154), (25, "", 154)], "normale": [(50, "", 239)]},
 "308-win-7-62x51": {"mini": [(10, "", 113)], "petite": [(20, "", 151), (25, "", 151)], "normale": [(50, "", 238)], "grande": [(100, "", 409)]},
 "30-06-270": {"mini": [(10, "", 139)], "petite": [(20, "", 191)], "normale": [(50, "", 286)], "grande": [(100, "", 487)]},
 "300-win-mag": {"mini": [(8, "", 142)], "petite": [(16, "", 190)], "normale": [(40, "", 318)], "grande": [(80, "", 551)]},
 "300-prc": {"petite": [(16, "", 189)], "normale": [(36, "", 317)]},
 "300-rum": {"normale": [(36, "", 336)]},
 "7-62x54r": {"petite": [(16, "", 168)], "normale": [(36, "", 248)]},
 "303-british": {"normale": [(50, "", 273)]},
 "338-arc": {"normale": [(50, "", 202)]},
 "8-6-blackout": {"normale": [(50, "", 226)]},
 "338-win-mag": {"normale": [(40, "", 309)]},
 "35-whelen": {"normale": [(50, "", 282)]},
 "350-legend": {"mini": [(10, "", 131), (15, "", 131)], "petite": [(25, "", 150)], "normale": [(50, "", 232)]},
 "45-70": {"normale": [(36, "", 288)], "grande": [(72, "", 536)]},
 "450-bushmaster": {"mini": [(8, "", 102)], "normale": [(40, "", 258)]},
 "calibre-12": {"grande": [(15, "", 201), (30, "", 329)]},
 "calibre-16": {"grande": [(15, "", 201), (30, "", 329)]},
 "calibre-20": {"grande": [(15, "", 201), (30, "", 329)]},
 "calibre-28": {"grande": [(28, "", 204)]},
 "410": {"grande": [(36, "", 210), (72, "", 378)]},  # 72 : couvercle 82 + loquets 8 + fond 162 + insert 126
}

def texte(opts, defaut):
    parts = []
    for n, note, g in opts:
        p = prix(g)
        dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
        parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]

sortie = {}
for cid, tailles in T.items():
    cap, px = {}, {}
    for t, opts in tailles.items():
        prixs = [prix(g) for _, _, g in opts]
        defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))  # le plus fréquent, à égalité le moins cher
        px[t] = defaut
        cap[t] = texte(opts, defaut)
    sortie[cid] = {"capacites": cap, "prix": px}

if __name__ == "__main__" and (len(sys.argv) < 2 or sys.argv[1] == "json"):
    if len(sys.argv) > 1 and sys.argv[1] == "json":
        print(json.dumps(sortie, ensure_ascii=False))
    else:
        compte = {}
        for cid, tailles in T.items():
            for t, opts in tailles.items():
                for n, note, g in opts:
                    p = prix(g); compte[p] = compte.get(p, 0) + 1
                    print(f"{cid:24} {t:8} {n:>4} {note:16} {g:4} g → {p:2} €")
        print("Répartition :", dict(sorted(compte.items())))
        print("--- textes ---")
        for cid, v in sortie.items(): print(cid, v)

# --- Version 2 (09/12/2026) : un format = un prix. Le format d'une boîte suit son prix, pas le nom Layer51.
# Mini 5 € ; Petite 10 € ; Normale 15 € ; Grande 20 à 30 € (prix par calibre / nombre de cartouches).
FORMAT = {5: "mini", 10: "petite", 15: "normale", 20: "grande", 25: "grande", 30: "grande"}
ORDRE_T = ["mini", "petite", "normale", "grande"]

def v2():
    out = {}
    for cid, tailles in T.items():
        par = {}
        for t, opts in tailles.items():
            for n, note, g in opts:
                p = prix(g)
                par.setdefault(FORMAT[p], []).append((n, note, g, p))
        cap, px = {}, {}
        for f in ORDRE_T:
            if f not in par: continue
            opts = sorted(par[f], key=lambda o: (o[0], o[1]))
            # pas deux fois le même nombre sans note qui les distingue
            vus = [(n, note) for n, note, _, _ in opts]
            assert len(vus) == len(set(vus)), (cid, f, vus)
            prixs = [o[3] for o in opts]
            if f == "grande":
                defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))
                px[f] = defaut
            else:
                defaut = {"mini": 5, "petite": 10, "normale": 15}[f]
                assert all(p == defaut for p in prixs)
            parts = []
            for n, note, g, p in opts:
                dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
                parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
            cap[f] = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]
        out[cid] = {"capacites": cap, "prix": px}
    return out

if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v2":
    print(json.dumps(v2(), ensure_ascii=False))

# --- Version 3 (09/12/2026, demande de Yoann) : comme la v2, mais la boîte standard Layer51 des armes de poing
# et de la .22 (famille « petit », hors versions compactes) reste une Normale petit calibre, à son prix de 10 €.
# Formats : Mini 5 € ; Petite 10 € ; Normale petit calibre 10 à 15 € ; Normale gros calibre 15 € ; Grande 20 à 30 €.
PETIT = {"5-7x28", "25-acp", "32-acp", "380-acp", "9-mm-9x19", "38-super", "38-tpc", "357-sig", "357-magnum-38-special",
         "40-s-w", "10-mm", "44-magnum", "45-acp", "45-colt", "454-casull", "22-lr", "22-wmr-22-mag", "17-hmr"}
PRIX_PRODUIT = {"mini": 5, "petite": 10, "normale": 15}

def format_v3(cid, t_layer51, note, p):
    if cid in PETIT and t_layer51 == "normale" and "compacte" not in note and p == 10:
        return "normale"
    return FORMAT[p]

def v3():
    out = {}
    for cid, tailles in T.items():
        par = {}
        for t, opts in tailles.items():
            for n, note, g in opts:
                p = prix(g)
                par.setdefault(format_v3(cid, t, note, p), []).append((n, note, g, p))
        cap, px = {}, {}
        for f in ORDRE_T:
            if f not in par: continue
            opts = sorted(par[f], key=lambda o: (o[0], o[1]))
            vus = [(n, note) for n, note, _, _ in opts]
            assert len(vus) == len(set(vus)), (cid, f, vus)
            prixs = [o[3] for o in opts]
            if f == "grande" or (f == "normale" and cid in PETIT):
                defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))
                px[f] = defaut
            else:
                defaut = PRIX_PRODUIT[f]
                assert all(p == defaut for p in prixs), (cid, f, prixs)
            parts = []
            for n, note, g, p in opts:
                dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
                parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
            cap[f] = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]
        out[cid] = {"capacites": cap, "prix": px}
    return out

if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v3":
    print(json.dumps(v3(), ensure_ascii=False))

# --- Version 4 (09/12/2026, demande de Yoann) : comme la v3, plus « le plus gros nombre de cartouches paie 5 € de plus ».
# Dans une même taille d'un calibre, quand plusieurs nombres de cartouches sont au même prix (le prix de base de la taille),
# le plus gros de ces nombres prend 5 € de plus, sans dépasser le haut de la fourchette de la taille (30 € au plus).
# Fourchettes : Mini 5 ; Petite 10 ; Normale gros calibre 15 (prix fixes, donc jamais touchés) ;
# Normale petit calibre 10 à 15 ; Grande 20 à 30. Les nombres déjà plus chers (ex. 9 mm 108 double compacte) ne bougent pas.
PLAFOND = {"mini": 5, "petite": 10, "normale-petit": 15, "normale-gros": 15, "grande": 30}

def plafond(cid, f):
    return PLAFOND[(f + ("-petit" if cid in PETIT else "-gros")) if f == "normale" else f]

def options_v4():
    """{(calibre, format): [(nombre, note, poids, prix)]} après la règle du plus gros nombre."""
    par = {}
    for cid, tailles in T.items():
        for t, opts in tailles.items():
            for n, note, g in opts:
                p = prix(g)
                par.setdefault((cid, format_v3(cid, t, note, p)), []).append([n, note, g, p])
    for (cid, f), opts in par.items():
        base = min(o[3] for o in opts)
        meme = [o for o in opts if o[3] == base]
        if len({o[0] for o in meme}) >= 2:
            gros = max(meme, key=lambda o: o[0])
            if base + 5 <= min(plafond(cid, f), 30):
                gros[3] = base + 5
    return {k: [tuple(o) for o in v] for k, v in par.items()}

def v4():
    par = options_v4()
    out = {}
    for cid in T:
        cap, px = {}, {}
        for f in ORDRE_T:
            if (cid, f) not in par: continue
            opts = sorted(par[(cid, f)], key=lambda o: (o[0], o[1]))
            prixs = [o[3] for o in opts]
            if f == "grande" or (f == "normale" and cid in PETIT):
                defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))
                px[f] = defaut
            else:
                defaut = PRIX_PRODUIT[f]
                assert all(p == defaut for p in prixs), (cid, f, prixs)
            parts = []
            for n, note, g, p in opts:
                dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
                parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
            cap[f] = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]
        out[cid] = {"capacites": cap, "prix": px}
    return out

if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v4":
    print(json.dumps(v4(), ensure_ascii=False))
if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "diff":
    a, b = v3(), v4()
    for cid in T:
        if a[cid] != b[cid]: print(cid, "\n  avant :", a[cid], "\n  après :", b[cid])

# --- Version 5 (09/12/2026, demande de Florian via Yoann) : toutes les Boîtes normales petit calibre à 10 €,
# quel que soit le nombre de cartouches (9 mm 50/60/72/108, .22 LR 105/112/120, .357/.38, .454, .22 WMR, .17 HMR…).
# La règle du plus gros nombre (+5 €) ne reste vraie que pour la Grande.
def options_v5():
    par = options_v4()
    for (cid, f), opts in par.items():
        if f == "normale" and cid in PETIT:
            par[(cid, f)] = [(n, note, g, 10) for n, note, g, _ in opts]
    return par

def textes(par):
    out = {}
    for cid in T:
        cap, px = {}, {}
        for f in ORDRE_T:
            if (cid, f) not in par: continue
            opts = sorted(par[(cid, f)], key=lambda o: (o[0], o[1]))
            prixs = [o[3] for o in opts]
            if f == "grande" or (f == "normale" and cid in PETIT):
                defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))
                px[f] = defaut
            else:
                defaut = PRIX_PRODUIT[f]
                assert all(p == defaut for p in prixs), (cid, f, prixs)
            parts = []
            for n, note, g, p in opts:
                dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
                parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
            cap[f] = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]
        out[cid] = {"capacites": cap, "prix": px}
    return out

def v5():
    return textes(options_v5())

if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v5":
    print(json.dumps(v5(), ensure_ascii=False))
if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "diff5":
    a, b = v4(), v5()
    for cid in T:
        if a[cid] != b[cid]: print(cid, "\n  avant :", a[cid], "\n  après :", b[cid])

# --- Version 6 (09/12/2026, demande de Yoann et Florian ; remplace la v4 et complète la v5) :
# 1) Même coque (couvercle + fond Layer51), seul l'insert change → même prix, celui de la boîte de base (le moins cher).
#    Coques relevées le 09/12 sur MakerWorld (nom du fond : P = Pocket, M = MINI, SC = Compact, S = standard,
#    DC = Double Compact, D = Double ; T1…T7 = hauteur). Ex. 9 mm Grande 100 et 150 : même fond D-T1 → 20 € tous les deux ;
#    .223 Grande 100 et 152 : même fond D-T4 → 25 € tous les deux.
# 2) Fusil de chasse : chez Layer51, la coque est la même pour le 12, le 16 et le 20 (seul l'insert change) ; c'est la
#    longueur de cartouche qui change la hauteur du fond (2¾" = 70 mm, 3" = 76 mm Magnum, 3½" = 89 mm Super Magnum ;
#    .410 : 2½" = 63 mm, 3" = 76 mm). Le client choisit sa longueur. Grande 30 cartouches : 70 mm 20 €, 76 mm 25 €,
#    89 mm 30 € (choix de Yoann) ; .410 72 : 63 mm 25 €, 76 mm 30 €. Normale (15 cartouches, .410 36, calibre 28) : 15 €.
# 3) Normale petit calibre : 10 € pour tous (v5). Mini 5, Petite 10, Normale gros 15 : prix uniques, comme avant.
L70, L76, L89, L63 = "70 mm", "Magnum 76 mm", "Super Magnum 89 mm", "63 mm"
FUSIL = {  # poids = couvercle + loquet(s) + insert + fond (g)
 "calibre-12": {"normale": [(15, L70, 203), (15, L76, 215), (15, L89, 227)], "grande": [(30, L70, 333), (30, L76, 351), (30, L89, 369)]},
 "calibre-16": {"normale": [(15, L70, 206), (15, L76, 218), (15, L89, 230)], "grande": [(30, L70, 335), (30, L76, 353), (30, L89, 371)]},
 "calibre-20": {"normale": [(15, L70, 206), (15, L76, 218), (15, L89, 230)], "grande": [(30, L70, 337), (30, L76, 355), (30, L89, 373)]},
 "calibre-28": {"normale": [(28, L70, 206), (28, L76, 218)]},
 "410": {"normale": [(36, L63, 212), (36, L76, 224)], "grande": [(72, L63, 382), (72, L76, 400)]},
}
PRIX_LONGUEUR = {("grande", L70): 20, ("grande", L76): 25, ("grande", L89): 30}
PRIX_LONGUEUR_410 = {("grande", L63): 25, ("grande", L76): 30}
# Coques partagées (calibre, nombre) → fond Layer51, pour les tailles à plusieurs nombres de cartouches.
COQUE = {("9-mm-9x19", 100): "D-T1", ("9-mm-9x19", 150): "D-T1", ("223-rem-5-56", 100): "D-T4", ("223-rem-5-56", 152): "D-T4"}

def options_v6():
    par = {}
    for cid, tailles in {**T, **FUSIL}.items():
        for t, opts in tailles.items():
            for n, note, g in opts:
                p = prix(g)
                f = "normale" if cid in FUSIL and t == "normale" else format_v3(cid, t, note, p)
                if cid in FUSIL and t == "grande":
                    f = "grande"
                    p = (PRIX_LONGUEUR_410 if cid == "410" else PRIX_LONGUEUR)[("grande", note)]
                if f == "normale" and cid in PETIT: p = 10
                if f == "normale" and cid not in PETIT: p = 15
                par.setdefault((cid, f), []).append([n, note, g, p])
    for (cid, f), opts in par.items():  # même coque → prix de la boîte de base
        coques = {}
        for o in opts:
            k = COQUE.get((cid, o[0]))
            if k: coques.setdefault(k, []).append(o)
        for liste in coques.values():
            base = min(o[3] for o in liste)
            for o in liste: o[3] = base
    return {k: [tuple(o) for o in v] for k, v in par.items()}

def v6():
    par = options_v6()
    out = {}
    for cid in {**T, **FUSIL}:
        cap, px = {}, {}
        for f in ORDRE_T:
            if (cid, f) not in par: continue
            opts = par[(cid, f)]
            if cid not in FUSIL: opts = sorted(opts, key=lambda o: (o[0], o[1]))
            prixs = [o[3] for o in opts]
            if f == "grande" or (f == "normale" and cid in PETIT):
                defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))
                px[f] = defaut
            else:
                defaut = PRIX_PRODUIT[f]
                assert all(p == defaut for p in prixs), (cid, f, prixs)
            parts = []
            for n, note, g, p in opts:
                dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
                parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
            cap[f] = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]
        out[cid] = {"capacites": cap, "prix": px}
    return out

if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v6":
    print(json.dumps(v6(), ensure_ascii=False))
if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "diff6":
    a, b = v5(), v6()
    for cid in {**T, **FUSIL}:
        if a.get(cid) != b.get(cid): print(cid, "\n  avant :", a.get(cid), "\n  après :", b.get(cid))

# --- Version 7 (09/12/2026, remarques de Florian ; remplace le classement par poids des v2 à v6) :
# LA TAILLE SUIT LA COQUE LAYER51 (couvercle + fond), PAS LE POIDS. Florian : « la .45-70 36 cartouches est la même
# taille que les autres boîtes normales » ; « tous les gros calibres 36, 40 cartouches, c'est boîte normale gros calibre ».
# Coques relues sur MakerWorld le 09/12 (nom du fond) : P / P_15 = Pocket → Mini 5 € ; M = MINI → Petite 10 € ;
# C = Compact → Petite 10 € (choix de Yoann, v7.9) ; S = standard → Normale (petit calibre 10 €, gros calibre et chasse 15 €) ;
# DC = Double Compact (9 mm 108) → Normale petit calibre 10 € ; D = Double → Grande 20 à 30 € (prix selon le poids,
# même coque = même prix, fusil selon la longueur : règles de la v6, inchangées).
# Dans T, la clé de taille est déjà la coque Layer51, sauf les compactes (note « compacte ») et la double compacte.
T["350-legend"]["petite"] = [(20, "", 147), (25, "", 150)]  # la MINI 350 Legend a aussi un insert de 20

def taille_v7(t, note):
    if note == "compacte": return "petite"
    if note == "double compacte": return "normale"
    return t

def options_v7():
    v6 = options_v6()
    par = {}
    for cid, tailles in T.items():
        if cid in FUSIL: continue
        for t, opts in tailles.items():
            for n, note, g in opts:
                f = taille_v7(t, note)
                if f == "grande":
                    p = [o for o in v6.get((cid, "grande"), []) if o[0] == n and o[1] == note]
                    p = p[0][3] if p else prix(g)
                elif f == "normale":
                    p = 10 if cid in PETIT else 15
                else:
                    p = PRIX_PRODUIT[f]
                par.setdefault((cid, f), []).append((n, note, g, p))
    for (cid, f), opts in v6.items():  # fusil de chasse : comme la v6
        if cid in FUSIL: par[(cid, f)] = opts
    return par

def v7():
    par = options_v7()
    out = {}
    for cid in {**T, **FUSIL}:
        cap, px = {}, {}
        for f in ORDRE_T:
            if (cid, f) not in par: continue
            opts = par[(cid, f)]
            if cid not in FUSIL: opts = sorted(opts, key=lambda o: (o[0], o[1]))
            prixs = [o[3] for o in opts]
            if f == "grande" or (f == "normale" and cid in PETIT):
                defaut = max(set(prixs), key=lambda v: (prixs.count(v), -v))
                px[f] = defaut
            else:
                defaut = PRIX_PRODUIT[f]
                assert all(p == defaut for p in prixs), (cid, f, prixs)
            parts = []
            for n, note, g, p in opts:
                dedans = [x for x in (note, f"{p} €" if p != defaut else "") if x]
                parts.append(f"{n} ({', '.join(dedans)})" if dedans else str(n))
            cap[f] = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " ou " + parts[-1]
        out[cid] = {"capacites": cap, "prix": px}
    return out

if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v7":
    print(json.dumps(v7(), ensure_ascii=False))
if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "diff7":
    a, b = v6(), v7()
    for cid in {**T, **FUSIL}:
        if a.get(cid) != b.get(cid): print(cid, "\n  avant :", a.get(cid), "\n  après :", b.get(cid))

# --- Compléments du 09/12/2026 (demande de Yoann : « ajoute les boîtes qui manquent ») : inserts Layer51 oubliés,
# relevés plateau par plateau. Même coque qu'une boîte déjà vendue → même taille et même prix que celle-ci.
#   .22 LR Double (fond D-T1) : inserts 2×105 = 210, 4×56 = 224, 2×120 = 240, 316 (en plus du 300)
#   .380 Double (D-T1) : 2×50 = 100 (en plus du 150)      .45 ACP Double (D-T1) : 2×44 = 88 (en plus du 100)
#   .45 ACP standard (S-T1) : insert 44 (en plus du 50)   .223 Double (D-T4) : 2×60 = 120 (en plus du 100 et 152)
AJOUTS = [("22-lr", "grande", 210, 301, 300), ("22-lr", "grande", 224, 271, 300), ("22-lr", "grande", 240, 307, 300),
          ("22-lr", "grande", 316, 257, 300), ("380-acp", "grande", 100, 282, 150), ("45-acp", "grande", 88, 295, 100),
          ("45-acp", "normale", 44, 159, 50), ("223-rem-5-56", "grande", 120, 424, 100)]
for cid, t, n, g, _ in AJOUTS:
    T[cid][t] = sorted(T[cid][t] + [(n, "", g)])
_options_v7_base = options_v7
def options_v7():
    par = _options_v7_base()
    for cid, t, n, g, ref in AJOUTS:  # prix de la boîte de référence, même coque
        opts = par[(cid, t)]
        p_ref = next(o[3] for o in opts if o[0] == ref and o[1] == "")
        par[(cid, t)] = [(o[0], o[1], o[2], p_ref) if o[0] == n and o[1] == "" else o for o in opts]
    return par
if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "v7b":
    print(json.dumps(v7(), ensure_ascii=False))

# --- 10/12/2026 (Yoann) : modèles 3D faits par Yoann et Florian, absents de Layer51, déjà vendus (commandes C5HJ, GX7H).
# 6,5×55 SE : Normale 50 (en plus de la Petite 20) ; 6,5×47 Lapua : Normale 50 (calibre perdu lors du passage au
# catalogue du Google Form le 08/12, recréé). Poids non relevés (prix fixe de la Normale gros calibre, 15 €) : estimés comme la .308.
T["6-5x55-se"]["normale"] = [(50, "", 238)]
T["6-5x47-lapua"] = {"normale": [(50, "", 238)]}

# --- 10/12/2026 (Yoann) : modèles retirés du catalogue. 9 mm Normale 108 (double compacte) supprimée ;
# .22 LR Grande : seul le modèle de 300 cartouches a été trouvé, les inserts 210, 224, 240 et 316 sont retirés.
T["9-mm-9x19"]["normale"] = [o for o in T["9-mm-9x19"]["normale"] if o[0] != 108]
T["22-lr"]["grande"] = [o for o in T["22-lr"]["grande"] if o[0] == 300]

# --- 14/12/2026 (Yoann) : .222 Rem ajouté, mêmes boîtes, contenances et prix que le .223 Rem (recopie demandée).
import copy as _copy
T["222-rem"] = _copy.deepcopy(T["223-rem-5-56"])
COQUE[("222-rem", 100)] = COQUE[("222-rem", 152)] = "D-T4"
AJOUTS.append(("222-rem", "grande", 120, 424, 100))
