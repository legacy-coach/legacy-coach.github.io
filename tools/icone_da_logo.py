"""Genera le icone PNG dell'app da icone/logo-statico.svg usando Chrome (senza finestra)."""
import subprocess, pathlib, tempfile, os
R = pathlib.Path(__file__).resolve().parent.parent / 'icone'
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
svg = (R / 'logo-statico.svg').as_uri()
tmp = pathlib.Path(tempfile.mkdtemp())
for nome, n, pc in [('icona-180', 180, 94), ('icona-192', 192, 94), ('icona-512', 512, 94), ('icona-maskable-512', 512, 72), ('favicon-64', 64, 100)]:
    h = tmp / (nome + '.html')
    h.write_text(f'<body style="margin:0;width:{n}px;height:{n}px;background:#0b0a12;display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="{svg}" style="width:{pc}%;height:{pc}%"></body>', encoding='utf-8')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--hide-scrollbars', f'--screenshot={R / (nome + ".png")}',
                    f'--window-size={n},{n}', f'--user-data-dir={tmp / "profilo"}', h.as_uri()], capture_output=True, timeout=60)
    print(nome, (R / (nome + '.png')).stat().st_size)
