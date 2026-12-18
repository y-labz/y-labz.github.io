// Complex Iteration f(z) = z² + c: SPA topic module.
//-----------------------------------------------------
import { TerminalLog, sleep, ignoreAbort } from "../js/core/terminal.js";

export const style = new URL("./style.css", import.meta.url).href;

const DOMAIN = { reMin: -2.15, span: 3.3, imMax: 1.65 };
const MAX_STEPS = 32;
const ESCAPE_R2 = 16;

function mandelbrotEscape(cre, cim, maxIter = 48) {
  let zr = 0;
  let zi = 0;
  for (let i = 0; i < maxIter; i++) {
    const zr2 = zr * zr;
    const zi2 = zi * zi;
    if (zr2 + zi2 > 4) return i;
    zi = 2 * zr * zi + cim;
    zr = zr2 - zi2 + cre;
  }
  return maxIter;
}

function buildMandelbrotSamples() {
  const pts = [];
  const res = 132;
  for (let iy = 0; iy < res; iy++) {
    const im = DOMAIN.imMax - ((iy + 0.5) / res) * DOMAIN.span;
    for (let ix = 0; ix < res; ix++) {
      const re = DOMAIN.reMin + ((ix + 0.5) / res) * DOMAIN.span;
      const iter = mandelbrotEscape(re, im, 48);
      if (iter === 48 || iter >= 8) {
        pts.push({ re, im, inside: iter === 48, t: iter / 48 });
      }
    }
  }
  return pts;
}

