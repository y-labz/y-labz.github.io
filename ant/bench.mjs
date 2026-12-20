// Headless tuning & verification runner for AntSim (fixed dt = 1/60).
// Usage:
//   node ant/bench.mjs csv [seed=1] [minutes=20] [preset=open]
//   node ant/bench.mjs part1
//   node ant/bench.mjs part2
//   node ant/bench.mjs part3
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { AntSim } from "./sim.js";

const SELF = fileURLToPath(import.meta.url);
const DT = parseFloat(process.env.ANT_DT || String(1 / 60));
const SEEDS = [1, 2, 3, 4, 5];

function runSteps(sim, seconds, onTick = null, every = 10) {
  const total = Math.round(seconds / DT);
  const stepTick = Math.round(every / DT);
  for (let i = 1; i <= total; i++) {
    sim.step(DT);
    if (onTick && i % stepTick === 0) onTick(sim.elapsed);
  }
}

function runWorker(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [SELF, ...args], { env: process.env });
    let out = "";
    let err = "";
    p.stdout.on("data", d => (out += d));
    p.stderr.on("data", d => (err += d));
    p.on("close", code => {
      if (code !== 0) reject(new Error(err || `exit ${code}`));
      else resolve(JSON.parse(out.trim()));
    });
  });
}

function cmdCsv() {
  const seed = parseInt(process.argv[3] || "1", 10);
  const mins = parseFloat(process.argv[4] || "20");
  const preset = process.argv[5] || "open";
  const sim = new AntSim({ seed, preset });
  console.log("t,ants,colonyFood,foodLeft");
  runSteps(sim, mins * 60, t => {
    console.log(`${Math.round(t)},${sim.count},${sim.colonyFood.toFixed(1)},${sim.foodLeft}`);
  }, 15);
}

function p1Seed(seed) {
  const sim = new AntSim({ seed, preset: "open" });
  let minPop = Infinity, maxPop = 0, extinct = false, starvTicks = 0, totalTicks = 0;
  const steadyPop = [];
  runSteps(sim, 20 * 60, t => {
    const n = sim.count;
    totalTicks++;
    if (n === 0) extinct = true;
    if (sim.colonyFood < 1) starvTicks++;
    if (t >= 300) {
      if (n < minPop) minPop = n;
      if (n > maxPop) maxPop = n;
      steadyPop.push(n);
    }
  }, 10);
  const avgPop = Math.round(steadyPop.reduce((a, b) => a + b, 0) / steadyPop.length);
  const ok = !extinct && maxPop < 900 && minPop >= 40 && starvTicks / totalTicks < 0.25;
  return { seed, ok, minPop, avgPop, maxPop, finalFood: Math.round(sim.colonyFood), mapFood: sim.foodLeft, starvPct: Math.round((100 * starvTicks) / totalTicks), extinct };
}

function applyStage(sim, stage) {
  if (stage === "stage1_baseline") {
    sim.refillCost = 0; sim.broodTime = 0; sim.homeTurf = false; sim.contactRate = 0; sim.queenFloor = 0;
  } else if (stage === "stage2_selflimit") {
    sim.homeTurf = false; sim.contactRate = 0;
  } else if (stage === "stage3_traits") {
    sim.homeTurf = false; sim.contactRate = 0;
  } else if (stage === "stage4_hometurf") {
    sim.homeTurf = true;
  }
}

function stageSpecies(stage) {
  return (stage === "stage1_baseline" || stage === "stage2_selflimit")
    ? ["classic", "classic"]
    : ["scouts", "harvesters"];
}

function p2Seed(stage, seed) {
  const species = stageSpecies(stage);
  const sim = new AntSim({ seed, skipPreset: true });
  sim.loadPreset("duel", { species, counts: [180, 180] });
  applyStage(sim, stage);
  let minS = 1, maxS = 0, extinct = false;
  const shares = [];
  runSteps(sim, 30 * 60, t => {
    const n0 = sim.colonies[0].count;
    const n1 = sim.colonies[1].count;
    if (n0 === 0 || n1 === 0) extinct = true;
    const s = n0 / Math.max(1, n0 + n1);
    if (t >= 60) {
      if (s < minS) minS = s;
      if (s > maxS) maxS = s;
      shares.push(s);
    }
  }, 10);
  const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
  let crossings = 0;
  for (let i = 1; i < shares.length; i++) {
    if ((shares[i - 1] - mean) * (shares[i] - mean) < 0) crossings++;
  }
  const periodMin = crossings >= 2 ? +((2 * 29) / crossings).toFixed(1) : null;
  const ok = !extinct && minS >= 0.2 && maxS <= 0.8;
  const out = { seed, ok, minS: +minS.toFixed(2), maxS: +maxS.toFixed(2), endS: +shares[shares.length - 1].toFixed(2), n0: sim.colonies[0].count, n1: sim.colonies[1].count, periodMin, extinct };

  if (stage !== "stage1_baseline") {
    out.inv = [];
    for (const invIdx of [0, 1]) {
      const iv = new AntSim({ seed, skipPreset: true });
      const counts = invIdx === 0 ? [0, 180] : [180, 0];
      iv.loadPreset("duel", { species, counts });
      applyStage(iv, stage);
      const qOrig = iv.queenFloor;
      iv.queenFloor = 0;
      runSteps(iv, 8 * 60);
      const resSteady = iv.colonies[1 - invIdx].count;
      const invStart = Math.max(18, Math.round(resSteady * 0.1));
      iv.queenFloor = qOrig;
      iv.colonies[invIdx].food = 45;
      for (let i = 0; i < invStart; i++) iv._spawnAnt(invIdx, false);
      runSteps(iv, 10 * 60);
      const invEnd = iv.colonies[invIdx].count;
      out.inv.push({ invIdx, resSteady, invStart, invEnd, ok: invEnd > invStart });
    }
  }
  return out;
}

