// The Pocket Cube is a Graph: page logic.
// Draws the cube on a canvas by hand (no 3D library), shows the current
// node and its 9 neighbours, floods the whole state graph with BFS in a
// web worker, and solves by walking downhill through the BFS layers.
//-----------------------------------------------------
const banner = `
█▀█ █▀█ █▀▀ █ █ █▀▀ ▀█▀   █▀▀ █ █ █▀▄ █▀▀
█▀▀ █ █ █   █▀▄ █▀▀  █    █   █ █ █▀▄ █▀▀
▀   ▀▀▀ ▀▀▀ ▀ ▀ ▀▀▀  ▀    ▀▀▀ ▀▀▀ ▀▀  ▀▀▀`.slice(1);

const C = {
  bg: "#1F2335", panel: "#24283B", line: "#3B4261", fg: "#C0CAF5", dim: "#737AA2",
  green: "#9ECE6A", yellow: "#E0AF68", red: "#F7768E", cyan: "#2AC3DE",
  orange: "#FF9E64", purple: "#BB9AF7", unknown: "#565F89", body: "#16161E",
};
// sticker colours by outward normal
const FACE_COLOR = {
  "0,1,0": "#E6E9F5",   // U white
  "0,-1,0": "#F5D04C",  // D yellow
  "1,0,0": "#F7506E",   // R red
  "-1,0,0": "#FF9E64",  // L orange
  "0,0,1": "#73D35B",   // F green
  "0,0,-1": "#5A8DF5",  // B blue
};
const fmt = n => n.toLocaleString("en-US");
const short = n => n >= 1e6 ? (n / 1e6).toFixed(2) + "M"
  : n >= 9950 ? Math.round(n / 1e3) + "k" : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(n);

//-----------------------------------------------------
// state
let cur = Cube.solved();
let curIdx = 0;
let movesMade = 0;
const queue = [];        // pending move numbers
let anim = null;         // { m, t0, dur }
let view = { yaw: -0.62, pitch: 0.5 };
let dirty = true;

const dist = { htm: null, qtm: null };
const layers = { htm: [], qtm: [] };      // counts revealed so far
const pending = { htm: [], qtm: [] };     // worker results waiting to be shown
const bfsState = { htm: "idle", qtm: "idle" };
const MAX_DEPTH = { htm: 11, qtm: 14 };
let metric = "htm";
let logScale = false;
let solveAfterBfs = false;
let mathStatus, mathBackdrop, mathTrack, mathScroll;
const mathFacts = [
  "|V| = 24 · |E| = 48", "7! × 3^6 = 3,674,160", "G = <U,R,F>",
  "deg(v) = 4 · 2|E| = 4|V|", "6 loops × 8 = 2 × 24",
  "U^4 = R^4 = F^4 = e", "P^T P = I", "P ∈ {0,1}^(24×24)",
  "x' = P x", "HTM: deg(g) = 9", "QTM: deg(g) = 6",
  "d(e,e) = 0", "L_d = {g : d(e,g) = d}", "Σ |L_d| = |G|",
  "diam(HTM) = 11", "diam(QTM) = 14",
  "d(g,h) = d(h,g)", "d(g,h) ≤ d(g,k)+d(k,h)"
];
const mathLines = [];
function renderMath() {
  if (!mathTrack) return;
  const rows = Math.ceil(mathBackdrop.clientHeight / 18) + 2;
  const lines = mathFacts.concat(mathLines);
  const count = Math.max(rows, lines.length);
  const block = document.createElement("div");
  block.textContent = Array.from({length:count}, (_,i) => lines[i % lines.length]).join("\n") + "\n";
  mathTrack.replaceChildren(block, block.cloneNode(true));
  const height = block.getBoundingClientRect().height;
  if (!height) return;
  const offset = mathScroll ? (Number(mathScroll.currentTime) || 0) * .012 % height : 0;
  if (mathScroll) mathScroll.cancel();
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && mathTrack.animate) {
    mathScroll = mathTrack.animate([{transform:"translateY(0)"},{transform:"translateY(-"+height+"px)"}], {duration:height/.012,iterations:Infinity,easing:"linear"});
    mathScroll.currentTime = offset/.012;
  }
}
function mathLog(line) {
  mathLines.push(line);
  if (mathLines.length > 32) mathLines.shift();
  renderMath();
}
function mathProgress() {
  if (!mathStatus) return;
  const n = layers.htm.reduce((a,b)=>a+b,0);
  const label = solveAfterBfs ? "Building distance map · " + fmt(n) + " / " + fmt(Cube.N)
    : anim ? "Turning " + Cube.MOVE_NAMES[anim.m] + " · " + queue.length + " queued"
    : bfsState.htm === "running" ? "BFS · " + fmt(n) + " / " + fmt(Cube.N)
    : dist.htm ? "Distance to solved: " + dist.htm[curIdx] + " moves" : "Ready";
  if (mathStatus.textContent !== label) mathStatus.textContent = label;
  document.getElementById("btn-solve").textContent = solveAfterBfs ? "building map…" : "solve";
}
function setupMath() {
  const stage = document.querySelector("#sticker-panel .stage");
  mathBackdrop = document.createElement("pre");
  mathBackdrop.setAttribute("aria-hidden","true");
  Object.assign(mathBackdrop.style,{position:"absolute",inset:"0",margin:"0",padding:"12px",overflow:"hidden",whiteSpace:"pre-wrap",font:"11px/1.65 monospace",color:C.cyan,opacity:".15",pointerEvents:"none"});
  if (getComputedStyle(stage).position === "static") stage.style.position = "relative";
  stage.prepend(mathBackdrop);
  mathTrack = document.createElement("div");
  mathBackdrop.append(mathTrack);
  mathBackdrop.style.whiteSpace = "pre";
  mathBackdrop.style.zIndex = "1";
  renderMath();
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(renderMath).observe(stage);
  else window.addEventListener("resize", renderMath);
  mathStatus = document.createElement("div");
  mathStatus.setAttribute("role","status");
  Object.assign(mathStatus.style,{color:C.cyan,font:"12px/1.5 monospace",padding:"6px 0"});
  stage.after(mathStatus);
  mathProgress();
}
let shown = [];          // animated bar heights (0..1)

