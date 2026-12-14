/* ==========================================================
   Design Vault — a searchable index of the Obsidian vault (data: assets/vault/vault-data.js).
   Filters: words, people (OR), year, month (timeline), resources only, topics (AND).
   The sidebar counts and the timeline follow the other filters. Every row links to the original post.
   State lives in the URL (?q=&p=&y=&m=&t=&r=&s=) so a search can be shared.
   ========================================================== */
(() => {
  const V = window.VAULT; if (!V) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const M = () => window.Mirno;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const fmt = n => n.toLocaleString('en');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const date = d => { const [y, m, dd] = d.split('-'); return `${+dd} ${MON[m - 1]} ${y}`; };
  const month = d => { const [y, m] = d.split('-'); return `${MON[m - 1]} ${y}`; };
  const PFX = 'https://www.linkedin.com/posts/';
  const HALF = 21;                                    // recency half-life, in days (same as the build notes)
  const RES = new Set(V.res);
  const RES_T = /\b(guide|checklist|template|kit|free|how to|course|book|library|resources?|playbook|cheat ?sheet|toolkit|framework|workflow|prompt|\d+\+?\s+(ways|rules|tips|principles|questions|workflows|hacks|lessons|things|tools|examples|patterns))\b/i;
  const KIND = a => a.kind === 'sample' ? `from the latest ${a.got || a.n}` : a.kind === 'partial' ? 'archive in progress' : 'full archive';

  const A = V.authors.map((a, i) => ({ ...a, i, ini: a.name.split(/\s+/).filter(w => /^\p{Lu}/u.test(w)).map(w => w[0]).slice(0, 2).join('') }));
  const BUILT = Date.parse(V.built + 'T00:00:00Z');
  const POSTS = V.posts.map(([d, t, u, g, a, l, c, s]) => {
    const age = Math.max(0, Math.round((BUILT - Date.parse(d + 'T00:00:00Z')) / 864e5)), r = Math.pow(.5, age / HALF);
    return { d, t, u: u.startsWith('http') ? u : PFX + u, g, a, l, c, s, age, r, f: s * r, y: d < '2022' ? 'early' : d.slice(0, 4), m: d < '2022' ? 'early' : d.slice(0, 7),
      res: g.some(i => RES.has(i)) || RES_T.test(t), low: fold(t + ' ' + g.map(i => V.tags[i]).join(' ') + ' ' + A[a].name) };
  });
  const st = { q: '', a: [], y: '', m: '', tags: [], res: false, s: 'new', shown: 40 };

  /* ---------- numbers in the copy ---------- */
  const span = POSTS[POSTS.length - 1].d.slice(0, 4) + '–' + POSTS[0].d.slice(0, 4);
  const put = (k, v) => $$(`[data-n="${k}"]`).forEach(e => { e.textContent = v; });
  put('posts', fmt(POSTS.length)); put('authors', A.length); put('tags', fmt(V.tags.length)); put('span', span);
  const added = [...new Set(A.map(a => a.added))].sort();
  $$('[data-version]').forEach(e => { e.textContent = 'v' + added.length; });
  const credit = $('[data-credit]');
  if (credit) credit.innerHTML = [...A].sort((x, y) => y.n - x.n).map(a => `<a href="${esc(a.profile)}" target="_blank" rel="noopener" data-cursor="Profile ↗">${esc(a.name)}</a>`).join(', ');

  const ago = n => n === 0 ? 'today' : n === 1 ? 'yesterday' : n < 60 ? n + ' days ago' : '';
  const who = (a, tag = 'span') => `<${tag} class="vt-who" data-au="${a}"><i>${esc(A[a].ini)}</i>${esc(A[a].name)}</${tag}>`;
  const reach = p => p.l < 0 ? 'no reactions in the export' : `${fmt(p.l)} likes · ${fmt(Math.max(p.c, 0))} comments`;

  /* ---------- featured: the six best by usefulness × recency, one per person, rotating every 7 s ----------
     Hover or focus pauses it; a dot jumps to that post. With reduced motion it only moves when you pick a dot. */
  const feat = $('[data-feat]');
  const ranked = [...POSTS].sort((x, y) => y.f - x.f);
  const PICK = [], seen = new Set();
  for (const p of ranked) { if (PICK.length === 6) break; if (!seen.has(p.a)) { seen.add(p.a); PICK.push(p); } }
  const tagList = (p, n = 4) => p.g.filter(i => V.counts[i] >= 15).slice(0, n).map(i => `<i data-t="${i}">${esc(V.tags[i])}</i>`).join('');
  const card = p => `
      <span class="vt-feat__lbl mono"><b>Featured</b><span class="vt-swap"><span>Useful and recent</span><span>useful ${p.s} × recent ${p.r.toFixed(2)} = ${p.f.toFixed(0)}</span></span></span>
      <span class="vt-feat__by">${who(p.a)}<time datetime="${p.d}">${date(p.d)}${ago(p.age) ? ' · ' + ago(p.age) : ''}</time></span>
      <b class="vt-feat__t">${esc(p.t)}</b>
      <span class="vt-feat__foot"><span class="vt-row-tags">${tagList(p)}</span><span class="mono">${reach(p)}</span></span>
      <em class="vt-feat__go" aria-hidden="true">↗</em>`;
  feat.innerHTML = `
    <a class="vt-feat__main" href="${PICK[0].u}" target="_blank" rel="noopener" data-cursor="LinkedIn ↗" aria-live="polite">${card(PICK[0])}</a>
    <div class="vt-feat__pager">
      <span class="vt-feat__n mono" data-fn>1 / ${PICK.length}</span>
      <span class="vt-feat__dots" role="group" aria-label="Featured posts">${PICK.map((p, i) => `<button data-fi="${i}" aria-label="Featured post ${i + 1}: ${esc(A[p.a].name)}" data-cursor="${esc(A[p.a].ini)} · ${p.f.toFixed(0)}"><i></i></button>`).join('')}</span>
    </div>
    <p class="vt-feat__h mono">Also worth reading <a href="#how" class="vt-link" data-cursor="Formula">how this is picked</a></p>
    <ol class="vt-feat__more" data-fmore></ol>`;
  const fMain = $('.vt-feat__main', feat), fDots = $$('[data-fi]', feat), fN = $('[data-fn]', feat), fMore = $('[data-fmore]', feat);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fi = 0, fTimer, fPaused = false;
  const showMore = () => {
    fMore.innerHTML = [1, 2, 3].map(k => PICK[(fi + k) % PICK.length]).map(p => `<li><a href="${p.u}" target="_blank" rel="noopener" data-cursor="LinkedIn ↗">${who(p.a)}<b>${esc(p.t)}</b><span class="vt-swap mono"><span>${ago(p.age) || date(p.d)}</span><span>${p.f.toFixed(0)}</span></span></a></li>`).join('');
  };
  const fMark = () => {
    fDots.forEach((b, i) => { b.classList.toggle('on', i === fi); b.setAttribute('aria-current', i === fi); });
    fN.textContent = `${fi + 1} / ${PICK.length}`;
    feat.style.setProperty('--fdur', still ? '0s' : '7s');
    feat.classList.remove('is-run'); void feat.offsetWidth; if (!still) feat.classList.add('is-run');   // restart the dot's progress
  };
  const showFeat = i => {
    if (i === fi) return;
    fi = (i + PICK.length) % PICK.length;
    const p = PICK[fi], put = () => { fMain.href = p.u; fMain.innerHTML = card(p); fMain.classList.remove('is-out'); };
    if (still) put(); else { fMain.classList.add('is-out'); setTimeout(put, 260); }
    showMore(); fMark(); arm();
  };
  const arm = () => { clearTimeout(fTimer); if (!still && !fPaused && !document.hidden) fTimer = setTimeout(() => showFeat(fi + 1), 7000); };
  const pause = v => { fPaused = v; feat.classList.toggle('is-paused', v); arm(); if (!v) fMark(); };
  feat.addEventListener('pointerenter', () => pause(true));
  feat.addEventListener('pointerleave', () => pause(false));
  feat.addEventListener('focusin', () => pause(true));
  feat.addEventListener('focusout', e => { if (!feat.contains(e.relatedTarget)) pause(false); });
  document.addEventListener('visibilitychange', arm);
  fDots.forEach(b => b.addEventListener('click', () => showFeat(+b.dataset.fi)));
  showMore(); fMark(); arm();

  /* ---------- elements ---------- */
  const list = $('[data-list]'), count = $('[data-count]'), active = $('[data-active]'), moreBtn = $('[data-more]'), q = $('[data-q]');
  const people = $('[data-people]'), topics = $('[data-topics]'), resBox = $('[data-res]'), resN = $('[data-res-n]'), aClear = $('[data-a-clear]');
  const side = $('[data-side]'), sideN = $('[data-side-n]'), time = $('[data-time]'), tread = $('[data-time-read]'), sortM = $('[data-sort]');
  const yearBtns = $$('[data-years] [role="tab"]');

  /* ---------- URL state ---------- */
  const fromUrl = () => {
    const u = new URLSearchParams(location.search), slug = new Map(A.map(a => [a.id, a.i])), tix = new Map(V.tags.map((t, i) => [t, i]));
    st.q = (u.get('q') || '').trim().toLowerCase(); q.value = u.get('q') || '';
    st.a = (u.get('p') || '').split(',').filter(x => slug.has(x)).map(x => slug.get(x));
    st.tags = (u.get('t') || '').split(',').filter(x => tix.has(x)).map(x => tix.get(x));
    st.y = u.get('y') || ''; st.m = u.get('m') || ''; st.res = u.get('r') === '1'; st.s = ['feat', 'use', 'react'].includes(u.get('s')) ? u.get('s') : 'new';
    resBox.checked = st.res;
  };
  const toUrl = () => {
    const u = new URLSearchParams();
    if (st.q) u.set('q', st.q); if (st.a.length) u.set('p', st.a.map(i => A[i].id).join(','));
    if (st.tags.length) u.set('t', st.tags.map(i => V.tags[i]).join(',')); if (st.y) u.set('y', st.y); if (st.m) u.set('m', st.m);
    if (st.res) u.set('r', '1'); if (st.s !== 'new') u.set('s', st.s);
    const s = u.toString().replace(/%2C/g, ',');
    try { history.replaceState(null, '', (s ? '?' + s : location.pathname) + location.hash); } catch (e) { /* file:// */ }
  };

  /* ---------- matching ---------- */
  let words = [];
  const match = (p, skip) =>
    (skip === 'a' || !st.a.length || st.a.includes(p.a)) &&
    (skip === 'y' || !st.y || p.y === st.y) &&
    (skip === 'm' || !st.m || p.m === st.m) &&
    (skip === 'r' || !st.res || p.res) &&
    (skip === 'g' || st.tags.every(t => p.g.includes(t))) &&
    words.every(w => p.low.includes(w));
  const SORT = { new: null, feat: (x, y) => y.f - x.f, use: (x, y) => y.s - x.s || (x.d < y.d ? 1 : -1), react: (x, y) => (y.l + 2 * y.c) - (x.l + 2 * x.c) };
  const mark = s => {
    let h = esc(s); if (!words.length) return h;
    const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('|') + ')', 'gi');
    return h.replace(re, '<mark>$1</mark>');
  };

  /* ---------- timeline: from 2022, everything older in one bar ---------- */
  const keys = ['early']; { let [y, m] = [2022, 1]; const [Y, Mo] = POSTS[0].d.split('-').map(Number); while (y < Y || (y === Y && m <= Mo)) { keys.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } } }
  const tot = {}; POSTS.forEach(p => { tot[p.m] = (tot[p.m] || 0) + 1; });
  const peak = Math.max(...keys.map(k => tot[k] || 0));
  const kLabel = k => k === 'early' ? 'Before 2022' : month(k + '-01');
  time.innerHTML = keys.map(k => `<button data-m="${k}" class="${k === 'early' ? 'is-early' : ''}" style="--t:${((tot[k] || 0) / peak).toFixed(3)}" aria-label="${kLabel(k)}"><i class="g"></i><i class="f"></i>${k === 'early' ? '<span>Earlier</span>' : k.endsWith('-01') ? `<span>${k.slice(0, 4)}</span>` : ''}</button>`).join('');
  let mCount = {};
  const tIdle = () => { tread.textContent = st.m ? `Filtered to ${kLabel(st.m)} · click it again to clear` : 'Posts per month · bright = your filters, dim = everything · click a bar to filter'; };
  time.addEventListener('pointerover', e => { const b = e.target.closest('[data-m]'); if (!b) return; const k = b.dataset.m, n = mCount[k] || 0, t = tot[k] || 0; tread.textContent = `${kLabel(k)} · ${fmt(n)}${n !== t ? ' of ' + fmt(t) : ''} posts`; });
  time.addEventListener('pointerleave', tIdle);
  time.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; st.m = st.m === b.dataset.m ? '' : b.dataset.m; if (st.m) st.y = ''; run(true); });

  /* ---------- events ---------- */
  const toggleTag = i => { st.tags = st.tags.includes(i) ? st.tags.filter(x => x !== i) : [...st.tags, i]; run(true); };
  const toggleA = i => { st.a = st.a.includes(i) ? st.a.filter(x => x !== i) : [...st.a, i]; run(true); };
  const go = () => { const b = $('#browse'); if (b) b.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  let syncing = false;
  yearBtns.forEach(b => b.addEventListener('click', () => { if (syncing) return; st.y = b.dataset.y; st.m = ''; run(true); }));
  let tq; q.addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(() => { st.q = q.value.trim().toLowerCase(); run(true); }, 120); });
  moreBtn.addEventListener('click', () => { st.shown += 40; run(false); });
  resBox.addEventListener('change', () => { st.res = resBox.checked; run(true); });
  aClear.addEventListener('click', () => { st.a = []; run(true); });
  people.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) toggleA(+b.dataset.a); });
  topics.addEventListener('click', e => { const b = e.target.closest('[data-tag]'); if (b) toggleTag(+b.dataset.tag); });
  $$('[data-s]', sortM).forEach(b => b.addEventListener('click', () => { st.s = b.dataset.s; run(true); }));
  // a tag or a name inside a link filters instead of opening the post
  const inner = e => {
    const t = e.target.closest('[data-t]'), a = e.target.closest('[data-au]');
    if (!t && !a) return;
    e.preventDefault();
    if (t) toggleTag(+t.dataset.t);
    else { st.a = st.a.includes(+a.dataset.au) && st.a.length === 1 ? [] : [+a.dataset.au]; run(true); }
    if (feat.contains(e.target)) go();
  };
  list.addEventListener('click', inner); feat.addEventListener('click', inner);
  active.addEventListener('click', e => {
    const b = e.target.closest('[data-clear]'); if (!b) return; const k = b.dataset.clear;
    if (k === 'all') { st.q = ''; q.value = ''; st.a = []; st.y = ''; st.m = ''; st.tags = []; st.res = false; resBox.checked = false; }
    else if (k === 'q') { st.q = ''; q.value = ''; } else if (k === 'y') st.y = ''; else if (k === 'm') st.m = ''; else if (k === 'r') { st.res = false; resBox.checked = false; }
    else if (k[0] === 'a') st.a = st.a.filter(x => x !== +k.slice(1)); else st.tags = st.tags.filter(x => x !== +k);
    run(true);
  });
  addEventListener('keydown', e => {
    if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); q.focus({ preventScroll: true }); go(); }
    if (e.key === 'Escape' && document.activeElement === q && q.value) { q.value = ''; st.q = ''; run(true); }
  });
  $$('[data-search-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); go(); setTimeout(() => q.focus({ preventScroll: true }), 300); }));
  // the bar sticks under the page bar
  const bar = $('.mi-bar'); const barH = () => document.documentElement.style.setProperty('--vt-top', (bar ? bar.offsetHeight : 0) + 'px'); barH(); addEventListener('resize', barH);
  // filters fold away on small screens
  if (matchMedia('(max-width: 900px)').matches) side.open = false;

  /* ---------- What's new: one entry per import date ---------- */
  const newA = A.filter(a => a.added === added[added.length - 1]), kept = newA.reduce((n, a) => n + a.n, 0), got = newA.reduce((n, a) => n + (a.got || a.n), 0);
  const CHANGES = {
    [added[0]]: ['Search, a timeline and topics for one archive.'],
    [added[1]]: [`Only posts that teach or share design work: ${fmt(kept)} of ${fmt(got)} imported posts. Hiring, events, sales, launches and personal news are left out.`, 'Topics for the new people come from the post text: a topic counts when it is in the title or twice in the text.',
      'Search covers people as well as titles and topics.', 'Filter by person and by resources only. Topic counts follow the other filters.', 'Sort by newest, most useful or most reactions.', 'A featured post, picked by usefulness and recency.', 'Searches are kept in the URL, so they can be shared.'],
  };
  const patches = $('[data-patches]');
  patches.innerHTML = added.map((day, v) => ({ day, v: v + 1, ps: A.filter(a => a.added === day).sort((x, y) => y.n - x.n) })).reverse().map(({ day, v, ps }) => `
    <article class="vt-patch${v === added.length ? ' is-new' : ''}">
      <header><b>v${v}</b><time datetime="${day}">${date(day)}</time><span class="mono">${ps.length === 1 ? '1 person' : ps.length + ' people'} · ${fmt(ps.reduce((n, a) => n + a.n, 0))} posts</span>${v === added.length ? '<em class="mono">latest</em>' : ''}</header>
      <ul class="vt-patch__people">${ps.map(a => `<li><button data-pa="${a.i}" data-cursor="Their posts"><span class="vt-plus mono">+</span>${who(a.i)}<span class="vt-patch__n mono">${fmt(a.n)}${a.got > a.n ? ' of ' + fmt(a.got) : ''} posts · ${month(a.first)} – ${month(a.last)}</span><span class="vt-swap mono"><span>${KIND(a)}</span><span>${a.likes != null ? 'median ' + fmt(a.likes) + ' likes' : 'show posts'} →</span></span></button></li>`).join('')}</ul>
      <ul class="vt-patch__notes mono">${(CHANGES[day] || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    </article>`).join('');
  patches.addEventListener('click', e => { const b = e.target.closest('[data-pa]'); if (!b) return; st.a = [+b.dataset.pa]; st.y = ''; st.m = ''; run(true); go(); });

  /* ---------- render ---------- */
  let lastCount = '';
  const run = reset => {
    if (reset) st.shown = 40;
    words = fold(st.q).split(/\s+/).filter(Boolean);
    const hits = POSTS.filter(p => match(p));
    if (SORT[st.s]) hits.sort(SORT[st.s]);

    list.innerHTML = hits.slice(0, st.shown).map(p => `<li><a href="${p.u}" target="_blank" rel="noopener" data-cursor="LinkedIn ↗">
      <time datetime="${p.d}">${date(p.d)}</time>${who(p.a)}
      <b>${mark(p.t)}<small class="mono">${reach(p)} · useful ${p.s}${p.res ? ' · resource' : ''}</small></b>
      <span class="vt-row-tags">${p.g.filter(i => V.counts[i] >= 15 || st.tags.includes(i)).slice(0, 4).map(i => `<i data-t="${i}" class="${st.tags.includes(i) ? 'on' : ''}">${esc(V.tags[i])}</i>`).join('')}</span><em aria-hidden="true">↗</em></a></li>`).join('')
      || '<li class="vt-empty">Nothing matches. Remove a filter above.</li>';
    const text = fmt(hits.length) + (hits.length === 1 ? ' post' : ' posts');
    if (text !== lastCount) { lastCount = text; M() ? M().scramble(count, text) : (count.textContent = text); }

    // chips
    const chips = [];
    if (st.q) chips.push(['q', '“' + st.q + '”']); st.a.forEach(a => chips.push(['a' + a, A[a].name]));
    if (st.y) chips.push(['y', st.y === 'early' ? 'before 2022' : st.y]); if (st.m) chips.push(['m', kLabel(st.m)]);
    if (st.res) chips.push(['r', 'resources']); st.tags.forEach(t => chips.push([t, '#' + V.tags[t]]));
    if (chips.length > 1) chips.push(['all', 'Clear all']);
    active.innerHTML = chips.map(([k, t]) => `<button data-clear="${k}" class="${k === 'all' ? 'is-all' : ''}" data-cursor="Remove">${esc(t)}${k === 'all' ? '' : ' ×'}</button>`).join('');
    sideN.textContent = chips.length ? (chips.length - (chips.length > 1 ? 1 : 0)) + ' on' : '';
    moreBtn.parentElement.hidden = hits.length <= st.shown;

    // people: counts under every other filter
    const pn = new Array(A.length).fill(0); POSTS.forEach(p => { if (match(p, 'a')) pn[p.a]++; });
    people.innerHTML = [...A].sort((x, y) => y.n - x.n).map(a => `<button class="vt-person${st.a.includes(a.i) ? ' on' : ''}${pn[a.i] ? '' : ' is-zero'}" data-a="${a.i}" aria-pressed="${st.a.includes(a.i)}">
      <i>${esc(a.ini)}</i><span>${esc(a.name)}<small>${KIND(a)} · since ${month(a.first)}</small></span><em class="mono">${fmt(pn[a.i])}</em></button>`).join('');
    aClear.hidden = !st.a.length;

    // resources only: count if switched on
    let rn = 0; POSTS.forEach(p => { if (p.res && match(p, 'r')) rn++; }); resN.textContent = fmt(rn);

    // topics in the current results (without the topic filter itself)
    const tn = new Map(); POSTS.forEach(p => { if (match(p, 'g')) p.g.forEach(i => tn.set(i, (tn.get(i) || 0) + 1)); });
    const tops = [...tn].filter(([i]) => !st.tags.includes(i)).sort((x, y) => y[1] - x[1]).slice(0, 24 - st.tags.length);
    const tmax = Math.max(1, ...tops.map(t => t[1]));
    topics.innerHTML = [...st.tags.map(i => [i, tn.get(i) || 0, true]), ...tops].map(([i, n, on]) => `<button class="vt-tag${on ? ' on' : ''}" data-tag="${i}" style="--w:${(n / tmax).toFixed(3)}" data-cursor="${fmt(n)} posts"><span>${esc(V.tags[i])}</span><em>${fmt(n)}</em></button>`).join('') || '<p class="vt-side__note mono">No topics.</p>';

    // timeline follows every filter except the month
    mCount = {}; POSTS.forEach(p => { if (match(p, 'm')) mCount[p.m] = (mCount[p.m] || 0) + 1; });
    $$('[data-m]', time).forEach(b => { b.style.setProperty('--h', ((mCount[b.dataset.m] || 0) / peak).toFixed(3)); b.classList.toggle('on', b.dataset.m === st.m); });
    time.classList.toggle('has-on', !!st.m); tIdle();

    // year tabs and sort menu follow the state
    const yb = yearBtns.find(b => b.dataset.y === st.y) || yearBtns[0];
    if (yb.getAttribute('aria-selected') !== 'true') {
      yearBtns.forEach(b => b.setAttribute('aria-selected', b === yb));   // before Mirno starts
      syncing = true; yb.click(); syncing = false;                         // after: moves the indicator
    }
    $$('[data-s]', sortM).forEach(b => b.setAttribute('aria-checked', b.dataset.s === st.s));
    const sv = $('.m-menu__value', sortM), sl = $(`[data-s="${st.s}"]`, sortM).textContent; if (sv.textContent !== sl) sv.textContent = sl;
    toUrl();
  };

  fromUrl();
  run(true);
})();
