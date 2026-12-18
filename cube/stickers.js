// The small graph: the 24 stickers of the 2x2 drawn as dots on 6 loops.
// Static geometry is built once; createStickerGraph(canvas, env) binds
// per-mount rendering and pointer handlers cleanly inside the SPA lifecycle.
//-----------------------------------------------------
import { Cube } from "./cube.js";

const R_IN = 0.75;
const R_OUT = 0.91;
const radius = v => (v < 0 ? R_IN : R_OUT);
const CENTRE = [0, 1, 2].map(i => {
  const t = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
  return [Math.cos(t) / Math.sqrt(3), Math.sin(t) / Math.sqrt(3)];
});

const stickers = [];
const id = {};
for (let i = 0; i < 8; i++) {
  for (let k = 0; k < 3; k++) {
    const pos = Cube.SLOTS[i];
    const n = Cube.SLOT_NORMALS[i][k];
    const a = n.findIndex(x => x !== 0);
    const [b, c] = [0, 1, 2].filter(q => q !== a);
    const A = CENTRE[b];
    const B = CENTRE[c];
    const d = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ex = [(B[0] - A[0]) / d, (B[1] - A[1]) / d];
    const ey = [-ex[1], ex[0]];
    const rb = radius(pos[b]);
    const rc = radius(pos[c]);
    const x = (rb * rb - rc * rc + d * d) / (2 * d);
    const h = Math.sqrt(rb * rb - x * x);
    const Va = CENTRE[a];
    const toward = (Va[0] - A[0]) * ey[0] + (Va[1] - A[1]) * ey[1] > 0 ? 1 : -1;
    const hs = h * toward * (n[a] < 0 ? 1 : -1);
    id[i * 3 + k] = stickers.length;
    stickers.push({ slot: i, k, axis: a, p: [A[0] + ex[0] * x + ey[0] * hs, A[1] + ex[1] * x + ey[1] * hs] });
  }
}

const loops = [];
for (let b = 0; b < 3; b++) {
  for (const v of [-1, 1]) {
    const f = Cube.FACE_AXIS.indexOf(b);
    loops.push({
      axis: b,
      v,
      r: radius(v),
      face: v > 0 ? f : -1,
      name: v > 0 ? "URF"[f] : { 0: "L", 1: "D", 2: "B" }[b],
    });
  }
}

const rotCW = (v, axis) => {
  const [x, y, z] = v;
  if (axis === 0) return [x, z, -y];
  if (axis === 1) return [-z, y, x];
  return [y, -x, z];
};

const same = (u, w) => u[0] === w[0] && u[1] === w[1] && u[2] === w[2];
const step = Cube.FACE_AXIS.map(axis => {
  const cw = stickers.map((s, j) => {
    const pos = Cube.SLOTS[s.slot];
    if (pos[axis] !== 1) return j;
    const np = rotCW(pos, axis);
    const nn = rotCW(Cube.SLOT_NORMALS[s.slot][s.k], axis);
    const slot = Cube.SLOTS.findIndex(q => same(q, np));
    const k = Cube.SLOT_NORMALS[slot].findIndex(q => same(q, nn));
    return id[slot * 3 + k];
  });
  const ccw = new Array(24);
  cw.forEach((to, from) => { ccw[to] = from; });
  return { cw, ccw };
});

function animated(j, m, t) {
  const f = (m / 3) | 0;
  const axis = Cube.FACE_AXIS[f];
  const s = stickers[j];
  if (Cube.SLOTS[s.slot][axis] !== 1) return s.p;
  const map = m % 3 === 2 ? step[f].ccw : step[f].cw;
  const chain = [j];
  for (let q = 0; q < (m % 3 === 1 ? 2 : 1); q++) chain.push(map[chain[chain.length - 1]]);
  const segs = chain.length - 1;
  const u = Math.min(segs - 1e-9, t * segs);
  const si = Math.floor(u);
  const w = u - si;
  const P = stickers[chain[si]].p;
  const Q = stickers[chain[si + 1]].p;
  if (s.axis === axis) {
    return [P[0] + (Q[0] - P[0]) * w, P[1] + (Q[1] - P[1]) * w];
  }
  const c = CENTRE[axis];
  const r = R_OUT;
  const a0 = Math.atan2(P[1] - c[1], P[0] - c[0]);
  let da = Math.atan2(Q[1] - c[1], Q[0] - c[0]) - a0;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  const a = a0 + da * w;
  return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
}

