// The Pocket Cube is a Graph: SPA topic module.
//-----------------------------------------------------
import { Cube } from "./cube.js";
import { createStickerGraph } from "./stickers.js";
import { TerminalLog, ignoreAbort } from "../js/core/terminal.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const CUBE_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Random", "random"],
  ["F4", "CRT", "crt"],
  ["F7", "Solve", "solve"],
  ["F8", "BFS", "bfs"],
  ["F10", "Home", "home"],
];

const CUBE_TAGLINE = "every position is a node · every turn is an edge";

const CUBE_HELP = [
  [["CONTROLS", "green"]],
  [["  drag 3D cube      ", "yellow"], ["rotate camera around the cube", "fg"]],
  [["  tap sticker loop  ", "yellow"], ["turn that face along the loop", "fg"]],
  [["  click neighbour   ", "yellow"], ["step in the state graph", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help          ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme         ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Random        ", "cyan"], ["jump to a random state", "fg"]],
  [["  F4  CRT           ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Solve         ", "cyan"], ["run shortest path to solved", "fg"]],
  [["  F8  BFS           ", "cyan"], ["flood all 3,674,160 states", "fg"]],
  [["  F10 Home          ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  u u2 u' r r2 r'   ", "cyan"], ["turn cube faces (also f f2 f')", "fg"]],
  [["  random solve bfs  ", "cyan"], ["control cube & BFS solver", "fg"]],
  [["  reset             ", "cyan"], ["reset to solved state", "fg"]],
  [["  font [n|+|-]      ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]      ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const CUBE_NOTES_HTML = `
  <p>
    Pick up a scrambled pocket cube. Every way its stickers can be arranged is a
    <b>node</b>. Every face turn takes you from one node to another, so it is an
    <b>edge</b>. Every turn can be undone, so the edges go both ways. Solving
    the cube is just finding a path from where you are to one special node.
  </p>
  <p>
    A second, much smaller graph hides in the same cube, made of
    <b>stickers</b>. Each layer has a ring of 8 stickers round its edge; draw each
    ring as a loop, and every sticker sits where two loops cross. That is
    24 vertices and 48 edges, each vertex with exactly 4 neighbours. A turn slides
    one loop two places along itself and spins that face's own 4 stickers. The
    three dashed loops run through the corner we keep still, so they never turn.
  </p>
  <p>
    Back to the big <b>state graph</b>. We only turn <b>U</b>, <b>R</b> and <b>F</b>,
    so the down-back-left corner never moves. The other 7 corners can go into their
    places in 7! = 5,040 ways and each can be twisted 3 ways, except the last.
    That gives 5,040 × 3<sup>6</sup> = <b>3,674,160</b> nodes, each with 9 edges
    (U, U2, U', R, R2, R', F, F2, F').
  </p>
  <p>
    <b>Breadth-first search</b> explores it like a ripple. The last layer is depth
    <b>11</b> (<b>God's number</b> for the 2×2). In quarter turns, it is 14.
    Once BFS labels every node with its distance, solving is stepping downhill.
  </p>
  <p class="dim">
    The <a href="/maze/">maze</a> was carved with depth-first search.
    Here we flood the graph breadth-first in a web worker in under a second.
  </p>
`;

const banner = `
█▀█ █▀█ █▀▀ █ █ █▀▀ ▀█▀   █▀▀ █ █ █▀▄ █▀▀
█▀▀ █ █ █   █▀▄ █▀▀  █    █   █ █ █▀▄ █▀▀
▀   ▀▀▀ ▀▀▀ ▀ ▀ ▀▀▀  ▀    ▀▀▀ ▀▀▀ ▀▀  ▀▀▀`.slice(1);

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

const LIGHT = (() => {
  const l = [-0.35, 0.8, 0.5];
  const n = Math.hypot(...l);
  return l.map(x => x / n);
})();
const CAM = 7;

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k);
  const g = Math.min(255, ((n >> 8) & 255) * k);
  const b = Math.min(255, (n & 255) * k);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function rotAxis(v, axis, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const [x, y, z] = v;
  if (axis === 0) return [x, y * c - z * s, y * s + z * c];
  if (axis === 1) return [x * c + z * s, y, -x * s + z * c];
  return [x * c - y * s, x * s + y * c, z];
}

function moveAngle(m) {
  return [-Math.PI / 2, -Math.PI, Math.PI / 2][m % 3];
}

function stickerColor(state, i, k) {
  return FACE_COLOR[Cube.SLOT_NORMALS[state.cp[i]][(k - state.co[i] + 3) % 3].join(",")];
}

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled cube-tiled">
          <div class="cube-col">
            <section class="tui-panel" id="cube-panel">
              <div class="tui-panel-head">
                <span class="title-box">the cube</span>
                <span class="hint-box">drag to rotate</span>
              </div>
              <div class="tui-stage">
                <canvas id="cube" title="drag to look around"></canvas>
              </div>
              <div class="moves cube-moves" id="moves"></div>
              <div class="tui-actions main-actions">
                <button id="btn-random" class="primary" title="Jump to a uniformly random node of the graph">random</button>
                <button id="btn-solve" class="primary" title="Walk downhill to solved along a shortest path">solve</button>
                <button id="btn-reset" class="push-right">reset</button>
              </div>
            </section>

            <section class="tui-panel" id="sticker-panel">
              <div class="tui-panel-head">
                <span class="title-box" id="sticker-title">sticker graph</span>
                <span class="hint-box">tap a loop</span>
              </div>
              <div class="tui-stage">
                <canvas id="stickers"></canvas>
              </div>
              <div class="tui-meta">
                <span id="status"></span>
                <span id="math-status" role="status"></span>
              </div>
            </section>
          </div>

          <div class="cube-col">
            <section class="tui-panel" id="graph-panel">
              <div class="tui-panel-head">
                <span class="title-box">you are here</span>
                <span class="hint-box">click neighbour</span>
              </div>
              <div class="tui-stage">
                <canvas id="graph"></canvas>
              </div>
              <div class="tui-meta cube-legend">
                <span class="g">● closer</span>
                <span class="y">● same</span>
                <span class="r">● farther</span>
              </div>
            </section>

            <section class="tui-panel" id="explorer-panel">
              <div class="tui-panel-head">
                <span class="title-box">explorer</span>
                <span class="tabs" role="tablist">
                  <button type="button" class="tab on" data-ctab="bfs">BFS</button>
                  <button type="button" class="tab" data-ctab="log">Log</button>
                  <button type="button" class="tab" data-ctab="notes">Notes</button>
                </span>
              </div>
              <div class="cube-tab-pane" id="pane-bfs">
                <div class="tui-stage">
                  <canvas id="hist"></canvas>
                </div>
                <div class="tui-actions">
                  <button id="btn-bfs">run BFS</button>
                  <button id="btn-metric" class="toggle">half turns</button>
                  <button id="btn-scale" class="toggle push-right">linear</button>
                </div>
              </div>
              <div class="cube-tab-pane tui-scroll" id="pane-log" hidden>
                <div id="log"></div>
              </div>
              <div class="cube-tab-pane tui-scroll cube-notes" id="pane-notes" hidden>
                ${CUBE_NOTES_HTML}
              </div>
            </section>
          </div>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <pre id="banner"></pre>
        <p class="tagline">every position is a node · every turn is an edge</p>
      </header>

      <main>
        <section class="panel" id="cube-panel">
          <h2 class="tui-heading"><span class="title-box">the cube</span><span class="hint-box">drag to look</span></h2>
        </section>

        <section class="panel" id="sticker-panel">
          <h2 class="tui-heading"><span id="sticker-title" class="title-box">the cube as a graph</span><span class="hint-box">tap a loop</span></h2>
          <div class="stage">
            <canvas id="stickers"></canvas>
            <canvas id="cube" title="drag to look around"></canvas>
          </div>
          <div class="actions main-actions">
            <button id="btn-random" class="primary" title="Jump to a uniformly random node of the graph">randomize</button>
            <button id="btn-solve" class="primary" title="Walk downhill to solved along a shortest path">solve</button>
            <button id="btn-reset">reset</button>
          </div>
          <div class="moves" id="moves"></div>
          <p class="legend">
            <span>24 stickers · 6 loops · 48 edges</span>
            <span class="dim">dashed: D L B, pinned</span>
          </p>
          <p class="status" id="status"></p>
        </section>

        <section class="panel" id="graph-panel">
          <h2 class="tui-heading"><span class="title-box">you are here</span><span class="hint-box">tap neighbour</span></h2>
          <canvas id="graph"></canvas>
          <p class="legend">
            <span class="g">● closer to solved</span>
            <span class="y">● same distance</span>
            <span class="r">● farther</span>
          </p>
        </section>

        <section class="panel" id="hist-panel">
          <h2 class="tui-heading"><span class="title-box">layer by layer</span></h2>
          <canvas id="hist"></canvas>
          <div class="actions">
            <button id="btn-bfs">run BFS</button>
            <button id="btn-metric" class="toggle">metric: half turns</button>
            <button id="btn-scale" class="toggle">scale: linear</button>
          </div>
        </section>

        <section class="panel" id="log-panel">
          <h2 class="tui-heading"><span class="title-box">log</span></h2>
          <div id="log"></div>
        </section>

        <section class="panel notes" id="notes">
          <h2 class="tui-heading"><span class="title-box">the hidden graph</span></h2>
          ${CUBE_NOTES_HTML}
        </section>
      </main>

      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const $ = id => el.querySelector("#" + id);

  const C = {
    bg: "#1F2335", panel: "#24283B", line: "#3B4261", fg: "#C0CAF5", dim: "#737AA2",
    green: "#9ECE6A", yellow: "#E0AF68", red: "#F7768E", cyan: "#2AC3DE",
    orange: "#FF9E64", purple: "#BB9AF7", unknown: "#565F89", body: "#16161E",
  };

  function usePalette() {
    for (const key of ["bg", "fg", "green", "yellow", "red", "cyan", "orange"]) C[key] = retro.color(key);
    C.panel = retro.color("hi");
    C.line = retro.color("dim");
    C.dim = retro.mix(retro.color("dim"), retro.color("fg"), 0.4);
    C.purple = retro.color("magenta");
    C.unknown = retro.color("dim");
  }
  usePalette();
  onTheme(() => {
    usePalette();
    if (mathStatus) mathStatus.style.color = C.cyan;
    dirty = true;
  });

  const term = new TerminalLog($("log"), { typeDelay: 18, maxLines: 300, signal });

  let cur = Cube.solved();
  let curIdx = 0;
  let movesMade = 0;
  const queue = [];
  let anim = null;
  const view = { yaw: -0.62, pitch: 0.5 };
  let dirty = true;

  const dist = { htm: null, qtm: null };
  const layers = { htm: [], qtm: [] };
  const pending = { htm: [], qtm: [] };
  const bfsState = { htm: "idle", qtm: "idle" };
  const MAX_DEPTH = { htm: 11, qtm: 14 };
  let metric = "htm";
  let logScale = false;
  let solveAfterBfs = false;
  let mathStatus = null;
  let shown = [];

  function mathProgress() {
    if (!mathStatus) return;
    const n = layers.htm.reduce((a, b) => a + b, 0);
    const label = solveAfterBfs ? "Building distance map · " + fmt(n) + " / " + fmt(Cube.N)
      : anim ? "Turning " + Cube.MOVE_NAMES[anim.m] + " · " + queue.length + " queued"
      : bfsState.htm === "running" ? "BFS · " + fmt(n) + " / " + fmt(Cube.N)
      : dist.htm ? "Distance to solved: " + dist.htm[curIdx] + " moves" : "Ready";
    if (mathStatus.textContent !== label) mathStatus.textContent = label;
    $("btn-solve").textContent = solveAfterBfs ? "thinking…" : "solve";
  }

  function setupProgress() {
    if (isTiled) {
      mathStatus = $("math-status");
      mathStatus.style.color = C.cyan;
      mathProgress();
      return;
    }
    const stage = el.querySelector("#sticker-panel .stage");
    mathStatus = document.createElement("div");
    mathStatus.setAttribute("role", "status");
    Object.assign(mathStatus.style, { color: C.cyan, font: "12px/1.5 monospace", padding: "6px 0" });
    stage.after(mathStatus);
    mathProgress();
  }

  const cubeCv = $("cube");
  const graphCv = $("graph");
  const histCv = $("hist");
  const stickerCv = $("stickers");
  const cubeCtx = cubeCv.getContext("2d");
  const graphCtx = graphCv.getContext("2d");
  const histCtx = histCv.getContext("2d");

  function fit(cv) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    cv.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  let sizes = {};
  const desktopQuery = window.matchMedia("(min-width: 761px)");
  let desktopLayout = null;

  function placeCube() {
    if (isTiled) {
      desktopLayout = true;
      return;
    }
    const desk = desktopQuery.matches;
    if (desk === desktopLayout) return;
    desktopLayout = desk;
    const cubePanel = $("cube-panel");
    const stickerPanel = $("sticker-panel");
    const movesEl = $("moves");
    const statusEl = $("status");
    const actions = el.querySelector(".main-actions");
    const legend = stickerPanel.querySelector(".legend");
    if (desk) {
      cubePanel.append(cubeCv, movesEl, actions, statusEl);
    } else {
      stickerPanel.querySelector(".stage").append(cubeCv);
      stickerPanel.insertBefore(actions, legend);
      stickerPanel.insertBefore(movesEl, legend);
      stickerPanel.append(statusEl);
    }
    $("sticker-title").textContent = desk ? "the sticker graph" : "the cube as a graph";
  }

  function resize() {
    placeCube();
    sizes = { cube: fit(cubeCv), graph: fit(graphCv), hist: fit(histCv), sticker: fit(stickerCv) };
    dirty = true;
  }

  function toView(v) {
    const [x, y, z] = rotAxis(v, 1, view.yaw);
    return rotAxis([x, y, z], 0, view.pitch);
  }

  function easedTurn(now) {
    if (!anim) return null;
    const t = Math.min(1, (now - anim.t0) / anim.dur);
    return { m: anim.m, t: t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 };
  }

  function drawCube(c2, state, cx, cy, size, turn) {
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
      const center = slot.map(x => x * 0.5);
      const faces = [];
      for (let a = 0; a < 3; a++) {
        for (const sg of [-1, 1]) {
          const n = [0, 0, 0];
          n[a] = sg;
          const kk = Cube.SLOT_NORMALS[i].findIndex(q => q[0] === n[0] && q[1] === n[1] && q[2] === n[2]);
          const color = kk < 0 ? null : stickerColor(state, i, kk);
          const u = [0, 0, 0];
          const w = [0, 0, 0];
          u[(a + 1) % 3] = 1;
          w[(a + 2) % 3] = 1;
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

    let layerFirst = false;
    if (turn) {
      const av = [0, 0, 0];
      av[axis] = 1;
      layerFirst = toView(av)[2] < 0;
    }
    cubies.sort((a, b) => {
      if (turn && a.moving !== b.moving) return (a.moving === layerFirst) ? -1 : 1;
      return a.depth - b.depth;
    });

    const poly = pts => {
      c2.beginPath();
      c2.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < pts.length; j++) c2.lineTo(pts[j][0], pts[j][1]);
      c2.closePath();
    };
    c2.lineJoin = "round";
    for (const cb of cubies) {
      for (const f of cb.faces) {
        poly(f.body);
        c2.fillStyle = C.body;
        c2.fill();
        c2.strokeStyle = C.body;
        c2.lineWidth = Math.max(1, k * 0.03);
        c2.stroke();
        if (f.sticker) {
          const col = shade(f.color, f.light);
          poly(f.sticker);
          c2.fillStyle = col;
          c2.strokeStyle = col;
          c2.lineWidth = Math.max(1, k * 0.09);
          c2.fill();
          c2.stroke();
        }
      }
    }
  }

  function drawCubePanel(now) {
    const { w, h } = sizes.cube;
    cubeCtx.clearRect(0, 0, w, h);
    drawCube(cubeCtx, cur, w / 2, h / 2, Math.min(w, h) * (desktopLayout ? 0.74 : 0.8), easedTurn(now));
  }

  let graphNodes = [];
  function relationColor(dn, dc) {
    if (dn == null || dc == null) return C.unknown;
    return dn < dc ? C.green : dn > dc ? C.red : C.yellow;
  }

  function drawGraphPanel() {
    const { w, h } = sizes.graph;
    const c2 = graphCtx;
    c2.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const W = Math.min(w, h);
    const R = isTiled ? W * 0.30 : W * 0.34;
    const rn = W * 0.08;
    const rc = W * 0.13;
    const d = dist.htm;
    const dc = d ? d[curIdx] : null;
    const font = Math.max(11, Math.round(W * 0.03));

    graphNodes = Cube.HTM.map((m, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 9;
      const s = Cube.applyMove(cur, m);
      const idx = Cube.encode(s);
      return { m, s, idx, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), r: rn, dn: d ? d[idx] : null };
    });

    c2.font = `${font}px font0, monospace`;
    c2.textAlign = "center";
    c2.textBaseline = "middle";
    for (const n of graphNodes) {
      const col = relationColor(n.dn, dc);
      c2.strokeStyle = col;
      c2.globalAlpha = 0.55;
      c2.lineWidth = 2;
      c2.beginPath();
      c2.moveTo(cx, cy);
      c2.lineTo(n.x, n.y);
      c2.stroke();
      c2.globalAlpha = 1;
    }
    for (const n of graphNodes) {
      const lx = cx + (n.x - cx) * 0.56;
      const ly = cy + (n.y - cy) * 0.56;
      const label = Cube.MOVE_NAMES[n.m];
      const tw = c2.measureText(label).width + 8;
      c2.fillStyle = C.bg;
      c2.fillRect(lx - tw / 2, ly - font * 0.7, tw, font * 1.4);
      c2.fillStyle = C.fg;
      c2.fillText(label, lx, ly);
    }

    const node = (x, y, r, col, state, lw) => {
      c2.beginPath();
      c2.arc(x, y, r, 0, Math.PI * 2);
      c2.fillStyle = C.panel;
      c2.fill();
      c2.lineWidth = lw;
      c2.strokeStyle = col;
      c2.stroke();
      drawCube(c2, state, x, y, r * 1.55, null);
    };

    for (const n of graphNodes) {
      node(n.x, n.y, n.r, relationColor(n.dn, dc), n.s, 2);
      c2.fillStyle = relationColor(n.dn, dc);
      const ux = (n.x - cx) / R;
      const uy = (n.y - cy) / R;
      const off = n.r + font * (0.6 + 0.6 * Math.abs(uy));
      c2.fillText(n.dn == null ? "d=?" : "d=" + n.dn, n.x + ux * off, n.y + uy * off);
    }
    node(cx, cy, rc, C.cyan, cur, 3);
    c2.fillStyle = C.cyan;
    c2.textAlign = "left";
    c2.fillText(dc == null ? "you · d=?" : "you · d=" + dc, font * 0.6, font * 1.1);
  }

  function drawHistPanel() {
    const { w, h } = sizes.hist;
    const c2 = histCtx;
    c2.clearRect(0, 0, w, h);
    const L = layers[metric];
    const nSlots = MAX_DEPTH[metric] + 1;
    const font = Math.max(10, Math.min(15, Math.round(w / (nSlots * 3.6))));
    const top = font * 4.2;
    const bottom = font * 2.6;
    const left = 6;
    const right = 6;
    const bw = (w - left - right) / nSlots;
    const ph = h - top - bottom;
    const found = L.reduce((a, b) => a + b, 0);
    const maxCount = Math.max(1, ...L);
    const dc = dist[metric] ? dist[metric][curIdx] : null;

    c2.font = `${font}px font0, monospace`;
    c2.textBaseline = "alphabetic";
    c2.textAlign = "left";
    c2.fillStyle = C.dim;
    c2.fillText(`states found ${fmt(found)} / ${fmt(Cube.N)}`, left, font * 1.2);
    if (found === Cube.N) {
      c2.fillStyle = C.orange;
      c2.fillText(`God's number = ${L.length - 1}`, left, font * 2.5);
    } else if (bfsState[metric] === "idle") {
      c2.fillStyle = C.fg;
      c2.fillText("press [run BFS] to flood the graph", left, font * 2.5);
    }

    c2.strokeStyle = C.line;
    c2.lineWidth = 1;
    c2.beginPath();
    c2.moveTo(left, top + ph + 0.5);
    c2.lineTo(w - right, top + ph + 0.5);
    c2.stroke();

    c2.textAlign = "center";
    for (let i = 0; i < nSlots; i++) {
      const x = left + i * bw;
      const target = i < L.length
        ? (logScale ? Math.log10(L[i] + 1) / Math.log10(maxCount + 1) : L[i] / maxCount)
        : 0;
      shown[i] = shown[i] == null ? 0 : shown[i] + (target - shown[i]) * 0.18;
      if (Math.abs(shown[i] - target) > 0.001) dirty = true;
      const bh = Math.max(i < L.length ? 2 : 0, shown[i] * ph);
      const hue = 120 - (i / (nSlots - 1)) * 120;
      c2.fillStyle = i < L.length ? `hsl(${hue + 90}, 70%, 65%)` : C.line;
      c2.fillRect(x + bw * 0.14, top + ph - bh, bw * 0.72, bh);
      if (i === dc) {
        c2.strokeStyle = C.cyan;
        c2.lineWidth = 2;
        c2.strokeRect(x + bw * 0.08, top + ph - bh - 4, bw * 0.84, bh + 4);
        c2.fillStyle = C.cyan;
        c2.fillText("▼you", x + bw / 2, top + ph - bh - font * 1.7 - 4);
      }
      if (i < L.length) {
        c2.fillStyle = C.fg;
        c2.fillText(short(L[i]), x + bw / 2, top + ph - bh - font * 0.45 - (i === dc ? 4 : 0));
      }
      c2.fillStyle = i < L.length ? C.fg : C.line;
      c2.fillText(String(i), x + bw / 2, top + ph + font * 1.3);
    }
    c2.fillStyle = C.dim;
    c2.fillText("moves from solved", w / 2, h - font * 0.2);
  }

  function updateStatus() {
    mathProgress();
    const dh = dist.htm ? dist.htm[curIdx] : "?";
    const dq = dist.qtm ? dist.qtm[curIdx] : "?";
    $("status").textContent = isTiled
      ? `#${fmt(curIdx)}${curIdx === 0 ? " (solved)" : ""} · d=${dh}/${dq} · ${movesMade} mv`
      : `node #${fmt(curIdx)}${curIdx === 0 ? " (solved)" : ""}\n` +
        `distance ${dh} half-turn · ${dq} quarter-turn · moves made ${movesMade}`;
  }

  function stateChanged() {
    curIdx = Cube.encode(cur);
    updateStatus();
    dirty = true;
  }

  function doMove(m) {
    if (queue.length < 30) queue.push(m);
  }

  const stickerGraph = createStickerGraph(stickerCv, {
    signal,
    colors: C,
    getSize: () => sizes.sticker,
    getState: () => cur,
    getTurn: easedTurn,
    isDesktop: () => desktopLayout,
    stickerColor,
    doMove,
    markDirty: () => { dirty = true; },
  });

  let rafId = 0;
  function frame(now) {
    if (signal.aborted) return;
    if (anim && now - anim.t0 >= anim.dur) {
      cur = Cube.applyMove(cur, anim.m);
      movesMade++;
      anim = null;
      stateChanged();
    }
    if (!anim && queue.length) {
      const m = queue.shift();
      anim = { m, t0: now, dur: m % 3 === 1 ? 340 : 230 };
      mathProgress();
    }
    if (anim || dirty) {
      drawCubePanel(now);
      stickerGraph.draw(now);
    }
    if (dirty) {
      dirty = false;
      drawGraphPanel();
      drawHistPanel();
    }
    rafId = requestAnimationFrame(frame);
  }

  let worker = null;
  let revealTimer = 0;
  let revealing = false;

  onCleanup(() => {
    clearTimeout(revealTimer);
    cancelAnimationFrame(rafId);
    if (worker) { worker.terminate(); worker = null; }
  });

  function runBfs(which) {
    if (bfsState[which] !== "idle") return;
    bfsState[which] = "running";
    mathProgress();
    if (!worker) {
      try {
        worker = new Worker(new URL("./bfs-worker.js", import.meta.url), { type: "module" });
      } catch (err) {
        term.simlog("! web workers are blocked here (open the page over http, not file://)");
        bfsState[which] = "idle";
        solveAfterBfs = false;
        mathProgress();
        mathStatus.textContent = "BFS unavailable: worker could not start";
        return;
      }
      worker.onmessage = onWorker;
    }
    if (which === metric) layers[which] = [];
    term.simlog(`\n> bfs --from solved --metric ${which === "htm" ? "half-turn (9 edges/node)" : "quarter-turn (6 edges/node)"}`);
    worker.postMessage({ metric: which });
    if (which === "htm") $("btn-bfs").disabled = true;
  }

  function onWorker(e) {
    if (signal.aborted) return;
    pending[e.data.metric].push(e.data);
    if (!revealing) revealNext();
  }

  function revealNext() {
    if (signal.aborted) return;
    const which = pending.htm.length ? "htm" : pending.qtm.length ? "qtm" : null;
    if (!which) { revealing = false; return; }
    revealing = true;
    const msg = pending[which].shift();
    const loud = which === metric;
    if (msg.type === "layer") {
      layers[which][msg.depth] = msg.count;
      mathProgress();
      if (loud) term.simlog(`  depth ${String(msg.depth).padStart(2)}: ${fmt(msg.count).padStart(9)} new states`);
      dirty = true;
      revealTimer = setTimeout(revealNext, loud ? (msg.depth < 3 ? 260 : 380) : 0);
      return;
    }
    dist[which] = msg.dist;
    bfsState[which] = "done";
    const L = layers[which];
    if (which === "htm") {
      term.simlog(`  graph exhausted: ${fmt(Cube.N)} nodes, ${fmt(msg.edges)} edges checked in ${Math.round(msg.ms)} ms`);
      term.simlog(`  deepest layer = ${L.length - 1} → God's number for the 2x2 is ${L.length - 1}`);
      term.simlog(`  only ${fmt(L[L.length - 1])} positions need that many moves`);
      term.simlog(`  ${fmt(L[9])} states (${(100 * L[9] / Cube.N).toFixed(1)}%) sit at distance 9`);
      runBfs("qtm");
    } else {
      term.simlog(`  quarter-turn graph done: God's number = ${L.length - 1} (toggle the metric to see it)`);
    }
    updateStatus();
    dirty = true;
    if (solveAfterBfs && dist.htm) { solveAfterBfs = false; solve(); }
    revealTimer = setTimeout(revealNext, 200);
  }

  function solve() {
    if (!dist.htm) {
      solveAfterBfs = true;
      mathProgress();
      term.simlog("\n> solve needs the distance map first, running BFS");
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
        const t = Cube.applyMove(s, m);
        const j = Cube.encode(t);
        if (dist.htm[j] === d - 1) { path.push(m); s = t; idx = j; break; }
      }
    }
    if (!path.length) { term.simlog("\n> already solved, node #0"); return; }
    term.simlog(`\n> solve: ${path.map(m => Cube.MOVE_NAMES[m]).join(" ")}`);
    term.simlog(`  ${path.length} moves, each one layer closer: ${path.map((_, i) => path.length - i).join(" → ")} → 0`);
    mathProgress();
    path.forEach(doMove);
  }

  function setupUi() {
    const bannerEl = $("banner");
    if (bannerEl) bannerEl.textContent = banner;
    const moves = $("moves");
    Cube.MOVE_NAMES.forEach((name, m) => {
      const b = document.createElement("button");
      b.textContent = name;
      b.title = `turn ${name}  (key: ${name[0].toLowerCase()}${name.endsWith("'") ? " with shift" : ""})`;
      b.onclick = () => doMove(m);
      moves.appendChild(b);
    });

    if (isTiled) {
      const showTab = name => {
        for (const t of ["bfs", "log", "notes"]) {
          const pane = $("pane-" + t);
          if (pane) pane.hidden = t !== name;
        }
        el.querySelectorAll("[data-ctab]").forEach(btn => {
          btn.classList.toggle("on", btn.dataset.ctab === name);
        });
        if (name === "bfs") {
          setTimeout(() => { if (!signal.aborted) resize(); }, 0);
        }
      };
      el.querySelectorAll("[data-ctab]").forEach(btn => {
        btn.addEventListener("click", () => showTab(btn.dataset.ctab), { signal });
      });

      const moveMap = {};
      Cube.MOVE_NAMES.forEach((name, m) => { moveMap[name.toLowerCase()] = m; });
      const moveCmds = {};
      for (const [k, m] of Object.entries(moveMap)) {
        moveCmds[k] = (_args, { flash }) => { doMove(m); flash("turn " + Cube.MOVE_NAMES[m], "cyan"); };
      }

      mountTopicDesk(ctx, {
        slug: "cube",
        tagline: CUBE_TAGLINE,
        fkeys: CUBE_FKEYS,
        help: CUBE_HELP,
        promptEl: $("topic-prompt"),
        lsFiles: "cube.js  stickers.js  bfs-worker.js  ..",
        onAction(act, { flash }) {
          if (act === "random") { $("btn-random").click(); flash("random state", "orange"); }
          else if (act === "solve") { $("btn-solve").click(); flash("solving...", "green"); }
          else if (act === "bfs") { showTab("bfs"); runBfs("htm"); flash("running BFS...", "cyan"); }
        },
        commands: {
          ...moveCmds,
          random(_a, { flash }) { $("btn-random").click(); flash("random state", "orange"); },
          solve(_a, { flash }) { $("btn-solve").click(); flash("solving...", "green"); },
          bfs(_a, { flash }) { showTab("bfs"); runBfs("htm"); flash("running BFS...", "cyan"); },
          reset(_a, { flash }) { $("btn-reset").click(); flash("solved state", "cyan"); },
          log() { showTab("log"); },
          notes() { showTab("notes"); },
        },
      });

      const ro = new ResizeObserver(() => {
        if (!signal.aborted) resize();
      });
      ro.observe(el);
      onCleanup(() => ro.disconnect());
    }

    $("btn-random").onclick = () => {
      queue.length = 0;
      anim = null;
      const idx = Math.floor(Math.random() * Cube.N);
      cur = Cube.decode(idx);
      movesMade = 0;
      stateChanged();
      const d = dist.htm ? ` at distance ${dist.htm[idx]}` : "";
      term.simlog(`\n> jump to random node #${fmt(idx)}${d}`);
    };
    $("btn-reset").onclick = () => {
      queue.length = 0;
      anim = null;
      cur = Cube.solved();
      movesMade = 0;
      stateChanged();
    };
    $("btn-solve").onclick = solve;
    $("btn-bfs").onclick = () => runBfs("htm");
    const metricBtn = $("btn-metric");
    metricBtn.onclick = () => {
      metric = metric === "htm" ? "qtm" : "htm";
      metricBtn.textContent = isTiled
        ? (metric === "htm" ? "half turns" : "quarter turns")
        : (metric === "htm" ? "metric: half turns" : "metric: quarter turns");
      shown = [];
      dirty = true;
    };
    const scaleBtn = $("btn-scale");
    scaleBtn.onclick = () => {
      logScale = !logScale;
      scaleBtn.textContent = isTiled
        ? (logScale ? "log" : "linear")
        : (logScale ? "scale: log" : "scale: linear");
      dirty = true;
    };

    if (!isTiled) {
      window.addEventListener("keydown", e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const f = "urf".indexOf(e.key.toLowerCase());
        if (f < 0) return;
        doMove(f * 3 + (e.shiftKey ? 2 : 0));
      }, { signal });
    }

    let drag = null;
    cubeCv.addEventListener("pointerdown", e => {
      drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch };
      cubeCv.setPointerCapture(e.pointerId);
    }, { signal });
    cubeCv.addEventListener("pointermove", e => {
      if (!drag) return;
      view.yaw = drag.yaw + (e.clientX - drag.x) * 0.01;
      view.pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.01));
      dirty = true;
    }, { signal });
    const end = () => { drag = null; };
    cubeCv.addEventListener("pointerup", end, { signal });
    cubeCv.addEventListener("pointercancel", end, { signal });

    graphCv.addEventListener("click", e => {
      const r = graphCv.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const hit = graphNodes.find(n => Math.hypot(n.x - x, n.y - y) < n.r * 1.1);
      if (hit) doMove(hit.m);
    }, { signal });

    let rt = 0;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (!signal.aborted) resize(); }, 100);
    }, { signal });
    onCleanup(() => clearTimeout(rt));
  }

  async function intro() {
    term.refreshCursor();
    term.simlog("[ " + new Date().toLocaleString() + " ]");
    await term.queueLog("pocket cube graph explorer · y-labz, 2026-12 🚀");
    term.simlog(`nodes : ${fmt(Cube.N)}  (7! × 3^6)`);
    term.simlog("edges : 9 per node  (U U2 U' R R2 R' F F2 F')");
    term.simlog("start : node #0, the solved cube");
    await term.queueLog("> press [run BFS] to visit every node");
  }

  setupUi();
  setupProgress();
  resize();
  stateChanged();
  drawCubePanel(performance.now());
  stickerGraph.draw(performance.now());
  drawGraphPanel();
  drawHistPanel();
  dirty = false;

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (!signal.aborted) dirty = true; });
  }
  rafId = requestAnimationFrame(frame);
  intro().catch(ignoreAbort);
}
