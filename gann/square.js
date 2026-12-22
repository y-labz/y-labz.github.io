// Gann's Square of Nine: the number spiral, the square-root levels, and a
// random-price test of its angles. Pure functions, no DOM, so node can run it
// too (see bench.mjs).
//-----------------------------------------------------

// ---------- number spiral ----------

// Cell of n on the spiral, as [column, row] from the centre, row growing down.
// 1 sits in the middle, 2 to its left, then clockwise. Odd squares (9, 25, 49)
// run down the lower-left diagonal.
export function cellOf(n) {
  if (n <= 1) return [0, 0];
  const r = Math.ceil((Math.sqrt(n) - 1) / 2);
  const step = n - (2 * r - 1) ** 2; // 1 .. 8r along ring r
  const side = 2 * r;
  if (step <= side) return [-r, r - step];           // up the left side
  if (step <= 2 * side) return [step - 3 * r, -r];   // right along the top
  if (step <= 3 * side) return [r, step - 5 * r];    // down the right side
  return [7 * r - step, r];                          // left along the bottom
}

// Inverse of cellOf.
export function numberAt(x, y) {
  const r = Math.max(Math.abs(x), Math.abs(y));
  if (r === 0) return 1;
  const base = (2 * r - 1) ** 2;
  if (y === r) return base + 7 * r - x;
  if (x === -r) return base + r - y;
  if (y === -r) return base + x + 3 * r;
  return base + y + 5 * r;
}

// ---------- levels ----------

export const ANGLES = [45, 90, 135, 180, 225, 270, 315, 360];

// Price `deg` degrees around the square: one full turn moves the square root
// by 2. Negative degrees go inward. Null once the root reaches zero.
// `unit` is how many quote units make one dollar (1 = dollars, 100 = cents).
export function level(price, deg, unit = 1) {
  const root = Math.sqrt(price * unit) + deg / 180;
  return root > 0 ? (root * root) / unit : null;
}

// ---------- random stock ----------

const TICKS = 78;                      // price steps per day
const DAYS = 2520;                     // ten years of trading days
const HALF = DAYS / 2;
const STEP = 0.015 / Math.sqrt(TICKS); // 1.5% daily volatility
const START_ROOT = 10;                 // every stock starts at 100
// Prices are only seen once per step, so a touch is noticed slightly late.
// Moving each level closer by this much corrects the odds for that.
const LATE = 0.5826 * STEP;

// Graph nodes: levels 45 degrees apart from a start at 100. Index START is 100.
export const START = 36;
export const LEVELS = Array.from({ length: 197 }, (_, k) => (START_ROOT + (k - START) / 4) ** 2);
const LOGS = LEVELS.map(Math.log);

export const angleOf = k => (((k - START) % 8) + 8) % 8 * 45;

function rng(seed) { // mulberry32
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normals(rand) { // Marsaglia polar method
  let spare = null;
  return () => {
    if (spare !== null) {
      const x = spare;
      spare = null;
      return x;
    }
    let u, v, q;
    do {
      u = 2 * rand() - 1;
      v = 2 * rand() - 1;
      q = u * u + v * v;
    } while (q >= 1 || q === 0);
    const m = Math.sqrt((-2 * Math.log(q)) / q);
    spare = v * m;
    return u * m;
  };
}

// Ten years of coin-flip prices, recorded as moves between neighbouring levels.
// Each move: at level `k`, went `to` a neighbour, `back` = 1 if that is where
// it came from, `chance` = odds of that for a price with no memory, `half` =
// 0 for years 1-5 and 1 for years 6-10.
export function randomStock(seed) {
  const normal = normals(rng(seed));
  const drift = (-STEP * STEP) / 2; // keeps the expected price flat
  const moves = [];
  let x = LOGS[START];
  let from = -1;
  let at = START;
  for (let i = 0; i < DAYS * TICKS; i++) {
    x += drift + STEP * normal();
    let to;
    if (x >= LOGS[at + 1] - LATE) to = at + 1;
    else if (x <= LOGS[at - 1] + LATE) to = at - 1;
    else continue;
    if (from >= 0) {
      const other = 2 * at - from;
      moves.push({
        k: at,
        to,
        back: to === from ? 1 : 0,
        chance: Math.abs(LEVELS[other] - LEVELS[at]) / Math.abs(LEVELS[other] - LEVELS[from]),
        half: i < HALF * TICKS ? 0 : 1,
      });
    }
    from = at;
    at = to;
  }
  return moves;
}

// Extra bounces above chance, in percentage points. Null without any visits.
export function edge(moves) {
  if (!moves.length) return null;
  let sum = 0;
  for (const m of moves) sum += m.back - m.chance;
  return (100 * sum) / moves.length;
}

// Edge per angle for both halves, and the angle that looked best in years 1-5.
export function angleTest(moves, minVisits = 5) {
  const rows = [];
  for (let deg = 0; deg < 360; deg += 45) {
    const mine = moves.filter(m => angleOf(m.k) === deg);
    const first = mine.filter(m => m.half === 0);
    const later = mine.filter(m => m.half === 1);
    rows.push({ deg, first: edge(first), later: edge(later), visits: first.length });
  }
  let best = null;
  for (const r of rows) {
    if (r.visits >= minVisits && (!best || r.first > best.first)) best = r;
  }
  return { rows, best };
}
