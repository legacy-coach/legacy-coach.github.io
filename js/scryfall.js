/* Collegamento a Scryfall (api.scryfall.com).
   Regole di Scryfall: massimo ~10 richieste al secondo (qui una ogni 120 ms, in coda),
   nessuna modifica alle immagini. Dal browser non si puo' impostare lo User-Agent: ci pensa il browser. */
const Scryfall = (() => {
  const BASE = 'https://api.scryfall.com';
  const PAUSA = 120;
  let coda = Promise.resolve();
  let ultima = 0;

  function limita(fn) {
    const p = coda.then(async () => {
      const attesa = PAUSA - (Date.now() - ultima);
      if (attesa > 0) await new Promise(r => setTimeout(r, attesa));
      ultima = Date.now();
      return fn();
    });
    coda = p.catch(() => {});
    return p;
  }

  const attendi = ms => new Promise(r => setTimeout(r, ms));

  /* Se Scryfall dice "troppe richieste" (il browser lo vede come errore di rete) o ha un problema, si riprova. */
  async function richiesta(url, opzioni, tentativo = 0) {
    let r;
    try {
      r = await limita(() => fetch(url, opzioni));
    } catch (e) {
      if (tentativo < 3) { await attendi(1500 * (tentativo + 1)); return richiesta(url, opzioni, tentativo + 1); }
      throw e;
    }
    if (r.status === 404) return null;
    if (r.status === 429 || r.status >= 500) {
      if (tentativo < 3) { await attendi(1500 * (tentativo + 1)); return richiesta(url, opzioni, tentativo + 1); }
    }
    if (!r.ok) throw new Error('Scryfall ha risposto ' + r.status);
    return r.json();
  }

  function immagini(c) {
    if (c.image_uris) return [c.image_uris];
    return (c.card_faces || []).filter(f => f.image_uris).map(f => f.image_uris);
  }

  /* Riduce una carta di Scryfall allo stesso formato di data/carte.json (vedi tools/scarica_carte.py) */
  function riduci(c) {
    const facce = c.card_faces || [];
    return {
      id: c.id,
      nome: c.name,
      set: c.set,
      numero: c.collector_number,
      costo: c.mana_cost || (facce[0] && facce[0].mana_cost) || '',
      cmc: c.cmc || 0,
      tipo: c.type_line || '',
      testo: c.oracle_text || facce.map(f => f.oracle_text || '').join('\n//\n'),
      colori: c.colors || (facce[0] && facce[0].colors) || [],
      identita: c.color_identity || [],
      produce: c.produced_mana || [],
      legacy: (c.legalities && c.legalities.legacy) || '?',
      immagini: immagini(c).map(i => ({ piccola: i.small, normale: i.normal })),
      scryfall: c.scryfall_uri,
      nomeSet: c.set_name || '',
      stampatoIt: c.lang === 'it' ? (c.printed_name || (c.card_faces || []).map(f => f.printed_name || '').filter(Boolean).join(' // ')) : '',
      data: c.released_at || ''
    };
  }

  async function cerca(q, url) {
    const indirizzo = url || `${BASE}/cards/search?q=${encodeURIComponent(q)}&unique=cards&order=name`;
    const j = await richiesta(indirizzo, { headers: { Accept: 'application/json' } });
    if (!j) return { carte: [], prossima: null, totale: 0 };
    return { carte: j.data.map(riduci), prossima: j.has_more ? j.next_page : null, totale: j.total_cards || j.data.length };
  }

  /* Nome scritto male ("swords to plowshare", senza virgole...): Scryfall prova a indovinare. null se non e' chiaro. */
  async function fuzzy(nome) {
    const j = await richiesta(`${BASE}/cards/named?fuzzy=${encodeURIComponent(nome)}`, { headers: { Accept: 'application/json' } });
    return j && j.object === 'card' ? riduci(j) : null;
  }

  /* Nome stampato in italiano ("Fulmine"): ritorna il nome inglese della carta, o null. */
  async function italiano(nome) {
    const q = `lang:it !"${nome.replace(/["\\]/g, '')}"`;
    const j = await richiesta(`${BASE}/cards/search?q=${encodeURIComponent(q)}&unique=cards`, { headers: { Accept: 'application/json' } });
    return j && j.data && j.data[0] ? j.data[0].name : null;
  }

  /* identificatori: [{set, collector_number}] oppure [{name}] (al massimo 75 alla volta) */
  async function collezione(identificatori) {
    const carte = [];
    const nonTrovate = [];
    for (let i = 0; i < identificatori.length; i += 75) {
      const j = await richiesta(`${BASE}/cards/collection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ identifiers: identificatori.slice(i, i + 75) })
      });
      if (!j) continue;
      carte.push(...j.data.map(riduci));
      nonTrovate.push(...(j.not_found || []));
    }
    return { carte, nonTrovate };
  }

  const pulito = n => String(n).replace(/["\\]/g, '');

  /* La stampa PIU' VECCHIA (espansione originale) di ogni carta, dato il nome. 15 nomi per richiesta.
     Ritorna le carte trovate: quelle che mancano (carte solo digitali, nomi strani) vanno cercate in altro modo. */
  async function piuVecchie(nomi) {
    const out = [];
    for (let i = 0; i < nomi.length; i += 15) {
      const q = '(' + nomi.slice(i, i + 15).map(n => `!"${pulito(n)}"`).join(' or ') + ') game:paper -is:promo prefer:oldest';
      let url = `${BASE}/cards/search?q=${encodeURIComponent(q)}&unique=cards`;
      for (let pag = 0; url && pag < 3; pag++) {
        const j = await richiesta(url, { headers: { Accept: 'application/json' } });
        if (!j) break;
        out.push(...j.data.map(riduci));
        url = j.has_more ? j.next_page : null;
      }
    }
    return out;
  }

  /* Tutte le stampe di una carta (dalla piu' vecchia), per scegliere l'espansione. */
  async function stampe(nome) {
    const q = `!"${pulito(nome)}" game:paper`;
    let url = `${BASE}/cards/search?q=${encodeURIComponent(q)}&unique=prints&order=released&dir=asc`;
    const out = [];
    for (let pag = 0; url && pag < 4; pag++) {
      const j = await richiesta(url, { headers: { Accept: 'application/json' } });
      if (!j) break;
      out.push(...j.data.map(riduci));
      url = j.has_more ? j.next_page : null;
    }
    return out;
  }

  /* Testo come STAMPATO sulla carta in italiano (stampa piu' recente in italiano). null se non esiste. */
  async function stampaItaliana(nome) {
    const q = `!"${pulito(nome)}" lang:it game:paper`;
    const j = await richiesta(`${BASE}/cards/search?q=${encodeURIComponent(q)}&unique=prints&order=released&dir=desc`, { headers: { Accept: 'application/json' } });
    if (!j || !j.data) return null;
    for (const c of j.data) {
      const facce = c.card_faces && c.card_faces.some(f => f.printed_text != null) ? c.card_faces : null;
      const testo = facce ? facce.map(f => f.printed_text || '').join('\n//\n') : c.printed_text;
      if (!testo && !(c.printed_name)) continue;
      return {
        nome: facce ? facce.map(f => f.printed_name || '').join(' // ') : (c.printed_name || ''),
        tipo: facce ? facce.map(f => f.printed_type_line || '').join(' // ') : (c.printed_type_line || ''),
        testo: testo || '', set: (c.set || '').toUpperCase(), nomeSet: c.set_name || ''
      };
    }
    return null;
  }

  return { cerca, collezione, piuVecchie, stampaItaliana, stampe, fuzzy, italiano, riduci };
})();
