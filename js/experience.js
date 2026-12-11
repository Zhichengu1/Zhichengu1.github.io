/* Experience section on the home page: the timeline. Each bar links to
   its role page (work/role.html?r=<id>); on hover a short preview of the
   role opens under the bar. */
(function () {
  'use strict';

  /* ══ Timeline popover ═════════════════════════════
     Built once per hover from the role card the row points at. The cards
     live in work/roles.html (the single source for every role), fetched
     once in the background, so the popover can never disagree with the
     role pages. Opened from disk the fetch is blocked; the bars still
     link to the role pages, there is just no preview. Same hover-intent idea as the cards: a short dwell before it
     opens so a cursor sweeping down the chart doesn't strobe it, and a
     moment's grace before it closes so moving between bars swaps the
     content instead of blinking. */
  (function () {
    var fig = document.querySelector('.tline');
    if (!fig) return;
    var rows = [].slice.call(fig.querySelectorAll('.tl-row'));
    var hoverOK = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var pop = document.createElement('div');
    pop.className = 'tl-pop';
    pop.setAttribute('aria-hidden', 'true');
    fig.appendChild(pop);
    var openT = null, closeT = null, current = null;

    /* The role cards, fetched once. Logo paths in roles.html are relative
       to work/, so they are rebased to this page. */
    var src = null, loading = null;
    function source() {
      if (!loading) {
        loading = fetch('work/roles.html')
          .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
          .then(function (html) {
            src = new DOMParser().parseFromString(html, 'text/html');
            src.querySelectorAll('img[src^="../"]').forEach(function (i) { i.setAttribute('src', i.getAttribute('src').slice(3)); });
          })
          .catch(function () { src = null; });
      }
      return loading;
    }
    if ('requestIdleCallback' in window) requestIdleCallback(source, { timeout: 3000 });
    else setTimeout(source, 1500);

    function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }

    function fill(row) {
      var q = src && src.getElementById(row.getAttribute('data-role') || '');
      var card = q && q.querySelector('.quest-card');
      if (!card) return false;
      pop.innerHTML = '';
      var meta = document.createElement('div'); meta.className = 'tp-meta';
      var d = document.createElement('span'); d.className = 'd'; d.textContent = text(q.querySelector('.quest-date'));
      var t = document.createElement('span'); t.textContent = text(q.querySelector('.quest-type'));
      meta.appendChild(d); meta.appendChild(t); pop.appendChild(meta);
      var h = document.createElement('p'); h.className = 'tp-title'; h.textContent = text(card.querySelector('.quest-title'));
      var lg = card.querySelector('.co-logo');
      if (lg) h.insertBefore(lg.cloneNode(true), h.firstChild);
      pop.appendChild(h);
      var o = document.createElement('p'); o.className = 'tp-org'; o.textContent = text(card.querySelector('.quest-giver'));
      pop.appendChild(o);
      var b = card.querySelector('.quest-brief strong');
      if (b) { var bp = document.createElement('p'); bp.className = 'tp-brief'; bp.textContent = text(b); pop.appendChild(bp); }
      var lis = card.querySelectorAll('.objectives li');
      if (lis.length) {
        var ul = document.createElement('ul'); ul.className = 'tp-list';
        /* Cloned rather than re-typed so the <strong>/<mark> emphasis
           on figures and tools carries over. */
        [].forEach.call(lis, function (li) {
          var c = document.createElement('li'); c.innerHTML = li.innerHTML; ul.appendChild(c);
        });
        pop.appendChild(ul);
      }
      var hint = document.createElement('p'); hint.className = 'tp-hint'; hint.textContent = 'Keep resting to enter · or click';
      pop.appendChild(hint);
      return true;
    }

    function place(row) {
      var f = fig.getBoundingClientRect();
      var bar = row.querySelector('.tl-bar').getBoundingClientRect();
      var r = row.getBoundingClientRect();
      var w = pop.offsetWidth, hgt = pop.offsetHeight;
      var cx = bar.left + bar.width / 2 - f.left;
      var left = Math.max(12, Math.min(cx - w / 2, f.width - w - 12));
      /* Below the row by default; above it when there isn't room
         in the viewport underneath. */
      var below = r.bottom + hgt + 16 < window.innerHeight || r.top - hgt - 16 < 0;
      var top = below ? r.bottom - f.top + 8 : r.top - f.top - hgt - 8;
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      pop.style.setProperty('--ax', Math.max(14, Math.min(cx - left, w - 14)) + 'px');
      pop.classList.toggle('above', !below);
    }

    function open(row) {
      clearTimeout(closeT);
      if (current === row) return;
      if (!fill(row)) return;
      rows.forEach(function (x) { x.classList.toggle('is-pop', x === row); });
      current = row;
      place(row);
      pop.classList.add('show');
    }
    function close() {
      pop.classList.remove('show');
      rows.forEach(function (x) { x.classList.remove('is-pop'); });
      current = null;
    }

    rows.forEach(function (row) {
      if (hoverOK) {
        row.addEventListener('mouseenter', function () {
          clearTimeout(openT); clearTimeout(closeT);
          /* Already showing one: swap straight away. Cold: dwell. */
          if (current) open(row);
          else openT = setTimeout(function () {
            if (src) open(row);
            else source().then(function () { if (row.matches(':hover')) open(row); });
          }, 140);
        });
        row.addEventListener('mouseleave', function () {
          clearTimeout(openT);
          closeT = setTimeout(close, 180);
        });
        row.addEventListener('click', function () { clearTimeout(openT); close(); });
      }
      /* Keyboard users get the same readout on focus. */
      row.addEventListener('focus', function () { if (row.matches(':focus-visible')) open(row); });
      row.addEventListener('blur', function () { close(); });
    });
    window.addEventListener('scroll', function () { if (current) place(current); }, { passive: true });
    window.addEventListener('resize', function () { if (current) place(current); }, { passive: true });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && current) close(); });
  })();
})();
