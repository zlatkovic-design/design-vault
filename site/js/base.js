/* ==========================================================
   Okvir sajta — zajednički pokreti (vidi CLAUDE.md)
   ========================================================== */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const lerp = (a, b, t) => a + (b - a) * t;
  window.FX = { reduce, fine, lerp };

  /* ---------- split naslovi na reči ---------- */
  document.querySelectorAll('[data-split]').forEach(el => {
    let i = 0;
    const walk = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span');
            w.className = 'sw';
            const inner = document.createElement('span');
            inner.textContent = part;
            inner.style.setProperty('--i', i++);
            w.append(inner);
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    };
    walk(el);
  });

  /* ---------- reveal pri skrolu ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -2% 0px', threshold: 0.01 });
  document.querySelectorAll('[data-reveal], [data-split]').forEach(el => {
    if (reduce) el.classList.add('in'); else io.observe(el);
  });

  /* ---------- sat u gornjoj traci ---------- */
  const clock = document.querySelector('[data-clock]');
  if (clock) {
    const tick = () => {
      const d = new Date();
      clock.textContent = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) + ' CET';
    };
    tick(); setInterval(tick, 1000);
  }

  /* ---------- kursor ---------- */
  if (fine) {
    const c = document.createElement('div');
    c.className = 'cursor';
    c.innerHTML = '<div class="ring"></div><div class="dot"></div><div class="txt"></div>';
    document.body.append(c);
    document.body.classList.add('has-cursor');
    const txt = c.querySelector('.txt');
    let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
    addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; }, { passive: true });
    addEventListener('pointerdown', () => c.classList.add('is-down'));
    addEventListener('pointerup', () => c.classList.remove('is-down'));
    const loop = () => {
      cx = lerp(cx, x, reduce ? 1 : .22); cy = lerp(cy, y, reduce ? 1 : .22);
      c.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    };
    loop();
    document.addEventListener('pointerover', e => {
      const t = e.target.closest('a, button, [data-cursor], input, [contenteditable]');
      c.classList.toggle('is-hover', !!t);
      const label = t && t.getAttribute('data-cursor');
      c.classList.toggle('has-label', !!label);
      if (label) txt.textContent = label;
    });
  }

  /* ---------- magnetni elementi ---------- */
  if (fine && !reduce) {
    document.querySelectorAll('[data-magnetic]').forEach(el => {
      const s = parseFloat(el.dataset.magnetic) || .3;
      el.style.transition = 'transform .6s var(--ease)';
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  /* ---------- prelaz između stranica ---------- */
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.innerHTML = Array.from({ length: 6 }, (_, i) => `<i style="--i:${i}"></i>`).join('');
  document.body.append(veil);
  requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('out')));
  addEventListener('pageshow', e => { if (e.persisted) { veil.classList.remove('cover'); veil.classList.add('out'); } });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || reduce) return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    veil.classList.remove('out');
    veil.classList.add('cover');
    setTimeout(() => { location.href = href; }, 700);
  });

  /* ---------- glatko skrolovanje do sidra ---------- */
  document.querySelectorAll('a[href^="#"]:not([data-open]):not([data-close])').forEach(a => {
    a.addEventListener('click', e => {
      const href = a.getAttribute('href');
      e.preventDefault();
      if (href === '#') { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); return; }
      const t = document.querySelector(href);
      if (t) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    });
  });
})();
