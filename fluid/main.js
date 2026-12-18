// Draw in a Fluid: page logic.
// Two lattice Boltzmann sandboxes (lbm.js). Strokes you draw become solid
// obstacles; after a while each one shatters into debris particles that
// the flow carries away.
//-----------------------------------------------------

// drawing colours: these are the defaults, usePalette() below replaces them
// with the palette of the visit (js/retro.js)
const C = {
  bg: "#1F2335", line: "#3B4261", fg: "#C0CAF5", dim: "#737AA2",
  green: "#9ECE6A", yellow: "#E0AF68", cyan: "#2AC3DE", orange: "#FF9E64",
};
const fmt = n => Math.round(n).toLocaleString("en-US");
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// colour ramps, as 256-entry RGB lookup tables
function ramp(stops) {
  const lut = new Uint8Array(256 * 3);
  const cs = stops.map(([t, h]) => [t, hex(h)]);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let j = 0;
    while (j < cs.length - 2 && t > cs[j + 1][0]) j++;
    const [ta, ca] = cs[j], [tb, cb] = cs[j + 1];
    const s = Math.min(1, Math.max(0, (t - ta) / (tb - ta)));
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.round(ca[c] + (cb[c] - ca[c]) * s);
  }
  return lut;
}
// mix two hex colours: t = 0 gives a, t = 1 gives b
const mix = (a, b, t) => {
  const ca = hex(a), cb = hex(b);
  return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

// cold / clockwise = cyan, calm = background, hot / counter-clockwise = orange
let DIVERGE, GREEN, YELLOW, WALLC;
function usePalette() {
  if (typeof retro !== "undefined") {
    C.bg = retro.color("bg"); C.line = retro.color("dim"); C.fg = retro.color("fg");
    C.green = retro.color("green"); C.yellow = retro.color("yellow");
    C.cyan = retro.color("cold"); C.orange = retro.color("hot");
  }
  DIVERGE = ramp([[0, mix(C.cyan, "#FFFFFF", 0.6)], [0.15, C.cyan], [0.38, mix(C.cyan, C.bg, 0.72)], [0.5, C.bg],
    [0.62, mix(C.orange, C.bg, 0.72)], [0.85, C.orange], [1, mix(C.orange, "#FFFFFF", 0.6)]]);
  GREEN = hex(C.green); YELLOW = hex(C.yellow); WALLC = hex(C.line);
}
usePalette();
if (typeof retro !== "undefined") retro.onTheme(usePalette);

const TIMERS = [3, 6, 12, Infinity];
const MAX_PARTICLES = 7000;

//-----------------------------------------------------
class Sandbox {
  constructor(opts) {
    Object.assign(this, opts);
    this.sim = new LBM(opts.lbm);
    const { nx, ny } = this.sim;
    this.img = new ImageData(nx, ny);
    this.off = document.createElement("canvas");
    this.off.width = nx; this.off.height = ny;
    this.octx = this.off.getContext("2d");
    this.ctx = this.canvas.getContext("2d");
    this.canvas.style.aspectRatio = `${nx} / ${ny}`;
    this.objects = new Map();   // id -> { cells, age, drawing }
    this.nextId = 1;
    this.particles = [];
    this.timer = 3;
    this.clock = 0;
    this.msPerStep = 1;
    this.stepsPerSec = 0;
    this.visible = true;
    this.v = [0, 0];
    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(es => { this.visible = es[0].isIntersecting; })
      .observe(this.canvas);
    this.bindPointer();
    if (this.init) this.init(this);
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
  }

  // screen -> lattice coordinates (lattice y points up)
  toLattice(ev) {
    const r = this.canvas.getBoundingClientRect();
    const { nx, ny } = this.sim;
    return [(ev.clientX - r.left) / r.width * nx - 0.5,
            (1 - (ev.clientY - r.top) / r.height) * ny - 0.5];
  }

  bindPointer() {
    const cv = this.canvas;
    let cur = null, last = null;
    cv.addEventListener("pointerdown", ev => {
      ev.preventDefault();
      cv.setPointerCapture(ev.pointerId);
      this.hint?.classList.add("gone");
      cur = { id: this.nextId++, cells: [], age: 0, drawing: true };
      this.objects.set(cur.id, cur);
      last = this.toLattice(ev);
      this.stamp(cur, last[0], last[1]);
    });
    cv.addEventListener("pointermove", ev => {
      if (!cur) return;
      const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
      for (const e of evs.length ? evs : [ev]) {
        const p = this.toLattice(e);
        const d = Math.hypot(p[0] - last[0], p[1] - last[1]);
        const n = Math.max(1, Math.ceil(d / 0.8));
        for (let i = 1; i <= n; i++)
          this.stamp(cur, last[0] + (p[0] - last[0]) * i / n, last[1] + (p[1] - last[1]) * i / n);
        last = p;
      }
    });
    const end = () => {
      if (!cur) return;
      cur.drawing = false;
      if (!cur.cells.length) this.objects.delete(cur.id);
      cur = null;
    };
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);
  }

  // paint a disc of obstacle cells
  stamp(obj, cx, cy) {
    const sim = this.sim, { nx, ny } = sim, r = this.brush;
    for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
      if (y < 1 || y > ny - 2) continue;
      for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        let xx = x;
        if (sim.kind === "rb") xx = ((x % nx) + nx) % nx;
        else if (x < 3 || x > nx - 4) continue;
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        const k = y * nx + xx;
        if (sim.block(k, obj.id)) obj.cells.push(k);
      }
    }
  }

  // add a permanent round obstacle (used for the starting cylinder)
  addDisc(cx, cy, r) {
    const obj = { id: this.nextId++, cells: [], age: 0, drawing: false, permanent: true };
    const save = this.brush; this.brush = r;
    this.stamp(obj, cx, cy);
    this.brush = save;
    this.objects.set(obj.id, obj);
  }

  // obstacle -> fluid + debris
  shatter(obj) {
    const sim = this.sim, nx = sim.nx;
    for (const k of obj.cells) {
      if (sim.owner[k] !== obj.id) continue;
      sim.release(k);
      const x = k % nx, y = (k / nx) | 0;
      for (let i = 0; i < 2; i++)
        this.particles.push({ x: x + Math.random() - 0.5, y: y + Math.random() - 0.5, age: 0 });
    }
    this.objects.delete(obj.id);
    if (this.particles.length > MAX_PARTICLES)
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
  }

  shatterAll() { for (const o of [...this.objects.values()]) this.shatter(o); }

  reset() {
    this.sim.reset();
    this.objects.clear();
    this.particles.length = 0;
    this.clock = 0;
    if (this.init) this.init(this);
  }

  update(dt, budgetMs) {
    const sim = this.sim;
    // as many steps as fit in the time budget
    const n = Math.max(1, Math.min(12, Math.floor(budgetMs / this.msPerStep)));
    const t0 = performance.now();
    for (let i = 0; i < n; i++) sim.step();
    const ms = (performance.now() - t0) / n;
    this.msPerStep = this.msPerStep * 0.9 + ms * 0.1;
    this.stepsPerSec = this.stepsPerSec * 0.95 + (n / Math.max(dt, 1e-3)) * 0.05;
    if (!sim.healthy()) { this.reset(); return; }

    this.clock += dt;
    for (const o of [...this.objects.values()]) {
      if (o.drawing || o.permanent) continue;
      o.age += dt;
      if (o.age >= this.timer) this.shatter(o);
    }
    this.advect(n, dt);
  }

  // debris rides the flow (midpoint rule over the n steps just taken)
  advect(n, dt) {
    const sim = this.sim, { nx, ny, solid } = sim, v = this.v;
    const rb = sim.kind === "rb";
    const keep = [];
    for (const p of this.particles) {
      p.age += dt;
      sim.velocityAt(p.x, p.y, v);
      const mx = p.x + v[0] * n * 0.5, my = p.y + v[1] * n * 0.5;
      sim.velocityAt(mx, my, v);
      let x = p.x + v[0] * n, y = p.y + v[1] * n;
      if (y < 0.6) y = 0.6; if (y > ny - 1.6) y = ny - 1.6;
      if (rb) x = (x + nx) % nx;
      const k = Math.round(y) * nx + Math.round(rb ? x % nx : Math.min(nx - 1, Math.max(0, x)));
      if (solid[k] !== 3) { p.x = x; p.y = y; }
      if (!rb && p.x > nx - 1.5) continue;     // washed out of the channel
      if (rb && p.age > 90) continue;           // slowly fades in the box
      keep.push(p);
    }
    this.particles = keep;
  }

  render() {
    const sim = this.sim, { nx, ny, solid, owner, T } = sim;
    const d = this.img.data;
    const mode = this.view;
    const scale = this.vortScale;
    for (let y = 0; y < ny; y++) {
      const row = (ny - 1 - y) * nx;    // flip: lattice y is up
      for (let x = 0; x < nx; x++) {
        const k = y * nx + x, o = (row + x) * 4;
        const s = solid[k];
        let c, idx = 0;
        if (s === 3) {
          const obj = this.objects.get(owner[k]);
          let col = GREEN;
          if (obj && !obj.permanent && !obj.drawing && this.timer !== Infinity) {
            const left = this.timer - obj.age;
            if (left < 1.5 && ((left * 8) | 0) % 2 === 0) col = YELLOW;
          }
          d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
          continue;
        }
        if (mode === "temperature") idx = T[k] * 255;
        else if (s) { d[o] = WALLC[0]; d[o + 1] = WALLC[1]; d[o + 2] = WALLC[2]; d[o + 3] = 255; continue; }
        else {
          // the inlet and outlet columns show the spin of the fluid next to
          // them; next to the frictionless floor/lid only du_y/dx counts
          const kc = y * nx + (x < 1 ? 1 : x > nx - 3 ? nx - 3 : x);
          const w = (y < 2 || y > ny - 3) ? (sim.uy[kc + 1] - sim.uy[kc - 1]) * 0.5 : sim.curl(kc);
          idx = (0.5 + w * scale) * 255;   // clockwise (w < 0) = cyan side
        }
        idx = idx < 0 ? 0 : idx > 255 ? 255 : idx | 0;
        c = idx * 3;
        d[o] = DIVERGE[c]; d[o + 1] = DIVERGE[c + 1]; d[o + 2] = DIVERGE[c + 2]; d[o + 3] = 255;
      }
    }
    this.octx.putImageData(this.img, 0, 0);
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.off, 0, 0, W, H);

    // debris
    const sx = W / nx, sy = H / ny;
    const sz = Math.max(1.5, sx * 0.55);
    ctx.fillStyle = C.green;
    for (const p of this.particles) {
      const a = sim.kind === "rb" ? Math.min(1, (90 - p.age) / 20) : 1;
      ctx.globalAlpha = a;
      ctx.fillRect((p.x + 0.5) * sx - sz / 2, (ny - 0.5 - p.y) * sy - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }
}

