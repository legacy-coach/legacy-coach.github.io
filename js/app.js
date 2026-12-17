/* Legacy Coach - schermata del mazzo, ricerca carte, importazione.
   Tutto gira nel browser: i mazzi stanno nel localStorage di chi usa l'app. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const CH_MAZZI = 'lc.mazzi.v1', CH_CARTE = 'lc.carte.v1', CH_ATTIVO = 'lc.attivo.v1', CH_TEMA = 'lc.tema';
  const leggi = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  /* ---------- Stato ---------- */
  const S = { mazzi: leggi(CH_MAZZI, []), attivo: leggi(CH_ATTIVO, null), carte: leggi(CH_CARTE, {}) };
  const visti = new Map();          // tutte le carte viste in questa sessione (anche dalla ricerca)
  const R = { colori: new Set(), tipi: new Set(), carte: [], prossima: null, totale: 0, token: 0, attiva: false };

  const COLORI = [['W', 'Bianco'], ['U', 'Blu'], ['B', 'Nero'], ['R', 'Rosso'], ['G', 'Verde'], ['C', 'Incolore']];
  const TIPI = [['creature', 'Creature'], ['instant', 'Istantanei'], ['sorcery', 'Stregonerie'], ['enchantment', 'Incantesimi'], ['artifact', 'Artefatti'], ['planeswalker', 'Planeswalker'], ['land', 'Terre']];
  const GRUPPI = ['Creature', 'Planeswalker', 'Istantanei', 'Stregonerie', 'Incantesimi', 'Artefatti', 'Battaglie', 'Altro', 'Terre'];
  const COLORE_CSS = { W: '#e9dba6', U: '#2f80d6', B: '#7a5aa8', R: '#d6482f', G: '#2f9d5a' };

  const mazzoAttivo = () => S.mazzi.find(m => m.id === S.attivo) || null;
  const dati = id => S.carte[id] || visti.get(id) || null;
  const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function salvaTutto() {
    const usati = new Set();
    S.mazzi.forEach(m => m.carte.forEach(e => usati.add(e.id)));
    Object.keys(S.carte).forEach(id => { if (!usati.has(id)) delete S.carte[id]; });
    const ok = scrivi(CH_MAZZI, S.mazzi) && scrivi(CH_CARTE, S.carte) && scrivi(CH_ATTIVO, S.attivo);
    if (!ok) avviso('Non riesco a salvare i mazzi in questo browser (memoria piena o bloccata).');
  }

  /* ---------- Piccoli aiuti di grafica ---------- */
  let timerAvviso = 0;
  function avviso(testo) {
    const el = $('#avviso');
    el.textContent = testo;
    el.classList.add('visibile');
    clearTimeout(timerAvviso);
    timerAvviso = setTimeout(() => el.classList.remove('visibile'), 3200);
  }

  const simbolo = codice => {
    const c = codice.replace(/\//g, '').toUpperCase();
    return `<img class="mana" src="https://svgs.scryfall.io/card-symbols/${esc(c)}.svg" alt="${esc(codice)}" loading="lazy">`;
  };
  const conSimboli = testo => esc(testo).replace(/\{([^}]+)\}/g, (_, c) => simbolo(c));

  function categoria(c) {
    const t = c.tipo;
    if (/Land/.test(t)) return 'Terre';
    if (/Creature/.test(t)) return 'Creature';
    if (/Planeswalker/.test(t)) return 'Planeswalker';
    if (/Instant/.test(t)) return 'Istantanei';
    if (/Sorcery/.test(t)) return 'Stregonerie';
    if (/Enchantment/.test(t)) return 'Incantesimi';
    if (/Artifact/.test(t)) return 'Artefatti';
    if (/Battle/.test(t)) return 'Battaglie';
    return 'Altro';
  }

  const eBase = c => /Basic Land/.test(c.tipo) || /any number of cards named/i.test(c.testo || '');
  const ordina = (a, b) => (a.c.cmc - b.c.cmc) || a.c.nome.localeCompare(b.c.nome);

  function righe(m, side) {
    return m.carte.filter(e => !!e.side === side && dati(e.id)).map(e => ({ c: dati(e.id), q: e.q }));
  }
  const somma = r => r.reduce((t, x) => t + x.q, 0);

  /* ---------- Disegno del mazzo ---------- */
  function immagineCarta(c, tipo, indice) {
    const im = c.immagini[indice || 0] || c.immagini[0];
    if (!im) return `<span class="senza-img">${esc(c.nome)}</span>`;
    return `<img src="${esc(im[tipo])}" alt="${esc(c.nome)}" loading="lazy" decoding="async" width="488" height="680">`;
  }

  function avvisiCarta(c, totaleNome) {
    const a = [];
    if (c.legacy !== 'legal') a.push(c.legacy === 'banned' ? 'Bannata in Legacy' : 'Non legale in Legacy');
    if (!eBase(c) && totaleNome > 4) a.push('Più di 4 copie');
    return a;
  }

  function htmlCarta(c, q, side, a) {
    const bollo = a.length ? `<span class="bollo-avviso" title="${esc(a.join(', '))}">!</span>` : '';
    return `<article class="carta">
      <button class="immagine inclina" data-azione="apri" data-id="${c.id}" aria-label="Apri ${esc(c.nome)}">
        ${immagineCarta(c, 'normale')}
        ${bollo}
      </button>
      <div class="passi" role="group" aria-label="Copie di ${esc(c.nome)}">
        <button data-azione="meno" data-id="${c.id}" data-side="${side ? 1 : 0}" aria-label="Togli una copia di ${esc(c.nome)}">−</button>
        <span>${q}</span>
        <button data-azione="piu" data-id="${c.id}" data-side="${side ? 1 : 0}" aria-label="Aggiungi una copia di ${esc(c.nome)}">+</button>
      </div>
    </article>`;
  }

  function copiePerNome(m) {
    const t = {};
    m.carte.forEach(e => { const c = dati(e.id); if (c) t[c.nome] = (t[c.nome] || 0) + e.q; });
    return t;
  }

  function rendiMazzo() {
    const m = mazzoAttivo();
    $('#nome-mazzo').textContent = m ? m.nome : 'Nessun mazzo';
    const box = $('#mazzo');
    if (!m) { box.innerHTML = ''; $('#statistiche').innerHTML = ''; return; }
    const tot = copiePerNome(m);
    const main = righe(m, false).sort(ordina), side = righe(m, true).sort(ordina);
    if (!main.length && !side.length) {
      box.innerHTML = `<div class="vuoto cornice"><h2 class="titolo-sezione">Il mazzo è vuoto</h2>
        <p>Cerca le carte nel riquadro a destra (o nella scheda “Aggiungi carte”), oppure usa <b>Importa</b> per incollare una lista che hai già.</p></div>`;
      rendiStatistiche(m);
      rendiSfondo(m);
      return;
    }
    let h = '';
    GRUPPI.forEach(g => {
      const r = main.filter(x => categoria(x.c) === g);
      if (!r.length) return;
      h += `<section class="gruppo"><h3 class="titolo-gruppo">${g} <span>${somma(r)}</span></h3><div class="griglia">` +
        r.map(x => htmlCarta(x.c, x.q, false, avvisiCarta(x.c, tot[x.c.nome]))).join('') + '</div></section>';
    });
    if (side.length) {
      h += `<section class="gruppo gruppo-side"><h3 class="titolo-gruppo">Sideboard <span>${somma(side)}</span></h3><div class="griglia">` +
        side.map(x => htmlCarta(x.c, x.q, true, avvisiCarta(x.c, tot[x.c.nome]))).join('') + '</div></section>';
    }
    box.innerHTML = h;
    rendiStatistiche(m);
    rendiSfondo(m);
  }

  function contaColori(main) {
    const p = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    main.forEach(x => {
      (x.c.costo.match(/\{[^}]+\}/g) || []).forEach(s => {
        s.slice(1, -1).split('/').forEach(l => { if (p[l] != null) p[l] += x.q; });
      });
    });
    return p;
  }

  function rendiStatistiche(m) {
    const main = righe(m, false), side = righe(m, true);
    const nMain = somma(main), nSide = somma(side);
    const nonTerre = main.filter(x => categoria(x.c) !== 'Terre');
    const terre = nMain - somma(nonTerre);
    const curva = Array(8).fill(0);
    nonTerre.forEach(x => { curva[Math.min(7, Math.floor(x.c.cmc))] += x.q; });
    const maxC = Math.max(1, ...curva);
    const medio = nonTerre.length ? nonTerre.reduce((t, x) => t + x.c.cmc * x.q, 0) / somma(nonTerre) : 0;
    const p = contaColori(main);
    const maxP = Math.max(1, ...Object.values(p));
    const tot = copiePerNome(m);
    const problemi = [];
    [...main, ...side].forEach(x => avvisiCarta(x.c, tot[x.c.nome]).forEach(a => {
      const t = `${x.c.nome}: ${a}`; if (!problemi.includes(t)) problemi.push(t);
    }));

    const statoMain = nMain >= 60 ? `<span class="ok">✓ Mazzo completo</span>` : `<span class="no">Mancano ${60 - nMain} carte (minimo 60)</span>`;
    const statoSide = nSide <= 15 ? `<span class="ok">✓ Sideboard a posto</span>` : `<span class="no">${nSide - 15} carte di troppo (massimo 15)</span>`;

    $('#statistiche').innerHTML = `
      <div class="riquadro cornice"><h3>Le carte</h3>
        <div class="num-grande">${nMain}<small>nel mazzo</small></div>
        <div class="num-medio">${nSide}<small>nel sideboard</small></div>
        <p class="stato">${statoMain}</p><p class="stato">${statoSide}</p>
        <p class="nota">Terre: ${terre} · Costo medio: ${medio.toFixed(1).replace('.', ',')}</p>
      </div>
      <div class="riquadro cornice"><h3>Curva di mana</h3>
        <div class="curva">${curva.map((n, i) => `<div class="colonna"><span class="val">${n || ''}</span><div class="barra" style="height:${Math.round(n / maxC * 100)}%"></div><span class="et">${i === 7 ? '7+' : i}</span></div>`).join('')}</div>
        <p class="nota">Costo di mana delle carte che non sono terre.</p>
      </div>
      <div class="riquadro cornice"><h3>Colori</h3>
        <div class="colori">${Object.keys(p).filter(k => p[k]).map(k => `<div class="riga-colore">${simbolo(k)}<div class="nastro"><div style="width:${Math.round(p[k] / maxP * 100)}%;background:${COLORE_CSS[k]}"></div></div><b>${p[k]}</b></div>`).join('') || '<p class="nota">Nessun colore.</p>'}</div>
        ${problemi.length ? `<div class="problemi"><b>Da controllare</b><ul>${problemi.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      </div>`;
  }

  function rendiSfondo(m) {
    const p = contaColori(righe(m, false));
    const ord = Object.keys(p).filter(k => p[k]).sort((a, b) => p[b] - p[a]);
    const a = COLORE_CSS[ord[0]] || '#c9a24b', b = COLORE_CSS[ord[1]] || COLORE_CSS[ord[0]] || '#5b4a9a';
    const r = document.documentElement.style;
    r.setProperty('--glow-a', a);
    r.setProperty('--glow-b', b);
  }

  /* ---------- Modifica del mazzo ---------- */
  const entry = (m, id, side) => m.carte.find(e => e.id === id && !!e.side === !!side);

  function cambia(id, side, d) {
    const m = mazzoAttivo();
    if (!m) return;
    if (!S.carte[id]) { const c = visti.get(id); if (!c) return; S.carte[id] = c; }
    let e = entry(m, id, side);
    if (!e) { if (d <= 0) return; e = { id, q: 0, side: !!side }; m.carte.push(e); }
    e.q += d;
    if (e.q <= 0) m.carte = m.carte.filter(x => x !== e);
    salvaTutto();
    rendiMazzo();
    aggiornaContatori();
    aggiornaScheda();
  }

  /* ---------- Ricerca ---------- */
  function iniziaChips() {
    $('#chips-colori').innerHTML = COLORI.map(([k, n]) => `<button class="chip chip-mana" data-chip="colori" data-v="${k}" aria-pressed="false" aria-label="${n}" title="${n}">${simbolo(k)}</button>`).join('');
    $('#chips-tipi').innerHTML = TIPI.map(([k, n]) => `<button class="chip" data-chip="tipi" data-v="${k}" aria-pressed="false">${n}</button>`).join('');
  }

  function costruisciQuery() {
    const testo = $('#q').value.trim();
    const p = [];
    if (testo) p.push(testo);
    if (R.colori.size) p.push('(' + [...R.colori].map(c => 'c:' + c.toLowerCase()).join(' or ') + ')');
    if (R.tipi.size) p.push('(' + [...R.tipi].map(t => 't:' + t).join(' or ') + ')');
    if (!p.length) return '';
    if (!/legal:|f:|format:/.test(testo)) p.push('legal:legacy');
    p.push('game:paper', 'prefer:oldest');   // stampa classica, non quelle di crossover
    return p.join(' ');
  }

  let timerCerca = 0;
  function pianificaRicerca() { clearTimeout(timerCerca); timerCerca = setTimeout(cercaCarte, 350); }

  async function cercaCarte() {
    const q = costruisciQuery();
    const token = ++R.token;
    R.carte = []; R.prossima = null; R.totale = 0;
    if (!q) {
      $('#risultati').innerHTML = '';
      $('#esito-cerca').textContent = 'Scrivi un nome o scegli un filtro per vedere le carte.';
      $('#btn-altre').hidden = true;
      return;
    }
    $('#esito-cerca').textContent = 'Cerco…';
    try {
      const j = await Scryfall.cerca(q);
      if (token !== R.token) return;
      R.carte = j.carte; R.prossima = j.prossima; R.totale = j.totale;
      j.carte.forEach(c => visti.set(c.id, c));
      rendiRisultati();
    } catch (e) {
      if (token !== R.token) return;
      $('#esito-cerca').textContent = 'Non riesco a collegarmi a Scryfall. Controlla la connessione e riprova.';
      $('#risultati').innerHTML = '';
    }
  }

  async function altreCarte() {
    if (!R.prossima) return;
    const token = R.token;
    $('#btn-altre').disabled = true;
    try {
      const j = await Scryfall.cerca(null, R.prossima);
      if (token !== R.token) return;
      R.carte.push(...j.carte); R.prossima = j.prossima;
      j.carte.forEach(c => visti.set(c.id, c));
      rendiRisultati();
    } catch (e) { avviso('Non riesco a caricare altre carte.'); }
    $('#btn-altre').disabled = false;
  }

  function rendiRisultati() {
    $('#esito-cerca').textContent = R.carte.length
      ? `${R.totale.toLocaleString('it-IT')} ${R.totale === 1 ? 'carta trovata' : 'carte trovate'}`
      : 'Nessuna carta trovata. Prova con un altro nome.';
    $('#risultati').innerHTML = R.carte.map(c => `<div class="ris" data-id="${c.id}">
        <button class="immagine inclina" data-azione="apri" data-id="${c.id}" aria-label="Apri ${esc(c.nome)}">${immagineCarta(c, 'piccola')}</button>
        <p class="nome-ris">${esc(c.nome)}</p>
        <p class="in-mazzo" data-contatore></p>
        <div class="bottoni-ris">
          <button class="btn-mini" data-azione="piu" data-id="${c.id}" data-side="0">+ Mazzo</button>
          <button class="btn-mini" data-azione="piu" data-id="${c.id}" data-side="1">+ Side</button>
        </div>
      </div>`).join('');
    $('#btn-altre').hidden = !R.prossima;
    aggiornaContatori();
  }

  function aggiornaContatori() {
    const m = mazzoAttivo();
    $$('.ris').forEach(el => {
      const id = el.dataset.id;
      const a = m ? (entry(m, id, false) || { q: 0 }).q : 0, b = m ? (entry(m, id, true) || { q: 0 }).q : 0;
      const t = [];
      if (a) t.push(`Mazzo ×${a}`);
      if (b) t.push(`Side ×${b}`);
      el.querySelector('[data-contatore]').textContent = t.join(' · ');
      el.classList.toggle('presente', !!(a || b));
    });
  }

  /* ---------- Scheda di una carta ---------- */
  let schedaId = null, schedaFaccia = 0;

  function apriScheda(id) {
    if (!dati(id)) return;
    schedaId = id; schedaFaccia = 0;
    disegnaScheda();
    const d = $('#dlg-carta');
    if (!d.open) d.showModal();
  }

  function disegnaScheda() {
    const c = dati(schedaId);
    if (!c) return;
    const faccia = Math.min(schedaFaccia, c.immagini.length - 1);
    const leg = c.legacy === 'legal' ? '<span class="ok">Legale in Legacy</span>' : `<span class="no">${c.legacy === 'banned' ? 'Bannata in Legacy' : 'Non legale in Legacy'}</span>`;
    $('#scheda').innerHTML = `<div class="scheda">
      <div class="scheda-img"><div class="immagine">${immagineCarta(c, 'normale', faccia)}</div>
        ${c.immagini.length > 1 ? '<button class="btn btn-mini" data-azione="gira">Gira la carta</button>' : ''}</div>
      <div class="scheda-testo">
        <h2 class="titolo-sezione">${esc(c.nome)}</h2>
        <p class="scheda-costo">${conSimboli(c.costo)}</p>
        <p class="scheda-tipo">${esc(c.tipo)}</p>
        <div class="scheda-oracolo">${c.testo.split('\n').map(r => r === '//' ? '<hr>' : `<p>${conSimboli(r)}</p>`).join('')}</div>
        <p class="stato">${leg}</p>
        <div class="contatori" id="contatori-scheda"></div>
        <p class="nota"><a href="${esc(c.scryfall)}" target="_blank" rel="noopener">Apri su Scryfall</a></p>
      </div></div>`;
    aggiornaScheda();
  }

  function aggiornaScheda() {
    const box = $('#contatori-scheda');
    if (!box) return;
    const m = mazzoAttivo();
    const q = side => m ? (entry(m, schedaId, side) || { q: 0 }).q : 0;
    const riga = (nome, side) => `<div class="riga-q"><span>${nome}</span><div class="passi">
      <button data-azione="meno" data-id="${schedaId}" data-side="${side}" aria-label="Togli una copia">−</button><span>${q(!!side)}</span>
      <button data-azione="piu" data-id="${schedaId}" data-side="${side}" aria-label="Aggiungi una copia">+</button></div></div>`;
    box.innerHTML = riga('Nel mazzo', 0) + riga('Nel sideboard', 1);
  }

  /* ---------- Liste: lettura e scrittura ---------- */
  const INTESTAZIONI_SIDE = /^(sideboard|side|sb)\s*:?$/i;
  const INTESTAZIONI_MAIN = /^(deck|main|mainboard|main deck)\s*:?$/i;
  const INTESTAZIONI_FINE = /^(maybeboard|considering|tokens?)\s*:?$/i;

  function leggiLista(testo) {
    const voci = [];
    let side = false, esplicito = false, haMain = false, fine = false;
    for (let riga of testo.split(/\r?\n/)) {
      riga = riga.trim();
      if (fine) break;
      if (!riga) { if (haMain && !esplicito && !side) side = true; continue; }
      if (riga.startsWith('#') || riga.startsWith('//')) continue;
      if (INTESTAZIONI_SIDE.test(riga)) { side = true; esplicito = true; continue; }
      if (INTESTAZIONI_MAIN.test(riga)) { side = false; esplicito = true; continue; }
      if (INTESTAZIONI_FINE.test(riga)) { fine = true; continue; }
      let s = side;
      if (/^SB:\s*/i.test(riga)) { s = true; riga = riga.replace(/^SB:\s*/i, ''); }
      const m = riga.match(/^(\d+)\s*x?\s+(.+)$/);
      if (!m) continue;
      let nome = m[2].replace(/\s+\*[A-Za-z]+\*\s*$/, '').trim(), set = null, num = null;
      const m2 = nome.match(/^(.*?)\s+\(([A-Za-z0-9]{2,6})\)\s*([^\s]+)?$/);
      if (m2) { nome = m2[1].trim(); set = m2[2].toLowerCase(); num = m2[3] || null; }
      voci.push({ q: parseInt(m[1], 10), nome, set, num, side: s });
      if (!s) haMain = true;
    }
    return voci;
  }

  const chiaveSet = c => `${c.set}/${c.numero}`.toLowerCase();
  const chiaveNome = n => n.toLowerCase();
  const nomiCarta = c => [c.nome, c.nome.split(' // ')[0]].map(chiaveNome);

  /* Trova le carte di una lista: prima tra quelle gia' note, poi su Scryfall */
  async function risolvi(voci, conosciute) {
    const indice = new Map();
    const aggiungi = c => { indice.set(chiaveSet(c), c); nomiCarta(c).forEach(n => { if (!indice.has('n:' + n)) indice.set('n:' + n, c); }); };
    Object.values(S.carte).forEach(aggiungi);
    visti.forEach(aggiungi);
    (conosciute || []).forEach(aggiungi);
    const trova = v => (v.set && v.num && indice.get(`${v.set}/${v.num}`.toLowerCase())) || indice.get('n:' + chiaveNome(v.nome));

    const mancano = voci.filter(v => !trova(v));
    if (mancano.length) {
      const visto = new Set(), ids = [];
      mancano.forEach(v => {
        const k = v.set && v.num ? `${v.set}/${v.num}` : 'n:' + chiaveNome(v.nome);
        if (visto.has(k)) return; visto.add(k);
        ids.push(v.set && v.num ? { set: v.set, collector_number: v.num } : { name: v.nome.split(' // ')[0] });
      });
      const r1 = await Scryfall.collezione(ids);
      r1.carte.forEach(aggiungi);
      const riprova = voci.filter(v => !trova(v));
      if (riprova.length) {
        const nomi = [...new Set(riprova.map(v => chiaveNome(v.nome)))].map(n => ({ name: riprova.find(v => chiaveNome(v.nome) === n).nome.split(' // ')[0] }));
        const r2 = await Scryfall.collezione(nomi);
        r2.carte.forEach(aggiungi);
      }
    }
    const trovate = [], nonTrovate = [];
    voci.forEach(v => { const c = trova(v); if (c) trovate.push({ voce: v, c }); else nonTrovate.push(v.nome); });
    return { trovate, nonTrovate: [...new Set(nonTrovate)] };
  }

  function creaMazzo(nome, trovate) {
    const m = { id: nuovoId(), nome, carte: [] };
    trovate.forEach(({ voce, c }) => {
      S.carte[c.id] = c;
      const e = entry(m, c.id, voce.side);
      if (e) e.q += voce.q; else m.carte.push({ id: c.id, q: voce.q, side: !!voce.side });
    });
    S.mazzi.push(m);
    S.attivo = m.id;
    salvaTutto();
    return m;
  }

  function testoLista(m) {
    const f = (r) => r.map(x => `${x.q} ${x.c.nome} (${x.c.set.toUpperCase()}) ${x.c.numero}`).join('\n');
    const main = righe(m, false).sort(ordina), side = righe(m, true).sort(ordina);
    return f(main) + (side.length ? '\n\nSideboard\n' + f(side) : '');
  }

  /* ---------- Finestre ---------- */
  function chiedi({ titolo, testo = '', campo = false, valore = '', ok = 'Conferma' }) {
    return new Promise(risolvi => {
      const d = $('#dlg-chiedi');
      $('#chiedi-titolo').textContent = titolo;
      $('#chiedi-testo').textContent = testo;
      $('#chiedi-testo').hidden = !testo;
      const input = $('#chiedi-campo');
      input.hidden = !campo; input.value = valore;
      $('#chiedi-ok').textContent = ok;
      d.addEventListener('close', () => {
        risolvi(d.returnValue === 'ok' ? (campo ? input.value.trim() : true) : null);
      }, { once: true });
      d.returnValue = '';
      d.showModal();
      if (campo) { input.focus(); input.select(); }
    });
  }

  function disegnaListaMazzi() {
    $('#lista-mazzi').innerHTML = S.mazzi.map(m => {
      const n = m.carte.filter(e => !e.side).reduce((t, e) => t + e.q, 0), s = m.carte.filter(e => e.side).reduce((t, e) => t + e.q, 0);
      return `<li class="${m.id === S.attivo ? 'attivo' : ''}"><div><b>${esc(m.nome)}</b><span>${n} nel mazzo · ${s} nel sideboard</span></div>
        <div class="bottoni-riga"><button class="btn-mini" data-azione="apri-mazzo" data-mazzo="${m.id}">Apri</button>
        <button class="btn-mini pericolo" data-azione="elimina-mazzo" data-mazzo="${m.id}">Elimina</button></div></li>`;
    }).join('') || '<li class="nessuno">Non hai ancora nessun mazzo.</li>';
  }

  function vai(vista) {
    document.body.dataset.vista = vista;
    $$('.schede [data-vai]').forEach(b => b.setAttribute('aria-selected', b.dataset.vai === vista ? 'true' : 'false'));
    window.scrollTo({ top: 0 });
  }

  function applicaTema(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(CH_TEMA, t); } catch (e) {}
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#efe6d0' : '#0b0a12');
  }

  /* ---------- Azioni (un solo punto che gestisce tutti i pulsanti) ---------- */
  const azioni = {
    apri: b => apriScheda(b.dataset.id),
    piu: b => cambia(b.dataset.id, b.dataset.side === '1', 1),
    meno: b => cambia(b.dataset.id, b.dataset.side === '1', -1),
    gira: () => { schedaFaccia = (schedaFaccia + 1) % (dati(schedaId).immagini.length); disegnaScheda(); },
    chiudi: b => { const d = b.closest('dialog'); if (d) d.close(); },
    tema: () => applicaTema(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light'),
    altre: () => altreCarte(),
    mazzi: () => { disegnaListaMazzi(); $('#dlg-mazzi').showModal(); },
    'apri-mazzo': b => { S.attivo = b.dataset.mazzo; salvaTutto(); rendiMazzo(); aggiornaContatori(); $('#dlg-mazzi').close(); vai('mazzo'); },
    'elimina-mazzo': async b => {
      const m = S.mazzi.find(x => x.id === b.dataset.mazzo);
      if (!m) return;
      const ok = await chiedi({ titolo: 'Eliminare il mazzo?', testo: `“${m.nome}” verrà cancellato da questo dispositivo e non si può recuperare.`, ok: 'Elimina' });
      if (!ok) return;
      S.mazzi = S.mazzi.filter(x => x !== m);
      if (S.attivo === m.id) S.attivo = S.mazzi[0] ? S.mazzi[0].id : null;
      salvaTutto(); rendiMazzo(); aggiornaContatori(); disegnaListaMazzi();
    },
    nuovo: async () => {
      const nome = await chiedi({ titolo: 'Nuovo mazzo', testo: 'Che nome gli diamo?', campo: true, valore: 'Nuovo mazzo', ok: 'Crea' });
      if (!nome) return;
      creaMazzo(nome, []);
      $('#dlg-mazzi').close();
      rendiMazzo(); aggiornaContatori();
      vai('cerca');
      $('#q').focus({ preventScroll: true });
    },
    rinomina: async () => {
      const m = mazzoAttivo(); if (!m) return;
      const nome = await chiedi({ titolo: 'Rinomina il mazzo', campo: true, valore: m.nome, ok: 'Salva' });
      if (!nome) return;
      m.nome = nome; salvaTutto(); rendiMazzo();
    },
    copia: async () => {
      const m = mazzoAttivo(); if (!m) return;
      const t = testoLista(m);
      try { await navigator.clipboard.writeText(t); avviso('Lista copiata. Puoi incollarla dove vuoi.'); }
      catch (e) { avviso('Non riesco a copiare da qui.'); }
    },
    importa: () => { $('#imp-esito').textContent = ''; $('#dlg-importa').showModal(); },
    'importa-ok': async () => {
      const testo = $('#imp-testo').value, nome = $('#imp-nome').value.trim() || 'Mazzo importato';
      const voci = leggiLista(testo);
      const esito = $('#imp-esito');
      if (!voci.length) { esito.textContent = 'Non ho trovato nessuna carta. Scrivi una carta per riga, ad esempio “4 Swords to Plowshares”.'; return; }
      const btn = $('#btn-importa-ok');
      btn.disabled = true; esito.textContent = 'Cerco le carte su Scryfall…';
      try {
        const { trovate, nonTrovate } = await risolvi(voci);
        if (!trovate.length) { esito.textContent = 'Non ho riconosciuto nessuna carta. Controlla i nomi (in inglese).'; return; }
        creaMazzo(nome, trovate);
        $('#dlg-importa').close(); $('#imp-testo').value = '';
        rendiMazzo(); aggiornaContatori(); vai('mazzo');
        avviso(nonTrovate.length ? `Importato. Non ho trovato: ${nonTrovate.join(', ')}` : 'Mazzo importato.');
      } catch (e) { esito.textContent = 'Non riesco a collegarmi a Scryfall. Riprova tra poco.'; }
      finally { btn.disabled = false; }
    }
  };

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-azione]');
    if (b && azioni[b.dataset.azione]) { azioni[b.dataset.azione](b); return; }
    const v = ev.target.closest('[data-vai]');
    if (v) { vai(v.dataset.vai); return; }
    const ch = ev.target.closest('[data-chip]');
    if (ch) {
      const set = R[ch.dataset.chip], val = ch.dataset.v;
      if (set.has(val)) set.delete(val); else set.add(val);
      ch.setAttribute('aria-pressed', set.has(val) ? 'true' : 'false');
      cercaCarte();
      return;
    }
    if (ev.target.tagName === 'DIALOG') ev.target.close();   // tocco fuori dalla finestra
  });

  /* Carte che si inclinano col mouse (solo con il mouse, non col dito) */
  document.addEventListener('pointermove', ev => {
    if (ev.pointerType !== 'mouse') return;
    const el = ev.target.closest && ev.target.closest('.inclina');
    if (!el) return;
    const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    el.style.setProperty('--rx', ((x - 0.5) * 12).toFixed(1) + 'deg');
    el.style.setProperty('--ry', ((0.5 - y) * 12).toFixed(1) + 'deg');
    el.style.setProperty('--mx', (x * 100).toFixed(0) + '%');
    el.style.setProperty('--my', (y * 100).toFixed(0) + '%');
  });
  document.addEventListener('pointerout', ev => {
    const el = ev.target.closest && ev.target.closest('.inclina');
    if (el && !el.contains(ev.relatedTarget)) { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); }
  });

  /* Immagini: compaiono con una dissolvenza quando sono pronte */
  document.addEventListener('load', ev => { if (ev.target.tagName === 'IMG') ev.target.classList.add('ok'); }, true);
  document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG' && !ev.target.classList.contains('mana')) ev.target.classList.add('rotta'); }, true);

  $('#q').addEventListener('input', pianificaRicerca);
  $('#q').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); clearTimeout(timerCerca); cercaCarte(); ev.target.blur(); } });

  /* ---------- Avvio ---------- */
  async function creaEsempio() {
    try {
      const [rc, rm] = await Promise.all([fetch('data/carte.json'), fetch('data/mazzi/death-and-taxes.txt')]);
      if (!rc.ok || !rm.ok) throw new Error('file mancanti');
      const carte = Object.values(await rc.json());
      const voci = leggiLista(await rm.text());
      const { trovate } = await risolvi(voci, carte);
      creaMazzo('Death & Taxes 2027', trovate);
    } catch (e) {
      creaMazzo('Il mio primo mazzo', []);
    }
  }

  async function avvia() {
    iniziaChips();
    if (!S.mazzi.length) await creaEsempio();
    if (!S.mazzi.find(m => m.id === S.attivo)) S.attivo = S.mazzi[0] ? S.mazzi[0].id : null;
    rendiMazzo();
    cercaCarte();
  }
  avvia();
})();
