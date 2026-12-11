/* Fun layer: small toys on the home page, none of which anything depends on.

   1. Hero letters hop when the cursor touches them; clicking the name
      scatters the letters and snaps them back.
   2. Every so often, once you have scrolled past the hero, a bug escapes
      and crawls along the bottom of the screen. Squash it for the tally.
   3. Type "hire" anywhere: confetti, and a shortcut to Contact. Type
      "bug" to let one loose on purpose.
   One fixed canvas (.fx-layer) draws the escaped bug, the bursts and the
   confetti; a small toast carries the messages. Fine pointers only for
   the cursor toys; nothing runs under reduced motion. Remove this file
   and css/fun.css to roll it back. */
(function () {
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var doc = document;
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ══ Toast ════════════════════════════════════════ */
  var toastEl = null, toastT = null;
  function toast(html, ms) {
    if (!toastEl) {
      toastEl = doc.createElement('div');
      toastEl.className = 'fx-toast';
      toastEl.setAttribute('role', 'status');
      doc.body.appendChild(toastEl);
    }
    toastEl.innerHTML = html;
    toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 2600);
  }

  window.FunToast = toast;

  /* ══ FX layer ═════════════════════════════════════ */
  var cv = null, ctx = null, W = 0, H = 0, dpr = 1, raf = null, last = 0;
  var bits = [], floats = [], bug = null;
  function layer() {
    if (cv) return;
    cv = doc.createElement('canvas');
    cv.className = 'fx-layer';
    cv.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(cv);
    ctx = cv.getContext('2d');
    size();
    window.addEventListener('resize', size, { passive: true });
  }
  function size() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function kick() { layer(); if (raf === null) { last = 0; raf = requestAnimationFrame(frame); } }

  var COLORS = ['#49d6e8', '#8be7f2', '#a796ff', '#e8ecf1'];
  function burst(x, y, n, spread, opts) {
    opts = opts || {};
    for (var i = 0; i < n; i++) {
      var a = opts.down ? rand(Math.PI * 0.15, Math.PI * 0.85) : rand(0, Math.PI * 2);
      var v = rand(spread * 0.3, spread), life = rand(opts.life || 0.6, (opts.life || 0.6) * 2.2);
      bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: opts.g || 0,
        s: rand(2, opts.big ? 7 : 4), r: rand(0, 6), vr: rand(-8, 8),
        c: COLORS[(Math.random() * COLORS.length) | 0], life: life, max: life });
    }
    kick();
  }

  /* The bug sprite, shared with the strip under the hero (js/front.js). */
  var FRAMES = [
    ['...#...#...', '....#.#....', '...#####...', '#.#######.#', '.##.###.##.', '#.#######.#', '.#########.', '#..#####..#'],
    ['...#...#...', '....#.#....', '...#####...', '.#########.', '#.##.#.##.#', '.#########.', '#.#######.#', '...#####...']
  ];
  var P = 3;
  function drawBug(b, t) {
    var f = FRAMES[Math.floor(b.step) % 2];
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.a + Math.PI / 2);
    if (b.dead >= 0) { var k = Math.min(1, (t - b.dead) / 0.7); ctx.globalAlpha = 1 - k; ctx.scale(1.3, 0.25); }
    ctx.fillStyle = b.dead >= 0 ? '#a796ff' : '#49d6e8';
    for (var r = 0; r < 8; r++) for (var c = 0; c < 11; c++) if (f[r][c] === '#') ctx.fillRect(c * P - 16.5, r * P - 12, P, P);
    if (b.dead < 0) { ctx.fillStyle = '#08090b'; ctx.fillRect(4 * P - 16.5, 2 * P - 12, P, P); ctx.fillRect(6 * P - 16.5, 2 * P - 12, P, P); }
    ctx.restore();
    if (b.dead < 0) {
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(167, 150, 255, 0.95)';
      ctx.fillText('escaped: ' + b.name, b.x, b.y - 20);
    }
  }

  var mouse = { x: -999, y: -999 };
  function frame(now) {
    raf = null;
    var t = now / 1000, dt = last ? Math.min(0.05, t - last) : 0.016;
    last = t;
    ctx.clearRect(0, 0, W, H);

    if (bug) {
      if (bug.dead < 0) {
        var dx = bug.x - mouse.x, dy = bug.y - mouse.y, d = Math.sqrt(dx * dx + dy * dy), sp = bug.v;
        if (d < 110) sp *= 2.4;                  /* it saw you */
        bug.a += rand(-1.5, 1.5) * dt;
        /* Mostly along the bottom edge, heading for the far side. */
        var want = bug.dir > 0 ? 0 : Math.PI;
        bug.a += Math.atan2(Math.sin(want - bug.a), Math.cos(want - bug.a)) * dt * 2;
        bug.x += Math.cos(bug.a) * sp * dt;
        bug.y = Math.max(H - 60, Math.min(H - 16, bug.y + Math.sin(bug.a) * sp * dt));
        bug.step += dt * sp / 9;
        if (bug.x < -40 || bug.x > W + 40) bug = null;
      } else if (t - bug.dead > 0.7) bug = null;
      if (bug) drawBug(bug, t);
    }

    bits = bits.filter(function (p) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.g) { p.vx *= 0.92; p.vy *= 0.92; } else p.vx *= 0.99;
      p.r += p.vr * dt; p.life -= dt;
      if (p.life <= 0 || p.y > H + 20) return false;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6);
      ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * (p.g ? 0.6 : 1));
      ctx.restore();
      return true;
    });
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace'; ctx.textAlign = 'center';
    floats = floats.filter(function (f) {
      f.y -= 30 * dt; f.life -= dt;
      ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = '#8be7f2'; ctx.fillText(f.text, f.x, f.y);
      return f.life > 0;
    });
    ctx.globalAlpha = 1;
    if (bug || bits.length || floats.length) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, W, H);
  }

  /* ══ 1. Hero letters ══════════════════════════════
     js/motion.js has already split the name into .ch spans. */
  (function () {
    var h1 = doc.querySelector('.hero-name');
    if (!h1 || !fine) return;
    function chars() { return [].slice.call(h1.querySelectorAll('.ch, .dot')); }
    var busy = false;
    /* Hop: a squash, a jump with a stretch, a landing squash. Runs on
       transform via WAAPI so it layers over the CSS entrance cleanly. */
    function hop(el) {
      if (el._hop || busy || !h1.classList.contains('settled')) return;
      el._hop = el.animate([
        { transform: 'none' },
        { transform: 'translateY(0.04em) scale(1.12, 0.86)', offset: 0.15 },
        { transform: 'translateY(-0.32em) scale(0.92, 1.1)', offset: 0.45 },
        { transform: 'translateY(0.02em) scale(1.08, 0.92)', offset: 0.75 },
        { transform: 'none' }
      ], { duration: 520, easing: 'ease-out' });
      el._hop.onfinish = function () { el._hop = null; };
    }
    h1.addEventListener('mouseover', function (e) {
      var c = e.target.closest('.ch, .dot');
      if (c) hop(c);
    });
    /* Click: the letters fly apart and spring back into place. */
    h1.addEventListener('click', function (e) {
      if (busy || !h1.classList.contains('settled')) return;
      busy = true;
      var list = chars();
      list.forEach(function (c, i) {
        if (c._hop) { c._hop.cancel(); c._hop = null; }
        var x = rand(-1.2, 1.2), y = rand(-1.4, 0.6), r = rand(-50, 50);
        c.animate([
          { transform: 'none' },
          { transform: 'translate(' + x + 'em,' + y + 'em) rotate(' + r + 'deg) scale(0.9)', offset: 0.3 },
          { transform: 'translate(' + (x * -0.08) + 'em,' + (y * -0.08) + 'em) rotate(' + (r * -0.1) + 'deg)', offset: 0.72 },
          { transform: 'none' }
        ], { duration: 1100, delay: i * 14, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      });
      burst(e.clientX, e.clientY, 22, 260, { life: 0.5 });
      setTimeout(function () { busy = false; }, 1300);
    });
  })();

  /* ══ 2. Escaped bug ═══════════════════════════════ */
  var names = function () { return window.BugNames || ['NullPointer', 'off-by-one', 'CORS', 'flaky test']; };
  function release() {
    if (bug) return;
    layer();
    var dir = Math.random() < 0.5 ? 1 : -1;
    var list = names();
    bug = { x: dir > 0 ? -30 : W + 30, y: H - rand(22, 44), a: dir > 0 ? 0 : Math.PI, dir: dir,
            v: rand(55, 80), step: 0, dead: -1, name: list[(Math.random() * list.length) | 0] };
    kick();
  }
  if (fine) {
    doc.addEventListener('mousemove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
    /* Squash: checked in the capture phase so a hit never also clicks
       whatever link is underneath. */
    doc.addEventListener('pointerdown', function (e) {
      if (!bug || bug.dead >= 0) return;
      if (Math.hypot(e.clientX - bug.x, e.clientY - bug.y) > 30) return;
      e.preventDefault(); e.stopPropagation();
      bug.dead = performance.now() / 1000;
      burst(bug.x, bug.y, 18, 200);
      floats.push({ x: bug.x, y: bug.y - 16, text: '+1 ' + bug.name.toUpperCase() + ' FIXED', life: 1.2 });
      doc.dispatchEvent(new CustomEvent('bug:fixed'));
      toast('<b>Caught it.</b> That one escaped the bug tracker.');
      kick();
    }, true);
    /* Now and then, once the hero is out of view. */
    (function schedule() {
      setTimeout(function () {
        if (!doc.hidden && window.scrollY > window.innerHeight * 0.9) release();
        schedule();
      }, rand(22000, 40000));
    })();
  }

  /* ══ 3. Typed easter eggs ═════════════════════════ */
  var typed = '';
  doc.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    var a = doc.activeElement;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    typed = (typed + e.key.toLowerCase()).slice(-8);
    if (/hire$/.test(typed)) {
      typed = '';
      layer();
      for (var i = 0; i < 9; i++) burst(rand(0, W), -10, 18, 260, { down: true, g: 520, life: 1.6, big: true });
      toast('<b>Great choice.</b> <a href="#contact">Let’s talk →</a>', 4200);
    } else if (/bug$/.test(typed) && fine) {
      typed = '';
      release();
      toast('Uh oh, a bug got loose. <b>Squash it.</b>');
    }
  });
})();
