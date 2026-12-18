// Show Me the Money (Fourier Epicycles): SPA topic module.
//-----------------------------------------------------
import { points } from "./yen.js";
import { pfft } from "./yen_fft.js";

export const style = new URL("./style.css", import.meta.url).href;

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme } = ctx;

  el.innerHTML = `
    <header>
      <h1>Show Me the Money</h1>
      <p class="tagline">discrete Fourier transform · ${pfft.length} rotating epicycles</p>
    </header>
    <main>
      <section class="panel stage-panel">
        <h2>// Fourier epicycles <span class="dim" id="freq-info">${pfft.length} harmonics</span></h2>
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

  function drawFrame() {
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

    if (!paused) {
      path.unshift({ x, y });
      if (path.length > 600) path.pop();
      time += 1 / 500;
      if (time >= 1) time -= 1;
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

  function loop() {
    if (signal.aborted) return;
    drawFrame();
    rafId = requestAnimationFrame(loop);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    size = Math.max(200, Math.floor(r.width));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    drawFrame();
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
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
  }, { signal });

  el.querySelector("#btn-reset").addEventListener("click", () => {
    terms = [...pfft];
    path = [];
    time = 0;
  }, { signal });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "play" : "pause";
  }, { signal });

  resize();
  rafId = requestAnimationFrame(loop);
}