//-----------------------------------------------------
// canvases
const cubeCv = document.getElementById("cube");
const graphCv = document.getElementById("graph");
const histCv = document.getElementById("hist");
const cubeCtx = cubeCv.getContext("2d");
const graphCtx = graphCv.getContext("2d");
const histCtx = histCv.getContext("2d");

function fit(cv) {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  cv.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}
let sizes = {};
// Phones get one panel: the sticker graph with a small cube in its corner.
// Desktops get the cube in its own panel beside the sticker graph.
const desktopQuery = window.matchMedia("(min-width: 761px)");
let desktopLayout = null;
function placeCube() {
  const desk = desktopQuery.matches;
  if (desk === desktopLayout) return;
  desktopLayout = desk;
  const cubePanel = document.getElementById("cube-panel");
  const stickerPanel = document.getElementById("sticker-panel");
  const parts = ["moves", "status"].map(id => document.getElementById(id));
  const actions = document.querySelector(".main-actions");
  const legend = stickerPanel.querySelector(".legend");
  if (desk) {
    cubePanel.append(cubeCv, parts[0], actions, parts[1]);
  } else {
    stickerPanel.querySelector(".stage").append(cubeCv);
    stickerPanel.insertBefore(actions, legend);
    stickerPanel.insertBefore(parts[0], legend);
    stickerPanel.append(parts[1]);
  }
  document.getElementById("sticker-title").textContent =
    desk ? "// the sticker graph" : "// the cube as a graph";
}

function resize() {
  placeCube();
  sizes = { cube: fit(cubeCv), graph: fit(graphCv), hist: fit(histCv), sticker: fit(stickerCv) };
  dirty = true;
}

//-----------------------------------------------------
// 3D drawing
function rotAxis(v, axis, a) {
  const c = Math.cos(a), s = Math.sin(a), [x, y, z] = v;
  if (axis === 0) return [x, y * c - z * s, y * s + z * c];
  if (axis === 1) return [x * c + z * s, y, -x * s + z * c];
  return [x * c - y * s, x * s + y * c, z];
}
function toView(v) {
  let [x, y, z] = rotAxis(v, 1, view.yaw);
  return rotAxis([x, y, z], 0, view.pitch);
}
const LIGHT = (() => { const l = [-0.35, 0.8, 0.5], n = Math.hypot(...l); return l.map(x => x / n); })();
const CAM = 7;

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k), g = Math.min(255, ((n >> 8) & 255) * k), b = Math.min(255, (n & 255) * k);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function moveAngle(m) {
  return [-Math.PI / 2, -Math.PI, Math.PI / 2][m % 3];
}

