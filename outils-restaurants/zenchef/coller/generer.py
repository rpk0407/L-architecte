#!/usr/bin/env python3
"""Fabrique les textes à coller dans Zenchef (Site internet › Configuration) :
<site>-1-css.txt  -> champ « Feuille CSS personnalisée »
<site>-2-html.txt -> champ « Widget HTML »
Relancer après un changement : python3 outils-restaurants/zenchef/coller/generer.py"""
from pathlib import Path

ICI = Path(__file__).parent
RAW = "https://raw.githubusercontent.com/rpk0407/L-architecte/a4d88f8fec579c9b967dfd96b4186038e1bf67ab/"

SITES = {
    "spice-village": dict(
        img=RAW + "spice-village/assets/img/", naan="naan-assiette-sm.webp", neon="Joyeux anniversaire",
        titre="Vos fêtes, au Village", tel="+33744229136", telaff="07 44 22 91 36", rid="381308",
        fonts="family=Abril+Fatface&family=Lato:wght@400;700&family=Playfair+Display:ital@1&family=Yellowtail",
        titre_f="'Abril Fatface', Georgia, serif", texte_f="'Lato', system-ui, sans-serif", neon_f="'Yellowtail', cursive",
        fond="#0f2219", fond2="#193328", page="#f4eddb", encre="#13231b", clair="#fbf8ef", accent="#c4a565", sur_accent="#0f2219",
        neon_c="#f1fff9", halo="0 0 8px rgba(126,238,201,.8), 0 0 24px rgba(126,238,201,.5)"),
    "kashmir-village": dict(
        img=RAW + "clients/kashmir-village/site/img/", naan="naan-dechire.webp", neon="Fêtez.",
        titre="Votre anniversaire, au Village.", tel="+33491913417", telaff="04 91 91 34 17", rid="364187",
        fonts="family=Anek+Latin:wght@400;600;700&family=Bodoni+Moda:wght@700;900",
        titre_f="'Bodoni Moda', Georgia, serif", texte_f="'Anek Latin', system-ui, sans-serif", neon_f="'Bodoni Moda', Georgia, serif",
        fond="#0B0E0C", fond2="#161B18", page="#F4F0E8", encre="#0B0E0C", clair="#F4F0E8", accent="#BF9A5B", sur_accent="#0B0E0C",
        neon_c="#F4F0E8", halo="none"),
}

# Le bloc des fêtes et du fait maison : autonome, il a ses propres couleurs où que Zenchef le place.
BLOC_CSS = """
.kvf,.kvf *{box-sizing:border-box}
.kvf{max-width:960px;margin:32px auto 0;padding:28px 18px;border-radius:28px;background:%(fond)s;color:%(clair)s;text-align:center;font-family:%(texte_f)s;line-height:1.5}
.kvf p,.kvf h3,.kvf ul,.kvf li{margin:0;padding:0;color:inherit;text-align:center;list-style:none}
.kvf .kvf-neon{font-family:%(neon_f)s;font-size:clamp(34px,10vw,66px);line-height:1.1;color:%(neon_c)s;text-shadow:%(halo)s}
.kvf .kvf-titre{margin-top:8px;font-family:%(titre_f)s;font-size:clamp(26px,6vw,44px);line-height:1.1;text-transform:none;letter-spacing:0;color:%(clair)s}
.kvf .kvf-lead{margin-top:10px;opacity:.85}
.kvf .kvf-photos{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.kvf .kvf-photos img{flex:1 1 280px;width:100%%;min-width:0;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:18px}
.kvf .kvf-cartes{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.kvf .kvf-cartes li{flex:1 1 200px;padding:20px 14px;border-radius:18px;border:1px solid %(accent)s}
.kvf .kvf-cartes li:first-child{background:%(accent)s;color:%(sur_accent)s}
.kvf .kvf-cartes b{display:block;font-family:%(titre_f)s;font-size:46px;line-height:1}
.kvf .kvf-cartes strong{display:block;margin:8px 0 4px;font-family:%(titre_f)s;font-size:20px}
.kvf .kvf-cartes span{display:block;font-size:14px}
.kvf .kvf-demande{margin-top:16px;font-style:italic}
.kvf .kvf-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:18px}
.kvf .kvf-actions a{display:inline-block;padding:15px 26px;border-radius:999px;border:1px solid %(accent)s;background:%(accent)s;color:%(sur_accent)s;font-weight:700;text-decoration:none}
.kvf .kvf-actions a+a{background:transparent;color:%(clair)s}
.kvf .kvf-note{margin-top:10px;font-size:13px;opacity:.75}
.kvf .kvf-maison{display:flex;flex-wrap:wrap;align-items:center;gap:18px;margin-top:28px;padding-top:24px;border-top:1px solid %(accent)s}
.kvf .kvf-maison img{flex:1 1 220px;min-width:0;width:100%%;height:260px;object-fit:cover;border-radius:18px}
.kvf .kvf-maison div{flex:1 1 240px}
"""

COMMUN = """@import url('https://fonts.googleapis.com/css2?%(fonts)s&display=swap');
body{font-family:%(texte_f)s}
h1,h2,.homelink a,.hero-picture__title{font-family:%(titre_f)s!important;letter-spacing:0!important}
.btn,a.btn,button.btn{border-radius:999px!important;font-weight:700!important;transition:transform .2s,box-shadow .2s}
.btn:hover{transform:translateY(-2px)}
.hero-picture__title{text-transform:none!important;font-size:clamp(44px,11vw,96px)!important;line-height:1!important}
.hero-picture .btn{background:%(accent)s!important;border-color:%(accent)s!important;color:%(sur_accent)s!important}
.nav .btn--booking{background:%(accent)s!important;border-color:%(accent)s!important;color:%(sur_accent)s!important}
"""

