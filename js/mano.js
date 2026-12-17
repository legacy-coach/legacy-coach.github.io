/* Sezione "Mano di prova": risultati del simulatore (js/simula.js) scritti in modo semplice
   e una mano da pescare per provare. Legge il mazzo da window.LC (js/app.js). */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const radice = $('#mano-contenuto');
  const esc = s => LC.esc(s);
  const pc = (x, d = 0) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const nm = x => x.toFixed(1).replace('.', ',');

  const S = { inizia: true, risultato: null, firma: '', token: 0, errore: '', mano: [], mazzo: [], mull: 0, fondo: new Set(), prova: null };
  let timer = 0;

  const TIPI_IT = { aggro: 'aggressivo', combo: 'combo', controllo: 'controllo', tempo: 'tempo', prison: 'blocco (rallenta l\'avversario)', altro: 'generico' };
  const COLORI = { W: 'bianco', U: 'blu', B: 'nero', R: 'rosso', G: 'verde' };

  function carteMazzo() { const m = LC.mazzo(); return m ? m.main : []; }
  function totale(carte) { return carte.reduce((t, x) => t + x.q, 0); }

  /* ---------- Quando ricalcolare ---------- */
  function attiva() { return LC.sezione() === 'mano'; }

  function pianifica() {
    clearTimeout(timer);
    if (!attiva()) return;
    timer = setTimeout(avvia, 450);
  }
  document.addEventListener('lc:sezione', pianifica);
  document.addEventListener('lc:mazzo', () => { S.prova = null; pianifica(); });
  document.addEventListener('lc:avversario', () => { if (attiva() && S.risultato) disegnaProva(); });

  async function avvia() {
    if (window.Meta) await Meta.carica();
    const carte = carteMazzo();
    const firma = carte.map(x => x.c.id + ':' + x.q).join(',') + '|' + S.inizia;
    if (firma === S.firma && S.risultato) { disegna(); return; }
    if (totale(carte) < 40) { S.risultato = null; S.firma = ''; disegnaVuoto(totale(carte)); return; }
    const token = ++S.token;
    S.firma = '';
    radice.innerHTML = intestazione() + `<div class="cornice calcolo"><p>Sto simulando 30.000 partite del tuo mazzo…</p><div class="progresso"><div id="barra-calcolo" style="width:0%"></div></div></div>`;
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
      <p class="aiuto">Simulo 30.000 partite del tuo mazzo e ti dico quali mani tenere e quali no. Non uso opinioni: sono prove ripetute.</p></div>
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
      punti.push(`Per questo la mano ideale ha circa <b>${esc(pm.terre)} terre</b> e le carte giuste per partire (vedi sotto).`);
    }
    punti.push(`Con <b>${r.nTerre} terre su ${r.carte} carte</b> ricevi in media <b>${nm(r.terreMedie)} terre</b> nella mano iniziale.`);
    if (si.length) punti.push(`Tieni le mani con <b>${range(si)} terre</b>${forse.length ? ` (con ${range(forse)} dipende dalle carte)` : ''}. Sono il <b>${pc(r.pKeep7)}</b> delle mani: nel ${pc(1 - r.pKeep7)} dei casi conviene il mulligan, e solo nel ${pc(r.pMull5, 1)} dei casi ti ritrovi a 5 carte.`);
    punti.push(`Se tieni, la terra al turno 3 c'è nel <b>${pc(r.terreTurno[2])}</b> dei casi e al turno 4 nel <b>${pc(r.terreTurno[3])}</b>. Giochi qualcosa già al turno 2 nel <b>${pc(r.giochiT2)}</b> delle mani.`);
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
      <div class="cornice blocco"><h3>In breve</h3><ul class="breve">${riassunto(r)}</ul></div>
      <div class="mano-griglia">
        <div class="cornice blocco"><h3>Quando tenere la mano</h3>${criteri()}<h4 class="sotto-titolo">Per numero di terre</h4><p class="nota">Nelle prime 7 carte: quante terre servono perche' il tuo mazzo parta bene?</p>${righeK}</div>
        <div>
          <div class="cornice blocco"><h3>La terra, turno per turno</h3><p class="nota">Se tieni la mano, quante volte hai una terra da giocare a ogni turno.</p>${turni}</div>
          <div class="cornice blocco"><h3>Colori</h3><p class="nota">Quante terre producono il colore, e quanta parte delle tue carte lo chiede.</p><div class="colori">${colori}</div></div>
        </div>
      </div>
      <div class="cornice blocco" id="blocco-prova"></div>
      <p class="nota nota-limite">Come ragiona il giudizio: prima guarda terre e costo delle carte (con migliaia di partite provate al computer), poi legge cosa fa ogni carta e cosa gioca l'avversario che scegli. Non gioca davvero la partita, quindi le interazioni molto particolari (per esempio come Aether Vial e Stoneforge si aiutano fra loro) possono sfuggire: usalo come base e ragiona sulla mano che hai.</p>`;
    disegnaProva();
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

  /* Consigli che dipendono dalle carte: usano i ruoli scritti in data/ruoli.json (per ora Death & Taxes). */
  let RUOLI = {};
  fetch('data/ruoli.json').then(r => r.json()).then(j => { RUOLI = j; if (S.risultato) disegnaProva(); }).catch(() => {});

  function consigliCarte(mano, g, usate) {
    usate = usate || new Set();
    const out = [];
    const ruolo = c => (RUOLI[c.nome] && RUOLI[c.nome].ruoli) || [];
    const non = mano.filter(c => !c.terra);
    const k = g ? g.k : mano.filter(c => c.terra).length;
    // Carte conosciute: una riga ciascuna (le piu' importanti per prime, massimo 3)
    const note = [];
    const visti = new Set();
    non.forEach(c => { const r = RUOLI[c.nome]; if (r && !visti.has(c.nome) && !usate.has(c.nome)) { visti.add(c.nome); note.push(r.testo); } });
    mano.filter(c => c.terra).forEach(c => { const r = RUOLI[c.nome]; if (r && !visti.has(c.nome) && !usate.has(c.nome) && r.testo) { visti.add(c.nome); note.push(r.testo); } });
    if (note.length) lista3(out, note.slice(0, 2));
    const veloci = non.filter(c => ruolo(c).includes('veloce') || c.tot <= 2).length;
    const care = non.filter(c => ruolo(c).includes('cara')).length;
    const cerca = non.some(c => ruolo(c).includes('cerca'));
    if (g && g.esito === 'forse' && k <= 2 && veloci >= 2) out.push(`Hai ${veloci} giocate da 1-2 mana: con poche terre reggi meglio del solito, quindi tendi a tenere.`);
    if (g && g.esito === 'forse' && k >= 5 && veloci <= 1) out.push('Molte terre e poche giocate economiche: meglio il mulligan.');
    if (non.length && care === non.length) out.push('Hai solo carte molto care: non fai niente nei primi turni.');
    return out;
  }
  function lista3(out, note) { note.forEach(n => out.push(n)); }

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
      const q = (window.Meta && Meta.pronto()) ? Meta.qualita(tenute, Meta.archetipo(), Meta.avversario()) : null;
      const peso = { si: 2, forse: 1, no: 0 };
      const base = g ? g.esito : 'forse';
      let finale = base;
      if (g) {
        const punteggio = peso[base] + (q ? q.adj : 0);
        finale = punteggio >= 1.5 ? 'si' : (punteggio >= 0.5 ? 'forse' : 'no');
        if (kk === 0) finale = 'no';
        else if (base === 'no' && (kk <= 1 || kk >= 6) && finale === 'si') finale = 'forse';
      }
      const profiloMio = (window.Meta && Meta.pronto()) ? Meta.profiloMio() : null;
      const sin = (window.Meta && Meta.pronto()) ? Meta.sinergie(tenute, Meta.archetipo()) : { righe: [], usate: new Set() };
      const profilo = Meta.avversario() && Meta.profilo(Meta.avversario());
      const titoli = { si: ['b-si', 'Tieni'], forse: ['b-forse', 'Dipende'], no: ['b-no', 'Mulligan'] }[finale];
      const lista = [];
      if (g) {
        // Una riga sulle terre solo quando c'e' qualcosa da dire
        const ideale = String((profiloMio && profiloMio.terre) || '').split('-').map(Number);
        const lo = ideale[0] || 2, hi = ideale[ideale.length - 1] || 4;
        const eff = tenute.filter(c => c.terra).reduce((t, c) => t + (c.mana || 1), 0);
        if (kk < lo && eff >= lo) lista.push(`${kk} ${kk === 1 ? 'terra' : 'terre'}, ma danno ${eff} mana: per il tuo mazzo basta.`);
        else if (kk < lo) lista.push(`Solo ${kk} ${kk === 1 ? 'terra' : 'terre'}: il tuo mazzo ne vuole di solito ${lo}-${hi}.`);
        else if (kk > hi && !(g.esito === 'si' && kk === hi + 1)) lista.push(`${kk} terre: sono tante, il tuo mazzo ne vuole di solito ${lo}-${hi}.`);
        else if (base !== 'si') lista.push(`${kk} ${kk === 1 ? 'terra' : 'terre'}: il numero va bene, ma con queste carte non basta per svilupparti meglio di un mulligan.`);
        if (g.motivo && !g.specifica) lista.push(g.motivo);
      }
      if (col.length) lista.push(`<span class="no">Attenzione:</span> con queste terre non hai il ${col.map(c => COLORI[c]).join(' e il ')} che servono a carte economiche della mano.`);
      sin.righe.forEach(x => lista.push(`<b>Insieme:</b> ${esc(x)}`));
      if (q) {
        lista.push(q.righe.join(' '));
        q.chiave.filter(k => !RUOLI[k.n] && !sin.usate.has(k.n)).slice(0, 2).forEach(k => lista.push(k.t));
        if (base === 'si' && finale !== 'si') lista.push('Le terre vanno bene, ma contro questo avversario le carte non bastano: un mulligan potrebbe darti una mano migliore.');
      }
      lista.push(...consigliCarte(tenute, g, sin.usate));
      const eco = tenute.filter(c => !c.terra && c.tot <= 2).length;
      if (tenute.length >= 6 && tenute.filter(c => !c.terra).length && !eco) lista.push('Nessuna carta che costa 2 o meno: la mano parte lenta.');
      verdetto = `<div class="verdetto"><div class="verdetto-testa"><span class="badge grande ${titoli[0]}">${titoli[1]}</span><b>${profilo ? 'contro ' + esc(profilo.nome) : 'questa mano'}</b></div>${lista.map(x => `<p>${x}</p>`).join('')}</div>`;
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

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-mano]');
    if (!b) return;
    const az = b.dataset.mano;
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