// colour of sticker k of slot i (k indexes Cube.SLOT_NORMALS[i])
function stickerColor(state, i, k) {
  return FACE_COLOR[Cube.SLOT_NORMALS[state.cp[i]][(k - state.co[i] + 3) % 3].join(",")];
}

function easedTurn(now) {
  if (!anim) return null;
  const t = Math.min(1, (now - anim.t0) / anim.dur);
  return { m: anim.m, t: t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 };
}

// draw a cube state centred at (cx, cy); turn = { m, t } animates a layer
function drawCube(ctx, state, cx, cy, size, turn) {
  const k = size / 3.1;
  const axis = turn ? Cube.FACE_AXIS[(turn.m / 3) | 0] : -1;
  const ang = turn ? moveAngle(turn.m) * turn.t : 0;
  const proj = p => {
    const s = CAM / (CAM - p[2]);
    return [cx + p[0] * s * k, cy - p[1] * s * k];
  };

  const cubies = [];
  for (let i = 0; i < 8; i++) {
    const slot = Cube.SLOTS[i];
    const moving = turn && slot[axis] === 1;
    const place = v => toView(moving ? rotAxis(v, axis, ang) : v);
    const piece = state.cp[i], tw = state.co[i];
    const center = slot.map(x => x * 0.5);
    const faces = [];
    for (let a = 0; a < 3; a++) {
      for (const sg of [-1, 1]) {
        const n = [0, 0, 0]; n[a] = sg;
        const kk = Cube.SLOT_NORMALS[i].findIndex(q => q[0] === n[0] && q[1] === n[1] && q[2] === n[2]);
        const color = kk < 0 ? null : stickerColor(state, i, kk);
        const u = [0, 0, 0], w = [0, 0, 0];
        u[(a + 1) % 3] = 1; w[(a + 2) % 3] = 1;
        const quad = (off, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sw]) =>
          proj(place([0, 1, 2].map(j => center[j] + off * n[j] + h * (su * u[j] + sw * w[j])))));
        const nv = place(n);
        const fc = place(center.map((x, j) => x + 0.5 * n[j]));
        const toCam = [-fc[0], -fc[1], CAM - fc[2]];
        if (nv[0] * toCam[0] + nv[1] * toCam[1] + nv[2] * toCam[2] <= 0) continue;
        const light = 0.62 + 0.38 * Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);
        faces.push({ body: quad(0.49, 0.49), sticker: color && quad(0.495, 0.39), color, light });
      }
    }
    cubies.push({ depth: toView(moving ? rotAxis(center, axis, ang) : center)[2], moving, faces });
  }

  // the turning layer and the rest are split by a plane, so draw the
  // group farther from the camera first, then sort within each group
  let layerFirst = false;
  if (turn) {
    const av = [0, 0, 0]; av[axis] = 1;
    const avv = toView(av);
    layerFirst = avv[2] < 0;
  }
  cubies.sort((a, b) => {
    if (turn && a.moving !== b.moving) return (a.moving === layerFirst) ? -1 : 1;
    return a.depth - b.depth;
  });

  const poly = pts => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
    ctx.closePath();
  };
  ctx.lineJoin = "round";
  for (const cb of cubies) {
    for (const f of cb.faces) {
      poly(f.body);
      ctx.fillStyle = C.body;
      ctx.fill();
      ctx.strokeStyle = C.body;
      ctx.lineWidth = Math.max(1, k * 0.03);
      ctx.stroke();
      if (f.sticker) {
        const col = shade(f.color, f.light);
        poly(f.sticker);
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(1, k * 0.09);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
}

//-----------------------------------------------------
// panel: cube
function drawCubePanel(now) {
  const { w, h } = sizes.cube;
  cubeCtx.clearRect(0, 0, w, h);
  drawCube(cubeCtx, cur, w / 2, h / 2, Math.min(w, h) * (desktopLayout ? 0.74 : 0.8), easedTurn(now));
}

//-----------------------------------------------------
// panel: you are here
let graphNodes = [];

function relationColor(dn, dc) {
  if (dn == null || dc == null) return C.unknown;
  return dn < dc ? C.green : dn > dc ? C.red : C.yellow;
}

function drawGraphPanel() {
  const { w, h } = sizes.graph;
  const ctx = graphCtx;
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, W = Math.min(w, h);
  const R = W * 0.34, rn = W * 0.08, rc = W * 0.13;
  const d = dist.htm;
  const dc = d ? d[curIdx] : null;
  const font = Math.max(11, Math.round(W * 0.03));

  graphNodes = Cube.HTM.map((m, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 9;
    const s = Cube.applyMove(cur, m);
    const idx = Cube.encode(s);
    return { m, s, idx, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), r: rn, dn: d ? d[idx] : null };
  });

  // edges with move labels
  ctx.font = `${font}px font0, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const n of graphNodes) {
    const col = relationColor(n.dn, dc);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(n.x, n.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const n of graphNodes) {
    const lx = cx + (n.x - cx) * 0.56, ly = cy + (n.y - cy) * 0.56;
    const label = Cube.MOVE_NAMES[n.m];
    const tw = ctx.measureText(label).width + 8;
    ctx.fillStyle = C.bg;
    ctx.fillRect(lx - tw / 2, ly - font * 0.7, tw, font * 1.4);
    ctx.fillStyle = C.fg;
    ctx.fillText(label, lx, ly);
  }

  const node = (x, y, r, col, state, lw) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = col;
    ctx.stroke();
    drawCube(ctx, state, x, y, r * 1.55, null);
  };

  for (const n of graphNodes) {
    node(n.x, n.y, n.r, relationColor(n.dn, dc), n.s, 2);
    ctx.fillStyle = relationColor(n.dn, dc);
    const ux = (n.x - cx) / R, uy = (n.y - cy) / R, off = n.r + font * (0.6 + 0.6 * Math.abs(uy));
    ctx.fillText(n.dn == null ? "d=?" : "d=" + n.dn, n.x + ux * off, n.y + uy * off);
  }
  node(cx, cy, rc, C.cyan, cur, 3);
  ctx.fillStyle = C.cyan;
  ctx.textAlign = "left";
  ctx.fillText(dc == null ? "you · d=?" : "you · d=" + dc, font * 0.6, font * 1.1);
}

//-----------------------------------------------------
// panel: BFS histogram
function drawHistPanel() {
  const { w, h } = sizes.hist;
  const ctx = histCtx;
  ctx.clearRect(0, 0, w, h);
  const L = layers[metric];
  const nSlots = MAX_DEPTH[metric] + 1;
  const font = Math.max(10, Math.min(15, Math.round(w / (nSlots * 3.6))));
  const top = font * 4.2, bottom = font * 2.6, left = 6, right = 6;
  const bw = (w - left - right) / nSlots;
  const ph = h - top - bottom;
  const found = L.reduce((a, b) => a + b, 0);
  const maxCount = Math.max(1, ...L);
  const dc = dist[metric] ? dist[metric][curIdx] : null;

  ctx.font = `${font}px font0, monospace`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = C.dim;
  ctx.fillText(`states found ${fmt(found)} / ${fmt(Cube.N)}`, left, font * 1.2);
  if (found === Cube.N) {
    ctx.fillStyle = C.orange;
    ctx.fillText(`God's number = ${L.length - 1}`, left, font * 2.5);
  } else if (bfsState[metric] === "idle") {
    ctx.fillStyle = C.fg;
    ctx.fillText("press [run BFS] to flood the graph", left, font * 2.5);
  }

  // baseline
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, top + ph + 0.5);
  ctx.lineTo(w - right, top + ph + 0.5);
  ctx.stroke();

  ctx.textAlign = "center";
  for (let i = 0; i < nSlots; i++) {
    const x = left + i * bw;
    const target = i < L.length
      ? (logScale ? Math.log10(L[i] + 1) / Math.log10(maxCount + 1) : L[i] / maxCount)
      : 0;
    shown[i] = shown[i] == null ? 0 : shown[i] + (target - shown[i]) * 0.18;
    if (Math.abs(shown[i] - target) > 0.001) dirty = true;
    const bh = Math.max(i < L.length ? 2 : 0, shown[i] * ph);
    const hue = 120 - (i / (nSlots - 1)) * 120;
    ctx.fillStyle = i < L.length ? `hsl(${hue + 90}, 70%, 65%)` : C.line;
    ctx.fillRect(x + bw * 0.14, top + ph - bh, bw * 0.72, bh);
    if (i === dc) {
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + bw * 0.08, top + ph - bh - 4, bw * 0.84, bh + 4);
      ctx.fillStyle = C.cyan;
      ctx.fillText("▼you", x + bw / 2, top + ph - bh - font * 1.7 - 4);
    }
    if (i < L.length) {
      ctx.fillStyle = C.fg;
      ctx.fillText(short(L[i]), x + bw / 2, top + ph - bh - font * 0.45 - (i === dc ? 4 : 0));
    }
    ctx.fillStyle = i < L.length ? C.fg : C.line;
    ctx.fillText(String(i), x + bw / 2, top + ph + font * 1.3);
  }
  ctx.fillStyle = C.dim;
  ctx.fillText("moves from solved", w / 2, h - font * 0.2);
}

