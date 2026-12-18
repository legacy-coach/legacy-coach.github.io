/* Logo della pagina iniziale: anello che gira + aure "vere" (fuoco, tenebre, natura, acqua, sole) fatte con particelle su canvas.
   Se qualcosa non funziona resta il logo disegnato (icone/logo.svg) gia' presente nella pagina. */
(() => {
  'use strict';
  const cont = document.querySelector('.home-ruota');
  if (!cont || !cont.querySelector('img')) return;
  const V = ((document.currentScript && document.currentScript.src.split('?v=')[1]) || '0');
  const ICONA = /[?&]icona/.test(location.search);              // variante piena per icone e logo fisso (tools/logo_fisso.py)
  const C = 100, RING = ICONA ? 60 : 66, RM = ICONA ? 27 : 20, PAD = 50, GIRO = 90, KS = RM / 20, FORZA = ICONA ? 1.4 : 1;       // unita' del disegno (viewBox 200), secondi per un giro
  const ORD = ['W', 'U', 'B', 'R', 'G'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

  let canvas, ctx, giro, meds = [], s = 1, vis = false, run = false, last = 0, t = 0, parts = [];
  const acc = { fire: 0, ember: 0, smoke: 0, wisp: 0, ripple: 0, bubble: 0, leaf: 0, spark: 0 };

  /* ---- Sprite morbidi (disegnati una volta) ---- */
  function sprite(size, stops) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return c;
  }
  const rgba = (r, g, b, a) => `rgba(${r},${g},${b},${a})`;
  const FUOCO = [[255, 250, 210], [255, 215, 110], [255, 150, 35], [235, 80, 18], [150, 35, 10], [60, 25, 20]].map(([r, g, b]) => sprite(64, [[0, rgba(r, g, b, 1)], [.4, rgba(r, g, b, .55)], [1, rgba(r, g, b, 0)]]));
  const SP = {
    gSole: sprite(128, [[0, rgba(255, 244, 190, .9)], [.35, rgba(255, 220, 120, .35)], [1, rgba(255, 200, 90, 0)]]),
    gAcqua: sprite(128, [[0, rgba(90, 190, 255, .75)], [.4, rgba(50, 140, 255, .3)], [1, rgba(40, 120, 255, 0)]]),
    gFuoco: sprite(128, [[0, rgba(255, 120, 30, .8)], [.45, rgba(255, 80, 20, .3)], [1, rgba(255, 60, 10, 0)]]),
    gNatura: sprite(128, [[0, rgba(90, 240, 130, .7)], [.45, rgba(50, 200, 100, .28)], [1, rgba(40, 180, 90, 0)]]),
    gOmbra: sprite(128, [[0, rgba(10, 4, 18, .85)], [.5, rgba(30, 10, 50, .45)], [1, rgba(40, 14, 70, 0)]]),
    fumo: sprite(64, [[0, rgba(70, 28, 110, .7)], [.5, rgba(45, 18, 75, .35)], [1, rgba(30, 10, 55, 0)]]),
    nebbia: sprite(64, [[0, rgba(190, 140, 240, .6)], [.5, rgba(150, 100, 210, .25)], [1, rgba(120, 70, 190, 0)]]),
    braci: sprite(32, [[0, rgba(255, 245, 200, 1)], [.35, rgba(255, 170, 60, .7)], [1, rgba(255, 110, 20, 0)]]),
    lucciola: sprite(32, [[0, rgba(240, 255, 190, 1)], [.4, rgba(190, 255, 120, .55)], [1, rgba(120, 230, 90, 0)]]),
    bolla: sprite(32, [[0, rgba(200, 235, 255, .05)], [.7, rgba(160, 215, 255, .25)], [.88, rgba(220, 245, 255, .85)], [1, rgba(160, 215, 255, 0)]]),
    onda: sprite(128, [[0, rgba(120, 200, 255, 0)], [.7, rgba(120, 200, 255, 0)], [.86, rgba(170, 225, 255, .8)], [.93, rgba(120, 200, 255, .25)], [1, rgba(120, 200, 255, 0)]]),
    scintilla: sprite(32, [[0, rgba(255, 255, 235, 1)], [.3, rgba(255, 240, 170, .6)], [1, rgba(255, 220, 120, 0)]])
  };
  const RAGGIO = (() => {   // raggio di luce lungo e morbido
    const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d');
    const l = g.createLinearGradient(0, 128, 0, 0); l.addColorStop(0, 'rgba(255,240,170,.9)'); l.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = l; g.beginPath(); g.moveTo(16, 0); g.lineTo(30, 128); g.lineTo(2, 128); g.closePath(); g.fill();
    return c;
  })();
  const FOGLIA = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d');
    const l = g.createLinearGradient(0, 4, 0, 44); l.addColorStop(0, '#9bf585'); l.addColorStop(1, '#1f9a45');
    g.fillStyle = l; g.beginPath(); g.moveTo(24, 44); g.bezierCurveTo(44, 34, 42, 12, 24, 3); g.bezierCurveTo(6, 12, 4, 34, 24, 44); g.fill();
    g.strokeStyle = 'rgba(200,255,190,.7)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(24, 42); g.lineTo(24, 8); g.stroke();
    return c;
  })();

  /* ---- Posizioni dei cinque medaglioni (ruotano con l'anello) ---- */
  const FERMO = /[?&]fotogramma/.test(location.search);       // solo per fare il logo fisso (tools/logo_fisso.py): niente rotazione
  const angolo = () => FERMO ? 0 : (t / GIRO) * Math.PI * 2;
  const emettitore = i => { const a = i * 1.2566370614 + angolo(); return [C + RING * Math.sin(a), C - RING * Math.cos(a)]; };

  function nuova(tipo, x, y, o) { if (parts.length < 420) parts.push(Object.assign({ tipo, x, y, vx: 0, vy: 0, et: 0, vita: 1, dim: 4, rot: 0, vr: 0, seme: Math.random() * 9 }, o)); }

  function emetti(dt) {
    const [wx, wy] = emettitore(0), [ux, uy] = emettitore(1), [bx, by] = emettitore(2), [rx, ry] = emettitore(3), [gx, gy] = emettitore(4);
    // FUOCO: particelle calde che salgono, dal bordo del medaglione, piu' in alto che in basso
    acc.fire += dt * 62;
    while (acc.fire >= 1) { acc.fire--; const a = -Math.PI / 2 + gauss() * 2.1, r = RM * rnd(.75, 1.0);
      nuova('fuoco', rx + Math.cos(a) * r, ry + Math.sin(a) * r, { vx: gauss() * 7, vy: -rnd(13, 30), vita: rnd(.7, 1.35), dim: rnd(5.5, 9.5) }); }
    acc.ember += dt * 3.2;
    while (acc.ember >= 1) { acc.ember--; nuova('brace', rx + gauss() * 12, ry - RM * .6, { vx: gauss() * 9, vy: -rnd(16, 30), vita: rnd(1.3, 2.4), dim: rnd(1, 1.8) }); }
    // TENEBRE: fumo scuro che si espande + nebbia viola chiara che sale a spirale
    acc.smoke += dt * 12;
    while (acc.smoke >= 1) { acc.smoke--; const a = rnd(0, 6.283);
      nuova('fumo', bx + Math.cos(a) * RM * .9, by + Math.sin(a) * RM * .9, { vx: Math.cos(a) * rnd(3, 7), vy: Math.sin(a) * rnd(3, 7) - 1.5, vita: rnd(2.6, 4.2), dim: rnd(7, 12) }); }
    acc.wisp += dt * 4;
    while (acc.wisp >= 1) { acc.wisp--; const a = rnd(0, 6.283);
      nuova('nebbia', bx + Math.cos(a) * RM, by + Math.sin(a) * RM, { vx: Math.cos(a + 1.2) * 7, vy: Math.sin(a + 1.2) * 7 - 3, vita: rnd(1.6, 2.6), dim: rnd(3, 5) }); }
    // ACQUA: onde che si allargano + bollicine che salgono
    acc.ripple += dt;
    if (acc.ripple >= 1.5) { acc.ripple = 0; nuova('onda', ux, uy, { vita: 3.2, dim: 0 }); }
    acc.bubble += dt * 2.2;
    while (acc.bubble >= 1) { acc.bubble--; const a = rnd(0, 6.283); nuova('bolla', ux + Math.cos(a) * RM * rnd(.9, 1.5), uy + Math.sin(a) * RM * rnd(.9, 1.5), { vx: gauss() * 2, vy: -rnd(5, 11), vita: rnd(2, 3.4), dim: rnd(1.2, 2.4) }); }
    // NATURA: foglie che si staccano e scendono ondeggiando
    acc.leaf += dt * 1.1;
    while (acc.leaf >= 1) { acc.leaf--; const a = rnd(0, 6.283);
      nuova('foglia', gx + Math.cos(a) * RM * 1.1, gy + Math.sin(a) * RM * 1.1, { vx: Math.cos(a) * 3, vy: rnd(1, 4), vita: rnd(3, 4.5), dim: rnd(3, 4.6), rot: rnd(0, 6.283), vr: gauss() * 2 }); }
    // SOLE: scintille
    acc.spark += dt * 2.4;
    while (acc.spark >= 1) { acc.spark--; const a = rnd(0, 6.283), r = rnd(RM, 32); nuova('scintilla', wx + Math.cos(a) * r, wy + Math.sin(a) * r, { vita: rnd(.8, 1.6), dim: rnd(1.4, 2.6) }); }
  }

  function aggiorna(dt) {
    parts = parts.filter(p => {
      p.et += dt; if (p.et >= p.vita) return false;
      const k = p.et / p.vita;
      if (p.tipo === 'fuoco') { p.vx += Math.sin(p.et * 9 + p.seme) * 26 * dt; p.vy -= 10 * dt; }
      else if (p.tipo === 'brace') { p.vx += Math.sin(p.et * 4 + p.seme) * 14 * dt; }
      else if (p.tipo === 'fumo' || p.tipo === 'nebbia') { p.vx += Math.sin(p.et * 1.6 + p.seme) * 6 * dt; p.vy += Math.cos(p.et * 1.3 + p.seme) * 4 * dt - 1.2 * dt; }
      else if (p.tipo === 'bolla') { p.vx += Math.sin(p.et * 2.5 + p.seme) * 4 * dt; }
      else if (p.tipo === 'foglia') { p.vx += Math.sin(p.et * 2.2 + p.seme) * 9 * dt; p.rot += p.vr * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      return true;
    });
  }

  /* ---- Disegno ---- */
  function disegna() {
    const w = canvas.width, h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    ctx.setTransform(s, 0, 0, s, PAD * s, PAD * s);
    const E = [0, 1, 2, 3, 4].map(emettitore);
    const luce = (sp, x, y, r, a) => { r *= KS; ctx.globalAlpha = Math.min(1, a * FORZA); ctx.drawImage(sp, x - r, y - r, 2 * r, 2 * r); };
    // 1) aloni di base
    ctx.globalCompositeOperation = 'source-over';
    luce(SP.gOmbra, E[2][0], E[2][1], 38, .75 + .2 * Math.sin(t * 1.1));
    ctx.globalCompositeOperation = 'lighter';
    luce(SP.gSole, E[0][0], E[0][1], 36 + 2 * Math.sin(t * 1.3), .6 + .12 * Math.sin(t * 1.7));
    luce(SP.gAcqua, E[1][0], E[1][1], 34, .55 + .1 * Math.sin(t * 1.2 + 1));
    luce(SP.gFuoco, E[3][0], E[3][1], 33 + 2 * Math.sin(t * 7) + 1.5 * Math.sin(t * 11), .6 + .15 * Math.sin(t * 8));
    luce(SP.gNatura, E[4][0], E[4][1], 32, .5 + .1 * Math.sin(t * 1.0 + 2));
    // 2) raggi del sole che girano piano
    ctx.save(); ctx.translate(E[0][0], E[0][1]);
    for (let k = 0; k < 12; k++) { ctx.save(); ctx.rotate(t * .12 + k * Math.PI / 6); ctx.globalAlpha = (k % 2 ? .22 : .38) * (.85 + .15 * Math.sin(t * 1.5 + k)); ctx.drawImage(RAGGIO, -2.6 * KS, (-38 - (k % 2) * 4) * KS, 5.2 * KS, (38 + (k % 2) * 4) * KS); ctx.restore(); }
    ctx.restore();
    // 3) particelle
    parts.forEach(p => {
      const k = p.et / p.vita;
      switch (p.tipo) {
        case 'fumo': ctx.globalCompositeOperation = 'source-over'; luce(SP.fumo, p.x, p.y, p.dim * (.6 + k * 1.1), Math.sin(k * Math.PI) * .65); break;
        case 'nebbia': ctx.globalCompositeOperation = 'lighter'; luce(SP.nebbia, p.x, p.y, p.dim * (.7 + k), Math.sin(k * Math.PI) * .5); break;
        case 'fuoco': ctx.globalCompositeOperation = 'lighter'; luce(FUOCO[Math.min(5, Math.floor(k * 6))], p.x, p.y, p.dim * (1 - k * .55), (1 - k) * .85 + .1); break;
        case 'brace': ctx.globalCompositeOperation = 'lighter'; luce(SP.braci, p.x, p.y, p.dim, (1 - k) * (.6 + .4 * Math.sin(p.et * 18 + p.seme))); break;
        case 'bolla': ctx.globalCompositeOperation = 'lighter'; luce(SP.bolla, p.x, p.y, p.dim, Math.sin(k * Math.PI) * .9); break;
        case 'onda': ctx.globalCompositeOperation = 'lighter'; luce(SP.onda, p.x, p.y, RM + k * 17, (1 - k) * .85); break;
        case 'scintilla': ctx.globalCompositeOperation = 'lighter'; luce(SP.scintilla, p.x, p.y, p.dim * (1.4 - k * .6), Math.sin(k * Math.PI)); break;
        case 'foglia':
          ctx.globalCompositeOperation = 'source-over'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.sin(Math.min(1, k * 1.1) * Math.PI) * .95;
          ctx.scale(1, .55 + .45 * Math.abs(Math.cos(p.et * 2 + p.seme))); ctx.drawImage(FOGLIA, -p.dim, -p.dim, 2 * p.dim, 2 * p.dim); ctx.restore(); break;
      }
    });
    // 4) lucciole (sempre presenti)
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + t * (.25 + k * .03), r = 22 + 8 * Math.sin(t * .7 + k * 2);
      luce(SP.lucciola, E[4][0] + Math.cos(a) * r * KS, E[4][1] + Math.sin(a * 1.3) * r * KS, 2.6, .35 + .65 * Math.abs(Math.sin(t * 1.6 + k * 1.7)));
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function applicaRotazione() {
    const g = FERMO ? 0 : (t / GIRO) * 360;
    giro.setAttribute('transform', `rotate(${g.toFixed(3)} ${C} ${C})`);
    meds.forEach(m => m.setAttribute('transform', `rotate(${(-g).toFixed(3)})`));
  }

  function ciclo(ora) {
    if (!run) return;
    if (!vis || document.hidden) { run = false; return; }
    const dt = Math.min(.05, last ? (ora - last) / 1000 : .016); last = ora;
    t += dt; emetti(dt); aggiorna(dt); applicaRotazione(); disegna();
    requestAnimationFrame(ciclo);
  }
  function parti() { if (run || !vis || document.hidden) return; run = true; last = 0; requestAnimationFrame(ciclo); }

  function misura() {
    const r = cont.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), css = r.width * 1.5;
    canvas.width = Math.round(css * dpr); canvas.height = Math.round(css * dpr);
    s = canvas.width / (200 + 2 * PAD);
  }

  async function avvia() {
    try {
      const r = await fetch((ICONA ? 'icone/logo-base-icona.svg' : 'icone/logo-base.svg') + '?v=' + V); if (!r.ok) return;
      const holder = document.createElement('div'); holder.className = 'logo-svg'; holder.innerHTML = await r.text();
      giro = holder.querySelector('#giro'); meds = [...holder.querySelectorAll('.med')];
      if (!giro || meds.length !== 5) return;
      canvas = document.createElement('canvas'); canvas.className = 'logo-canvas'; canvas.setAttribute('aria-hidden', 'true');
      ctx = canvas.getContext('2d'); if (!ctx) return;
      cont.querySelector('img').replaceWith(holder); cont.insertBefore(canvas, holder);
      cont.classList.add('con-canvas');
      misura(); window.addEventListener('resize', misura);
      t = 30;   // si parte gia' "in moto"
      for (let i = 0; i < 90; i++) { emetti(.04); aggiorna(.04); t += .04; }
      new IntersectionObserver(e => { vis = e[0].isIntersecting; if (vis) { misura(); parti(); } }).observe(cont);
      document.addEventListener('visibilitychange', parti);
    } catch (e) { /* resta il logo disegnato */ }
  }
  avvia();
})();
