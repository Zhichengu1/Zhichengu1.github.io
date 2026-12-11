/* Motion layer: the living background and the interaction polish on top of
   the base site. Every block is additive — remove this <script> (and
   css/motion.css) and the page falls back to its previous behaviour.

   The background itself is js/circuit.js.
   1. Border light   — a light travels round the brief and project card.
   2. Magnetic       — primary buttons lean toward the pointer.
   3. Tilt           — the recruiter brief and project card tilt in 3D.
   4. Hero letters   — the name assembles letter by letter and the letters
                       lift around the pointer.

   Under reduced motion none of it runs. */
(function () {
  'use strict';
  var reduceMotion = Site.reduceMotion, finePointer = Site.finePointer;
  if (reduceMotion) return;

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