//-----------------------------------------------------
// status line
function updateStatus() {
  mathProgress();
  const dh = dist.htm ? dist.htm[curIdx] : "?";
  const dq = dist.qtm ? dist.qtm[curIdx] : "?";
  document.getElementById("status").textContent =
    `node #${fmt(curIdx)}${curIdx === 0 ? " (solved)" : ""}\n` +
    `distance ${dh} half-turn · ${dq} quarter-turn · moves made ${movesMade}`;
}

function stateChanged() {
  curIdx = Cube.encode(cur);
  updateStatus();
  dirty = true;
}

//-----------------------------------------------------
// main loop
function frame(now) {
  if (anim && now - anim.t0 >= anim.dur) {
    cur = Cube.applyMove(cur, anim.m);
    movesMade++;
    anim = null;
    stateChanged();
  }
  if (!anim && queue.length) {
    const m = queue.shift();
    anim = { m, t0: now, dur: m % 3 === 1 ? 340 : 230 };
    mathLog(Cube.MOVE_NAMES[m] + (m % 3 === 1 ? " : 6 × 2-cycles" : " : 3 × 4-cycles"));
    mathProgress();
  }
  if (anim || dirty) {
    drawCubePanel(now);
    drawStickerPanel(now);
  }
  if (dirty) {
    dirty = false;
    drawGraphPanel();
    drawHistPanel();
  }
  requestAnimationFrame(frame);
}

