# Contrôle du barème v3 contre le site en ligne (liste « calibre|format|nombre[c]|prix » séparée par « ; »).
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import importlib; bareme = importlib.import_module('bareme-prix')
live = sys.stdin.read().strip().strip('"').split(";")
L = {}
for x in live:
    c, f, n, p = x.split("|"); L[(c, f, n)] = int(p.replace("€", "").strip())
E = {}
for c, ts in bareme.T.items():
    for t, opts in ts.items():
        for n, note, g in opts:
            p = bareme.prix(g); E[(c, bareme.format_v3(c, t, note, p), f"{n}{'c' if 'compacte' in note else ''}")] = p
print("1) en ligne :", len(L), "| attendu :", len(E), "| absents :", sorted(set(E) - set(L)), "| en trop :", sorted(set(L) - set(E)))
print("   prix différents :", [(k, L[k], E[k]) for k in E if k in L and L[k] != E[k]])
fmt = lambda c, f: (f + ("-petit" if c in bareme.PETIT else "-gros")) if f == "normale" else f
par = {}
for (c, f, n), p in L.items(): par.setdefault(fmt(c, f), []).append(p)
ordre = ["mini", "petite", "normale-petit", "normale-gros", "grande"]
for f in ordre: print(f"2) {f:14} {min(par[f])} à {max(par[f])} €  ({len(par[f])} choix)")
print("   aucun format plus grand moins cher :", all(max(par[a]) <= min(par[b]) for a, b in [("mini", "petite"), ("petite", "normale-petit"), ("petite", "normale-gros"), ("normale-petit", "grande"), ("normale-gros", "grande")]))
print("   repères : 9 mm 50 =", L[('9-mm-9x19', 'normale', '50')], "€ ; .22 LR 120 =", L[('22-lr', 'normale', '120')], "€ ; 30 € :", [k for k, v in L.items() if v == 30])
