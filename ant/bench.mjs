// Quick headless look at a preset: 5 simulated minutes at a fixed step,
// ant count and food store per colony every 30 s. Read it by eye.
//   node ant/bench.mjs [preset=duel] [seed=1]
//   presets: open | bridges | maze | terrain | duel | tri
import { AntSim } from "./sim.js";

const preset = process.argv[2] || "duel";
const seed = parseInt(process.argv[3] || "1", 10);
const DT = 1 / 60;
const MINUTES = 5;
const EVERY = 30;

const sim = new AntSim({ seed, preset });
console.log(`preset ${sim.preset}, seed ${seed}: ants (food store) per colony`);
const steps = Math.round((MINUTES * 60) / DT);
const tick = Math.round(EVERY / DT);
for (let i = 1; i <= steps; i++) {
  sim.step(DT);
  if (i % tick !== 0) continue;
  const row = sim.colonies
    .map(c => `${c.short} ${String(c.count).padStart(4)} (${String(Math.floor(c.food)).padStart(4)})`)
    .join("   ");
  console.log(`${String(Math.round(sim.elapsed)).padStart(4)}s   ${row}   map ${sim.foodLeft}`);
}
