# Aperçu local de l'admin et de la page de commande, sans Firebase, avec des données inventées.
# Usage : python3 outils/maquette/rendu.py '[["nom","admin.html",390,844,"script JS optionnel"]]'
# Captures dans outils/maquette/captures/ (non versionnées). Besoin : pip install playwright ; playwright install chromium.
import json, sys, os, shutil, threading, http.server, functools
from playwright.sync_api import sync_playwright
ici = os.path.dirname(os.path.abspath(__file__))
racine = os.path.abspath(os.path.join(ici, "..", ".."))
sortie = os.path.join(ici, "captures"); os.makedirs(sortie, exist_ok=True)
cat = json.load(open(f"{racine}/docs/catalogue-depart.json"))
def L(prod, cal, q, b, e, st, imp, t=""):
    return dict(produit=prod, calibre=cal, quantite=q, couleurBoite=b, couleurCouvercle=e, couvercle="Calibre + silhouette de munition", texteCouvercle=t, prixUnitaire=10, statut=st, imprimeur=imp)
ts = lambda h: {"seconds": 1765230000 + h * 3600}
cmds = [
 dict(id="K7MX", numero="K7MX", creeLe=ts(5), client=dict(nom="Client Un", telephone="0600000001"), lignes=[L("Petite boîte","‌.308 Win / 7,62×51".replace("‌",""),2,"Vert foncé","Sable désert","En cours","Yoann","XENO"), L("Mini boîte",".22 LR",1,"Noir","Orange","À faire","Florian")], precisions="", totalConnu=25, aConfirmer=False, livree=False, payee=False, archivee=False, commentaireInterne="", source="site"),
 dict(id="P2QR", numero="P2QR", creeLe=ts(3), client=dict(nom="Client Deux", telephone="0600000002"), lignes=[L("Boîte normale – gros calibre",".223 Rem / 5,56",1,"Sable désert","Vert foncé","À faire","Yoann"), L("Grande boîte","Calibre 12",1,"Bronze","Noir","À faire","")], precisions="", totalConnu=35, aConfirmer=True, livree=False, payee=False, archivee=False, commentaireInterne="", source="site"),
 dict(id="Z9TT", numero="Z9TT", creeLe=ts(1), client=dict(nom="Client Trois", telephone=""), lignes=[L("Boîte normale – petit calibre","9 mm (9×19)",3,"Bleu","Blanc","Fait","Florian")], precisions="", totalConnu=30, aConfirmer=False, livree=True, payee=False, archivee=False, commentaireInterne="", source="saisie manuelle"),
]
cmds[0]["receptionnee"] = True; cmds[0]["email"] = "client.un@example.com"
cmds[0]["prevenuReception"] = dict(le=ts(4), par="Yoann", via="SMS")
cmds[1]["receptionnee"] = True
cmds[2].update(livree=False, receptionnee=True, receptionneeLe=ts(1), receptionneePar="Yoann", prevenuReception=dict(le=ts(1), par="Yoann", via="de vive voix"))
cmds.append(dict(id="F4DE", numero="F4DE", creeLe=ts(0), client=dict(nom="Client Quatre", telephone="0600000004"), lignes=[L("Mini boîte",".22 LR",1,"Noir","Orange","Fait","Yoann")], precisions="", totalConnu=10, aConfirmer=False, livree=True, payee=True, archivee=False, commentaireInterne="", source="site"))
suivis = [dict(id="K7MX", etape="en-cours", lignes=[dict(produit="Petite boîte", calibre=".308 Win", quantite=2, statut="En cours"), dict(produit="Mini boîte", calibre=".22 LR", quantite=1, statut="Fait")])]
D = dict(produits=cat["produits"], calibres=cat["calibres"], commandes=cmds, suivi=suivis, bibliotheque=[dict(id="ph1", miniature="img/produits/normale-308.jpg", produit="Boîte normale – gros calibre", calibre=".308 Win", couleurBoite="Vert foncé", couleurCouvercle="Blanc", ajouteLe=ts(2)), dict(id="ph2", miniature="img/produits/petite-357.jpg", produit="Petite boîte", calibre=".357 Magnum", couleurBoite="Sable désert", couleurCouvercle="Vert foncé", ajouteLe=ts(1))], stock=[], parametres_general={**cat["parametres"], "imprimeurs": ["Yoann", "Florian", "Bernard"], "commandesOuvertes": True, "messageAccueil": ""}, prive=[{"id": "reglages", "lienFichiers3D": "https://example.com"}])
D["parametres"] = [dict(id="general", **D["parametres_general"])]
# Photo enregistrée dans Firestore (« fs:demo », collection images) : vérifie le chargement différé des photos.
import base64
_b64 = lambda f: "data:image/jpeg;base64," + base64.b64encode(open(f"{racine}/{f}", "rb").read()).decode()
D["images"] = [dict(id="demo", photo=_b64("img/produits/normale-308.jpg")), dict(id="demo-mini", photo=_b64("img/produits/mini/normale-308.jpg")), dict(id="demo-micro", photo=_b64("img/produits/micro/normale-308.jpg"))]
D["produits"] = [dict(x, photos=["fs:demo"] + list(x.get("photos") or [])) if i == 0 else x for i, x in enumerate(D["produits"])]
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=racine)
H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
def mod(route, f): route.fulfill(status=200, content_type="text/javascript", body=open(os.path.join(ici, f)).read())
# Faux Firestore REST (lectures de la page de commande, js/firestore-rest.js) à partir des mêmes données inventées.
def _val(v):
    if v is None: return {"nullValue": None}
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    if isinstance(v, float): return {"doubleValue": v}
    if isinstance(v, str): return {"stringValue": v}
    if isinstance(v, list): return {"arrayValue": {"values": [_val(x) for x in v]}}
    if isinstance(v, dict): return {"mapValue": {"fields": {k: _val(x) for k, x in v.items()}}}
    return {"stringValue": str(v)}
