/* ==========================================================
   Mirno UI v0.1 — behaviour. No dependencies, no build step.
   window.Mirno: swap(), toast(), fuse(), snap(), reach(), ascii(), scramble(), init()
   ========================================================== */
(() => {
  'use strict';
  const M = window.Mirno = { version: '0.1.0', particles: 1200 };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ICON = d => `<svg class="m-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const dur = node => (parseFloat(getComputedStyle(node || document.documentElement).getPropertyValue('--m-dur')) || .62) * 1000;

  /* ---------- filters: metaballs (blur, then alpha x 20 - 9) and fuse (the same + a 1px outline) ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  function filters() {
    if (document.getElementById('m-meta')) return;
    const goo = (id, sd) => `<filter id="${id}" x="-100%" y="-100%" width="300%" height="300%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${sd}" result="b"/><feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"/></filter>`;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'm-filters'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = goo('m-meta', 6) + goo('m-meta-sm', 3.5) +
      `<filter id="m-fuse" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b"/><feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="g"/><feMorphology in="g" operator="erode" radius="1" result="e"/><feComposite in="g" in2="e" operator="out" result="o"/><feColorMatrix in="o" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .13 0" result="l"/><feMerge><feMergeNode in="g"/><feMergeNode in="l"/></feMerge></filter>`;
    document.body.prepend(svg);
  }
  /* change how far shapes reach for each other (blur radius of the main metaball filter) */
  M.reach = sd => { const b = document.querySelector('#m-meta feGaussianBlur'); if (b) b.setAttribute('stdDeviation', sd); };

  /* ---------- dust: redraw a node as particles and let them flow to its next form ---------- */
  function raster(node, pad) {
    const r = node.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil((r.width + pad * 2) * d));
    c.height = Math.max(1, Math.ceil((r.height + pad * 2) * d));
    const x = c.getContext('2d', { willReadFrequently: true });
    const cs = getComputedStyle(node);
    x.scale(d, d); x.translate(pad, pad);
    x.fillStyle = x.strokeStyle = '#fff';
    const svg = node.matches('svg') ? node : null;
    if (svg) {
      const vb = svg.viewBox.baseVal, s = r.width / (vb.width || 24);
      x.scale(s, s);
      x.lineWidth = parseFloat(cs.strokeWidth) || 1.6; x.lineCap = x.lineJoin = 'round';
      $$('path', svg).forEach(p => x.stroke(new Path2D(p.getAttribute('d'))));
    } else if (node.textContent.trim()) {
      let t = node.textContent;
      if (cs.textTransform === 'uppercase') t = t.toUpperCase();
      x.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ('letterSpacing' in x && cs.letterSpacing !== 'normal') x.letterSpacing = cs.letterSpacing;
      const rg = document.createRange(); rg.selectNodeContents(node);
      const tr = rg.getBoundingClientRect();
      const m = x.measureText(t);
      const asc = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * .9, desc = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * .25;
      x.textBaseline = 'alphabetic';
      x.fillText(t, tr.left - r.left, tr.top - r.top + (tr.height - (asc + desc)) / 2 + asc);
    }
    const st = Math.max(1, Math.round(1.3 * d));
    const data = x.getImageData(0, 0, c.width, c.height).data;
    const pts = [];
    for (let py = 0; py < c.height; py += st) for (let px = 0; px < c.width; px += st) {
      if (data[(py * c.width + px) * 4 + 3] > 120) pts.push([px / d - pad, py / d - pad]);
    }
    return { pts, r, color: cs.color, size: st / d };
  }
  const thin = (pts, n) => { if (pts.length <= n) return pts; const out = [], k = pts.length / n; for (let i = 0; i < n; i++) out.push(pts[Math.floor(i * k)]); return out; };

  M.swap = (node, mutate, o = {}) => {
    if (reduce || !node || !node.isConnected) { mutate(); return Promise.resolve(); }
    if (node._mEnd) node._mEnd();
    const pad = o.pad == null ? 30 : o.pad;
    const a = raster(node, pad);
    mutate();
    const b = raster(node, pad);
    const dx = a.r.left - b.r.left, dy = a.r.top - b.r.top;
    const minX = Math.min(0, dx), minY = Math.min(0, dy);
    const w = Math.max(b.r.width, dx + a.r.width) - minX + pad * 2, h = Math.max(b.r.height, dy + a.r.height) - minY + pad * 2;
    const d = Math.min(devicePixelRatio || 1, 2);
    const cv = el('canvas', 'm-dust');
    cv.width = Math.ceil(w * d); cv.height = Math.ceil(h * d);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const host = node.matches('svg') ? node.parentElement : node;
    host.append(cv);
    const cr = cv.getBoundingClientRect();
    cv.style.transform = `translate(${b.r.left + minX - pad - cr.left}px, ${b.r.top + minY - pad - cr.top}px)`;
    const prevVis = node.style.visibility;
    node.style.visibility = 'hidden';
    const ox = pad - minX, oy = pad - minY;

    const cap = Math.max(60, o.particles || M.particles);
    const byX = (p, q) => (p[0] + p[1] * .15) - (q[0] + q[1] * .15);
    const A = thin(a.pts, cap).sort(byX), B = thin(b.pts, cap).sort(byX);
    const n = Math.max(A.length, B.length);
    const span = Math.max(a.r.width, b.r.width, 1);
    const ps = new Float32Array(n * 8);
    const s1 = Math.random() * 9, s2 = Math.random() * 9;
    for (let i = 0; i < n; i++) {
      let p = A.length ? A[Math.floor(i * A.length / n)] : null, q = B.length ? B[Math.floor(i * B.length / n)] : null;
      const drift = [26 + Math.random() * 46, -(10 + Math.random() * 34)];
      if (!q) q = [p[0] + drift[0] - dx, p[1] + drift[1] - dy];
      if (!p) p = [q[0] - drift[0] - dx, q[1] - drift[1] * -.6 - dy];
      const ax = p[0] + dx, ay = p[1] + dy;
      const ang = Math.sin(ax * .045 + s1) * 1.8 + Math.cos(ay * .08 + s2) * 1.8 - .9;
      const amp = 8 + Math.random() * 18;
      ps.set([ax, ay, q[0], q[1], clamp(ax / span) * .34 + Math.random() * .16, Math.cos(ang) * amp, Math.sin(ang) * amp - 4, Math.random()], i * 8);
    }
    const fadeOut = !B.length, fadeIn = !A.length;
    const ctx = cv.getContext('2d');
    ctx.scale(d, d);
    const size = Math.max(a.size, b.size) * (o.grain || 1);
    const total = (o.dur || dur(node) * 1.5);
    const t0 = performance.now();
    let raf = 0, done;
    const finish = () => { cancelAnimationFrame(raf); cv.remove(); node.style.visibility = prevVis; node._mEnd = null; done(); };
    node._mEnd = finish;
    const frame = now => {
      const t = clamp((now - t0) / total);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = b.color;
      for (let i = 0; i < n; i++) {
        const k = i * 8;
        let e = clamp((t - ps[k + 4]) / .5);
        e = e < .5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2;
        const bow = Math.sin(Math.PI * e);
        const px = ps[k] + (ps[k + 2] - ps[k]) * e + ps[k + 5] * bow + ox;
        const py = ps[k + 1] + (ps[k + 3] - ps[k + 1]) * e + ps[k + 6] * bow + oy;
        if (fadeOut || fadeIn) ctx.globalAlpha = fadeOut ? 1 - e : e;
        const sz = size * (1 + bow * ps[k + 7] * .6);
        ctx.fillRect(px, py, sz, sz);
      }
      if (t < 1) raf = requestAnimationFrame(frame); else finish();
    };
    return new Promise(res => { done = res; raf = requestAnimationFrame(frame); });
  };

  /* ---------- ascii: a figure shaded with characters, lit from where the pointer is ---------- */
  const RAMP = ' .:-=+*#%@';
  M.ascii = (pre, o = {}) => {
    const kind = o.kind || pre.dataset.mAscii || 'sphere';
    let cols = 0, rows = 0, cw = 6.6, ch = 13, vis = false, last = 0, raf = 0, lx = -.55, ly = -.6, tx = lx, ty = ly;
    const measure = () => {
      const probe = el('span'); probe.textContent = 'MMMMMMMMMM'; probe.style.cssText = 'position:absolute;visibility:hidden';
      pre.textContent = ''; pre.append(probe);
      cw = probe.getBoundingClientRect().width / 10 || cw; ch = parseFloat(getComputedStyle(pre).lineHeight) || ch;
      probe.remove();
      cols = Math.max(8, Math.floor(pre.clientWidth / cw)); rows = Math.max(4, Math.floor(pre.clientHeight / ch));
    };
    const draw = t => {
      lx += (tx - lx) * .12; ly += (ty - ly) * .12;
      const ll = Math.hypot(lx, ly, .75), Lx = lx / ll, Ly = ly / ll, Lz = .75 / ll;
      const asp = (cols * cw) / (rows * ch), sx = Math.max(asp, 1), sy = Math.max(1 / asp, 1); /* the short side spans -1..1 */
      let out = '';
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const u = ((x + .5) / cols * 2 - 1) * sx, v = ((y + .5) / rows * 2 - 1) * sy;
          if (kind === 'wave') {
            const n = Math.sin(u * 3 + t * .5) + Math.sin(v * 4 - t * .35) + Math.sin((u + v) * 2.4 + t * .25);
            const d = Math.hypot(u - lx * sx, v - ly * sy);
            out += RAMP[Math.floor(clamp(n / 6 + .42 + Math.max(0, .5 - d) * .7) * 9.99)];
            continue;
          }
          const R = .9, r2 = (u * u + v * v) / (R * R);
          if (r2 > 1) { out += ' '; continue; }
          const z = Math.sqrt(1 - r2), nx = u / R, ny = v / R;
          const lon = Math.atan2(nx, z) + t * .3, lat = Math.asin(ny);
          const wire = Math.abs(Math.sin(lon * 4)) < .13 || Math.abs(Math.sin(lat * 5)) < .11;
          const lum = clamp((nx * Lx + ny * Ly + z * Lz) * .8 + .2);
          out += wire ? RAMP[Math.min(9, Math.floor(lum * 5) + 5)] : RAMP[Math.floor(lum * 4.99)];
        }
        out += '\n';
      }
      pre.textContent = out;
    };
    const loop = now => {
      raf = vis ? requestAnimationFrame(loop) : 0;
      if (now - last < 70) return; /* about 14 frames a second: calm, and cheap */
      last = now; draw(now / 1000);
    };
    measure(); draw(0);
    if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); draw(performance.now() / 1000); }).observe(pre);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); draw(0); });
    if (reduce) return;
    pre.addEventListener('pointermove', e => { const r = pre.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1; });
    pre.addEventListener('pointerleave', () => { tx = -.55; ty = -.6; });
    new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop); }).observe(pre);
  };

  /* ---------- scramble: text resolves left to right out of block characters ---------- */
  const NOISE = '░▒▓#%*+=-:.';
  M.scramble = (node, text, o = {}) => {
    if (node._mScr) cancelAnimationFrame(node._mScr);
    if (reduce) { node.textContent = text; return Promise.resolve(); }
    const from = node.textContent, n = Math.max(from.length, text.length), total = o.dur || dur(node) * 1.9, t0 = performance.now();
    let last = 0;
    return new Promise(res => {
      const frame = now => {
        const p = clamp((now - t0) / total);
        if (now - last > 45 || p === 1) {
          last = now; let s = '';
          for (let i = 0; i < n; i++) {
            const q = (p - i / n * .6) / .4;
            if (q >= 1) s += text[i] || '';
            else if (q <= 0) s += from[i] || '';
            else s += (text[i] === ' ' && from[i] === ' ') ? ' ' : NOISE[(Math.random() * NOISE.length) | 0];
          }
          node.textContent = s;
        }
        if (p < 1) node._mScr = requestAnimationFrame(frame); else { node._mScr = 0; res(); }
      };
      node._mScr = requestAnimationFrame(frame);
    });
  };
  /* a text meter: [######......] 50% */
  M.meter = (node, p, width = 16) => { const n = Math.round(clamp(p) * width); node.textContent = '[' + '#'.repeat(n) + '.'.repeat(width - n) + '] ' + String(Math.round(clamp(p) * 100)).padStart(3) + '%'; };

  /* ---------- fuse: mirror cells into one filtered layer so they can melt together ---------- */
  M.fuse = (root, sel = '.m-cell', hover = true) => {
    const bg = el('span', 'm-fuse__bg');
    bg.setAttribute('aria-hidden', 'true');
    root.prepend(bg);
    let cells = [], until = 0, raf = 0;
    const collect = () => { bg.innerHTML = ''; cells = $$(sel, root); cells.forEach(c => { c._blob = el('i'); bg.append(c._blob); }); };
    const sync = () => {
      const o = bg.getBoundingClientRect();
      const rs = cells.map(c => c.getBoundingClientRect());
      rs.forEach((r, i) => {
        const s = cells[i]._blob.style;
        s.transform = `translate(${r.left - o.left}px, ${r.top - o.top}px)`;
        s.width = r.width + 'px'; s.height = r.height + 'px';
        s.opacity = r.height < 1 ? 0 : 1;
      });
    };
    const kick = (ms = 1600) => {
      until = performance.now() + ms;
      if (!raf) raf = requestAnimationFrame(function f() { sync(); raf = performance.now() < until ? requestAnimationFrame(f) : 0; });
    };
    collect(); kick();
    if ('ResizeObserver' in window) new ResizeObserver(() => kick(400)).observe(root);
    ['click', 'transitionrun', 'input'].forEach(t => root.addEventListener(t, () => kick()));
    if (hover) {
      root.addEventListener('pointerover', e => { const c = e.target.closest(sel); cells.forEach(x => x._blob.classList.toggle('is-hot', x === c)); });
      root.addEventListener('pointerleave', () => cells.forEach(x => x._blob.classList.remove('is-hot')));
    }
    return { kick, collect, cells: () => cells };
  };

  /* ---------- snap: panes that dock to each other like metaballs, and pull apart again ----------
     Drag a pane by its grip to move it alone (it detaches). Drag it by its body to move its whole group.
     Within `threshold` px of another pane it is pulled in to `gap` px, close enough for the shapes to join. */
  M.snap = (stage, o = {}) => {
    const sel = '.m-pane', T = o.threshold || +stage.dataset.mSnap || 18, GAP = o.gap == null ? 4 : o.gap;
    const panes = $$(sel, stage), pos = new Map();
    const f = M.fuse(stage, sel, false);
    let z = 1;
    const place = p => { const q = pos.get(p); p.style.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px)`; };
    const box = (p, q = pos.get(p)) => ({ l: q.x, t: q.y, r: q.x + p.offsetWidth, b: q.y + p.offsetHeight });
    const ov = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1);
    const docked = (a, b) =>
      (ov(a.t, a.b, b.t, b.b) > 6 && (Math.abs(a.l - b.r - GAP) < 1.5 || Math.abs(b.l - a.r - GAP) < 1.5)) ||
      (ov(a.l, a.r, b.l, b.r) > 6 && (Math.abs(a.t - b.b - GAP) < 1.5 || Math.abs(b.t - a.b - GAP) < 1.5));
    const groups = () => {
      const left = new Set(panes), out = [];
      while (left.size) {
        const g = [left.values().next().value]; left.delete(g[0]);
        for (let i = 0; i < g.length; i++) [...left].forEach(q => { if (docked(box(g[i]), box(q))) { g.push(q); left.delete(q); } });
        out.push(g);
      }
      return out;
    };
    const mark = () => {
      const gs = groups();
      gs.forEach(g => g.forEach(p => p.classList.toggle('is-docked', g.length > 1)));
      stage.dispatchEvent(new CustomEvent('m-snap', { detail: { groups: gs, box } }));
      f.kick(500);
    };
    const parse = (v, room) => v && String(v).endsWith('%') ? parseFloat(v) / 100 * room : (parseFloat(v) || 0);
    const set = (p, x, y) => { pos.set(p, { x, y }); place(p); };
    const hit = (a, b) => ov(a.l, a.r, b.l, b.r) > -GAP + .5 && ov(a.t, a.b, b.t, b.b) > -GAP + .5;
    /* Find an offset near (dx, dy) where none of the boxes `b0` touches any pane in `others`:
       each collision is resolved by the shortest push out to exactly `gap` px, like auto layout. */
    const free = (b0, others, dx, dy) => {
      const W = stage.clientWidth, H = stage.clientHeight, obs = others.map(q => box(q));
      for (let n = 0; n < 8; n++) {
        let clean = true;
        for (const s of b0) {
          const a = { l: s.l + dx, t: s.t + dy, r: s.r + dx, b: s.b + dy };
          for (const b of obs) {
            if (!hit(a, b)) continue;
            clean = false;
            const px = [b.l - GAP - a.r, b.r + GAP - a.l].sort((u, v) => Math.abs(u) - Math.abs(v))[0];
            const py = [b.t - GAP - a.b, b.b + GAP - a.t].sort((u, v) => Math.abs(u) - Math.abs(v))[0];
            if (Math.abs(px) <= Math.abs(py)) dx += px; else dy += py;
            a.l = s.l + dx; a.r = s.r + dx; a.t = s.t + dy; a.b = s.b + dy;
          }
        }
        if (clean) {
          const inside = b0.every(s => s.l + dx >= -.5 && s.t + dy >= -.5 && s.r + dx <= W + .5 && s.b + dy <= H + .5);
          return inside ? [dx, dy] : null;
        }
      }
      return null;
    };
    const pop = list => list.forEach(p => { p.classList.remove('is-popped'); void p.offsetWidth; p.classList.add('is-popped'); });
    /* starting positions may collide on a narrow stage: later panes are pushed below earlier ones */
    const settle = () => panes.forEach((p, i) => {
      for (let n = 0; n < 12; n++) {
        const a = box(p), b = panes.slice(0, i).map(q => box(q)).find(q => hit(a, q));
        if (!b) break;
        set(p, a.l, b.b + GAP);
      }
      const a = box(p);
      if (a.b > stage.clientHeight) stage.style.minHeight = Math.ceil(a.b + 24) + 'px';
    });
    const reset = () => { panes.forEach(p => set(p, parse(p.dataset.x, stage.clientWidth - p.offsetWidth), parse(p.dataset.y, stage.clientHeight - p.offsetHeight))); settle(); mark(); };
    reset();

    stage.addEventListener('pointerdown', e => {
      const p = e.target.closest(sel); if (!p || e.button) return;
      const grip = e.target.closest('.m-pane__grip');
      if (!grip && e.target.closest('button, a, input, select, textarea, label')) return;
      const moving = grip ? [p] : groups().find(g => g.includes(p));
      const others = panes.filter(x => !moving.includes(x));
      const start = moving.map(m => ({ ...pos.get(m) })), sx = e.clientX, sy = e.clientY;
      const b0 = moving.map((m, i) => box(m, start[i]));
      const minL = Math.min(...b0.map(b => b.l)), minT = Math.min(...b0.map(b => b.t)), maxR = Math.max(...b0.map(b => b.r)), maxB = Math.max(...b0.map(b => b.b));
      try { p.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers cannot be captured */ }
      moving.forEach(m => { m.classList.add('is-held'); m.style.zIndex = ++z; });
      let good = [0, 0], was = moving.some(m => others.some(q => docked(box(m), box(q))));
      const move = ev => {
        let dx = clamp(ev.clientX - sx, -minL, stage.clientWidth - maxR), dy = clamp(ev.clientY - sy, -minT, stage.clientHeight - maxB);
        let bx = null, by = null, ax = null, ay = null;
        const best = (cur, c) => Math.abs(c) < T && (cur === null || Math.abs(c) < Math.abs(cur)) ? c : cur;
        b0.forEach(s => {
          const a = { l: s.l + dx, t: s.t + dy, r: s.r + dx, b: s.b + dy };
          others.forEach(q => {
            const b = box(q);
            if (ov(a.t, a.b, b.t, b.b) > -T) { bx = best(bx, b.r + GAP - a.l); bx = best(bx, b.l - GAP - a.r); ay = best(ay, b.t - a.t); ay = best(ay, b.b - a.b); }
            if (ov(a.l, a.r, b.l, b.r) > -T) { by = best(by, b.b + GAP - a.t); by = best(by, b.t - GAP - a.b); ax = best(ax, b.l - a.l); ax = best(ax, b.r - a.r); }
          });
        });
        /* dock on one axis, then line the edges up on the other */
        if (bx !== null && by !== null) { if (Math.abs(bx) <= Math.abs(by)) by = null; else bx = null; }
        let sdx = dx, sdy = dy;
        if (bx !== null) { sdx += bx; if (ay !== null) sdy += ay; }
        else if (by !== null) { sdy += by; if (ax !== null) sdx += ax; }
        /* panes never overlap: try the snapped spot, then the raw one, each pushed out of whatever it hits */
        const fit = free(b0, others, sdx, sdy) || free(b0, others, dx, dy);
        if (fit) good = fit;
        moving.forEach((m, i) => set(m, start[i].x + good[0], start[i].y + good[1]));
        /* a small bounce the moment it docks */
        const now = moving.some(m => others.some(q => docked(box(m), box(q))));
        if (now && !was) pop([...moving, ...others.filter(q => moving.some(m => docked(box(m), box(q))))]);
        was = now;
        f.kick(700);
      };
      const up = () => {
        p.removeEventListener('pointermove', move); p.removeEventListener('pointerup', up); p.removeEventListener('pointercancel', up);
        moving.forEach(m => m.classList.remove('is-held'));
        mark();
      };
      p.addEventListener('pointermove', move); p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
    });
    /* keyboard: arrows move the focused pane by 12 px */
    stage.addEventListener('keydown', e => {
      const p = e.target.closest('.m-pane__grip') && e.target.closest(sel);
      const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
      if (!p || !d) return;
      e.preventDefault();
      const q = pos.get(p), fit = free([box(p)], panes.filter(x => x !== p), d[0], d[1]);
      if (fit) set(p, q.x + fit[0], q.y + fit[1]);
      mark();
    });
    if ('ResizeObserver' in window) {
      let w = stage.clientWidth;
      new ResizeObserver(() => { if (Math.abs(stage.clientWidth - w) > 2) { w = stage.clientWidth; reset(); } }).observe(stage);
    }
    return { panes, set, mark, reset, groups, box };
  };

  /* ---------- components ---------- */
  const once = (node, key) => { if (node['_m' + key]) return false; node['_m' + key] = 1; return true; };

  function button(b) {
    if (!once(b, 'btn')) return;
    b.prepend(el('span', 'm-btn__meta', '<i></i><i></i>'));
    const alt = b.dataset.mSwap, label = b.querySelector('.m-btn__label');
    if (!alt || !label) return;
    const first = label.textContent;
    let timer;
    b.addEventListener('click', () => {
      clearTimeout(timer);
      const to = label.textContent === first ? alt : first;
      const w0 = b.offsetWidth;
      M.swap(label, () => { label.textContent = to; });
      const w1 = b.offsetWidth;
      if (!reduce && w0 !== w1) b.animate({ width: [w0 + 'px', w1 + 'px'] }, { duration: dur(b), easing: 'cubic-bezier(.3,.7,.1,1)' });
      if (to !== first) timer = setTimeout(() => b.isConnected && label.textContent !== first && b.click(), 2600);
    });
  }

  function iconbtn(b) {
    if (!once(b, 'ico')) return;
    const svg = b.querySelector('svg'), path = svg && svg.querySelector('path');
    if (!path) return;
    const d0 = path.getAttribute('d'), d1 = b.dataset.mMorph;
    let timer;
    const set = d => M.swap(svg, () => { path.setAttribute('d', d); b.classList.toggle('is-done', d === d1); });
    b.addEventListener('click', () => {
      clearTimeout(timer);
      if (path.getAttribute('d') === d1) return set(d0);
      set(d1); timer = setTimeout(() => set(d0), 2200);
    });
  }

  function slider(s) {
    if (!once(s, 'sl')) return;
    const input = s.querySelector('input');
    s.append(el('span', 'm-slider__track'), el('span', 'm-slider__meta', '<i></i><i></i><i></i>'));
    const val = el('span', 'm-slider__val'); s.append(val);
    const upd = () => {
      const min = +input.min || 0, max = input.max === '' ? 100 : +input.max;
      s.style.setProperty('--p', (input.value - min) / (max - min || 1));
      val.textContent = input.value;
    };
    input.addEventListener('input', upd); upd();
  }

  function field(f) {
    if (!once(f, 'fd')) return;
    const input = f.querySelector('input'), hint = f.querySelector('.m-field__hint');
    if (!hint) return;
    const base = hint.textContent;
    input.addEventListener('change', () => {
      const ok = input.value && input.checkValidity();
      const to = !input.value ? base : ok ? (hint.dataset.mValid || base) : (hint.dataset.mInvalid || base);
      f.classList.toggle('is-valid', !!ok); f.classList.toggle('is-invalid', !!input.value && !ok);
      if (to !== hint.textContent) M.swap(hint, () => { hint.textContent = to; });
    });
  }

  function tabs(t) {
    if (!once(t, 'tb')) return;
    const list = t.querySelector('.m-tabs__list'), panel = t.querySelector('.m-tabs__panel');
    const btns = $$('[role="tab"]', list);
    list.prepend(el('span', 'm-tabs__meta', '<i></i><i></i>'));
    const place = () => {
      const on = btns.find(b => b.getAttribute('aria-selected') === 'true') || btns[0];
      list.style.setProperty('--x', on.offsetLeft + 'px'); list.style.setProperty('--w', on.offsetWidth + 'px');
    };
    const pick = b => {
      btns.forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; });
      place();
      if (panel && b.dataset.mText && panel.textContent !== b.dataset.mText) M.swap(panel, () => { panel.textContent = b.dataset.mText; });
    };
    btns.forEach((b, i) => {
      b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1;
      b.addEventListener('click', () => pick(b));
      b.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        const nx = btns[(i + d + btns.length) % btns.length]; nx.focus(); pick(nx);
      });
    });
    place();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    addEventListener('resize', place);
  }

  function menu(m) {
    if (!once(m, 'mn')) return;
    const trg = m.querySelector('.m-menu__trigger'), list = m.querySelector('.m-menu__list'), value = m.querySelector('.m-menu__value');
    m.prepend(el('span', 'm-menu__meta', '<i></i><i></i>'));
    const items = $$('button', list);
    items.forEach((b, i) => b.style.setProperty('--i', i));
    const open = v => {
      if (v) { m.style.setProperty('--lw', list.offsetWidth + 'px'); m.style.setProperty('--lh', list.offsetHeight + 'px'); }
      m.classList.toggle('is-open', v); trg.setAttribute('aria-expanded', v);
    };
    trg.addEventListener('click', () => open(!m.classList.contains('is-open')));
    items.forEach(b => b.addEventListener('click', () => {
      items.forEach(x => x.setAttribute('aria-checked', x === b));
      open(false); trg.focus();
      if (value && value.textContent !== b.textContent) M.swap(value, () => { value.textContent = b.textContent; });
    }));
    document.addEventListener('pointerdown', e => { if (!m.contains(e.target)) open(false); });
    m.addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); trg.focus(); } });
  }

  function tip(t) {
    if (!once(t, 'tp')) return;
    const text = el('span', 'm-tip__text'); text.textContent = t.dataset.mTip; text.setAttribute('role', 'tooltip');
    t.prepend(el('span', 'm-tip__meta', '<i></i><i></i>')); t.append(text);
    const size = () => t.style.setProperty('--tw', (text.offsetWidth + 30) + 'px');
    size(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
  }

  function dial(d) {
    if (!once(d, 'dl')) return;
    const main = d.querySelector('.m-dial__main'), items = $$('.m-dial__item', d);
    const goo = el('span', 'm-dial__meta', '<i></i>' + items.map((_, i) => `<i style="--i:${i + 1}"></i>`).join(''));
    d.prepend(goo);
    items.forEach((b, i) => { b.style.setProperty('--i', i + 1); b.tabIndex = -1; });
    const open = v => { d.classList.toggle('is-open', v); main.setAttribute('aria-expanded', v); items.forEach(b => { b.tabIndex = v ? 0 : -1; }); };
    main.addEventListener('click', () => open(!d.classList.contains('is-open')));
    items.forEach(b => b.addEventListener('click', () => open(false)));
    d.addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); main.focus(); } });
  }

  function acc(a) {
    if (!once(a, 'ac')) return;
    const f = M.fuse(a, '.m-acc__head, .m-acc__body', false);
    $$('.m-acc__item', a).forEach(item => {
      const head = item.querySelector('.m-acc__head');
      head.addEventListener('click', () => {
        const v = !item.classList.contains('is-open');
        if (a.dataset.mAcc !== 'multi') $$('.m-acc__item.is-open', a).forEach(x => { x.classList.remove('is-open'); x.querySelector('.m-acc__head').setAttribute('aria-expanded', false); });
        item.classList.toggle('is-open', v); head.setAttribute('aria-expanded', v);
        f.kick(dur(a) * 2.4);
      });
    });
  }

  function tilt(t) {
    if (!once(t, 'tl')) return;
    if (!t.querySelector('.m-tilt__ghost')) t.prepend(el('i', 'm-tilt__ghost'));
    if (reduce) return;
    const glass = t.querySelector('.m-glass') || t;
    let tx = 0, ty = 0, rx = 0, ry = 0, over = false, vis = false, raf = 0;
    const max = parseFloat(t.dataset.mTilt) || 9;
    const loop = now => {
      const ix = over ? tx : Math.sin(now / 2600) * .35, iy = over ? ty : Math.cos(now / 3400) * .3;
      rx += (-iy * max - rx) * .06; ry += (ix * max - ry) * .06;
      t.style.setProperty('--rx', rx.toFixed(2) + 'deg'); t.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      raf = vis ? requestAnimationFrame(loop) : 0;
    };
    t.addEventListener('pointermove', e => {
      const r = t.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1; over = true;
      glass.style.setProperty('--mx', ((tx + 1) * 50) + '%'); glass.style.setProperty('--my', ((ty + 1) * 50) + '%');
    });
    t.addEventListener('pointerleave', () => { over = false; });
    new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop); }).observe(t);
  }

  function cycle(c) {
    if (!once(c, 'cy')) return;
    const words = c.dataset.mCycle.split('|'); let i = Math.max(0, words.indexOf(c.textContent.trim())), vis = false;
    new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(c);
    if (!reduce) setInterval(() => { if (!vis || document.hidden) return; i = (i + 1) % words.length; M.swap(c, () => { c.textContent = words[i]; }); }, +c.dataset.mEvery || 3200);
  }

  /* ---------- dialog ---------- */
  let lastFocus = null;
  M.open = dlg => {
    if (typeof dlg === 'string') dlg = document.querySelector(dlg);
    if (!dlg || dlg.classList.contains('is-open')) return;
    const sheet = dlg.querySelector('.m-dialog__sheet');
    if (dlg.parentElement !== document.body) document.body.append(dlg); /* out of any stacking context */
    if (!dlg.querySelector('.m-dialog__ghost')) { sheet.before(el('i', 'm-dialog__ghost'), el('i', 'm-dialog__ghost')); }
    lastFocus = document.activeElement;
    clearTimeout(dlg._mT);
    dlg.hidden = false;
    dlg.style.setProperty('--h', sheet.offsetHeight + 'px');
    void dlg.offsetWidth;
    dlg.classList.add('is-open');
    const f = sheet.querySelector('[autofocus], button, [href], input'); if (f) f.focus({ preventScroll: true });
  };
  M.close = dlg => {
    if (typeof dlg === 'string') dlg = document.querySelector(dlg);
    if (!dlg || !dlg.classList.contains('is-open')) return;
    dlg.classList.remove('is-open');
    dlg._mT = setTimeout(() => { dlg.hidden = true; }, reduce ? 0 : dur(dlg) * 1.6);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-m-open]'); if (o) return M.open(o.dataset.mOpen);
    const c = e.target.closest('[data-m-close]'); if (c) return M.close(c.closest('.m-dialog'));
    if (e.target.classList && e.target.classList.contains('m-dialog')) M.close(e.target);
    const t = e.target.closest('[data-m-toast]');
    if (t) { const msgs = t.dataset.mToast.split('|'); t._mN = ((t._mN || 0) % msgs.length) + 1; M.toast(msgs[t._mN - 1], { host: t.dataset.mHost }); }
  });
  document.addEventListener('keydown', e => {
    const dlg = document.querySelector('.m-dialog.is-open'); if (!dlg) return;
    if (e.key === 'Escape') return M.close(dlg);
    if (e.key !== 'Tab') return;
    const f = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', dlg).filter(x => !x.disabled);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- toast ---------- */
  M.toast = (text, o = {}) => {
    let host = o.host ? (typeof o.host === 'string' ? document.querySelector(o.host) : o.host) : document.querySelector('.m-toasts:not(.m-toasts--inline)');
    if (!host) { host = el('div', 'm-toasts'); document.body.append(host); }
    if (!host._mList) { host._mList = []; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); host.prepend(el('span', 'm-toasts__meta')); }
    const list = host._mList, goo = host.querySelector('.m-toasts__meta');
    const item = el('div', 'm-toast is-new'), label = el('span'), x = el('button', '', ICON('M6 6l12 12M18 6L6 18'));
    label.textContent = text; x.setAttribute('aria-label', 'Dismiss');
    item.append(label, x); host.append(item);
    const blob = el('i', 'is-new'); blob.style.width = item.offsetWidth + 'px'; goo.append(blob);
    const t = { item, blob };
    const layout = () => list.forEach((q, i) => { const y = (list.length - 1 - i) * 56; q.item.style.setProperty('--y', y); q.blob.style.setProperty('--y', y); });
    const kill = () => {
      if (t.dead) return; t.dead = 1; clearTimeout(t.timer);
      item.classList.add('is-out');
      M.swap(label, () => { label.textContent = ''; }, { dur: dur(host) * 1.3 }).then(() => item.remove());
      blob.classList.add('is-out');
      setTimeout(() => { blob.remove(); }, dur(host) * 1.3);
      list.splice(list.indexOf(t), 1); layout();
    };
    t.kill = kill;
    list.push(t);
    while (list.length > (o.max || 3)) list[0].kill();
    x.addEventListener('click', kill);
    void item.offsetWidth;
    item.classList.remove('is-new'); blob.classList.remove('is-new');
    layout();
    t.timer = setTimeout(kill, o.life || 5200);
    return t;
  };

  /* ---------- init ---------- */
  M.init = (root = document) => {
    filters();
    $$('.m-btn', root).forEach(button);
    $$('.m-iconbtn[data-m-morph]', root).forEach(iconbtn);
    $$('.m-slider', root).forEach(slider);
    $$('.m-field', root).forEach(field);
    $$('.m-tabs', root).forEach(tabs);
    $$('.m-menu', root).forEach(menu);
    $$('.m-tip[data-m-tip]', root).forEach(tip);
    $$('.m-dial', root).forEach(dial);
    $$('.m-acc', root).forEach(acc);
    $$('[data-m-tilt]', root).forEach(tilt);
    $$('[data-m-cycle]', root).forEach(cycle);
    $$('[data-m-snap]', root).forEach(s => { if (once(s, 'sn')) s._mSnap = M.snap(s); });
    $$('[data-m-ascii]', root).forEach(a => { if (once(a, 'as')) M.ascii(a); });
    $$('[data-m-scramble]', root).forEach(s => {
      if (!once(s, 'sc')) return;
      const words = s.dataset.mScramble.split('|'); let i = Math.max(0, words.indexOf(s.textContent)), vis = false;
      const next = () => { i = (i + 1) % words.length; M.scramble(s, words[i]); };
      s.addEventListener('pointerenter', next); s.addEventListener('click', next);
      if (s.dataset.mEvery && !reduce) {
        new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(s);
        setInterval(() => { if (vis && !document.hidden && !s.matches(':hover')) next(); }, +s.dataset.mEvery);
      }
    });
    $$('[data-m-flip]', root).forEach(f => {
      if (!once(f, 'fl')) return;
      const b = f.querySelector('b') || f, vals = f.dataset.mFlip.split('|'); let i = 0;
      f.addEventListener('click', () => { i = (i + 1) % vals.length; M.swap(b, () => { b.textContent = vals[i]; }); });
    });
    $$('[data-m-fuse]', root).forEach(f => { if (once(f, 'fz')) f._mFuseApi = M.fuse(f, '.m-cell', f.dataset.mFuse !== 'still'); });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => M.init()); else M.init();
})();