function doMove(m) {
  if (queue.length < 30) queue.push(m);
}

//-----------------------------------------------------
// BFS in a worker
let worker = null;
function runBfs(which) {
  if (bfsState[which] !== "idle") return;
  bfsState[which] = "running";
  mathProgress();
  if (!worker) {
    try {
      worker = new Worker("bfs-worker.js");
    } catch (err) {
      simlog("! web workers are blocked here (open the page over http, not file://)");
      bfsState[which] = "idle";
      solveAfterBfs = false;
      mathProgress();
      mathStatus.textContent = "BFS unavailable: worker could not start";
      return;
    }
    worker.onmessage = onWorker;
  }
  if (which === metric) layers[which] = [];
  simlog(`\n> bfs --from solved --metric ${which === "htm" ? "half-turn (9 edges/node)" : "quarter-turn (6 edges/node)"}`);
  worker.postMessage({ metric: which });
  if (which === "htm") document.getElementById("btn-bfs").disabled = true;
}

function onWorker(e) {
  pending[e.data.metric].push(e.data);
  if (!revealing) revealNext();
}

// show worker results one layer at a time so the ripple is visible
let revealing = false;
function revealNext() {
  const which = pending.htm.length ? "htm" : pending.qtm.length ? "qtm" : null;
  if (!which) { revealing = false; return; }
  revealing = true;
  const msg = pending[which].shift();
  const loud = which === metric;
  if (msg.type === "layer") {
    layers[which][msg.depth] = msg.count;
    mathLog(which.toUpperCase() + ' · L[' + msg.depth + '] = ' + fmt(msg.count));
    mathProgress();
    if (loud) simlog(`  depth ${String(msg.depth).padStart(2)}: ${fmt(msg.count).padStart(9)} new states`);
    dirty = true;
    setTimeout(revealNext, loud ? (msg.depth < 3 ? 260 : 380) : 0);
    return;
  }
  // done
  dist[which] = msg.dist;
  bfsState[which] = "done";
  const L = layers[which];
  if (which === "htm") {
    simlog(`  graph exhausted: ${fmt(Cube.N)} nodes, ${fmt(msg.edges)} edges checked in ${Math.round(msg.ms)} ms`);
    simlog(`  deepest layer = ${L.length - 1} → God's number for the 2x2 is ${L.length - 1}`);
    simlog(`  only ${fmt(L[L.length - 1])} positions need that many moves`);
    simlog(`  ${fmt(L[9])} states (${(100 * L[9] / Cube.N).toFixed(1)}%) sit at distance 9`);
    runBfs("qtm");
  } else {
    simlog(`  quarter-turn graph done: God's number = ${L.length - 1} (toggle the metric to see it)`);
  }
  updateStatus();
  dirty = true;
  if (solveAfterBfs && dist.htm) { solveAfterBfs = false; solve(); }
  setTimeout(revealNext, 200);
}

