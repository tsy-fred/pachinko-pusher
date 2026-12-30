// Reproducible headless play. SECONDS is an observation limit, never a game timer.
// node tests/trials.cjs [runs] [seconds] [seed] [portrait rise]
const { Machine } = require('../src/machine.js');
const runs = Number(process.argv[2] || 8);
const seconds = Number(process.argv[3] || 900);
const seed = Number(process.argv[4] || 3427);
const result = [];
for (let i = 0; i < runs; i++) {
  const m = new Machine({ seed: seed + i * 7919 });
  const s = m.s;
  if (process.argv[5]) s.rise=Number(process.argv[5]);
  const cadence = [19, 27, 36, 43][i % 4];
  while (s.t < seconds * 60 && s.status === 'play') {
    if (s.t % cadence === 0) {
      m.aim(480 + 373 * Math.sin(s.t / 286 + i) + 63 * Math.sin(s.t / 97), 21 * Math.sin(s.t / 729));
      m.fire();
    }
    if (i % 3 !== 0 && s.t % 700 === 590) m.bump(s.t % 1400 < 700 ? -1 : 1);
    m.tick();
  }
  const { shots, lost, ordinary, extra, jackpots, spins, saves } = s.stats;
  const row = {
    seed: seed + i * 7919, cadence, seconds: Math.round(s.t / 60), status: s.status,
    bank: s.bank, shots, ordinary, extra, lost, spins, saves, jackpots,
    returnRate: +(s.earned / shots).toFixed(3)
  };
  console.log(JSON.stringify(row));
  result.push(row);
}
const finished = result.filter(r => r.status === 'over').map(r => r.seconds).sort((a, b) => a - b);
const n = finished.length;
const sum = finished.reduce((a, b) => a + b, 0);
console.log({ completed: n, censored: runs - n,
  mean: n ? Math.round(sum / n) : '-', median: n ? (finished[n >> 1] + finished[(n - 1) >> 1]) / 2 : '-' });
