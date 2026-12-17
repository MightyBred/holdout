// Checks a year of puzzles: node scripts/validate.js [days]
const H = require('../engine.js');
const days = Number(process.argv[2]) || 365;
let failures = 0;
const seen = new Map();

function check(ok, msg) {
  if (!ok) { failures++; console.error('FAIL ' + msg); }
}

H.TIERS.forEach((tier, t) => {
  const pars = {};
  for (let day = 1; day <= days; day++) {
    const p = H.generate(day, t);
    const dist = H.solve(p);
    const id = `day ${day} ${tier.name}`;
    const end = H.bestLine(p, dist, p.start).reduce((s, i) => H.move(p, s, i), p.start);
    check(end === 0, id + ': best line does not reach not guilty');
    check(H.bestLine(p, dist, p.start).length === p.par, id + ': par mismatch');
    check(tier.pars.includes(p.par), id + ': par out of range');
    check(!tier.greedy || !H.greedyHitsPar(p, p.par, tier.greedy), id + ': too easy');
    check(!tier.setback || H.needsSetback(p, dist), id + ': no setback needed');
    check(!H.hasDeadEnd(p, dist), id + ': has a dead-end position');
    const key = JSON.stringify([p.links, p.start]);
    check(!seen.has(key) || day - seen.get(key) > 365, id + ': repeated within a year');
    seen.set(key, day);
    pars[p.par] = (pars[p.par] || 0) + 1;
  }
  console.log(tier.name.padEnd(7), 'par counts', JSON.stringify(pars));
});

console.log(failures ? `${failures} failures` : `OK: ${days * H.TIERS.length} puzzles checked`);
process.exit(failures ? 1 : 0);
