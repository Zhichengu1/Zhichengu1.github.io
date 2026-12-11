/* Front page layer: the hero's bug hunt, the cursor light on the open
   readout cards, decoding nav labels and the footer's time-on-page counter. Remove this file and css/front.css to
   roll the layer back. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ══ 1. Bug hunt ═════════════════════════════════
     Pixel bugs, each labelled with a familiar failure, crawl along the
     strip under the hero. They scurry away from the cursor; a click
     squashes one (a burst, "+1 fixed", the counter ticks) and a new bug
     wanders in from an edge. Purely for fun; nothing depends on it. */
  (function () {
    var box = document.querySelector('.bugs');
    if (!box) return;
    var cv = box.querySelector('.bugs-cv');
    var ctx = cv.getContext('2d');
    var countEl = document.getElementById('bugs-fixed');
    var msgEl = document.getElementById('bugs-msg');
    var NAMES = ['NullPointer', 'off-by-one', 'CORS', 'race condition', 'undefined', '404', 'memory leak',
                 'flaky test', 'typo', 'timezone', 'merge conflict', 'infinite loop', 'stale cache', 'N+1 query'];
    var MILESTONES = { 3: 'Hot streak', 5: 'Sprint cleared', 10: 'Code review: approved', 20: 'Zero-bug release', 40: 'You should apply here' };
    /* Two leg frames; the head is the top row, so the sprite faces up and
       is rotated to its heading when drawn. */
    var FRAMES = [
      ['...#...#...', '....#.#....', '...#####...', '#.#######.#', '.##.###.##.', '#.#######.#', '.#########.', '#..#####..#'],
      ['...#...#...', '....#.#....', '...#####...', '.#########.', '#.##.#.##.#', '.#########.', '#.#######.#', '...#####...']
    ];
    var P = 3, SW = 11 * P, SH = 8 * P;
    var W = 0, H = 0, dpr = 1, raf = null, onScreen = true, last = 0;
    var bugs = [], bits = [], floats = [], misses = [], fixed = 0, nameIdx = Math.floor(Math.random() * NAMES.length);
    var mouse = { x: -999, y: -999, in: false };

    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function target() { return W < 560 ? 3 : W < 900 ? 4 : 5; }
    function rand(a, b) { return a + Math.random() * (b - a); }

    function spawn(inside) {
      var fromLeft = Math.random() < 0.5;
      bugs.push({
        x: inside ? rand(40, W - 40) : (fromLeft ? -20 : W + 20),
        y: rand(26, H - 18),
        a: inside ? rand(0, Math.PI * 2) : (fromLeft ? 0 : Math.PI) + rand(-0.4, 0.4),
        v: rand(22, 40), turn: 0, step: Math.random(), pause: 0,
        name: NAMES[nameIdx++ % NAMES.length], dead: -1
      });
    }

    function update(dt, t) {
      bugs.forEach(function (b) {
        if (b.dead >= 0) return;
        /* Wander: a slowly changing turn rate, the odd stop to "think". */
        if (b.pause > 0) { b.pause -= dt; return; }
        if (Math.random() < dt * 0.25) b.pause = rand(0.4, 1.2);
        b.turn += rand(-3, 3) * dt; b.turn *= 0.96;
        var speed = b.v;
        var dx = b.x - mouse.x, dy = b.y - mouse.y, d = Math.sqrt(dx * dx + dy * dy);
        if (mouse.in && d < 90) {
          /* Run from the cursor: steer away and hurry. */
          var away = Math.atan2(dy, dx), diff = Math.atan2(Math.sin(away - b.a), Math.cos(away - b.a));
          b.a += diff * Math.min(1, dt * 7); speed *= 2.6; b.pause = 0;
        } else b.a += b.turn * dt;
        /* Personal space: steer away from a bug that is too close, so the
           labels don't pile up. */
        bugs.forEach(function (o) {
          if (o === b || o.dead >= 0) return;
          var ox = b.x - o.x, oy = b.y - o.y;
          if (ox * ox + oy * oy < 70 * 70) {
            var aw = Math.atan2(oy, ox);
            b.a += Math.atan2(Math.sin(aw - b.a), Math.cos(aw - b.a)) * Math.min(1, dt * 3);
          }
        });
        b.a = Math.atan2(Math.sin(b.a), Math.cos(b.a));
        /* Keep to the strip: turn back from the top and bottom, and from
           the sides once fully inside. */
        if (b.y < 22) b.a += (Math.PI / 2 - b.a) * dt * 3;
        if (b.y > H - 14) b.a += (-Math.PI / 2 - b.a) * dt * 3;
        var inside = b.x > 30 && b.x < W - 30;
        if (inside) b.seen = true;
        if (b.seen && b.x < 24) b.a = Math.atan2(Math.sin(b.a), Math.abs(Math.cos(b.a)));
        if (b.seen && b.x > W - 24) b.a = Math.atan2(Math.sin(b.a), -Math.abs(Math.cos(b.a)));
        b.x += Math.cos(b.a) * speed * dt; b.y += Math.sin(b.a) * speed * dt;
        b.y = Math.max(18, Math.min(H - 10, b.y));
        b.step += dt * speed / 9;
      });
      bugs = bugs.filter(function (b) { return b.dead < 0 || t - b.dead < 0.7; });
      bits = bits.filter(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; return p.life > 0; });
      floats = floats.filter(function (f) { f.y -= 26 * dt; f.life -= dt; return f.life > 0; });
      misses = misses.filter(function (m) { m.life -= dt; return m.life > 0; });
      var alive = bugs.filter(function (b) { return b.dead < 0; }).length;
      if (alive < target() && Math.random() < dt * 0.9) spawn(false);
    }

    /* Each sprite is rendered once per frame-of-legs and colour (glow
       included) and then stamped, instead of ~60 blurred squares a bug
       every frame. Cached at device resolution. */
    var cache = {};
    function stamp(fi, dead) {
      var key = fi + (dead ? 'd' : 'a') + dpr;
      if (cache[key]) return cache[key];
      var pad = 6, c = document.createElement('canvas'), x = c.getContext('2d'), f = FRAMES[fi];
      c.width = Math.ceil((SW + pad * 2) * dpr); c.height = Math.ceil((SH + pad * 2) * dpr);
      x.scale(dpr, dpr);
      x.fillStyle = dead ? '#a796ff' : '#49d6e8';
      if (!dead) { x.shadowColor = 'rgba(73, 214, 232, 0.6)'; x.shadowBlur = 3; }
      for (var r = 0; r < 8; r++) for (var k = 0; k < 11; k++) if (f[r][k] === '#') x.fillRect(pad + k * P, pad + r * P, P, P);
      if (!dead) { x.shadowBlur = 0; x.fillStyle = '#08090b'; x.fillRect(pad + 4 * P, pad + 2 * P, P, P); x.fillRect(pad + 6 * P, pad + 2 * P, P, P); }
      return (cache[key] = { cv: c, w: SW + pad * 2, h: SH + pad * 2 });
    }
    function sprite(b, t) {
      var dead = b.dead >= 0, s = stamp(Math.floor(b.step) % 2, dead);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a + Math.PI / 2);
      if (dead) { var k = Math.min(1, (t - b.dead) / 0.7); ctx.globalAlpha = 1 - k; ctx.scale(1.3, 0.25); }
      ctx.drawImage(s.cv, -s.w / 2, -s.h / 2, s.w, s.h);
      ctx.restore();
      if (!dead) {
        ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(152, 162, 176, 0.85)';
        ctx.fillText(b.name, b.x, b.y - 18);
      }
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      /* Floor: a dotted baseline, like a chart's axis. */
      ctx.fillStyle = 'rgba(232, 236, 241, 0.08)';
      for (var x = 0; x < W; x += 8) ctx.fillRect(x, H - 2, 3, 1);
      bugs.forEach(function (b) { sprite(b, t); });
      bits.forEach(function (p) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.c; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      });
      ctx.globalAlpha = 1;
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace'; ctx.textAlign = 'center';
      floats.forEach(function (f) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        ctx.fillStyle = '#8be7f2'; ctx.fillText(f.text, f.x, f.y);
      });
      misses.forEach(function (m) {
        ctx.globalAlpha = m.life / 0.35; ctx.strokeStyle = 'rgba(152, 162, 176, 0.8)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(m.x - 4, m.y - 4); ctx.lineTo(m.x + 4, m.y + 4); ctx.moveTo(m.x + 4, m.y - 4); ctx.lineTo(m.x - 4, m.y + 4); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = null;
      var t = now / 1000, dt = last ? Math.min(0.05, t - last) : 0.016;
      last = t;
      if (!reduce) update(dt, t);
      draw(t);
      if (!reduce && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    function start() { if (raf === null) raf = requestAnimationFrame(frame); }

    function squash(b, t) {
      b.dead = t;
      for (var i = 0; i < 14; i++) {
        var ang = Math.random() * Math.PI * 2, sp = rand(60, 180), life = rand(0.35, 0.7);
        bits.push({ x: b.x, y: b.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, s: rand(2, 4), life: life, max: life,
                    c: Math.random() < 0.3 ? '#a796ff' : '#49d6e8' });
      }
      floats.push({ x: b.x, y: b.y - 12, text: '+1 ' + b.name.toUpperCase() + ' FIXED', life: 1.1 });
      count();
    }
    /* One tally for the strip and for bugs squashed elsewhere on the page
       (js/fun.js sends bug:fixed). */
    function count() {
      fixed++;
      if (countEl) { countEl.textContent = fixed; countEl.classList.remove('bump'); void countEl.offsetWidth; countEl.classList.add('bump'); }
      if (msgEl && MILESTONES[fixed]) { msgEl.textContent = MILESTONES[fixed]; box.classList.add('streak'); setTimeout(function () { box.classList.remove('streak'); }, 1600); }
    }
    document.addEventListener('bug:fixed', count);
    window.BugNames = NAMES;

    size();
    for (var i = 0; i < target(); i++) spawn(true);
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); start(); }, 120); }, { passive: true });
    document.addEventListener('visibilitychange', start);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; if (onScreen) start(); }).observe(box);
    }
    if (reduce) return;

    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    cv.addEventListener('pointermove', function (e) { var p = pos(e); mouse.x = p.x; mouse.y = p.y; mouse.in = e.pointerType === 'mouse'; });
    cv.addEventListener('pointerleave', function () { mouse.in = false; mouse.x = mouse.y = -999; });
    cv.addEventListener('pointerdown', function (e) {
      var p = pos(e), t = performance.now() / 1000, best = null, bd = 30;
      bugs.forEach(function (b) {
        if (b.dead >= 0) return;
        var d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < bd) { bd = d; best = b; }
      });
      if (best) squash(best, t); else misses.push({ x: p.x, y: p.y, life: 0.35 });
      start();
    });
  })();

  /* ══ 2. Cursor light on open cards ════════════════
     The About and Contact readouts: a light follows the
     pointer and lights the hairline edge nearest to it. */
  if (fine && !reduce) {
    document.querySelectorAll('a.ct, div.ct').forEach(function (el) {
      el.classList.add('lit');
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--lx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--ly', (e.clientY - r.top) + 'px');
      });
    });
  }

  /* ══ 3. Nav labels decode on hover ════════════════ */
  if (fine && !reduce) {
    var glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>_';
    document.querySelectorAll('.nav-links a').forEach(function (a) {
      var final = a.textContent, busy = false;
      /* Screen readers keep the real label while the text scrambles. */
      a.setAttribute('aria-label', final);
      a.addEventListener('mouseenter', function () {
        if (busy) return; busy = true;
        var t0 = performance.now(), D = 360;
        (function tick(now) {
          var p = Math.min(1, (now - t0) / D), out = '';
          for (var i = 0; i < final.length; i++) out += i < p * final.length ? final[i] : glyphs[(Math.random() * glyphs.length) | 0];
          a.textContent = out;
          if (p < 1) requestAnimationFrame(tick); else { a.textContent = final; busy = false; }
        })(t0);
      });
    });
  }
  /* ══ 4. Time on page ═════════════════════════════ */
  (function () {
    var el = document.getElementById('time-here');
    if (!el) return;
    var t0 = Date.now();
    setInterval(function () {
      var s = Math.floor((Date.now() - t0) / 1000);
      el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }, 1000);
  })();
})();
