/* Sezione "Meta e consigli": mazzi piu' giocati in Legacy (data/meta.json) e, se il mazzo e' conosciuto,
   consigli scritti a mano contro ognuno. Le valutazioni sono stime, mai percentuali di vittoria inventate. */
(() => {
  'use strict';
  const radice = document.querySelector('#meta-contenuto');
  const esc = s => LC.esc(s);
  let META = null, errore = false;

  async function carica() {
    if (META || errore) return;
    try { META = await (await fetch('data/meta.json', { cache: 'no-cache' })).json(); }
    catch (e) { errore = true; }
  }
  document.addEventListener('lc:sezione', async () => { if (LC.sezione() === 'meta') { await carica(); disegna(); } });
  document.addEventListener('lc:mazzo', () => { if (LC.sezione() === 'meta' && META) disegna(); });

  const num = x => String(x).replace('.', ',');
  const ETICHETTA = { favorevole: 'Favorevole', equilibrato: 'Equilibrato', sfavorevole: 'Sfavorevole' };
  const CLASSE = { favorevole: 'b-si', equilibrato: 'b-forse', sfavorevole: 'b-no' };

  function mazzoConosciuto() {
    const m = LC.mazzo();
    if (!m || !META) return null;
    const nomi = new Set(m.main.map(x => x.c.nome));
    const e = META.mazzo_esempio;
    return e.firma.filter(n => nomi.has(n)).length >= 3 ? e : null;
  }

  function fonteNome(id) { const f = META.fonti.find(x => x.id === id); return f ? f : null; }

  function disegna() {
    if (errore || !META) { radice.innerHTML = '<div class="cornice calcolo"><p>Non riesco a caricare i dati del meta. Riprova tra poco.</p></div>'; return; }
    const max = Math.max(...META.mazzi.map(d => Math.max(...d.quote.map(q => q.v))));
    const righe = META.mazzi.map(d => {
      const q = d.quote.map(x => `${num(x.v)}%${x.nota ? ' (' + esc(x.nota) + ')' : ''} <span class="fonte-sigla">${esc((fonteNome(x.f) || {}).nome ? fonteNome(x.f).nome.split(' - ')[0] : x.f)}</span>`).join(' · ');
      const m0 = Math.max(...d.quote.map(x => x.v));
      return `<div class="riga-meta"><div class="meta-testa"><b>${esc(d.nome)}</b></div>
        <div class="k-barra"><div class="v-forse" style="width:${Math.round(m0 / max * 100)}%"></div></div>
        <p class="k-motivo">${q}</p><p class="k-motivo">${esc(d.idea)}</p></div>`;
    }).join('');

    const e = mazzoConosciuto();
    let consigli;
    if (e) {
      consigli = `<div class="cornice blocco"><h3>${esc(e.nome)} contro il meta</h3><p class="nota">${esc(e.piano)}</p>
        <p class="nota"><b>Come leggere:</b> favorevole / equilibrato / sfavorevole sono <b>stime</b>, non percentuali di vittoria. Dove c'e' scritto "da verificare" il consiglio e' una mia idea, non ancora controllata.</p>
        ${e.scontri.map(s => {
          const d = META.mazzi.find(x => x.id === s.contro);
          const f = s.fonte ? fonteNome(s.fonte) : null;
          const lista = (a, t) => a.length ? `<p><b>${t}:</b> ${a.map(esc).join(', ')}</p>` : '';
          return `<details class="scontro"><summary><span class="badge ${CLASSE[s.esito]}">${ETICHETTA[s.esito]}</span> <b>contro ${esc(d.nome)}</b></summary>
            <div class="scontro-corpo"><p><b>Perche':</b> ${esc(s.perche)}</p><p><b>Cosa cercare:</b> ${esc(s.cerca)}</p><p><b>Mulligan:</b> ${esc(s.mulligan)}</p>
            ${lista(s.entra, 'Dal sideboard entra')}${lista(s.esce, 'Esce')}
            <p class="nota">${s.verificare ? '<span class="no">Da verificare.</span> ' + esc(s.verificare) : ''}${f ? ' Fonte: <a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.nome) + '</a>.' : ' Nessuna fonte esterna: stima mia.'}</p></div></details>`;
        }).join('')}</div>`;
    } else {
      consigli = `<div class="cornice blocco"><h3>Consigli per il tuo mazzo</h3><p class="nota">Per ora ho scritto i consigli contro il meta solo per <b>Death & Taxes</b>. Per gli altri mazzi trovi qui sopra cosa gioca la gente; gli altri consigli arrivano mazzo per mazzo, dopo il controllo di chi sa giocare.</p></div>`;
    }

    radice.innerHTML = `<div class="mano-testa"><div><h2 class="titolo-sezione">Meta Legacy</h2>
      <p class="aiuto">Cosa si gioca adesso (dicembre 2026) e come affrontarlo.</p></div></div>
      <div class="cornice blocco"><h3>I mazzi piu' giocati</h3><p class="nota">${esc(META.avviso)}</p>${righe}
      <p class="nota"><b>Ban recenti:</b> ${esc(META.ban)}</p>
      <p class="nota">Fonti: ${META.fonti.filter(f => ['titan', 'decks', 'ewe'].includes(f.id)).map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nome)}</a>`).join(' · ')}</p></div>${consigli}`;
  }
})();
