/* Circuit board background.

   A board is routed across the screen on a grid: a few labelled chips
   with pins, traces leaving the pins, and free traces (some in parallel
   buses), all straight runs with 45° chamfered turns, pads at the ends
   and vias at some corners. It is decoration only: nothing on it can be
   clicked, and the cursor never changes over it. It runs itself:

   - Power-on: on load the traces draw themselves outward from the hero.
   - Traffic: a few slow, dim pulses travel the traces; one reaching a
     chip lights it and may be relayed out of another pin.
   - Patterns: every 10–16 seconds the board plays a small set piece: a chip
     broadcasts on every pin, a scanner sweeps across firing what it
     crosses, a bus sends synchronised packets, the chips fire in turn
     left to right, pulses converge on a chip, or a burst radiates from a
     point.
   - Spotlight: the board brightens softly around the cursor (visual only).

   It sits behind text people are reading, so it is kept calm on purpose:
   few pulses, slow and dim, and css/circuit.css fades the board down
   behind the central text column.

   The static board is drawn once per resize into an offscreen canvas.
   Reduced motion gets the static board only. Paints into #circuit-field
   inside .bg-fx on every page. Remove the canvas, this file and
   css/circuit.css to roll it back. */
(function () {
  'use strict';
  var cv = document.getElementById('circuit-field');
  if (!cv || !cv.getContext) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var ctx = cv.getContext('2d');

  var W = 0, H = 0, dpr = 1, G = 28;
  var traces = [], chips = [], base = null, lit = null, spot = null, SR = 170;
  var pulses = [], flashes = [];
  var mouse = { x: -1e4, y: -1e4, a: 0, ta: 0 };
  var buses = [], sweep = null, nextPattern = 0, lastPattern = '';
  var raf = null, last = 0, nextSpawn = 0;
  var bootAt = -1, booted = reduce, bootOrigin = { x: 0, y: 0 };

  var SIG = '73, 214, 232', VIO = '167, 150, 255';
  var LABELS = ['API', 'SQL', 'ETL', 'PY', 'TS', 'PG', 'CI/CD', 'REST', 'CPU', 'RAM', 'I/O', 'NEXT'];
  var DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  function rand(a, b) { return a + Math.random() * (b - a); }
  function ri(n) { return (Math.random() * n) | 0; }
  function now() { return performance.now() / 1000; }

  /* ══ Routing ══════════════════════════════════════ */
  function makeTrace(cells, dirs, extra) {
    var pts = [], i;
    for (i = 0; i < cells.length; i++) {
      if (i === 0 || i === cells.length - 1 || dirs[i - 1] !== dirs[i]) pts.push({ x: cells[i][0] * G, y: cells[i][1] * G });
    }
    var len = [0];
    for (i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    var t = { pts: pts, len: len, total: len[len.length - 1], id: traces.length + 1,
              vias: pts.slice(1, -1).filter(function () { return Math.random() < 0.18; }), chip: null };
    for (var k in extra) t[k] = extra[k];
    return t;
  }

  function route() {
    var cols = Math.ceil(W / G) + 1, rows = Math.ceil(H / G) + 1;
    var used = new Uint8Array(cols * rows);
    function inb(c, r) { return c >= 0 && r >= 0 && c < cols && r < rows; }
    function free(c, r) { return inb(c, r) && !used[r * cols + c]; }
    function take(c, r) { if (inb(c, r)) used[r * cols + c] = 1; }
    traces = []; chips = []; buses = [];

    /* Long straight runs, a 45° turn now and then, and a diagonal step
       always followed by a straight one so corners read as chamfers. */
    function walk(c, r, d, steps, script) {
      var cells = [[c, r]], dirs = [];
      take(c, r);
      for (var i = 0; i < steps; i++) {
        var nd = d;
        if (script) { if (i >= script.length) break; nd = script[i]; }
        else if (d % 2 === 1) nd = (d + (Math.random() < 0.5 ? 1 : 7)) % 8;
        else if (i > 1 && Math.random() < 0.16) nd = (d + (Math.random() < 0.5 ? 1 : 7)) % 8;
        var nc = c + DIRS[nd][0], nr = r + DIRS[nd][1];
        if (!free(nc, nr)) break;
        c = nc; r = nr; d = nd; take(c, r); cells.push([c, r]); dirs.push(nd);
      }
      return { cells: cells, dirs: dirs };
    }

    /* Chips first, so traces route round them. */
    var want = W < 640 ? 2 : W < 1100 ? 4 : 6;
    for (var tries = 0; chips.length < want && tries < 80; tries++) {
      var cw = 3 + ri(3), ch = 2 + ri(2);
      var c0 = 3 + ri(Math.max(1, cols - cw - 6)), r0 = 2 + ri(Math.max(1, rows - ch - 4));
      var ok = true;
      for (var r = r0 - 2; r < r0 + ch + 2 && ok; r++) for (var c = c0 - 3; c < c0 + cw + 3; c++) if (!free(c, r)) { ok = false; break; }
      if (!ok) continue;
      for (r = r0 - 1; r <= r0 + ch; r++) for (c = c0 - 1; c <= c0 + cw; c++) take(c, r);
      var chip = { x: c0 * G - G / 2, y: r0 * G - G / 2, w: cw * G, h: ch * G, label: LABELS[ri(LABELS.length)],
                   pins: [], heat: 0 };
      chips.push(chip);
      /* Pins down both long sides, a trace leaving each. */
      for (r = r0; r < r0 + ch; r++) {
        [[c0 - 2, 4, c0 - 1], [c0 + cw + 1, 0, c0 + cw]].forEach(function (side) {
          if (Math.random() < 0.25 || !free(side[0], r)) return;
          var w = walk(side[0], r, side[1], 6 + ri(22));
          if (w.cells.length < 3) return;
          /* Prepend the pin cell so the trace starts at the chip edge. */
          w.cells.unshift([side[2], r]); w.dirs.unshift(side[1]);
          var t = makeTrace(w.cells, w.dirs, { chip: chip });
          traces.push(t); chip.pins.push(t);
        });
      }
    }

    /* Free traces, sometimes as a bus of two or three. */
    var n = Math.round(cols * rows / 9);
    for (var k = 0; k < n; k++) {
      var sc = ri(cols), sr = ri(rows);
      if (!free(sc, sr)) continue;
      var d = ri(4) * 2;
      var wk = walk(sc, sr, d, 8 + ri(26));
      var main = wk.cells.length >= 5 ? makeTrace(wk.cells, wk.dirs) : null;
      if (main) traces.push(main);
      if (main && wk.cells.length > 8 && Math.random() < 0.3) {
        var group = [main];
        var perp = DIRS[(d + 2) % 8], m = 1 + ri(2);
        for (var j = 1; j <= m; j++) {
          var bc = sc + perp[0] * j, br = sr + perp[1] * j;
          if (!free(bc, br)) continue;
          var bw = walk(bc, br, d, wk.dirs.length, wk.dirs);
          if (bw.cells.length >= 5) { var sib = makeTrace(bw.cells, bw.dirs); traces.push(sib); group.push(sib); }
        }
        if (group.length > 1) buses.push(group);
      }
    }
    traces.forEach(function (t, i) { t.id = i + 1; });
  }

  /* ══ Static layers ════════════════════════════════ */
  function strokeTrace(x, t, upto) {
    x.moveTo(t.pts[0].x, t.pts[0].y);
    for (var i = 1; i < t.pts.length; i++) {
      if (upto !== undefined && t.len[i] > upto) { var p = at(t, upto); x.lineTo(p.x, p.y); return; }
      x.lineTo(t.pts[i].x, t.pts[i].y);
    }
  }
  function chipShape(x, c, a, labelA) {
    x.fillStyle = 'rgba(12, 15, 19, ' + Math.min(0.92, a * 6) + ')';
    x.fillRect(c.x, c.y, c.w, c.h);
    x.strokeStyle = 'rgba(' + SIG + ', ' + a * 1.6 + ')';
    x.lineWidth = 1;
    x.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
    /* Pin stubs from the package edge to each trace. */
    x.beginPath();
    c.pins.forEach(function (p) {
      var s = p.pts[0], ex = s.x < c.x ? c.x : c.x + c.w;
      x.moveTo(ex, s.y); x.lineTo(s.x, s.y);
      x.rect(s.x - 1.5, s.y - 1.5, 3, 3);
    });
    x.stroke();
    /* Pin-1 notch and the part label. */
    x.beginPath(); x.arc(c.x + 7, c.y + 7, 2, 0, Math.PI * 2); x.stroke();
    x.fillStyle = 'rgba(' + SIG + ', ' + labelA + ')';
    x.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(c.label, c.x + c.w / 2, c.y + c.h / 2 + 1);
  }
  function paint(target, alpha, padAlpha, withChips) {
    var x = target.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.strokeStyle = 'rgba(' + SIG + ', ' + alpha + ')';
    x.lineWidth = 1.2;
    x.beginPath();
    traces.forEach(function (t) { strokeTrace(x, t); });
    x.stroke();
    x.strokeStyle = 'rgba(' + SIG + ', ' + padAlpha + ')';
    x.fillStyle = 'rgba(' + SIG + ', ' + padAlpha + ')';
    traces.forEach(function (t) {
      var e = t.pts[t.pts.length - 1];
      x.strokeRect(e.x - 3, e.y - 3, 6, 6);
      if (!t.chip) x.strokeRect(t.pts[0].x - 3, t.pts[0].y - 3, 6, 6);
      t.vias.forEach(function (p) { x.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); });
    });
    if (withChips) chips.forEach(function (c) { chipShape(x, c, alpha, 0.32); });
  }
  function layer() { var c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); return c; }

  function size(first) {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    G = W < 640 ? 24 : 28;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    route();
    base = layer(); paint(base, 0.075, 0.13, true);
    lit = layer(); paint(lit, 0.6, 0.85, false);
    spot = document.createElement('canvas');
    spot.width = spot.height = Math.round(SR * 2 * dpr);
    pulses = []; flashes = []; sweep = null;
    if (first && !reduce) {
      /* Power on from the hero's name if there is one, else from the left. */
      var h = document.querySelector('.hero-name, .role-head h1, h1');
      var r = h ? h.getBoundingClientRect() : null;
      bootOrigin = r && r.bottom > 0 && r.top < H ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: W * 0.25, y: H * 0.4 };
      bootAt = now(); booted = false;
    }
  }

  /* ══ Geometry ═════════════════════════════════════ */
  function at(t, d) {
    d = Math.max(0, Math.min(t.total, d));
    var i = 1;
    while (i < t.len.length - 1 && t.len[i] < d) i++;
    var a = t.pts[i - 1], b = t.pts[i], seg = t.len[i] - t.len[i - 1] || 1, k = (d - t.len[i - 1]) / seg;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }
  /* ══ Pulses ═══════════════════════════════════════
     d runs 0 → total along the direction of travel; rev travels from the
     trace's end back to its start (into the chip, for a pin trace). */
  function fire(t, rev, fast, speed, hot) {
    if (pulses.length > 24) return;
    pulses.push({ tr: t, rev: !!rev, d: 0, v: speed || (fast ? rand(300, 420) : rand(170, 260)), len: rand(60, 100),
                  hot: hot === undefined ? Math.random() < 0.15 : hot });
  }
  function later(fn, ms) { setTimeout(fn, ms); }
  /* Send a pulse along t so that it travels in direction dx (+1 right,
     -1 left) where it can. */
  function fireToward(t, dx, speed, hot) {
    var a = t.pts[0], b = t.pts[t.pts.length - 1];
    fire(t, (b.x - a.x) * dx < 0, true, speed, hot);
  }

  /* ══ Patterns ═════════════════════════════════════
     Set pieces the board plays on its own, one every few seconds. */
  var PATTERNS = {
    broadcast: function () {
      var c = chips.filter(function (k) { return k.pins.length; });
      if (!c.length) return false;
      burstChip(c[ri(c.length)], true);
    },
    sweep: function () {
      var dir = Math.random() < 0.5 ? 1 : -1;
      sweep = { x: dir > 0 ? -10 : W + 10, dir: dir, v: W / 3.2, hit: new Set() };
    },
    bus: function () {
      if (!buses.length) return false;
      var g = buses[ri(buses.length)], dir = Math.random() < 0.5 ? 1 : -1, v = rand(260, 340);
      g.forEach(function (t) { fireToward(t, dir, v, false); });
    },
    heartbeat: function () {
      var list = chips.slice().sort(function (a, b) { return a.x - b.x; });
      if (list.length < 2) return false;
      list.forEach(function (c, i) {
        later(function () { c.heat = 1; if (c.pins.length) fire(c.pins[ri(c.pins.length)], false, false, null, true); }, i * 420);
      });
    },
    converge: function () {
      var c = chips.filter(function (k) { return k.pins.length > 1; });
      if (!c.length) return false;
      var chip = c[ri(c.length)];
      chip.pins.forEach(function (t) { fire(t, true, false, 240, false); });
    },
    burst: function () {
      var x = rand(W * 0.1, W * 0.9), y = rand(H * 0.15, H * 0.85);
      traces.map(function (tr) {
        var a = tr.pts[0], b = tr.pts[tr.pts.length - 1];
        var da = Math.hypot(a.x - x, a.y - y), db = Math.hypot(b.x - x, b.y - y);
        return { tr: tr, d: Math.min(da, db), rev: db < da };
      }).sort(function (p, q) { return p.d - q.d; }).slice(0, 4).forEach(function (n, i) {
        later(function () { fire(n.tr, n.rev, false); }, i * 60);
      });
      flashes.push({ x: x, y: y, t: now(), col: SIG });
    }
  };
  function playPattern() {
    var names = Object.keys(PATTERNS).filter(function (n) { return n !== lastPattern; });
    while (names.length) {
      var n = names.splice(ri(names.length), 1)[0];
      if (PATTERNS[n]() !== false) { lastPattern = n; return; }   /* false: nothing to play it on */
    }
  }

  function pos(p, d) { return at(p.tr, p.rev ? p.tr.total - d : d); }
  function arrive(p, t) {
    var e = pos(p, p.tr.total);
    flashes.push({ x: e.x, y: e.y, t: t, col: p.hot ? VIO : SIG });
    var c = p.tr.chip;
    if (c && p.rev) {
      c.heat = 1;
      /* Relay: the chip passes the data on through another pin. */
      if (Math.random() < 0.4 && c.pins.length > 1) {
        var out = c.pins[ri(c.pins.length)];
        if (out !== p.tr) setTimeout(function () { fire(out, false, false); }, rand(60, 220));
      }
    }
  }
  function burstChip(c, fast) {
    c.heat = 1;
    c.pins.forEach(function (t, i) { setTimeout(function () { fire(t, false, false); }, i * 90); });
  }

  /* ══ Frame ════════════════════════════════════════ */
  function frame() {
    raf = null;
    var t = now(), dt = last ? Math.min(0.05, t - last) : 0.016;
    last = t;
    mouse.a += (mouse.ta - mouse.a) * 0.1;
    ctx.clearRect(0, 0, W, H);

    /* Power-on: each trace draws itself once the front reaches it. */
    if (!booted) {
      var bt = t - bootAt, done = true;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(' + SIG + ', 0.16)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      traces.forEach(function (tr) {
        var s = tr.pts[0], delay = Math.hypot(s.x - bootOrigin.x, s.y - bootOrigin.y) / 1500;
        var k = Math.max(0, Math.min(1, (bt - delay) / 0.45));
        if (k < 1) done = false;
        if (k > 0) strokeTrace(ctx, tr, k * tr.total);
      });
      ctx.stroke();
      chips.forEach(function (c) {
        var delay = Math.hypot(c.x - bootOrigin.x, c.y - bootOrigin.y) / 1500;
        var k = Math.max(0, Math.min(1, (bt - delay) / 0.4));
        if (k < 1) done = false;
        if (k > 0) { ctx.globalAlpha = k; chipShape(ctx, c, 0.075, 0.32); ctx.globalAlpha = 1; if (k > 0.5 && !c.booted) { c.booted = true; c.heat = 1; } }
      });
      if (done) { booted = true; nextSpawn = t + 0.2; nextPattern = t + 1.2; }
    } else ctx.drawImage(base, 0, 0, W, H);

    if (booted) {
      /* Traffic: a trickle, more while scrolling; some heads for chips. */
      /* Kept deliberately calm: it sits behind text people are reading. */
      var cap = W < 640 ? 2 : 4;
      if (t > nextSpawn && pulses.length < cap && traces.length) {
        var tr = traces[ri(traces.length)];
        fire(tr, tr.chip ? true : Math.random() < 0.5, false);
        nextSpawn = t + rand(1.4, 3);
      }
      if (t > nextPattern) { playPattern(); nextPattern = t + rand(10, 16); }

      /* Scanner: a faint vertical line crossing the board, firing each
         trace end it passes. */
      if (sweep) {
        var x0 = sweep.x;
        sweep.x += sweep.dir * sweep.v * dt;
        var lo = Math.min(x0, sweep.x), hi = Math.max(x0, sweep.x);
        traces.forEach(function (tr) {
          if (sweep.hit.has(tr)) return;
          var e = sweep.dir > 0 ? Math.min(tr.pts[0].x, tr.pts[tr.pts.length - 1].x) : Math.max(tr.pts[0].x, tr.pts[tr.pts.length - 1].x);
          if (e >= lo && e < hi) { sweep.hit.add(tr); if (Math.random() < 0.12) fireToward(tr, sweep.dir, rand(260, 340)); }
        });
        var sg = ctx.createLinearGradient(sweep.x - 40 * sweep.dir, 0, sweep.x, 0);
        sg.addColorStop(0, 'rgba(' + SIG + ', 0)'); sg.addColorStop(1, 'rgba(' + SIG + ', 0.04)');
        ctx.fillStyle = sg;
        ctx.fillRect(Math.min(sweep.x, sweep.x - 40 * sweep.dir), 0, 40, H);
        ctx.fillStyle = 'rgba(' + SIG + ', 0.1)'; ctx.fillRect(sweep.x - 0.5, 0, 1, H);
        if (sweep.x < -60 || sweep.x > W + 60) sweep = null;
      }

      /* Spotlight round the cursor. */
      if (mouse.a > 0.02) {
        var s = spot.getContext('2d'), S = SR * dpr;
        s.setTransform(1, 0, 0, 1, 0, 0);
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, spot.width, spot.height);
        s.drawImage(lit, (mouse.x - SR) * dpr, (mouse.y - SR) * dpr, spot.width, spot.height, 0, 0, spot.width, spot.height);
        s.globalCompositeOperation = 'destination-in';
        var g = s.createRadialGradient(S, S, 0, S, S, S);
        g.addColorStop(0, 'rgba(0,0,0,' + (0.6 * mouse.a).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        s.fillStyle = g; s.fillRect(0, 0, spot.width, spot.height);
        ctx.drawImage(spot, mouse.x - SR, mouse.y - SR, SR * 2, SR * 2);
      }

    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    /* Chips glow with heat and cool down. */
    chips.forEach(function (c) {
      c.heat = Math.max(0, c.heat - dt * 0.9);
      if (c.heat > 0.02) {
        ctx.save();
        ctx.shadowColor = 'rgba(' + SIG + ', ' + (0.6 * c.heat) + ')'; ctx.shadowBlur = 10 * c.heat;
        ctx.strokeStyle = 'rgba(' + SIG + ', ' + (0.6 * c.heat).toFixed(3) + ')'; ctx.lineWidth = 1.2;
        ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
        ctx.restore();
        ctx.fillStyle = 'rgba(' + SIG + ', ' + (0.7 * c.heat).toFixed(3) + ')';
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c.label, c.x + c.w / 2, c.y + c.h / 2 + 1);
      }
    });

    pulses = pulses.filter(function (p) {
      p.d += p.v * dt;
      var col = p.hot ? VIO : SIG;
      var N = 8, head = Math.min(p.d, p.tr.total);
      for (var i = 0; i < N; i++) {
        var d0 = head - p.len * (1 - i / N), d1 = head - p.len * (1 - (i + 1) / N);
        if (d1 <= 0) continue;
        var a = pos(p, Math.max(0, d0)), b = pos(p, d1);
        ctx.strokeStyle = 'rgba(' + col + ', ' + (0.05 + 0.4 * (i + 1) / N).toFixed(3) + ')';
        ctx.lineWidth = 1.2 + (i / N) * 1.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      if (p.d < p.tr.total) {
        var h = pos(p, head);
        ctx.fillStyle = 'rgba(' + col + ', 0.15)'; ctx.fillRect(h.x - 4, h.y - 4, 8, 8);
        ctx.fillStyle = p.hot ? '#d9d1ff' : '#d8fbff'; ctx.fillRect(h.x - 1.5, h.y - 1.5, 3, 3);
        return true;
      }
      if (!p.done) { p.done = true; arrive(p, t); }
      return p.d - p.tr.total < p.len;
    });
    flashes = flashes.filter(function (f) {
      var k = (t - f.t) / 0.6;
      if (k >= 1) return false;
      var r = 3 + k * 9;
      ctx.strokeStyle = 'rgba(' + f.col + ', ' + (0.5 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 1;
      ctx.strokeRect(f.x - r, f.y - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(' + f.col + ', ' + (0.6 * (1 - k)).toFixed(3) + ')';
      ctx.fillRect(f.x - 3, f.y - 3, 6, 6);
      return true;
    });
    ctx.globalCompositeOperation = 'source-over';

    if (!document.hidden) raf = requestAnimationFrame(frame);
  }
  function start() { if (!reduce && raf === null && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }

  function staticDraw() { ctx.clearRect(0, 0, W, H); ctx.drawImage(base, 0, 0, W, H); }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
    size(true);
    if (reduce) staticDraw();
    cv.classList.add('on');
    start();
  });

  var rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { size(false); if (reduce) staticDraw(); }, 150);
  }, { passive: true });
  document.addEventListener('visibilitychange', start);
  if (reduce) return;

  /* The spotlight follows the pointer; nothing on the board reacts to
     clicks, so the page underneath behaves exactly as it would without it. */
  if (fine) {
    document.addEventListener('mousemove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.ta = 1; }, { passive: true });
    document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) mouse.ta = 0; });
  }
})();
