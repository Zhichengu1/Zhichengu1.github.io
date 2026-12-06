/* Blog pages (blog/index.html and every post). Loaded after blog/posts.js
   and before js/cursor.js and js/motion.js, which read window.Site.

   Index: renders the post list and a tag filter.
   Post:  reading progress bar, table of contents from the h2s, copy
          buttons on code blocks, previous/next links, draft banner.
   Both:  mobile menu, nav border on scroll, scroll reveal. */
(function () {
  'use strict';
  var Site = window.Site = window.Site || {
    reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    finePointer: window.matchMedia('(hover: hover) and (pointer: fine)').matches
  };
  var B = window.Blog;

  /* ── Nav ─────────────────────────────────────── */
  var nav = document.getElementById('nav');
  var links = document.getElementById('nav-links');
  var toggle = document.getElementById('nav-toggle');
  function onScrollNav() { if (nav) nav.classList.toggle('scrolled', window.scrollY > 10); }
  window.addEventListener('scroll', onScrollNav, { passive: true });
  onScrollNav();
  if (toggle && links) {
    toggle.setAttribute('aria-controls', 'nav-links');
    toggle.setAttribute('aria-expanded', 'false');
    var setMenu = function (open) {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      var i = toggle.querySelector('i'); if (i) i.className = open ? 'fas fa-xmark' : 'fas fa-bars';
    };
    toggle.addEventListener('click', function () { setMenu(!links.classList.contains('open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); toggle.focus(); }
    });
  }

  /* ── Reveal (fails open: no observer, everything shows) ── */
  var rv = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('visible'); ro.unobserve(e.target); } });
    }, { threshold: 0.06 });
    rv.forEach(function (el) { ro.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('visible'); });

  /* ── Index ───────────────────────────────────── */
  var list = document.getElementById('blog-list');
  if (list && B) {
    var posts = B.visible();
    var filterEl = document.getElementById('tag-filter');
    var countEl = document.getElementById('blog-count');
    if (!posts.length) {
      list.outerHTML = '<p class="blog-empty"><b>// first notes coming soon</b> — write-ups on what I build and learn will appear here.</p>';
      if (filterEl) filterEl.remove();
    } else {
      var active = null;
      var draw = function () {
        var shown = posts.filter(function (p) { return !active || (p.tags || []).indexOf(active) > -1; });
        list.innerHTML = shown.map(function (p) { return B.card(p, ''); }).join('');
        if (countEl) countEl.textContent = shown.length + (shown.length === 1 ? ' post' : ' posts');
      };
      if (filterEl) {
        var tags = [];
        posts.forEach(function (p) { (p.tags || []).forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
        if (tags.length < 2 || posts.length < 3) filterEl.remove();   /* not worth it for a short list */
        else {
          filterEl.innerHTML = ['All'].concat(tags).map(function (t, i) {
            return '<button type="button" aria-pressed="' + (i === 0) + '" data-tag="' + B.esc(i ? t : '') + '">' + B.esc(t) + '</button>';
          }).join('');
          filterEl.addEventListener('click', function (e) {
            var b = e.target.closest('button'); if (!b) return;
            active = b.dataset.tag || null;
            filterEl.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            draw();
          });
        }
      }
      draw();
    }
  }

  /* ── Post ────────────────────────────────────── */
  var article = document.querySelector('.prose');
  if (!article) return;

  /* Reading progress: how far through the article body, not the page. */
  var bar = document.querySelector('.read-progress');
  if (bar && !Site.reduceMotion) {
    var raf = null;
    var upd = function () {
      raf = null;
      var r = article.getBoundingClientRect();
      var total = r.height - window.innerHeight * 0.6;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
      bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    };
    window.addEventListener('scroll', function () { if (raf === null) raf = requestAnimationFrame(upd); }, { passive: true });
    upd();
  }

  /* Table of contents from the h2s; each heading gets a stable id. */
  var toc = document.getElementById('toc-list');
  var heads = [].slice.call(article.querySelectorAll('h2'));
  if (toc && heads.length > 1) {
    heads.forEach(function (h) {
      if (!h.id) h.id = h.textContent.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      var li = document.createElement('li');
      li.innerHTML = '<a href="#' + h.id + '">' + B.esc(h.textContent) + '</a>';
      toc.appendChild(li);
    });
    if ('IntersectionObserver' in window) {
      var tl = toc.querySelectorAll('a');
      var to = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          tl.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); });
        });
      }, { rootMargin: '-20% 0px -70% 0px' });
      heads.forEach(function (h) { to.observe(h); });
    }
  } else if (toc) {
    var aside = toc.closest('.toc'); if (aside) aside.remove();
  }

  /* Copy buttons on code blocks. */
  article.querySelectorAll('pre').forEach(function (pre) {
    if (!navigator.clipboard) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'copy-code'; btn.textContent = 'Copy';
    btn.addEventListener('click', function () {
      var code = pre.querySelector('code') || pre;
      navigator.clipboard.writeText(code.innerText).then(function () {
        btn.textContent = 'Copied'; btn.classList.add('done');
        setTimeout(function () { btn.textContent = 'Copy'; btn.classList.remove('done'); }, 1600);
      });
    });
    pre.appendChild(btn);
  });

  /* Previous / next, from the post list, and a draft banner. */
  var slug = document.body.getAttribute('data-slug');
  if (B && slug) {
    var all = B.visible(), i = -1;
    all.forEach(function (p, n) { if (p.slug === slug) i = n; });
    var me = (window.BLOG_POSTS || []).filter(function (p) { return p.slug === slug; })[0];
    if (me && me.draft) {
      var head = document.querySelector('.post-head');
      if (head) head.insertAdjacentHTML('beforeend', '<p class="draft-banner">Draft — visible only locally or with ?drafts. Set draft: false in blog/posts.js to publish.</p>');
    }
    var pn = document.getElementById('post-nav');
    if (pn && i > -1) {
      var newer = all[i - 1], older = all[i + 1], html = '';
      if (older) html += '<a href="' + B.esc(older.slug) + '.html"><span class="k">← Previous</span><span class="t">' + B.esc(older.title) + '</span></a>';
      if (newer) html += '<a class="next" href="' + B.esc(newer.slug) + '.html"><span class="k">Next →</span><span class="t">' + B.esc(newer.title) + '</span></a>';
      if (html) pn.innerHTML = html; else pn.remove();
    } else if (pn) pn.remove();
  }
})();
