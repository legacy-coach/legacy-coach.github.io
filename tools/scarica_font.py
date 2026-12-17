"""Scarica in locale i caratteri usati dal sito (Cinzel per i titoli, Inter per il testo).
Uso:  python tools/scarica_font.py   -> scrive fonts/cinzel.woff2 e fonts/inter.woff2
Prende solo il blocco 'latin' (contiene anche le lettere accentate italiane).
"""
import re
import urllib.request
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
FAMIGLIE = {
    "cinzel": "https://fonts.googleapis.com/css2?family=Cinzel:wght@400..900&display=swap",
    "inter": "https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap",
}


def prendi(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def main():
    (RADICE / "fonts").mkdir(exist_ok=True)
    for nome, url in FAMIGLIE.items():
        css = prendi(url).decode("utf-8")
        blocchi = re.split(r"(?=/\* [\w-]+ \*/)", css)
        latin = [b for b in blocchi if b.startswith("/* latin */")]
        if not latin:
            print("blocco latin non trovato per", nome)
            continue
        woff = re.search(r"url\((https://[^)]+\.woff2)\)", latin[0]).group(1)
        dati = prendi(woff)
        (RADICE / "fonts" / f"{nome}.woff2").write_bytes(dati)
        print(nome, len(dati), "byte")


if __name__ == "__main__":
    main()
