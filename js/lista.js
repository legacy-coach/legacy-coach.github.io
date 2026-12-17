/* Lettura "a tutto" delle liste di carte.
   Capisce quasi qualsiasi testo che contenga carte: elenchi disordinati, "4x Nome", "Nome x4", "Nome 4",
   righe con set e numero, esportazioni di Arena/MTGO/Moxfield/Archidekt/Manabox (anche CSV), testo copiato da
   un sito o da un PDF, piu' carte sulla stessa riga, nomi con errori di battitura e nomi in italiano.
   Il tipo di carta (creatura, artefatto...) NON si legge dal testo: lo dice Scryfall, e poi l'app le riordina. */
const Lista = (() => {
  'use strict';

  const pulisciTesto = s => s
    .replace(/[‘’´`]/g, "'").replace(/[“”«»]/g, '"')
    .replace(/[ ​﻿  \t]/g, ' ').replace(/\r/g, '');
  const nm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/æ/gi, 'ae')
    .toLowerCase().replace(/\s+/g, ' ').trim();
  const frontale = n => String(n || '').split(/\s*\/\/\s*/)[0];

  /* ---------- Intestazioni (Creature, Sideboard, Mazzo...) ---------- */
  const RE_SIDE = /^(?:sideboard|side board|side|sb|riserva|riserve|sideboard cards?)$/i;
  const RE_COMP = /^(?:companion|compagno)$/i;
  const RE_MAIN = /^(?:deck|main|mainboard|main board|main deck|maindeck|mazzo|mazzo principale|principale)$/i;
  const RE_TIPO = /^(?:creatures?|creature spells?|istantane[io]|instants?|stregoneri[ae]|sorcer(?:y|ies)|incantesim[io]|enchantments?|artefatt[io]|artifacts?|planeswalkers?|battaglie|battles?|terre|lands?|spells?|other|altro)$/i;
  const RE_FINE = /^(?:maybeboard|considering|tokens?|wishlist|maybe)$/i;

  function intestazione(t) {
    const tra = /^\s*[\[(<]\s*[^\d\]\)>]{2,40}[\])>]\s*:?\s*$/.test(t);   // "[TERRE]": una riga tutta tra parentesi e' un titolo
    let s = t.trim().replace(/^[\s#=*>\/\-•·\[(<]+/, '').replace(/[\s:=*#\-–—\])>]+$/, '');
    s = s.replace(/\s*[(\[]\s*\d+(?:\s*\+\s*\d+)?\s*(?:cards?|carte)?\s*[)\]]\s*$/i, '')
      .replace(/\s*[:\-–]\s*\d+\s*(?:cards?|carte)?$/i, '').replace(/\s+\d{1,3}$/, '').trim();
    if (!s) return null;
    if (RE_SIDE.test(s) || RE_COMP.test(s)) return 'side';
    if (RE_MAIN.test(s)) return 'main';
    if (RE_FINE.test(s)) return 'fine';
    if (RE_TIPO.test(s) || tra) return 'tipo';
    return null;
  }

  /* ---------- Una riga -> una o piu' interpretazioni possibili ---------- */
  function pulisci(r) {
    let t = r.replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, ' ');
    t = t.replace(/^[\s\-*•·▪►▸>→●]+/, '').replace(/^\d+[.)]\s+(?=\D|\d+\s*[xX×]?\s+\D)/, '');
    t = t.replace(/\*\*/g, '').replace(/\*[A-Za-z]{1,6}\*/g, ' ').replace(/\^[^^]*\^/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ').replace(/\s#\S+/g, ' ');
    t = t.replace(/[$€£]\s*\d+(?:[.,]\d+)?/g, ' ').replace(/\b(?:foil|etched)\b/gi, ' ');
    return t.replace(/\s+/g, ' ').trim();
  }

  function estrai(t) {
    let set = null, num = null;
    t = t.replace(/\((?=[A-Za-z0-9]*[A-Za-z])([A-Za-z0-9]{2,6})\)\s*([0-9]+[A-Za-z★]?)?/, (m, s, n) => { set = s.toLowerCase(); num = n || null; return ' '; })
      .replace(/\s+/g, ' ').trim();
    let q = 1, nome = t, con = false, m;
    if ((m = t.match(/^(\d{1,3})\s*[xX×]?\s+(.+)$/))) { q = +m[1]; nome = m[2]; con = true; }
    else if ((m = t.match(/^(\d{1,3})[xX×](.+)$/))) { q = +m[1]; nome = m[2]; con = true; }
    else if ((m = t.match(/^(.+?)\s+[xX×]\s*(\d{1,3})$/))) { nome = m[1]; q = +m[2]; con = true; }
    nome = nome.replace(/^[\s\-:–]+|[\s\-:–,;.]+$/g, '').trim();
    return { q: q || 1, nome, set, num, con };
  }

  function varianti(t) {
    const base = estrai(t);
    const out = [[base]];
    if (!base.con) {                                   // "Swords to Plowshares 4"
      const m = base.nome.match(/^(.+?)\s+(\d{1,3})$/);
      if (m) out.push([{ ...base, nome: m[1].trim(), q: +m[2], con: true }]);
    }
    const marc = [...t.matchAll(/(?:^|\s)(\d{1,2})\s*[xX×]?\s+(?=[\p{L}'"])/gu)];
    if (marc.length >= 2) {                            // "4 Brainstorm 4 Ponder 2 Daze" su una riga
      out.push(marc.map((mm, i) => {
        const ini = mm.index + mm[0].length, fine = i + 1 < marc.length ? marc[i + 1].index : t.length;
        return { q: +mm[1], nome: t.slice(ini, fine).trim().replace(/[,;.]+$/, ''), set: null, num: null };
      }));
    }
    if (/[;|]/.test(t) || t.includes(',')) {           // "Brainstorm, Ponder; Daze"
      const parti = t.split(/\s*[;|]\s*|\s*,\s*/).map(p => p.trim()).filter(Boolean);
      if (parti.length >= 2) out.push(parti.map(estrai));
    }
    if (/\s\/\s/.test(base.nome)) out.push([{ ...base, nome: base.nome.replace(/\s\/\s/, ' // ') }]);   // "Fire / Ice"
    return out;
  }

  /* ---------- CSV (Moxfield, Archidekt, Manabox, TCGplayer...) ---------- */
  function righeCsv(testo, sep) {
    const righe = []; let riga = [], campo = '', tra = false;
    for (let i = 0; i < testo.length; i++) {
      const c = testo[i];
      if (tra) {
        if (c === '"') { if (testo[i + 1] === '"') { campo += '"'; i++; } else tra = false; } else campo += c;
      } else if (c === '"') tra = true;
      else if (c === sep) { riga.push(campo); campo = ''; }
      else if (c === '\n') { riga.push(campo); righe.push(riga); riga = []; campo = ''; }
      else campo += c;
    }
    if (campo || riga.length) { riga.push(campo); righe.push(riga); }
    return righe.filter(r => r.some(x => x.trim()));
  }

  function tentaCsv(testo) {
    const prima = testo.split('\n').find(r => r.trim());
    if (!prima) return null;
    let sep = null, migliore = 1;
    [',', ';', '\t'].forEach(s => { const n = prima.split(s).length; if (n > migliore) { migliore = n; sep = s; } });
    if (!sep) return null;
    const righe = righeCsv(testo.replace(/ /g, ' '), sep);
    const intest = righe[0].map(x => nm(x));
    const col = re => intest.findIndex(x => re.test(x));
    const cNome = col(/^(?:name|card name|card|nome|nome carta)$/);
    const cQta = col(/^(?:qty|quantity|count|amount|copies|quantita|numero copie|q\.ta)$/);
    if (cNome < 0 || (cQta < 0 && col(/^(?:set|set code|edition|collector number|number)$/) < 0)) return null;
    const cSet = col(/^(?:set code|set|edition code|edition|set_code)$/);
    const cNum = col(/^(?:collector number|collector_number|card number|number)$/);
    const cBoard = col(/^(?:board|section|zone|deck|location|maindeck\/sideboard)$/);
    const voci = [];
    righe.slice(1).forEach(r => {
      const nome = (r[cNome] || '').trim();
      if (!nome) return;
      let q = cQta >= 0 ? parseInt(r[cQta], 10) : 1;
      if (!(q > 0)) q = 1;
      const set = cSet >= 0 && /^[A-Za-z0-9]{2,6}$/.test((r[cSet] || '').trim()) ? r[cSet].trim().toLowerCase() : null;
      const num = cNum >= 0 && /^[0-9]+[A-Za-z★]?$/.test((r[cNum] || '').trim()) ? r[cNum].trim() : null;
      const side = cBoard >= 0 && /side/i.test(r[cBoard] || '');
      voci.push({ grezza: r.join(' '), varianti: [[{ q, nome, set, num: set ? num : null }]], side });
    });
    return voci.length ? { voci, primaRiga: null } : null;
  }

  /* ---------- Lettura del testo ---------- */
  function leggi(testoGrezzo) {
    const testo = pulisciTesto(testoGrezzo);
    const csv = tentaCsv(testo);
    if (csv) return csv;
    const voci = [];
    let side = false, esplicito = false, haMain = false, fine = false, ultima = null, primaRiga = null, titolo = null;
    for (const grezza of testo.split('\n')) {
      let r = grezza.trim();
      if (!r) { if (haMain && !esplicito && !side) side = true; ultima = null; continue; }
      if (primaRiga === null) primaRiga = r;
      const h = intestazione(r);
      if (h) {
        esplicito = true;
        if (h === 'side') side = true; else if (h === 'main') side = false; else if (h === 'fine') fine = true;
        continue;
      }
      if (fine || /^(?:\/\/|#)/.test(r)) continue;
      if (/\(\s*\d+\s*\+\s*\d+\s*\)/.test(r)) { titolo = titolo || r.replace(/\(\s*\d+\s*\+\s*\d+\s*\)/, '').replace(/[\s\-–]+$/, '').trim(); continue; }
      if (!/\p{L}{3}/u.test(r)) continue;                                  // numeri di pagina, linee, simboli
      if (/^(?:(?=[A-Z0-9]*[A-Z])[A-Z0-9]{2,5}\s+\d{1,4}[a-z★]?(?:\s+|$))+$/.test(r)) {   // "ULG 14 DKA 24" su una riga a parte (PDF)
        const t = r.split(/\s+/), coppie = [];
        for (let i = 0; i + 1 < t.length; i += 2) coppie.push([t[i].toLowerCase(), t[i + 1]]);
        const v = ultima && ultima.varianti.find(x => x.length === coppie.length);
        if (v) v.forEach((e, i) => { if (!e.set) { e.set = coppie[i][0]; e.num = coppie[i][1]; } });
        continue;                                                              // in ogni caso non e' una carta
      }
      let s = side;
      if (/^SB:\s*/i.test(r)) { s = true; r = r.replace(/^SB:\s*/i, ''); }
      const t = pulisci(r);
      if (!t) continue;
      const v = { grezza: r, varianti: varianti(t), side: s };
      voci.push(v); ultima = v;
      if (!s) haMain = true;
    }
    return { voci, primaRiga, titolo };
  }

  /* ---------- Riconoscimento delle carte (Scryfall) ---------- */
  async function risolvi(voci, opz = {}) {
    const note = opz.note || [], progresso = opz.progresso || (() => {});
    const idx = new Map(), alias = new Map();
    const aggiungi = c => {
      idx.set(`${c.set}/${c.numero}`.toLowerCase(), c);
      [c.nome, frontale(c.nome)].forEach(n => { const k = 'n:' + nm(n); if (!idx.has(k)) idx.set(k, c); });
    };
    note.forEach(c => idx.set(`${c.set}/${c.numero}`.toLowerCase(), c));   // le carte gia' note valgono solo con set e numero: senza, serve la stampa originale
    const conId = e => e.nome || (e.set && e.num);
    const trova = e => {
      if (e.set && e.num) {                 // set e numero valgono solo se il nome della carta e' lo stesso
        const c = idx.get(`${e.set}/${e.num}`.toLowerCase());
        if (c && (!e.nome || nm(frontale(c.nome)) === nm(frontale(e.nome)))) return c;
      }
      if (!e.nome) return null;
      const k = nm(e.nome), kf = nm(frontale(e.nome));
      return idx.get('n:' + k) || idx.get('n:' + kf) || (alias.get(k) && idx.get('n:' + alias.get(k))) || null;
    };
    const risultato = voci.map(() => null);
    const aperte = () => voci.map((_, i) => i).filter(i => !risultato[i]);
    const tenta = () => aperte().forEach(i => {
      for (const v of voci[i].varianti) {
        if (v.every(e => conId(e) && trova(e))) {
          risultato[i] = v.map(e => ({ q: e.q, card: trova(e), side: voci[i].side, grezza: voci[i].grezza }));
          break;
        }
      }
    });
    const chiesti = new Set();
    async function scarica(entries) {
      const ids = [];
      entries.forEach(e => {
        if (!conId(e) || trova(e)) return;
        const perSet = e.set && e.num;
        const k = perSet ? `${e.set}/${e.num}` : 'n:' + nm(frontale(e.nome));
        if (chiesti.has(k)) return;
        chiesti.add(k);
        ids.push(perSet ? { set: e.set, collector_number: e.num } : { name: frontale(e.nome) });
      });
      if (!ids.length) return;
      const soloNomi = ids.filter(x => x.name), perSet = ids.filter(x => !x.name);
      let altri = perSet;
      if (soloNomi.length) {                       // senza espansione indicata: prima stampa (espansione originale)
        let vecchie = [];
        try { vecchie = await Scryfall.piuVecchie(soloNomi.map(x => x.name)); } catch (e) { vecchie = []; }
        vecchie.forEach(aggiungi);
        altri = altri.concat(soloNomi.filter(x => !trova({ nome: x.name })));
      }
      if (altri.length) (await Scryfall.collezione(altri)).carte.forEach(aggiungi);
    }
    const plausibile = n => n && /\p{L}{3}/u.test(n) && n.length <= 60 && n.split(' ').length <= 11 && !/\d{4,}/.test(n);

    progresso('Cerco le carte su Scryfall…');
    await scarica(aperte().flatMap(i => voci[i].varianti[0]));       // 1) interpretazione piu' probabile
    tenta();
    if (aperte().length) {                                            // 2) altre interpretazioni (con set e numero se ci sono)
      await scarica(aperte().flatMap(i => voci[i].varianti.slice(1).flat()));
      tenta();
    }
    if (aperte().length) {                                            // 3) stesse interpretazioni, ma solo per nome
      await scarica(aperte().flatMap(i => voci[i].varianti.flat()).map(e => ({ ...e, set: null, num: null })));
      tenta();
    }
    const dubbie = () => aperte().filter(i => plausibile(voci[i].varianti[0][0].nome)).slice(0, 40);
    let lav = dubbie(), k = 0;
    const inglesi = [];
    for (const i of lav) {                                            // 4) nomi in italiano
      progresso(`Controllo le righe che non ho capito… (${++k}/${lav.length})`);
      const nome = voci[i].varianti[0][0].nome;
      try { const en = await Scryfall.italiano(nome); if (en) { alias.set(nm(nome), nm(frontale(en))); inglesi.push({ nome: en }); } } catch (e) { /* si va avanti */ }
    }
    if (inglesi.length) { await scarica(inglesi); tenta(); }
    lav = dubbie(); k = 0;
    for (const i of lav) {                                            // 5) errori di battitura
      progresso(`Correggo i nomi scritti male… (${++k}/${lav.length})`);
      const nome = voci[i].varianti[0][0].nome;
      try { const c = await Scryfall.fuzzy(nome); if (c) { aggiungi(c); alias.set(nm(nome), nm(frontale(c.nome))); } } catch (e) { /* si va avanti */ }
    }
    tenta();
    return {
      trovate: unisci(risultato.flat().filter(Boolean)),
      sconosciute: aperte().map(i => voci[i].grezza).filter(g => /\p{L}{3}/u.test(g))
    };
  }

  function unisci(lista) {
    const m = new Map();
    lista.forEach(x => {
      const k = x.card.id + (x.side ? 's' : 'm');
      if (m.has(k)) m.get(k).q += x.q; else m.set(k, { q: x.q, card: x.card, side: !!x.side });
    });
    return [...m.values()];
  }

  /* ---------- File: testo, CSV, PDF ---------- */
  function caricaPdfjs() {
    return new Promise((ok, ko) => {
      if (window.pdfjsLib) return ok();
      const s = document.createElement('script');
      s.src = 'vendor/pdfjs/pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js'; ok(); };
      s.onerror = () => ko(new Error('pdf.js non caricato'));
      document.head.appendChild(s);
    });
  }

  async function daPdf(buffer) {
    await caricaPdfjs();
    const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
    const out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const pagina = await pdf.getPage(p);
      const tc = await pagina.getTextContent();
      const righe = [];
      tc.items.forEach(it => {
        if (!it.str || !it.str.trim()) return;
        const y = it.transform[5], x = it.transform[4];
        let r = righe.find(z => Math.abs(z.y - y) < 3);
        if (!r) { r = { y, parti: [] }; righe.push(r); }
        r.parti.push({ x, s: it.str });
      });
      righe.sort((a, b) => b.y - a.y).forEach(r => out.push(r.parti.sort((a, b) => a.x - b.x).map(z => z.s).join(' ').replace(/\s+/g, ' ').trim()));
    }
    return out.join('\n');
  }

  async function daFile(file) {
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return daPdf(await file.arrayBuffer());
    return file.text();
  }

  return { leggi, risolvi, unisci, daFile, frontale, nm };
})();
