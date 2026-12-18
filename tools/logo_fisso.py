"""Genera il logo FISSO (testata, favicon, icone dell'app) da un fotogramma del logo animato con le aure vere.
Serve Chrome e il pacchetto 'websocket-client'. Il sito deve essere acceso su http://127.0.0.1:8093 (python -m http.server 8093).
Uso: python tools/logo_fisso.py   ->  icone/logo-fisso.png (+ webp), favicon-64.png, icona-180/192/512.png, icona-maskable-512.png"""
import base64, io, json, os, pathlib, subprocess, tempfile, time, urllib.request
import websocket
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent / 'icone'
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PORTA = 9334
prof = tempfile.mkdtemp()
proc = subprocess.Popen([CHROME, '--headless=new', '--disable-gpu', f'--remote-debugging-port={PORTA}', f'--user-data-dir={prof}', '--no-first-run', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            tabs = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORTA}/json')); break
        except Exception: time.sleep(.25)
    ws = websocket.create_connection([t for t in tabs if t['type'] == 'page'][0]['webSocketDebuggerUrl'], max_size=None, timeout=60)
    n = [0]
    def cmd(m, **p):
        n[0] += 1; ws.send(json.dumps({'id': n[0], 'method': m, 'params': p}))
        while True:
            r = json.loads(ws.recv())
            if r.get('id') == n[0]: return r.get('result', {})
    cmd('Emulation.setDeviceMetricsOverride', width=1000, height=1000, deviceScaleFactor=2, mobile=False)
    cmd('Emulation.setDefaultBackgroundColorOverride', color={'r': 0, 'g': 0, 'b': 0, 'a': 0})
    cmd('Page.navigate', url='http://127.0.0.1:8093/?fotogramma=1&icona=1'); time.sleep(5)
    cmd('Runtime.evaluate', expression="""(()=>{const st=document.createElement('style');
      st.textContent='html,body{background:transparent!important} body *{visibility:hidden!important} .home-ruota,.home-ruota *{visibility:visible!important} .home-ruota{width:500px!important;margin:200px auto!important} .home-ruota::before{display:none!important} .sfondo{display:none!important}';
      document.head.appendChild(st);})()""")
    time.sleep(3.5)
    r = cmd('Runtime.evaluate', expression="(()=>{const b=document.querySelector('.logo-svg').getBoundingClientRect();return [b.left,b.top,b.width]})()", returnByValue=True)
    x, y, w = r['result']['value']
    m = w * 12 / 200                       # 8 unita' di margine per l'alone
    shot = cmd('Page.captureScreenshot', format='png', clip={'x': x - m, 'y': y - m, 'width': w + 2 * m, 'height': w + 2 * m, 'scale': 2}, fromSurface=True)
    img = Image.open(io.BytesIO(base64.b64decode(shot['data']))).convert('RGBA')
finally:
    proc.terminate()
S = 512
logo = img.resize((S, S), Image.LANCZOS)
logo.save(R / 'logo-fisso.png', optimize=True)
logo.resize((192, 192), Image.LANCZOS).save(R / 'logo-fisso.webp', quality=92)
c = int(S * .06)                                   # favicon: ritaglio piu' stretto, cosi' l'emblema riempie
logo.crop((c, c, S - c, S - c)).resize((64, 64), Image.LANCZOS).save(R / 'favicon-64.png', optimize=True)
def fondo(n):                                      # fondo scuro con un leggero chiarore al centro
    g = Image.radial_gradient('L').resize((n, n), Image.LANCZOS)   # 0 al centro, 255 ai bordi
    f = Image.new('RGBA', (n, n), (11, 10, 18, 255)); chiaro = Image.new('RGBA', (n, n), (38, 30, 66, 255))
    return Image.composite(f, chiaro, g)
def icona(nome, n, pc):
    f = fondo(n); e = logo.resize((int(n * pc), int(n * pc)), Image.LANCZOS)
    f.alpha_composite(e, ((n - e.width) // 2, (n - e.height) // 2)); f.convert('RGB').save(R / (nome + '.png'), optimize=True)
icona('icona-180', 180, 1.0); icona('icona-192', 192, 1.0); icona('icona-512', 512, 1.0); icona('icona-maskable-512', 512, .8)
print('ok', img.size)