//-----------------------------------------------------
// the two sandboxes
const RE_D = 16, RE_U = 0.1;
const channel = new Sandbox({
  canvas: document.getElementById("channel"),
  hint: document.getElementById("hint-channel"),
  lbm: { kind: "channel", nx: 240, ny: 96, nu: RE_U * RE_D / 300, U0: RE_U },
  brush: 2.2,
  view: "vorticity",
  vortScale: 22,
  init: sb => sb.addDisc(48, 48.6, RE_D / 2),
});

const RB_H = 78, RB_GB = 1.2e-4, PR = 0.71;
// Rayleigh numbers of the Ra button, the first one is the start. 1e7 is left
// out: there a steady wind builds up along the frictionless floor, faster
// than the heat solver can carry heat, and the picture breaks into noise.
const RAS = [1e6, 1e5, 1e4];
function setRa(sb, Ra) {
  sb.Ra = Ra;
  sb.sim.nu = Math.sqrt(RB_GB * RB_H ** 3 * PR / Ra);
  sb.sim.kappa = sb.sim.nu / PR;
}
const convection = new Sandbox({
  canvas: document.getElementById("convection"),
  hint: document.getElementById("hint-convection"),
  lbm: { kind: "rb", nx: 160, ny: 80, nu: 0.02, kappa: 0.02 / PR, gbeta: RB_GB },
  brush: 2.2,
  view: "temperature",
});
setRa(convection, RAS[0]);