THEME = {
    # thème Zenchef 18 (Spice)
    "spice-village": """
body{background:%(page)s!important}
.s--about,.s--useful-infos_opening-hours,.s--contact,.s--contact_newsletter{border:0!important;background:transparent!important}
.s--about .second,.s--about .about-wrap{background:%(fond2)s!important;border:0!important}
.s--about{margin:10px!important;padding:0!important}
.s--about .about-wrap{border-radius:28px!important;padding:40px 22px!important}
.s--about .second{border-radius:28px!important;background:transparent!important}
.s--useful-infos_opening-hours{gap:10px;padding:0 10px!important}
.s--useful-infos_opening-hours>.info{border-radius:28px!important;border:0!important;margin:0!important}
.useful-infos-wrap{background:#fbf8ef!important}
.opening-hours-wrap.info{background:%(fond2)s!important}
.s--contact .contact-wrap{border-radius:28px!important}
.s--contact,.s--contact_newsletter{margin:10px!important}
.s--contact{background:%(fond2)s!important;border-radius:28px!important}
.s--contact_newsletter .rewards_buttons-wrap{background:%(fond2)s!important;border-radius:28px!important;padding:36px 20px!important;margin-bottom:10px}
.s--about.grid{display:block!important}
.s--about .second,.s--about .about-wrap{width:100%%!important;max-width:none!important;margin:0!important}
.useful-infos__item h4{color:#765e31!important;text-transform:uppercase;letter-spacing:.12em;font-size:13px!important}
.useful-infos__item p{color:%(encre)s!important}
/* secours : si Zenchef n'affiche pas le bloc HTML, l'offre reste annoncée */
body.current-page-home:not(:has(.kvf)) .s--about .about-wrap::after{content:'Anniversaires : d\\00E9 cor inclus, g\\00E2 teau offert au-del\\00E0  de 20 personnes. R\\00E9 servez 48 h avant : 07 44 22 91 36.';display:block;margin-top:24px;padding:18px;border-radius:18px;background:%(accent)s;color:%(sur_accent)s;font-weight:700;text-align:center;line-height:1.5}
""",
    # thème Zenchef 15 (Kashmir)
    "kashmir-village": """
body{background:%(page)s!important}
.nav,.nav.nav--scrolled{background:%(fond)s!important}
.s--about .parallax,.s--opening-hours .parallax{background:%(page)s!important}
.s--about h2,.s--opening-hours h2{color:%(encre)s!important;font-weight:900!important;font-size:clamp(36px,9vw,60px)!important}
.divider i{color:%(accent)s!important;background:%(page)s!important}
.day-wrap{border-radius:24px!important;background:%(fond)s!important;border:0!important}
.day-wrap h4,.day-wrap p,.day-wrap span{color:%(clair)s!important}
footer.footer{background:%(fond)s!important}
footer .btn{border-color:%(accent)s!important}
""",
}


def html(s):
    i, n = s["img"], s["naan"]
    return f"""<div class="kvf">
<p class="kvf-neon">{s['neon']}</p>
<h3 class="kvf-titre">{s['titre']}</h3>
<p class="kvf-lead">Anniversaires, repas de famille, sorties entre collègues : réunissez tout le monde autour du buffet.</p>
<div class="kvf-photos">
<img src="{i}fete-tablee-sm.webp" alt="Une grande tablée partage le buffet" loading="lazy">
<img src="{i}fete-amies-sm.webp" alt="Deux amies rient à table" loading="lazy">
</div>
<ul class="kvf-cartes">
<li><b>20+</b><strong>Le gâteau offert</strong><span>Un gâteau au choix au-delà de 20 personnes.</span></li>
<li><b>✦</b><strong>Le décor inclus</strong><span>Décoration spéciale anniversaire, sans supplément.</span></li>
<li><b>48 h</b><strong>Réservez à l’avance</strong><span>Pour que tout soit prêt à votre arrivée.</span></li>
</ul>
<p class="kvf-demande">Animation figurine et autres prestations sur demande.</p>
<p class="kvf-actions"><a href="tel:{s['tel']}">Organiser ma fête</a><a href="https://bookings.zenchef.com/results?rid={s['rid']}&amp;lang=fr" target="_blank" rel="noopener">Réserver une table</a></p>
<p class="kvf-note">Groupes : appelez le {s['telaff']}.</p>
<div class="kvf-maison">
<img src="{i}{n}" alt="Un naan doré déchiré à la main" loading="lazy">
<div><h3 class="kvf-titre">Fait maison</h3><p class="kvf-lead">De nombreux mets sont préparés sur place, au jour le jour, pour garantir une saveur authentique.</p></div>
</div>
</div>
"""


for nom, s in SITES.items():
    css = (COMMUN + THEME[nom] + BLOC_CSS) % s
    (ICI / f"{nom}-1-css.txt").write_text(css, encoding="utf-8")
    (ICI / f"{nom}-2-html.txt").write_text(html(s), encoding="utf-8")
    print(nom, len(css), "car. CSS,", len(html(s)), "car. HTML")
