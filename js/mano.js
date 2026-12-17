/* Sezione "Mano di prova": risultati del simulatore (js/simula.js) scritti in modo semplice
   e una mano da pescare per provare. Legge il mazzo da window.LC (js/app.js). */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const radice = $('#mano-contenuto');
  const esc = s => LC.esc(s);
  const pc = (x, d = 0) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const nm = x => x.toFixed(1).replace('.', ',');

  const S = { inizia: true, risultato: null, firma: '', token: 0, errore: '', mano: [], mazzo: [], mull: 0, fondo: new Set(), prova: null, delta: {}, sideAperto: false };
  let timer = 0;

  const TIPI_IT = { aggro: 'aggressivo', combo: 'combo', controllo: 'controllo', tempo: 'tempo', prison: 'blocco (rallenta l\'avversario)', altro: 'generico' };
  const COLORI = { W: 'bianco', U: 'blu', B: 'nero', R: 'rosso', G: 'verde' };

  /* Mazzo "effettivo": quello salvato + i cambi fatti qui (provvisori: il mazzo salvato NON cambia) */
  const nCambi = () => Object.values(S.delta).reduce((t, n) => t + Math.abs(n), 0) / 2;
  function mazzoEffettivo() {
    const m = LC.mazzo();
    if (!m) return null;
    if (!Object.keys(S.delta).length) return m;
    const per = (lista, segno) => {
      const mappa = new Map();
      lista.forEach(x => { const e = mappa.get(x.c.nome); if (e) e.q += x.q; else mappa.set(x.c.nome, { c: x.c, q: x.q }); });
      return mappa;
    };
    const main = per(m.main), side = per(m.side);
    Object.keys(S.delta).forEach(n => {
      const d = S.delta[n];
      const inM = main.get(n), inS = side.get(n);
      const carta = (inM || inS).c;
      const q0 = inM ? inM.q : 0, s0 = inS ? inS.q : 0;
      main.set(n, { c: carta, q: q0 + d }); side.set(n, { c: carta, q: s0 - d });
    });
    const lista = mp => [...mp.values()].filter(x => x.q > 0);
    return Object.assign({}, m, { main: lista(main), side: lista(side) });
  }
  function carteMazzo() { const m = mazzoEffettivo(); return m ? m.main : []; }
  function applicaMeta() { if (window.Meta) Meta.imposta(Object.keys(S.delta).length ? mazzoEffettivo() : null); }
  function sposta(nome, verso) {    // verso: +1 = dalla side al mazzo, -1 = dal mazzo alla side
    const m = LC.mazzo(); if (!m) return false;
    const q = (l) => l.filter(x => x.c.nome === nome).reduce((t, x) => t + x.q, 0);
    const d = (S.delta[nome] || 0) + verso;
    if (q(m.main) + d < 0 || q(m.side) - d < 0) return false;
    if (d === 0) delete S.delta[nome]; else S.delta[nome] = d;
    return true;
  }
  function cambiato() {
    applicaMeta(); S.prova = null;
    disegnaSide();
    clearTimeout(timer); timer = setTimeout(avvia, 700);
  }
  function totale(carte) { return carte.reduce((t, x) => t + x.q, 0); }

  /* ---------- Quando ricalcolare ---------- */
  function attiva() { return LC.sezione() === 'mano'; }

  function pianifica() {
    clearTimeout(timer);
    if (!attiva()) return;
    timer = setTimeout(avvia, 450);
  }
  document.addEventListener('lc:sezione', () => { if (!attiva()) { if (window.Meta) Meta.imposta(null); } else applicaMeta(); pianifica(); });
  document.addEventListener('lc:mazzo', () => { S.delta = {}; applicaMeta(); S.prova = null; pianifica(); });
  document.addEventListener('lc:avversario', () => { if (attiva() && S.risultato) { disegnaProva(); disegnaSide(); } });

  async function avvia() {
    if (window.Meta) await Meta.carica();
    const carte = carteMazzo();
    const firma = carte.map(x => x.c.id + ':' + x.q).join(',') + '|' + S.inizia;
    if (firma === S.firma && S.risultato) { disegna(); return; }
    if (totale(carte) < 40) { S.risultato = null; S.firma = ''; disegnaVuoto(totale(carte)); return; }
    const token = ++S.token;
    S.firma = '';
    const prv = $('#blocco-prova');
    if (S.risultato && prv) prv.innerHTML = '<h3>Prova una mano</h3><p class="nota">Ricalcolo il mazzo con i tuoi cambi…</p><div class="progresso"><div id="barra-calcolo" style="width:0%"></div></div>';
    else radice.innerHTML = intestazione() + `<div class="cornice calcolo"><p>Sto simulando 30.000 partite del tuo mazzo…</p><div class="progresso"><div id="barra-calcolo" style="width:0%"></div></div></div>`;
    try {
      const r = await Simula.analizza(carte, {
        prove: 30000, inizia: S.inizia,
        progresso: p => { if (token === S.token) { const b = $('#barra-calcolo'); if (b) b.style.width = Math.round(p * 100) + '%'; } }
      });
      if (token !== S.token) return;
      S.risultato = r; S.firma = firma;
      if (!r) { disegnaVuoto(totale(carte)); return; }
      disegna();
    } catch (e) {
      if (token !== S.token) return;
      radice.innerHTML = intestazione() + '<div class="cornice calcolo"><p>Non sono riuscito a fare la simulazione. Riprova tra poco.</p></div>';
    }
  }

  /* ---------- Disegno ---------- */
  function intestazione() {
    return `<div class="mano-testa">
      <div><h2 class="titolo-sezione">Mano iniziale e mulligan</h2>
      <p class="aiuto">Pesca una mano di prova e scopri se tenerla o fare mulligan, anche contro un avversario preciso.</p></div>
      <div class="segmenti" role="group" aria-label="Chi inizia">
        <button data-mano="inizia" data-v="1" aria-pressed="${S.inizia}">Gioco per primo</button>
        <button data-mano="inizia" data-v="0" aria-pressed="${!S.inizia}">Pesco per primo</button>
      </div></div>`;
  }

  function disegnaVuoto(n) {
    radice.innerHTML = intestazione() + `<div class="vuoto cornice"><h2 class="titolo-sezione">Servono più carte</h2>
      <p>Per simulare le mani il mazzo deve avere almeno 40 carte, con delle terre (ora ne ha ${n}). Aggiungi le carte nella sezione “Il mazzo”, oppure importa una lista.</p></div>`;
  }

  function badge(v) {
    return v === 'si' ? '<span class="badge b-si">Tieni</span>' : v === 'forse' ? '<span class="badge b-forse">Dipende</span>' : v === 'no' ? '<span class="badge b-no">Mulligan</span>' : '<span class="badge b-nd">—</span>';
  }

  function motivoK(r, k) {
    const v = r.keep7[k], m = r.m7[k];
    const conf = `${nm(m)} mana spesi entro il turno 4, contro ${nm(r.avg6)} con un mulligan a 6`;
    if (v === null) return 'Non è mai capitata nelle prove.';
    if (k === 0) return 'Senza terre non giochi niente.';
    if (v === 'no' && k <= 1) return `Troppo poche: ${conf}.`;
    if (v === 'no') return `Troppe terre e poche carte da giocare: ${conf}.`;
    if (v === 'forse') return `Quasi pari a un mulligan: ${conf}. Decidi guardando le carte che hai.`;
    return `${conf}.`;
  }

  function riassunto(r) {
    const si = [], forse = [];
    r.keep7.forEach((v, k) => { if (v === 'si') si.push(k); else if (v === 'forse') forse.push(k); });
    const range = a => a.length ? (a.length === 1 ? `${a[0]}` : `${a[0]}–${a[a.length - 1]}`) : '';
    const punti = [];
    const pm = window.Meta && Meta.pronto() ? Meta.profiloMio() : null;
    if (pm) {
      punti.push(pm.riconosciuto ? `Il tuo mazzo, <b>${esc(pm.nome)}</b>, vuole ${esc(pm.obiettivo)}.` : `Non lo riconosco fra i mazzi del meta: dalle carte direi che e' un mazzo di stile <b>${esc(TIPI_IT[pm.tipo] || pm.tipo)}</b>, che vuole ${esc(pm.obiettivo)}.`);
      punti.push(`La mano ideale ha circa <b>${esc(pm.terre)} terre</b> e le carte giuste per partire.`);
    }
    punti.push(`Tieni circa <b>${pc(r.pKeep7)}</b> delle mani iniziali${si.length ? ` (quelle con ${range(si)} terre)` : ''}; nel resto conviene il mulligan.`);
    Object.keys(COLORI).forEach(c => {
      if (r.pipQuota[c] >= 0.15 && r.fonti[c] < 8) punti.push(`<span class="no">Attenzione al ${COLORI[c]}</span>: molte carte lo richiedono ma hai solo <b>${r.fonti[c]}</b> terre che lo producono.`);
    });
    return punti.map(p => `<li>${p}</li>`).join('');
  }

  function criteri() {
    const pm = window.Meta && Meta.pronto() ? Meta.profiloMio() : null;
    if (!pm) return '';
    const lista = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    return `<p class="nota">${pm.riconosciuto ? esc(pm.nome) + ': ' : ''}cosa conta nella mano iniziale del tuo mazzo.${pm.riconosciuto ? '' : ' (Stile dedotto dalle carte: ' + esc(TIPI_IT[pm.tipo] || pm.tipo) + ')'}</p>
      <div class="sb-colonne"><div><span class="sb-etichetta su">Tieni se hai</span>${lista(pm.tieni)}</div><div><span class="sb-etichetta giu">Mulligan se hai</span>${lista(pm.mulligan)}</div></div>`;
  }

  function disegna() {
    const r = S.risultato;
    if (!r) return;
    const maxP = Math.max(...r.p7);
    const righeK = r.p7.map((p, k) => `<div class="riga-k">
        <div class="k-testa"><b>${k} ${k === 1 ? 'terra' : 'terre'}</b>${badge(r.keep7[k])}<span class="k-perc">${pc(p, 1)} delle mani</span></div>
        <div class="k-barra"><div class="v-${r.keep7[k] || 'nd'}" style="width:${Math.max(1, Math.round(p / maxP * 100))}%"></div></div>
        <p class="k-motivo">${esc(motivoK(r, k))}</p></div>`).join('');
    const turni = r.terreTurno.map((p, i) => `<div class="riga-t"><span>Turno ${i + 1}</span><div class="k-barra"><div class="v-si" style="width:${Math.round(p * 100)}%"></div></div><b>${pc(p)}</b></div>`).join('');
    const colori = Object.keys(COLORI).filter(c => r.fonti[c] || r.pipQuota[c] > 0).map(c =>
      `<div class="riga-colore">${LC.simbolo(c)}<span class="et-colore">${r.fonti[c]} terre</span><div class="nastro"><div style="width:${Math.round(r.pipQuota[c] * 100)}%;background:var(--oro)"></div></div><b>${pc(r.pipQuota[c])}</b></div>`).join('');

    radice.innerHTML = intestazione() + `
      <div class="cornice blocco" id="blocco-prova"></div>
      <details class="cornice blocco dettagli" id="blocco-side"${S.sideAperto || Object.keys(S.delta).length ? ' open' : ''}></details>
      <details class="cornice blocco dettagli"><summary><h3>In breve: cosa vuole il tuo mazzo</h3><span class="apri">Apri</span></summary><ul class="breve">${riassunto(r)}</ul></details>
      <details class="cornice blocco dettagli"><summary><h3>Quando tenere la mano</h3><span class="apri">Approfondisci</span></summary>
        ${criteri()}
        <details class="interno"><summary>Per numero di terre</summary><p class="nota">Nelle prime 7 carte: quante terre servono perche' il tuo mazzo parta bene?</p>${righeK}</details>
      </details>
      <details class="cornice blocco dettagli"><summary><h3>Terre e colori</h3><span class="apri">Approfondisci</span></summary>
        <h4 class="sotto-titolo">La terra, turno per turno</h4><p class="nota">Se tieni la mano, quante volte hai una terra da giocare a ogni turno.</p>${turni}
        <h4 class="sotto-titolo">Colori</h4><p class="nota">Quante terre producono il colore, e quanta parte delle tue carte lo chiede.</p><div class="colori">${colori}</div>
      </details>
      <p class="nota nota-limite">Come ragiona il giudizio: prima guarda terre e costo delle carte (con migliaia di partite provate al computer), poi legge cosa fa ogni carta e cosa gioca l'avversario che scegli. Non gioca davvero la partita, quindi le interazioni molto particolari possono sfuggire: usalo come base e ragiona sulla mano che hai.</p>`;
    disegnaProva();
    disegnaSide();
  }

  /* ---------- Sideboard: cambia il mazzo per provare le mani dopo il sideboard ---------- */
  function pill(nome, q, az, cls) { return `<button type="button" class="pillola-side ${cls}" data-mano="${az}" data-n="${esc(nome)}"><b>${q}</b> ${esc(nome)}</button>`; }
  function disegnaSide() {
    const box = $('#blocco-side');
    if (!box) return;
    const m = LC.mazzo(); if (!m) { box.innerHTML = ''; return; }
    const e = mazzoEffettivo();
    const tot = l => l.reduce((t, x) => t + x.q, 0);
    const contro = window.Meta && Meta.pronto() ? Meta.avversario() : null;
    const piano = contro ? Meta.pianoSideboard(contro) : null;
    const nome = contro ? Meta.profilo(contro).nome : '';
    const conta = a => { const o = {}; a.forEach(n => { o[n] = (o[n] || 0) + 1; }); return Object.keys(o).map(n => `${o[n]} ${n}`); };
    let consigli;
    if (!contro) consigli = '<p class="nota">Scegli un avversario sopra ("Contro chi giochi?") e ti propongo cosa cambiare.</p>';
    else if (!piano || !piano.entra.length) consigli = `<p class="nota">Contro ${esc(nome)} non vedo nel tuo sideboard carte che valga la pena portare dentro.</p>`;
    else consigli = `<div class="sb-colonne"><div><span class="sb-etichetta su">Entra contro ${esc(nome)}</span><ul>${conta(piano.entra).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div><span class="sb-etichetta giu">Esce</span><ul>${conta(piano.esce).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div><p class="nota"><span class="no">Da verificare.</span> Proposta automatica dal testo delle carte, non da dati di partite.</p><div class="riga-bottoni sinistra"><button class="btn btn-oro" data-mano="applica">Applica questi cambi</button></div>`;
    const nsum = tot(e.main), nor = tot(m.main);
    const avvisoN = nsum !== nor ? `<p class="nota"><span class="no">Il mazzo ora ha ${nsum} carte (prima ${nor}).</span></p>` : '';
    const mainH = e.main.slice().sort((a, b) => (a.c.cmc || 0) - (b.c.cmc || 0) || a.c.nome.localeCompare(b.c.nome)).map(x => pill(x.c.nome, x.q, 'esce', 'p-esce')).join('');
    const sideH = e.side.map(x => pill(x.c.nome, x.q, 'entra', 'p-entra')).join('') || '<p class="nota">Il sideboard è vuoto.</p>';
    const n = nCambi();
    box.innerHTML = `<summary><h3>Dopo il sideboard: cambia il mazzo</h3><span class="apri">${n ? n + (n === 1 ? ' cambio' : ' cambi') : 'Apri'}</span></summary>
      <p class="nota">Per provare le mani come nelle partite 2 e 3. Il mazzo salvato non cambia.</p>
      ${consigli}
      <h4 class="sotto-titolo">Dal sideboard al mazzo (tocca per portarne dentro una)</h4><div class="pillole-side">${sideH}</div>
      <h4 class="sotto-titolo">Dal mazzo al sideboard (tocca per toglierne una)</h4><div class="pillole-side">${mainH}</div>
      ${avvisoN}
      ${n ? '<div class="riga-bottoni sinistra"><button class="btn" data-mano="ripristina">Torna al mazzo originale</button></div>' : ''}`;
  }

  /* ---------- Mano da pescare ---------- */
  function nuovaMano(mulligan) {
    const carte = carteMazzo();
    const tutte = Simula.mescola(Simula.prepara(carte));
    S.mazzo = tutte; S.mano = tutte.slice(0, 7); S.mull = mulligan; S.fondo = new Set();
    S.prova = true;
  }

  function colorePossibile(mano) {
    const prodotti = new Set(); mano.filter(c => c.terra).forEach(c => c.produce.forEach(x => prodotti.add(x)));
    const mancanti = new Set();
    mano.filter(c => !c.terra && c.tot <= 3).forEach(c => c.req.forEach(o => { if (!o.some(x => prodotti.has(x))) mancanti.add(o[0]); }));
    return [...mancanti];
  }

  function disegnaProva() {
    const box = $('#blocco-prova');
    if (!box) return;
    if (!S.prova) nuovaMano(0);
    const r = S.risultato;
    const attesa = S.mull;                        // carte da mettere in fondo
    const scelte = S.fondo.size;
    const pronte = scelte === attesa;
    const tenute = S.mano.filter((_, i) => !S.fondo.has(i));
    const carteHtml = S.mano.map((c, i) => `<button class="carta-mano${S.fondo.has(i) ? ' in-fondo' : ''}" data-mano="carta" data-i="${i}" aria-label="${esc(c.nome)}">
        <span class="immagine">${LC.immagine(c.card, 'normale')}</span>${S.fondo.has(i) ? '<span class="etichetta-fondo">In fondo</span>' : ''}</button>`).join('');
    let verdetto = '';
    if (attesa > 0 && !pronte) {
      verdetto = `<p class="verdetto v-istr">Hai fatto ${attesa} ${attesa === 1 ? 'mulligan' : 'mulligan'}: tocca <b>${attesa - scelte}</b> ${attesa - scelte === 1 ? 'carta' : 'carte'} da mettere in fondo al mazzo. Poi ti dico se tenere la mano.</p>`;
    } else {
      let g = Simula.giudizio(r, tenute);
      let v = null;
      try { v = Simula.valutaMano(r, Simula.prepara(carteMazzo()), tenute, S.mano.filter((_, i) => S.fondo.has(i)), S.inizia); } catch (e) { v = null; }
      if (g && v) {
        const peso = { si: 2, forse: 1, no: 0 };
        let esito = v.esito;
        const kk = tenute.filter(c => c.terra).length;
        if ((kk >= 5 || kk <= 1) && peso[g.esito] < peso[esito]) esito = g.esito;   // con troppe o pochissime terre vale anche la tabella generale
        g = Object.assign({}, g, { esito, mana: v.mana, rif: v.rif, specifica: v });
      }
      const col = colorePossibile(tenute);
      const kk = tenute.filter(c => c.terra).length;
      const eff = tenute.filter(c => c.terra).reduce((t, c) => t + (c.mana || 1), 0);
      const meta = window.Meta && Meta.pronto();
      const profiloMio = meta ? Meta.profiloMio() : null;
      const sin = meta ? Meta.sinergie(tenute, Meta.archetipo()) : { righe: [], usate: new Set() };
      const q = meta ? Meta.qualita(tenute, Meta.archetipo(), Meta.avversario(), sin.usate) : { voci: [] };
      const profilo = meta && Meta.avversario() && Meta.profilo(Meta.avversario());
      const voci = [];
      const ideale = String((profiloMio && profiloMio.terre) || '').split('-').map(Number);
      const lo = ideale[0] || 2, hi = ideale[ideale.length - 1] || 4;
      if (kk < lo && eff >= lo) voci.push({ s: 1, w: 0, t: `${kk} ${kk === 1 ? 'terra' : 'terre'}, ma ${eff} mana: per il tuo mazzo basta.` });
      else if (kk < lo) voci.push({ s: -1, w: 0, t: `Solo ${kk} ${kk === 1 ? 'terra' : 'terre'}: il tuo mazzo ne vuole di solito ${lo}-${hi}.` });
      else if (kk > hi) voci.push({ s: -1, w: 0, t: `${kk} terre: sono tante, il tuo mazzo ne vuole di solito ${lo}-${hi}.` });
      if (col.length) voci.push({ s: -1, w: .5, t: `Con queste terre non hai il ${col.map(c => COLORI[c]).join(' e il ')} che servono a carte economiche della mano.` });
      let sommaSin = 0;
      sin.righe.forEach(t => { voci.push({ s: 1, w: .5, t }); sommaSin += .5; });
      q.voci.forEach(x => voci.push(x));
      const peso = { si: 1, forse: 0, no: -1 };
      const base = g ? g.esito : 'forse';
      if (base === 'no' && kk >= lo && kk <= hi) voci.push({ s: -1, w: 0, t: 'Anche con le terre giuste, queste carte si sviluppano piu\' lentamente di un mulligan.' });
      const extra = voci.filter(x => !sin.righe.includes(x.t)).reduce((t, x) => t + x.s * x.w, 0) + Math.min(1, sommaSin);
      const totale = peso[base] + extra;
      let finale = totale >= 0.75 ? 'si' : (totale >= -0.25 ? 'forse' : 'no');
      if (kk === 0) finale = 'no';
      else if (base === 'no' && (kk <= 1 || kk >= 6) && finale === 'si') finale = 'forse';
      const titoli = { si: ['b-si', 'Tieni'], forse: ['b-forse', 'Dipende'], no: ['b-no', 'Mulligan'] }[finale];
      const sintesi = kk === 0 ? 'Senza terre non si gioca.' : { si: 'I punti a favore pesano piu\' di quelli contro.', forse: 'Punti a favore e contro si bilanciano: decidi tu.', no: 'I punti contro pesano piu\' di quelli a favore.' }[finale];
      const ordina = a => a.slice().sort((x, y) => y.w - x.w);
      const pro = ordina(voci.filter(x => x.s > 0)).slice(0, 4).map(x => x.t), contro = ordina(voci.filter(x => x.s < 0)).slice(0, 4).map(x => x.t);
      const col2 = (et, cls, a) => a.length ? `<div><span class="sb-etichetta ${cls}">${et}</span><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
      verdetto = `<div class="verdetto"><div class="verdetto-testa"><span class="badge grande ${titoli[0]}">${titoli[1]}</span><b>${profilo ? 'contro ' + esc(profilo.nome) : 'questa mano'}</b></div>
        <p class="verdetto-sintesi">${sintesi}</p>
        <div class="pro-contro">${col2('A favore', 'su', pro)}${col2('Contro', 'giu', contro)}</div></div>`;
    }
    const sceltaAvv = (window.Meta && Meta.pronto()) ? `<p class="etichetta-gruppo">Contro chi giochi? (facoltativo)</p>${Meta.tendina('mano', Meta.avversario(), true)}` : '';
    box.innerHTML = `<h3>Prova una mano</h3>${sceltaAvv}
      <p class="nota">${attesa ? 'Dopo un mulligan peschi 7 carte e ne metti in fondo una per ogni mulligan (regola di Londra).' : 'Ti pesco 7 carte dal tuo mazzo. Tocca una carta per leggerla.'}</p>
      <div class="carte-mano">${carteHtml}</div>${verdetto}
      <div class="riga-bottoni sinistra">
        <button class="btn" data-mano="nuova">Pesca un'altra mano</button>
        <button class="btn btn-oro" data-mano="mulligan" ${S.mull >= 4 ? 'disabled' : ''}>Mulligan</button>
      </div>`;
  }

  document.addEventListener('toggle', ev => { if (ev.target.id === 'blocco-side') S.sideAperto = ev.target.open; }, true);
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-mano]');
    if (!b) return;
    const az = b.dataset.mano;
    if (az === 'entra' || az === 'esce') { if (sposta(b.dataset.n, az === 'entra' ? 1 : -1)) cambiato(); return; }
    if (az === 'ripristina') { S.delta = {}; cambiato(); return; }
    if (az === 'applica') {
      const p = window.Meta && Meta.pianoSideboard(Meta.avversario());
      if (p) { S.delta = {}; p.entra.forEach(n => sposta(n, 1)); p.esce.forEach(n => sposta(n, -1)); cambiato(); }
      return;
    }
    if (az === 'inizia') {
      S.inizia = b.dataset.v === '1';
      S.firma = ''; S.prova = null;
      avvia();
    } else if (az === 'nuova') { nuovaMano(0); disegnaProva(); }
    else if (az === 'mulligan') { nuovaMano(S.mull + 1); disegnaProva(); }
    else if (az === 'carta') {
      const i = +b.dataset.i;
      if (S.mull > 0) {
        if (S.fondo.has(i)) S.fondo.delete(i); else if (S.fondo.size < S.mull) S.fondo.add(i);
        disegnaProva();
      } else LC.apri(S.mano[i].id);
    }
  });
})();
