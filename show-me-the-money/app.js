// Show Me the Money (Fourier Epicycles): SPA topic module.
//-----------------------------------------------------
import { points } from "./yen.js";
import { pfft } from "./yen_fft.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const MONEY_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Shuffle", "shuffle"],
  ["F4", "CRT", "crt"],
  ["F7", "Sort", "sort"],
  ["F8", "Pause", "pause"],
  ["F10", "Home", "home"],
];

const MONEY_TAGLINE = "discrete Fourier transform · rotating epicycles drawing the Yen sign";

const MONEY_HELP = [
  [["USAGE", "green"]],
  [["  shuffle / sort  ", "yellow"], ["reorder rotating epicycles", "fg"]],
  [["  pause           ", "yellow"], ["freeze or resume animation", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Shuffle     ", "cyan"], ["randomize epicycle order", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Sort        ", "cyan"], ["sort by amplitude", "fg"]],
  [["  F8  Pause       ", "cyan"], ["pause / resume trace", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  shuffle  sort   ", "cyan"], ["reorder epicycles", "fg"]],
  [["  pause           ", "cyan"], ["pause / resume", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled money-tiled">
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">Fourier epicycles</span>
              <span class="hint-box" id="freq-info">${pfft.length} harmonics</span>
            </div>
            <div class="tui-stage">
              <canvas id="fourier" aria-label="Fourier epicycles drawing yen symbol"></canvas>
            </div>
            <div class="tui-actions">
              <button id="btn-reshuffle" class="primary">reshuffle</button>
              <button id="btn-reset">sort by amplitude</button>
              <button id="btn-pause" class="toggle push-right">pause</button>
            </div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1>Show Me the Money</h1>
        <p class="tagline">discrete Fourier transform · ${pfft.length} rotating epicycles</p>
      </header>
      <main>
        <section class="panel stage-panel">
          <h2 class="tui-heading"><span class="title-box">Fourier epicycles</span><span class="hint-box" id="freq-info">${pfft.length} harmonics</span></h2>
          <div class="stage">
            <canvas id="fourier" aria-label="Fourier epicycles drawing yen symbol"></canvas>
          </div>
          <div class="actions">
            <button id="btn-reshuffle" class="primary">reshuffle</button>
            <button id="btn-reset">sort by amplitude</button>
            <button id="btn-pause" class="toggle">pause</button>
          </div>
        </section>
      </main>
      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const canvas = el.querySelector("#fourier");
  const ctx2d = canvas.getContext("2d");
  const pauseBtn = el.querySelector("#btn-pause");

  let terms = [...pfft];
  let path = [];
  let time = 0;
  let paused = false;
  let size = 500;
  let dpr = 1;
  let rafId = 0;
  let lastNow = 0;
  let trailAcc = 0;
  const CYCLE_SEC = 18;
  const TRAIL_INTERVAL = 1 / 45;
  const MAX_PATH = Math.ceil(CYCLE_SEC / TRAIL_INTERVAL) + 12;

  let colors = {};
  function syncColors() {
    colors = {
      bg: retro.color("bg"),
      dim: retro.color("dim"),
      fg: retro.color("fg"),
      orange: retro.color("orange"),
      yellow: retro.color("yellow"),
      cyan: retro.color("cyan"),
    };
  }
  syncColors();
  onTheme(syncColors);

  function drawFrame(dt = 0) {
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.fillStyle = colors.bg;
    ctx2d.fillRect(0, 0, size, size);

    const s = size / 1000;
    const lw = 1 / Math.max(0.25, s);
    ctx2d.save();
    ctx2d.translate(size / 2, size / 2 - 20 * s);
    ctx2d.scale(s, -s);

    // Faint reference outline
    if (points.length > 1) {
      ctx2d.strokeStyle = retro.mix(colors.bg, colors.dim, 0.45);
      ctx2d.lineWidth = 1.5 * lw;
      ctx2d.beginPath();
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        if (i === 0) ctx2d.moveTo(p.x, p.y);
        else ctx2d.lineTo(p.x, p.y);
      }
      ctx2d.stroke();
    }

    // Epicycles chain
    let x = 0;
    let y = 0;
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      const prevX = x;
      const prevY = y;
      const angle = Math.PI * 2 * term.f * time + term.p;
      x += term.A * Math.cos(angle);
      y += term.A * Math.sin(angle);

      if (term.A > 1.2) {
        ctx2d.strokeStyle = retro.mix(colors.bg, colors.dim, 0.72);
        ctx2d.lineWidth = 1 * lw;
        ctx2d.beginPath();
        ctx2d.arc(prevX, prevY, term.A, 0, Math.PI * 2);
        ctx2d.stroke();
      }

      ctx2d.strokeStyle = retro.mix(colors.dim, colors.fg, 0.75);
      ctx2d.lineWidth = 1.15 * lw;
      ctx2d.beginPath();
      ctx2d.moveTo(prevX, prevY);
      ctx2d.lineTo(x, y);
      ctx2d.stroke();
    }

    if (!paused && dt > 0) {
      time = (time + dt / CYCLE_SEC) % 1;
      trailAcc += dt;
      if (trailAcc >= TRAIL_INTERVAL || path.length === 0) {
        trailAcc = 0;
        path.unshift({ x, y });
        if (path.length > MAX_PATH) path.pop();
      }
    }

    // Traced Fourier curve
    if (path.length > 1) {
      ctx2d.strokeStyle = colors.orange;
      ctx2d.lineWidth = 2.6 * lw;
      ctx2d.lineJoin = "round";
      ctx2d.beginPath();
      for (let i = 0; i < path.length; i++) {
        if (i === 0) ctx2d.moveTo(path[i].x, path[i].y);
        else ctx2d.lineTo(path[i].x, path[i].y);
      }
      ctx2d.stroke();
    }

    // Bright pen tip
    ctx2d.fillStyle = colors.yellow;
    ctx2d.beginPath();
    ctx2d.arc(x, y, 4.5 * lw, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.restore();
  }

  function loop(now) {
    if (signal.aborted) return;
    const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
    lastNow = now;
    drawFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  function resize() {
    const stageEl = canvas.parentElement;
    if (isTiled && stageEl) {
      size = Math.max(120, Math.floor(Math.min(stageEl.clientWidth, stageEl.clientHeight)));
      canvas.style.width = size + "px";
      canvas.style.height = size + "px";
    } else {
      const r = canvas.getBoundingClientRect();
      size = Math.max(200, Math.floor(r.width));
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    drawFrame();
  }

  const ro = new ResizeObserver(resize);
  ro.observe(isTiled ? canvas.parentElement : canvas);
  onCleanup(() => {
    ro.disconnect();
    if (rafId) cancelAnimationFrame(rafId);
  });

  el.querySelector("#btn-reshuffle").addEventListener("click", () => {
    const arr = [...terms];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    terms = arr;
    path = [];
    time = 0;
    trailAcc = 0;
  }, { signal });

  el.querySelector("#btn-reset").addEventListener("click", () => {
    terms = [...pfft];
    path = [];
    time = 0;
    trailAcc = 0;
  }, { signal });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "play" : "pause";
  }, { signal });

  if (isTiled) {
    mountTopicDesk(ctx, {
      slug: "show-me-the-money",
      tagline: MONEY_TAGLINE,
      fkeys: MONEY_FKEYS,
      help: MONEY_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "yen.js  yen_fft.js  ..",
      onAction(act, { flash }) {
        if (act === "shuffle") { el.querySelector("#btn-reshuffle").click(); flash("epicycles reshuffled", "orange"); }
        else if (act === "sort") { el.querySelector("#btn-reset").click(); flash("sorted by amplitude", "cyan"); }
        else if (act === "pause") { pauseBtn.click(); flash(paused ? "paused" : "playing", "yellow"); }
      },
      commands: {
        shuffle(_a, { flash }) { el.querySelector("#btn-reshuffle").click(); flash("epicycles reshuffled", "orange"); },
        sort(_a, { flash }) { el.querySelector("#btn-reset").click(); flash("sorted by amplitude", "cyan"); },
        pause(_a, { flash }) { pauseBtn.click(); flash(paused ? "paused" : "playing", "yellow"); },
      },
    });
  }

  resize();
  rafId = requestAnimationFrame(loop);
}
