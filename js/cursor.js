/* Cursor — a precise signal dot, a spring-loaded reticle and a light trail.

   - The dot sits exactly on the pointer (no easing, so there is no lag).
   - The reticle follows on a slightly under-damped spring: it overshoots a
     touch and settles, and stretches along its direction of travel.
   - Over a small control (link, button, tag) the reticle snaps to the
     control's box and brackets it, drifting a little with the pointer.
     Over a large card it brackets a fixed square instead.
   - Over running text the dot turns into a caret.
   - A short comet trail is drawn on a canvas; a click fires a ripple.

   Fine pointers only; off under reduced motion, where the native cursor
   is left alone. Every frame is time-based, so 60Hz and 120Hz match. */
(function () {
  'use strict';
  var reduceMotion = Site.reduceMotion, finePointer = Site.finePointer;
  var reticle = document.getElementById('reticle');
  if (!reticle || !finePointer || reduceMotion) return;

  var root = document.documentElement;
  var dot = document.createElement('span');
  dot.className = 'cur-dot'; dot.setAttribute('aria-hidden', 'true');
  document.body.appendChild(dot);

  var trail = document.createElement('canvas');
  trail.className = 'cur-trail'; trail.setAttribute('aria-hidden', 'true');
  document.body.appendChild(trail);
  var tctx = trail.getContext('2d');
  var dpr = 1;
  function sizeTrail() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    trail.width = Math.round(innerWidth * dpr);
    trail.height = Math.round(innerHeight * dpr);
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  sizeTrail();
  window.addEventListener('resize', sizeTrail, { passive: true });

  var SNAP = 'a, button, .tag, .sk[role=button], .qf-step, .qf-chip, .fn, .imp, .tl-row, .ct';
  var LOCK = '.quest-card, .mission, .sidequest, .brief-row, .stat-panel';
  var TEXT = 'p, li, dd, dt, h1, h2, h3, figcaption, blockquote';

  var mx = innerWidth / 2, my = innerHeight / 2;   /* pointer */
  var px = mx, py = my, vx = 0, vy = 0;            /* reticle centre + velocity */
  var w = 30, h = 30, vw = 0, vh = 0;              /* reticle size + velocity */
  var snapEl = null, mode = '';
  var pts = [];                                    /* trail samples */
  var raf = null, prev = 0, idle = 0;

  /* Spring constants: stiffness and damping ratio. ζ < 1 overshoots. */
  var K = 260, Z = 0.72, C = 2 * Math.sqrt(K) * Z;
  var KS = 320, CS = 2 * Math.sqrt(KS) * 0.82;

  function target() {
    if (snapEl && snapEl.isConnected) {
      var r = snapEl.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      /* Pull the bracket a little toward the pointer so it feels held,
         not glued. */
      return { x: cx + (mx - cx) * 0.14, y: cy + (my - cy) * 0.14, w: r.width + 14, h: r.height + 12 };
    }
    return { x: mx, y: my, w: 30, h: 30 };
  }

  function frame(now) {
    var dt = prev ? Math.min(0.034, (now - prev) / 1000) : 1 / 60;
    prev = now;
    var t = target();

    /* Integrate both springs in two half-steps for stability at low fps. */
    for (var s = 0; s < 2; s++) {
      var d = dt / 2;
      vx += (K * (t.x - px) - C * vx) * d; px += vx * d;
      vy += (K * (t.y - py) - C * vy) * d; py += vy * d;
      vw += (KS * (t.w - w) - CS * vw) * d; w += vw * d;
      vh += (KS * (t.h - h) - CS * vh) * d; h += vh * d;
    }

    /* Stretch along travel, only while free-floating. */
    var speed = Math.sqrt(vx * vx + vy * vy);
    var st = snapEl ? 0 : Math.min(0.42, speed / 2600);
    var ang = Math.atan2(vy, vx);
    reticle.style.width = w.toFixed(2) + 'px';
    reticle.style.height = h.toFixed(2) + 'px';
    reticle.style.transform =
      'translate3d(' + (px - w / 2).toFixed(2) + 'px,' + (py - h / 2).toFixed(2) + 'px,0)' +
      (st > 0.004 ? ' rotate(' + ang.toFixed(3) + 'rad) scale(' + (1 + st).toFixed(3) + ',' + (1 - st * 0.55).toFixed(3) + ') rotate(' + (-ang).toFixed(3) + 'rad)' : '');
    dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';

    drawTrail(now);

    var moving = speed > 2 || Math.abs(t.x - px) > 0.3 || Math.abs(t.y - py) > 0.3 ||
                 Math.abs(t.w - w) > 0.3 || Math.abs(t.h - h) > 0.3 || pts.length;
    /* Keep running while snapped: the target box can scroll under us. */
    if (moving || snapEl) { idle = 0; raf = requestAnimationFrame(frame); }
    else if (++idle < 4) raf = requestAnimationFrame(frame);
    else { raf = null; prev = 0; }
  }
  function wake() { if (raf === null) { prev = 0; raf = requestAnimationFrame(frame); } }

  /* Comet trail: the last ~220ms of pointer samples, drawn as segments that
     thin and fade toward the tail. */
  var TRAIL_MS = 220;
  function drawTrail(now) {
    tctx.clearRect(0, 0, innerWidth, innerHeight);
    while (pts.length && now - pts[0].t > TRAIL_MS) pts.shift();
    if (pts.length < 2) return;
    tctx.lineCap = 'round';
    for (var i = 1; i < pts.length; i++) {
      var a = 1 - (now - pts[i].t) / TRAIL_MS;
      if (a <= 0) continue;
      tctx.strokeStyle = 'rgba(73,214,232,' + (a * a * 0.45).toFixed(3) + ')';
      tctx.lineWidth = 0.3 + a * 1.5;
      tctx.beginPath();
      tctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      tctx.lineTo(pts[i].x, pts[i].y);
      tctx.stroke();
    }
  }

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    reticle.classList.toggle('snap', m === 'snap');
    reticle.classList.toggle('lock', m === 'lock');
    dot.classList.toggle('caret', m === 'text');
    dot.classList.toggle('on-snap', m === 'snap');
  }

  document.addEventListener('mousemove', function (e) {
    mx = e.clientX; my = e.clientY;
    pts.push({ x: mx, y: my, t: performance.now() });
    if (pts.length > 40) pts.shift();
    if (!document.body.classList.contains('ret-on')) {
      document.body.classList.add('ret-on');
      root.classList.add('cur-none');
      px = mx; py = my;
    }
    wake();
  }, { passive: true });

  document.addEventListener('mouseover', function (e) {
    var el = e.target;
    var s = el.closest && el.closest(SNAP);
    if (s) {
      var r = s.getBoundingClientRect();
      /* Only small controls get the box-snap; a big link (a whole card)
         is bracketed like a card. */
      if (r.width <= 420 && r.height <= 96) { snapEl = s; setMode('snap'); wake(); return; }
    }
    snapEl = null;
    if (el.closest && (s || el.closest(LOCK))) setMode('lock');
    else if (el.closest && el.closest(TEXT)) setMode('text');
    else setMode('');
    wake();
  }, { passive: true });

  document.addEventListener('mouseout', function (e) {
    if (!e.relatedTarget) {
      document.body.classList.remove('ret-on');
      pts.length = 0;
    }
  });

  document.addEventListener('mousedown', function () {
    reticle.classList.add('press'); dot.classList.add('press');
  });
  document.addEventListener('mouseup', function () {
    reticle.classList.remove('press'); dot.classList.remove('press');
  });
  document.addEventListener('click', function (e) {
    var r = document.createElement('span');
    r.className = 'cur-ripple'; r.setAttribute('aria-hidden', 'true');
    r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    document.body.appendChild(r);
    r.addEventListener('animationend', function () { r.remove(); });
    /* Tell the background field so it can push its particles outward. */
    document.dispatchEvent(new CustomEvent('site:pulse', { detail: { x: e.clientX, y: e.clientY } }));
  });

  /* Typing into a field: hand back the native caret. */
  document.addEventListener('focusin', function (e) {
    if (e.target.matches && e.target.matches('input, textarea, select, [contenteditable]')) root.classList.remove('cur-none');
  });
})();
