"""Aggiorna in un colpo solo il numero di versione del sito.
Uso:  python tools/versione.py 8
Cambia: ?v=N dei file in index.html, CACHE_NAME in sw.js, version.json.
(Cosi' i telefoni non restano sulla versione vecchia.)
"""
import json
import re
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent


def main():
    if len(sys.argv) != 2 or not sys.argv[1].isdigit():
        print(__doc__)
        return
    n = sys.argv[1]
    html = RADICE / "index.html"
    html.write_text(re.sub(r"\?v=\d+", f"?v={n}", html.read_text(encoding="utf-8")), encoding="utf-8")
    sw = RADICE / "sw.js"
    sw.write_text(re.sub(r"legacy-coach-v\d+", f"legacy-coach-v{n}", sw.read_text(encoding="utf-8")), encoding="utf-8")
    (RADICE / "version.json").write_text(json.dumps({"version": int(n)}) + "\n", encoding="utf-8")
    print("versione", n)


if __name__ == "__main__":
    main()
