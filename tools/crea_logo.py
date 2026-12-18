"""Disegna il logo di Legacy Coach in SVG (cinque simboli del mana identici sull'anello).
Uso: python tools/crea_logo.py  ->  icone/logo.svg (anello che gira, simboli dritti) e icone/logo-statico.svg
I simboli sono quelli ufficiali di Scryfall, copiati in icone/simboli/."""
import math, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent / 'icone'
C, RING, RM, RS = 100, 72, 22, 18.4          # centro, raggio anello, raggio medaglione, raggio simbolo
ORDINE = ['W', 'U', 'B', 'R', 'G']              # dall'alto, in senso orario
def interno(c):
    s = (R / 'simboli' / f'{c}.svg').read_text(encoding='utf-8')
    return re.sub(r'^.*?<svg[^>]*>|</svg>\s*$', '', s, flags=re.S)
def pos(i):
    a = math.radians(i * 72)
    return C + RING * math.sin(a), C - RING * math.cos(a)
def costruisci(anima):
    p = [pos(i) for i in range(5)]
    stella = ' '.join(f'{"M" if k == 0 else "L"}{p[i][0]:.2f} {p[i][1]:.2f}' for k, i in enumerate([0, 2, 4, 1, 3])) + ' Z'
    giro = f'<animateTransform attributeName="transform" type="rotate" from="0 {C} {C}" to="360 {C} {C}" dur="90s" repeatCount="indefinite"/>' if anima else ''
    med = []
    for i, c in enumerate(ORDINE):
        x, y = p[i]
        contro = '<animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="90s" repeatCount="indefinite"/>' if anima else ''
        med.append(f'<g transform="translate({x:.2f} {y:.2f})"><g>{contro}<circle r="{RM}" fill="url(#oro)"/><circle r="{RS + 1.2}" fill="#3b2c0c"/>'
                   f'<g transform="translate({-RS} {-RS}) scale({2 * RS / 100})">{interno(c)}</g></g></g>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
<defs><linearGradient id="oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d37e"/><stop offset=".55" stop-color="#cfa23f"/><stop offset="1" stop-color="#8c6417"/></linearGradient></defs>
<g>{giro}
<circle cx="{C}" cy="{C}" r="{RING + 1.6}" fill="none" stroke="url(#oro)" stroke-width="3.2"/>
<circle cx="{C}" cy="{C}" r="{RING - 1.6}" fill="none" stroke="url(#oro)" stroke-width="1.4"/>
<path d="{stella}" fill="none" stroke="#cfa23f" stroke-width="1.3" stroke-linejoin="round" opacity=".8"/>
{''.join(med)}
</g></svg>'''
(R / 'logo.svg').write_text(costruisci(True), encoding='utf-8')
(R / 'logo-statico.svg').write_text(costruisci(False), encoding='utf-8')
print('ok')