function p3Seed(seed) {
  const pairNames = [
    ["scouts", "harvesters"],
    ["harvesters", "fighters"],
    ["fighters", "scouts"],
  ];
  const pairs = {};
  for (const sp of pairNames) {
    const sim = new AntSim({ seed, skipPreset: true });
    sim.loadPreset("duel", { species: sp, counts: [180, 180] });
    sim.homeTurf = false;
    sim.contactRate = 0.025;
    sim.patchInterval = 3.0;
    sim.patchRadius = 6;
    sim.patchAmount = 3;
    runSteps(sim, 15 * 60);
    pairs[`${sp[0]}_vs_${sp[1]}`] = [sim.colonies[0].count, sim.colonies[1].count];
  }
  const tri = new AntSim({ seed, preset: "tri" });
  let lastLeader = -1, flips = 0, extinct = false;
  const mins = [Infinity, Infinity, Infinity];
  runSteps(tri, 30 * 60, t => {
    const ns = tri.colonies.map(c => c.count);
    for (let c = 0; c < 3; c++) {
      if (ns[c] === 0) extinct = true;
      if (t >= 60 && ns[c] < mins[c]) mins[c] = ns[c];
    }
    if (t >= 60) {
      let best = 0;
      if (ns[1] > ns[best]) best = 1;
      if (ns[2] > ns[best]) best = 2;
      if (lastLeader >= 0 && best !== lastLeader) flips++;
      lastLeader = best;
    }
  }, 10);
  const ok = !extinct && flips >= 2 && mins.every(m => m >= 10);
  return { seed, pairs, tri: { ok, flips, mins, end: tri.colonies.map(c => c.count), extinct } };
}

const cmd = process.argv[2] || "part1";
if (cmd === "csv") cmdCsv();
else if (cmd === "_p1") console.log(JSON.stringify(p1Seed(parseInt(process.argv[3], 10))));
else if (cmd === "_p2") console.log(JSON.stringify(p2Seed(process.argv[3], parseInt(process.argv[4], 10))));
else if (cmd === "_p3") console.log(JSON.stringify(p3Seed(parseInt(process.argv[3], 10))));
else if (cmd === "part1") {
  const results = await Promise.all(SEEDS.map(s => runWorker(["_p1", String(s)])));
  console.log(JSON.stringify({ part: 1, dt: DT, pass: `${results.filter(r => r.ok).length}/${results.length}`, results }, null, 2));
} else if (cmd === "part2") {
  const only = process.argv[3];
  const stages = only ? [only] : ["stage1_baseline", "stage2_selflimit", "stage3_traits", "stage4_hometurf"];
  const out = {};
  for (const st of stages) {
    const t0 = Date.now();
    const rows = await Promise.all(SEEDS.map(s => runWorker(["_p2", st, String(s)])));
    const sPass = rows.filter(r => r.ok).length;
    const summary = { ms: Date.now() - t0, share30mPass: `${sPass}/${rows.length}`, rows };
    if (st !== "stage1_baseline") {
      summary.inv0Pass = `${rows.filter(r => r.inv[0].ok).length}/${rows.length}`;
      summary.inv1Pass = `${rows.filter(r => r.inv[1].ok).length}/${rows.length}`;
    }
    out[st] = summary;
    console.error(`[part2] ${st}: share=${summary.share30mPass}` + (summary.inv0Pass ? ` inv0=${summary.inv0Pass} inv1=${summary.inv1Pass}` : "") + ` (${summary.ms}ms)`);
  }
  console.log(JSON.stringify({ part: 2, dt: DT, out }, null, 2));
} else if (cmd === "part3") {
  const rows = await Promise.all(SEEDS.map(s => runWorker(["_p3", String(s)])));
  const pairWins = { scouts_vs_harvesters: 0, harvesters_vs_fighters: 0, fighters_vs_scouts: 0 };
  for (const r of rows) {
    for (const k of Object.keys(pairWins)) {
      if (r.pairs[k][0] > r.pairs[k][1]) pairWins[k]++;
    }
  }
  console.log(JSON.stringify({
    part: 3,
    dt: DT,
    pairWins: Object.fromEntries(Object.entries(pairWins).map(([k, v]) => [k, `${v}/${rows.length}`])),
    triPass: `${rows.filter(r => r.tri.ok).length}/${rows.length}`,
    rows,
  }, null, 2));
} else {
  console.error("Usage: node ant/bench.mjs [csv|part1|part2|part3]");
  process.exit(1);
}
