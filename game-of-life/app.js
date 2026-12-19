// Conway's Game of Life: SPA topic module.
// 128x128 toroidal grid with clickable cells and live ASCII census bar.
//-----------------------------------------------------
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const GOL_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Random", "random"],
  ["F4", "CRT", "crt"],
  ["F7", "Step", "step"],
  ["F8", "Pause", "pause"],
  ["F10", "Home", "home"],
];

const GOL_TAGLINE = "128×128 toroidal universe · click or drag to seed life";

const GOL_HELP = [
  [["USAGE", "green"]],
  [["  click / drag    ", "yellow"], ["paint live cells onto the grid", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Random      ", "cyan"], ["seed random universe", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Step        ", "cyan"], ["advance one generation", "fg"]],
  [["  F8  Pause       ", "cyan"], ["pause / resume simulation", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  random  clear   ", "cyan"], ["seed or clear universe", "fg"]],
  [["  step    pause   ", "cyan"], ["single step / pause toggle", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const GRID = 128;
const TOTAL = GRID * GRID;

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled gol-tiled">
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">universe</span>
              <span class="hint-box" id="gol-state">running</span>
            </div>
            <div class="tui-stage">
              <canvas id="life" aria-label="128 by 128 Conway Game of Life grid"></canvas>
            </div>
            <div class="tui-actions">
              <button id="btn-rand" class="primary">random</button>
              <button id="btn-clear">clear</button>
              <button id="btn-step">step</button>
              <button id="btn-pause" class="toggle push-right">pause</button>
            </div>
          </section>
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">census</span>
            </div>
            <div id="census-bar"></div>
            <div id="log" class="tui-scroll"></div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1>Game of Life</h1>
        <p class="tagline">128×128 toroidal universe · click or drag to seed life</p>
      </header>
      <main>
        <section class="panel stage-panel">
          <h2 class="tui-heading"><span class="title-box">universe</span><span class="hint-box" id="gol-state">running</span></h2>
          <div class="stage">
            <canvas id="life" aria-label="128 by 128 Conway Game of Life grid"></canvas>
          </div>
          <div class="actions">
            <button id="btn-rand" class="primary">randomize</button>
            <button id="btn-clear">clear</button>
            <button id="btn-step">step</button>
            <button id="btn-pause" class="toggle">pause</button>
          </div>
        </section>
        <section class="panel log-panel">
          <h2 class="tui-heading"><span class="title-box">census</span></h2>
          <div id="census-bar"></div>
          <div id="log"></div>
        </section>
      </main>
      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const canvas = el.querySelector("#life");
  const ctx2d = canvas.getContext("2d");
  const stateEl = el.querySelector("#gol-state");
  const barEl = el.querySelector("#census-bar");
  const logEl = el.querySelector("#log");
  const pauseBtn = el.querySelector("#btn-pause");

  const off = document.createElement("canvas");
  off.width = GRID;
  off.height = GRID;
  const offCtx = off.getContext("2d");
  const imgData = offCtx.createImageData(GRID, GRID);

  let grid = new Uint8Array(TOTAL);
  let next = new Uint8Array(TOTAL);
  let gen = 0;
  let paused = false;
  let timerId = 0;
  let drawing = false;

  const parseHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  let bgRgb = [26, 27, 38];
  let fgRgb = [158, 206, 106];

  function syncColors() {
    bgRgb = parseHex(retro.color("bg"));
    fgRgb = parseHex(retro.color("green"));
    render();
  }

  function seed(density = 0.14) {
    for (let i = 0; i < TOTAL; i++) {
      grid[i] = Math.random() < density ? 1 : 0;
    }
    gen = 0;
    logEl.innerHTML = "";
    appendLog(`seed ${Math.round(density * 100)}% density`);
    render();
  }

  function countAlive() {
    let n = 0;
    for (let i = 0; i < TOTAL; i++) n += grid[i];
    return n;
  }

  function step() {
    for (let y = 0; y < GRID; y++) {
      const ym = ((y - 1 + GRID) % GRID) * GRID;
      const y0 = y * GRID;
      const yp = ((y + 1) % GRID) * GRID;
      for (let x = 0; x < GRID; x++) {
        const xm = (x - 1 + GRID) % GRID;
        const xp = (x + 1) % GRID;
        const n =
          grid[ym + xm] + grid[ym + x] + grid[ym + xp] +
          grid[y0 + xm] +                grid[y0 + xp] +
          grid[yp + xm] + grid[yp + x] + grid[yp + xp];
        const alive = grid[y0 + x];
        next[y0 + x] = alive ? (n === 2 || n === 3 ? 1 : 0) : (n === 3 ? 1 : 0);
      }
    }
    [grid, next] = [next, grid];
    gen++;
  }

  function appendLog(msg) {
    const line = document.createElement("div");
    line.textContent = msg;
    logEl.appendChild(line);
    while (logEl.children.length > 18) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function updateCensus() {
    const alive = countAlive();
    const pct = (alive / TOTAL) * 100;
    const width = 22;
    const filled = Math.min(width, Math.max(0, Math.round((pct / 35) * width)));
    const bar = "█".repeat(filled) + "░".repeat(width - filled);
    barEl.textContent = `gen ${String(gen).padStart(4, " ")} |${bar}| ${alive} (${pct.toFixed(1)}%)`;
    if (gen > 0 && gen % 25 === 0) {
      appendLog(`gen ${gen}: ${alive} alive`);
    }
  }

  function render() {
    const data = imgData.data;
    for (let i = 0; i < TOTAL; i++) {
      const c = grid[i] ? fgRgb : bgRgb;
      const p = i * 4;
      data[p] = c[0];
      data[p + 1] = c[1];
      data[p + 2] = c[2];
      data[p + 3] = 255;
    }
    offCtx.putImageData(imgData, 0, 0);
    ctx2d.imageSmoothingEnabled = false;
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
    ctx2d.drawImage(off, 0, 0, canvas.width, canvas.height);
    updateCensus();
  }

  function loop() {
    if (signal.aborted) return;
    if (!paused) {
      step();
      render();
    }
    timerId = setTimeout(loop, 100);
  }

  function resize() {
    const stageEl = canvas.parentElement;
    if (isTiled && stageEl) {
      const size = Math.max(128, Math.floor(Math.min(stageEl.clientWidth, stageEl.clientHeight)));
      canvas.style.width = size + "px";
      canvas.style.height = size + "px";
      canvas.width = size;
      canvas.height = size;
    } else {
      const r = canvas.getBoundingClientRect();
      const size = Math.max(128, Math.floor(r.width));
      canvas.width = size;
      canvas.height = size;
    }
    render();
  }

  const ro = new ResizeObserver(resize);
  ro.observe(isTiled ? canvas.parentElement : canvas);
  onCleanup(() => {
    ro.disconnect();
    clearTimeout(timerId);
  });

  function paintCell(e) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / Math.max(1, r.width)) * GRID);
    const y = Math.floor(((e.clientY - r.top) / Math.max(1, r.height)) * GRID);
    if (x < 0 || x >= GRID || y < 0 || y >= GRID) return;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx + dy) & 1 || (dx === 0 && dy === 0)) {
          const cx = (x + dx + GRID) % GRID;
          const cy = (y + dy + GRID) % GRID;
          grid[cy * GRID + cx] = 1;
        }
      }
    }
    render();
  }

  canvas.addEventListener("pointerdown", e => {
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    paintCell(e);
  }, { signal });
  canvas.addEventListener("pointermove", e => {
    if (drawing) paintCell(e);
  }, { signal });
  const endPaint = e => {
    drawing = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener("pointerup", endPaint, { signal });
  canvas.addEventListener("pointercancel", endPaint, { signal });

  el.querySelector("#btn-rand").addEventListener("click", () => seed(0.14), { signal });
  el.querySelector("#btn-clear").addEventListener("click", () => {
    grid.fill(0);
    gen = 0;
    logEl.innerHTML = "";
    appendLog("cleared grid — click canvas to draw");
    render();
  }, { signal });
  el.querySelector("#btn-step").addEventListener("click", () => {
    if (!paused) {
      paused = true;
      pauseBtn.textContent = "play";
      stateEl.textContent = "paused";
    }
    step();
    render();
  }, { signal });
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "play" : "pause";
    stateEl.textContent = paused ? "paused" : "running";
  }, { signal });

  if (isTiled) {
    mountTopicDesk(ctx, {
      slug: "game-of-life",
      tagline: GOL_TAGLINE,
      fkeys: GOL_FKEYS,
      help: GOL_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "life.grid  census.log  ..",
      onAction(act, { flash }) {
        if (act === "random") { el.querySelector("#btn-rand").click(); flash("seeded 14%", "green"); }
        else if (act === "step") { el.querySelector("#btn-step").click(); flash("gen " + gen, "cyan"); }
        else if (act === "pause") { pauseBtn.click(); flash(paused ? "paused" : "running", "yellow"); }
      },
      commands: {
        random(_a, { flash }) { el.querySelector("#btn-rand").click(); flash("seeded 14%", "green"); },
        clear(_a, { flash }) { el.querySelector("#btn-clear").click(); flash("grid cleared", "cyan"); },
        step(_a, { flash }) { el.querySelector("#btn-step").click(); flash("gen " + gen, "cyan"); },
        pause(_a, { flash }) { pauseBtn.click(); flash(paused ? "paused" : "running", "yellow"); },
      },
    });
  }

  syncColors();
  onTheme(syncColors);
  resize();
  seed(0.14);
  timerId = setTimeout(loop, 100);
}
