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

  function disegnaHome() {
    const box = $('#home-mazzi');
    if (!box) return;
    if (!S.mazzi.length) { box.innerHTML = ''; return; }
    const tile = m => {
      const main = righe(m, false).filter(x => !/Land/.test(x.c.tipo) && x.c.immagini.length).sort((a, b) => b.c.cmc - a.c.cmc);
      const tre = main.slice(0, 3).reverse();
      const n = m.carte.filter(e => !e.side).reduce((t, e) => t + e.q, 0), sd = m.carte.filter(e => e.side).reduce((t, e) => t + e.q, 0);
      return `<button class="home-mazzo" data-azione="apri-mazzo" data-mazzo="${m.id}">
        <span class="ventaglio" aria-hidden="true">${tre.map(x => `<span class="vc">${immagineCarta(x.c, 'piccola')}</span>`).join('')}</span>
        <span><b>${esc(m.nome)}</b><span class="n">${n} nel mazzo · ${sd} nel sideboard</span></span></button>`;
    };
    box.innerHTML = `<h2 class="titolo-sezione home-h2">I tuoi mazzi</h2><div class="home-mazzi-lista">${S.mazzi.map(tile).join('')}</div>`;
  }

  function rendiMazzo() {
    rendiMazzoInterno();
    disegnaHome();
    document.dispatchEvent(new CustomEvent('lc:mazzo'));       // le altre sezioni (mano di prova...) si aggiornano
  }

  function rendiMazzoInterno() {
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
        <div class="colori">${Object.keys(p).filter(k => p[k]).map(k => `<div class="riga-colore">${simbolo(k)}<div class="nastro"><div style="width:${Math.round(p[k] / maxP * 100)}%;background:${COLORE_CSS[k]}"></div></div><b>${p[k]}</b></div>`).join('') || '<p class="nota">Mazzo senza colore: carte incolori (artefatti e terre).</p>'}</div>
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
      await aggiungiItaliano(token);
    } catch (e) {
      if (token !== R.token) return;
      $('#esito-cerca').textContent = 'Non riesco a collegarmi a Scryfall. Controlla la connessione e riprova.';
      $('#risultati').innerHTML = '';
    }
  }

  /* Nome in italiano ("Fulmine", "Madre delle Rune"): trova le carte e le mostra nella stampa originale (inglese), con il nome italiano sotto */
  async function aggiungiItaliano(token) {
    const testo = $('#q').value.trim();
    if (testo.length < 3 || /[:<>=!"]/.test(testo)) return;
    const p = [`lang:it ${testo}`];
    if (R.colori.size) p.push('(' + [...R.colori].map(c => 'c:' + c.toLowerCase()).join(' or ') + ')');
    if (R.tipi.size) p.push('(' + [...R.tipi].map(t => 't:' + t).join(' or ') + ')');
    p.push('legal:legacy', 'game:paper');
    try {
      const it = await Scryfall.cerca(p.join(' '));
      if (token !== R.token || !it.carte.length) return;
      const gia = new Set(R.carte.map(c => c.nome));
      const nomiIt = new Map();
      it.carte.forEach(c => { if (!gia.has(c.nome) && !nomiIt.has(c.nome)) nomiIt.set(c.nome, c.stampatoIt || ''); });
      const nomi = [...nomiIt.keys()].slice(0, 30);
      if (!nomi.length) return;
      const inglesi = await Scryfall.piuVecchie(nomi);
      if (token !== R.token) return;
      inglesi.forEach(c => { c.nomeIt = nomiIt.get(c.nome) || ''; visti.set(c.id, c); });
      R.carte = R.carte.concat(inglesi.sort((x, y) => x.nome.localeCompare(y.nome)));
      R.totale += inglesi.length;
      rendiRisultati();
    } catch (e) { /* la ricerca in inglese resta */ }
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
        <button class="immagine inclina" data-azione="apri" data-id="${c.id}" aria-label="Apri ${esc(c.nome)}">${immagineCarta(c, 'normale')}</button>
        <p class="nome-ris">${esc(c.nome)}</p>${c.nomeIt ? `<p class="nome-ris-it">${esc(c.nomeIt)}</p>` : ''}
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
      const id = el.dataset.id, c = dati(id);
      const a = m ? (entry(m, id, false) || { q: 0 }).q : 0, b = m ? (entry(m, id, true) || { q: 0 }).q : 0;
      let na = 0, nb = 0;                                   // copie con lo stesso nome, di qualunque espansione
      if (m && c) m.carte.forEach(e => { const x = dati(e.id); if (x && x.nome === c.nome) { if (e.side) nb += e.q; else na += e.q; } });
      const t = [];
      if (na) t.push(`Mazzo ×${na}`);
      if (nb) t.push(`Side ×${nb}`);
      const altra = (na + nb) > (a + b) ? ' · altra espansione' : '';
      el.querySelector('[data-contatore]').textContent = t.length ? t.join(' · ') + altra : '';
      el.classList.toggle('presente', !!(na || nb));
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
        <p class="scheda-nome-it" id="scheda-nome-it"></p>
        <p class="scheda-costo">${conSimboli(c.costo)}</p>
        <p class="scheda-tipo" id="scheda-tipo">${esc(c.tipo)}</p>
        <div class="scheda-oracolo" id="scheda-oracolo">${c.testo.split('\n').map(r => r === '//' ? '<hr>' : `<p>${conSimboli(r)}</p>`).join('')}</div>
        <p class="nota" id="scheda-lingua"></p>
        <p class="stato">${leg}</p>
        <div id="stampa-scheda"></div>
        <div class="contatori" id="contatori-scheda"></div>
        <p class="nota"><a href="${esc(c.scryfall)}" target="_blank" rel="noopener">Apri su Scryfall</a></p>
      </div></div>`;
    const fr = c.nome.split(' // ')[0];
    stampeCorrenti = cacheStampe.get(fr) || null;
    aggiornaScheda();
    caricaStampe();
    caricaItaliano();
  }

  /* ---------- Testo della carta come stampato in italiano ---------- */
  const cacheIt = new Map();       // nome (prima faccia) -> { ... } | false
  let schedaIT = true;
  function mostraTesto() {
    const c = dati(schedaId);
    if (!c || !$('#scheda-oracolo')) return;
    const it = cacheIt.get(c.nome.split(' // ')[0]);
    const usa = schedaIT && it;
    const righe = t => t.split('\n').map(r => r === '//' ? '<hr>' : `<p>${conSimboli(r)}</p>`).join('');
    $('#scheda-oracolo').innerHTML = usa ? righe(it.testo || c.testo) : righe(c.testo);
    $('#scheda-tipo').textContent = usa && it.tipo ? it.tipo : c.tipo;
    $('#scheda-nome-it').textContent = usa && it.nome && it.nome !== c.nome ? it.nome : '';
    const l = $('#scheda-lingua');
    if (it) l.innerHTML = `${usa ? 'Testo come stampato sulla carta in italiano' : 'Testo in inglese'} · <button class="btn-mini" data-azione="lingua">${usa ? 'Leggi in inglese' : 'Leggi in italiano'}</button>`;
    else if (it === false) l.textContent = 'Questa carta non è mai stata stampata in italiano: il testo è in inglese.';
    else l.textContent = 'Cerco il testo in italiano…';
  }
  async function caricaItaliano() {
    const c = dati(schedaId);
    if (!c) return;
    const k = c.nome.split(' // ')[0], id = schedaId;
    if (!cacheIt.has(k)) {
      mostraTesto();
      let r;
      try { r = await Scryfall.stampaItaliana(k); } catch (e) { r = undefined; }
      if (r === undefined) { if (id === schedaId && $('#scheda-lingua')) $('#scheda-lingua').textContent = 'Non riesco a caricare il testo in italiano (controlla la connessione).'; return; }
      cacheIt.set(k, r || false);
    }
    if (id === schedaId) mostraTesto();
  }

  /* ---------- Scelta dell'espansione (stampa) della carta ---------- */
  const cacheStampe = new Map();
  let stampeCorrenti = null;           // elenco delle stampe della carta aperta
  const nomeStampa = x => `${x.nomeSet || x.set.toUpperCase()} (${x.set.toUpperCase()}) · ${(x.data || '').slice(0, 4) || '?'} · n. ${x.numero}`;
  const copie = id => { const m = mazzoAttivo(); return m ? { a: (entry(m, id, false) || { q: 0 }).q, b: (entry(m, id, true) || { q: 0 }).q } : { a: 0, b: 0 }; };
  const testoCopie = ({ a, b }) => [a ? `${a} nel mazzo` : '', b ? `${b} nel side` : ''].filter(Boolean).join(' · ');
  /* copie del mazzo con lo stesso NOME (qualunque espansione) */
  function copiePerNomeCarta(nome) {
    const m = mazzoAttivo(), r = { a: 0, b: 0, altre: 0 };
    if (!m) return r;
    m.carte.forEach(e => { const c = dati(e.id); if (c && c.nome === nome) { if (e.side) r.b += e.q; else r.a += e.q; if (e.id !== schedaId) r.altre += e.q; } });
    return r;
  }

  async function caricaStampe() {
    const box = $('#stampa-scheda');
    const c = dati(schedaId);
    if (!box || !c) return;
    const id = schedaId;
    const frontale = c.nome.split(' // ')[0];
    let lista = cacheStampe.get(frontale);
    if (!lista) {
      box.innerHTML = '<p class="nota">Cerco le espansioni di questa carta…</p>';
      try { lista = await Scryfall.stampe(frontale); } catch (e) { lista = null; }
      if (lista && lista.length) cacheStampe.set(frontale, lista);
    }
    if (id !== schedaId || !$('#stampa-scheda')) return;
    if (!lista || !lista.length) { $('#stampa-scheda').innerHTML = '<p class="nota">Non riesco a caricare le espansioni (controlla la connessione).</p>'; return; }
    lista.forEach(x => { if (!S.carte[x.id]) visti.set(x.id, x); });
    stampeCorrenti = lista;
    renderStampe();
  }

  function renderStampe() {
    const box = $('#stampa-scheda'), c = dati(schedaId);
    if (!box || !c || !stampeCorrenti) return;
    const lista = stampeCorrenti, id = schedaId;
    const att = lista.find(x => x.id === id) || c;
    const tot = copiePerNomeCarta(c.nome);
    const mie = copie(id);
    const riepilogo = (tot.a + tot.b)
      ? `<p class="nota riepilogo-copie">Nel tuo mazzo hai <b>${tot.a}</b> ${tot.a === 1 ? 'copia' : 'copie'}${tot.b ? ` e <b>${tot.b}</b> nel side` : ''} di questa carta${tot.altre ? ` (${tot.altre} di un'altra espansione)` : ''}.</p>` : '';
    const sostituisci = (!mie.a && !mie.b && tot.altre) ? `<button class="btn btn-mini" data-azione="sostituisci">Usa questa stampa al posto di quelle che hai nel mazzo</button>` : '';
    box.innerHTML = `<p class="etichetta-gruppo">Espansione della carta</p>
      <div class="tendina" data-tendina="stampa"><button type="button" class="tendina-bottone" aria-haspopup="listbox" aria-expanded="false"><span class="t-nome">${esc(nomeStampa(att))}</span><span class="t-quota">${esc(testoCopie(mie))}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <ul class="tendina-lista" role="listbox" hidden>${lista.map(x => `<li role="option" aria-selected="${x.id === id}"><button type="button" data-azione="stampa" data-id="${esc(x.id)}"><span class="t-nome">${esc(nomeStampa(x))}</span><span class="t-quota">${esc(testoCopie(copie(x.id)))}</span></button></li>`).join('')}</ul></div>
      ${riepilogo}${sostituisci}
      <p class="nota">La prima della lista è l'espansione originale. Le espansioni che hai già nel mazzo hanno scritto quante copie sono.</p>`;
  }

  /* guarda un'altra stampa della stessa carta (il mazzo non cambia) */
  function vediStampa(nuovoId) {
    if (!dati(nuovoId) || nuovoId === schedaId) return;
    schedaId = nuovoId; schedaFaccia = 0;
    disegnaScheda();
  }

  /* sposta tutte le copie del mazzo di questa carta (qualunque espansione) sulla stampa che stai guardando */
  function sostituisciStampe() {
    const m = mazzoAttivo(), nuova = dati(schedaId);
    if (!m || !nuova) return;
    const altre = m.carte.filter(e => { const c = dati(e.id); return c && c.nome === nuova.nome && e.id !== schedaId; });
    if (!altre.length) return;
    altre.forEach(e => {
      const gia = m.carte.find(x => x !== e && x.id === schedaId && !!x.side === !!e.side);
      if (gia) { gia.q += e.q; m.carte.splice(m.carte.indexOf(e), 1); } else e.id = schedaId;
    });
    S.carte[schedaId] = nuova;
    salvaTutto(); rendiMazzo(); aggiornaContatori();
    disegnaScheda();
    avviso("Fatto: ora nel mazzo c'è questa stampa.");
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
    renderStampe();
  }

  /* ---------- Creazione dei mazzi e testo della lista ---------- */
  /* items: [{ card, q, side }] */
  function mettiNelMazzo(m, items) {
    items.forEach(({ card, q, side }) => {
      S.carte[card.id] = card;
      const e = entry(m, card.id, side);
      if (e) e.q += q; else m.carte.push({ id: card.id, q, side: !!side });
    });
  }

  function creaMazzo(nome, items) {
    const m = { id: nuovoId(), nome, carte: [] };
    mettiNelMazzo(m, items);
    S.mazzi.push(m);
    S.attivo = m.id;
    salvaTutto();
    if (document.body.dataset.sezione === 'home') vaiSezione('mazzo');
    return m;
  }

  function testoLista(m) {
    const f = (r) => r.map(x => `${x.q} ${x.c.nome} (${x.c.set.toUpperCase()}) ${x.c.numero}`).join('\n');
    const perTipo = (a, b) => (GRUPPI.indexOf(categoria(a.c)) - GRUPPI.indexOf(categoria(b.c))) || ordina(a, b);
    const main = righe(m, false).sort(perTipo), side = righe(m, true).sort(perTipo);
    return f(main) + (side.length ? '\n\nSideboard\n' + f(side) : '');
  }

  /* ---------- Importazione "a tutto" ---------- */
  const imp = { trovate: [], sconosciute: [], nomeFile: '' };

  function mostraPasso(n) { $('#imp-passo1').hidden = n !== 1; $('#imp-passo2').hidden = n !== 2; $('#dlg-importa').classList.toggle('passo2', n === 2); }

  function apriImporta() {
    $('#imp-esito').textContent = '';
    $('#imp-nomefile').textContent = 'Testo, CSV o PDF. Puoi anche trascinarlo qui.';
    imp.nomeFile = '';
    $('#btn-imp-aggiungi').hidden = !mazzoAttivo();
    mostraPasso(1);
    $('#dlg-importa').showModal();
  }

  function leggiBackup(testo) {
    const t = testo.trim();
    if (t[0] !== '{') return null;
    try { const j = JSON.parse(t); return j && j.app === 'legacy-coach' && Array.isArray(j.mazzi) ? j : null; } catch (e) { return null; }
  }

  /* Una carta presa da un file va controllata: niente indirizzi strani nelle immagini e nei link */
  function cartaValida(c) {
    const img = u => typeof u === 'string' && /^https:\/\/cards\.scryfall\.io\//.test(u);
    return c && typeof c === 'object' && typeof c.id === 'string' && typeof c.nome === 'string' && typeof c.tipo === 'string' &&
      Array.isArray(c.immagini) && c.immagini.length && c.immagini.every(i => i && img(i.normale) && img(i.piccola)) &&
      typeof c.set === 'string' && typeof c.numero === 'string' &&
      typeof c.scryfall === 'string' && /^https:\/\/scryfall\.com\//.test(c.scryfall);
  }

  async function ripristinaBackup(bk) {
    const ok = await chiedi({ titolo: 'Ripristinare i mazzi?', testo: `Nel file ci sono ${bk.mazzi.length} mazzi. Li aggiungo a quelli che hai già: non cancello niente.`, ok: 'Ripristina' });
    if (!ok) return;
    const carte = {};
    Object.entries(bk.carte || {}).forEach(([id, c]) => {
      if (!cartaValida(c)) return;
      carte[id] = {
        id: c.id, nome: c.nome, set: c.set, numero: c.numero, costo: String(c.costo || ''), cmc: +c.cmc || 0, tipo: c.tipo,
        testo: String(c.testo || ''), colori: [], identita: [], produce: [], legacy: String(c.legacy || '?'),
        immagini: c.immagini.map(i => ({ piccola: i.piccola, normale: i.normale })), scryfall: c.scryfall
      };
    });
    let n = 0;
    bk.mazzi.forEach(m => {
      const voci = (Array.isArray(m.carte) ? m.carte : []).filter(e => e && carte[e.id] && e.q > 0).map(e => ({ card: carte[e.id], q: Math.min(99, e.q | 0), side: !!e.side }));
      if (!voci.length) return;
      creaMazzo(String(m.nome || 'Mazzo').slice(0, 60), voci); n++;
    });
    $('#dlg-importa').close();
    rendiMazzo(); aggiornaContatori(); vai('mazzo');
    avviso(n ? `Ripristinati ${n} mazzi.` : 'Nel file non ho trovato mazzi utilizzabili.');
  }

  async function importaLeggi() {
    const esito = $('#imp-esito'), btn = $('#btn-importa-leggi');
    if (btn.disabled) return;
    const testo = $('#imp-testo').value;
    if (!testo.trim()) { esito.textContent = 'Incolla una lista oppure scegli un file.'; return; }
    const bk = leggiBackup(testo);
    if (bk) { ripristinaBackup(bk); return; }
    const { voci, primaRiga, titolo } = Lista.leggi(testo);
    if (!voci.length) { esito.textContent = 'Non ho trovato nessuna carta in questo testo.'; return; }
    btn.disabled = true;
    try {
      const noti = [...Object.values(S.carte), ...visti.values()];
      const r = await Lista.risolvi(voci, { note: noti, progresso: t => { esito.textContent = t; } });
      if (!r.trovate.length) { esito.textContent = 'Non ho riconosciuto nessuna carta. Controlla di aver incollato i nomi delle carte.'; return; }
      imp.trovate = r.trovate; imp.sconosciute = r.sconosciute;
      let nome = titolo || '';
      if (!nome && primaRiga && r.sconosciute.includes(primaRiga) && primaRiga.length <= 50) nome = primaRiga;
      if (!nome) nome = imp.nomeFile || 'Mazzo importato';
      $('#imp-nome').value = nome.slice(0, 60);
      disegnaAnteprima();
      esito.textContent = '';
      mostraPasso(2);
    } catch (e) { esito.textContent = 'Non riesco a collegarmi a Scryfall. Controlla la connessione e riprova.'; }
    finally { btn.disabled = false; }
  }

  function disegnaAnteprima() {
    imp.trovate.forEach((x, i) => { x.k = i; });
    const n = l => l.reduce((t, x) => t + x.q, 0);
    const main = imp.trovate.filter(x => !x.side), side = imp.trovate.filter(x => x.side);
    const sezione = lista => GRUPPI.map(g => {
      const r = lista.filter(x => categoria(x.card) === g).sort((a, b) => (a.card.cmc - b.card.cmc) || a.card.nome.localeCompare(b.card.nome));
      return r.length ? `<h4 class="sotto">${g} <span>${n(r)}</span></h4><div class="pillole">${r.map(x => `<button class="pillola" data-azione="sposta" data-k="${x.k}" title="Tocca per spostare tra mazzo e sideboard"><b>${x.q}</b> ${esc(x.card.nome)}</button>`).join('')}</div>` : '';
    }).join('');
    let h = `<p class="riassunto">Ho riconosciuto <b>${n(main)}</b> carte nel mazzo${side.length ? ` e <b>${n(side)}</b> nel sideboard` : ''}.</p>`;
    if (n(main) && n(main) < 60) h += `<p class="avviso-lieve">Nel mazzo ci sono ${n(main)} carte: in Legacy ne servono almeno 60. Puoi completarlo dopo.</p>`;
    h += `<h3 class="titolo-gruppo piccolo">Mazzo</h3>${sezione(main) || '<p class="nota">Nessuna carta.</p>'}`;
    if (side.length) h += `<h3 class="titolo-gruppo piccolo">Sideboard</h3>${sezione(side)}`;
    h += '<p class="nota">Se una carta è nel posto sbagliato, toccala: passa dal mazzo al sideboard e viceversa.</p>';
    if (imp.sconosciute.length) {
      h += `<details class="sconosciute"${imp.sconosciute.length <= 5 ? ' open' : ''}><summary>${imp.sconosciute.length} ${imp.sconosciute.length === 1 ? 'riga non capita' : 'righe non capite'} (lasciate fuori)</summary><ul>${imp.sconosciute.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`;
    }
    $('#imp-anteprima').innerHTML = h;
  }

  function creaDaImport(aggiungi) {
    const items = imp.trovate.map(x => ({ card: x.card, q: x.q, side: x.side }));
    if (!items.length) return;
    if (aggiungi) {
      const m = mazzoAttivo();
      if (!m) return;
      mettiNelMazzo(m, items);
      salvaTutto();
    } else {
      creaMazzo($('#imp-nome').value.trim() || 'Mazzo importato', items);
    }
    $('#dlg-importa').close();
    $('#imp-testo').value = '';
    rendiMazzo(); aggiornaContatori(); vai('mazzo');
    const fuori = imp.sconosciute.length;
    avviso((aggiungi ? 'Carte aggiunte al mazzo.' : 'Mazzo creato.') + (fuori ? ` Righe lasciate fuori: ${fuori}.` : ''));
  }

  // Se incolli del testo la lista parte da sola: niente da cercare e premere.
  document.addEventListener('paste', ev => {
    if (ev.target && ev.target.id === 'imp-testo') setTimeout(() => { if (($('#imp-testo').value || '').trim().length > 8 && !$('#imp-passo1').hidden) importaLeggi(); }, 150);
  });

  async function leggiFile(file) {
    if (!file) return;
    const info = $('#imp-nomefile');
    info.textContent = `Leggo “${file.name}”…`;
    try {
      $('#imp-testo').value = await Lista.daFile(file);
      imp.nomeFile = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
      info.textContent = `“${file.name}” caricato. Premi “Leggi la lista”.`;
      $('#imp-esito').textContent = '';
    } catch (e) { info.textContent = 'Non riesco a leggere questo file.'; }
  }

  /* ---------- Esportazione e condivisione ---------- */
  function nomeFile(m, ext) { return (m.nome.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'mazzo') + ext; }

  function scarica(nomeF, contenuto, tipo) {
    const u = URL.createObjectURL(new Blob([contenuto], { type: tipo }));
    const a = document.createElement('a');
    a.href = u; a.download = nomeF;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 3000);
  }

  async function copiaTesto(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* si prova il metodo vecchio */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  /* Link con dentro il mazzo: #d=Nome~4_ulg_14,3_dka_24~2_sos_15   (mazzo ~ sideboard) */
  function linkMazzo(m) {
    const f = side => m.carte.filter(e => !!e.side === side && dati(e.id)).map(e => { const c = dati(e.id); return `${e.q}_${c.set}_${encodeURIComponent(c.numero)}`; }).join(',');
    return location.origin + location.pathname + '#d=' + encodeURIComponent(m.nome) + '~' + f(false) + '~' + f(true);
  }

  async function controllaLink() {
    const h = location.hash;
    if (!h.startsWith('#d=')) return;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const [n, a, b] = h.slice(3).split('~');
      const nome = decodeURIComponent(n || '').slice(0, 60) || 'Mazzo condiviso';
      const voci = [];
      [[a, false], [b, true]].forEach(([lista, side]) => (lista || '').split(',').filter(Boolean).forEach(x => {
        const [q, set, num] = x.split('_');
        if (+q > 0 && set && num) voci.push({ grezza: '', side, varianti: [[{ q: Math.min(99, +q), nome: '', set: set.toLowerCase(), num: decodeURIComponent(num) }]] });
      }));
      if (!voci.length) return;
      const r = await Lista.risolvi(voci, { note: [...Object.values(S.carte), ...visti.values()] });
      if (!r.trovate.length) { avviso('Il link non contiene carte che riesco a trovare.'); return; }
      const tot = r.trovate.reduce((t, x) => t + x.q, 0);
      const ok = await chiedi({ titolo: 'Mazzo condiviso', testo: `“${nome}”, ${tot} carte. Lo aggiungo ai tuoi mazzi?`, ok: 'Aggiungi' });
      if (!ok) return;
      creaMazzo(nome, r.trovate);
      rendiMazzo(); aggiornaContatori(); vai('mazzo');
    } catch (e) { avviso('Non sono riuscito a leggere il link del mazzo.'); }
  }

  /* ---------- Installazione come app ---------- */
  let promptInstalla = null;
  const inApp = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const bannerChiuso = () => { try { return localStorage.getItem('lc.banner') === '1'; } catch (e) { return false; } };

  function iniziaInstallazione() {
    if (inApp() || bannerChiuso()) return;
    window.addEventListener('beforeinstallprompt', ev => {
      ev.preventDefault();
      promptInstalla = ev;
      $('#banner-installa').hidden = false;
    });
    window.addEventListener('appinstalled', () => { $('#banner-installa').hidden = true; });
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      $('#banner-testo').textContent = 'Per averla come app: tocca il tasto Condividi del browser, poi “Aggiungi alla schermata Home”.';
      $('#btn-installa').hidden = true;
      $('#banner-installa').hidden = false;
    }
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

  function vaiSezione(s) {
    document.body.dataset.sezione = s;
    $$('.menu-sezioni [data-s]').forEach(b => b.setAttribute('aria-selected', b.dataset.s === s ? 'true' : 'false'));
    window.scrollTo({ top: 0 });
    document.dispatchEvent(new CustomEvent('lc:sezione', { detail: s }));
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
    stampa: b => vediStampa(b.dataset.id),
    sostituisci: () => sostituisciStampe(),
    lingua: () => { schedaIT = !schedaIT; mostraTesto(); },
    gira: () => { schedaFaccia = (schedaFaccia + 1) % (dati(schedaId).immagini.length); disegnaScheda(); },
    chiudi: b => { const d = b.closest('dialog'); if (d) d.close(); },
    tema: () => applicaTema(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light'),
    altre: () => altreCarte(),
    mazzi: () => { disegnaListaMazzi(); $('#dlg-mazzi').showModal(); },
    home: ev => { vaiSezione('home'); },
    esempio: async () => {
      const gia = S.mazzi.find(m => m.nome === 'Death & Taxes 2027');
      if (gia) { S.attivo = gia.id; salvaTutto(); }
      else { avviso('Carico il mazzo di esempio…'); await creaEsempio(); }
      rendiMazzo(); aggiornaContatori(); vaiSezione('mazzo'); vai('mazzo');
    },
    'apri-mazzo': b => { S.attivo = b.dataset.mazzo; salvaTutto(); rendiMazzo(); aggiornaContatori(); $('#dlg-mazzi').close(); vaiSezione('mazzo'); vai('mazzo'); },
    'elimina-mazzo': async b => {
      const m = S.mazzi.find(x => x.id === b.dataset.mazzo);
      if (!m) return;
      const ok = await chiedi({ titolo: 'Eliminare il mazzo?', testo: `“${m.nome}” verrà cancellato da questo dispositivo e non si può recuperare.`, ok: 'Elimina' });
      if (!ok) return;
      S.mazzi = S.mazzi.filter(x => x !== m);
      if (S.attivo === m.id) S.attivo = S.mazzi[0] ? S.mazzi[0].id : null;
      salvaTutto(); rendiMazzo(); aggiornaContatori(); disegnaListaMazzi();
      if (!S.mazzi.length) { $('#dlg-mazzi').close(); vaiSezione('home'); }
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
    sezione: b => vaiSezione(b.dataset.s),
    importa: () => apriImporta(),
    'scegli-file': () => $('#imp-file').click(),
    'importa-leggi': () => importaLeggi(),
    'importa-indietro': () => mostraPasso(1),
    'importa-crea': () => creaDaImport(false),
    'importa-aggiungi': () => creaDaImport(true),
    sposta: b => { const x = imp.trovate[+b.dataset.k]; if (x) { x.side = !x.side; disegnaAnteprima(); } },
    esporta: () => {
      const m = mazzoAttivo();
      if (!m) { avviso('Non c\'è nessun mazzo da esportare.'); return; }
      const n = somma(righe(m, false)), s = somma(righe(m, true));
      $('#esp-nome').textContent = `“${m.nome}”: ${n} carte nel mazzo e ${s} nel sideboard.`;
      $('#esp-condividi').hidden = !navigator.share;
      $('#dlg-esporta').showModal();
    },
    'esp-copia': async () => {
      const m = mazzoAttivo(); if (!m) return;
      $('#dlg-esporta').close();
      avviso(await copiaTesto(testoLista(m)) ? 'Lista copiata. Puoi incollarla dove vuoi.' : 'Non riesco a copiare da qui.');
    },
    'esp-file': () => {
      const m = mazzoAttivo(); if (!m) return;
      scarica(nomeFile(m, '.txt'), testoLista(m) + '\n', 'text/plain;charset=utf-8');
      $('#dlg-esporta').close();
      avviso('File scaricato.');
    },
    'esp-link': async () => {
      const m = mazzoAttivo(); if (!m) return;
      $('#dlg-esporta').close();
      avviso(await copiaTesto(linkMazzo(m)) ? 'Link copiato. Chi lo apre può aggiungere il mazzo.' : 'Non riesco a copiare da qui.');
    },
    'esp-condividi': async () => {
      const m = mazzoAttivo(); if (!m) return;
      try { await navigator.share({ title: m.nome, text: `${m.nome} - Legacy Coach`, url: linkMazzo(m) }); $('#dlg-esporta').close(); } catch (e) { /* annullato */ }
    },
    'esp-backup': () => {
      const d = new Date().toISOString().slice(0, 10);
      scarica(`legacy-coach-mazzi-${d}.json`, JSON.stringify({ app: 'legacy-coach', versione: 1, data: new Date().toISOString(), mazzi: S.mazzi, carte: S.carte }, null, 1), 'application/json');
      $('#dlg-esporta').close();
      avviso('File di sicurezza scaricato. Per rimettere i mazzi usa Importa.');
    },
    installa: async () => {
      if (!promptInstalla) return;
      promptInstalla.prompt();
      try { await promptInstalla.userChoice; } catch (e) { /* niente */ }
      promptInstalla = null;
      $('#banner-installa').hidden = true;
    },
    'banner-chiudi': () => {
      $('#banner-installa').hidden = true;
      try { localStorage.setItem('lc.banner', '1'); } catch (e) { /* niente */ }
    }
  };

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-azione]');
    if (b && azioni[b.dataset.azione]) { if (b.tagName === 'A') ev.preventDefault(); azioni[b.dataset.azione](b); return; }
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
      const { voci } = Lista.leggi(await rm.text());
      const { trovate } = await Lista.risolvi(voci, { note: carte });
      creaMazzo('Death & Taxes 2027', trovate);
    } catch (e) {
      creaMazzo('Il mio primo mazzo', []);
    }
  }

  /* Trascinare un file sulla finestra di importazione */
  const dlgImp = $('#dlg-importa');
  dlgImp.addEventListener('dragover', ev => { ev.preventDefault(); dlgImp.classList.add('trascina'); });
  dlgImp.addEventListener('dragleave', () => dlgImp.classList.remove('trascina'));
  dlgImp.addEventListener('drop', ev => {
    ev.preventDefault(); dlgImp.classList.remove('trascina');
    if (!$('#imp-passo1').hidden && ev.dataTransfer.files[0]) leggiFile(ev.dataTransfer.files[0]);
  });
  $('#imp-file').addEventListener('change', ev => { leggiFile(ev.target.files[0]); ev.target.value = ''; });

  /* Piccola "porta" per le altre sezioni (js/mano.js ...): leggono il mazzo senza toccare lo stato */
  window.LC = {
    mazzo() {
      const m = mazzoAttivo();
      if (!m) return null;
      return { id: m.id, nome: m.nome, main: righe(m, false), side: righe(m, true) };
    },
    immagine: (c, tipo) => immagineCarta(c, tipo),
    simbolo, esc, categoria, avviso,
    apri: id => apriScheda(id),
    sezione: () => document.body.dataset.sezione
  };

  async function avvia() {
    iniziaChips();
    iniziaInstallazione();
    if (!S.mazzi.find(m => m.id === S.attivo)) S.attivo = S.mazzi[0] ? S.mazzi[0].id : null;
    rendiMazzo();
    cercaCarte();
    controllaLink();
  }
  avvia();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
