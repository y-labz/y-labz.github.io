// TRON Maze Generation & BFS Shortest Path: SPA topic module.
//-----------------------------------------------------
import { TerminalLog, sleep, ignoreAbort } from "../js/core/terminal.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const MAZE_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "New", "new"],
  ["F4", "CRT", "crt"],
  ["F7", "Coffee", "coffee"],
  ["F10", "Home", "home"],
];

const MAZE_TAGLINE = "randomized DFS carving · BFS shortest-path lightcycle";

const MAZE_HELP = [
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  New         ", "cyan"], ["carve and solve a new maze", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Coffee      ", "cyan"], ["buy me a coffee", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  new  reset      ", "cyan"], ["generate a new maze", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const COLS = 10;
const ROWS = 10;

function createGrid() {
  const grid = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      grid.push({
        c,
        r,
        walls: { top: true, right: true, bottom: true, left: true },
        visited: false,
        bfsSeen: false,
        inPath: false,
      });
    }
  }
  return grid;
}

const idx = (c, r) => (c >= 0 && r >= 0 && c < COLS && r < ROWS ? r * COLS + c : -1);

function neighborsUnvisited(grid, cell) {
  const out = [];
  const { c, r } = cell;
  const dirs = [
    [c, r - 1, "top", "bottom"],
    [c + 1, r, "right", "left"],
    [c, r + 1, "bottom", "top"],
    [c - 1, r, "left", "right"],
  ];
  for (const [nc, nr, wA, wB] of dirs) {
    const i = idx(nc, nr);
    if (i >= 0 && !grid[i].visited) out.push({ next: grid[i], wA, wB });
  }
  return out;
}

