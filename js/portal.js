/* Portal: the transition between the experience timeline and the role pages.

   1. Charge. Resting the cursor on a timeline row on the home page charges
      it: a ring fills around the cursor, a line runs along the row and the
      preview's meter fills. Moving away drains it. Full = enter. A click
      enters at once. The charge only runs after the pointer has really
      moved over the row, so a row scrolling under a still cursor never
      opens anything.
   2. Leave. The thing you chose (bar, card, link) is the origin: its box
      stretches into a full-width scan line, then opens like a shutter to
      fill the screen while the role's title is written in. Then the
      browser navigates.
   3. Arrive. The next page starts covered by the same screen (an inline
      script in its <head> sets html.portal-in before first paint, so there
      is no flash). Once the page is built, the title and logo fly to where
      the real heading sits, the shutter closes onto that line and the page
      shows through.
   4. Scrub. Over any timeline, a hairline follows the cursor with the month
      under it, and the roles running in that month light up.

   Everything is decoration over plain links: with no JS, or a modifier
   click, links behave normally. Reduced motion gets a short fade and no
   flight. Remove this file, css/portal.css and the inline <head> snippet
   to roll the layer back. */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var KEY = 'portal';
  var CHARGE_MS = 1050;     /* full dwell, after the grace below          */
  var GRACE_MS = 160;       /* a cursor sweeping down the chart: nothing  */
  var LEAVE_MS = reduce ? 220 : 780;
  var busy = false;

  function $(s, el) { return (el || doc).querySelector(s); }
  function $$(s, el) { return [].slice.call((el || doc).querySelectorAll(s)); }
  function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function vw() { return root.clientWidth; }
  function vh() { return window.innerHeight; }

  /* ══ Role facts ═══════════════════════════════════
     The overlay names the role you are entering. Facts come from
     work/roles.html (the single source for every role), fetched once and
     cached; until it arrives the link's own text stands in. */
  var roleDocs = {};
  function rolesURL(target) { return new URL('roles.html', target).href; }
  function loadRoles(target) {
    var u = rolesURL(target);
    if (!roleDocs[u]) {
      roleDocs[u] = { doc: null, p: fetch(u).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.text();
      }).then(function (h) {
        roleDocs[u].doc = new DOMParser().parseFromString(h, 'text/html');
      }).catch(function () {}) };
    }
    return roleDocs[u];
  }
  function roleFacts(target) {
    var id = (target.searchParams.get('r') || '').replace(/[^a-z0-9-]/gi, '');
    var d = loadRoles(target).doc;
    var art = d && d.getElementById('role-' + id);
    if (!art) return { id: id };
    var all = $$('#quest-list .quest', d);
    var card = $('.quest-card', art);
    var giver = $('.quest-giver', card);
    var img = $('.co-logo img', card);
    return {
      id: id,
      title: text($('.quest-title', card)),
      org: giver ? text(giver.firstChild) : (art.dataset.short || ''),
      date: text($('.quest-date', art)).replace(/\s*—\s*/, ' – '),
      idx: all.indexOf(art) + 1, n: all.length,
      logo: img ? new URL(img.getAttribute('src'), rolesURL(target)).href : ''
    };
  }

  /* ══ Overlay ══════════════════════════════════════ */
  function build(info) {
    var el = doc.createElement('div');
    el.className = 'portal';
    el.setAttribute('aria-hidden', 'true');
    var meta = info.kind === 'role'
      ? '<b data-scr>Entering</b>' + (info.idx ? '<span>' + pad(info.idx) + ' / ' + pad(info.n) + '</span>' : '') +
        (info.date ? '<span data-scr>' + esc(info.date) + '</span>' : '')
      : '<b data-scr>Opening</b>';
    el.innerHTML =
      '<div class="portal-face"><span class="portal-grid"></span><span class="portal-glow"></span></div>' +
      '<span class="portal-edge t"></span><span class="portal-edge b"></span>' +
      '<div class="portal-txt"><div class="wrap">' +
        '<p class="portal-meta">' + meta + '</p>' +
        '<div class="portal-id">' +
          (info.logo ? '<span class="portal-logo"><img src="' + esc(info.logo) + '" alt=""></span>' : '') +
          '<div><h2 class="portal-title">' + esc(info.title || info.label || '') + '</h2>' +
          (info.org ? '<p class="portal-org">' + esc(info.org) + '</p>' : '') + '</div>' +
        '</div>' +
        '<span class="portal-bar"><i></i></span>' +
      '</div></div>';
    doc.body.appendChild(el);
    return el;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Mono labels decode from noise, the way the section labels do. */
  function scramble(el, ms) {
    var final = el.textContent, glyphs = '01<>/_#:=+*ABCDEF', t0 = performance.now();
    (function tick(now) {
      var p = Math.min(1, (now - t0) / ms), out = '';
      for (var i = 0; i < final.length; i++) {
        out += (final[i] === ' ' || i < p * final.length) ? final[i] : glyphs[(Math.random() * glyphs.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  function inset(r) {
    return 'inset(' + r.top + 'px ' + (vw() - r.right) + 'px ' + (vh() - r.bottom) + 'px ' + r.left + 'px)';
  }

  /* ══ Leave ════════════════════════════════════════ */
  function leave(href, origin, label, link) {
    if (busy) return;
    busy = true;
    var target = new URL(href, location.href);
    var isRole = /role\.html$/.test(target.pathname) && target.searchParams.get('r');
    var info = isRole ? roleFacts(target) : {};
    info.kind = isRole ? 'role' : 'page';
    var src = link || origin;
    if (!info.title) info.label = label || (src && text(src.querySelector('.tl-name, .t, .imp-src, .quest-title, b') || src)) || '';
    info.t = Date.now();
    try { sessionStorage.setItem(KEY, JSON.stringify(info)); } catch (e) {}

    var el = build(info);
    var face = $('.portal-face', el);
    var go = function () { location.href = target.href; };
    hideRing();

    if (reduce || !face.animate) {
      el.classList.add('fade-in');
      setTimeout(go, LEAVE_MS);
      return;
    }

    /* The origin's box, clamped to the screen so a half-visible card
       still starts from what you can see. */
    var r0 = origin ? origin.getBoundingClientRect() : { top: vh() / 2 - 1, bottom: vh() / 2 + 1, left: 0, right: vw() };
    var r = {
      top: Math.max(0, Math.min(vh() - 2, r0.top)), bottom: Math.max(2, Math.min(vh(), r0.bottom)),
      left: Math.max(0, r0.left), right: Math.min(vw(), r0.right)
    };
    var mid = (r.top + r.bottom) / 2;
    var line = { top: mid - 1, bottom: mid + 1, left: 0, right: vw() };
    var ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

    face.animate([
      { clipPath: inset(r),    backgroundColor: '#49d6e8', offset: 0 },
      { clipPath: inset(line), backgroundColor: '#49d6e8', offset: 0.34, easing: 'cubic-bezier(0.7, 0, 0.2, 1)' },
      { clipPath: 'inset(0px 0px 0px 0px)', backgroundColor: '#0b0d10', offset: 1 }
    ], { duration: LEAVE_MS * 0.9, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'forwards' });

    /* The shutter's two cyan edges ride the opening. */
    var t = $('.portal-edge.t', el), b = $('.portal-edge.b', el);
    [[t, mid, 0], [b, mid - vh(), 0]].forEach(function (a) {
      a[0].animate([
        { transform: 'translateY(' + a[1] + 'px)', opacity: 0, offset: 0 },
        { transform: 'translateY(' + a[1] + 'px)', opacity: 1, offset: 0.34 },
        { transform: 'translateY(' + a[2] + 'px)', opacity: 1, offset: 0.85 },
        { transform: 'translateY(' + a[2] + 'px)', opacity: 0, offset: 1 }
      ], { duration: LEAVE_MS * 0.9, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'forwards' });
    });

    /* The page behind sinks back a little as the screen closes over it. */
    var main = $('main');
    if (main) main.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(0.965)', opacity: 0.35 }],
      { duration: LEAVE_MS * 0.8, easing: ease, fill: 'forwards' });

    /* The title is written in once the shutter is half open. */
    var txt = $('.portal-txt', el);
    txt.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, delay: LEAVE_MS * 0.42, easing: ease, fill: 'backwards' });
    setTimeout(function () { $$('[data-scr]', el).forEach(function (s) { scramble(s, 380); }); }, LEAVE_MS * 0.42);
    $('.portal-bar i', el).animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(0.6)' }],
      { duration: LEAVE_MS * 0.6, delay: LEAVE_MS * 0.4, easing: ease, fill: 'both' });

    setTimeout(go, LEAVE_MS);
  }

  /* Back/forward cache: a page restored from history must not still be
     wearing the screen it left under. */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    busy = false;
    $$('.portal').forEach(function (p) { p.remove(); });
    var main = $('main');
    if (main) main.getAnimations().forEach(function (a) { a.cancel(); });
  });

  /* ══ Arrive ═══════════════════════════════════════ */
  (function () {
    if (!root.classList.contains('portal-in')) return;
    var info = null;
    try { info = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (e) {}
    if (!info) { root.classList.remove('portal-in'); return; }

    var el = build(info);
    el.classList.add('full');
    /* The overlay takes over from the placeholder; .portal-landing holds
       the page's heading still (no reveal drift) so it can be landed on. */
    root.classList.add('portal-landing');
    root.classList.remove('portal-in');
    var face = $('.portal-face', el), txt = $('.portal-txt', el);
    $('.portal-bar i', el).animate([{ transform: 'scaleX(0.6)' }, { transform: 'scaleX(1)' }],
      { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });

    var done = false;
    function finish() { el.remove(); root.classList.remove('portal-landing'); }
    function open() {
      if (done) return;
      done = true;
      if (reduce || !face.animate) {
        el.classList.add('fade-out');
        setTimeout(finish, 260);
        return;
      }
      var ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
      var h1 = info.kind === 'role' ? $('.role-head h1') : null;
      var D = 720;

      if (h1) {
        /* The title and logo fly to the real ones; the shutter closes
           onto the heading's line, then lets go. */
        var hr = h1.getBoundingClientRect();
        var band = { top: hr.top - 10, bottom: hr.bottom + 10, left: 0, right: vw() };
        fly($('.portal-title', el), h1, D, ease);
        fly($('.portal-logo', el), $('.role-logo'), D, ease);
        fly($('.portal-org', el), $('.role-org'), D, ease);
        $$('.portal-meta, .portal-bar', el).forEach(function (n) {
          n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'linear', fill: 'forwards' });
        });
        face.animate([
          { clipPath: 'inset(0px 0px 0px 0px)', opacity: 1 },
          { clipPath: inset(band), opacity: 1, offset: 0.62 },
          { clipPath: inset(band), opacity: 0 }
        ], { duration: D + 120, easing: 'cubic-bezier(0.65, 0, 0.25, 1)', fill: 'forwards' });
        var t = $('.portal-edge.t', el), b = $('.portal-edge.b', el);
        [[t, 0, band.top], [b, 0, band.bottom - vh()]].forEach(function (a) {
          a[0].animate([
            { transform: 'translateY(' + a[1] + 'px)', opacity: 1 },
            { transform: 'translateY(' + a[2] + 'px)', opacity: 1, offset: 0.62 },
            { transform: 'translateY(' + a[2] + 'px) scaleX(0.2)', opacity: 0 }
          ], { duration: D + 120, easing: 'cubic-bezier(0.65, 0, 0.25, 1)', fill: 'forwards' });
        });
        /* Hand over to the real heading at the end. */
        txt.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }],
          { duration: D + 140, fill: 'forwards' }).onfinish = finish;
      } else {
        /* No heading to land on: the screen lifts away upwards. */
        txt.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-30px)' }],
          { duration: 360, easing: ease, fill: 'forwards' });
        face.animate([{ clipPath: 'inset(0px 0px 0px 0px)' }, { clipPath: 'inset(0px 0px 100% 0px)' }],
          { duration: D, delay: 120, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', fill: 'forwards' }).onfinish = finish;
        $('.portal-edge.b', el).animate([
          { transform: 'translateY(0px)', opacity: 1 },
          { transform: 'translateY(' + (-vh()) + 'px)', opacity: 1, offset: 0.9 },
          { transform: 'translateY(' + (-vh()) + 'px)', opacity: 0 }
        ], { duration: D, delay: 120, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', fill: 'forwards' });
      }
    }

    /* A role page assembles itself (js/role.js says when); other pages are
       ready as soon as fonts settle. Either way, never hold the screen
       longer than a few seconds. */
    if (doc.body.dataset.page === 'role') doc.addEventListener('role:ready', function () { requestAnimationFrame(open); });
    else (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(function () { setTimeout(open, 120); });
    setTimeout(open, 3500);
  })();

  /* FLIP one overlay element onto its counterpart in the page. */
  function fly(from, to, D, ease) {
    if (!from || !to) { if (from) from.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); return; }
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    var dx = b.left - a.left, dy = b.top - a.top;
    var s = to.classList.contains('role-logo') ? b.width / a.width : 1;
    from.style.transformOrigin = '0 0';
    from.animate([
      { transform: 'none' },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')' }
    ], { duration: D, easing: ease, fill: 'forwards' });
  }

  /* ══ Charge ring ══════════════════════════════════ */
  var ring = null;
  function showRing(x, y, p) {
    if (!ring) {
      ring = doc.createElement('div');
      ring.className = 'portal-ring';
      ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML = '<svg viewBox="0 0 44 44"><circle class="bg" cx="22" cy="22" r="19"/>' +
        '<circle class="fg" cx="22" cy="22" r="19" pathLength="100"/></svg><span>Enter</span>';
      doc.body.appendChild(ring);
    }
    ring.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    ring.style.setProperty('--p', p.toFixed(3));
    ring.classList.add('on');
  }
  function hideRing() { if (ring) ring.classList.remove('on'); }

  /* ══ Wiring ═══════════════════════════════════════ */
  function plainClick(e) { return !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey); }
  function bind(link, originOf, label) {
    if (link.dataset.portal) return;
    link.dataset.portal = '1';
    link.addEventListener('click', function (e) {
      if (!plainClick(e)) return;
      e.preventDefault();
      leave(link.href, originOf ? originOf(link) : link, label, link);
    });
  }
  function rowBar(row) { return $('.tl-bar', row) || row; }

  function charge(row) {
    if (row.dataset.charge) return;
    row.dataset.charge = '1';
    var meter = doc.createElement('span');
    meter.className = 'tl-charge';
    meter.setAttribute('aria-hidden', 'true');
    row.appendChild(meter);
    var pop = $('.tl-pop');
    var p = 0, last = 0, over = false, moved = false, since = 0, raf = null, mx = 0, my = 0;

    function frame(now) {
      var dt = last ? Math.min(64, now - last) : 16;
      last = now;
      if (over && moved && now - since > GRACE_MS) p = Math.min(1, p + dt / CHARGE_MS);
      else if (!over) p = Math.max(0, p - dt / 260);
      /* Eased for the eye; the timing stays linear. */
      var v = p < 1 ? 1 - Math.pow(1 - p, 1.6) : 1;
      row.style.setProperty('--charge', v.toFixed(3));
      if (pop) pop.style.setProperty('--charge', v.toFixed(3));
      row.classList.toggle('charging', p > 0);
      if (over && p > 0) showRing(mx, my, v); else if (!over) hideRing();
      if (p >= 1) { raf = null; enter(); return; }
      if (p > 0 || over) raf = requestAnimationFrame(frame);
      else { raf = null; last = 0; row.classList.remove('charging'); }
    }
    function kick() { if (raf === null) { last = 0; raf = requestAnimationFrame(frame); } }
    function enter() {
      over = false;
      row.classList.add('entering');
      leave(row.href, rowBar(row), null, row);
    }

    row.addEventListener('mouseenter', function (e) {
      over = true; moved = false; mx = e.clientX; my = e.clientY;
      prefetch(row.href); loadRoles(new URL(row.href, location.href));
      kick();
    });
    row.addEventListener('mousemove', function (e) {
      if (!moved) since = performance.now();
      moved = true; mx = e.clientX; my = e.clientY;
    });
    row.addEventListener('mouseleave', function () { over = false; moved = false; kick(); });
    /* Scrolling or the wheel means reading, not choosing. */
    window.addEventListener('wheel', function () { if (over) { moved = false; p = Math.max(0, p - 0.25); } }, { passive: true });
  }

  var prefetched = {};
  function prefetch(href) {
    var u = new URL(href, location.href); u.search = ''; u.hash = '';
    if (prefetched[u.href]) return;
    prefetched[u.href] = 1;
    var l = doc.createElement('link'); l.rel = 'prefetch'; l.href = u.href; doc.head.appendChild(l);
  }

  /* ══ Scrub ════════════════════════════════════════
     Axis: Mar 2024 – Dec 2026, 34 months (the same span index.html uses
     to place the bars). */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SPAN = 34, START = 2024 * 12 + 2;
  function scrub(fig) {
    if (!fine || fig.dataset.scrub) return;
    fig.dataset.scrub = '1';
    var line = doc.createElement('span');
    line.className = 'tl-scrub';
    line.setAttribute('aria-hidden', 'true');
    line.innerHTML = '<b></b>';
    fig.appendChild(line);
    var lbl = line.firstChild;
    var rows = $$('.tl-row', fig).map(function (r) {
      var bar = $('.tl-bar', r), cs = bar && bar.getAttribute('style') || '';
      var s = /--s:\s*([\d.]+)/.exec(cs), e = /--e:\s*([\d.]+)/.exec(cs);
      return { el: r, s: s ? +s[1] : -1, e: e ? +e[1] : -1 };
    });
    var raf = null, ev = null;
    function draw() {
      raf = null;
      var track = $('.tl-row .tl-track', fig);
      if (!track || !ev) return;
      var f = fig.getBoundingClientRect(), tr = track.getBoundingClientRect();
      var x = ev.clientX - tr.left;
      if (x < 0 || x > tr.width) { off(); return; }
      var pct = x / tr.width * 100;
      var m = Math.min(SPAN - 1, Math.floor(pct / 100 * SPAN)) + START;
      lbl.textContent = MONTHS[m % 12] + ' ' + Math.floor(m / 12);
      line.style.transform = 'translateX(' + (tr.left - f.left + x) + 'px)';
      line.classList.add('on');
      rows.forEach(function (r) { r.el.classList.toggle('in-span', pct >= r.s && pct <= r.e); });
    }
    function off() {
      line.classList.remove('on');
      rows.forEach(function (r) { r.el.classList.remove('in-span'); });
    }
    fig.addEventListener('mousemove', function (e) { ev = e; if (raf === null) raf = requestAnimationFrame(draw); });
    fig.addEventListener('mouseleave', function () { ev = null; off(); });
  }

  function wire() {
    var page = doc.body.dataset.page || 'home';
    if (page === 'home') {
      $$('.tline .tl-row').forEach(function (row) {
        bind(row, rowBar);
        if (fine) charge(row);
      });
      $$('.imp[href*="role.html"]').forEach(function (a) { bind(a); });
      $$('.tl-more a[href$="roles.html"]').forEach(function (a) { bind(a, null, 'Every role, in full'); });
    } else if (page === 'role') {
      $$('#role-nav a').forEach(function (a) { bind(a); });
      $$('.role-head .post-back a').forEach(function (a) { bind(a, null, 'Experience'); });
    } else if (page === 'roles') {
      $$('.role-open').forEach(function (a) { bind(a, function (l) { return l.closest('.quest-card') || l; }); });
    }
    $$('.tline').forEach(scrub);
  }

  wire();
  /* Career trace links on role pages (js/trace.js) appear after load. */
  doc.addEventListener('trace:ready', function () {
    $$('#role-trace a.ctr-node').forEach(function (a) { bind(a, null, a.querySelector('.n').textContent); });
  });
  /* Warm the role facts so a click that never hovered still names its role. */
  (function () {
    var any = $('a[href*="role.html?r="]');
    if (!any) return;
    var warm = function () { loadRoles(new URL(any.href, location.href)); };
    if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2500 }); else setTimeout(warm, 1200);
  })();
  /* The role page builds its content after this script runs. */
  doc.addEventListener('role:ready', wire);
  /* The all-roles page adds its "Full page" links in js/role.js, which
     runs before this, so they are already there. */
})();
