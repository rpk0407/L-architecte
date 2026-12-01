"""Kashmir Village — les photos de la page.

Part des fichiers nettoyés (site/img/kv/NN-nom.jpg : recadrage seul, interface des captures retirée)
et fabrique les images que la page affiche (site/img/*.webp).

Deux opérations seulement, toutes deux globales : un recadrage, et un même étalonnage pour toutes
(aucune retouche locale, rien de généré). Les deux photos des tablées ont en plus une version agrandie
pour les grands écrans (agrandissement et netteté appliqués à toute l'image). L'étalonnage calme les verts du feuillage, pose le noir sur
l'encre de la page et laisse intacts les rouges, les orangés et la peau.

    python3 -I outils/photos.py            # fabrique tout
    python3 -I outils/photos.py planche    # fabrique aussi une planche de contrôle dans /tmp
"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageFilter

ICI = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ICI / "site/img/kv", ICI / "site/img"

# nom de sortie : (fichier, cadre en fractions x0 y0 x1 y1, largeur maximale, réglages)
PHOTOS = {
    # Entrez. — l'ouverture (trois images d'illustration), puis le Mur, la Treille, l'Allée
    "mur":          ("20-mur-entree",        (0, .10, .86, 1),        1050, {"clarte": -.18}),
    "mur-nom":      ("20-mur-entree",        (.03, .24, .52, .66),     600, {"clarte": -.18}),
    "allee":        ("06-allee",             (.30, .04, 1, 1),         854, {"clarte": -.18}),
    "treille":      ("07-tonnelle",          (0, 0, 1, 1),            1219, {"clarte": -.18}),
    "table-midi":   ("17-naan-brochettes",   (0, .07, 1, .934),       1043, {}),
    "table-soir":   ("18-grande-table-soir", (.07, 0, .925, 1),       1043, {}),
    # Servez-vous. — le Feu, le Four, les Étals
    "feu":          ("05-grill-main",        (0, .13, 1, .81),        1219, {}),
    "jaune":        ("10-brochette-mains",   (0, .20, 1, .889),       1220, {}),
    "rouge":        ("17-naan-brochettes",   (.16, .405, 1, .84),      876, {}),
    "pain":         ("17-naan-brochettes",   (.18, 0, .88, .385),      730, {}),
    "louche":       ("16-buffet-louche",     (0, .22, 1, 1),          1220, {}),
    "signee":       ("12-butter-chicken",    (0, .09, 1, .91),        1043, {}),
    "pres":         ("11-tikka-macro",       (.06, .50, .97, .94),     940, {}),
    "pince":        ("09-comptoir-sushi",    (.10, .40, .95, .94),    1036, {}),
    "makis":        ("08-makis-soleil",      (0, .10, 1, .80),        1046, {}),
    # Les assiettes de la table tournante : l'assiette entière, jamais un gros plan
    "plat-brochettes": ("17-naan-brochettes", (.20, .366, 1, .884),     720, {}),
    "plat-sauce":   ("12-butter-chicken",    (0, .272, 1, .928),       720, {}),
    "plat-pain":    ("17-naan-brochettes",   (.20, 0, .86, .427),      688, {}),
    "plat-makis":   ("08-makis-soleil",      (.12, .19, .90, .70),     720, {}),
    "plat-etals":   ("16-buffet-louche",     (0, .30, .72, .94),       720, {}),
    "plat-dessert": ("13-louche-chocolat",   (.04, .345, 1, 1),        720, {}),
    # Resservez-vous. — la Pile
    "pile":         ("19-naan-pile",         (0, 0, 1, 1),            1220, {}),
    # Restez. — la Fontaine, la Grande Table
    "fontaine":     ("15-fontaine",          (.012, 0, .988, 1),      1190, {}),
    "coulee":       ("13-louche-chocolat",   (0, .06, 1, .972),       1043, {}),
    "tablee":       ("01-tablee",            (0, 0, 1, 1),            2400, {"ia": True}),
    "tablee-pano":  ("01-tablee",            (0, 0, 1, 1),            1760, {"ia": True}),
    "amis":         ("02-bouchee",           (0, 0, 1, 1),            1448, {"ia": True}),
    "famille":      ("04-famille",           (0, 0, 1, 1),            1161, {"ia": True}),
    # les deux tablées en plein écran, sur grand écran (le téléphone garde les versions ci-dessus)
    "amis-grand":   ("02-bouchee",           (0, 0, 1, 1),            2200, {"ia": True, "agrandir": True}),
    "famille-grand": ("04-famille",          (0, .10, 1, .86),        1900, {"ia": True, "agrandir": True}),
    "cocktail":     ("14-cocktail",          (0, 0, 1, 1),            1220, {}),
    "crevettes":    ("21-buffet-crevettes",  (0, 0, 1, 1),            1040, {}),
    "plat-wok":     ("21-buffet-crevettes",  (.24, .22, .91, .80),     700, {}),
    "fontaine-fruits": ("22-fontaine-fruits", (0, 0, 1, 1),           1080, {}),
    "cocktails":    ("23-cocktails",         (0, 0, 1, 1),            1220, {}),
    "plat-cocktail": ("24-cocktail-fraise",  (.17, .245, .95, .807),   640, {}),
    # Revenez. — le Cœur
    "coeur":        ("14-cocktail",          (.08, 0, .92, .78),      1024, {}),
}


def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def srgb(a): return np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)


def tsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1); d = mx - mn; ok = d > 1e-6; dd = np.where(ok, d, 1)
    rc, gc, bc = (mx - r) / dd, (mx - g) / dd, (mx - b) / dd
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2 + rc - bc, 4 + gc - rc)); h = np.where(ok, (h / 6) % 1, 0)
    return h, np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0), mx


def rvb(h, s, v):
    i = np.floor(h * 6).astype(int) % 6; f = h * 6 - np.floor(h * 6)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    return np.stack([np.choose(i, [v, q, p, p, t, v]), np.choose(i, [t, v, v, q, p, p]), np.choose(i, [p, p, t, v, v, q])], -1)


def bande(h, centre, demi):  # poids d'une teinte autour d'un centre, en degrés
    return np.clip(1 - np.abs(((h * 360 - centre + 180) % 360) - 180) / demi, 0, 1)


def etalonner(im, clarte=0, ia=False):
    a = np.asarray(im).astype(np.float64) / 255
    if clarte:  # les photos de salle prises au téléphone ont un contraste local forcé : on le détend
        flou = np.asarray(im.filter(ImageFilter.GaussianBlur(40))).astype(np.float64) / 255
        a = np.clip(a + clarte * (a - flou), 0, 1)
    h, s, v = tsv(a)
    vert, jaune, bleu, magenta = bande(h, 115, 55), bande(h, 60, 22), bande(h, 205, 55), bande(h, 315, 40)
    h = (h + (10 / 360) * vert) % 1                       # le feuillage tire vers le velours
    s = s * .93 * (1 - .34 * vert) * (1 - .14 * jaune) * (1 - .30 * bleu) * (1 - .34 * magenta)
    v = v * (1 - .10 * vert * s)
    a = rvb(h, np.clip(s, 0, 1), np.clip(v, 0, 1))
    a = np.clip(.5 + (a - .5) * 1.04, 0, 1); a = a - .028 * np.sin(2 * np.pi * a)   # une courbe en S, douce
    bas, haut = np.array([11, 14, 12]) / 255, np.array([253, 251, 246]) / 255       # du noir de l'encre au blanc du marbre
    a = bas + a * (haut - bas)
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def fabriquer(nom):
    fichier, (x0, y0, x1, y1), large, regl = PHOTOS[nom]
    im = Image.open(SRC / f"{fichier}.jpg").convert("RGB")
    W, H = im.size
    im = im.crop((round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H)))
    im = etalonner(im, clarte=regl.get("clarte", 0))
    if im.width > large:
        im = im.resize((large, round(im.height * large / im.width)), Image.LANCZOS)
    elif regl.get("agrandir") and im.width < large:  # pour les grands écrans : agrandie une fois ici, plutôt qu'étirée par le navigateur
        im = im.resize((large, round(im.height * large / im.width)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))
    im.save(OUT / f"{nom}.webp", "WEBP", quality=80, method=6)
    return im


if __name__ == "__main__":
    tailles = {}
    vignettes = []
    for nom in PHOTOS:
        im = fabriquer(nom); tailles[nom] = im.size
        print(f"{nom:12} {im.width}×{im.height}  {(OUT / (nom + '.webp')).stat().st_size // 1000} Ko")
        t = im.resize((round(im.width * 300 / im.height), 300)); vignettes.append(t)
    if "planche" in sys.argv:
        for k in range(0, len(vignettes), 8):
            lot = vignettes[k:k + 8]
            pl = Image.new("RGB", (sum(t.width for t in lot) + 8 * len(lot), 300), (244, 240, 232)); x = 0
            for t in lot: pl.paste(t, (x, 0)); x += t.width + 8
            pl.save(f"/tmp/kv-planche-{k // 8}.jpg", quality=88)
