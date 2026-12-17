/* Holdout rules, solver and daily puzzle generator. Shared by the page and the tests. */
(function (root) {
  'use strict';

  // A puzzle is { n, links, start }. links[i] lists [target, opposes] pairs.
  // A state is a bit mask: bit i set means juror i votes guilty. The goal is 0.

  // Talking to juror i flips their vote, then everyone they point to copies
  // the new vote (or takes the opposite one, for a red arrow).
  function move(p, state, i) {
    var s = state ^ (1 << i), v = (s >> i) & 1, l = p.links[i], k, j, w;
    for (k = 0; k < l.length; k++) {
      j = l[k][0];
      w = l[k][1] ? v ^ 1 : v;
      s = (s & ~(1 << j)) | (w << j);
    }
    return s;
  }

  // dist[s] = fewest moves from state s to a unanimous not guilty, or -1.
  function solve(p) {
    var size = 1 << p.n, dist = new Int8Array(size).fill(-1), prev = [], s, i, head;
    for (s = 0; s < size; s++) prev.push([]);
    for (s = 0; s < size; s++) for (i = 0; i < p.n; i++) prev[move(p, s, i)].push(s);
    var queue = [0];
    dist[0] = 0;
    for (head = 0; head < queue.length; head++) {
      var from = prev[queue[head]];
      for (i = 0; i < from.length; i++) {
        if (dist[from[i]] < 0) { dist[from[i]] = dist[queue[head]] + 1; queue.push(from[i]); }
      }
    }
    return dist;
  }

  function guiltyCount(s) {
    var c = 0;
    while (s) { c += s & 1; s >>= 1; }
    return c;
  }

  // Can a player who only looks `depth` moves ahead, and always takes what
  // leaves the fewest guilty votes, finish in exactly par? Tries every tie.
  function greedyHitsPar(p, par, depth) {
    var memo = new Map();
    function look(s, k) {
      if (s === 0) return -1 - k;
      var best = guiltyCount(s), i;
      if (k > 0) for (i = 0; i < p.n; i++) best = Math.min(best, look(move(p, s, i), k - 1));
      return best;
    }
    function walk(s, left) {
      if (s === 0) return true;
      if (left === 0) return false;
      var key = s * 16 + left;
      if (memo.has(key)) return memo.get(key);
      var best = 99, picks = [], i, next, score, hit = false;
      for (i = 0; i < p.n; i++) {
        next = move(p, s, i);
        if (next === s) continue;
        score = look(next, depth - 1);
        if (score < best) { best = score; picks = [next]; }
        else if (score === best) picks.push(next);
      }
      for (i = 0; i < picks.length && !hit; i++) hit = walk(picks[i], left - 1);
      memo.set(key, hit);
      return hit;
    }
    return walk(p.start, par);
  }

  // Can some sequence of moves leave the player with no way to win?
  function hasDeadEnd(p, dist) {
    var queue = [p.start], known = new Set(queue), head, i, next;
    for (head = 0; head < queue.length; head++) {
      if (dist[queue[head]] < 0) return true;
      for (i = 0; i < p.n; i++) {
        next = move(p, queue[head], i);
        if (!known.has(next)) { known.add(next); queue.push(next); }
      }
    }
    return false;
  }

  // One optimal line, as juror indexes.
  function bestLine(p, dist, state) {
    var line = [], i, next;
    while (dist[state] > 0) {
      for (i = 0; i < p.n; i++) {
        next = move(p, state, i);
        if (dist[next] === dist[state] - 1) { line.push(i); state = next; break; }
      }
    }
    return line;
  }

  // Does every optimal line need a move that turns a juror to guilty?
  function needsSetback(p, dist) {
    var seen = new Set();
    function clean(s) {
      if (s === 0) return true;
      if (seen.has(s)) return false;
      seen.add(s);
      for (var i = 0; i < p.n; i++) {
        var next = move(p, s, i);
        if ((s >> i) & 1 && dist[next] === dist[s] - 1 && clean(next)) return true;
      }
      return false;
    }
    return !clean(p.start);
  }

  // Scatter neighbouring days across the random stream so they never overlap.
  function hash(x) {
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return (x ^ (x >>> 16)) >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var TIERS = [
    { name: 'Easy',   n: 6,  pars: [3],    greedy: 0, setback: false, quiet: 0.22, red: 0.12 },
    { name: 'Medium', n: 8,  pars: [4, 5], greedy: 1, setback: false, quiet: 0.20, red: 0.12 },
    { name: 'Hard',   n: 10, pars: [6, 7], greedy: 1, setback: true,  quiet: 0.15, red: 0.14 }
  ];

  function draw(tier, rnd) {
    var n = tier.n, links = [], i, x, start = 0;
    for (i = 0; i < n; i++) {
      var R = (i + 1) % n, L = (i + n - 1) % n, X = (i + n / 2) % n;
      x = rnd();
      if (x < tier.quiet) { links.push([]); continue; }
      x = rnd();
      if (x < tier.red) links.push([[X, 1]]);
      else if (x < tier.red + 0.14) links.push([[X, 0]]);
      else if (x < tier.red + 0.34) links.push([[L, 0], [R, 0]]);
      else links.push([[rnd() < 0.5 ? L : R, 0]]);
    }
    for (i = 0; i < n; i++) if (rnd() < 0.65) start |= 1 << i;
    return { n: n, links: links, start: start };
  }

  // Same day and tier always give the same puzzle, on every device.
  function generate(day, t) {
    var tier = TIERS[t];
    var rnd = mulberry32(hash(day * 4 + t));
    for (var tries = 0; tries < 20000; tries++) {
      var p = draw(tier, rnd);
      if (guiltyCount(p.start) < p.n / 2) continue;
      var dist = solve(p), par = dist[p.start];
      if (tier.pars.indexOf(par) < 0) continue;
      var red = p.links.some(function (l) { return l.some(function (a) { return a[1]; }); });
      if (t > 0 && !red) continue;
      if (tier.greedy && greedyHitsPar(p, par, tier.greedy)) continue;
      if (tier.setback && !needsSetback(p, dist)) continue;
      if (hasDeadEnd(p, dist)) continue;
      p.par = par;
      p.tries = tries;
      return p;
    }
    throw new Error('no puzzle for day ' + day + ' tier ' + t);
  }

  var api = { TIERS: TIERS, move: move, solve: solve, bestLine: bestLine, guiltyCount: guiltyCount,
    greedyHitsPar: greedyHitsPar, hasDeadEnd: hasDeadEnd, needsSetback: needsSetback, generate: generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Holdout = api;
})(this);
