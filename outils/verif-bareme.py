import sys; sys.path.insert(0,'.'); import bareme
live=sys.stdin.read().strip().strip('"').split(";")
L={}
for x in live:
    c,f,n,p=x.split("|"); L[(c,f,n)]=int(p.replace("€","").strip())
E={}
for c,ts in bareme.T.items():
    for t,opts in ts.items():
        for n,note,g in opts:
            p=bareme.prix(g); E[(c,bareme.FORMAT[p],f"{n}{'c' if 'compacte' in note else ''}")]=(p,g,t)
print("1) en ligne:",len(L),"attendu:",len(E),"| absents:",sorted(set(E)-set(L)),"| en trop:",sorted(set(L)-set(E)))
print("   prix différents:",[(k,L[k],E[k][0]) for k in E if k in L and L[k]!=E[k][0]])
# 2) fourchettes : aucun format plus grand moins cher qu'un plus petit
par={}
for (c,f,n),p in L.items(): par.setdefault(f,[]).append(p)
ordre=["mini","petite","normale","grande"]
for f in ordre: print(f"2) {f:8} {min(par[f])} à {max(par[f])} €  ({len(par[f])} choix)")
print("   ordre respecté :", all(max(par[a])<min(par[b]) for a,b in zip(ordre,ordre[1:])))
# 3) poids : chaque format couvre une plage de poids sans chevauchement
pw={}
for k,(p,g,t) in E.items(): pw.setdefault(k[1],[]).append(g)
for f in ordre: print(f"3) {f:8} {min(pw[f])} à {max(pw[f])} g")
print("   poids sans chevauchement :", all(max(pw[a])<min(pw[b]) for a,b in zip(ordre,ordre[1:])))
print("   repères : 9 mm 50 =",L[('9-mm-9x19','petite','50')],"€ ; .22 LR 120 =",L[('22-lr','petite','120')],"€ ; 30 € :",[k for k,v in L.items() if v==30])
