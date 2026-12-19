// Double Pendulum (RK4 Chaos): SPA topic module.
//-----------------------------------------------------
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const PEND_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Launch", "launch"],
  ["F4", "CRT", "crt"],
  ["F7", "Pause", "pause"],
  ["F10", "Home", "home"],
];

const PEND_TAGLINE = "4th-order Runge-Kutta chaos · click canvas to randomize initial pose";

const PEND_HELP = [
  [["USAGE", "green"]],
  [["  click canvas    ", "yellow"], ["relaunch with random initial pose", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Launch      ", "cyan"], ["relaunch random pose", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Pause       ", "cyan"], ["pause / resume simulation", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  launch  pause   ", "cyan"], ["relaunch / pause simulation", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const M1 = 10;
const M2 = 10;
const L1 = 0.9 / 4;
const L2 = 0.9 / 4;
const G = 10;
const DT = 0.015;
const SUBSTEPS = 2;
const MAX_TRAIL = 300;

function deriv([th1, th2, w1, w2]) {
  const delta = th1 - th2;
  const den1 = L1 * (2 * M1 + M2 - M2 * Math.cos(2 * delta));
  const a1 = (
    -G * (2 * M1 + M2) * Math.sin(th1)
    - M2 * G * Math.sin(th1 - 2 * th2)
    - 2 * Math.sin(delta) * M2 * (w2 * w2 * L2 + w1 * w1 * L1 * Math.cos(delta))
  ) / den1;

  const den2 = L2 * (2 * M1 + M2 - M2 * Math.cos(2 * delta));
  const a2 = (
    2 * Math.sin(delta) * (
      w1 * w1 * L1 * (M1 + M2)
      + G * (M1 + M2) * Math.cos(th1)
      + w2 * w2 * L2 * M2 * Math.cos(delta)
    )
  ) / den2;

  return [w1, w2, a1, a2];
}

function rk4Step(y, dt) {
  const k1 = deriv(y);
  const k2 = deriv(y.map((v, i) => v + 0.5 * dt * k1[i]));
  const k3 = deriv(y.map((v, i) => v + 0.5 * dt * k2[i]));
  const k4 = deriv(y.map((v, i) => v + dt * k3[i]));
  return y.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled pend-tiled">
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">RK4 phase trace</span>
              <span class="hint-box" id="pend-info">300-point trail</span>
            </div>
            <div class="tui-stage">
              <canvas id="pendulum" aria-label="Double pendulum simulation canvas"></canvas>
            </div>
            <div class="tui-actions">
              <button id="btn-launch" class="primary">relaunch</button>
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
        <h1>Double Pendulum</h1>
        <p class="tagline">4th-order Runge-Kutta chaos · click canvas to randomize initial pose</p>
      </header>
      <main>
        <section class="panel stage-panel">
          <h2 class="tui-heading"><span class="title-box">RK4 phase trace</span><span class="hint-box" id="pend-info">300-pt trail</span></h2>
          <div class="stage">
            <canvas id="pendulum" aria-label="Double pendulum simulation canvas"></canvas>
          </div>
          <div class="actions">
            <button id="btn-launch" class="primary">relaunch</button>
            <button id="btn-pause" class="toggle">pause</button>
          </div>
        </section>
      </main>
      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const canvas = el.querySelector("#pendulum");
  const ctx2d = canvas.getContext("2d");
  const pauseBtn = el.querySelector("#btn-pause");

  let state = [Math.PI * 0.72, Math.PI * 0.95, 0, 0];
  let trail = [];
  let paused = false;
  let size = 500;
  let dpr = 1;
  let rafId = 0;
  let lastNow = 0;
  let simAcc = 0;
  let trailAcc = 0;
  const FIXED_DT = 0.008;
  const TIME_SCALE = 0.55;
  const TRAIL_INTERVAL = 1 / 45;

  let colors = {};
  function syncColors() {
    colors = {
      bg: retro.color("bg"),
      dim: retro.color("dim"),
      fg: retro.color("fg"),
      red: retro.color("red"),
      orange: retro.color("orange"),
      yellow: retro.color("yellow"),
      cyan: retro.color("cyan"),
    };
  }
  syncColors();
  onTheme(syncColors);

  function relaunch() {
    const t1 = Math.PI * (0.55 + Math.random() * 0.7);
    const t2 = Math.PI * (0.4 + Math.random() * 1.2);
    state = [t1, t2, 0, 0];
    trail = [];
  }

  function positions() {
    const ox = size * 0.5;
    const oy = size * 0.36;
    const l1Px = L1 * size;
    const l2Px = L2 * size;
    const x1 = ox + l1Px * Math.sin(state[0]);
    const y1 = oy + l1Px * Math.cos(state[0]);
    const x2 = x1 + l2Px * Math.sin(state[1]);
    const y2 = y1 + l2Px * Math.cos(state[1]);
    return { ox, oy, x1, y1, x2, y2 };
  }

  function draw(now = 0) {
    if (signal.aborted) return;
    const dt = lastNow && now ? Math.min(0.05, (now - lastNow) / 1000) : 0;
    if (now) lastNow = now;
    if (!paused && dt > 0) {
      simAcc += dt * TIME_SCALE;
      while (simAcc >= FIXED_DT) {
        state = rk4Step(state, FIXED_DT);
        simAcc -= FIXED_DT;
      }
      trailAcc += dt;
      if (trailAcc >= TRAIL_INTERVAL || trail.length === 0) {
        trailAcc = 0;
        const p = positions();
        trail.push({ nx: p.x2 / size, ny: p.y2 / size });
        if (trail.length > 320) trail.shift();
      }
    }

    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.fillStyle = colors.bg;
    ctx2d.fillRect(0, 0, size, size);

    // Sunset Inferno trail
    if (trail.length > 1) {
      ctx2d.lineCap = "round";
      for (let i = 1; i < trail.length; i++) {
        const t = i / (trail.length - 1);
        const col = t < 0.45
          ? retro.mix(colors.bg, colors.red, t / 0.45)
          : t < 0.8
            ? retro.mix(colors.red, colors.orange, (t - 0.45) / 0.35)
            : retro.mix(colors.orange, colors.yellow, (t - 0.8) / 0.2);
        ctx2d.strokeStyle = col;
        ctx2d.lineWidth = 1 + t * 2.5;
        ctx2d.beginPath();
        ctx2d.moveTo(trail[i - 1].nx * size, trail[i - 1].ny * size);
        ctx2d.lineTo(trail[i].nx * size, trail[i].ny * size);
        ctx2d.stroke();
      }
    }

    const { ox, oy, x1, y1, x2, y2 } = positions();

    // Arms
    ctx2d.strokeStyle = retro.mix(colors.dim, colors.fg, 0.7);
    ctx2d.lineWidth = 2.4;
    ctx2d.beginPath();
    ctx2d.moveTo(ox, oy);
    ctx2d.lineTo(x1, y1);
    ctx2d.lineTo(x2, y2);
    ctx2d.stroke();

    // Pivot + bobs
    ctx2d.fillStyle = colors.dim;
    ctx2d.beginPath();
    ctx2d.arc(ox, oy, 4, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.fillStyle = colors.cyan;
    ctx2d.beginPath();
    ctx2d.arc(x1, y1, 7, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.fillStyle = colors.yellow;
    ctx2d.beginPath();
    ctx2d.arc(x2, y2, 8, 0, Math.PI * 2);
    ctx2d.fill();

    rafId = requestAnimationFrame(draw);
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
  }

  const ro = new ResizeObserver(resize);
  ro.observe(isTiled ? canvas.parentElement : canvas);
  onCleanup(() => {
    ro.disconnect();
    if (rafId) cancelAnimationFrame(rafId);
  });

  canvas.addEventListener("click", relaunch, { signal });
  el.querySelector("#btn-launch").addEventListener("click", relaunch, { signal });
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "play" : "pause";
  }, { signal });

  if (isTiled) {
    mountTopicDesk(ctx, {
      slug: "pendulum",
      tagline: PEND_TAGLINE,
      fkeys: PEND_FKEYS,
      help: PEND_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "rk4.js  ..",
      onAction(act, { flash }) {
        if (act === "launch") { relaunch(); flash("relaunched", "orange"); }
        else if (act === "pause") { pauseBtn.click(); flash(paused ? "paused" : "running", "yellow"); }
      },
      commands: {
        launch(_a, { flash }) { relaunch(); flash("relaunched", "orange"); },
        reset(_a, { flash }) { relaunch(); flash("relaunched", "orange"); },
        pause(_a, { flash }) { pauseBtn.click(); flash(paused ? "paused" : "running", "yellow"); },
      },
    });
  }

  relaunch();
  resize();
  rafId = requestAnimationFrame(draw);
}
