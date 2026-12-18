"""Disegna il logo di Legacy Coach in SVG (cinque simboli del mana identici sull'anello).
Uso: python tools/crea_logo.py  ->  icone/logo.svg (anello che gira, simboli dritti) e icone/logo-statico.svg
I simboli sono quelli ufficiali di Scryfall, copiati in icone/simboli/."""
import math, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent / 'icone'
C, RING, RM, RS = 100, 66, 20, 16.8
SW1, SW2, SWP = 2.6, 1.1, 1.3   # spessori anello esterno, interno, pentagono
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
    def anm(tag, **kw):   # animazione SMIL (solo nella versione che si muove)
        if not an: return ''
        if tag == 'animateTransform':
            return '<animateTransform attributeName="transform" type="%s" values="%s" dur="%s" begin="%s" repeatCount="indefinite"/>' % (kw['t'], kw['v'], kw['d'], kw.get('b', '0s'))
        return '<animate attributeName="%s" values="%s" dur="%s" begin="%s" repeatCount="indefinite"/>' % (kw['a'], kw['v'], kw['d'], kw.get('b', '0s'))
    if c == 'B':   # tenebre: ombra che avvolge, vortice di nebbia viola, filamenti che si torcono
        fil = ''
        for k in range(6):
            fil += (f'<g transform="rotate({k * 60})"><path d="M0 {-RM + 2} C 9 -24 -8 -28 3 -{A + 1}" fill="none" stroke="#8a52c0" stroke-width="1.5" stroke-linecap="round" opacity=".7">'
                    + anm('animate', a='opacity', v='.2;.8;.2', d='%ss' % (3 + k * .4), b='%ss' % (k * .5)) + '</path></g>')
        vortice = ''.join(f'<path d="M{-RM - 3} 0 A{RM + 3} {RM + 3} 0 0 1 0 {-RM - 3}" fill="none" stroke="#b07be0" stroke-width="1.1" stroke-linecap="round" opacity=".55" transform="rotate({k * 120})"/>' for k in range(3))
        return (f'<circle r="{A}" fill="url(#aB)">' + anm('animate', a='opacity', v='.6;1;.6', d='5s') + '</circle>'
                f'<circle r="{RM + 3}" fill="none" stroke="#0a0412" stroke-width="5" opacity=".7"/>'
                f'<g>{anm("animateTransform", t="rotate", v="0;-360", d="14s")}{fil}</g>'
                f'<g>{anm("animateTransform", t="rotate", v="0;360", d="9s")}{vortice}</g>')
    if c == 'R':   # fuoco: lingue di fiamma che guizzano e braci che salgono
        lingue = ''
        for k in range(10):
            lung = 6 + 10 * (1 + math.cos(math.radians(k * 36))) / 2      # le fiamme in alto sono alte, quelle in basso corte: il fuoco sale
            alt = lung / 16 * (1 if k % 2 == 0 else .8)
            d = 0.9 + (k % 4) * .25
            lingue += (f'<g transform="rotate({k * 36}) translate(0 {-(RM - 3)})"><path d="M0 0 C 5 -3 6.5 -9 0 -{16 * alt:.1f} C -6.5 -9 -5 -3 0 0 Z" fill="url(#fiamma)">'
                       + anm('animateTransform', t='scale', v='1 1;1.15 1.35;.92 .8;1.08 1.2;1 1', d='%.2fs' % d, b='%.1fs' % (k * .17)) + '</path></g>')
        braci = ''.join(f'<circle cx="{x}" cy="-18" r="1" fill="#ffc15a" opacity="0">' + anm('animate', a='cy', v='-18;-38', d='%ss' % dd, b='%ss' % bb)
                        + anm('animate', a='opacity', v='0;.9;0', d='%ss' % dd, b='%ss' % bb) + '</circle>' for x, dd, bb in ((-9, 2.2, 0), (2, 1.8, .7), (10, 2.5, 1.3), (-3, 2.0, 1.6)))
        return f'<circle r="{A - 6}" fill="url(#aR)">' + anm('animate', a='opacity', v='.7;1;.6;1;.7', d='1.4s') + f'</circle>{lingue}{braci}'
    if c == 'G':   # natura: foglie che ondeggiano attorno e lucciole di polline
        foglie = ''
        for k in range(8):
            sc = 1.0 if k % 2 == 0 else .75
            foglie += (f'<g transform="rotate({k * 45 + 10}) translate(0 {-(RM - 2)})"><g>' + anm('animateTransform', t='rotate', v='-7;7;-7', d='%.1fs' % (3 + k * .3), b='%.1fs' % (k * .3))
                       + f'<path d="M0 0 C 6 -4 6 -12 0 -{16 * sc:.1f} C -6 -12 -6 -4 0 0 Z" fill="url(#foglia)"/><path d="M0 -1 L0 -{12 * sc:.1f}" stroke="#bff5b0" stroke-width=".6" opacity=".7"/></g></g>')
        pol = ''.join(f'<circle cx="{x}" cy="{y}" r="1" fill="#e6ffb0" opacity=".2">' + anm('animate', a='opacity', v='.1;1;.1', d='%ss' % dd, b='%ss' % bb) + '</circle>'
                      for x, y, dd, bb in ((-13, -22, 2.3, 0), (14, -20, 2.9, .8), (-21, 6, 2.6, 1.4), (20, 10, 2.1, .3), (2, 25, 3.1, 1.1)))
        return f'<circle r="{A - 5}" fill="url(#aG)"/><g>{anm("animateTransform", t="rotate", v="0;360", d="70s")}{foglie}</g>{pol}'
    return ''