//-----------------------------------------------------
// shortest-path solve: walk downhill through the BFS layers
function solve() {
  if (!dist.htm) {
    solveAfterBfs = true;
    mathProgress();
    simlog("\n> solve needs the distance map first, running BFS");
    runBfs("htm");
    return;
  }
  queue.length = 0;
  let s = anim ? Cube.applyMove(cur, anim.m) : cur;
  let idx = Cube.encode(s);
  const path = [];
  while (dist.htm[idx] > 0) {
    const d = dist.htm[idx];
    for (const m of Cube.HTM) {
      const t = Cube.applyMove(s, m), j = Cube.encode(t);
      if (dist.htm[j] === d - 1) { path.push(m); s = t; idx = j; break; }
    }
  }
  if (!path.length) { simlog("\n> already solved, node #0"); return; }
  simlog(`\n> solve: ${path.map(m => Cube.MOVE_NAMES[m]).join(" ")}`);
  simlog(`  ${path.length} moves, each one layer closer: ${path.map((_, i) => path.length - i).join(" → ")} → 0`);
  mathLog('path: ' + path.map(m => Cube.MOVE_NAMES[m]).join(' '));
  mathProgress();
  path.forEach(doMove);
}

//-----------------------------------------------------
// UI
function setupUi() {
  document.getElementById("banner").textContent = banner;
  const moves = document.getElementById("moves");
  Cube.MOVE_NAMES.forEach((name, m) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.title = `turn ${name}  (key: ${name[0].toLowerCase()}${name.endsWith("'") ? " with shift" : ""})`;
    b.onclick = () => doMove(m);
    moves.appendChild(b);
  });

  document.getElementById("btn-random").onclick = () => {
    queue.length = 0;
    anim = null;
    const idx = Math.floor(Math.random() * Cube.N);
    cur = Cube.decode(idx);
    movesMade = 0;
    stateChanged();
    const d = dist.htm ? ` at distance ${dist.htm[idx]}` : "";
    simlog(`\n> jump to random node #${fmt(idx)}${d}`);
  };
  document.getElementById("btn-reset").onclick = () => {
    queue.length = 0;
    anim = null;
    cur = Cube.solved();
    movesMade = 0;
    stateChanged();
  };
  document.getElementById("btn-solve").onclick = solve;
  document.getElementById("btn-bfs").onclick = () => runBfs("htm");
  const metricBtn = document.getElementById("btn-metric");
  metricBtn.onclick = () => {
    metric = metric === "htm" ? "qtm" : "htm";
    metricBtn.textContent = metric === "htm" ? "metric: half turns" : "metric: quarter turns";
    shown = [];
    dirty = true;
  };
  const scaleBtn = document.getElementById("btn-scale");
  scaleBtn.onclick = () => {
    logScale = !logScale;
    scaleBtn.textContent = logScale ? "scale: log" : "scale: linear";
    dirty = true;
  };

  window.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const f = "urf".indexOf(e.key.toLowerCase());
    if (f < 0) return;
    doMove(f * 3 + (e.shiftKey ? 2 : 0));
  });

  // drag to look around
  let drag = null;
  cubeCv.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch };
    cubeCv.setPointerCapture(e.pointerId);
  });
  cubeCv.addEventListener("pointermove", e => {
    if (!drag) return;
    view.yaw = drag.yaw + (e.clientX - drag.x) * 0.01;
    view.pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.01));
    dirty = true;
  });
  const end = () => { drag = null; };
  cubeCv.addEventListener("pointerup", end);
  cubeCv.addEventListener("pointercancel", end);

  // click a neighbour to walk along that edge
  graphCv.addEventListener("click", e => {
    const r = graphCv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = graphNodes.find(n => Math.hypot(n.x - x, n.y - y) < n.r * 1.1);
    if (hit) doMove(hit.m);
  });

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(resize, 100); });
}

async function intro() {
  terminal.typeDelay = 18;
  terminal.maxLines = 300;
  refreshCursor();
  simlog("[ " + new Date().toLocaleString() + " ]");
  await queueLog("pocket cube graph explorer · y-labz, 2026-12 🚀");
  simlog(`nodes : ${fmt(Cube.N)}  (7! × 3^6)`);
  simlog("edges : 9 per node  (U U2 U' R R2 R' F F2 F')");
  simlog("start : node #0, the solved cube");
  await queueLog("> press [run BFS] to visit every node");
}

setupUi();
setupMath();
resize();
stateChanged();
document.fonts.ready.then(() => { dirty = true; });
requestAnimationFrame(frame);
intro();
