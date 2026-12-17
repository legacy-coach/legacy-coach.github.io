/* Simulatore di mani: niente intelligenza artificiale, solo prove ripetute.
   Per ogni prova: si mescola il mazzo, si pescano 7 carte, si "giocano" i primi turni (una terra a turno, poi si
   lanciano le carte piu' care che si riescono a pagare) e si conta quanto mana si e' speso entro il turno 4.
   La stessa prova si fa con un mulligan a 6 e a 5 carte (regola di Londra: si pesca 7 e si mettono in fondo le carte
   di troppo). Una mano di 7 con k terre "si tiene" se, in media, sviluppa piu' di una mano mulliganata a 6.
   LIMITE: conosce solo terre e costo di mana, non cosa fanno le carte (Aether Vial, Stoneforge...). */
const Simula = (() => {
  'use strict';
  const COL = ['W', 'U', 'B', 'R', 'G'];
  const TURNI = 5;

  function leggiCosto(costo) {
    const req = []; let gen = 0;
    (String(costo || '').match(/\{[^}]+\}/g) || []).forEach(s => {
      const x = s.slice(1, -1);
      if (/^\d+$/.test(x)) gen += +x;
      else if (COL.includes(x)) req.push([x]);
      else if (/^[XYZ]$/.test(x) || /\/P$/.test(x)) { /* X non si paga qui; fitto con vita */ }
      else if (/^[WUBRG]\/[WUBRG]$/.test(x)) req.push(x.split('/'));
      else if (/^2\/[WUBRG]$/.test(x)) req.push([x[2]]);
      else gen += 1;
    });
    return { req, gen, tot: gen + req.length };
  }

  /* Quanto mana da' un "{T}: Add ..." (terre come Ancient Tomb = 2, artefatti come Grim Monolith) */
  function manaProdotto(c) {
    const t = String(c.testo || '');
    const m = t.match(/\{T\}[^:\n]*:\s*Add ([^.\n]*)/i);
    if (!m) return { n: /\bLand\b/.test(c.tipo) ? 1 : 0, colori: [] };      // solo le terre danno mana di base: un artefatto senza "Add" non e' una roccia
    const clausola = m[1];
    const simboli = (clausola.match(/\{[WUBRGC]\}/g) || []).map(x => x[1]);
    if (/ or |any color|any one color/i.test(clausola) || !simboli.length) return { n: simboli.length ? 1 : 1, colori: simboli.length ? simboli : ['C'] };
    return { n: Math.min(3, simboli.length), colori: simboli };
  }

  /* carte: [{c: carta, q: copie}] -> descrittori "leggeri" */
  function prepara(carte) {
    const lista = [];
    carte.forEach(({ c, q }) => {
      const terra = /\bLand\b/.test(c.tipo);
      const costo = leggiCosto(c.costo);
      let produce = (c.produce || []).filter(x => COL.includes(x));
      if (terra && !produce.length) produce = ['C'];
      const entraGirata = terra && /enters (?:the battlefield )?tapped/i.test(c.testo || '') && !/unless|you may pay/i.test(c.testo || '');
      const am = manaProdotto(c);
      const d = { id: c.id, nome: c.nome, card: c, terra, req: costo.req, gen: costo.gen, tot: costo.tot, produce, girata: entraGirata,
        mana: terra ? am.n : 1, roccia: !terra && am.n > 0 && /Artifact/.test(c.tipo) && !/Creature/.test(c.tipo) && costo.tot <= 4, produceRoccia: am.colori };
      for (let i = 0; i < q; i++) lista.push(d);
    });
    return lista;
  }

  /* Prova a pagare una carta con le terre disponibili. Ritorna gli indici delle terre usate, o null. */
  function paga(s, terre) {
    if (terre.length < s.tot) return null;
    const usate = new Array(terre.length).fill(false);
    const ordine = terre.map((_, i) => i).sort((a, b) => terre[a].p.length - terre[b].p.length);   // prima le terre meno flessibili
    function rec(i) {
      if (i === s.req.length) return true;
      for (const j of ordine) {
        if (usate[j] || !s.req[i].some(c => terre[j].p.includes(c))) continue;
        usate[j] = true;
        if (rec(i + 1)) return true;
        usate[j] = false;
      }
      return false;
    }
    if (!rec(0)) return null;
    let dar = s.gen;
    for (const j of ordine) { if (dar === 0) break; if (!usate[j]) { usate[j] = true; dar--; } }
    return dar === 0 ? usate : null;
  }

  /* Gioca i primi turni. mano: array di descrittori; pesca: funzione che dà la prossima carta. */
  function gioca(mano, pesca, inizia) {
    const terre = [], spesa = [], giocate = [];
    let nTerre = 0;
    for (let t = 1; t <= TURNI; t++) {
      terre.forEach(x => { x.girata = false; });
      if (!(t === 1 && inizia)) { const c = pesca(); if (c) mano.push(c); }
      // 1) una terra: quella che sblocca piu' carte
      const inMano = mano.filter(c => c.terra);
      if (inMano.length) {
        const incantesimi = mano.filter(c => !c.terra);
        let migliore = null, punti = -1;
        for (const c of inMano) {
          const prova = terre.map(x => ({ p: x.p })).concat(Array.from({ length: c.mana }, () => ({ p: c.produce })));
          let p = incantesimi.filter(s => paga(s, prova)).length * 10 + c.produce.length + c.mana - (c.girata ? 5 : 0);
          if (p > punti) { punti = p; migliore = c; }
        }
        mano.splice(mano.indexOf(migliore), 1);
        for (let i = 0; i < migliore.mana; i++) terre.push({ p: migliore.produce, girata: migliore.girata });
        nTerre++;
      }
      giocate.push(nTerre);
      // 2) incantesimi: prima gli artefatti che danno mana, poi dai piu' costosi ai meno, finche' si riesce a pagare
      let libere = terre.filter(x => !x.girata).map(x => ({ p: x.p }));
      let speso = 0;
      const ordinati = mano.filter(c => !c.terra).sort((a, b) => (b.roccia ? 1 : 0) - (a.roccia ? 1 : 0) || (a.roccia && b.roccia ? a.tot - b.tot : b.tot - a.tot));
      for (const s of ordinati) {
        if (s.tot === 0 && !s.roccia) continue;
        const u = paga(s, libere);
        if (!u) continue;
        libere = libere.filter((_, i) => !u[i]);
        speso += s.tot;
        mano.splice(mano.indexOf(s), 1);
        if (s.roccia) {
          const col = s.produceRoccia.length ? s.produceRoccia : ['C'];
          const n = Math.min(3, Math.max(1, s.card.testo && /\{T\}[^:]*:\s*Add/i.test(s.card.testo) ? col.length : 1));
          for (let i = 0; i < n; i++) { terre.push({ p: [col[Math.min(i, col.length - 1)]], girata: false }); libere.push({ p: [col[Math.min(i, col.length - 1)]] }); }
        }
      }
      spesa.push(speso);
    }
    return { spesa, giocate };
  }

  function mescola(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* Dalle prime 7 carte: tiene "n" carte, mettendo le altre in fondo (regola di Londra) */
  function scegliTenute(sette, n) {
    const mano = sette.slice();
    while (mano.length > n) {
      const terre = mano.filter(c => c.terra).length;
      let da;
      if (terre > 3) da = mano.find(c => c.terra);
      else { const sp = mano.filter(c => !c.terra).sort((a, b) => b.tot - a.tot); da = sp[0] || mano[0]; }
      mano.splice(mano.indexOf(da), 1);
    }
    return mano;
  }

  /* Punteggio che tiene conto anche delle partite andate male: meta' media, meta' media del 30% peggiore */
  function punteggio(valori) {
    if (!valori.length) return 0;
    const o = valori.slice().sort((a, b) => a - b);
    const med = o.reduce((t, x) => t + x, 0) / o.length;
    const n = Math.max(1, Math.round(o.length * 0.3));
    const coda = o.slice(0, n).reduce((t, x) => t + x, 0) / n;
    return 0.5 * med + 0.5 * coda;
  }
  const somma = (a, n) => a.slice(0, n).reduce((t, x) => t + x, 0);

  async function analizza(carte, opz = {}) {
    const mazzo = prepara(carte);
    if (mazzo.length < 20 || !mazzo.some(c => c.terra)) return null;
    const N = opz.prove || 30000, inizia = !!opz.inizia, progresso = opz.progresso || (() => {});
    const dati = [];
    let fatte = 0;
    while (fatte < N) {
      const fine = Math.min(N, fatte + 1500);
      for (; fatte < fine; fatte++) {
        const m = mescola(mazzo.slice());
        const sette = m.slice(0, 7), resto = m.slice(7);
        // 7 carte
        let pos = 0;
        const r7 = gioca(sette.slice(), () => resto[pos++], inizia);
        // 6 carte (Londra): le carte messe in fondo finiscono in coda al mazzo
        const t6 = scegliTenute(sette, 6);
        const b6 = resto.concat(sette.filter(c => t6.indexOf(c) < 0));
        let p6 = 0;
        const r6 = gioca(t6.slice(), () => b6[p6++], inizia);
        const t5 = scegliTenute(sette, 5);
        const b5 = resto.concat(sette.filter(c => t5.indexOf(c) < 0));
        let p5 = 0;
        const r5 = gioca(t5.slice(), () => b5[p5++], inizia);
        dati.push({
          k: sette.filter(c => c.terra).length, k6: t6.filter(c => c.terra).length,
          m7: somma(r7.spesa, 4), m6: somma(r6.spesa, 4), m5: somma(r5.spesa, 4),
          g: r7.giocate, s2: somma(r7.spesa, 2), s1: r7.spesa[0], s3: somma(r7.spesa, 3)
        });
      }
      progresso(fatte / N);
      await new Promise(r => setTimeout(r, 0));
    }
    return elabora(mazzo, dati, inizia);
  }

  function elabora(mazzo, dati, inizia) {
    const N = dati.length;
    const media = a => a.length ? a.reduce((t, x) => t + x, 0) / a.length : 0;
    const avg6 = media(dati.map(d => d.m6)), avg5 = media(dati.map(d => d.m5));
    const per7 = Array.from({ length: 8 }, () => []);
    const per6 = Array.from({ length: 7 }, () => []);
    dati.forEach(d => { per7[d.k].push(d); per6[d.k6].push(d); });
    const p7 = per7.map(a => a.length / N);
    const m7 = per7.map(a => media(a.map(d => d.m7)));
    const verdetto = (v, rif) => v >= rif * 1.05 ? 'si' : (v >= rif * 0.95 ? 'forse' : 'no');   // 'forse' = quasi pari a un mulligan
    const keep7 = per7.map(a => a.length >= 40 ? verdetto(media(a.map(d => d.m7)), avg6) : (a.length ? 'no' : null));
    if (keep7[1] === 'si') keep7[1] = 'forse';   // una sola terra e' sempre un rischio: al massimo "dipende"
    const p6 = per6.map(a => a.length / N);
    const m6k = per6.map(a => media(a.map(d => d.m6)));
    const keep6 = per6.map(a => a.length >= 40 ? verdetto(media(a.map(d => d.m6)), avg5) : (a.length ? 'no' : null));
    const tiene = v => v === 'si' || v === 'forse';
    const tenute = dati.filter(d => tiene(keep7[d.k]));
    const base = tenute.length ? tenute : dati;
    const terreTurno = Array.from({ length: TURNI }, (_, i) => base.filter(d => d.g[i] >= i + 1).length / base.length);
    const pKeep7 = tenute.length / N;
    const pKeep6 = dati.filter(d => tiene(keep6[d.k6])).length / N;
    // fonti di colore
    const nTerre = mazzo.filter(c => c.terra).length;
    const fonti = {}, pip = {};
    COL.forEach(c => { fonti[c] = mazzo.filter(x => x.terra && x.produce.includes(c)).length; pip[c] = 0; });
    mazzo.filter(c => !c.terra).forEach(c => c.req.forEach(o => { if (o.length === 1) pip[o[0]]++; else o.forEach(x => { pip[x] += 0.5; }); }));
    const totPip = COL.reduce((t, c) => t + pip[c], 0) || 1;
    return {
      prove: N, inizia, carte: mazzo.length, nTerre,
      rif6: punteggio(dati.map(d => d.m6)), rif5: punteggio(dati.map(d => d.m5)),
      terreMedie: media(dati.map(d => d.k)),
      p7, m7, keep7, p6, m6k, keep6, avg6, avg5,
      pKeep7, pKeep6,
      pMull6: 1 - pKeep7, pMull5: (1 - pKeep7) * (1 - pKeep6),
      terreTurno,
      giochiT1: base.filter(d => d.s1 > 0).length / base.length,
      giochiT2: base.filter(d => d.s2 > 0).length / base.length,
      giochiT3: base.filter(d => d.s3 > 0).length / base.length,
      fonti, pipQuota: Object.fromEntries(COL.map(c => [c, pip[c] / totPip])),
      costoMedio: (() => { const s = mazzo.filter(c => !c.terra); return s.length ? s.reduce((t, c) => t + c.tot, 0) / s.length : 0; })()
    };
  }

  /* Per la mano di prova: giudizio su una mano concreta */
  function giudizio(risultato, mano /* descrittori */) {
    const n = mano.length, k = mano.filter(c => c.terra).length;
    if (!risultato) return null;
    if (n <= 5) return { esito: 'si', k, n, motivo: 'Con cinque carte o meno si tiene quasi sempre: un altro mulligan costa troppo.' };
    const tab = n === 7 ? risultato.keep7 : risultato.keep6;
    const mk = n === 7 ? risultato.m7[k] : risultato.m6k[k];
    const rif = n === 7 ? risultato.avg6 : risultato.avg5;
    if (tab[k] === null || tab[k] === undefined) return { esito: k >= 2 && k <= 4 ? 'si' : 'no', k, n, motivo: 'Mano molto rara: non ho abbastanza prove, valuta con il buon senso.' };
    return { esito: tab[k], k, n, mana: mk, rif };
  }

  /* Giudizio su QUESTA mano: la mano resta quella, le carte che pescherai sono mescolate. Si confronta con un mulligan. */
  function valutaMano(risultato, mazzo, tenute, fondo, inizia, prove) {
    if (!risultato || !mazzo || !mazzo.length) return null;
    const n = tenute.length;
    if (n <= 5) return null;
    const N = prove || 4000;
    const pool = mazzo.slice();
    tenute.concat(fondo || []).forEach(c => { const i = pool.indexOf(c); if (i >= 0) pool.splice(i, 1); });
    const valori = []; let p1 = 0, p2 = 0, t3 = 0;
    for (let i = 0; i < N; i++) {
      const resto = mescola(pool.slice()).concat(fondo || []);
      let pos = 0;
      const r = gioca(tenute.slice(), () => resto[pos++], !!inizia);
      valori.push(somma(r.spesa, 4));
      if (r.spesa[0] > 0) p1++;
      if (somma(r.spesa, 2) > 0) p2++;
      if (r.giocate[2] >= 3) t3++;
    }
    const mana = punteggio(valori), media = valori.reduce((t, x) => t + x, 0) / N, rif = n === 7 ? risultato.rif6 : risultato.rif5;
    let esito = mana >= rif ? 'si' : (mana >= rif * 0.9 ? 'forse' : 'no');   // un mulligan ha anche il rischio di una mano ancora peggiore, quindi basta non essere sotto di piu' del 10%
    const k = tenute.filter(c => c.terra).length;   // una sola terra e' sempre un rischio: al massimo "dipende"; zero terre: mulligan
    if (k === 0) esito = 'no'; else if (k === 1 && esito === 'si') esito = 'forse';
    return { esito, mana, media, rif, p1: p1 / N, p2: p2 / N, t3: t3 / N, prove: N };
  }

  return { prepara, analizza, giudizio, valutaMano, mescola, scegliTenute };
})();
