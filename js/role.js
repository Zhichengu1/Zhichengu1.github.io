/* Role pages.

   work/roles.html holds every role card — the single source of truth.
   On that page this script adds a "Full page" link to each card.

   On work/role.html?r=<id> it fetches roles.html (the card) and
   ../index.html (the timeline) and builds the full page: header, the
   timeline with this role highlighted, what was done, the data flow, the
   stack, and links to the neighbouring roles. Edit a role in roles.html
   and its page follows.

   Opened from disk (file://) browsers block the fetch, so the page falls
   back to a link to the full list. */
(function () {
  'use strict';
  window.Site = window.Site || {
    reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    finePointer: window.matchMedia('(hover: hover) and (pointer: fine)').matches
  };
  var root = document.getElementById('role-root');

  /* All-roles page: per-card links and the scroll reveal. */
  if (!root) {
    document.querySelectorAll('#quest-list .quest').forEach(function (q) {
      var a = document.createElement('a');
      a.className = 'role-open';
      a.href = 'role.html?r=' + q.id.replace(/^role-/, '');
      a.innerHTML = 'Full page<i class="fas fa-arrow-right" aria-hidden="true"></i>';
      q.querySelector('.quest-card').appendChild(a);
    });
    var els = document.querySelectorAll('.reveal, [data-observe]');
    if ('IntersectionObserver' in window) {
      var ro = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('visible'); ro.unobserve(e.target); } });
      }, { threshold: 0.06 });
      els.forEach(function (el) { ro.observe(el); });
    } else els.forEach(function (el) { el.classList.add('visible'); });

    /* Scroll-linked rail: the fill tracks how far you have read and each
       node latches on as you pass it. All reads happen before any write,
       so a scroll frame costs one layout, not one per card. */
    var qlist = document.getElementById('quest-list');
    var qfill = document.getElementById('quest-fill');
    var qs = qlist ? [].slice.call(qlist.querySelectorAll('.quest')) : [];
    if (qlist && qfill && !Site.reduceMotion) {
      var raf = null;
      var read = function () {
        raf = null;
        var mid = window.innerHeight * 0.55;
        var box = qlist.getBoundingClientRect();
        var tops = qs.map(function (q) { return q.getBoundingClientRect().top; });
        var p = box.height > 0 ? Math.max(0, Math.min(1, (mid - box.top) / box.height)) : 0;
        qfill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
        qlist.style.setProperty('--p', p.toFixed(4));
        qs.forEach(function (q, i) { q.classList.toggle('passed', tops[i] < mid); });
      };
      var queue = function () { if (raf === null) raf = requestAnimationFrame(read); };
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', queue, { passive: true });
      read();
    }
    return;
  }
  var id = (new URLSearchParams(location.search).get('r') || '').replace(/[^a-z0-9-]/gi, '');

  function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* Paths in the home page are relative to the site root; this page sits
     one folder down. */
  function fixPaths(scope) {
    scope.querySelectorAll('img[src]').forEach(function (img) {
      var s = img.getAttribute('src');
      if (!/^(https?:|data:|\/|\.\.\/)/.test(s)) img.setAttribute('src', '../' + s);
    });
    scope.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (/^#role-/.test(h)) a.setAttribute('href', 'role.html?r=' + h.slice(6));
      else if (/^work\//.test(h)) a.setAttribute('href', h.slice(5));
      else if (/^#/.test(h)) a.setAttribute('href', '../index.html' + h);
    });
  }
  function fail(msg) {
    root.innerHTML = '<div class="role-fail"><p>' + msg + '</p>' +
      '<a class="btn btn-line" href="roles.html' + (id ? '#role-' + esc(id) : '') + '">' +
      'See all roles<i class="fas fa-arrow-right"></i></a></div>';
    root.removeAttribute('aria-busy');
    document.dispatchEvent(new CustomEvent('role:ready'));
  }

  if (!id) return fail('No role was chosen.');

  function get(url) {
    return fetch(url, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) { return new DOMParser().parseFromString(html, 'text/html'); });
  }
  Promise.all([get('roles.html'), get('../index.html').catch(function () { return null; })])
    .then(function (docs) {
      var src = docs[0], home = docs[1];
      var roles = [].slice.call(src.querySelectorAll('#quest-list .quest'));
      var art = src.getElementById('role-' + id);
      if (!art) return fail('That role could not be found.');
      build(home, roles, art);
    })
    .catch(function () {
      fail('This page assembles itself from the full role list, which your browser blocks when the site is opened straight from disk. Serve the folder (python -m http.server) or view the live site.');
    });

  function build(home, roles, art) {
    var card = art.querySelector('.quest-card');
    var idx = roles.indexOf(art);
    var titleA = card.querySelector('.quest-title a');
    var title = text(card.querySelector('.quest-title'));
    var giver = card.querySelector('.quest-giver');
    var company = giver ? text(giver.firstChild) : '';
    var place = giver && giver.querySelector('span') ? text(giver.querySelector('span')).replace(/^·\s*/, '') : '';
    var date = text(art.querySelector('.quest-date'));
    var types = [].map.call(art.querySelectorAll('.quest-type'), function (t) {
      return '<span class="role-type' + (t.classList.contains('active') ? ' live' : '') + '">' + esc(text(t)) + '</span>';
    }).join('');
    var logo = card.querySelector('.co-logo img');
    var briefIcon = card.querySelector('.quest-brief i');
    var brief = text(card.querySelector('.quest-brief strong'));

    document.title = title + ' · ' + (company || art.dataset.short || '') + ' — Zhicheng Yu';
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', title + ' at ' + company + ' (' + date + '): ' + brief);

    var h = '';
    h += '<header class="role-head reveal">';
    h += '<p class="post-back"><a href="../index.html#experience"><i class="fas fa-arrow-left" aria-hidden="true"></i>Experience</a></p>';
    h += '<div class="role-id">';
    if (logo) h += '<span class="co-logo role-logo"><img src="' + esc(logo.getAttribute('src')) + '" alt="" width="72" height="72"></span>';
    h += '<div><p class="role-meta"><span class="role-idx">' + String(idx + 1).padStart(2, '0') + ' / ' + String(roles.length).padStart(2, '0') + '</span>' +
         '<span>' + esc(date) + '</span>' + types + '</p>';
    h += '<h1>' + esc(title) + '</h1>';
    h += '<p class="role-org">' + esc(company) + (place ? ' <span>· ' + esc(place) + '</span>' : '') +
         (titleA ? ' <a href="' + esc(titleA.getAttribute('href')) + '" target="_blank" rel="noopener">Website<i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i></a>' : '') + '</p>';
    h += '</div></div>';
    if (brief) h += '<div class="quest-brief role-brief">' + (briefIcon ? briefIcon.outerHTML : '') + '<div><strong>' + esc(brief) + '</strong></div></div>';
    h += '</header>';

    h += '<section class="ctr reveal" id="role-trace" aria-label="Career trace"></section>';

    h += '<div class="role-body">';
    h += '<section class="role-main reveal" aria-labelledby="did-h"><h2 class="role-h" id="did-h">What I did</h2><div id="role-did"></div>' +
         '<h2 class="role-h">' + esc(text(card.querySelector('.reward-label')) || 'Tech stack') + '</h2><div id="role-stack"></div></section>';
    h += '<section class="role-flow panel reveal" id="role-flow" aria-label="Data flow"></section>';
    h += '</div>';
    h += '<nav class="post-nav role-nav" id="role-nav" aria-label="Other roles"></nav>';
    root.innerHTML = h;

    /* What I did + stack: cloned so the emphasis markup carries over. */
    var obj = card.querySelector('.objectives');
    var did = document.getElementById('role-did');
    if (obj) did.appendChild(document.importNode(obj, true));
    else did.innerHTML = '<p class="qp-none">Details for this role are coming soon.</p>';
    var stack = card.querySelector('.rewards');
    if (stack) document.getElementById('role-stack').appendChild(document.importNode(stack, true));

    /* Data flow: the same markup the home page renders from js/flows.js. */
    var flow = card.querySelector('.qflow');
    var flowEl = document.getElementById('role-flow');
    if (flow) {
      var f = document.importNode(flow, true);
      var lbl = f.querySelector('.obj-label:not(.qf-label)');
      if (lbl) lbl.textContent = flow.getAttribute('data-title') || 'Data flow';
      flowEl.appendChild(f);
    } else {
      flowEl.remove();
      document.querySelector('.role-body').classList.add('solo');
    }

    /* Career trace (js/trace.js): every role's dates, type and logo. */
    window.RoleTrace = {
      here: id,
      roles: roles.map(function (a) {
        var c = a.querySelector('.quest-card'), img = c && c.querySelector('.co-logo img');
        var ty = [].map.call(a.querySelectorAll('.quest-type'), text).join(' ').toLowerCase();
        return {
          id: a.id.replace(/^role-/, ''), name: a.dataset.short || text(c && c.querySelector('.quest-giver')),
          date: text(a.querySelector('.quest-date')), logo: img ? img.getAttribute('src') : '',
          type: /fellow/.test(ty) ? 'fellow' : /teach/.test(ty) ? 'teach' : 'intern'
        };
      })
    };

    /* Neighbouring roles: the list runs newest first. */
    var nav = document.getElementById('role-nav');
    function link(a, cls, k) {
      var c = a.querySelector('.quest-card');
      return '<a class="' + cls + '" href="role.html?r=' + esc(a.id.replace(/^role-/, '')) + '"><span class="k">' + k + '</span>' +
        '<span class="t">' + esc(text(c.querySelector('.quest-title'))) + ' · ' + esc(a.dataset.short || '') + '</span></a>';
    }
    var navHtml = '';
    if (roles[idx + 1]) navHtml += link(roles[idx + 1], '', '← Earlier role');
    if (roles[idx - 1]) navHtml += link(roles[idx - 1], 'next', 'Later role →');
    if (navHtml) nav.innerHTML = navHtml; else nav.remove();

    fixPaths(root);
    root.removeAttribute('aria-busy');

    /* Reveal, then draw the diagram and wire tags/cursor/background. */
    /* Arriving through the portal (js/portal.js), the rest of the page
       waits for the screen to open onto the heading. */
    var rv = root.querySelectorAll('.reveal');
    var base = document.documentElement.classList.contains('portal-landing') ? 0.38 : 0;
    rv.forEach(function (el, i) {
      el.style.setProperty('--d', (base + i * 0.07).toFixed(2) + 's');
      requestAnimationFrame(function () { el.classList.add('visible'); });
    });
    document.dispatchEvent(new CustomEvent('role:ready'));
    ['../js/flows.js'].forEach(function (src) {
      var s = document.createElement('script'); s.src = src; document.body.appendChild(s);
    });
  }
})();
