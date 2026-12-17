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
  const stato = { contro: null };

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
  let SOST = null;                                   // mazzo modificato (provato in Mano di prova), se c'e'
  const mazzoCorr = () => SOST || LC.mazzo();
  const mioMazzo = () => riconosci(mazzoCorr());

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
    if (!/shuffle/.test(t) && (/exile (all|target|each|any number of|up to \w+ target)[^.]*graveyard|exile [^.]*from (a |each |their |all )?graveyards?|cards? in graveyards|from graveyards? (can't|cannot)|would be put into a graveyard[^.]*instead|can't (cast|activate)[^.]*from (a )?graveyard/.test(t))) r.add('hate-cimitero');
    if (/(spells|abilities).*cost \{?\d\}? more|cost \{?\d\}? more to (cast|activate)|would cost less than/.test(t)) r.add('tassa');
    if (tipo.includes('creature') || tipo.includes('planeswalker') || (tipo.includes('equipment') && /(\+\d|living weapon|create)/.test(t))) r.add('minaccia');
    if ((c.cmc || 0) <= 2 && !r.has('terra')) r.add('veloce');
    if ((c.cmc || 0) >= 5) r.add('cara');
    return r;
  }

  /* ---------- Cosa vuole fare il TUO mazzo (riconosciuto, oppure dedotto dalle carte) ---------- */
  function deduciTipo(m) {
    let creature = 0, contro = 0, rim = 0, cercaPesca = 0, tasse = 0, artef = 0, totNon = 0, somma = 0;
    m.main.forEach(({ c, q }) => {
      const r = ruoliCarta(c);
      if (r.has('terra')) return;
      totNon += q; somma += (c.cmc || 0) * q;
      if (/creature/i.test(c.tipo)) creature += q;
      if (/artifact/i.test(c.tipo)) artef += q;
      if (r.has('contromagia')) contro += q;
      if (r.has('rimozione')) rim += q;
      if (r.has('pesca') || r.has('cerca')) cercaPesca += q;
      if (r.has('tassa')) tasse += q;
    });
    const cmc = totNon ? somma / totNon : 2;
    if (contro >= 4 && creature >= 8) return 'tempo';
    if (contro + rim >= 10 && creature <= 10) return 'controllo';
    if (creature >= 14 && cmc <= 2.6) return 'aggro';
    if (tasse >= 4 || artef >= totNon * 0.5) return 'prison';
    if (cercaPesca >= 10) return 'combo';
    return 'altro';
  }
  function profiloMio() {
    const m = mazzoCorr();
    if (!ARCH || !m) return null;
    const id = riconosci(m);
    if (id) { const A = ARCH.mazzi[id]; return Object.assign({ id, nome: A.nome, tipo: A.tipo, riconosciuto: true, velocita: A.velocita }, A.mano); }
    const tipo = deduciTipo(m), T = ARCH.tipi[tipo];
    return Object.assign({ id: null, nome: 'Il tuo mazzo', tipo, riconosciuto: false, velocita: tipo === 'aggro' ? 3 : (tipo === 'controllo' ? 1 : 2) }, T);
  }

  /* ---------- Rapporto fra due mazzi (dal punto di vista del primo) ---------- */
  function rapporto(a, b) {
    if (!a) return null;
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
    const pm = a ? null : profiloMio();
    const A = a ? ARCH.mazzi[a] : { nome: 'Il tuo mazzo', tipo: pm ? pm.tipo : 'altro', velocita: pm ? pm.velocita : 2 };
    const B = ARCH.mazzi[b];
    const esito = rapporto(a, b);
    const sc = scontroScritto(a, b);
    if (sc) {
      const f = sc.fonte ? META.fonti.find(x => x.id === sc.fonte) : null;
      return { esito: DA_ESITO[sc.esito], perche: [sc.perche], cerca: [sc.cerca], mulligan: [sc.mulligan], entra: sc.entra, esce: sc.esce,
        nota: sc.verificare || '', fonte: f, scritto: true };
    }
    const perche = [], cerca = [], mulligan = [];
    if (esito) perche.push({ F: 'Sulla carta parti avanti: il tuo piano funziona meglio del loro.', E: 'Sulla carta e\' equilibrata: decidono le mani iniziali e come giochi.', S: 'Sulla carta parti indietro: serve giocare senza errori e usare bene il sideboard.' }[esito]);
    else perche.push('Non riconosco il tuo mazzo fra quelli del meta: niente stima, ma ti dico cosa sapere dell\'avversario.');
    if (A.velocita > B.velocita) perche.push(`Sei piu' veloce di ${B.nome}: cerca di chiudere prima che si organizzi.`);
    else if (A.velocita < B.velocita) perche.push(`${B.nome} e' piu' veloce di te: servono giocate presto e interazione per rallentarlo.`);
    if (B.combo) perche.push(`${B.nome} e' una combo: ${B.piano} Le tue risposte devono arrivare PRIMA del pezzo chiave.`);
    if (B.cimitero) perche.push(`${B.nome} usa il cimitero: le carte che lo svuotano o lo fermano (di solito nel sideboard) valgono molto.`);
    if (B.blu) perche.push(`${B.nome} ha contromagie: non puntare tutto su una sola magia e tieni da parte quelle importanti.`);
    if (B.tipo === 'aggro' || B.tipo === 'tempo') perche.push(`${B.nome} attacca con creature: rimozioni, blocchi e punti vita contano.`);
    if (B.tipo === 'prison' || B.tipo === 'controllo') perche.push(`${B.nome} gioca lento: non regalargli tempo.`);
    const chiaveB = B.chiave.filter(k => !/Force of Will|Brainstorm|Daze/.test(k.n)).slice(0, 3).map(k => k.n);
    if (chiaveB.length) cerca.push(`Tieni una risposta per: ${chiaveB.join(', ')}.`);
    cerca.push({ combo: 'Un pezzo della tua combo e almeno una protezione (contromagia o scarto).', aggro: 'Una creatura economica al turno 1 o 2.', controllo: 'Rimozioni e le terre per giocare i tuoi effetti.', tempo: 'Una creatura economica insieme a una contromagia o uno scarto.', prison: 'Le terre speciali giuste e un modo per rallentare l\'avversario.', altro: 'Le carte che fanno funzionare il tuo piano e almeno una interazione.' }[A.tipo]);
    mulligan.push({ combo: 'Tieni solo mani con un pezzo della combo o un modo per trovarlo: una mano lenta non basta.', aggro: 'Tieni mani con una giocata al turno 1-2; senza, e\' un mulligan.', controllo: 'Tieni mani con interazione e almeno 3 terre.', tempo: 'Tieni mani con una creatura economica e almeno una interazione.', prison: 'Tieni mani con terre speciali e un modo per sopravvivere ai primi turni.', altro: 'Tieni mani con le terre giuste e giocate nei primi turni.' }[A.tipo]);
    if (B.velocita === 3) mulligan.push(`${B.nome} e' molto veloce: una mano senza interazione ne' giocate presto e' un rischio.`);
    // Sideboard: letto dalle carte VERE del mazzo dell'utente
    const m = LC.mazzo();
    let entra = [], esce = [];
    const suo = !!m;
    if (m && suo) {
      const cerchi = [];
      if (B.cimitero) cerchi.push(c => ruoliCarta(c).has('hate-cimitero'));
      if (B.combo) cerchi.push(c => { const r = ruoliCarta(c); return r.has('contromagia') || r.has('scarto') || r.has('tassa'); });
      if (B.tipo === 'aggro' || B.tipo === 'tempo') cerchi.push(c => { const r = ruoliCarta(c); return r.has('rimozione') || r.has('sweeper'); });
      cerchi.forEach(f => nomiCarte(m.side, f, 3).forEach(n => { if (!entra.includes(n)) entra.push(n); }));
      entra = entra.slice(0, 5);
      if (B.velocita === 3 || B.combo) esce = nomiCarte(m.main, c => ruoliCarta(c).has('cara'), 3);
    }
    return { esito, perche, cerca, mulligan, entra, esce, senzaMazzo: false, nota: 'Stima automatica dallo stile dei due mazzi e dal testo delle tue carte: non viene da dati di partite. Da verificare con un giocatore esperto.', fonte: null, scritto: false };
  }

  /* ---------- Cambi consigliati dal sideboard contro un avversario (ad ogni carta che entra ne esce una) ---------- */
  function pianoSideboard(contro) {
    const m = LC.mazzo();
    if (!m || !ARCH || !contro || !ARCH.mazzi[contro]) return null;
    const mio = riconosci(m);
    const s = costruisci(mio, contro);
    const sideQ = {}, mainQ = {};
    m.side.forEach(x => { sideQ[x.c.nome] = (sideQ[x.c.nome] || 0) + x.q; });
    m.main.forEach(x => { mainQ[x.c.nome] = (mainQ[x.c.nome] || 0) + x.q; });
    const entra = [], esce = [];
    (s.entra || []).forEach(n => { for (let i = 0; i < (sideQ[n] || 0); i++) entra.push(n); });
    (s.esce || []).forEach(n => { for (let i = 0; i < (mainQ[n] || 0); i++) esce.push(n); });
    if (esce.length < entra.length) {      // servono altre uscite: le carte piu' care che non sono pezzi chiave
      const chiave = new Set(mio ? ARCH.mazzi[mio].chiave.map(k => k.n) : []);
      const cand = m.main.filter(x => !/land/i.test(x.c.tipo) && !chiave.has(x.c.nome) && !esce.includes(x.c.nome)).sort((a, b) => (b.c.cmc || 0) - (a.c.cmc || 0));
      for (const x of cand) {
        for (let i = 0; i < x.q && esce.length < entra.length; i++) esce.push(x.c.nome);
        if (esce.length >= entra.length) break;
      }
    }
    const n = Math.min(entra.length, esce.length);
    return { entra: entra.slice(0, n), esce: esce.slice(0, n), nota: s.nota || '', scritto: !!s.scritto };
  }

  /* ---------- Come lavorano insieme le carte della mano ---------- */
  function sinergie(mano, archId) {
    const out = [], usate = new Set();
    const nomi = new Set(mano.map(c => c.nome));
    const k = mano.filter(c => c.terra).length;
    const A = archId && ARCH ? ARCH.mazzi[archId] : null;
    const ha = req => (Array.isArray(req) ? req.some(n => nomi.has(n)) : nomi.has(req));
    ((A && A.sinergie) || []).forEach(sy => {
      if (!sy.serve.every(ha)) return;
      if (sy.terre && k < sy.terre) return;
      if (sy.serveAltra === 'bianca' && !mano.some(c => !c.terra && c.nome !== 'Solitude' && (c.card.colori || []).includes('W'))) return;
      if (sy.altriArtefatti) {
        const n = mano.filter(c => /Artifact/.test(c.card.tipo) && c.nome !== sy.serve[0]).length;
        if (n < sy.altriArtefatti) return;
      }
      out.push(sy.testo);
      sy.serve.forEach(r => [].concat(r).forEach(n => usate.add(n)));
    });
    // Regole valide per qualsiasi mazzo: terre da 2 mana e artefatti che danno mana
    const non = mano.filter(c => !c.terra);
    const doppia = mano.find(c => c.terra && c.mana >= 2 && !usate.has(c.nome));
    if (doppia) {
      const x = non.find(c => c.tot >= 2 && c.tot <= 2 && !usate.has(c.nome));
      if (x) { out.push(`${doppia.nome} da' 2 mana: giochi ${x.nome} gia' al turno 1.`); usate.add(doppia.nome); usate.add(x.nome); }
    }
    const rocca = non.find(c => c.roccia && !usate.has(c.nome));
    if (rocca) {
      const x = non.find(c => !c.roccia && c.tot >= 4 && !usate.has(c.nome));
      if (x) { out.push(`${rocca.nome} da' mana in piu': ${x.nome} la giochi un turno prima.`); usate.add(rocca.nome); usate.add(x.nome); }
    }
    return { righe: out.slice(0, 3), usate };
  }

  /* ---------- Qualita' delle carte di una mano (usata da js/mano.js) ----------
     Ritorna "voci": punti a favore (s=+1) e contro (s=-1) con un peso w. Il verdetto finale somma i pesi,
     cosi' cio' che si legge e il verdetto non possono contraddirsi. */
  function qualita(mano, archId, controId, usate) {
    usate = usate || new Set();
    const pm = archId ? null : profiloMio();
    const A = archId && ARCH ? ARCH.mazzi[archId] : (pm ? { tipo: pm.tipo, chiave: [] } : null);
    const m = mazzoCorr();
    const main = m ? m.main : [];
    const nelMazzo = f => main.reduce((t, x) => t + (f(ruoliCarta(x.c)) ? x.q : 0), 0);
    const non = mano.filter(c => !c.terra);
    const tag = c => ruoliCarta(c.card);
    const conta = f => non.filter(c => f(tag(c), c)).length;
    const veloci = conta((r, c) => c.tot <= 2);
    const rim = conta(r => r.has('rimozione'));
    const inter = conta(r => r.has('rimozione') || r.has('contromagia') || r.has('scarto'));
    const prot = conta(r => r.has('contromagia') || r.has('scarto'));
    const tass = conta(r => r.has('tassa'));
    const hate = conta(r => r.has('hate-cimitero'));
    const minacce = conta(r => r.has('minaccia'));
    const nomi = new Set(non.map(c => c.nome));
    const chiave = A ? A.chiave.filter(k => nomi.has(k.n)) : [];
    const voci = [];
    const v = (s, w, t) => voci.push({ s, w, t });

    // Valide per ogni mazzo
    if (non.length) {
      if (veloci >= 2) v(1, .25, `${veloci} giocate da 1-2 mana: parti presto.`);
      else if (!veloci) v(-1, .5, 'Nessuna giocata da 1-2 mana: la mano parte lenta.');
      if (non.every(c => c.tot >= 5)) v(-1, .5, 'Solo carte molto care: non fai niente nei primi turni.');
    }
    // Secondo lo stile del tuo mazzo
    if (A) {
      if (A.tipo === 'combo') {
        if (chiave.length) v(1, .75, `Hai un pezzo della combo (${chiave.map(k => k.n).join(', ')}).`);
        else v(-1, .75, 'Nessun pezzo della combo in mano.');
        if (chiave.length && !prot) v(-1, .25, 'Niente per proteggere la combo (contromagia o scarto).');
        if (prot) v(1, .25, 'Hai una protezione per la combo.');
      } else if (A.tipo === 'aggro') {
        if (minacce >= 2 && veloci >= 1) v(1, .5, 'Piu\' di una minaccia e una partenza veloce.');
      } else if (A.tipo === 'controllo') {
        if (inter) v(1, .5, 'Hai interazione per difenderti.'); else v(-1, .75, 'Senza rimozioni ne\' contromagie ti manca la difesa.');
      } else if (A.tipo === 'tempo') {
        if (veloci && inter) v(1, .5, 'Creatura economica e interazione: la base del tempo.');
        else v(-1, .5, 'Manca la creatura economica o l\'interazione.');
      } else if (A.tipo === 'prison') {
        if (tass && !chiave.length) v(1, .75, 'Hai carte che rallentano l\'avversario.');
        else if (!chiave.length && A.chiave.length) v(-1, .75, 'Nessuna carta che rallenta l\'avversario: il tuo mazzo vive di quelle.');
      }
      chiave.filter(k => !usate.has(k.n)).slice(0, 2).forEach(k => v(1, A.tipo === 'prison' ? .5 : .25, k.t));
      if (A.tipo === 'prison' && chiave.length && chiave.every(k => usate.has(k.n))) v(1, .5, 'Hai carte che rallentano l\'avversario.');
    }
    // Contro l'avversario scelto: solo cio' che dipende davvero da questa mano
    const B = controId && ARCH ? ARCH.mazzi[controId] : null;
    if (B) {
      if (B.cimitero && hate) v(1, .5, `Hai una carta contro il cimitero: ottima contro ${B.nome}.`);
      if (B.combo) {
        if (inter || tass) v(1, .5, `Hai qualcosa per fermare la combo di ${B.nome}.`);
        else if (nelMazzo(r => r.has('rimozione') || r.has('contromagia') || r.has('scarto') || r.has('tassa')) >= 3) v(-1, B.velocita === 3 ? .75 : .5, `Niente per fermare la combo di ${B.nome}: devi essere piu' veloce.`);
      }
      if (B.velocita === 3 && !veloci && !inter) v(-1, .5, `${B.nome} e' molto veloce e questa mano parte lenta.`);
      if (B.tipo === 'aggro' || B.tipo === 'tempo') {
        if (rim) v(1, .25, `Hai una rimozione per le creature di ${B.nome}.`);
        else if (nelMazzo(r => r.has('rimozione')) >= 3) v(-1, .25, `Nessuna rimozione per le creature di ${B.nome}.`);
      }
      if (B.blu && non.filter(c => c.tot >= 4).length >= 2) v(-1, .25, `${B.nome} ha contromagie: due carte care sono rischiose.`);
    }
    const adj = Math.max(-1.5, Math.min(1.5, voci.reduce((t, x) => t + x.s * x.w, 0)));
    return { voci, adj, chiave };
  }

  /* ---------- Disegno ---------- */
  function fonteNome(id) { return META.fonti.find(x => x.id === id) || null; }
  const quotaMax = d => Math.max(-1, ...d.quote.map(q => (q.v == null ? -1 : q.v)));
  function ordine() { return META.mazzi.slice().sort((x, y) => quotaMax(y) - quotaMax(x)); }
  const quotaTesto = d => { const v = quotaMax(d); return v < 0 ? '' : num(v) + '%'; };

  function elencoMeta() {
    const max = Math.max(...META.mazzi.map(quotaMax));
    return ordine().map(d => {
      const q = d.quote.map(x => (x.v == null ? esc(x.nota || '') : `${num(x.v)}%${x.nota ? ' (' + esc(x.nota) + ')' : ''} <span class="fonte-sigla">${esc(fonteNome(x.f).nome.split(' - ')[0])}</span>`)).join(' · ');
      const m0 = quotaMax(d);
      return `<div class="riga-meta"><div class="meta-testa"><b>${esc(d.nome)}</b></div>
        <div class="k-barra"><div class="v-forse" style="width:${m0 < 0 ? 0 : Math.round(m0 / max * 100)}%"></div></div>
        <p class="k-motivo">${q}</p><p class="k-motivo">${esc(d.idea)}</p></div>`;
    }).join('');
  }

  /* Avversario scelto (uguale in "Meta e consigli" e in "Mano di prova") */
  function avversario() {
    if (stato.contro && ARCH && ARCH.mazzi[stato.contro]) return stato.contro;
    try { const s = localStorage.getItem('lc.contro'); if (s && ARCH && ARCH.mazzi[s]) { stato.contro = s; return s; } } catch (e) { /* ok */ }
    return null;
  }
  function scegliAvversario(id) {
    stato.contro = id || null;
    try { if (id) localStorage.setItem('lc.contro', id); else localStorage.removeItem('lc.contro'); } catch (e) { /* ok */ }
    document.dispatchEvent(new CustomEvent('lc:avversario'));
  }

  /* Tendina (menu a discesa fatto dall'app, non quello del browser) */
  function tendina(nome, selezionato, conNessuno) {
    const mio = mioMazzo();
    const righe = ordine().filter(d => d.id !== mio).map(d => {
      const e = rapporto(mio, d.id);
      return `<li role="option" aria-selected="${d.id === selezionato}"><button type="button" data-tendina-scelta="${d.id}">${e ? `<span class="pallino p-${e}" aria-hidden="true"></span>` : ''}<span class="t-nome">${esc(d.nome)}</span><span class="t-quota">${quotaTesto(d)}</span></button></li>`;
    }).join('');
    const nessuno = conNessuno ? `<li role="option" aria-selected="${!selezionato}"><button type="button" data-tendina-scelta=""><span class="t-nome">Nessuno in particolare</span></button></li>` : '';
    const cur = selezionato ? META.mazzi.find(d => d.id === selezionato) : null;
    const eC = cur ? rapporto(mio, cur.id) : null;
    return `<div class="tendina" data-tendina="${nome}"><button type="button" class="tendina-bottone" aria-haspopup="listbox" aria-expanded="false">
      ${eC ? `<span class="pallino p-${eC}" aria-hidden="true"></span>` : ''}<span class="t-nome">${cur ? esc(cur.nome) : (conNessuno ? 'Nessuno in particolare' : 'Scegli un avversario')}</span><span class="t-quota">${cur ? quotaTesto(cur) : ''}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <ul class="tendina-lista" role="listbox" hidden>${nessuno}${righe}</ul></div>`;
  }
  function chiudiTendine(tranne) {
    document.querySelectorAll('.tendina').forEach(t => {
      if (t === tranne) return;
      const l = t.querySelector('.tendina-lista'); if (l) l.hidden = true;
      const b = t.querySelector('.tendina-bottone'); if (b) b.setAttribute('aria-expanded', 'false');
    });
  }

  function blocco(titolo, corpo) { return `<div class="scheda-consiglio"><h4>${titolo}</h4>${corpo}</div>`; }
  const punti = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

  function dettaglio(a, b) {
    const s = costruisci(a, b), B = ARCH.mazzi[b];
    const sb = s.entra.length || s.esce.length
      ? `<div class="sb-colonne"><div><span class="sb-etichetta su">Entra</span>${s.entra.length ? punti(s.entra) : '<p class="vuoto-sb">—</p>'}</div><div><span class="sb-etichetta giu">Esce</span>${s.esce.length ? punti(s.esce) : '<p class="vuoto-sb">—</p>'}</div></div>`
      : '<p class="k-motivo">Nel tuo sideboard non vedo carte adatte a questa sfida.</p>';
    const fonte = s.fonte ? ` Fonte: <a href="${esc(s.fonte.url)}" target="_blank" rel="noopener">${esc(s.fonte.nome)}</a>.` : '';
    const badge = s.esito ? `<span class="badge grande ${CLASSE[s.esito]}">${ETICHETTA[s.esito]}</span>` : '<span class="badge grande b-nd">Senza stima</span>';
    return `<div class="dettaglio-testa"><div><span class="dettaglio-sopra">Avversario</span><h3>${esc(B.nome)}</h3></div>${badge}</div>
      <p class="nota-piano">${esc(B.piano)}</p>
      <div class="schede-consigli">
        ${blocco('Cosa cercare', punti(s.cerca))}
        ${blocco('Sideboard', sb)}
      </div>
      <details class="interno"><summary>Perché e mulligan</summary><div class="schede-consigli">
        ${blocco('Perché', punti(s.perche))}
        ${blocco('Mulligan', punti(s.mulligan))}
      </div></details>
      <p class="nota">${s.nota ? '<span class="no">Da verificare.</span> ' + esc(s.nota) : ''}${fonte}${!s.scritto || s.fonte ? '' : ' Stima mia, senza fonte esterna.'}</p>`;
  }

  function disegna() {
    if (errore || !META || !ARCH) { radice.innerHTML = '<div class="cornice calcolo"><p>Non riesco a caricare i dati del meta. Riprova tra poco.</p></div>'; return; }
    const m = LC.mazzo();
    const mio = mioMazzo();
    let contro = avversario();
    if (!contro || contro === mio) contro = ordine().map(d => d.id).find(i => i !== mio);
    const nota = mio ? `Il tuo mazzo: <b>${esc(ARCH.mazzi[mio].nome)}</b> (riconosciuto dalle carte).` : 'Non riconosco il tuo mazzo fra quelli del meta: ti mostro cosa sapere di ogni avversario, ma senza stima.';
    radice.innerHTML = `<div class="mano-testa"><div><h2 class="titolo-sezione">Meta Legacy</h2>
      <p class="aiuto">Cosa si gioca adesso (dicembre 2026) e come affrontarlo.</p></div></div>
      <div class="cornice blocco"><h3>${esc(m ? m.nome : 'Il tuo mazzo')} contro il meta</h3>
        <p class="nota">${nota}</p>
        <p class="etichetta-gruppo">Scegli l'avversario (dal più giocato)</p>${tendina('meta', contro, false)}
        <div class="dettaglio" id="dettaglio-meta">${dettaglio(mio, contro)}</div>
      </div>
      <details class="cornice blocco dettagli"><summary><h3>Come leggere questi consigli</h3><span class="apri">Apri</span></summary>
        <p class="nota">Favorevole / equilibrato / sfavorevole sono <b>stime</b>, non percentuali di vittoria. Dove c'è scritto "da verificare" il consiglio è una mia idea, non ancora controllata.</p>
        <p class="nota">${esc(META.avviso)}</p></details>
      <details class="cornice blocco dettagli"><summary><h3>I mazzi più giocati</h3><span class="apri">Apri</span></summary>${elencoMeta()}
        <p class="nota"><b>Ban recenti:</b> ${esc(META.ban)}</p>
        <p class="nota">Fonti: ${META.fonti.filter(f => ['titan', 'decks', 'ewe', 'nexus'].includes(f.id)).map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nome)}</a>`).join(' · ')}</p></details>`;
  }

  document.addEventListener('click', ev => {
    const bott = ev.target.closest('.tendina-bottone');
    if (bott) {
      const t = bott.closest('.tendina'), l = t.querySelector('.tendina-lista');
      const apri = l.hidden;
      chiudiTendine(t);
      l.hidden = !apri; bott.setAttribute('aria-expanded', String(apri));
      if (apri) { const sel = l.querySelector('[aria-selected="true"]'); if (sel) sel.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    const sc = ev.target.closest('[data-tendina-scelta]');
    if (sc) { chiudiTendine(); scegliAvversario(sc.dataset.tendinaScelta); return; }
    if (!ev.target.closest('.tendina')) chiudiTendine();
  });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') chiudiTendine(); });
  document.addEventListener('lc:avversario', () => { if (LC.sezione() === 'meta' && META) disegna(); });
  document.addEventListener('lc:sezione', async () => { if (LC.sezione() === 'meta') { await carica(); disegna(); } });
  document.addEventListener('lc:mazzo', () => { if (LC.sezione() === 'meta' && META) disegna(); });

  window.Meta = { carica, archetipo: () => mioMazzo(), avversario, tendina, profilo: id => (ARCH && ARCH.mazzi[id]) || null, profiloMio, sinergie, pianoSideboard, imposta: m => { SOST = m || null; }, qualita, ruoliCarta, pronto: () => !!(META && ARCH) };
})();