def gradienti():
    def g(i, col, o):
        return f'<radialGradient id="{i}"><stop offset=".35" stop-color="{col}" stop-opacity="{o}"/><stop offset="1" stop-color="{col}" stop-opacity="0"/></radialGradient>'
    extra = ('<linearGradient id="fiamma" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a" stop-opacity=".95"/><stop offset=".5" stop-color="#ff8a1f"/><stop offset="1" stop-color="#e02a08"/></linearGradient>'
             '<linearGradient id="foglia" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cf07a"/><stop offset="1" stop-color="#1f9a45"/></linearGradient>')
    return extra + (g('aW', '#fff1a8', .95) + g('aU', '#3a9bff', .75) + g('aB', '#8a3fb8', .75) + g('aR', '#ff6a1a', .85) + g('aG', '#3fe07a', .7))

def costruisci(anima, base=False):
    p = [pos(i) for i in range(5)]
    pent = 'M' + ' L'.join(f'{x:.2f} {y:.2f}' for x, y in p) + ' Z'
    giro = f'<animateTransform attributeName="transform" type="rotate" from="0 {C} {C}" to="360 {C} {C}" dur="90s" repeatCount="indefinite"/>' if anima else ''
    contro = '<animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="90s" repeatCount="indefinite"/>' if anima else ''
    aure, med = [], []
    for i, c in enumerate(ORDINE):
        x, y = p[i]
        aure.append(f'<g transform="translate({x:.2f} {y:.2f})"><g>{contro}{aura(c, anima)}</g></g>')
        med.append(f'<g transform="translate({x:.2f} {y:.2f})"><g class="med">{contro}<circle r="{RM}" fill="url(#oro)"/><circle r="{RS + 1.2}" fill="#3b2c0c"/>'
                   f'<g transform="translate({-RS} {-RS}) scale({2 * RS / 100})">{interno(c)}</g></g></g>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
<defs><linearGradient id="oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d37e"/><stop offset=".55" stop-color="#cfa23f"/><stop offset="1" stop-color="#8c6417"/></linearGradient>{gradienti()}</defs>
<g id="giro">{giro}
{'' if base else ''.join(aure)}
<circle cx="{C}" cy="{C}" r="{RING + 1.6}" fill="none" stroke="url(#oro)" stroke-width="{SW1}"/>
<circle cx="{C}" cy="{C}" r="{RING - 1.6}" fill="none" stroke="url(#oro)" stroke-width="{SW2}"/>
<path d="{pent}" fill="none" stroke="#cfa23f" stroke-width="{SWP}" stroke-linejoin="round" opacity=".8"/>
{''.join(med)}
</g></svg>'''
(R / 'logo.svg').write_text(costruisci(True), encoding='utf-8')
(R / 'logo-statico.svg').write_text(costruisci(False), encoding='utf-8')
(R / 'logo-base.svg').write_text(costruisci(False, True), encoding='utf-8')   # senza aure: le disegna js/logo.js
print('ok')
# Variante per icone e logo fisso: piu' piena, anello piu' spesso, medaglioni piu' grandi (visibile anche piccola)
RING, RM, RS, SW1, SW2, SWP = 60, 27, 23.4, 5.0, 2.2, 2.4
(R / 'logo-base-icona.svg').write_text(costruisci(False, True), encoding='utf-8')
