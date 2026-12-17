(function () {
  'use strict';

  var H = window.Holdout;
  // Day 1 is launch day. Change this if you fork the game.
  var EPOCH = Date.UTC(2026, 11, 16);
  var STATE_KEY = 'holdout.days.v1';
  var SEEN_KEY = 'holdout.seen.v1';
  var NS = 'http://www.w3.org/2000/svg';

  function $(id) { return document.getElementById(id); }

  /* ---------- storage (the game still works without it) ---------- */

  var memory = {};
  function load(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      if (v) return JSON.parse(v);
    } catch (e) { /* unavailable */ }
    return key in memory ? memory[key] : fallback;
  }
  function save(key, value) {
    memory[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* unavailable */ }
  }

  /* ---------- which day is it ---------- */

  function today() {
    var d = new Date();
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5) + 1;
  }

  // ?day=N previews any puzzle without touching your stats.
  var query = new URLSearchParams(location.search).get('day');
  var practice = !!query && /^\d{1,6}$/.test(query);
  var day = practice ? parseInt(query, 10) : today();

  var days = load(STATE_KEY, {});
  if (!days || typeof days !== 'object') days = {};
  // results[tier] = { moves, par, hint } for the best finish on this day
  var results = (!practice && days[day]) || {};

  var tables = [null, null, null]; // { puzzle, dist, history, hinted }
  var tier = 0, seats = [], wires = [];

  function table(t) {
    if (!tables[t]) {
      var p = H.generate(day, t);
      // Coming back to a solved table shows the line that solved it.
      var saved = results[t] && results[t].history;
      var valid = saved && saved[0] === p.start && saved[saved.length - 1] === 0;
      tables[t] = { puzzle: p, dist: H.solve(p), history: valid ? saved.slice() : [p.start], hinted: false };
    }
    return tables[t];
  }
  function current() { var h = table(tier).history; return h[h.length - 1]; }

  /* ---------- drawing ---------- */

  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  var C = 200, R = 148;
  function angle(i, n) { return (i / n) * 2 * Math.PI - Math.PI / 2; }
  function polar(a, r) { return [C + r * Math.cos(a), C + r * Math.sin(a)]; }
  function f(pt) { return pt[0].toFixed(1) + ' ' + pt[1].toFixed(1); }

  function arrowHead(group, tip, from) {
    var a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
    function back(side) {
      return [tip[0] - 10 * Math.cos(a + side), tip[1] - 10 * Math.sin(a + side)];
    }
    svg('polygon', { points: f(tip) + ' ' + f(back(0.45)) + ' ' + f(back(-0.45)) }, group);
  }

  function drawWire(board, n, i, j, opposes) {
    var g = svg('g', { 'class': 'wire' + (opposes ? ' red' : '') }, board);
    var step = (j - i + n) % n;
    if (step === 1 || step === n - 1) {
      // Neighbours: a short arc. Clockwise runs outside the seats, counter-clockwise inside.
      var dir = step === 1 ? 1 : -1;
      var r = R + dir * 13;
      var gap = 25 / R;
      var a0 = angle(i, n) + dir * gap, a1 = angle(i, n) + dir * (2 * Math.PI / n - gap);
      var tip = polar(a1, r), before = polar(a1 - dir * 0.06, r);
      svg('path', { d: 'M' + f(polar(a0, r)) + 'A' + r + ' ' + r + ' 0 0 ' + (dir > 0 ? 1 : 0) + ' ' + f(polar(a1 - dir * 0.03, r)) }, g);
      arrowHead(g, tip, before);
    } else {
      // Across the table: a gentle curve, so two-way pairs stay apart.
      var p = polar(angle(i, n), R), q = polar(angle(j, n), R);
      var dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
      var ctrl = [C - (dy / len) * 46, C + (dx / len) * 46];
      function inset(pt) {
        var x = ctrl[0] - pt[0], y = ctrl[1] - pt[1], l = Math.hypot(x, y);
        return [pt[0] + (x / l) * 27, pt[1] + (y / l) * 27];
      }
      var s = inset(p), e = inset(q);
      svg('path', { d: 'M' + f(s) + 'Q' + f(ctrl) + ' ' + f(e) }, g);
      arrowHead(g, e, ctrl);
    }
    return { from: i, el: g };
  }

  function build() {
    var p = table(tier).puzzle, board = $('board');
    board.textContent = '';
    board.classList.remove('picking');
    wires = [];
    seats = [];
    p.links.forEach(function (l, i) {
      l.forEach(function (a) { wires.push(drawWire(board, p.n, i, a[0], a[1])); });
    });
    for (var i = 0; i < p.n; i++) seats.push(seat(board, p, i));
  }

  function seat(board, p, i) {
    var xy = polar(angle(i, p.n), R);
    var g = svg('g', { 'class': 'seat', role: 'button', tabindex: '0', transform: 'translate(' + f(xy) + ')' }, board);
    svg('circle', { 'class': 'hit', r: 29 }, g);
    svg('circle', { 'class': 'ring', r: 26 }, g);
    svg('circle', { 'class': 'disk', r: 20 }, g);
    svg('text', { 'class': 'mark' }, g);
    g.addEventListener('click', function () { talk(i); });
    g.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); talk(i); }
    });
    g.addEventListener('pointerenter', function () { preview(i); });
    g.addEventListener('pointerdown', function () { preview(i); });
    g.addEventListener('pointerleave', function () { preview(null); });
    g.addEventListener('pointercancel', function () { preview(null); });
    g.addEventListener('focus', function () { if (g.matches(':focus-visible')) preview(i); });
    g.addEventListener('blur', function () { preview(null); });
    return g;
  }

  // Show who juror i would drag along before (and while) you commit.
  function preview(i) {
    var t = table(tier), s = current();
    var on = i !== null && s !== 0;
    $('board').classList.toggle('picking', on);
    var next = on ? H.move(t.puzzle, s, i) : s;
    wires.forEach(function (w) { w.el.classList.toggle('lit', on && w.from === i); });
    seats.forEach(function (el, j) {
      el.classList.toggle('source', on && j === i);
      el.classList.toggle('will-change', on && j !== i && ((s ^ next) >> j & 1) === 1);
    });
  }

  function describe(p, s, i) {
    var text = 'Juror ' + (i + 1) + ', ' + ((s >> i) & 1 ? 'guilty' : 'not guilty') + '.';
    p.links[i].forEach(function (a) {
      text += ' Juror ' + (a[0] + 1) + (a[1] ? ' does the opposite.' : ' copies.');
    });
    return text;
  }

  function stars(moves, par) { return moves <= par ? 3 : moves <= par + 2 ? 2 : 1; }
  function starText(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(n); }

  function paint() {
    var t = table(tier), p = t.puzzle, s = current(), moves = t.history.length - 1;
    seats.forEach(function (el, i) {
      var guilty = (s >> i) & 1;
      el.classList.toggle('guilty', !!guilty);
      el.classList.remove('hint');
      el.querySelector('.mark').textContent = guilty ? '!' : '✓';
      el.setAttribute('aria-label', describe(p, s, i));
    });
    $('moves').textContent = moves + (moves === 1 ? ' move' : ' moves');
    $('par').textContent = 'Par ' + p.par;
    $('daynum').textContent = (practice ? 'Practice #' : '#') + day;
    $('btn-undo').disabled = $('btn-restart').disabled = moves === 0;

    var solved = s === 0;
    $('controls').hidden = solved;
    $('result').hidden = !solved;
    if (solved) {
      var left = [1, 2].map(function (k) { return (tier + k) % 3; })
        .filter(function (k) { return !results[k]; });
      $('verdict').textContent = 'Not guilty — unanimous in ' + moves;
      $('stars').textContent = starText(stars(moves, p.par));
      $('btn-next').hidden = !left.length;
      $('btn-next').dataset.tier = left.length ? left[0] : '';
      $('btn-share').classList.toggle('primary', !left.length);
    }

    Array.prototype.forEach.call($('tabs').children, function (b, k) {
      b.setAttribute('aria-current', k === tier ? 'true' : 'false');
      b.classList.toggle('done', !!results[k]);
    });
  }

  /* ---------- playing ---------- */

  function rollOver() {
    if (practice || today() === day) return false;
    location.reload();
    return true;
  }

  function talk(i) {
    if (rollOver()) return;
    var t = table(tier), s = current();
    if (s === 0) return;
    var next = H.move(t.puzzle, s, i);
    t.history.push(next);
    preview(null);
    hideToast();
    if (next === 0) finish();
    paint();
    // Keep the preview up while a mouse is still resting on the juror.
    if (seats[i].matches(':hover') && matchMedia('(hover: hover)').matches) preview(i);
    var guilty = H.guiltyCount(next);
    $('status').textContent = next === 0 ? 'Unanimous. Not guilty.' : guilty + ' still voting guilty.';
  }

  function finish() {
    var t = table(tier), moves = t.history.length - 1, old = results[tier];
    if (!old || moves < old.moves) results[tier] = { moves: moves, par: t.puzzle.par, hint: t.hinted, history: t.history.slice() };
    if (!practice) {
      days = load(STATE_KEY, days); // keep what another tab may have saved
      days[day] = results;
      save(STATE_KEY, days);
    }
  }

  function undo() {
    var h = table(tier).history;
    if (h.length > 1 && current() !== 0) { h.pop(); preview(null); paint(); }
  }

  function restart() {
    var t = table(tier);
    t.history = [t.puzzle.start];
    preview(null);
    paint();
  }

  function hint() {
    var t = table(tier), s = current();
    if (s === 0) return;
    var line = H.bestLine(t.puzzle, t.dist, s);
    t.hinted = true;
    preview(null);
    seats[line[0]].classList.add('hint');
    toast(line.length + (line.length === 1 ? ' move' : ' moves') + ' to go from here');
  }

  function open(t) {
    tier = t;
    hideToast();
    build();
    paint();
  }

  /* ---------- share, help, stats ---------- */

  var toastTimer;
  function hideToast() { $('toast').classList.remove('show'); }
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
  }

  function shareText() {
    var lines = ['Holdout #' + day];
    H.TIERS.forEach(function (info, k) {
      var r = results[k];
      if (r) lines.push(starText(stars(r.moves, r.par)) + ' ' + info.name + ' ' + r.moves + ' (par ' + r.par + ')' + (r.hint ? ' 💡' : ''));
    });
    lines.push(location.origin + location.pathname);
    return lines.join('\n');
  }

  function share() {
    var text = shareText();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      navigator.share({ text: text }).catch(function () {});
      return;
    }
    var fail = function () { show('Share', '<p id="share-text" style="white-space:pre-wrap"></p>'); $('share-text').textContent = text; };
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(function () { toast('Copied'); }, fail);
  }

  function show(title, html) {
    $('dlg-title').textContent = title;
    $('dlg-body').innerHTML = html;
    $('dlg').showModal();
  }

  function help() {
    show('How to play',
      '<p>The jury is split. Get <b>every juror to not guilty</b>.</p>' +
      '<p>Tap a juror to talk to them: their vote flips. Then anyone their arrows point to <b>copies</b> the new vote. A dashed red arrow means that juror takes the <b>opposite</b> one.</p>' +
      '<p>So order matters, and sometimes you have to push someone back to guilty to win.</p>' +
      '<p>★★★ for par, ★★☆ within two moves of it, ★☆☆ for any verdict. Undo and restart are free.</p>' +
      '<p class="muted">Three new tables every day. Real juries do not work like this.</p>');
  }

  // A streak day is any day with at least one verdict.
  function statsFor(all, now) {
    var played = Object.keys(all).map(Number).filter(function (d) {
      return all[d] && Object.keys(all[d]).length;
    }).sort(function (a, b) { return a - b; });
    var best = 0, run = 0, prev = null, pars = 0;
    played.forEach(function (d) {
      run = prev !== null && d === prev + 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
      Object.keys(all[d]).forEach(function (k) {
        if (all[d][k].moves <= all[d][k].par && !all[d][k].hint) pars++;
      });
    });
    return { played: played.length, streak: prev !== null && now - prev <= 1 ? run : 0, best: best, pars: pars };
  }

  function stats() {
    var s = statsFor(load(STATE_KEY, days), today());
    var cell = function (n, label) { return '<div><b>' + Number(n) + '</b><span>' + label + '</span></div>'; };
    show('Stats', '<div class="stats">' + cell(s.played, 'days played') + cell(s.streak, 'streak') +
      cell(s.best, 'best streak') + cell(s.pars, 'clean pars') + '</div>');
  }

  /* ---------- wiring ---------- */

  H.TIERS.forEach(function (info, k) {
    var b = document.createElement('button');
    b.textContent = info.name;
    b.addEventListener('click', function () { if (!rollOver()) open(k); });
    $('tabs').appendChild(b);
  });
  $('btn-undo').addEventListener('click', undo);
  $('btn-restart').addEventListener('click', restart);
  $('btn-again').addEventListener('click', restart);
  $('btn-hint').addEventListener('click', hint);
  $('btn-next').addEventListener('click', function () { open(Number(this.dataset.tier)); });
  $('btn-share').addEventListener('click', share);
  $('btn-help').addEventListener('click', help);
  $('btn-stats').addEventListener('click', stats);
  $('dlg-close').addEventListener('click', function () { $('dlg').close(); });
  $('dlg').addEventListener('click', function (ev) { if (ev.target === this) this.close(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || $('dlg').open) return;
    if (ev.key === 'u' || ev.key === 'U') undo();
    if (ev.key === 'r' || ev.key === 'R') restart();
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) rollOver(); });

  var first = [0, 1, 2].filter(function (k) { return !results[k]; })[0];
  open(first === undefined ? 0 : first);
  if (!load(SEEN_KEY, false)) { save(SEEN_KEY, true); help(); }
})();
