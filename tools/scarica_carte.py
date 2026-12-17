"""Scarica da Scryfall i dati delle carte di un mazzo (testo, costo, tipo, immagini).

Uso:  python tools/scarica_carte.py data/mazzi/death-and-taxes.txt
Scrive: data/carte.json (si aggiunge a quello che c'e' gia', non cancella nulla).
Regole Scryfall: User-Agent e Accept obbligatori, almeno 100 ms tra una richiesta e l'altra.
"""
import json
import re
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
USCITA = RADICE / "data" / "carte.json"
RIGA = re.compile(r"^(\d+)\s+(.+?)\s+\(([A-Za-z0-9]+)\)\s+(\S+)\s*$")


def leggi_mazzo(percorso):
    """Ritorna lista di (quantita, nome, set, numero, e_sideboard)."""
    carte, side = [], False
    for riga in Path(percorso).read_text(encoding="utf-8").splitlines():
        riga = riga.strip()
        if not riga or riga.startswith("#"):
            continue
        if riga.upper() == "SIDEBOARD":
            side = True
            continue
        m = RIGA.match(riga)
        if not m:
            print("  riga non capita:", riga)
            continue
        carte.append((int(m[1]), m[2], m[3].lower(), m[4], side))
    return carte


def chiedi(url):
    req = urllib.request.Request(
        url, headers={"User-Agent": "LegacyCoach/0.1", "Accept": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def immagini(c):
    """Per le carte a due facce prende le immagini di ogni faccia."""
    if "image_uris" in c:
        return [c["image_uris"]]
    return [f["image_uris"] for f in c.get("card_faces", []) if "image_uris" in f]


def riduci(c):
    facce = c.get("card_faces", [])
    testo = c.get("oracle_text") or "\n//\n".join(f.get("oracle_text", "") for f in facce)
    return {
        "id": c["id"],
        "nome": c["name"],
        "set": c["set"],
        "numero": c["collector_number"],
        "costo": c.get("mana_cost") or (facce[0].get("mana_cost", "") if facce else ""),
        "cmc": c.get("cmc", 0),
        "tipo": c.get("type_line", ""),
        "testo": testo,
        "colori": c.get("colors") or (facce[0].get("colors", []) if facce else []),
        "identita": c.get("color_identity", []),
        "produce": c.get("produced_mana", []),
        "legacy": c.get("legalities", {}).get("legacy", "?"),
        "immagini": [{"piccola": i.get("small"), "normale": i.get("normal")} for i in immagini(c)],
        "scryfall": c.get("scryfall_uri"),
    }


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return
    esistenti = {}
    if USCITA.exists():
        esistenti = json.loads(USCITA.read_text(encoding="utf-8"))
    mancanti = []
    for q, nome, st, num, _side in leggi_mazzo(sys.argv[1]):
        chiave = f"{st}/{num}"
        if chiave in esistenti:
            continue
        time.sleep(0.12)
        try:
            c = chiedi(f"https://api.scryfall.com/cards/{st}/{num}")
        except urllib.error.HTTPError as e:
            print(f"  NON TROVATA: {nome} ({st.upper()}) {num} -> errore {e.code}")
            mancanti.append(nome)
            continue
        dati = riduci(c)
        if dati["nome"].split(" // ")[0].lower() != nome.split(" // ")[0].lower():
            print(f"  ATTENZIONE: nel mazzo '{nome}' ma Scryfall dice '{dati['nome']}' ({st}/{num})")
        esistenti[chiave] = dati
        print(f"  ok  {dati['nome']}")
    USCITA.write_text(json.dumps(esistenti, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nCarte salvate: {len(esistenti)}. Non trovate: {len(mancanti)}")


if __name__ == "__main__":
    main()
