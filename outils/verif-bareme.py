# Contrôle du barème v6 contre le site en ligne.
# Entrée : liste « calibre|taille|nombre|note|prix » séparée par « ; », lue sur le site (Firestore + optionsContenance de js/commun.js).
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import importlib; bareme = importlib.import_module('bareme-prix')
live = [x for x in sys.stdin.read().strip().strip('"').split(";") if x]
L = {}
for x in live:
    c, f, n, note, p = x.split("|"); L[(c, f, n, note)] = int(p.replace("€", "").strip())
E = {}
for (c, f), opts in bareme.options_v6().items():
    for n, note, g, p in opts:
        E[(c, f, str(n), note)] = p
print("1) en ligne :", len(L), "| attendu :", len(E), "| absents :", sorted(set(E) - set(L)), "| en trop :", sorted(set(L) - set(E)))
print("   prix différents :", [(k, L[k], E[k]) for k in E if k in L and L[k] != E[k]])
