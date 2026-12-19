// Symphony of Seeds: SPA topic module.
// Interactive Fibonacci & prime phyllotaxis seed arrangement explorer.
//-----------------------------------------------------
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const SUN_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Prime", "prime"],
  ["F4", "CRT", "crt"],
  ["F7", "Fibo", "fibo"],
  ["F8", "Golden", "golden"],
  ["F10", "Home", "home"],
];

const SUN_TAGLINE = "spiral angle α per seed · primes, Fibonacci rays & Fermat packing";

const SUN_HELP = [
  [["USAGE", "green"]],
  [["  presets / α     ", "yellow"], ["explore rational vs golden spirals", "fg"]],
  [["  Prime / Fibo    ", "yellow"], ["highlight primes and Fibonacci seeds", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Prime       ", "cyan"], ["toggle prime highlighting", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Fibo        ", "cyan"], ["toggle Fibonacci highlighting", "fg"]],
  [["  F8  Golden      ", "cyan"], ["reset to golden ratio (1/φ)", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  prime  fibo     ", "cyan"], ["toggle prime / Fibonacci markers", "fg"]],
  [["  golden  lines   ", "cyan"], ["reset to 1/φ / toggle lines", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const PRESETS = [
  { label: "0.33", value: 1 / 3 },
  { label: "3/8", value: 3 / 8 },
  { label: "1/φ²", value: (3 - Math.sqrt(5)) / 2 },
  { label: "0.45", value: 0.45 },
  { label: "0.5", value: 0.5 },
  { label: "1/π", value: 1 / Math.PI },
  { label: "3/5", value: 0.6 },
  { label: "1/φ", value: (Math.sqrt(5) - 1) / 2 },
  { label: "0.618", value: 0.618 },
  { label: "2/3", value: 2 / 3 },
  { label: "1/√2", value: Math.SQRT1_2 },
];

const N_SEEDS = 1000;

function makePrimes(max) {
  const s = new Set();
  for (let n = 2; n <= max; n++) {
    let ok = true;
    for (let d = 2; d * d <= n; d++) {
      if (n % d === 0) { ok = false; break; }
    }
    if (ok) s.add(n);
  }
  return s;
}

function makeFibos(max) {
  const s = new Set([1]);
  let a = 1;
  let b = 2;
  while (a <= max) {
    s.add(a);
    [a, b] = [b, a + b];
  }
  return s;
}

const PRIMES = makePrimes(N_SEEDS);
const FIBOS = makeFibos(N_SEEDS);

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  const controlsHtml = `
    <div class="sliders">
      <label class="slider-row">
        <span>Turn ratio α <b id="val-ratio"></b></span>
        <input type="range" id="in-ratio" min="0.01" max="1" step="0.0001" />
      </label>
      <label class="slider-row">
        <span>Seed radius <b id="val-rSeeds"></b></span>
        <input type="range" id="in-rSeeds" min="1" max="8" step="0.1" />
      </label>
      <label class="slider-row">
        <span>Growth factor <b id="val-rSeedsFactor"></b></span>
        <input type="range" id="in-rSeedsFactor" min="0" max="1.6" step="0.05" />
      </label>
      <label class="slider-row">
        <span>Center gap <b id="val-r0factor"></b></span>
        <input type="range" id="in-r0factor" min="0" max="0.35" step="0.01" />
      </label>
      <label class="slider-row">
        <span>Hue shift <b id="val-hue"></b></span>
        <input type="range" id="in-hue" min="0" max="360" step="1" />
      </label>
    </div>

    <div class="toggles">
      <label class="toggle-item">
        <span class="fancy-switch"><input type="checkbox" id="chk-fermat" /><span class="fancy-slider"></span></span>
        <span>Fermat spiral</span>
      </label>
      <label class="toggle-item">
        <span class="fancy-switch"><input type="checkbox" id="chk-prime" /><span class="fancy-slider"></span></span>
        <span>Mark Prime</span>
      </label>
      <label class="toggle-item">
        <span class="fancy-switch"><input type="checkbox" id="chk-fibo" /><span class="fancy-slider"></span></span>
        <span>Mark Fibonacci</span>
      </label>
      <label class="toggle-item">
        <span class="fancy-switch"><input type="checkbox" id="chk-lines" /><span class="fancy-slider"></span></span>
        <span>Draw lines</span>
      </label>
    </div>

    <div class="actions">
      <button id="btn-reset" class="tui-btn primary">golden ratio</button>
    </div>
  `;

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled sun-tiled">
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">phyllotaxis disk</span>
              <span class="hint-box" id="seed-info">1000 seeds</span>
            </div>
            <div class="tui-stage">
              <canvas id="sunflower" aria-label="Sunflower seed arrangement canvas"></canvas>
            </div>
            <div class="presets sun-presets" id="presets"></div>
          </section>

          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">controls</span>
            </div>
            <div class="tui-scroll sun-ctrl">
              ${controlsHtml}
            </div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1>Symphony of Seeds</h1>
        <p class="tagline">spiral angle α per seed · primes, Fibonacci rays &amp; Fermat packing</p>
      </header>
      <main>
        <section class="panel stage-panel">
          <h2 class="tui-heading"><span class="title-box">phyllotaxis disk</span><span class="hint-box" id="seed-info">1000 seeds</span></h2>
          <div class="stage">
            <canvas id="sunflower" aria-label="Sunflower seed arrangement canvas"></canvas>
          </div>
          <div class="presets" id="presets"></div>
        </section>

        <section class="panel ctrl-panel">
          <h2 class="tui-heading"><span class="title-box">controls</span></h2>
          ${controlsHtml}
        </section>
      </main>
      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const canvas = el.querySelector("#sunflower");
  const ctx2d = canvas.getContext("2d");
  const presetsEl = el.querySelector("#presets");

  const state = {
    ratio: (Math.sqrt(5) - 1) / 2,
    rSeeds: 3.4,
    rSeedsFactor: 0.45,
    r0factor: 0.05,
    hue: 40,
    fermat: true,
    markPrime: false,
    markFibo: false,
    drawLines: false,
  };

  const els = {
    ratio: el.querySelector("#in-ratio"),
    rSeeds: el.querySelector("#in-rSeeds"),
    rSeedsFactor: el.querySelector("#in-rSeedsFactor"),
    r0factor: el.querySelector("#in-r0factor"),
    hue: el.querySelector("#in-hue"),
    fermat: el.querySelector("#chk-fermat"),
    markPrime: el.querySelector("#chk-prime"),
    markFibo: el.querySelector("#chk-fibo"),
    drawLines: el.querySelector("#chk-lines"),
    valRatio: el.querySelector("#val-ratio"),
    valRSeeds: el.querySelector("#val-rSeeds"),
    valFactor: el.querySelector("#val-rSeedsFactor"),
    valR0: el.querySelector("#val-r0factor"),
    valHue: el.querySelector("#val-hue"),
  };

  const presetBtns = PRESETS.map(p => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = p.label;
    btn.addEventListener("click", () => {
      state.ratio = p.value;
      syncInputs();
    }, { signal });
    presetsEl.appendChild(btn);
    return { btn, value: p.value };
  });

  function syncInputs() {
    els.ratio.value = state.ratio;
    els.rSeeds.value = state.rSeeds;
    els.rSeedsFactor.value = state.rSeedsFactor;
    els.r0factor.value = state.r0factor;
    els.hue.value = state.hue;
    els.fermat.checked = state.fermat;
    els.markPrime.checked = state.markPrime;
    els.markFibo.checked = state.markFibo;
    els.drawLines.checked = state.drawLines;

    els.valRatio.textContent = state.ratio.toFixed(5);
    els.valRSeeds.textContent = state.rSeeds.toFixed(1);
    els.valFactor.textContent = state.rSeedsFactor.toFixed(2);
    els.valR0.textContent = state.r0factor.toFixed(2);
    els.valHue.textContent = `${state.hue}°`;

    for (const p of presetBtns) {
      p.btn.classList.toggle("on", Math.abs(p.value - state.ratio) < 5e-5);
    }
  }
  syncInputs();

  let size = 480;
  let dpr = 1;
  let rafId = 0;

  let colors = {};
  function syncColors() {
    colors = {
      bg: retro.color("bg"),
      dim: retro.color("dim"),
      fg: retro.color("fg"),
      cyan: retro.color("cyan"),
      orange: retro.color("orange"),
      yellow: retro.color("yellow"),
      magenta: retro.color("magenta"),
    };
  }
  syncColors();
  onTheme(syncColors);

  function draw() {
    if (signal.aborted) return;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.fillStyle = colors.bg;
    ctx2d.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const maxR = size * 0.45;
    const r0 = maxR * state.r0factor;
    const scaleDot = size / 500;
    const pts = new Array(N_SEEDS);

    for (let i = 1; i <= N_SEEDS; i++) {
      const t = i / N_SEEDS;
      const rad = state.fermat
        ? r0 + (maxR - r0) * Math.sqrt(t)
        : r0 + (maxR - r0) * t;
      const ang = i * Math.PI * 2 * state.ratio;
      pts[i - 1] = {
        x: cx + rad * Math.cos(ang),
        y: cy + rad * Math.sin(ang),
        t,
        i,
      };
    }

    if (state.drawLines) {
      ctx2d.strokeStyle = retro.mix(colors.bg, colors.dim, 0.75);
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx2d.moveTo(pts[k].x, pts[k].y);
        else ctx2d.lineTo(pts[k].x, pts[k].y);
      }
      ctx2d.stroke();
    }

    for (const pt of pts) {
      const isP = state.markPrime && PRIMES.has(pt.i);
      const isF = state.markFibo && FIBOS.has(pt.i);
      const baseR = state.rSeeds * scaleDot * (1 + state.rSeedsFactor * (pt.t - 0.35));
      const r = Math.max(1.2, baseR * (isF ? 1.55 : isP ? 1.3 : 1));

      if (isF) ctx2d.fillStyle = colors.cyan;
      else if (isP) ctx2d.fillStyle = colors.magenta;
      else ctx2d.fillStyle = `hsl(${(state.hue + pt.t * 110) % 360}deg, 82%, 60%)`;

      ctx2d.beginPath();
      ctx2d.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx2d.fill();

      if (isF) {
        ctx2d.strokeStyle = colors.yellow;
        ctx2d.lineWidth = 1.4;
        ctx2d.stroke();
      }
    }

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

  const bindRange = (inputEl, key, parse) => {
    inputEl.addEventListener("input", () => {
      state[key] = parse(inputEl.value);
      syncInputs();
    }, { signal });
  };
  bindRange(els.ratio, "ratio", parseFloat);
  bindRange(els.rSeeds, "rSeeds", parseFloat);
  bindRange(els.rSeedsFactor, "rSeedsFactor", parseFloat);
  bindRange(els.r0factor, "r0factor", parseFloat);
  bindRange(els.hue, "hue", v => parseInt(v, 10));

  const bindCheck = (chkEl, key) => {
    chkEl.addEventListener("change", () => {
      state[key] = chkEl.checked;
    }, { signal });
  };
  bindCheck(els.fermat, "fermat");
  bindCheck(els.markPrime, "markPrime");
  bindCheck(els.markFibo, "markFibo");
  bindCheck(els.drawLines, "drawLines");

  el.querySelector("#btn-reset").addEventListener("click", () => {
    state.ratio = (Math.sqrt(5) - 1) / 2;
    state.rSeeds = 3.4;
    state.rSeedsFactor = 0.45;
    state.r0factor = 0.05;
    state.hue = 40;
    state.fermat = true;
    state.markPrime = false;
    state.markFibo = false;
    state.drawLines = false;
    syncInputs();
  }, { signal });

  if (isTiled) {
    const togglePrime = flash => { state.markPrime = !state.markPrime; syncInputs(); flash("primes: " + (state.markPrime ? "on" : "off"), "magenta"); };
    const toggleFibo = flash => { state.markFibo = !state.markFibo; syncInputs(); flash("fibonacci: " + (state.markFibo ? "on" : "off"), "cyan"); };
    const toggleLines = flash => { state.drawLines = !state.drawLines; syncInputs(); flash("lines: " + (state.drawLines ? "on" : "off"), "green"); };
    const resetGolden = flash => { el.querySelector("#btn-reset").click(); flash("golden ratio 1/φ", "orange"); };

    mountTopicDesk(ctx, {
      slug: "sunflower",
      tagline: SUN_TAGLINE,
      fkeys: SUN_FKEYS,
      help: SUN_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "phyllotaxis.js  ..",
      onAction(act, { flash }) {
        if (act === "prime") togglePrime(flash);
        else if (act === "fibo") toggleFibo(flash);
        else if (act === "golden") resetGolden(flash);
      },
      commands: {
        prime(_a, { flash }) { togglePrime(flash); },
        fibo(_a, { flash }) { toggleFibo(flash); },
        lines(_a, { flash }) { toggleLines(flash); },
        golden(_a, { flash }) { resetGolden(flash); },
        reset(_a, { flash }) { resetGolden(flash); },
      },
    });
  }

  resize();
  rafId = requestAnimationFrame(draw);
}
