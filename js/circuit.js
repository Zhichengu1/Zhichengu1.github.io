/* Circuit board background.

   A board is routed across the screen on a grid: a few chips with pins,
   traces leaving the pins, and free traces between them, all straight
   runs with 45° chamfered turns, pads at the ends and vias at some
   corners. It is alive and you can play with it:

   - Power-on: on load the traces draw themselves outward from the hero.
   - Traffic: data pulses race along the traces. A pulse that reaches a
     chip lights it up and is usually relayed out of another pin, so data
     visibly flows chip to chip. Scrolling quickly sends more traffic.
   - Spotlight: around the cursor the board lights up.
   - Probe: over empty background, the trace under the cursor lights end
     to end with a readout (net, length, where it goes).
   - Chips: hovering one makes it emit; clicking fires every pin.
   - Draw: drag on empty background to lay your own trace, snapped to the
     grid; pulses run along it before it fades. A plain click fires
     pulses from the nearest traces.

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
  var root = document.documentElement;

  var W = 0, H = 0, dpr = 1, G = 28;
  var traces = [], chips = [], user = [], base = null, lit = null, spot = null, SR = 170;
  var pulses = [], flashes = [];
  var mouse = { x: -1e4, y: -1e4, a: 0, ta: 0, empty: false, moved: false };
  var probe = null, hotChip = null, drawing = null;
  var raf = null, last = 0, nextSpawn = 0, scrollBoost = 0, lastY = window.scrollY;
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
    traces = []; chips = [];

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
                   pins: [], heat: 0, emitAt: 0 };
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
      if (wk.cells.length >= 5) traces.push(makeTrace(wk.cells, wk.dirs));
      if (wk.cells.length > 8 && Math.random() < 0.3) {
        var perp = DIRS[(d + 2) % 8], m = 1 + ri(2);
        for (var j = 1; j <= m; j++) {
          var bc = sc + perp[0] * j, br = sr + perp[1] * j;
          if (!free(bc, br)) continue;
          var bw = walk(bc, br, d, wk.dirs.length, wk.dirs);
          if (bw.cells.length >= 5) traces.push(makeTrace(bw.cells, bw.dirs));
        }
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
    pulses = []; flashes = []; user = []; probe = null; hotChip = null;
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
  /* Nearest point on a trace: distance, and how far along it lies. */
  function nearest(t, x, y) {
    var best = { dist: 1e9, along: 0 };
    for (var i = 1; i < t.pts.length; i++) {
      var a = t.pts[i - 1], b = t.pts[i], vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1;
      var k = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / L2));
      var px = a.x + vx * k, py = a.y + vy * k, dd = Math.hypot(x - px, y - py);
      if (dd < best.dist) best = { dist: dd, along: t.len[i - 1] + Math.sqrt(L2) * k };
    }
    return best;
  }
  function chipAt(x, y) {
    for (var i = 0; i < chips.length; i++) {
      var c = chips[i];
      if (x >= c.x - 4 && x <= c.x + c.w + 4 && y >= c.y - 4 && y <= c.y + c.h + 4) return c;
    }
    return null;
  }

  /* ══ Pulses ═══════════════════════════════════════
     d runs 0 → total along the direction of travel; rev travels from the
     trace's end back to its start (into the chip, for a pin trace). */
  function fire(t, rev, fast, from) {
    if (pulses.length > 60) return;
    pulses.push({ tr: t, rev: !!rev, d: from || 0, v: fast ? rand(520, 760) : rand(260, 420), len: rand(70, 120),
                  hot: Math.random() < 0.15 });
  }
  function pos(p, d) { return at(p.tr, p.rev ? p.tr.total - d : d); }
  function arrive(p, t) {
    var e = pos(p, p.tr.total);
    flashes.push({ x: e.x, y: e.y, t: t, col: p.hot ? VIO : SIG });
    var c = p.tr.chip;
    if (c && p.rev) {
      c.heat = 1;
      /* Relay: the chip passes the data on through another pin. */
      if (Math.random() < 0.75 && c.pins.length > 1) {
        var out = c.pins[ri(c.pins.length)];
        if (out !== p.tr) setTimeout(function () { fire(out, false, false); }, rand(60, 220));
      }
    }
  }
  function burstChip(c, fast) {
    c.heat = 1;
    c.pins.forEach(function (t, i) { setTimeout(function () { fire(t, false, fast); }, i * 40); });
  }

  /* ══ Frame ════════════════════════════════════════ */
  function frame() {
    raf = null;
    var t = now(), dt = last ? Math.min(0.05, t - last) : 0.016;
    last = t;
    mouse.a += (mouse.ta - mouse.a) * 0.1;
    scrollBoost *= Math.pow(0.1, dt);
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
      if (done) { booted = true; nextSpawn = t + 0.2; }
    } else ctx.drawImage(base, 0, 0, W, H);

    if (booted) {
      /* Traffic: a trickle, more while scrolling; some heads for chips. */
      var cap = (W < 640 ? 4 : 10) + Math.round(scrollBoost * 8);
      if (t > nextSpawn && pulses.length < cap && traces.length) {
        var tr = traces[ri(traces.length)];
        fire(tr, tr.chip ? true : Math.random() < 0.5, scrollBoost > 0.4);
        nextSpawn = t + rand(0.2, 0.8) / (1 + scrollBoost * 3);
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
        g.addColorStop(0, 'rgba(0,0,0,' + (0.85 * mouse.a).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        s.fillStyle = g; s.fillRect(0, 0, spot.width, spot.height);
        ctx.drawImage(spot, mouse.x - SR, mouse.y - SR, SR * 2, SR * 2);
      }

      /* Probe: find the trace under the cursor (only over empty page). */
      if (mouse.moved) {
        mouse.moved = false;
        probe = null; hotChip = null;
        if (mouse.empty && !drawing) {
          hotChip = chipAt(mouse.x, mouse.y);
          if (!hotChip) {
            var best = null;
            traces.concat(user).forEach(function (tr) {
              var n = nearest(tr, mouse.x, mouse.y);
              if (n.dist < 12 && (!best || n.dist < best.dist)) best = { tr: tr, dist: n.dist, along: n.along };
            });
            probe = best;
          }
        }
        root.classList.toggle('cb-probe', !!(probe || hotChip));
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    if (probe) {
      ctx.strokeStyle = 'rgba(' + SIG + ', 0.18)'; ctx.lineWidth = 6;
      ctx.beginPath(); strokeTrace(ctx, probe.tr); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + SIG + ', 0.85)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); strokeTrace(ctx, probe.tr); ctx.stroke();
    }

    /* Chips: glow with heat; a hovered chip keeps emitting. */
    chips.forEach(function (c) {
      if (c === hotChip) { c.heat = Math.max(c.heat, 0.7); if (t > c.emitAt) { c.emitAt = t + 0.45; if (c.pins.length) fire(c.pins[ri(c.pins.length)], false, false); } }
      c.heat = Math.max(0, c.heat - dt * 1.4);
      if (c.heat > 0.02) {
        ctx.save();
        ctx.shadowColor = 'rgba(' + SIG + ', ' + c.heat + ')'; ctx.shadowBlur = 18 * c.heat;
        ctx.strokeStyle = 'rgba(' + SIG + ', ' + (0.9 * c.heat).toFixed(3) + ')'; ctx.lineWidth = 1.2;
        ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
        ctx.restore();
        ctx.fillStyle = 'rgba(' + SIG + ', ' + (0.95 * c.heat).toFixed(3) + ')';
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c.label, c.x + c.w / 2, c.y + c.h / 2 + 1);
      }
    });

    /* Your traces: bright, then fading out. */
    user = user.filter(function (u) {
      var age = t - u.born, k = age < u.life - 1.5 ? 1 : Math.max(0, (u.life - age) / 1.5);
      if (k <= 0) { u.dead = true; return false; }
      ctx.strokeStyle = 'rgba(' + SIG + ', ' + (0.55 * k).toFixed(3) + ')'; ctx.lineWidth = 1.6;
      ctx.beginPath(); strokeTrace(ctx, u); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + SIG + ', ' + (0.8 * k).toFixed(3) + ')'; ctx.lineWidth = 1;
      [u.pts[0], u.pts[u.pts.length - 1]].forEach(function (p) { ctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7); });
      if (u.emits > 0 && t > u.nextEmit) { u.emits--; u.nextEmit = t + 0.4; fire(u, u.emits % 2 === 1, true); }
      return true;
    });

    /* The trace being drawn. */
    if (drawing && drawing.cells.length > 1) {
      ctx.strokeStyle = 'rgba(' + SIG + ', 0.9)'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      drawing.cells.forEach(function (c, i) { var x = c[0] * G, y = c[1] * G; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      var hc = drawing.cells[drawing.cells.length - 1];
      ctx.fillStyle = '#d8fbff'; ctx.fillRect(hc[0] * G - 2.5, hc[1] * G - 2.5, 5, 5);
    }

    pulses = pulses.filter(function (p) {
      if (p.tr.dead) return false;
      p.d += p.v * dt;
      var col = p.hot ? VIO : SIG;
      var N = 8, head = Math.min(p.d, p.tr.total);
      for (var i = 0; i < N; i++) {
        var d0 = head - p.len * (1 - i / N), d1 = head - p.len * (1 - (i + 1) / N);
        if (d1 <= 0) continue;
        var a = pos(p, Math.max(0, d0)), b = pos(p, d1);
        ctx.strokeStyle = 'rgba(' + col + ', ' + (0.08 + 0.6 * (i + 1) / N).toFixed(3) + ')';
        ctx.lineWidth = 1.2 + (i / N) * 1.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      if (p.d < p.tr.total) {
        var h = pos(p, head);
        ctx.fillStyle = 'rgba(' + col + ', 0.25)'; ctx.fillRect(h.x - 5, h.y - 5, 10, 10);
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
      ctx.strokeStyle = 'rgba(' + f.col + ', ' + (0.8 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 1;
      ctx.strokeRect(f.x - r, f.y - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(' + f.col + ', ' + (0.9 * (1 - k)).toFixed(3) + ')';
      ctx.fillRect(f.x - 3, f.y - 3, 6, 6);
      return true;
    });
    ctx.globalCompositeOperation = 'source-over';

    /* Probe readout, next to the cursor. */
    if (probe || hotChip) {
      var txt = hotChip
        ? hotChip.label + ' · ' + hotChip.pins.length + ' pins · click to fire'
        : (probe.tr.user ? 'YOUR NET' : 'NET-' + String(probe.tr.id).padStart(3, '0')) + ' · ' + Math.round(probe.tr.total / 4) + ' mm' +
          (probe.tr.chip ? ' → ' + probe.tr.chip.label : '');
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      var tw = ctx.measureText(txt).width, bx = Math.min(W - tw - 22, mouse.x + 16), by = mouse.y - 24;
      ctx.fillStyle = 'rgba(8, 9, 11, 0.88)'; ctx.fillRect(bx, by - 9, tw + 14, 18);
      ctx.strokeStyle = 'rgba(' + SIG + ', 0.5)'; ctx.strokeRect(bx + 0.5, by - 8.5, tw + 13, 17);
      ctx.fillStyle = 'rgba(' + SIG + ', 0.95)'; ctx.fillText(txt, bx + 7, by + 0.5);
    }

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

  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    scrollBoost = Math.min(1, scrollBoost + Math.abs(y - lastY) / 900);
    lastY = y; mouse.moved = true;
  }, { passive: true });

  /* "Empty" is page background: nothing to read or press under the
     pointer, so probing and drawing never get in the way of content. */
  var CONTENT = 'a, button, input, textarea, select, label, p, h1, h2, h3, h4, li, dd, dt, img, svg, canvas.bugs-cv, ' +
                '.panel, .mission, .quest-card, figure, .tline, nav, footer, .ct, .post-card, code, pre, .btn, .hero-name, .fx-toast';
  function emptyAt(el) { return !!el && el.nodeType === 1 && !el.closest(CONTENT); }

  if (fine) {
    document.addEventListener('mousemove', function (e) {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.ta = 1; mouse.moved = true;
      mouse.empty = emptyAt(e.target);
      if (drawing) extend(e.clientX, e.clientY);
    }, { passive: true });
    document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) { mouse.ta = 0; mouse.empty = false; mouse.moved = true; } });
  }

  /* ══ Click, chips and drawing ═════════════════════ */
  function snap(x, y) { return [Math.round(x / G), Math.round(y / G)]; }
  function extend(x, y) {
    var tgt = snap(x, y), cells = drawing.cells, guard = 0;
    var cur = cells[cells.length - 1];
    while ((cur[0] !== tgt[0] || cur[1] !== tgt[1]) && guard++ < 60) {
      var sx = Math.sign(tgt[0] - cur[0]), sy = Math.sign(tgt[1] - cur[1]);
      /* Mostly straight; go diagonal only when both axes are far off. */
      if (Math.abs(tgt[0] - cur[0]) > Math.abs(tgt[1] - cur[1]) * 2) sy = 0;
      else if (Math.abs(tgt[1] - cur[1]) > Math.abs(tgt[0] - cur[0]) * 2) sx = 0;
      cur = [cur[0] + sx, cur[1] + sy];
      cells.push(cur);
    }
    if (cells.length > 160) cells.splice(0, cells.length - 160);
  }
  function fireNear(x, y) {
    var near = traces.map(function (tr) {
      var a = tr.pts[0], b = tr.pts[tr.pts.length - 1];
      var da = Math.hypot(a.x - x, a.y - y), db = Math.hypot(b.x - x, b.y - y);
      return { tr: tr, d: Math.min(da, db), rev: db < da };
    }).sort(function (p, q) { return p.d - q.d; });
    near.slice(0, 6).forEach(function (n) { if (n.d < 260) fire(n.tr, n.rev, true); });
    flashes.push({ x: x, y: y, t: now(), col: SIG });
  }

  document.addEventListener('pointerdown', function (e) {
    if (!booted) return;
    var x = e.clientX, y = e.clientY, empty = emptyAt(e.target);
    if (empty) {
      var c = chipAt(x, y);
      if (c) { burstChip(c, true); start(); return; }
      if (probe && e.pointerType === 'mouse') {
        /* Clicked a trace: pulses leave both ways from the click. */
        fire(probe.tr, false, true, probe.along);
        fire(probe.tr, true, true, probe.tr.total - probe.along);
        flashes.push({ x: x, y: y, t: now(), col: SIG });
        start(); return;
      }
      if (e.button === 0 && e.pointerType === 'mouse') {
        e.preventDefault();                       /* no text selection while drawing */
        drawing = { cells: [snap(x, y)], x: x, y: y };
        root.classList.add('cb-drawing');
        start(); return;
      }
    }
    fireNear(x, y);
    start();
  });
  document.addEventListener('pointerup', function () {
    if (!drawing) return;
    var cells = drawing.cells.filter(function (c, i, a) { return !i || c[0] !== a[i - 1][0] || c[1] !== a[i - 1][1]; });
    root.classList.remove('cb-drawing');
    if (cells.length >= 3) {
      var dirs = [];
      for (var i = 1; i < cells.length; i++) dirs.push(DIRS.findIndex(function (d) { return d[0] === cells[i][0] - cells[i - 1][0] && d[1] === cells[i][1] - cells[i - 1][1]; }));
      dirs.push(dirs[dirs.length - 1]);
      var u = makeTrace(cells, dirs, { user: true, born: now(), life: 9, emits: 6, nextEmit: 0 });
      u.vias = [];
      user.push(u);
      if (user.length > 6) user.shift().dead = true;
      flashes.push({ x: u.pts[0].x, y: u.pts[0].y, t: now(), col: SIG });
      if (!sessionStorage.getItem('cb-drew') && window.FunToast) { sessionStorage.setItem('cb-drew', '1'); window.FunToast('<b>Nice routing.</b> Watch the data run.'); }
    } else fireNear(drawing.x, drawing.y);
    drawing = null;
  });

  /* A one-time hint, once the board has had a moment to show off. */
  setTimeout(function () {
    if (!fine || !window.FunToast || sessionStorage.getItem('cb-hint')) return;
    sessionStorage.setItem('cb-hint', '1');
    window.FunToast('Tip: <b>drag on empty space</b> to draw a circuit · hover the chips', 4200);
  }, 9000);
})();