//-----------------------------------------------------
// buttons
function wire(sb, prefix) {
  const $ = id => document.getElementById(prefix + id);
  $("-shatter").onclick = () => sb.shatterAll();
  $("-reset").onclick = () => sb.reset();
  const tb = $("-timer");
  const showTimer = () => { tb.textContent = "melt " + (sb.timer === Infinity ? "never" : sb.timer + "s"); };
  tb.onclick = () => { sb.timer = TIMERS[(TIMERS.indexOf(sb.timer) + 1) % TIMERS.length]; showTimer(); };
  showTimer();
}
wire(channel, "ch");
wire(convection, "rb");

const RES = [100, 200, 300];
const reBtn = document.getElementById("ch-re");
reBtn.onclick = () => {
  const Re = RES[(RES.indexOf(Math.round(RE_U * RE_D / channel.sim.nu)) + 1) % RES.length];
  channel.sim.nu = RE_U * RE_D / Re;
  reBtn.textContent = "Re " + Re;
};
const raBtn = document.getElementById("rb-ra");
raBtn.onclick = () => {
  setRa(convection, RAS[(RAS.indexOf(convection.Ra) + 1) % RAS.length]);
  raBtn.textContent = "Ra " + convection.Ra.toExponential(0).replace("e+", "e");
};

