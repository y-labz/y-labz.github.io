// Breadth-first search over every 2x2 state, run off the main thread.
// Starts at the solved cube and labels each state with its distance.
// Posts one message per finished layer, then the distance table itself.
//-----------------------------------------------------
import { Cube } from "./cube.js";

onmessage = e => {
  const metric = e.data.metric;           // "htm" or "qtm"
  const gens = metric === "qtm" ? Cube.QTM : Cube.HTM;
  const { permT, oriT } = Cube.moveTables();
  const N = Cube.N, NO = Cube.N_ORI, NP = N / NO, G = gens.length;
  const dist = new Uint8Array(N).fill(255);
  dist[0] = 0;
  postMessage({ type: "layer", metric, depth: 0, count: 1, ms: 0 });

  const t0 = performance.now();
  let depth = 0, edges = 0;
  for (;;) {
    let count = 0;
    for (let p = 0; p < NP; p++) {
      const pBase = p * 9;
      for (let o = 0; o < NO; o++) {
        if (dist[p * NO + o] !== depth) continue;
        const oBase = o * 9;
        for (let g = 0; g < G; g++) {
          const m = gens[g];
          const j = permT[pBase + m] * NO + oriT[oBase + m];
          edges++;
          if (dist[j] === 255) { dist[j] = depth + 1; count++; }
        }
      }
    }
    if (count === 0) break;
    depth++;
    postMessage({ type: "layer", metric, depth, count, edges, ms: performance.now() - t0 });
  }
  postMessage({ type: "done", metric, dist, edges, ms: performance.now() - t0 }, [dist.buffer]);
};
