// Checks the Square of Nine maths, then runs the magic-angle test on many
// random stocks. The later edge should land close to zero.
//   node gann/bench.mjs [stocks=2000]
import assert from "node:assert/strict";
import { cellOf, numberAt, level, randomStock, angleTest, edge } from "./square.js";

for (let n = 1; n <= 5000; n++) {
  const [x, y] = cellOf(n);
  assert.equal(numberAt(x, y), n);
  const [u, v] = cellOf(n + 1);
  assert.equal(Math.abs(u - x) + Math.abs(v - y), 1, `${n} and ${n + 1} must touch`);
}
assert.deepEqual([2, 3, 4, 5, 6, 7, 8, 9].map(cellOf),
  [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]]);
assert.equal(level(100, 90), 110.25);
assert.equal(level(100, 360), 144);
assert.equal(level(100, -360), 64);
assert.equal(level(1, -180), null);
assert.equal(level(100, 90, 100).toFixed(4), "101.0025");
console.log("spiral and levels: ok");

const stocks = parseInt(process.argv[2] || "2000", 10);
const firsts = [];
const laters = [];
const all = [];
const edges = [];
for (let seed = 1; seed <= stocks; seed++) {
  const moves = randomStock(seed);
  all.push(moves.length);
  if (moves.length) edges.push(edge(moves));
  const { best } = angleTest(moves);
  if (!best || best.later === null) continue;
  firsts.push(best.first);
  laters.push(best.later);
}
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const se = a => Math.sqrt(mean(a.map(v => (v - mean(a)) ** 2)) / a.length);
const show = (name, a) => console.log(`${name}  ${mean(a).toFixed(2)} pts (standard error ${se(a).toFixed(2)})`);
console.log(`${stocks} stocks, ${mean(all).toFixed(0)} moves each, ${firsts.length} with a best angle seen in both halves`);
show("all levels             ", edges);
show("best angle, years 1-5  ", firsts);
show("same angle, years 6-10 ", laters);