def _docrest(col, x): return {"name": f"projects/p/databases/(default)/documents/{col}/{x.get('id', '')}", "fields": {k: _val(v) for k, v in x.items() if k != "id"}}
def rest(route):
    from urllib.parse import urlparse, unquote
    chemin = unquote(urlparse(route.request.url).path).split("/documents/", 1)[1].split("/")
    entete = {"Access-Control-Allow-Origin": "*"}
    if len(chemin) == 1:
        return route.fulfill(status=200, content_type="application/json", headers=entete, body=json.dumps({"documents": [_docrest(chemin[0], x) for x in D.get(chemin[0], [])]}))
    x = next((y for y in D.get(chemin[0], []) if y.get("id") == chemin[1]), None)
    if x is None: return route.fulfill(status=404, content_type="application/json", headers=entete, body="{}")
    route.fulfill(status=200, content_type="application/json", headers=entete, body=json.dumps(_docrest(chemin[0], x)))
with sync_playwright() as p:
    chrome = shutil.which("google-chrome")
    nav = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"]) if chrome else p.chromium.launch(args=["--no-sandbox"])
    for (nom, url, w, h, script) in json.loads(sys.argv[1]):
        ctx = nav.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 500 else 1)
        page = ctx.new_page()
        page.add_init_script(f"window.__DONNEES = {json.dumps(D)};")
        page.route("**/firebase-firestore.js", lambda r: mod(r, "fs.js"))
        page.route("**/firebase-firestore-lite.js", lambda r: mod(r, "fs.js"))
        page.route("https://firestore.googleapis.com/**", rest)
        page.route("**/firebase-app.js", lambda r: mod(r, "app.js"))
        page.route("**/firebase-auth.js", lambda r: mod(r, "auth.js"))
        erreurs = []
        page.on("pageerror", lambda e: erreurs.append(str(e)))
        page.goto(f"http://127.0.0.1:8765/{url}"); page.wait_for_timeout(1200)
        if script: page.evaluate(script); page.wait_for_timeout(700)
        page.screenshot(path=os.path.join(sortie, f"{nom}.png"), full_page=False)
        print(nom, "erreurs:", erreurs)
        ctx.close()
    nav.close()
srv.shutdown()