export function createStickerGraph(canvas, env) {
  const ctx = canvas.getContext("2d");
  let hover = -1;
  let frame = null;

  function draw(now) {
    const { w, h } = env.getSize();
    const C = env.colors;
    const state = env.getState();
    const turn = env.getTurn(now);
    const desktopLayout = env.isDesktop();

    ctx.clearRect(0, 0, w, h);
    const W = Math.min(w, h);
    const corner = !desktopLayout;
    const k = corner ? W / 3.45 : W / 3.3;
    const cx = corner ? w * 0.46 : w / 2;
    const cy = corner ? h * 0.56 : h / 2 + W * 0.04;
    frame = { cx, cy, k };
    const X = p => [cx + p[0] * k, cy + p[1] * k];
    const font = Math.max(11, Math.round(W * 0.032));
    const activeFace = turn ? (turn.m / 3) | 0 : -1;

    loops.forEach((L, li) => {
      const [x, y] = X(CENTRE[L.axis]);
      const on = L.face >= 0 && (L.face === activeFace || li === hover);
      ctx.beginPath();
      ctx.arc(x, y, L.r * k, 0, Math.PI * 2);
      ctx.setLineDash(L.face < 0 ? [4, 5] : []);
      ctx.strokeStyle = on ? C.cyan : L.face < 0 ? C.line : C.dim;
      ctx.lineWidth = on ? 3 : 2;
      ctx.stroke();
    });
    ctx.setLineDash([]);

    ctx.font = `${font}px font0, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    loops.forEach((L, li) => {
      if (L.face < 0) return;
      const c = CENTRE[L.axis];
      const n = Math.hypot(c[0], c[1]);
      const [x, y] = X([c[0] + (c[0] / n) * (R_OUT + 0.12), c[1] + (c[1] / n) * (R_OUT + 0.12)]);
      ctx.fillStyle = L.face === activeFace || li === hover ? C.cyan : C.fg;
      ctx.fillText(L.name, x, y);
    });

    const rDot = Math.max(4, W * 0.024);
    stickers.forEach((s, j) => {
      const p = turn ? animated(j, turn.m, turn.t) : s.p;
      const [x, y] = X(p);
      ctx.beginPath();
      ctx.arc(x, y, rDot, 0, Math.PI * 2);
      ctx.fillStyle = env.stickerColor(state, s.slot, s.k);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = C.body;
      ctx.stroke();
    });
  }

  function loopAt(x, y) {
    if (!frame) return -1;
    let best = -1;
    let bd = 14;
    loops.forEach((L, li) => {
      if (L.face < 0) return;
      const c = CENTRE[L.axis];
      const d = Math.abs(Math.hypot(x - (frame.cx + c[0] * frame.k), y - (frame.cy + c[1] * frame.k)) - L.r * frame.k);
      if (d < bd) { bd = d; best = li; }
    });
    return best;
  }

  const pt = e => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  canvas.addEventListener("pointermove", e => {
    const li = loopAt(...pt(e));
    canvas.style.cursor = li >= 0 ? "pointer" : "default";
    hover = li;
    env.markDirty();
  }, { signal: env.signal });

  canvas.addEventListener("pointerleave", () => {
    hover = -1;
    env.markDirty();
  }, { signal: env.signal });

  canvas.addEventListener("click", e => {
    const li = loopAt(...pt(e));
    if (li < 0) return;
    env.doMove(loops[li].face * 3 + (e.shiftKey ? 2 : 0));
  }, { signal: env.signal });

  return { draw };
}