//-----------------------------------------------------
// story text: English / Chinese tabs (English unless the visitor chose Chinese)
function showLang(lang) {
  for (const l of ["en", "zh"]) {
    const on = l === lang, tab = document.getElementById("tab-" + l);
    document.getElementById("text-" + l).hidden = !on;
    tab.classList.toggle("on", on);
    tab.setAttribute("aria-selected", on);
  }
  document.getElementById("notes-title").textContent = lang === "zh" ? "// 故事" : "// the story";
  try { localStorage.setItem("fluid-lang", lang); } catch (e) { /* private mode */ }
}
document.getElementById("tab-en").onclick = () => showLang("en");
document.getElementById("tab-zh").onclick = () => showLang("zh");
try { if (localStorage.getItem("fluid-lang") === "zh") showLang("zh"); } catch (e) { /* ignore */ }

//-----------------------------------------------------
// main loop
const stCh = document.getElementById("ch-status");
const stRb = document.getElementById("rb-status");
let last = performance.now(), statusAt = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const live = [channel, convection].filter(s => s.visible && !document.hidden);
  const budget = live.length > 1 ? 6 : 10;
  for (const sb of live) { sb.update(dt, budget); sb.render(); }
  if (now - statusAt > 400) {
    statusAt = now;
    const pump = channel.sim.pump;   // below 1 while the inlet eases off
    stCh.textContent = `Re ${Math.round(RE_U * RE_D / channel.sim.nu)} · ` +
      (pump < 0.9 ? `pump ${Math.round(pump * 100)}% · ` : "") +
      `${fmt(channel.particles.length)} debris · ${fmt(channel.stepsPerSec)} steps/s`;
    stRb.textContent = `Ra ${convection.Ra.toExponential(0).replace("e+", "e")} · Pr ${PR} · ` +
      `${fmt(convection.particles.length)} debris · ${fmt(convection.stepsPerSec)} steps/s`;
  }
  requestAnimationFrame(frame);
}

channel.render();
convection.render();
requestAnimationFrame(frame);
