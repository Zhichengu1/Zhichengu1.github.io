/* Blog post list — the one file to edit when you publish.

   To add a post:
     1. Copy blog/_template.html to blog/<slug>.html and write the post.
     2. Add an entry below (newest first). `slug` must match the file name.
     3. Leave `draft: true` while you write. Drafts show only when you view
        the site locally (localhost or a file opened from disk) or with
        ?drafts in the URL; set `draft: false` to publish.

   The home page's Writing section and the blog index both read this list.
   While it has no published posts, the public site hides the Writing
   section and the blog index shows a short "first notes coming" line.

   Fields
     slug     file name without .html
     title    post title
     date     YYYY-MM-DD
     summary  one or two sentences for the cards
     tags     a few short topic labels
     minutes  reading time (≈ words / 220)
     draft    true until you publish */
window.BLOG_POSTS = [
  {
    slug: 'building-this-site',
    title: 'How this site is built: no framework, one signal colour',
    date: '2026-12-05',
    summary: 'The design rules, motion rules and data-driven diagrams behind this portfolio, and why it ships as plain HTML, CSS and JavaScript.',
    tags: ['Frontend', 'CSS', 'Accessibility'],
    minutes: 5,
    draft: true
  }
];

/* Shared helpers for the pages that list posts. */
window.Blog = (function () {
  'use strict';
  var h = location.hostname;
  var showDrafts = h === '' || h === 'localhost' || h === '127.0.0.1' ||
                   /[?&]drafts\b/.test(location.search);
  function visible() {
    return (window.BLOG_POSTS || [])
      .filter(function (p) { return showDrafts || !p.draft; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }
  function fmtDate(iso) {
    var d = new Date(iso + 'T12:00:00');
    return isNaN(d) ? iso : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* One post card. `base` is the path from the page to /blog/. */
  function card(p, base) {
    return '<li><a class="post-card' + (p.draft ? ' is-draft' : '') + '" href="' + base + esc(p.slug) + '.html">' +
      '<span class="pc-meta"><time datetime="' + esc(p.date) + '">' + esc(fmtDate(p.date)) + '</time>' +
      '<span>' + esc(p.minutes || 1) + ' min read</span>' +
      (p.draft ? '<span class="pc-draft">Draft</span>' : '') + '</span>' +
      '<span class="pc-title">' + esc(p.title) + '</span>' +
      '<span class="pc-sum">' + esc(p.summary) + '</span>' +
      '<span class="pc-tags">' + (p.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</span>' +
      '<span class="pc-go">Read<i class="fas fa-arrow-right" aria-hidden="true"></i></span>' +
      '</a></li>';
  }
  return { visible: visible, card: card, fmtDate: fmtDate, esc: esc, showDrafts: showDrafts };
})();
