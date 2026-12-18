"""Disegna il logo di Legacy Coach in SVG (cinque simboli del mana identici sull'anello).
Uso: python tools/crea_logo.py  ->  icone/logo.svg (anello che gira, simboli dritti) e icone/logo-statico.svg
I simboli sono quelli ufficiali di Scryfall, copiati in icone/simboli/."""
import math, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent / 'icone'
C, RING, RM, RS = 100, 66, 20, 16.8
AURA = 32          # centro, raggio anello, raggio medaglione, raggio simbolo
ORDINE = ['W', 'U', 'B', 'R', 'G']              # dall'alto, in senso orario
def interno(c):
    s = (R / 'simboli' / f'{c}.svg').read_text(encoding='utf-8')
    return re.sub(r'^.*?<svg[^>]*>|</svg>\s*$', '', s, flags=re.S)
def pos(i):
    a = math.radians(i * 72)
    return C + RING * math.sin(a), C - RING * math.cos(a)

def anim(attr, valori, dur, extra=''):
    return f'<animate attributeName="{attr}" values="{valori}" dur="{dur}" repeatCount="indefinite" {extra}/>'

def aura(c, an):
    """Bagliore proprio di ogni colore (centrato sul medaglione)."""
    A = AURA
    if c == 'W':   # luce del sole: alone caldo + raggi che girano piano
        raggi = ''.join(f'<path d="M-2.6 {-RM:.1f} L0 {-A - 3:.1f} L2.6 {-RM:.1f} Z" transform="rotate({k * 30})"/>' for k in range(12))
        rot = '<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="50s" repeatCount="indefinite"/>' if an else ''
        pulso = anim('r', f'{A-3};{A+1};{A-3}', '4s') if an else ''
        return (f'<circle r="{A}" fill="url(#aW)">{pulso}</circle><g fill="#fff4b8" opacity=".55">{rot}{raggi}</g>')
    if c == 'U':   # acqua: alone azzurro + onde che si allargano
        if an:
            onde = ''
            for d in (0, 2):
                bg = 'begin="%ss"' % d
                onde += ('<circle r="%s" fill="none" stroke="#9ad7ff" stroke-width="1.1" opacity="0">' % RM
                         + anim('r', '%s;%s' % (RM, A), '4s', bg) + anim('opacity', '.75;0', '4s', bg) + '</circle>')
        else:
            onde = f'<circle r="{RM + 5}" fill="none" stroke="#9ad7ff" stroke-width="1" opacity=".5"/><circle r="{RM + 10}" fill="none" stroke="#9ad7ff" stroke-width=".8" opacity=".3"/>'
        return f'<circle r="{A}" fill="url(#aU)"/>{onde}'
    if c == 'B':   # ombra: alone viola scuro che respira
        resp = anim('opacity', '.65;1;.65', '5s') if an else ''
        return f'<circle r="{A}" fill="url(#aB)">{resp}</circle><circle r="{RM + 4}" fill="none" stroke="#6b3a8c" stroke-width="2" opacity=".35"/>'
    if c == 'R':   # fuoco: alone arancio che sfarfalla
        fl = anim('r', f'{A-4};{A+1};{A-3};{A+2};{A-4}', '1.7s') + anim('opacity', '.8;1;.75;1;.8', '1.7s') if an else ''
        return f'<circle r="{A}" fill="url(#aR)">{fl}</circle>'
    if c == 'G':   # natura: alone verde che pulsa piano
        pu = anim('r', f'{A-3};{A+1};{A-3}', '5s') if an else ''
        return f'<circle r="{A}" fill="url(#aG)">{pu}</circle>'
    return ''

def gradienti():
    def g(i, col, o):
        return f'<radialGradient id="{i}"><stop offset=".35" stop-color="{col}" stop-opacity="{o}"/><stop offset="1" stop-color="{col}" stop-opacity="0"/></radialGradient>'
    return (g('aW', '#fff1a8', .95) + g('aU', '#3a9bff', .75) + g('aB', '#8a3fb8', .75) + g('aR', '#ff6a1a', .85) + g('aG', '#3fe07a', .7))

def costruisci(anima):
    p = [pos(i) for i in range(5)]
    pent = 'M' + ' L'.join(f'{x:.2f} {y:.2f}' for x, y in p) + ' Z'
    giro = f'<animateTransform attributeName="transform" type="rotate" from="0 {C} {C}" to="360 {C} {C}" dur="90s" repeatCount="indefinite"/>' if anima else ''
    contro = '<animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="90s" repeatCount="indefinite"/>' if anima else ''
    aure, med = [], []
    for i, c in enumerate(ORDINE):
        x, y = p[i]
        aure.append(f'<g transform="translate({x:.2f} {y:.2f})"><g>{contro}{aura(c, anima)}</g></g>')
        med.append(f'<g transform="translate({x:.2f} {y:.2f})"><g>{contro}<circle r="{RM}" fill="url(#oro)"/><circle r="{RS + 1.2}" fill="#3b2c0c"/>'
                   f'<g transform="translate({-RS} {-RS}) scale({2 * RS / 100})">{interno(c)}</g></g></g>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
<defs><linearGradient id="oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d37e"/><stop offset=".55" stop-color="#cfa23f"/><stop offset="1" stop-color="#8c6417"/></linearGradient>{gradienti()}</defs>
<g>{giro}
{''.join(aure)}
<circle cx="{C}" cy="{C}" r="{RING + 1.6}" fill="none" stroke="url(#oro)" stroke-width="2.6"/>
<circle cx="{C}" cy="{C}" r="{RING - 1.6}" fill="none" stroke="url(#oro)" stroke-width="1.1"/>
<path d="{pent}" fill="none" stroke="#cfa23f" stroke-width="1.3" stroke-linejoin="round" opacity=".8"/>
{''.join(med)}
</g></svg>'''
(R / 'logo.svg').write_text(costruisci(True), encoding='utf-8')
(R / 'logo-statico.svg').write_text(costruisci(False), encoding='utf-8')
print('ok')
