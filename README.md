# Zhicheng Yu — portfolio

Personal site served by GitHub Pages at <https://zhichengu1.github.io/>.
Plain HTML, CSS and JavaScript — no framework, no build step, no dependencies
beyond Google Fonts and Font Awesome from a CDN.

## Run it locally

Open `index.html` in a browser, or serve the folder so links behave exactly as
they do online:

```sh
python -m http.server 8000   # then visit http://localhost:8000
```

## Layout

```
index.html            Home page markup (content lives here)
css/                  Home page styles, loaded in this order:
  tokens.css            colours, fonts, timing — every value the rest uses
  base.css              reset, element defaults, utilities
  background.css        animated wallpaper behind the page
  chrome.css            nav, progress bar, footer, page fade
  components.css        panels, buttons, tags, card layers, section headers
  hero.css              intro: name, recruiter brief, scroll cue
  experience.css        timeline, role list, detail side pane
  flows.css             data-flow diagram styling
  projects.css          project grid and cards
  skills-contact.css    contact block (the skills-table rules are unused since
                        that section was removed)
  polish.css            refinement layer: readability, hover/focus states,
                        motion timing (remove its <link> to roll it back)
  motion.css            motion layer: radar sweep,
                        magnetic buttons, tilt, hero letters, live timeline bar
  blog.css              post cards, blog index and article styles
  circuit.css           circuit-board background canvas (with js/circuit.js)
  front.css             front-page layer: hero bug hunt, cursor light on About/Contact cards
  fun.css               fun layer: effects canvas, toast, icons that act out
                        their meaning, photo glitch
  portal.css            portal layer: timeline charge ring, month scrub, and the
                        shutter transition into / out of role pages
  print.css             print / save-as-PDF layout (always last)
js/                   Home page behaviour, loaded in this order:
  blog-home.js          home Blog section from blog/posts.js (runs before site.js)
  site.js               shared flags (window.Site), nav, scroll, reveal
  cards.js              card hover layers, "Details" pins, expand-all
  skills.js             tag skill filter (exposes Site.skills)
  flows.js              data-flow diagram DATA and renderer
  experience.js         rail, hover-driven detail pane, timeline popover
  circuit.js            circuit-board background (every page), decoration only:
                        power-on draw-in, a few slow pulses, a small self-playing
                        pattern every 10–16 s, soft cursor spotlight
  motion.js             border light, magnetic buttons, card
                        tilt, hero letter split (remove with css/motion.css)
  front.js              hero bug hunt (click-to-squash pixel bugs), card light,
                        nav decode, time-on-page (remove with css/front.css)
  fun.js                hopping/scattering hero letters, escaped bug, typed
                        easter eggs ("hire", "bug") (remove with css/fun.css)
  trace.js              role pages: career trace, a circuit line on a year axis with
                        every role as a pad, this one lit (with css/trace.css)
  portal.js             hover-to-enter on the timeline and the animated page
                        transition to role pages (also on work/*.html). Remove
                        with css/portal.css and the inline `portal` <head> snippet
blog/                 Blog: posts.js (post list), index.html, _template.html,
                      one .html file per post; js/blog.js powers these pages
work/roles.html       Every role card (the source for role pages)
work/role.html        One page per role, built by js/role.js from the home page's
                      cards (css/role.css)
project.html          All-projects archive
Goodhub.html          GoodHub case study
Moodify.html          Moodify case study
css/case-study.css    styles for both case studies (one shared file)
css/archive.css       styles for project.html
js/case-study.js      behaviour for both case studies
js/archive.js         behaviour for project.html
download.png          portrait; also the link-preview image
img/logos/            company logos for the role cards and timeline (shown on
                      white tiles; add one per role as .co-logo + .tl-logo)
```

Scripts are plain (non-module) files, so the site also works when opened
straight from disk. Order matters only in that `site.js` comes first and
`skills.js` comes before `experience.js`.

## Common edits

**Add or change a role** — in `index.html`, each role is an
`<article class="quest" id="role-…" data-short="…">` inside `#quest-list`.
Copy an existing one. `data-short` is the role's short name.
Role cards live in `work/roles.html` (the full list, linked from under the
home timeline), not on the home page. Each role's page
(`work/role.html?r=<id>`, where `<id>` is the part after `role-`) is built
automatically from its card there. Then add a matching row to the home
timeline (`figure.tline`), linked as
`href="work/role.html?r=<id>" data-role="role-<id>"`, and update its `--s`
and `--e` (percent of the timeline axis). Role pages and the timeline
previews read `roles.html` with `fetch`, so they need the site to be served.

**Add or change a project** — `index.html`, `<article class="mission" id="proj-…" data-short="…">`
inside `.missions-grid`. Add `feature` to the class to make a card full width.
The home page currently shows only Summa; every project is listed on
`project.html`.

**Write a blog post** — copy `blog/_template.html` to `blog/<slug>.html`,
replace the `[bracketed]` values and the body, then add an entry to
`blog/posts.js` with the same `slug`. Keep `draft: true` while writing: drafts
show only locally (localhost or opened from disk) or with `?drafts` in the URL.
Set `draft: false` to publish. While no post is published, the public home page
hides its Blog section (and renumbers the sections after it) and the nav's Blog
link goes to the blog index.

**Edit a data-flow diagram** — never edit SVG. Diagrams are data in
`js/flows.js` (`FLOWS`), drawn into any element with `data-flow="<key>"`.
Each node is `[label, value]`; edges join nodes by their 1-based position
(`[from, to]`, or `[from, to, 'dash']` for a dashed check/loop). The numbered
"How the data flows" steps beside a diagram are plain HTML next to it.

**Change a colour, font or timing** — `css/tokens.css` only. The page has
exactly one accent colour, `--sig`; it means *live, measured or actionable*.
If you change a text colour, re-check contrast against all four background
steps (the page claims WCAG AA).

## Conventions

- **Type:** sans for anything read as language, mono for anything read as data
  (labels, dates, tags, figures), the serif italic only for the accent word in
  a display heading.
- **Motion:** animate `transform` and `opacity` only. Every effect has a
  `prefers-reduced-motion` fallback. Entrances *fail open*: the resting style
  is the finished state, and animation only runs once JS adds `.visible`, so
  if scripts fail nothing is left hidden.
- **Hover:** shared timing tokens (`--t-in` fast, `--t-out` slow); only things
  you can act on lift or move.
- **No-JS honesty:** tags, skill rows and tabs are plain text in the markup and
  become buttons only once the script that powers them has loaded.
- **Class names** such as `quest`, `mission` and `sidequest` are historical
  (roles, projects, in-progress project). They are kept because the scripts
  depend on them.
- **Each fact once:** before adding a block, check the fact isn't already
  stated elsewhere on the page.
