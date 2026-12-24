(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* THEME (remembered) */
  try {
    const saved = localStorage.getItem('theme');
    if (saved) root.dataset.theme = saved;
    else if (matchMedia('(prefers-color-scheme: light)').matches) root.dataset.theme = 'light';
  } catch (e) {}
  $('#theme').addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  /* CLOCK (IST) */
  const clock = $('#clock');
  const tick = () => {
    clock.textContent = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hour12: false
    }) + ' IST';
  };
  tick(); setInterval(tick, 30000);
  $('#year').textContent = new Date().getFullYear();

  /* TYPED ROLE */
  const words = ['intelligent solutions', 'ML models', 'data stories', 'software that scales'];
  const el = $('#typed');
  let w = 0, c = 0, del = false;
  (function type() {
    const word = words[w];
    el.textContent = word.slice(0, c);
    if (!del && c === word.length) { del = true; return setTimeout(type, 1500); }
    if (del && c === 0) { del = false; w = (w + 1) % words.length; }
    c += del ? -1 : 1;
    setTimeout(type, del ? 35 : 75);
  })();

  /* SCROLL PROGRESS, BACKGROUND FADE */
  const bar = $('#progress');
  const cv = $('#voxel');
  const onScroll = () => {
    const h = document.documentElement;
    bar.style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100 + '%';
    const p = Math.min(h.scrollTop / innerHeight, 1);
    cv.style.opacity = (0.7 - p * 0.3).toFixed(2);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* GLASS SPOTLIGHT (cursor-follow highlight on every glass element) */
  addEventListener('pointermove', e => {
    const g = e.target.closest && e.target.closest('.glass');
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--mx', e.clientX - r.left + 'px');
    g.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });

  /* REVEAL ON SCROLL */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      io.unobserve(en.target);
    });
  }, { threshold: 0.12 });
  $$('.reveal').forEach(n => io.observe(n));

  /* ACTIVE NAV LINK */
  const links = $$('#nav a');
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  links.forEach(a => { const s = $(a.getAttribute('href')); if (s) spy.observe(s); });

  /* PROJECT ACCORDION */
  $$('.proj').forEach(p => {
    const toggle = () => {
      const open = p.classList.contains('open');
      $$('.proj.open').forEach(o => o.classList.remove('open'));
      if (!open) p.classList.add('open');
    };
    p.addEventListener('click', e => { if (!e.target.closest('a')) toggle(); });
    p.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
  });
  $('.proj')?.classList.add('open');
  $('#top-btn').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

  /* ------------------------------------------------------------------
     VOXEL BACKGROUND
     An image (or a generated gradient) is split into a grid of blocks.
     Each block takes its colour from the image and its height from the
     brightness. Blocks scatter away from the cursor and spring back,
     and the whole field tilts slightly toward the pointer.

     To use your own photo: put it in /assets and set
        const VOXEL_IMAGE = 'assets/me.jpg';
     ------------------------------------------------------------------ */
  const VOXEL_IMAGE = null;

  const ctx = cv.getContext('2d');
  let W = 0, H = 0, size = 22, cols = 0, rows = 0, cells = [];
  const mouse = { x: -9999, y: -9999 };
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  let userImg = null, running = true;

  const hex = s => {
    s = s.trim().replace('#', '');
    if (s.length === 3) s = s.split('').map(x => x + x).join('');
    const n = parseInt(s, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = a => `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`;
  const gauss = (x, y, cx, cy, s) => Math.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s)));

  function build() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    size = W < 700 ? 26 : W < 1300 ? 22 : 24;      // chunkier blocks on small screens
    cols = Math.ceil(W / size) + 1; rows = Math.ceil(H / size) + 1;

    const css = getComputedStyle(root);
    const A = hex(css.getPropertyValue('--accent')), B = hex(css.getPropertyValue('--accent2')), BG = hex(css.getPropertyValue('--bg'));

    let px = null;
    if (userImg) {
      const s = document.createElement('canvas'); s.width = cols; s.height = rows;
      const g = s.getContext('2d');
      const r = Math.max(cols / userImg.width, rows / userImg.height);
      const iw = userImg.width * r, ih = userImg.height * r;
      g.drawImage(userImg, (cols - iw) / 2, (rows - ih) / 2, iw, ih);
      px = g.getImageData(0, 0, cols, rows).data;
    }

    cells = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let col, h;
        if (px) {
          const k = (j * cols + i) * 4;
          col = [px[k], px[k + 1], px[k + 2]];
          h = (0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2]) / 255;
        } else {
          const nx = i / cols, ny = j / rows;
          h = gauss(nx, ny, .78, .30, .24) + .85 * gauss(nx, ny, .18, .78, .26) + .55 * gauss(nx, ny, .5, .52, .18);
          h = Math.min(1, h + .06 * Math.sin(nx * 22 + ny * 13));
          col = mix(B, A, Math.min(1, Math.max(0, nx * .55 + (1 - ny) * .45)));
        }
        h = Math.max(0, Math.min(1, h));
        const lit = mix(BG, col, .22 + .78 * h);
        const side = mix(BG, col, .08 + .3 * h);
        cells.push({
          x: i * size, y: j * size, h,
          top: rgb(lit), side: rgb(side),
          ox: (Math.random() - .5) * W * .8, oy: (Math.random() - .5) * H * .8,   // start scattered, fly in
          vx: 0, vy: 0
        });
      }
    }
  }

  function frame() {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    tilt.x += (tilt.tx - tilt.x) * .06; tilt.y += (tilt.ty - tilt.y) * .06;
    const R = 150, depth = size * 1.15, gap = 2, s = size - gap;

    for (let n = 0; n < cells.length; n++) {
      const c = cells[n];
      // spring back to rest
      c.vx += -c.ox * .045; c.vy += -c.oy * .045;
      // push away from cursor
      const dx = c.x + size / 2 + c.ox - mouse.x, dy = c.y + size / 2 + c.oy - mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < R * R) {
        const d = Math.sqrt(d2) || 1, f = (1 - d / R) ** 2 * 5.2;
        c.vx += (dx / d) * f; c.vy += (dy / d) * f;
      }
      c.vx *= .86; c.vy *= .86;
      c.ox += c.vx; c.oy += c.vy;

      const lift = c.h * depth;
      const bx = c.x + c.ox, by = c.y + c.oy;
      // skip blocks that are off-screen
      if (bx < -size * 2 || bx > W + size || by < -size * 2 || by > H + size) continue;
      const tx = bx + tilt.x * lift, ty = by + tilt.y * lift - lift;

      ctx.fillStyle = c.side;                 // base / shadow
      ctx.fillRect(bx, by, s, s);
      if (lift > 1) {                         // side wall of the column
        ctx.fillRect(Math.min(bx, tx), Math.min(by, ty) + s * .5, s + Math.abs(tx - bx), Math.abs(by - ty) + s * .5);
      }
      ctx.fillStyle = c.top;                  // lit top face
      ctx.fillRect(tx, ty, s, s);
    }
    requestAnimationFrame(frame);
  }

  addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    tilt.tx = (e.clientX / W - .5) * -14; tilt.ty = (e.clientY / H - .5) * -14;
  }, { passive: true });
  addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  addEventListener('resize', build);
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running && !reduce) requestAnimationFrame(frame);
  });
  new MutationObserver(build).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  const start = () => {
    build();
    if (reduce) {                    // static, settled render for reduced-motion users
      cells.forEach(c => { c.ox = c.oy = 0; });
      running = true; frame(); running = false;
    } else frame();
  };
  if (VOXEL_IMAGE) {
    const img = new Image();
    img.onload = () => { userImg = img; start(); };
    img.onerror = start;
    img.src = VOXEL_IMAGE;
  } else start();


  /* EMAIL: tap the mail icon to show the address on the page, tap again to hide it */
  const mailBtn = $('a[href^="mailto:"]'), mailBox = $('#mail-reveal');
  if (mailBtn && mailBox) {
    mailBtn.addEventListener('click', e => {
      e.preventDefault();
      const open = mailBox.classList.toggle('open');
      mailBtn.setAttribute('aria-expanded', open);
      mailBtn.classList.toggle('on', open);
    });
  }

  /* ============ MASCOT ============ */
  const EYES = {"idle":[{"c":[203.6,303.5],"p":"232.2,286.2 230.5,284.2 223.2,282.2 214.5,281.2 204.5,281.5 191.5,284.5 189.2,284.5 187.2,283.8 182.8,284.2 177.0,287.0 173.8,290.5 170.2,298.0 170.2,302.8 173.0,310.0 176.8,315.8 180.5,318.5 185.8,321.0 201.8,323.8 211.2,323.5 221.5,321.2 231.8,317.2 234.5,314.2 237.0,309.8 237.0,305.2 235.8,301.5 234.0,291.8","r":21.9,"pr":9.8,"hl":[10.0,-8.9,2.9],"col":{"inner":[46,13,7],"mid":[54,19,9],"outer":[34,13,8],"low":[90,34,14]}},{"c":[342.0,302.4],"p":"312.8,283.5 311.8,285.8 309.0,297.5 309.2,307.5 312.5,314.0 315.0,317.0 316.5,318.0 320.5,319.0 325.8,321.2 335.8,323.5 343.5,323.8 351.0,322.0 355.0,321.8 360.2,320.2 365.5,317.5 369.5,314.0 373.0,307.8 374.8,303.2 375.0,295.2 371.5,287.2 369.5,284.5 367.5,282.8 360.5,281.0 354.0,281.2 344.5,279.5 330.5,279.0 317.0,280.5 314.5,281.5","r":22.3,"pr":8.3,"hl":[8.9,-9.4,3.5],"col":{"inner":[48,14,6],"mid":[59,19,8],"outer":[52,17,9],"low":[107,42,14]}}],"wave":[{"c":[204.5,301.6],"p":"234.0,283.2 232.0,281.0 229.2,280.0 216.5,279.0 200.8,279.5 192.5,280.8 187.0,280.5 183.8,281.2 180.8,282.5 177.5,285.2 172.5,293.0 172.0,294.5 172.2,303.0 177.5,313.2 180.2,315.8 185.0,318.2 193.2,320.8 197.5,321.0 203.8,322.2 211.5,322.0 221.5,320.0 230.8,316.5 236.8,308.8 237.0,297.2 235.2,287.0","r":22.2,"pr":8.6,"hl":[9.3,-8.5,3.0],"col":{"inner":[43,13,7],"mid":[51,17,8],"outer":[42,15,8],"low":[89,35,13]}},{"c":[339.9,301.5],"p":"309.0,292.0 307.8,297.0 307.8,303.0 309.0,308.0 310.8,311.5 312.5,314.0 318.2,319.0 321.8,320.8 326.8,322.0 334.2,321.8 337.8,320.8 342.8,318.0 344.2,318.2 347.5,320.5 349.8,321.0 353.0,320.8 356.8,319.5 363.5,316.0 366.0,313.8 369.5,307.5 372.0,300.5 371.8,294.8 369.2,288.5 366.5,283.5 364.0,281.5 356.2,279.2 350.0,279.5 347.5,280.5 344.0,283.0 342.8,282.8 340.8,280.8 337.2,279.2 324.5,279.0 321.2,279.5 316.8,282.0 312.5,286.0","r":23.3,"pr":9.9,"hl":[9.2,-10.9,3.6],"col":{"inner":[70,23,8],"mid":[69,23,9],"outer":[46,18,10],"low":[94,35,14]}}],"attitude":[{"c":[206.0,310.1],"p":"174.0,300.8 174.0,305.8 175.0,308.8 178.5,315.2 181.2,317.8 188.5,321.5 192.2,322.8 206.8,325.0 213.2,324.8 217.5,324.0 229.8,320.0 234.5,316.2 238.0,309.5 238.0,305.5 236.5,302.8 233.8,300.2 230.8,298.5 227.0,294.2 225.2,293.5 220.8,293.5 216.8,294.8 204.5,293.2 193.5,293.2 188.0,294.5 182.0,294.5 177.0,296.8","r":22.0,"pr":10.4,"hl":[10.0,-9.0,3.0],"col":{"inner":[42,14,6],"mid":[73,28,10],"outer":[64,25,10],"low":[75,29,10]}},{"c":[341.0,309.2],"p":"374.0,299.5 372.5,296.8 370.5,294.8 368.2,293.5 352.0,293.5 347.2,291.5 341.8,291.5 337.0,293.5 314.8,293.5 311.8,294.5 308.2,297.5 308.0,306.2 311.8,313.8 315.5,318.0 327.8,323.0 334.0,324.5 340.2,325.0 343.0,324.2 349.5,324.0 354.2,323.0 362.8,319.8 366.0,317.8 368.8,314.8 371.0,310.5 373.8,303.2","r":23.2,"pr":9.3,"hl":[10.0,-9.0,3.0],"col":{"inner":[53,15,7],"mid":[93,34,11],"outer":[89,37,17],"low":[98,39,15]}}]};
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const buddy = $('#buddy'), bubble = $('#bubble'), fig = $('#buddyFig');
  const rgbs = a => `rgb(${a.join(',')})`;
  const eyeObjs = []; // every eye of every pose

  Object.entries(EYES).forEach(([pose, list]) => {
    const svg = $(`.pose[data-pose="${pose}"] .eyes`, buddy);
    list.forEach((E, i) => {
      const id = `ey-${pose}-${i}`;
      const defs = mk('defs', {});
      const cp = mk('clipPath', { id }); cp.appendChild(mk('polygon', { points: E.p }));
      const rg = mk('radialGradient', { id: id + 'g', cx: '50%', cy: '58%', r: '55%', fx: '50%', fy: '72%' });
      [[0, E.col.low], [.5, E.col.mid], [1, E.col.outer]].forEach(([o, c]) =>
        rg.appendChild(mk('stop', { offset: o, 'stop-color': rgbs(c) })));
      const lg = mk('linearGradient', { id: id + 'l', x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.appendChild(mk('stop', { offset: 0, 'stop-color': '#1a0a05', 'stop-opacity': .55 }));
      lg.appendChild(mk('stop', { offset: 1, 'stop-color': '#1a0a05', 'stop-opacity': 0 }));
      defs.append(cp, rg, lg); svg.appendChild(defs);
      const g = mk('g', { 'clip-path': `url(#${id})` });
      const mv = mk('g', {});
      mv.appendChild(mk('circle', { cx: E.c[0], cy: E.c[1], r: E.r, fill: `url(#${id}g)` }));
      mv.appendChild(mk('circle', { cx: E.c[0], cy: E.c[1], r: E.r, fill: 'none', stroke: rgbs(E.col.inner), 'stroke-width': 1.6, opacity: .7 }));
      mv.appendChild(mk('circle', { cx: E.c[0], cy: E.c[1], r: E.pr, fill: '#140604' }));
      mv.appendChild(mk('circle', { cx: E.c[0] + E.hl[0], cy: E.c[1] + E.hl[1], r: E.hl[2], fill: '#fff', opacity: .95 }));
      const ys = E.p.split(' ').map(p => +p.split(',')[1]), xs = E.p.split(' ').map(p => +p.split(',')[0]);
      const top = Math.min(...ys), left = Math.min(...xs), w = Math.max(...xs) - left;
      g.append(mv, mk('rect', { x: left, y: top, width: w, height: 17, fill: `url(#${id}l)` }));
      svg.appendChild(g);
      eyeObjs.push({ pose, svg, mv, c: E.c, x: 0, y: 0, tx: 0, ty: 0 });
    });
  });

  /* pointer -> iris target (iris stays inside the eye opening; travel is capped) */
  let px = null, py = null;
  const aim = () => {
    for (const e of eyeObjs) {
      if (px === null) { e.tx = e.ty = 0; continue; }
      const r = e.svg.getBoundingClientRect();
      if (!r.width) continue;
      const k = r.width / 544;
      const dx = px - (r.left + e.c[0] * k), dy = py - (r.top + e.c[1] * k);
      const d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 180);
      const nx = dx / d * m, ny = dy / d * m;
      e.tx = nx * 12; e.ty = ny < 0 ? ny * 6 : ny * 3;
    }
  };
  const look = (x, y) => { px = x; py = y; aim(); loop(); };
  addEventListener('pointermove', e => look(e.clientX, e.clientY), { passive: true });
  addEventListener('pointerdown', e => look(e.clientX, e.clientY), { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { px = py = null; aim(); loop(); });
  addEventListener('scroll', () => { if (px !== null) aim(); }, { passive: true });

  let raf = 0;
  const loop = () => { if (!raf) raf = requestAnimationFrame(step); };
  const step = () => {
    raf = 0; let moving = false;
    for (const e of eyeObjs) {
      if (reduce) { e.x = e.tx; e.y = e.ty; } else { e.x += (e.tx - e.x) * .22; e.y += (e.ty - e.y) * .22; }
      if (Math.abs(e.tx - e.x) > .05 || Math.abs(e.ty - e.y) > .05) moving = true; else { e.x = e.tx; e.y = e.ty; }
      e.mv.setAttribute('transform', `translate(${e.x.toFixed(2)} ${e.y.toFixed(2)})`);
    }
    if (px !== null && !reduce) {          // gentle head tilt toward the pointer
      const r = buddy.getBoundingClientRect();
      const t = Math.max(-1, Math.min(1, (px - (r.left + r.width / 2)) / 600));
      fig.style.setProperty('--tilt', (t * 2.2).toFixed(2) + 'deg');
    } else fig.style.setProperty('--tilt', '0deg');
    if (moving) loop();
  };
  aim(); loop();

  /* pose state machine: wave (click) > attitude (scrolling) > idle */
  const poses = $$('.pose', buddy);
  const say = { wave: 'Hey there! 👋', attitude: "I don't care. 😎" };
  let waveUntil = 0, scrollUntil = 0, cur = 'idle', poseTimer = 0, scrolled = false;
  const setPose = p => {
    if (p === cur) return; cur = p;
    poses.forEach(el => el.classList.toggle('on', el.dataset.pose === p));
    bubble.textContent = say[p] || '';
    bubble.classList.toggle('show', !!say[p]);
    buddy.dataset.pose = p;
  };
  const refresh = () => {
    const now = performance.now();
    setPose(now < waveUntil ? 'wave' : now < scrollUntil ? 'attitude' : 'idle');
    clearTimeout(poseTimer);
    const next = Math.max(waveUntil, scrollUntil) - now;
    if (next > 0) poseTimer = setTimeout(refresh, next + 20);
  };
  buddy.dataset.pose = 'idle';
  const wave = () => { waveUntil = performance.now() + 1800; refresh(); };
  buddy.addEventListener('click', wave);
  buddy.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wave(); } });
  let lastY = scrollY;
  addEventListener('scroll', () => {
    if (Math.abs(scrollY - lastY) < 3) return; lastY = scrollY;
    if (!scrolled && scrollY < 40) return; scrolled = true;
    scrollUntil = performance.now() + 900; refresh();
  }, { passive: true });

  /* tuck the mascot away on small screens while the mini game is on screen */
  const playEl = $('#play');
  new IntersectionObserver(([en]) => {
    buddy.classList.toggle('away', en.isIntersecting && innerWidth <= 900);
  }, { threshold: .2 }).observe(playEl);

  /* ============ DRAGON MINI GAME (plays itself) ============ */
  {
  const cvs = $('#dragon'), gx = cvs.getContext('2d');
  const W = 300, H = 96, GROUND = 84, S = 2;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  cvs.width = W * dpr; cvs.height = H * dpr; gx.scale(dpr, dpr);
  const DRAG = [[
    '......########..', '......##e#######', '......##########', '......##########', '......#####.....', '......#####.....',
    '.#..w.######....', '.##.ww#######...', '.##########..#..', '..#########.....', '...#######......', '....#####.......', '....##..##......', '....##...##.....'
  ], [
    '......########..', '......##e#######', '......##########', '......##########', '......#####.....', '......#####.....',
    '.#..w.######....', '.##.ww#######...', '.##########..#..', '..#########.....', '...#######......', '....#####.......', '....##..##......', '.....##..##.....'
  ]];
  const CACTI = [{ w: 10, h: 20 }, { w: 20, h: 20 }, { w: 12, h: 28 }];
  const DX = 36, DW = 32, DH = 28;
  const JT = .55, JH = 46, G = 8 * JH / (JT * JT), V0 = 4 * JH / JT;
  let col, score, best = 0, hits = 0, speed, dist, y, vy, air, obs, nextGap, t, frame;
  let running = false, last = 0, rafG = 0;
  const readColors = () => {
    const cs = getComputedStyle(root), g = n => cs.getPropertyValue(n).trim();
    col = { bg: g('--bg'), fg: g('--fg'), muted: g('--muted'), a: g('--accent'), b: g('--accent2') };
  };
  const reset = () => { score = 0; speed = 110; dist = 0; y = 0; vy = 0; air = false; obs = []; nextGap = 120; t = 0; frame = 0; };
  const spawn = () => {
    const c = CACTI[Math.random() * CACTI.length | 0];
    obs.push({ x: W + 10, w: c.w, h: c.h });
    nextGap = speed * JT + 80 + Math.random() * 120;   // always enough room to land and jump again
  };
  const drawSprite = (rows, x, yy) => {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) {
      const ch = r[i]; if (ch === '.') continue;
      gx.fillStyle = ch === 'e' ? col.bg : ch === 'w' ? col.b : col.a;
      gx.fillRect(x + i * S, yy + j * S, S, S);
    } });
  };
  const draw = () => {
    gx.clearRect(0, 0, W, H);
    gx.fillStyle = col.muted; gx.globalAlpha = .55; gx.fillRect(0, GROUND, W, 1.5);
    for (let i = 0; i < 18; i++) { const dxp = ((i * 47 - dist * .9) % 300 + 300) % 300; gx.fillRect(dxp, GROUND + 5 + (i % 3) * 3, 2 + i % 3, 1); }
    gx.globalAlpha = 1;
    gx.fillStyle = col.b;                                           // cacti
    for (const o of obs) {
      gx.fillRect(o.x + o.w / 2 - 2, GROUND - o.h, 4, o.h);
      if (o.w > 10) { gx.fillRect(o.x, GROUND - o.h * .7, o.w, 3); gx.fillRect(o.x, GROUND - o.h * .7 - 5, 3, 5); gx.fillRect(o.x + o.w - 3, GROUND - o.h * .7 - 5, 3, 5); }
      else { gx.fillRect(o.x, GROUND - o.h * .6, 3, 3); gx.fillRect(o.x + o.w - 3, GROUND - o.h * .5 - 4, 3, 7); }
    }
    drawSprite(DRAG[air ? 0 : frame], DX, GROUND - DH - y);
  };
  const tickG = ts => {
    rafG = 0; if (!running) return;
    const dt = Math.min((ts - last) / 1000, .05); last = ts;
    t += dt; speed = Math.min(170, 110 + score * .35); dist += speed * dt; score += dt * 10;
    frame = (t * 8 | 0) % 2;
    // spawn
    const lastO = obs[obs.length - 1];
    if (!lastO || lastO.x < W - nextGap + 10) spawn();
    obs.forEach(o => o.x -= speed * dt);
    obs = obs.filter(o => o.x + o.w > -10);
    // autopilot: launch so the apex of the jump is over the middle of the obstacle
    const nx = obs.find(o => o.x + o.w > DX + 4);
    if (!air && nx && (nx.x + nx.w / 2) - (DX + DW / 2) <= speed * JT / 2) { air = true; vy = V0; }
    if (air) { vy -= G * dt; y += vy * dt; if (y <= 0) { y = 0; vy = 0; air = false; } }
    // collision (should never happen; if it does the obstacle is cleared and counted)
    const hx0 = DX + 6, hx1 = DX + DW - 4, top = GROUND - DH - y + 4, bot = GROUND - y;
    for (const o of obs) if (hx1 > o.x && hx0 < o.x + o.w && bot > GROUND - o.h && top < GROUND) { hits++; o.x = -50; }
    cvs.dataset.score = Math.floor(score); cvs.dataset.hits = hits;
    draw();
    rafG = requestAnimationFrame(tickG);
  };
  const startG = () => { if (running || reduce) return; running = true; last = performance.now(); rafG = requestAnimationFrame(tickG); };
  const stopG = () => { running = false; cancelAnimationFrame(rafG); rafG = 0; };
  readColors(); reset(); draw(); cvs.dataset.hits = 0; cvs.dataset.score = 0;
  let gameVisible = false;
  const gate = () => (gameVisible && !document.hidden) ? startG() : stopG();
  new IntersectionObserver(([en]) => { gameVisible = en.isIntersecting; gate(); }, { threshold: .1 }).observe(cvs);
  document.addEventListener('visibilitychange', gate);
  new MutationObserver(() => { readColors(); draw(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  }
})();
