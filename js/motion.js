/* Motion layer: the living background and the interaction polish on top of
   the base site. Every block is additive — remove this <script> (and
   css/motion.css) and the page falls back to its previous behaviour.

   1. Signal field   — a canvas network behind every section: points drift
                       on a smooth flow field, link up when near, pass data
                       packets along the links, react to the pointer, scroll
                       and clicks, with the odd signal streak crossing.
   2. Magnetic       — primary buttons lean toward the pointer.
   3. Tilt           — the recruiter brief and project card tilt in 3D.
   4. Hero letters   — the name assembles letter by letter and the letters
                       lift around the pointer.

   Under reduced motion none of it runs. */
(function () {
  'use strict';
  var reduceMotion = Site.reduceMotion, finePointer = Site.finePointer;
  if (reduceMotion) return;

  /* ══ 1. Signal field ═══════════════════════════════ */
  (function () {
    var cv = document.getElementById('signal-field');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var small = !window.matchMedia('(min-width: 641px)').matches;
    var W = 0, H = 0, dpr = 1, P = [], LINK = 140, LINK2 = LINK * LINK;
    var mx = -1e4, my = -1e4, tmx = -1e4, tmy = -1e4;
    var packets = [], streaks = [], shocks = [];
    var lastY = window.scrollY, scrollV = 0;
    var raf = null, prev = 0, nextPacket = 0, nextStreak = 0;

    function rand(a, b) { return a + Math.random() * (b - a); }

    function size() {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.max(small ? 22 : 40, Math.min(small ? 34 : 105, W * H / 12500)));
      while (P.length < n) P.push(spawn(rand(0, W), rand(0, H)));
      P.length = n;
      LINK = small ? 110 : 140; LINK2 = LINK * LINK;
    }
    function spawn(x, y) {
      return {
        x: x, y: y, vx: 0, vy: 0,
        z: rand(0.35, 1),                      /* depth: size, speed, parallax */
        violet: Math.random() < 0.16,
        ph: rand(0, Math.PI * 2)
      };
    }

    function step(now, dt) {
      var t = now * 0.001;
      mx += (tmx - mx) * Math.min(1, dt * 9); my += (tmy - my) * Math.min(1, dt * 9);
      if (tmx < -5000) { mx = tmx; my = tmy; }
      scrollV *= Math.pow(0.02, dt);           /* scroll impulse decays fast */

      for (var i = 0; i < P.length; i++) {
        var p = P[i];
        /* Flow field: two crossing sine fields make a smooth, slowly
           evolving current with no visible repetition. */
        var a = Math.sin(p.x * 0.0018 + t * 0.11) * 1.7 + Math.cos(p.y * 0.0022 - t * 0.08) * 1.7;
        var sp = 14 * p.z;
        p.vx += (Math.cos(a) * sp - p.vx) * Math.min(1, dt * 0.9);
        p.vy += (Math.sin(a) * sp - p.vy) * Math.min(1, dt * 0.9);

        /* Pointer: a soft repel field that parts the network. */
        var dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
        if (d2 < 32400 && d2 > 1) {
          var d = Math.sqrt(d2), f = (1 - d / 180);
          p.vx += dx / d * f * f * 260 * dt;
          p.vy += dy / d * f * f * 260 * dt;
        }
        for (var k = 0; k < shocks.length; k++) {
          var s = shocks[k], sx = p.x - s.x, sy = p.y - s.y, sd = Math.sqrt(sx * sx + sy * sy) || 1;
          var ring = Math.abs(sd - s.r);
          if (ring < 40) { var fk = (1 - ring / 40) * 900 * dt * s.a; p.vx += sx / sd * fk; p.vy += sy / sd * fk; }
        }

        p.x += p.vx * dt;
        p.y += (p.vy - scrollV * p.z * 0.35) * dt;
        /* Wrap with a margin so points never pop at the edge. */
        if (p.x < -40) p.x = W + 40; else if (p.x > W + 40) p.x = -40;
        if (p.y < -40) p.y = H + 40; else if (p.y > H + 40) p.y = -40;
      }

      for (var j = shocks.length - 1; j >= 0; j--) {
        shocks[j].r += 520 * dt; shocks[j].a -= dt * 1.4;
        if (shocks[j].a <= 0) shocks.splice(j, 1);
      }
    }

    function draw(now) {
      ctx.clearRect(0, 0, W, H);
      var i, j, p, q, dx, dy, d2, a;

      /* Links */
      ctx.lineWidth = 0.75;
      for (i = 0; i < P.length; i++) {
        p = P[i];
        for (j = i + 1; j < P.length; j++) {
          q = P[j];
          dx = p.x - q.x; if (dx > LINK || dx < -LINK) continue;
          dy = p.y - q.y; if (dy > LINK || dy < -LINK) continue;
          d2 = dx * dx + dy * dy;
          if (d2 > LINK2) continue;
          a = (1 - d2 / LINK2) * 0.42 * Math.min(p.z, q.z);
          ctx.strokeStyle = (p.violet && q.violet ? 'rgba(167,150,255,' : 'rgba(73,214,232,') + a.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
        /* Pointer links: the network locks onto the cursor. */
        dx = p.x - mx; dy = p.y - my; d2 = dx * dx + dy * dy;
        if (d2 < 48400) {
          a = (1 - d2 / 48400) * 0.42;
          ctx.strokeStyle = 'rgba(139,231,242,' + a.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mx, my); ctx.stroke();
        }
      }

      /* Points */
      for (i = 0; i < P.length; i++) {
        p = P[i];
        var tw = 0.55 + 0.45 * Math.sin(now * 0.0016 + p.ph);
        dx = p.x - mx; dy = p.y - my; d2 = dx * dx + dy * dy;
        var lit = d2 < 48400 ? (1 - d2 / 48400) : 0;
        var r = (0.8 + p.z * 1.3) * (1 + lit * 0.8);
        a = (0.35 + p.z * 0.55) * tw + lit * 0.5;
        ctx.fillStyle = (p.violet ? 'rgba(167,150,255,' : 'rgba(73,214,232,') + Math.min(1, a).toFixed(3) + ')';
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }

      /* Packets: a bright point running along a live link. */
      for (i = packets.length - 1; i >= 0; i--) {
        var k = packets[i]; k.t += k.s;
        p = P[k.a]; q = P[k.b];
        if (!p || !q || k.t >= 1) { packets.splice(i, 1); continue; }
        dx = q.x - p.x; dy = q.y - p.y;
        if (dx * dx + dy * dy > LINK2 * 1.3) { packets.splice(i, 1); continue; }
        var e = k.t < 0.5 ? 2 * k.t * k.t : 1 - Math.pow(-2 * k.t + 2, 2) / 2;
        var x = p.x + dx * e, y = p.y + dy * e;
        var g = ctx.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, 'rgba(139,231,242,0.9)'); g.addColorStop(1, 'rgba(73,214,232,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 9, y - 9, 18, 18);
      }

      /* Streaks: a signal crossing the whole field now and then. */
      for (i = streaks.length - 1; i >= 0; i--) {
        var s = streaks[i]; s.t += s.s;
        if (s.t > 1.25) { streaks.splice(i, 1); continue; }
        var hx = s.x0 + (s.x1 - s.x0) * s.t, hy = s.y0 + (s.y1 - s.y0) * s.t;
        var tx = hx - (s.x1 - s.x0) * 0.16, ty = hy - (s.y1 - s.y0) * 0.16;
        var lg = ctx.createLinearGradient(tx, ty, hx, hy);
        lg.addColorStop(0, 'rgba(73,214,232,0)');
        lg.addColorStop(1, s.violet ? 'rgba(167,150,255,0.55)' : 'rgba(139,231,242,0.6)');
        ctx.strokeStyle = lg; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      }

      /* Click shockwaves */
      for (i = 0; i < shocks.length; i++) {
        ctx.strokeStyle = 'rgba(73,214,232,' + (shocks[i].a * 0.35).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(shocks[i].x, shocks[i].y, shocks[i].r, 0, Math.PI * 2); ctx.stroke();
      }
    }

    function schedule(now) {
      if (now > nextPacket && P.length > 1) {
        nextPacket = now + rand(small ? 900 : 260, small ? 1600 : 620);
        var a = (Math.random() * P.length) | 0, best = -1, bd = LINK2;
        for (var j = 0; j < P.length; j++) {
          if (j === a) continue;
          var dx = P[j].x - P[a].x, dy = P[j].y - P[a].y, d2 = dx * dx + dy * dy;
          if (d2 < bd) { bd = d2; best = j; }
        }
        if (best > -1) packets.push({ a: a, b: best, t: 0, s: rand(0.012, 0.022) });
      }
      if (now > nextStreak) {
        nextStreak = now + rand(5000, 11000);
        var ltr = Math.random() < 0.5;
        var y0 = rand(H * 0.05, H * 0.6);
        streaks.push({
          x0: ltr ? -W * 0.1 : W * 1.1, y0: y0,
          x1: ltr ? W * 1.1 : -W * 0.1, y1: y0 + rand(H * 0.15, H * 0.4),
          t: 0, s: rand(0.008, 0.013), violet: Math.random() < 0.3
        });
      }
    }

    function loop(now) {
      raf = null;
      var dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60;
      prev = now;
      schedule(now);
      step(now, dt);
      draw(now);
      if (!document.hidden) raf = requestAnimationFrame(loop);
    }
    function start() { if (raf === null && !document.hidden) { prev = 0; raf = requestAnimationFrame(loop); } }

    size();
    var rt = null;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 120); }, { passive: true });
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      scrollV += (y - lastY) * 6; lastY = y;
      scrollV = Math.max(-1600, Math.min(1600, scrollV));
    }, { passive: true });
    if (finePointer) {
      document.addEventListener('mousemove', function (e) {
        tmx = e.clientX; tmy = e.clientY;
        if (mx < -5000) { mx = tmx; my = tmy; }
      }, { passive: true });
      document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) tmx = tmy = -1e4; });
    }
    document.addEventListener('site:pulse', function (e) {
      shocks.push({ x: e.detail.x, y: e.detail.y, r: 0, a: 1 });
    });
    document.addEventListener('visibilitychange', start);
    cv.classList.add('on');
    start();
  })();

  /* Travelling border light on the two hero-weight panels. Decorative. */
  document.querySelectorAll('.stat-panel, .mission.feature').forEach(function (el) {
    var o = document.createElement('span');
    o.className = 'orbit'; o.setAttribute('aria-hidden', 'true');
    el.appendChild(o);
  });

  if (!finePointer) return;

  /* ══ 2. Magnetic controls ══════════════════════════
     Uses the independent `translate` property, so it composes with each
     control's own hover `transform`. While the pointer is over a control
     it tracks with no transition; on leave CSS springs it home. */
  document.querySelectorAll('.btn, .nav-cta, .mlink, .scroll-ring').forEach(function (el) {
    var raf = null, ev = null, STR = el.classList.contains('scroll-ring') ? 0.3 : 0.22;
    el.classList.add('magnetic');
    el.addEventListener('mousemove', function (e) {
      ev = e;
      if (raf !== null) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var r = el.getBoundingClientRect();
        var x = (ev.clientX - (r.left + r.width / 2)) * STR;
        var y = (ev.clientY - (r.top + r.height / 2)) * STR * 1.2;
        el.style.translate = x.toFixed(1) + 'px ' + y.toFixed(1) + 'px';
      });
    }, { passive: true });
    el.addEventListener('mouseenter', function () { el.classList.add('mag-on'); });
    el.addEventListener('mouseleave', function () {
      if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
      el.classList.remove('mag-on');
      el.style.translate = '';
    });
  });

  /* ══ 3. Tilt ═══════════════════════════════════════
     `rotate` with an axis vector tilts in 3D without touching `transform`
     (the entrance animations) or `translate` (the hover lift). A glare
     highlight follows via --gx / --gy. */
  document.querySelectorAll('.stat-panel, .mission.feature').forEach(function (el) {
    var raf = null, ev = null, MAX = el.classList.contains('mission') ? 2.4 : 4;
    el.classList.add('tilt');
    var gl = document.createElement('span');
    gl.className = 'glare'; gl.setAttribute('aria-hidden', 'true');
    el.appendChild(gl);
    el.addEventListener('mousemove', function (e) {
      ev = e;
      if (raf !== null) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var r = el.getBoundingClientRect();
        var nx = (ev.clientX - r.left) / r.width - 0.5;
        var ny = (ev.clientY - r.top) / r.height - 0.5;
        var mag = Math.min(1, Math.sqrt(nx * nx + ny * ny) * 2);
        /* Axis perpendicular to the pointer offset: (-ny, nx). */
        el.style.rotate = (-ny).toFixed(3) + ' ' + nx.toFixed(3) + ' 0 ' + (mag * MAX).toFixed(2) + 'deg';
        el.style.setProperty('--gx', ((nx + 0.5) * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', ((ny + 0.5) * 100).toFixed(1) + '%');
      });
    }, { passive: true });
    el.addEventListener('mouseenter', function () { el.classList.add('tilt-on'); });
    el.addEventListener('mouseleave', function () {
      if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
      el.classList.remove('tilt-on');
      el.style.rotate = '';
    });
  });

  /* ══ 4. Hero letters ═══════════════════════════════
     The h1 carries aria-label, so splitting its text into per-letter
     spans changes nothing for assistive tech. */
  (function () {
    var h1 = document.querySelector('.hero-name');
    if (!h1) return;
    var chars = [], n = 0;
    function split(node) {
      [].slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var frag = document.createDocumentFragment();
          c.textContent.split('').forEach(function (ch) {
            if (!ch.trim()) { frag.appendChild(document.createTextNode(ch)); return; }
            var s = document.createElement('span');
            s.className = 'ch'; s.textContent = ch;
            s.style.setProperty('--i', n++);
            frag.appendChild(s); chars.push(s);
          });
          c.parentNode.replaceChild(frag, c);
        } else if (c.nodeType === 1 && !c.classList.contains('dot')) split(c);
      });
    }
    h1.querySelectorAll('.ln > span').forEach(split);
    h1.classList.add('split');
    /* Once the intro has played, unclip the lines so lifted letters
       aren't cut off at the top. */
    setTimeout(function () { h1.classList.add('settled'); }, 1700);

    var raf = null, ex = 0, on = false;
    function lens() {
      raf = null;
      chars.forEach(function (c) {
        var r = c.getBoundingClientRect();
        var d = Math.abs(ex - (r.left + r.width / 2));
        var k = on ? Math.max(0, 1 - d / 140) : 0;
        k = k * k * (3 - 2 * k);
        c.style.setProperty('--k', k.toFixed(3));
      });
    }
    h1.addEventListener('mousemove', function (e) {
      ex = e.clientX; on = true;
      if (raf === null) raf = requestAnimationFrame(lens);
    }, { passive: true });
    h1.addEventListener('mouseleave', function () {
      on = false;
      if (raf === null) raf = requestAnimationFrame(lens);
    });
  })();
})();
