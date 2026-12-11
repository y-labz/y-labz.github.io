// 2x2 pocket cube model, shared by the page (main.js) and the BFS worker.
//
// Axes: x right (R), y up (U), z towards you (F). The eight corner slots sit
// at (±1, ±1, ±1). We only turn U, R and F, so the down-back-left corner
// (slot 7) never moves. That pins the cube in space: whole-cube rotations
// no longer count as new states, and what is left is exactly
// 7! * 3^6 = 3,674,160 positions.
//
// A state is { cp, co }: cp[slot] = which corner piece sits in that slot,
// co[slot] = its twist (0, 1, 2). The twist is the position of the piece's
// U/D sticker in the slot's sticker list, so moves are derived straight
// from geometry and can't disagree with the drawing.
//-----------------------------------------------------
const Cube = (() => {
  const SLOTS = [
    [ 1,  1,  1], // 0 UFR
    [-1,  1,  1], // 1 UFL
    [-1,  1, -1], // 2 UBL
    [ 1,  1, -1], // 3 UBR
    [ 1, -1,  1], // 4 DFR
    [-1, -1,  1], // 5 DFL
    [ 1, -1, -1], // 6 DBR
    [-1, -1, -1], // 7 DBL, never moves
  ];

  const det3 = (a, b, c) =>
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0]);

  // the three outward sticker normals of each slot, U/D first, then the
  // other two in the same rotational sense for every slot
  const SLOT_NORMALS = SLOTS.map(([x, y, z]) => {
    const n0 = [0, y, 0], a = [x, 0, 0], b = [0, 0, z];
    return det3(n0, a, b) > 0 ? [n0, a, b] : [n0, b, a];
  });

  const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const slotAt = p => SLOTS.findIndex(s => same(s, p));

  // clockwise quarter turn (seen from outside) about +axis: -90 degrees
  function rotCW(v, axis) {
    const [x, y, z] = v;
    if (axis === 0) return [x, z, -y];
    if (axis === 1) return [-z, y, x];
    return [y, -x, z];
  }

  const FACES = ["U", "R", "F"];
  const FACE_AXIS = [1, 0, 2];
  const SUFFIX = ["", "2", "'"];
  // move m = face * 3 + k, k = 0 quarter, 1 half, 2 inverse quarter
  const MOVE_NAMES = [];
  FACES.forEach(f => SUFFIX.forEach(s => MOVE_NAMES.push(f + s)));
  const INVERSE = [2, 1, 0, 5, 4, 3, 8, 7, 6];
  const HTM = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const QTM = [0, 2, 3, 5, 6, 8];

  // quarter turn of one face, as slot -> slot plus twist update
  const QUARTER = FACE_AXIS.map(axis => {
    const to = [], twist = [];
    for (let i = 0; i < 8; i++) {
      if (SLOTS[i][axis] !== 1) { to.push(i); twist.push([0, 1, 2]); continue; }
      const j = slotAt(rotCW(SLOTS[i], axis));
      to.push(j);
      // sticker k of slot i lands on sticker twist[k] of slot j
      twist.push(SLOT_NORMALS[i].map(n => {
        const r = rotCW(n, axis);
        return SLOT_NORMALS[j].findIndex(m => same(m, r));
      }));
    }
    return { to, twist };
  });

  function quarter(state, f) {
    const { to, twist } = QUARTER[f];
    const cp = new Array(8), co = new Array(8);
    for (let i = 0; i < 8; i++) {
      cp[to[i]] = state.cp[i];
      co[to[i]] = twist[i][state.co[i]];
    }
    return { cp, co };
  }

  function applyMove(state, m) {
    const f = (m / 3) | 0, times = (m % 3) + 1;
    for (let t = 0; t < times; t++) state = quarter(state, f);
    return state;
  }

  const solved = () => ({ cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0] });

  // ---- coordinates: index = perm * 729 + ori, solved = 0 ----
  const N_PERM = 5040, N_ORI = 729, N = N_PERM * N_ORI;
  const FACT = [720, 120, 24, 6, 2, 1, 1];

  function encodePerm(cp) {
    let idx = 0;
    for (let i = 0; i < 7; i++) {
      let smaller = 0;
      for (let j = i + 1; j < 7; j++) if (cp[j] < cp[i]) smaller++;
      idx += smaller * FACT[i];
    }
    return idx;
  }

  function decodePerm(idx) {
    const pool = [0, 1, 2, 3, 4, 5, 6], cp = [];
    for (let i = 0; i < 7; i++) {
      const k = (idx / FACT[i]) | 0;
      idx -= k * FACT[i];
      cp.push(pool.splice(k, 1)[0]);
    }
    cp.push(7);
    return cp;
  }

  function encodeOri(co) {
    let idx = 0;
    for (let i = 0; i < 6; i++) idx = idx * 3 + co[i];
    return idx;
  }

  function decodeOri(idx) {
    const co = new Array(8).fill(0);
    let sum = 0;
    for (let i = 5; i >= 0; i--) { co[i] = idx % 3; sum += co[i]; idx = (idx / 3) | 0; }
    co[6] = (3 - (sum % 3)) % 3;
    return co;
  }

  const encode = s => encodePerm(s.cp) * N_ORI + encodeOri(s.co);
  const decode = i => {
    const p = (i / N_ORI) | 0;
    return { cp: decodePerm(p), co: decodeOri(i - p * N_ORI) };
  };

  // move tables for the BFS: perm and twist change independently
  function moveTables() {
    const permT = new Uint16Array(N_PERM * 9);
    const oriT = new Uint16Array(N_ORI * 9);
    const zero = new Array(8).fill(0), id = [0, 1, 2, 3, 4, 5, 6, 7];
    for (let p = 0; p < N_PERM; p++) {
      const s = { cp: decodePerm(p), co: zero };
      for (let m = 0; m < 9; m++) permT[p * 9 + m] = encodePerm(applyMove(s, m).cp);
    }
    for (let o = 0; o < N_ORI; o++) {
      const s = { cp: id, co: decodeOri(o) };
      for (let m = 0; m < 9; m++) oriT[o * 9 + m] = encodeOri(applyMove(s, m).co);
    }
    return { permT, oriT };
  }

  return {
    SLOTS, SLOT_NORMALS, FACE_AXIS, MOVE_NAMES, INVERSE, HTM, QTM,
    N, N_ORI, applyMove, solved, encode, decode, moveTables,
  };
})();

if (typeof module !== "undefined") module.exports = Cube;
