/* Meta Legacy e consigli: quali mazzi si giocano (data/meta.json), profili dei mazzi (data/archetipi.json),
   consigli "il tuo mazzo contro un altro" e lettura delle carte per la mano di prova.
   Le valutazioni sono STIME scritte a mano o ricavate dallo stile di gioco: mai percentuali di vittoria inventate. */
(() => {
  'use strict';
  const radice = document.querySelector('#meta-contenuto');
  const esc = s => LC.esc(s);
  const num = x => String(x).replace('.', ',');
  const ETICHETTA = { F: 'Favorevole', E: 'Equilibrato', S: 'Sfavorevole' };
  const CLASSE = { F: 'b-si', E: 'b-forse', S: 'b-no' };
  const DA_ESITO = { favorevole: 'F', equilibrato: 'E', sfavorevole: 'S' };
  let META = null, ARCH = null, errore = false;
  const stato = { mio: null, contro: null };

  async function carica() {
    if (META && ARCH) return true;
    if (errore) return false;
    try {
      const [m, a] = await Promise.all([fetch('data/meta.json', { cache: 'no-cache' }), fetch('data/archetipi.json', { cache: 'no-cache' })]);
      META = await m.json(); ARCH = await a.json();
      return true;
    } catch (e) { errore = true; return false; }
  }

  /* ---------- Riconoscere il mazzo ---------- */
  function riconosci(mazzo) {
    if (!ARCH || !mazzo) return null;
    const nomi = new Set(mazzo.main.map(x => x.c.nome));
    let migliore = null, punti = 0;
    Object.keys(ARCH.mazzi).forEach(id => {
      const f = ARCH.mazzi[id].firma, n = f.filter(x => nomi.has(x)).length;
      const soglia = id === 'dt' ? 3 : 2;
      if (n >= soglia && n > punti) { migliore = id; punti = n; }
    });
    return migliore;
  }
  const chiaveSalvata = m => 'lc.mio.' + (m ? m.id : 'x');
  function mioMazzo() {
    const m = LC.mazzo();
    if (!ARCH || !m) return null;
    let s = null;
    try { s = localStorage.getItem(chiaveSalvata(m)); } catch (e) { /* senza memoria va bene lo stesso */ }
    if (s && ARCH.mazzi[s]) return s;
    return riconosci(m);
  }
  function scegliMio(id) {
    const m = LC.mazzo();
    try { if (m) localStorage.setItem(chiaveSalvata(m), id); } catch (e) { /* ok */ }
  }

  /* ---------- Cosa fa una carta (letto dal testo di Scryfall) ---------- */
  function ruoliCarta(c) {
    const t = ' ' + String(c.testo || '').toLowerCase().replace(/\n/g, ' ') + ' ';
    const tipo = String(c.tipo || '').toLowerCase();
    const r = new Set();
    const terra = tipo.includes('land');
    if (terra) { r.add('terra'); return r; }
    if (/(destroy|exile) target (?:[a-z-]+ )*(creature|permanent|nonland|artifact|enchantment|planeswalker)|deals? \d+ damage to (any target|target creature|target planeswalker)|target creature gets -\d|return target (creature|nonland|permanent)/.test(t)) r.add('rimozione');
    if (/counter target|counter that spell/.test(t)) r.add('contromagia');
    if (/target (player|opponent) (reveals|discards)|each opponent discards|look at target opponent's hand/.test(t)) r.add('scarto');
    if (/draw (a|two|three|\w+) cards?|look at the top \w+ cards?/.test(t)) r.add('pesca');
    if (/search your library for (a|an|up to \w+) (?!basic land)/.test(t) && !/basic land/.test(t.split('search your library')[1] || '')) r.add('cerca');
    if (/add \{|add (one|two|three) mana/.test(t) && !terra) r.add('mana');
    if (/destroy all|each creature|all creatures/.test(t) && /(destroy|damage|exile)/.test(t)) r.add('sweeper');
    if (/graveyard/.test(t) && /(exile|can't|cannot|instead)/.test(t)) r.add('hate-cimitero');
    if (/(spells|abilities).*cost \{?\d\}? more|cost \{?\d\}? more to (cast|activate)/.test(t)) r.add('tassa');
    if (tipo.includes('creature') || tipo.includes('planeswalker') || (tipo.includes('equipment') && /(\+\d|living weapon|create)/.test(t))) r.add('minaccia');
    if ((c.cmc || 0) <= 2 && !r.has('terra')) r.add('veloce');
    if ((c.cmc || 0) >= 5) r.add('cara');
    return r;
  }

  /* ---------- Rapporto fra due mazzi (dal punto di vista del primo) ---------- */
  function rapporto(a, b) {
    if (a === b) return 'E';
    const t = ARCH.rapporti;
    if (t[a] && t[a][b]) return t[a][b];
    if (t[b] && t[b][a]) return { F: 'S', S: 'F', E: 'E' }[t[b][a]];
    return 'E';
  }

  function scontroScritto(a, b) {
    if (!META || a !== META.mazzo_esempio.id) return null;
    return META.mazzo_esempio.scontri.find(s => s.contro === b) || null;
  }

  function nomiCarte(lista, filtro, max) {
    const visti = new Set(), out = [];
    lista.forEach(x => { if (!visti.has(x.c.nome) && filtro(x.c)) { visti.add(x.c.nome); out.push(x.c.nome); } });
    return out.slice(0, max);
  }

  function costruisci(a, b) {
    const A = ARCH.mazzi[a], B = ARCH.mazzi[b];
    const esito = rapporto(a, b);
    const sc = scontroScritto(a, b);
    if (sc) {
      const f = sc.fonte ? META.fonti.find(x => x.id === sc.fonte) : null;
      return { esito: DA_ESITO[sc.esito], perche: [sc.perche], cerca: [sc.cerca], mulligan: [sc.mulligan], entra: sc.entra, esce: sc.esce,
        nota: sc.verificare || '', fonte: f, scritto: true };
    }
    const perche = [], cerca = [], mulligan = [];
    perche.push({ F: 'Sulla carta parti avanti: il tuo piano funziona meglio del loro.', E: 'Sulla carta e\' equilibrata: decidono le mani iniziali e come giochi.', S: 'Sulla carta parti indietro: serve giocare senza errori e usare bene il sideboard.' }[esito]);
    if (A.velocita > B.velocita) perche.push(`Sei piu' veloce di ${B.nome}: cerca di chiudere prima che si organizzi.`);
    else if (A.velocita < B.velocita) perche.push(`${B.nome} e' piu' veloce di te: servono giocate presto e interazione per rallentarlo.`);
    if (B.combo) perche.push(`${B.nome} e' una combo: ${B.piano} Le tue risposte devono arrivare PRIMA del pezzo chiave.`);
    if (B.cimitero) perche.push(`${B.nome} usa il cimitero: le carte che lo svuotano o lo fermano (di solito nel sideboard) valgono molto.`);
    if (B.blu) perche.push(`${B.nome} ha contromagie: non puntare tutto su una sola magia e tieni da parte quelle importanti.`);
    if (B.tipo === 'aggro' || B.tipo === 'tempo') perche.push(`${B.nome} attacca con creature: rimozioni, blocchi e punti vita contano.`);
    if (B.tipo === 'prison' || B.tipo === 'controllo') perche.push(`${B.nome} gioca lento: non regalargli tempo.`);
    const chiaveB = B.chiave.filter(k => !/Force of Will|Brainstorm|Daze/.test(k.n)).slice(0, 3).map(k => k.n);
    if (chiaveB.length) cerca.push(`Tieni una risposta per: ${chiaveB.join(', ')}.`);
    cerca.push({ combo: 'Un pezzo della tua combo e almeno una protezione (contromagia o scarto).', aggro: 'Una creatura economica al turno 1 o 2.', controllo: 'Rimozioni e le terre per giocare i tuoi effetti.', tempo: 'Una creatura economica insieme a una contromagia o uno scarto.', prison: 'Le terre speciali giuste e un modo per rallentare l\'avversario.' }[A.tipo]);
    mulligan.push({ combo: 'Tieni solo mani con un pezzo della combo o un modo per trovarlo: una mano lenta non basta.', aggro: 'Tieni mani con una giocata al turno 1-2; senza, e\' un mulligan.', controllo: 'Tieni mani con interazione e almeno 3 terre.', tempo: 'Tieni mani con una creatura economica e almeno una interazione.', prison: 'Tieni mani con terre speciali e un modo per sopravvivere ai primi turni.' }[A.tipo]);
    if (B.velocita === 3) mulligan.push(`${B.nome} e' molto veloce: una mano senza interazione ne' giocate presto e' un rischio.`);
    // Sideboard: letto dalle carte VERE del mazzo dell'utente
    const m = LC.mazzo();
    let entra = [], esce = [];
    const suo = !!m && riconosci(m) === a;
    if (m && suo) {
      const cerchi = [];
      if (B.cimitero) cerchi.push(c => ruoliCarta(c).has('hate-cimitero'));
      if (B.combo) cerchi.push(c => { const r = ruoliCarta(c); return r.has('contromagia') || r.has('scarto') || r.has('tassa'); });
      if (B.tipo === 'aggro' || B.tipo === 'tempo') cerchi.push(c => { const r = ruoliCarta(c); return r.has('rimozione') || r.has('sweeper'); });
      cerchi.forEach(f => nomiCarte(m.side, f, 3).forEach(n => { if (!entra.includes(n)) entra.push(n); }));
      entra = entra.slice(0, 5);
      if (B.velocita === 3 || B.combo) esce = nomiCarte(m.main, c => ruoliCarta(c).has('cara'), 3);
    }
    return { esito, perche, cerca, mulligan, entra, esce, senzaMazzo: !suo, nota: 'Stima automatica dallo stile dei due mazzi e dal testo delle tue carte: non viene da dati di partite. Da verificare con un giocatore esperto.', fonte: null, scritto: false };
  }

  /* ---------- Qualita' delle carte di una mano (usata da js/mano.js) ---------- */
  function qualita(mano, archId) {
    const A = archId && ARCH ? ARCH.mazzi[archId] : null;
    const non = mano.filter(c => !c.terra);
    const tag = c => ruoliCarta(c.card);
    const conta = f => non.filter(c => f(tag(c), c)).length;
    const veloci = conta((r, c) => c.tot <= 2);
    const inter = conta(r => r.has('rimozione') || r.has('contromagia') || r.has('scarto'));
    const prot = conta(r => r.has('contromagia') || r.has('scarto'));
    const minacce = conta(r => r.has('minaccia'));
    const cerca = conta(r => r.has('pesca') || r.has('cerca'));
    const nomi = new Set(non.map(c => c.nome));
    const chiave = A ? A.chiave.filter(k => nomi.has(k.n)) : [];
    const righe = [];
    righe.push(`Nella mano hai: ${veloci} ${veloci === 1 ? 'giocata' : 'giocate'} da 1-2 mana, ${inter} ${inter === 1 ? 'carta' : 'carte'} di interazione, ${minacce} ${minacce === 1 ? 'minaccia' : 'minacce'}${cerca ? `, ${cerca} che ${cerca === 1 ? 'pesca o cerca' : 'pescano o cercano'}` : ''}.`);
    let punti = (veloci >= 1 ? 1 : 0) + (inter >= 1 ? 1 : 0) + (minacce >= 1 ? 1 : 0) + (cerca >= 1 ? .5 : 0);
    if (A) {
      if (A.tipo === 'combo') {
        punti = (chiave.length ? 2 : 0) + (prot ? 1 : 0) + (cerca ? .5 : 0) + (veloci ? .5 : 0);
        if (!chiave.length) righe.push('Nessun pezzo chiave della tua combo: se non hai carte che pescano o cercano, valuta il mulligan.');
        else if (!prot) righe.push('Hai un pezzo della combo ma niente per proteggerlo (contromagia o scarto).');
        else righe.push('Hai un pezzo della combo e una protezione: buona base.');
      } else if (A.tipo === 'aggro') {
        punti = (veloci ? 1.5 : 0) + (minacce ? 1 : 0) + (inter ? .5 : 0);
        if (!veloci) righe.push('Nessuna giocata economica: per un mazzo veloce e\' una mano lenta.');
        else if (minacce >= 2) righe.push('Hai piu\' di una minaccia e una partenza veloce: mano da aggro.');
      } else if (A.tipo === 'controllo') {
        punti = (inter ? 2 : 0) + (cerca ? 1 : 0) + (veloci ? .5 : 0);
        if (!inter) righe.push('Senza rimozioni ne\' contromagie ti manca la difesa.');
      } else if (A.tipo === 'tempo') {
        punti = (veloci ? 1.5 : 0) + (inter ? 1 : 0) + (minacce ? .5 : 0) + (cerca ? .5 : 0);
        if (!veloci || !inter) righe.push('Il tempo vive di creatura economica piu\' interazione: qui ne manca una delle due.');
      }
    }
    const livello = punti >= 2.5 ? 'buona' : punti >= 1.5 ? 'media' : 'debole';
    return { righe, chiave, livello, punti };
  }

  /* ---------- Disegno ---------- */
  function fonteNome(id) { return META.fonti.find(x => x.id === id) || null; }

  function elencoMeta() {
    const max = Math.max(...META.mazzi.map(d => Math.max(...d.quote.map(q => q.v))));
    return META.mazzi.map(d => {
      const q = d.quote.map(x => `${num(x.v)}%${x.nota ? ' (' + esc(x.nota) + ')' : ''} <span class="fonte-sigla">${esc(fonteNome(x.f).nome.split(' - ')[0])}</span>`).join(' · ');
      const m0 = Math.max(...d.quote.map(x => x.v));
      return `<div class="riga-meta"><div class="meta-testa"><b>${esc(d.nome)}</b></div>
        <div class="k-barra"><div class="v-forse" style="width:${Math.round(m0 / max * 100)}%"></div></div>
        <p class="k-motivo">${q}</p><p class="k-motivo">${esc(d.idea)}</p></div>`;
    }).join('');
  }

  function blocco(titolo, corpo) { return `<div class="scheda-consiglio"><h4>${titolo}</h4>${corpo}</div>`; }
  const punti = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

  function dettaglio(a, b) {
    const s = costruisci(a, b), B = ARCH.mazzi[b], A = ARCH.mazzi[a];
    const sb = s.entra.length || s.esce.length
      ? `<div class="sb-colonne"><div><span class="sb-etichetta su">Entra</span>${s.entra.length ? punti(s.entra) : '<p class="vuoto-sb">—</p>'}</div><div><span class="sb-etichetta giu">Esce</span>${s.esce.length ? punti(s.esce) : '<p class="vuoto-sb">—</p>'}</div></div>`
      : `<p class="k-motivo">${s.senzaMazzo ? 'Per dirti cosa entra e cosa esce servono le carte del tuo mazzo: questo non e\' il mazzo che hai caricato.' : 'Nel tuo sideboard non vedo carte adatte a questa sfida.'}</p>`;
    const fonte = s.fonte ? ` Fonte: <a href="${esc(s.fonte.url)}" target="_blank" rel="noopener">${esc(s.fonte.nome)}</a>.` : '';
    return `<div class="dettaglio-testa"><div><span class="dettaglio-sopra">Avversario</span><h3>${esc(B.nome)}</h3></div><span class="badge grande ${CLASSE[s.esito]}">${ETICHETTA[s.esito]}</span></div>
      <p class="nota-piano">${esc(B.piano)}</p>
      <div class="schede-consigli">
        ${blocco('Perché', punti(s.perche))}
        ${blocco('Cosa cercare', punti(s.cerca))}
        ${blocco('Mulligan', punti(s.mulligan))}
        ${blocco('Sideboard', sb)}
      </div>
      <p class="nota">${s.nota ? '<span class="no">Da verificare.</span> ' + esc(s.nota) : ''}${fonte}${!s.scritto || s.fonte ? '' : ' Stima mia, senza fonte esterna.'}</p>`;
  }

  function disegna() {
    if (errore || !META || !ARCH) { radice.innerHTML = '<div class="cornice calcolo"><p>Non riesco a caricare i dati del meta. Riprova tra poco.</p></div>'; return; }
    const m = LC.mazzo();
    const riconosciuto = m ? riconosci(m) : null;
    stato.mio = stato.mio && ARCH.mazzi[stato.mio] && stato.daUtente ? stato.mio : mioMazzo();
    if (!stato.mio) stato.mio = 'dt';
    const ids = Object.keys(ARCH.mazzi);
    const avversari = ids.filter(i => i !== stato.mio);
    if (!stato.contro || !avversari.includes(stato.contro)) stato.contro = avversari.find(i => i === 'hogaak') || avversari[0];

    const chipMio = ids.map(i => `<button class="chip" data-meta="mio" data-id="${i}" aria-pressed="${i === stato.mio}">${esc(ARCH.mazzi[i].nome)}</button>`).join('');
    const chipContro = avversari.map(i => {
      const e = rapporto(stato.mio, i);
      return `<button class="chip chip-esito" data-meta="contro" data-id="${i}" aria-pressed="${i === stato.contro}"><span class="pallino p-${e}" aria-hidden="true"></span>${esc(ARCH.mazzi[i].nome)}<span class="solo-lettore"> (${ETICHETTA[e]})</span></button>`;
    }).join('');
    const nota = riconosciuto === stato.mio ? 'Riconosciuto dalle carte del tuo mazzo.' : (riconosciuto ? `Il tuo mazzo sembra ${esc(ARCH.mazzi[riconosciuto].nome)}.` : 'Non riconosco il tuo mazzo: scegli tu quale vuoi provare.');

    radice.innerHTML = `<div class="mano-testa"><div><h2 class="titolo-sezione">Meta Legacy</h2>
      <p class="aiuto">Cosa si gioca adesso (dicembre 2026) e come affrontarlo.</p></div></div>
      <div class="cornice blocco"><h3>Il tuo mazzo contro il meta</h3>
        <p class="nota"><b>Come leggere:</b> favorevole / equilibrato / sfavorevole sono <b>stime</b>, non percentuali di vittoria. Dove c'è scritto "da verificare" il consiglio è una mia idea, non ancora controllata.</p>
        <p class="etichetta-gruppo">Il tuo mazzo</p><div class="chips">${chipMio}</div><p class="nota">${nota} Puoi anche scegliere un altro mazzo per provare come se la cava.</p>
        <p class="etichetta-gruppo">Avversario</p><div class="chips">${chipContro}</div>
        <div class="dettaglio" id="dettaglio-meta">${dettaglio(stato.mio, stato.contro)}</div>
      </div>
      <div class="cornice blocco"><h3>I mazzi più giocati</h3><p class="nota">${esc(META.avviso)}</p>${elencoMeta()}
      <p class="nota"><b>Ban recenti:</b> ${esc(META.ban)}</p>
      <p class="nota">Fonti: ${META.fonti.filter(f => ['titan', 'decks', 'ewe'].includes(f.id)).map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nome)}</a>`).join(' · ')}</p></div>`;
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-meta]');
    if (!b) return;
    if (b.dataset.meta === 'mio') { stato.mio = b.dataset.id; stato.daUtente = true; scegliMio(b.dataset.id); }
    else stato.contro = b.dataset.id;
    disegna();
  });
  document.addEventListener('lc:sezione', async () => { if (LC.sezione() === 'meta') { await carica(); stato.daUtente = false; disegna(); } });
  document.addEventListener('lc:mazzo', () => { stato.daUtente = false; if (LC.sezione() === 'meta' && META) disegna(); });

  window.Meta = { carica, archetipo: () => mioMazzo(), profilo: id => (ARCH && ARCH.mazzi[id]) || null, qualita, ruoliCarta, pronto: () => !!(META && ARCH) };
})();