const MANDEL_SAMPLES = buildMandelbrotSamples();

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme } = ctx;

  el.innerHTML = `
    <header>
      <h1>Complex Iteration: f(z) = z² + c</h1>
      <p class="tagline">drag <span class="z-tag">z₀</span> or <span class="c-tag">c</span> on the complex plane to watch the orbit</p>
    </header>
    <main>
      <section class="panel stage-panel">
        <h2>// complex plane <span class="dim">zₙ₊₁ = zₙ² + c</span></h2>
        <div class="stage">
          <canvas id="plane" aria-label="Complex plane for z squared plus c"></canvas>
        </div>
        <div class="controls">
          <label class="switch-row">
            <span class="fancy-switch">
              <input type="checkbox" id="draw-lines" checked />
              <span class="fancy-slider"></span>
            </span>
            <span>Draw lines</span>
          </label>
          <button id="btn-demo">replay demo</button>
          <button id="btn-reset">reset</button>
        </div>
        <p class="readout" id="readout"></p>
      </section>
      <section class="panel log-panel">
        <h2>// orbit log</h2>
        <div id="log"></div>
      </section>
    </main>
    <footer><a href="#/">← y-labz</a></footer>
  `;

  const canvas = el.querySelector("#plane");
  const ctx2d = canvas.getContext("2d");
  const linesChk = el.querySelector("#draw-lines");
  const readoutEl = el.querySelector("#readout");
  const logEl = el.querySelector("#log");
  const demoBtn = el.querySelector("#btn-demo");
  const resetBtn = el.querySelector("#btn-reset");

  const term = new TerminalLog(logEl, {
    typeDelay: 22,
    cursorChar: "█",
    maxLines: 18,
    signal,
  });
  term.refreshCursor();

  const state = {
    z0: { re: 0.25, im: 0.25 },
    c: { re: -0.62, im: 0.42 },
    drawLines: true,
    dragging: null,
  };

  let size = 500;
  let dpr = 1;
  let backdrop = null;
  let rafId = 0;
  let demoCtrl = null;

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
      red: retro.color("red"),
    };
    backdrop = null;
  }
  syncColors();
  onTheme(syncColors);

  function toScreen(re, im) {
    return {
      x: ((re - DOMAIN.reMin) / DOMAIN.span) * size,
      y: ((DOMAIN.imMax - im) / DOMAIN.span) * size,
    };
  }

  function toComplex(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const nx = (clientX - r.left) / Math.max(1, r.width);
    const ny = (clientY - r.top) / Math.max(1, r.height);
    return {
      re: DOMAIN.reMin + nx * DOMAIN.span,
      im: DOMAIN.imMax - ny * DOMAIN.span,
    };
  }

  function ensureBackdrop() {
    if (backdrop && backdrop.width === canvas.width) return backdrop;
    const off = document.createElement("canvas");
    off.width = canvas.width;
    off.height = canvas.height;
    const octx = off.getContext("2d");
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const step = Math.max(2, size / 132);
    for (const pt of MANDEL_SAMPLES) {
      const p = toScreen(pt.re, pt.im);
      octx.fillStyle = pt.inside
        ? retro.mix(colors.bg, colors.dim, 0.45)
        : retro.mix(colors.bg, colors.cyan, 0.14 + pt.t * 0.35);
      octx.beginPath();
      octx.arc(p.x, p.y, pt.inside ? step * 0.38 : step * 0.3, 0, Math.PI * 2);
      octx.fill();
    }
    backdrop = off;
    return backdrop;
  }

  function computeOrbit() {
    const pts = [{ re: state.z0.re, im: state.z0.im }];
    let zr = state.z0.re;
    let zi = state.z0.im;
    let escapedAt = -1;
    for (let i = 0; i < MAX_STEPS; i++) {
      const nre = zr * zr - zi * zi + state.c.re;
      const nim = 2 * zr * zi + state.c.im;
      zr = nre;
      zi = nim;
      pts.push({ re: zr, im: zi });
      if (zr * zr + zi * zi > ESCAPE_R2) {
        escapedAt = i + 1;
        break;
      }
    }
    return { pts, escapedAt };
  }

  function formatC(z) {
    const s = z.im >= 0 ? "+" : "-";
    return `${z.re.toFixed(2)} ${s} ${Math.abs(z.im).toFixed(2)}i`;
  }

  function draw() {
    rafId = 0;
    const w = size;
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.fillStyle = colors.bg;
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);

    ctx2d.drawImage(ensureBackdrop(), 0, 0);
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Axes and unit circle |z| = 1
    const orig = toScreen(0, 0);
    const unitPx = (1 / DOMAIN.span) * w;

    ctx2d.strokeStyle = retro.mix(colors.bg, colors.dim, 0.7);
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    ctx2d.moveTo(0, orig.y);
    ctx2d.lineTo(w, orig.y);
    ctx2d.moveTo(orig.x, 0);
    ctx2d.lineTo(orig.x, w);
    ctx2d.stroke();

    ctx2d.setLineDash([4, 4]);
    ctx2d.beginPath();
    ctx2d.arc(orig.x, orig.y, unitPx, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.setLineDash([]);

    const { pts, escapedAt } = computeOrbit();

    if (state.drawLines && pts.length > 1) {
      ctx2d.lineWidth = 1.5;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = toScreen(pts[i].re, pts[i].im);
        const b = toScreen(pts[i + 1].re, pts[i + 1].im);
        const t = i / Math.max(1, pts.length - 1);
        ctx2d.strokeStyle = escapedAt > 0
          ? retro.mix(colors.yellow, colors.red, t)
          : retro.mix(colors.green, colors.cyan, t);
        ctx2d.beginPath();
        ctx2d.moveTo(a.x, a.y);
        ctx2d.lineTo(b.x, b.y);
        ctx2d.stroke();
      }
    }

    for (let i = 1; i < pts.length; i++) {
      const p = toScreen(pts[i].re, pts[i].im);
      const t = i / Math.max(1, pts.length - 1);
      ctx2d.fillStyle = escapedAt > 0
        ? retro.mix(colors.yellow, colors.red, t)
        : retro.mix(colors.green, colors.cyan, 0.35 + t * 0.65);
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, Math.max(2.2, 4.5 - t * 2), 0, Math.PI * 2);
      ctx2d.fill();
    }

    // Handles: c (orange) and z0 (cyan)
    const cp = toScreen(state.c.re, state.c.im);
    const zp = toScreen(state.z0.re, state.z0.im);

    for (const [pt, label, fill] of [
      [cp, "c", colors.orange],
      [zp, "z₀", colors.cyan],
    ]) {
      ctx2d.fillStyle = fill;
      ctx2d.strokeStyle = colors.bg;
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();

      ctx2d.font = `14px "font0", monospace`;
      ctx2d.fillStyle = colors.fg;
      ctx2d.fillText(label, pt.x + 10, pt.y - 8);
    }

    const last = pts[pts.length - 1];
    const mag = Math.hypot(last.re, last.im);
    const status = escapedAt > 0 ? `escaped at n=${escapedAt}` : `bounded (|z${MAX_STEPS}|=${mag.toFixed(2)})`;
    readoutEl.textContent = `z₀ = ${formatC(state.z0)}   c = ${formatC(state.c)}   ${status}`;
  }

  function scheduleDraw() {
    if (!rafId && !signal.aborted) {
      rafId = requestAnimationFrame(draw);
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    size = Math.max(200, Math.floor(r.width));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    backdrop = null;
    scheduleDraw();
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  onCleanup(() => {
    ro.disconnect();
    if (rafId) cancelAnimationFrame(rafId);
    if (demoCtrl) demoCtrl.abort();
  });

  function stopDemo() {
    if (demoCtrl) {
      demoCtrl.abort();
      demoCtrl = null;
    }
  }

  async function animateTo(targetZ, targetC, ms, runSig) {
    const startZ = { ...state.z0 };
    const startC = { ...state.c };
    const steps = Math.max(12, Math.round(ms / 32));
    for (let i = 1; i <= steps; i++) {
      if (runSig.aborted) return;
      const t = i / steps;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      state.z0.re = startZ.re + (targetZ.re - startZ.re) * e;
      state.z0.im = startZ.im + (targetZ.im - startZ.im) * e;
      state.c.re = startC.re + (targetC.re - startC.re) * e;
      state.c.im = startC.im + (targetC.im - startC.im) * e;
      scheduleDraw();
      await sleep(32, runSig);
    }
  }

  async function runDemo() {
    stopDemo();
    demoCtrl = new AbortController();
    const onMountAbort = () => demoCtrl && demoCtrl.abort();
    signal.addEventListener("abort", onMountAbort, { once: true });
    const runSig = demoCtrl.signal;

    try {
      term.simlog("init: f(z) = z² + c");
      await term.queueLog("Starting from z₀, square it and add c.");
      await sleep(350, runSig);
      if (runSig.aborted) return;

      // Demo 1: bounded spiral inside Mandelbrot set
      await animateTo({ re: 0, im: 0 }, { re: -0.35, im: 0.35 }, 900, runSig);
      if (runSig.aborted) return;
      await term.queueLog("demo 1: c = -0.35 + 0.35i stays trapped near a fixed point.");
      await sleep(600, runSig);
      if (runSig.aborted) return;

      // Demo 2: period-2 orbit + escape edge
      await animateTo({ re: 0, im: 0 }, { re: -1.0, im: 0.0 }, 900, runSig);
      if (runSig.aborted) return;
      await term.queueLog("demo 2: c = -1 bounces cleanly between 0 and -1.");
      await sleep(600, runSig);
      if (runSig.aborted) return;

      await animateTo({ re: 0.25, im: 0.25 }, { re: -0.62, im: 0.42 }, 800, runSig);
      if (runSig.aborted) return;
      await term.queueLog("Your turn — drag z₀ or c anywhere on the plane.");
    } catch (err) {
      ignoreAbort(err);
    }
  }

  linesChk.addEventListener("change", () => {
    state.drawLines = linesChk.checked;
    scheduleDraw();
  }, { signal });

  demoBtn.addEventListener("click", () => {
    runDemo();
  }, { signal });

  resetBtn.addEventListener("click", () => {
    stopDemo();
    state.z0 = { re: 0.25, im: 0.25 };
    state.c = { re: -0.62, im: 0.42 };
    scheduleDraw();
    term.simlog("reset -> z₀ = 0.25+0.25i, c = -0.62+0.42i");
  }, { signal });

  canvas.addEventListener("pointerdown", e => {
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const scale = r.width / size;
    const zp = toScreen(state.z0.re, state.z0.im);
    const cp = toScreen(state.c.re, state.c.im);
    const dz = Math.hypot(px - zp.x * scale, py - zp.y * scale);
    const dc = Math.hypot(px - cp.x * scale, py - cp.y * scale);
    if (Math.min(dz, dc) > 28) return;

    stopDemo();
    state.dragging = dz <= dc ? "z0" : "c";
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, { signal });

  canvas.addEventListener("pointermove", e => {
    if (!state.dragging) return;
    const p = toComplex(e.clientX, e.clientY);
    state[state.dragging].re = Math.max(DOMAIN.reMin, Math.min(DOMAIN.reMin + DOMAIN.span, p.re));
    state[state.dragging].im = Math.max(DOMAIN.imMax - DOMAIN.span, Math.min(DOMAIN.imMax, p.im));
    scheduleDraw();
  }, { signal });

  const endDrag = e => {
    if (!state.dragging) return;
    const which = state.dragging === "z0" ? "z₀" : "c";
    const val = formatC(state[state.dragging]);
    state.dragging = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    term.simlog(`${which} = ${val}`);
  };
  canvas.addEventListener("pointerup", endDrag, { signal });
  canvas.addEventListener("pointercancel", endDrag, { signal });

  resize();
  runDemo();
}
