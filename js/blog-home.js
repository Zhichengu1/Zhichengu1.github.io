/* Home page Blog section. Runs before js/site.js so the section, the
   numbering and the nav are final before site.js wires up scrollspy and
   the section map.

   - Posts to show (published, or drafts when viewed locally): render the
     three newest as cards.
   - None: remove the section, renumber the sections after it, and send the
     nav's Blog link to the blog index instead of a missing anchor. */
(function () {
  'use strict';
  var section = document.getElementById('writing');
  var list = document.getElementById('post-list');
  if (!section || !list || !window.Blog) return;
  var posts = Blog.visible();

  if (posts.length) {
    list.innerHTML = posts.slice(0, 3).map(function (p) { return Blog.card(p, 'blog/'); }).join('');
    var count = document.getElementById('post-count');
    if (count) count.textContent = posts.length + (posts.length === 1 ? ' post' : ' posts');
    return;
  }

  section.remove();
  var bgz = document.querySelector('.bg-zone[data-zone="writing"]');
  if (bgz) bgz.remove();
  var mark = document.querySelector('.smap a[data-sec="writing"]');
  if (mark) mark.remove();
  var link = document.querySelector('[data-blog-link]');
  if (link) link.setAttribute('href', 'blog/index.html');

  /* Renumber: every section index after Projects drops by one. */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  document.querySelectorAll('.section-head[data-idx]').forEach(function (h) {
    var n = parseInt(h.getAttribute('data-idx'), 10);
    if (n > 3) {
      h.setAttribute('data-idx', two(n - 1));
      var idx = h.querySelector('.sec-rule .idx');
      if (idx) idx.textContent = two(n - 1);
    }
  });
  document.querySelectorAll('.smap a b').forEach(function (b) {
    var n = parseInt(b.textContent, 10);
    if (n > 3) b.textContent = two(n - 1);
  });
})();