function openNeighbors(grid, cell) {
  const out = [];
  const { c, r, walls } = cell;
  if (!walls.top) out.push(grid[idx(c, r - 1)]);
  if (!walls.right) out.push(grid[idx(c + 1, r)]);
  if (!walls.bottom) out.push(grid[idx(c, r + 1)]);
  if (!walls.left) out.push(grid[idx(c - 1, r)]);
  return out;
}

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled maze-tiled">
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">10×10 grid</span>
              <span class="hint-box" id="maze-phase">carving</span>
            </div>
            <div class="tui-stage">
              <canvas id="maze" aria-label="10 by 10 TRON maze canvas"></canvas>
            </div>
            <div class="tui-actions">
              <button id="btn-new" class="primary">new maze</button>
            </div>
          </section>
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">pathfinder log</span>
            </div>
            <div id="log" class="tui-scroll"></div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1>TRON Maze Generation</h1>
        <p class="tagline">randomized DFS carving · BFS shortest-path lightcycle</p>
      </header>
      <main>
        <section class="panel stage-panel">
          <h2 class="tui-heading"><span class="title-box">10×10 grid</span><span class="hint-box" id="maze-phase">carving</span></h2>
          <div class="stage">
            <canvas id="maze" aria-label="10 by 10 TRON maze canvas"></canvas>
          </div>
          <div class="actions">
            <button id="btn-new" class="primary">new maze</button>
          </div>
        </section>
        <section class="panel log-panel">
          <h2 class="tui-heading"><span class="title-box">pathfinder log</span></h2>
          <div id="log"></div>
        </section>
      </main>
      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const canvas = el.querySelector("#maze");
  const ctx2d = canvas.getContext("2d");
  const phaseEl = el.querySelector("#maze-phase");
  const logEl = el.querySelector("#log");
  const newBtn = el.querySelector("#btn-new");

  let grid = createGrid();
  let carverCell = null;
  let trail = [];
  let size = 440;
  let dpr = 1;
  let runCtrl = null;
  let term = null;

  let colors = {};
  function syncColors() {
    colors = {
      bg: retro.color("bg"),
      hi: retro.color("hi"),
      fg: retro.color("fg"),
      dim: retro.color("dim"),
      cyan: retro.color("cyan"),
      orange: retro.color("orange"),
      green: retro.color("green"),
      yellow: retro.color("yellow"),
    };
    draw();
  }

  function draw() {
    if (!ctx2d || size <= 0) return;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.fillStyle = colors.bg;
    ctx2d.fillRect(0, 0, size, size);

    const pad = 10;
    const cellSz = (size - pad * 2) / COLS;

    for (const cell of grid) {
      const x = pad + cell.c * cellSz;
      const y = pad + cell.r * cellSz;
      if (cell.bfsSeen) {
        ctx2d.fillStyle = retro.mix(colors.bg, colors.cyan, 0.14);
        ctx2d.fillRect(x + 1, y + 1, cellSz - 2, cellSz - 2);
      } else if (cell.visited) {
        ctx2d.fillStyle = retro.mix(colors.bg, colors.hi, 0.65);
        ctx2d.fillRect(x + 1, y + 1, cellSz - 2, cellSz - 2);
      }
    }

    // Start & goal markers
    const sx = pad + cellSz * 0.5;
    const sy = pad + cellSz * 0.5;
    const gx = pad + (COLS - 0.5) * cellSz;
    const gy = pad + (ROWS - 0.5) * cellSz;
    ctx2d.fillStyle = colors.green;
    ctx2d.beginPath();
    ctx2d.arc(sx, sy, cellSz * 0.16, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.fillStyle = colors.orange;
    ctx2d.beginPath();
    ctx2d.arc(gx, gy, cellSz * 0.18, 0, Math.PI * 2);
    ctx2d.fill();

    // Maze walls with subtle neon cyan glow
    ctx2d.save();
    ctx2d.strokeStyle = colors.cyan;
    ctx2d.shadowColor = colors.cyan;
    ctx2d.shadowBlur = 6;
    ctx2d.lineWidth = Math.max(2, cellSz * 0.08);
    ctx2d.lineCap = "square";
    ctx2d.beginPath();
    for (const cell of grid) {
      const x = pad + cell.c * cellSz;
      const y = pad + cell.r * cellSz;
      if (cell.walls.top) { ctx2d.moveTo(x, y); ctx2d.lineTo(x + cellSz, y); }
      if (cell.walls.right) { ctx2d.moveTo(x + cellSz, y); ctx2d.lineTo(x + cellSz, y + cellSz); }
      if (cell.walls.bottom) { ctx2d.moveTo(x, y + cellSz); ctx2d.lineTo(x + cellSz, y + cellSz); }
      if (cell.walls.left) { ctx2d.moveTo(x, y); ctx2d.lineTo(x, y + cellSz); }
    }
    ctx2d.stroke();
    ctx2d.restore();

    // Carver cursor
    if (carverCell) {
      const x = pad + (carverCell.c + 0.5) * cellSz;
      const y = pad + (carverCell.r + 0.5) * cellSz;
      ctx2d.fillStyle = colors.yellow;
      ctx2d.beginPath();
      ctx2d.arc(x, y, cellSz * 0.22, 0, Math.PI * 2);
      ctx2d.fill();
    }

    // Shortest-path lightcycle ribbon
    if (trail.length > 0) {
      ctx2d.save();
      ctx2d.strokeStyle = colors.orange;
      ctx2d.shadowColor = colors.orange;
      ctx2d.shadowBlur = 10;
      ctx2d.lineWidth = Math.max(3, cellSz * 0.18);
      ctx2d.lineCap = "round";
      ctx2d.lineJoin = "round";
      ctx2d.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const px = pad + (trail[i].c + 0.5) * cellSz;
        const py = pad + (trail[i].r + 0.5) * cellSz;
        if (i === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.stroke();

      const head = trail[trail.length - 1];
      ctx2d.fillStyle = colors.yellow;
      ctx2d.beginPath();
      ctx2d.arc(pad + (head.c + 0.5) * cellSz, pad + (head.r + 0.5) * cellSz, cellSz * 0.22, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    size = Math.max(200, Math.floor(r.width));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    draw();
  }

  const ro = new ResizeObserver(resize);
  if (!isTiled) ro.observe(canvas);
  onCleanup(() => {
    ro.disconnect();
    if (runCtrl) runCtrl.abort();
  });

  async function startRun() {
    if (runCtrl) runCtrl.abort();
    runCtrl = new AbortController();
    const onMountAbort = () => runCtrl && runCtrl.abort();
    signal.addEventListener("abort", onMountAbort, { once: true });
    const runSig = runCtrl.signal;

    grid = createGrid();
    carverCell = grid[0];
    carverCell.visited = true;
    trail = [];
    logEl.innerHTML = "";
    term = new TerminalLog(logEl, {
      typeDelay: 20,
      cursorChar: "█",
      maxLines: 20,
      signal: runSig,
    });
    term.refreshCursor();

    try {
      phaseEl.textContent = "DFS carving";
      term.simlog("boot: DFS maze carver initialized (10x10)");
      draw();
      await sleep(180, runSig);

      const stack = [carverCell];
      let carved = 0;
      while (stack.length > 0) {
        if (runSig.aborted) return;
        const curr = stack[stack.length - 1];
        const nexts = neighborsUnvisited(grid, curr);
        if (nexts.length > 0) {
          const pick = nexts[Math.floor(Math.random() * nexts.length)];
          curr.walls[pick.wA] = false;
          pick.next.walls[pick.wB] = false;
          pick.next.visited = true;
          stack.push(pick.next);
          carverCell = pick.next;
          carved++;
        } else {
          carverCell = stack.pop();
        }
        draw();
        await sleep(65, runSig);
      }
      carverCell = null;
      draw();
      await sleep(320, runSig);

      await term.queueLog(`Carved ${carved} passages with zero loops.`);
      phaseEl.textContent = "BFS flood";

      // BFS flood from (0, 0) to (9, 9)
      const start = grid[0];
      const goal = grid[grid.length - 1];
      const parent = new Map();
      let frontier = [start];
      start.bfsSeen = true;
      let waves = 0;
      let explored = 1;

      while (frontier.length > 0 && !goal.bfsSeen) {
        if (runSig.aborted) return;
        const nextFrontier = [];
        for (const u of frontier) {
          for (const v of openNeighbors(grid, u)) {
            if (!v.bfsSeen) {
              v.bfsSeen = true;
              parent.set(v, u);
              nextFrontier.push(v);
              explored++;
              if (v === goal) break;
            }
          }
          if (goal.bfsSeen) break;
        }
        waves++;
        frontier = nextFrontier;
        draw();
        await sleep(140, runSig);
      }

      // Reconstruct shortest path
      const path = [];
      let cur = goal;
      while (cur) {
        path.push(cur);
        cur = parent.get(cur) || null;
      }
      path.reverse();

      phaseEl.textContent = `lightcycle (${path.length - 1} steps)`;
      await term.queueLog(`BFS scanned ${explored} cells in ${waves} waves.`);

      for (const cell of path) {
        if (runSig.aborted) return;
        trail.push(cell);
        draw();
        await sleep(150, runSig);
      }

      phaseEl.textContent = `solved · ${path.length - 1} steps`;
      await term.queueLog(`Shortest route locked: ${path.length - 1} steps from [0,0] to [9,9].`);
    } catch (err) {
      ignoreAbort(err);
    }
  }

  newBtn.addEventListener("click", startRun, { signal });
  if (isTiled) {
    const stageEl = canvas.parentElement;
    const fitMaze = () => {
      size = Math.max(120, Math.floor(Math.min(stageEl.clientWidth, stageEl.clientHeight)));
      canvas.style.width = size + "px";
      canvas.style.height = size + "px";
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      draw();
    };
    const ro = new ResizeObserver(fitMaze);
    ro.observe(stageEl);
    onCleanup(() => ro.disconnect());
    mountTopicDesk(ctx, {
      slug: "maze",
      tagline: MAZE_TAGLINE,
      fkeys: MAZE_FKEYS,
      help: MAZE_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "dfs.log  bfs.log  ..",
      onAction(act, { flash }) {
        if (act === "new") { startRun(); flash("generating new maze...", "cyan"); }
      },
      commands: {
        new(_a, { flash }) { startRun(); flash("generating new maze...", "cyan"); },
        reset(_a, { flash }) { startRun(); flash("generating new maze...", "cyan"); },
      },
    });
    syncColors();
    onTheme(syncColors);
    fitMaze();
    startRun();
    return;
  }
  syncColors();
  onTheme(syncColors);
  resize();
  startRun();
}
