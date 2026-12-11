/* Career trace (role pages)

   A circuit trace along a calendar axis, so the years read at a glance:
   one band per year with the year written large, a tick per month, and
   every role as a pad that branches off the main line for the months it
   ran: above or below the line, alternating, so overlapping roles never
   collide. Line style follows the timeline legend: solid for
   internships, dashed for fellowships, grey for teaching. The role
   being read is lit, with its dates and length spelled out. A "Today"
   mark closes the axis.

   On arrival the line powers up from the start of the career to this
   role, and one pulse runs along it. Nothing else moves. Every other pad
   is a link to its own page.

   js/role.js fills window.RoleTrace and the #role-trace container, then
   fires `role:ready`. Remove this file, its <script> and css/trace.css to
   roll it back. */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var NS = 'http://www.w3.org/2000/svg';
  var H = 230, MAIN = 124, UP = 88, DOWN = 160, PAD = 18;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* "2024.03 — 2024.05" → months since year 0: start inclusive, end exclusive. */
  function span(date) {
    var m = String(date).match(/(\d{4})\.(\d{1,2})/g);
    if (!m) return null;
    var a = m[0].split('.'), b = (m[1] || m[0]).split('.');
    return { s: +a[0] * 12 + (+a[1] - 1), e: +b[0] * 12 + +b[1] };
  }
  function label(r) {
    var ys = Math.floor(r.s / 12), ye = Math.floor((r.e - 1) / 12);
    var a = MON[r.s % 12], b = MON[(r.e - 1) % 12];
    var n = r.e - r.s, len = n < 12 ? n + ' mo' : (n / 12).toFixed(n % 12 ? 1 : 0) + ' yr';
    return (ys === ye ? a + ' – ' + b + ' ' + ye : a + ' ' + ys + ' – ' + b + ' ' + ye) + ' · ' + len;
  }

  function build() {
    var data = window.RoleTrace, box = document.getElementById('role-trace');
    if (!data || !box || !data.roles.length) { if (box) box.remove(); return; }

    var roles = data.roles.map(function (r) {
      var sp = span(r.date);
      return sp ? { id: r.id, name: r.name, logo: r.logo, type: r.type, s: sp.s, e: sp.e, here: r.id === data.here } : null;
    }).filter(Boolean).sort(function (a, b) { return a.s - b.s; });
    if (!roles.length) { box.remove(); return; }
    roles.forEach(function (r, i) { r.up = i % 2 === 0; });

    /* Whole calendar years, first role to last (or to today). */
    var today = new Date(), tm = today.getFullYear() * 12 + today.getMonth() + today.getDate() / 31;
    var y0 = Math.floor(roles[0].s / 12);
    var last = Math.max.apply(null, roles.map(function (r) { return r.e; }));
    var y1 = Math.floor((Math.max(last, Math.ceil(tm)) - 1) / 12);
    var M0 = y0 * 12, MN = (y1 + 1) * 12 - M0;
    var here = roles.filter(function (r) { return r.here; })[0];
    var pct = function (m) { return ((m - M0) / MN * 100).toFixed(3) + '%'; };

    var h = '<p class="ctr-cap"><span>Career trace · ' + y0 + (y1 > y0 ? '–' + y1 : '') + '</span>' +
      '<span class="ctr-legend" aria-hidden="true"><i class="k intern"></i>Internship <i class="k fellow"></i>Fellowship <i class="k teach"></i>Teaching</span></p>';
    h += '<div class="ctr-scroll"><div class="ctr-in">';
    h += '<div class="ctr-years" aria-hidden="true">';
    for (var y = y0; y <= y1; y++) {
      h += '<span class="ctr-yr' + ((y - y0) % 2 ? ' alt' : '') + (here && Math.floor(here.s / 12) <= y && Math.floor((here.e - 1) / 12) >= y ? ' on' : '') +
        '" style="left:' + pct(y * 12) + ';width:' + (12 / MN * 100).toFixed(3) + '%"><b>' + y + '</b></span>';
    }
    if (tm >= M0 && tm <= M0 + MN) h += '<span class="ctr-today" style="left:' + pct(tm) + '">Today</span>';
    h += '</div>';
    h += '<svg class="ctr-svg" aria-hidden="true" height="' + H + '"></svg>';
    h += '<ol class="ctr-nodes">';
    roles.forEach(function (r) {
      var inner = '<span class="h">' + (r.logo ? '<img src="' + esc(r.logo) + '" alt="" width="16" height="16">' : '') +
        '<span class="n">' + esc(r.name) + '</span></span><span class="d">' + esc(label(r)) + '</span>';
      var cls = 'ctr-node ' + (r.up ? 'up' : 'down') + ' t-' + r.type + (r.here ? ' is-here' : '');
      var st = ' style="--x:' + pct((r.s + r.e) / 2) + '"';
      h += '<li>' + (r.here
        ? '<span class="' + cls + '"' + st + ' aria-current="page">' + inner + '</span>'
        : '<a class="' + cls + '"' + st + ' href="role.html?r=' + esc(r.id) + '">' + inner + '</a>') + '</li>';
    });
    h += '</ol>';
    h += '</div></div>';
    box.insertAdjacentHTML('beforeend', h);

    var inEl = box.querySelector('.ctr-in'), svg = box.querySelector('.ctr-svg'), scroller = box.querySelector('.ctr-scroll');
    var nodes = [].slice.call(box.querySelectorAll('.ctr-node'));

    function el(tag, attrs, parent) {
      var e = document.createElementNS(NS, tag);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(e);
      return e;
    }

    var drawn = false, lastW = 0;
    function draw() {
      var W = inEl.clientWidth;
      if (!W || W === lastW) return;   /* height-only resizes (mobile URL bar) skip */
      lastW = W;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.setAttribute('width', W); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var X = function (m) { return PAD + (m - M0) / MN * (W - PAD * 2); };

      /* Month ticks; January is the year line, full height. */
      for (var m = M0; m <= M0 + MN; m++) {
        if (m % 12 === 0) el('line', { x1: X(m), x2: X(m), y1: 0, y2: H, 'class': 'ctr-yline' });
        else el('line', { x1: X(m), x2: X(m), y1: MAIN - (m % 3 === 0 ? 5 : 3), y2: MAIN + (m % 3 === 0 ? 5 : 3), 'class': 'ctr-tick' });
      }
      el('line', { x1: X(M0), x2: X(M0 + MN), y1: MAIN, y2: MAIN, 'class': 'ctr-main' });

      /* A pad per role: up the chamfer, along its lane, back to the line. */
      function padPath(r) {
        var a = X(r.s), b = X(r.e), lane = r.up ? UP : DOWN, dx = Math.min(Math.abs(lane - MAIN), (b - a) / 3);
        return 'M' + a + ' ' + MAIN + ' L' + (a + dx) + ' ' + lane + ' L' + (b - dx) + ' ' + lane + ' L' + b + ' ' + MAIN;
      }
      roles.forEach(function (r) {
        var g = el('g', { 'class': 'ctr-pad t-' + r.type + (r.here ? ' is-here' : '') });
        r.g = g;
        el('path', { d: padPath(r), 'class': 'ctr-trace' }, g);
        var lane = r.up ? UP : DOWN;
        [X(r.s), X(r.e)].forEach(function (x) { el('rect', { x: x - 3, y: MAIN - 3, width: 6, height: 6, 'class': 'ctr-via' }, g); });
        el('rect', { x: (X(r.s) + X(r.e)) / 2 - 4, y: lane - 4, width: 8, height: 8, 'class': 'ctr-dot' }, g);
      });

      /* The lit run: start of the career to this role, then this role's pad. */
      if (here) {
        var lit = 'M' + X(roles[0].s) + ' ' + MAIN + ' L' + X(here.s) + ' ' + MAIN + ' ' + padPath(here).replace(/^M[^L]+/, '');
        var lp = el('path', { d: lit, 'class': 'ctr-lit' });
        var L = lp.getTotalLength();
        lp.style.strokeDasharray = L; lp.style.strokeDashoffset = drawn || reduce ? 0 : L;
        if (!drawn && !reduce) {
          var delay = document.documentElement.classList.contains('portal-landing') ? 650 : 250;
          var dur = 1400;
          lp.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: dur, delay: delay, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
          var pulse = el('rect', { x: -3, y: -3, width: 6, height: 6, 'class': 'ctr-pulse' });
          pulse.style.offsetPath = 'path("' + lit + '")';
          pulse.animate([{ offsetDistance: '0%', opacity: 1 }, { offsetDistance: '100%', opacity: 1 }, { offsetDistance: '100%', opacity: 0 }],
            { duration: dur + 500, delay: delay, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' });
          setTimeout(function () { box.classList.add('lit'); }, delay + dur * 0.8);
        } else box.classList.add('lit');
      }
      drawn = true;

      /* Keep labels inside the chart at both ends. */
      nodes.forEach(function (n) {
        n.style.setProperty('--shift', '0px');
        /* Labels are placed across the inner width (W less the side pads). */
        var w = n.offsetWidth, cx = PAD + parseFloat(n.style.getPropertyValue('--x')) / 100 * (W - PAD * 2);
        var shift = Math.max(0, w / 2 + 4 - cx) - Math.max(0, cx + w / 2 + 4 - W);
        n.style.setProperty('--shift', shift + 'px');
      });
    }

    /* Hovering a label lights its pad. */
    nodes.forEach(function (n, i) {
      n.addEventListener('mouseenter', function () { if (roles[i].g) roles[i].g.classList.add('hov'); });
      n.addEventListener('mouseleave', function () { if (roles[i].g) roles[i].g.classList.remove('hov'); });
    });

    draw();
    /* On narrow screens the chart scrolls sideways: start on this role. */
    if (here && scroller.scrollWidth > scroller.clientWidth) {
      var cur = box.querySelector('.ctr-node.is-here');
      scroller.scrollLeft = cur.offsetLeft - scroller.clientWidth / 2;
    }
    /* Scrolled sideways, a year cut off at the left keeps its label in view. */
    var yrs = [].slice.call(box.querySelectorAll('.ctr-yr')), sr = null;
    function pin() {
      sr = null;
      var x = scroller.scrollLeft;
      yrs.forEach(function (y) {
        var b = y.firstChild, l = y.offsetLeft + PAD, w = y.offsetWidth;
        b.style.transform = 'translateX(' + Math.max(0, Math.min(x - l, w - b.offsetWidth - 20)) + 'px)';
      });
    }
    scroller.addEventListener('scroll', function () { if (sr === null) sr = requestAnimationFrame(pin); }, { passive: true });
    pin();
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(draw, 120); }, { passive: true });
    document.dispatchEvent(new CustomEvent('trace:ready'));
  }

  if (window.RoleTrace) build();
  else document.addEventListener('role:ready', build, { once: true });
})();
