// Ant Colony Simulation: SPA topic module.
// Inspired by Sebastian Lague's Ant-Simulation: dual pheromone trails
// (to-home and to-food), 3-sensor steering, obstacle avoidance, and
// interactive wall/food painting.
//-----------------------------------------------------
import { AntSim, CELL } from "./sim.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const fmt = n => Math.round(n).toLocaleString("en-US");

const ANT_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Food", "tool-food"],
  ["F4", "CRT", "crt"],
  ["F7", "Trails", "trails"],
  ["F8", "Pause", "pause"],
  ["F10", "Home", "home"],
];

const ANT_TAGLINE = "simple rules · emergent highways · draw walls or food to guide the swarm";

const ANT_HELP = [
  [["DRAWING", "green"]],
  [["  drag on arena   ", "yellow"], ["paint walls, food, or erase", "fg"]],
  [["  wall/food/erase ", "yellow"], ["switch active drawing brush", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Food        ", "cyan"], ["switch brush to food", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Trails      ", "cyan"], ["cycle all / food / home / off", "fg"]],
  [["  F8  Pause       ", "cyan"], ["pause / resume simulation", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  wall food erase ", "cyan"], ["pick drawing brush", "fg"]],
  [["  map [name]      ", "cyan"], ["open|bridges|maze|terrain|duel|tri", "fg"]],
  [["  trails  pause   ", "cyan"], ["cycle trails / pause colony", "fg"]],
  [["  ants <n> reset  ", "cyan"], ["set colony size / reset", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const TRAIL_MODES = ["all", "food", "home", "off"];
const PRESETS = ["open", "bridges", "maze", "terrain", "duel", "tri"];
const START_PRESET = "duel";
const PRESET_LABELS = {
  open: "Open Field",
  bridges: "Double Bridge",
  maze: "Baffles",
  terrain: "Terrain",
  duel: "2 Colonies",
  tri: "3 Colonies",
};
const THEME_TRAILS = {
  tokyo: { home: "cyan", food: "orange", carry: "yellow", grub: "green" },
  c64:   { home: "cyan", food: "red", carry: "yellow", grub: "green" },
  dos:   { home: "cyan", food: "magenta", carry: "yellow", grub: "green" },
  amber: { home: "red", food: "hot", carry: "orange", grub: "yellow" },
  green: { home: "cold", food: "hot", carry: "cyan", grub: "fg" },
};
// One colour per colony: a palette key, or a hex value where a one-hue
// palette has no three colours that stay apart.
const THEME_COLONY_HUES = {
  tokyo: ["cyan", "orange", "magenta"],
  c64:   ["cyan", "red", "yellow"],
  dos:   ["cyan", "magenta", "yellow"],
  amber: ["#ff4a1c", "#ffb000", "#fff2cc"],
  green: ["#d4ff4a", "#38f5d0", "#e6ffec"],
};

const NOTES_HTML = `
  <p>
    No ant knows where the food is, and none of them have a map. Each ant
    follows only a handful of local rules — yet within seconds, the swarm
    weaves glowing highways between the nest and every food cluster.
  </p>
  <h3>pheromones &amp; no-entry</h3>
  <p>
    Every ant has a two-state memory: <b>searching</b> for food or
    <b>carrying</b> it home. Searching ants leave a fading <b>home trail</b>;
    carrying ants flip around and lay a <b>food trail</b>. When a patch runs
    empty or a corridor hits a dead end, ants emit a fast-fading
    <b>no-entry</b> scent so nestmates stop wasting trips there.
  </p>
  <h3>weber steering, lanes &amp; homing</h3>
  <p>
    Three virtual antennae steer proportionally using <b>Weber's Law</b>
    contrast <i>(R − L) / (R + L + C)</i> so ants stay responsive to faint
    trails without saturating on busy highways. Outbound ants yield right to
    oncoming laden traffic, and like real desert (<i>Cataglyphis</i>) and
    garden ants (<i>Lasius niger</i>), each worker tracks a noisy internal
    homeward vector to recover when the home trail grows faint.
  </p>
  <h3>one colony, six rules</h3>
  <ul>
    <li>Small <b>food patches</b> keep appearing at random spots on the map.</li>
    <li>Every ant costs its nest a little stored food each second.</li>
    <li>Walking burns an ant's energy, the nest refills it from the store,
      and an ant that runs dry dies.</li>
    <li>Food above a small reserve turns into <b>brood</b>, faster the bigger
      the surplus, and brood hatches 25 seconds later.</li>
    <li>An ant that dies leaves a <b>crumb</b> of food where it fell.</li>
    <li>A queen keeps a handful of workers alive, so a beaten colony can
      come back.</li>
  </ul>
  <p>
    Each nest shows its <b>population</b> over its <b>stored food</b>. The
    ring pulses while the colony is growing, draining or starving, and
    ripples when brood hatches.
  </p>
  <h3>rival colonies</h3>
  <p>
    On <b>2 Colonies</b> and <b>3 Colonies</b> every ant still follows the
    same rules. The species differ only by a few numbers:
  </p>
  <table class="ant-traits">
    <tr><th></th><th>speed</th><th>carry</th><th>fight</th><th></th></tr>
    <tr><td><b>Scouts</b></td><td>1.2</td><td>1</td><td>0.75</td><td>wander wide</td></tr>
    <tr><td><b>Harvesters</b></td><td>0.85</td><td>2</td><td>1.0</td><td>read rival food trails</td></tr>
    <tr><td><b>Fighters</b></td><td>1.0</td><td>1</td><td>1.85</td><td></td></tr>
  </table>
  <ul>
    <li>Each colony lays and follows its own trails.</li>
    <li>The scent around a rival nest slows an ant down and turns it away.</li>
    <li>An ant next to rivals loses energy by their fight strength divided
      by its own, and faster on the rival's home turf.</li>
  </ul>
  <p>
    Nothing tells a colony to win or lose. Who ends up ahead changes from
    run to run, so hit <b>reset</b> and watch it play out again.
  </p>
  <h3>drawing &amp; presets</h3>
  <p>
    Drag on the arena to paint <b>walls</b>, drop <b>food</b>, or <b>erase</b>
    tunnels (painting directly over ants respawns them at their nest). Switch
    between <b>Open Field</b>, <b>Double Bridge</b>, <b>Baffles</b>, random
    <b>Terrain</b> caves, <b>2 Colonies</b>, and <b>3 Colonies</b>.
  </p>
`;

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  const tuneHtml = `
    <div class="preset-group">
      <p class="preset-label">Arena preset</p>
      <div class="preset-row">
        <button type="button" data-preset="open" class="tui-btn">Open Field</button>
        <button type="button" data-preset="bridges" class="tui-btn">Double Bridge</button>
        <button type="button" data-preset="maze" class="tui-btn">Baffles</button>
        <button type="button" data-preset="terrain" class="tui-btn">Terrain</button>
        <button type="button" data-preset="duel" class="tui-btn primary">2 Colonies</button>
        <button type="button" data-preset="tri" class="tui-btn">3 Colonies</button>
      </div>
    </div>
    <div class="sliders">
      <label class="slider-row">
        <span>Population <b id="val-count">300</b></span>
        <input type="range" id="in-count" min="0" max="1000" step="10" value="300" />
      </label>
      <label class="slider-row">
        <span>Evaporation <b id="val-evap">0.085</b></span>
        <input type="range" id="in-evap" min="0.02" max="0.25" step="0.005" value="0.085" />
      </label>
      <label class="slider-row">
        <span>Wander jitter <b id="val-wander">0.55</b></span>
        <input type="range" id="in-wander" min="0.1" max="1.4" step="0.05" value="0.55" />
      </label>
      <label class="slider-row">
        <span>Sensor angle <b id="val-angle">30°</b></span>
        <input type="range" id="in-angle" min="15" max="70" step="1" value="30" />
      </label>
      <label class="slider-row">
        <span>Speed <b id="val-speed">48</b></span>
        <input type="range" id="in-speed" min="20" max="90" step="2" value="48" />
      </label>
    </div>
  `;

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled ant-tiled">
          <section class="tui-panel ant-main-panel">
            <div class="tui-panel-head">
              <span class="title-box">ant colony</span>
              <span class="hint-box" id="ant-hint">brush: wall</span>
            </div>
            <div class="tui-stage ant-stage">
              <canvas id="ant-canvas" aria-label="Interactive ant colony pheromone simulation"></canvas>
            </div>
            <div class="tui-actions ant-actions">
              <button type="button" id="tool-wall" class="primary">wall</button>
              <button type="button" id="tool-food">food</button>
              <button type="button" id="tool-erase">erase</button>
              <button type="button" id="btn-trails" class="toggle">trails: all</button>
              <button type="button" id="btn-pause" class="toggle push-right">pause</button>
              <button type="button" id="btn-reset">reset</button>
            </div>
            <div class="tui-meta ant-meta">
              <span class="ant-legend" id="ant-legend">
                <span class="c">■ home</span>
                <span class="o">■ food</span>
                <span class="g">■ grub</span>
              </span>
              <span id="ant-status"></span>
            </div>
          </section>

          <section class="tui-panel ant-side-panel">
            <div class="tui-panel-head">
              <span class="title-box">colony</span>
              <span class="tabs" role="tablist">
                <button type="button" class="tab on" data-atab="tune">Tune</button>
                <button type="button" class="tab" data-atab="notes">Notes</button>
              </span>
            </div>
            <div class="ant-tab-pane tui-scroll" id="pane-tune">${tuneHtml}</div>
            <div class="ant-tab-pane tui-scroll ant-notes" id="pane-notes" hidden>${NOTES_HTML}</div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1>Ant Colony Simulation</h1>
        <p class="tagline">simple rules · emergent highways · drag to paint walls or food</p>
      </header>
      <main>
        <section class="panel">
          <h2 class="tui-heading"><span class="title-box">ant colony</span><span class="hint-box" id="ant-hint">brush: wall</span></h2>
          <div class="stage ant-stage">
            <canvas id="ant-canvas" aria-label="Interactive ant colony pheromone simulation"></canvas>
          </div>
          <div class="actions">
            <button type="button" id="tool-wall" class="primary">wall</button>
            <button type="button" id="tool-food">food</button>
            <button type="button" id="tool-erase">erase</button>
            <button type="button" id="btn-trails" class="toggle">trails: all</button>
            <button type="button" id="btn-pause" class="toggle">pause</button>
            <button type="button" id="btn-reset">reset</button>
          </div>
          <p class="ant-legend" id="ant-legend">
            <span class="c">■ home</span>
            <span class="o">■ food</span>
            <span class="g">■ grub</span>
          </p>
          <p class="status" id="ant-status">&nbsp;</p>
        </section>

        <section class="panel">
          <h2 class="tui-heading"><span class="title-box">controls</span></h2>
          ${tuneHtml}
        </section>

        <section class="panel ant-notes">
          <h2 class="tui-heading"><span class="title-box">how it works</span></h2>
          ${NOTES_HTML}
        </section>
      </main>
      <footer><a href="/">← y-labz</a></footer>
    `;
  }

  const $ = id => el.querySelector("#" + id);
  const canvas = $("ant-canvas");
  const ctx2d = canvas.getContext("2d");
  const stageEl = canvas.parentElement;

  const sim = new AntSim({ preset: START_PRESET });
  const off = document.createElement("canvas");
  const octx = off.getContext("2d");
  let img = null;
  function syncBuffers() {
    if (off.width !== sim.gw || off.height !== sim.gh || !img) {
      off.width = sim.gw;
      off.height = sim.gh;
      img = octx.createImageData(sim.gw, sim.gh);
    }
    const inp = $("in-count");
    const out = $("val-count");
    if (inp) {
      const cap = Math.min(1800, sim.colonies.reduce((s, c) => s + c.cap, 0));
      inp.max = String(cap);
      inp.value = String(sim.totalCount);
    }
    if (out) out.textContent = String(sim.totalCount);
    resize();
  }

  let tool = "wall";
  let trailMode = "all";
  let paused = false;
  let rafId = 0;
  let lastNow = performance.now();
  let statusAt = 0;
  let fpsSmooth = 60;

  let P = {};
  function syncLegend() {
    const leg = $("ant-legend");
    if (!leg) return;
    if (sim.colonies.length === 1) {
      leg.innerHTML = `<span class="c">■ home</span><span class="o">■ food</span><span class="g">■ grub</span>`;
    } else {
      const items = sim.colonies.map((c, idx) =>
        `<span style="color:${P.colHex[idx % P.colHex.length]}">■ ${c.short}</span>`
      );
      items.push(`<span class="g">■ grub</span>`);
      leg.innerHTML = items.join("");
    }
  }

  function usePalette() {
    const t = THEME_TRAILS[retro.theme] || THEME_TRAILS.tokyo;
    const ch = THEME_COLONY_HUES[retro.theme] || THEME_COLONY_HUES.tokyo;
    const bg = retro.color("bg");
    const home = retro.color(t.home);
    const food = retro.color(t.food);
    const grub = retro.color(t.grub);
    const wall = retro.color("dim");
    const fg = retro.color("fg");
    const carry = retro.color(t.carry);
    const hi = retro.color("hi");
    const colHex = ch.map(k => (k[0] === "#" ? k : retro.color(k)));
    el.style.setProperty("--ant-home", home);
    el.style.setProperty("--ant-food", food);
    el.style.setProperty("--ant-grub", grub);
    P = {
      bgHex: bg,
      homeHex: home,
      foodHex: food,
      grubHex: grub,
      wallHex: wall,
      antHex: fg,
      carryHex: carry,
      nestFill: hi,
      colHex,
      colRgb: colHex.map(hex),
      bg: hex(bg),
      home: hex(home),
      food: hex(food),
      grub: hex(grub),
      wall: hex(wall),
    };
    syncLegend();
  }
  usePalette();
  onTheme(usePalette);

  function setTool(next) {
    tool = next;
    for (const t of ["wall", "food", "erase"]) {
      const btn = $("tool-" + t);
      if (btn) btn.classList.toggle("primary", t === tool);
    }
    const hint = $("ant-hint");
    if (hint) hint.textContent = `brush: ${tool}`;
  }

  function setPreset(name) {
    sim.loadPreset(name);
    syncBuffers();
    syncLegend();
    el.querySelectorAll("[data-preset]").forEach(btn => {
      btn.classList.toggle("primary", btn.dataset.preset === sim.preset);
    });
  }

  function cycleTrails() {
    trailMode = TRAIL_MODES[(TRAIL_MODES.indexOf(trailMode) + 1) % TRAIL_MODES.length];
    const btn = $("btn-trails");
    if (btn) btn.textContent = `trails: ${trailMode}`;
  }

  function togglePause() {
    paused = !paused;
    const btn = $("btn-pause");
    if (btn) btn.textContent = paused ? "play" : "pause";
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const aspect = sim.worldW / sim.worldH;
    let dw, dh;
    if (isTiled && stageEl) {
      const sw = Math.max(1, stageEl.clientWidth);
      const sh = Math.max(1, stageEl.clientHeight);
      dw = sw;
      dh = sw / aspect;
      if (dh > sh) {
        dh = sh;
        dw = sh * aspect;
      }
    } else {
      dw = Math.max(1, stageEl.clientWidth);
      dh = dw / aspect;
    }
    dw = Math.max(1, Math.floor(dw));
    dh = Math.max(1, Math.floor(dh));
    canvas.style.width = dw + "px";
    canvas.style.height = dh + "px";
    canvas.width = Math.max(1, Math.round(dw * dpr));
    canvas.height = Math.max(1, Math.round(dh * dpr));
  }

  const ro = new ResizeObserver(resize);
  ro.observe(stageEl);
  onCleanup(() => ro.disconnect());

  // Pointer painting
  let drawing = false;
  let lastPt = null;
  const toWorld = ev => {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(sim.worldW, ((ev.clientX - r.left) / Math.max(1, r.width)) * sim.worldW)),
      Math.max(0, Math.min(sim.worldH, ((ev.clientY - r.top) / Math.max(1, r.height)) * sim.worldH)),
    ];
  };
  const applyBrush = (wx, wy) => {
    if (tool === "wall") sim.paintWall(wx, wy, 5.2);
    else if (tool === "food") sim.paintFood(wx, wy, 8.5, 4);
    else sim.erase(wx, wy, 9.5);
  };

  canvas.addEventListener("pointerdown", ev => {
    ev.preventDefault();
    drawing = true;
    canvas.setPointerCapture(ev.pointerId);
    const p = toWorld(ev);
    lastPt = p;
    applyBrush(p[0], p[1]);
  }, { signal });
  canvas.addEventListener("pointermove", ev => {
    if (!drawing) return;
    const p = toWorld(ev);
    const dist = Math.hypot(p[0] - lastPt[0], p[1] - lastPt[1]);
    const steps = Math.max(1, Math.ceil(dist / 2.2));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      applyBrush(lastPt[0] + (p[0] - lastPt[0]) * t, lastPt[1] + (p[1] - lastPt[1]) * t);
    }
    lastPt = p;
  }, { signal });
  const endDraw = ev => {
    drawing = false;
    lastPt = null;
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
  };
  canvas.addEventListener("pointerup", endDraw, { signal });
  canvas.addEventListener("pointercancel", endDraw, { signal });

  // Buttons & sliders
  $("tool-wall").addEventListener("click", () => setTool("wall"), { signal });
  $("tool-food").addEventListener("click", () => setTool("food"), { signal });
  $("tool-erase").addEventListener("click", () => setTool("erase"), { signal });
  $("btn-trails").addEventListener("click", cycleTrails, { signal });
  $("btn-pause").addEventListener("click", togglePause, { signal });
  $("btn-reset").addEventListener("click", () => { sim.loadPreset(sim.preset); syncBuffers(); syncLegend(); }, { signal });

  el.querySelectorAll("[data-preset]").forEach(btn => {
    btn.addEventListener("click", () => setPreset(btn.dataset.preset), { signal });
  });

  const bindRange = (id, valId, fmtFn, applyFn) => {
    const inp = $(id);
    const out = $(valId);
    if (!inp || !out) return;
    inp.addEventListener("input", () => {
      const v = parseFloat(inp.value);
      out.textContent = fmtFn(v);
      applyFn(v);
    }, { signal });
  };
  bindRange("in-count", "val-count", v => String(Math.round(v)), v => sim.setCount(v));
  bindRange("in-evap", "val-evap", v => v.toFixed(3), v => { sim.evapRate = v; });
  bindRange("in-wander", "val-wander", v => v.toFixed(2), v => { sim.wander = v; });
  bindRange("in-angle", "val-angle", v => `${Math.round(v)}°`, v => { sim.sensorAngle = (v * Math.PI) / 180; });
  bindRange("in-speed", "val-speed", v => String(Math.round(v)), v => { sim.speed = v; });

  if (isTiled) {
    el.querySelectorAll("[data-atab]").forEach(btn => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.atab;
        $("pane-tune").hidden = name !== "tune";
        $("pane-notes").hidden = name !== "notes";
        el.querySelectorAll("[data-atab]").forEach(b => b.classList.toggle("on", b.dataset.atab === name));
      }, { signal });
    });

    mountTopicDesk(ctx, {
      slug: "ant",
      tagline: ANT_TAGLINE,
      fkeys: ANT_FKEYS,
      help: ANT_HELP,
      promptEl: $("topic-prompt"),
      lsFiles: "sim.js  colony.pher  ..",
      onAction(act, { flash }) {
        if (act === "tool-food") { setTool("food"); flash("brush: food", "green"); }
        else if (act === "trails") { cycleTrails(); flash("trails: " + trailMode, "cyan"); }
        else if (act === "pause") { togglePause(); flash(paused ? "paused" : "running", "yellow"); }
      },
      commands: {
        wall(_a, { flash }) { setTool("wall"); flash("brush: wall", "cyan"); },
        food(_a, { flash }) { setTool("food"); flash("brush: food", "green"); },
        erase(_a, { flash }) { setTool("erase"); flash("brush: erase", "orange"); },
        trails(_a, { flash }) { cycleTrails(); flash("trails: " + trailMode, "cyan"); },
        pause(_a, { flash }) { togglePause(); flash(paused ? "paused" : "running", "yellow"); },
        reset(_a, { flash }) { sim.loadPreset(sim.preset); syncBuffers(); syncLegend(); flash("reset: " + PRESET_LABELS[sim.preset], "cyan"); },
        map(args, { flash }) {
          const want = (args[0] || "").toLowerCase();
          if (PRESETS.includes(want)) {
            setPreset(want);
            flash("map: " + PRESET_LABELS[want], "green");
          } else {
            const next = PRESETS[(PRESETS.indexOf(sim.preset) + 1) % PRESETS.length];
            setPreset(next);
            flash("map: " + PRESET_LABELS[next] + " (open|bridges|maze|terrain|duel|tri)", "cyan");
          }
        },
        ants(args, { flash }) {
          const n = parseInt(args[0], 10);
          if (!Number.isFinite(n)) return flash(`ants: ${sim.totalCount} (try 'ants 800')`, "cyan");
          sim.setCount(n);
          const inp = $("in-count");
          const out = $("val-count");
          if (inp) inp.value = String(sim.totalCount);
          if (out) out.textContent = String(sim.totalCount);
          flash(`colony size: ${sim.totalCount}`, "green");
        },
      },
    });
  }

  function drawNest(col, colorHex, sx, sy, isMulti) {
    const nx = col.nest.x * sx;
    const ny = col.nest.y * sy;
    const nr = col.nest.r * sx;
    const cState = sim.getColonyState(col.id);
    const t = sim.elapsed;
    let ringColor = isMulti ? colorHex : P.homeHex;
    let ringWidth = Math.max(1.5, sx * 0.7);
    let ringR = nr;

    if (cState === "growing") {
      const pulse = Math.sin(t * 4.2 + col.id) * 0.5 + 0.5;
      if (!isMulti) ringColor = P.grubHex;
      ringR = nr + pulse * sx * 0.45;
      ringWidth = Math.max(1.6, sx * (0.72 + pulse * 0.25));
    } else if (cState === "starving") {
      const pulse = Math.sin(t * 9.5 + col.id) * 0.5 + 0.5;
      if (!isMulti) ringColor = P.foodHex;
      ringWidth = Math.max(1.8, sx * (0.85 + pulse * 0.75));
      ctx2d.save();
      ctx2d.globalAlpha = 0.22 + pulse * 0.35;
      ctx2d.beginPath();
      ctx2d.arc(nx, ny, nr + sx * (0.9 + pulse * 1.1), 0, Math.PI * 2);
      ctx2d.lineWidth = Math.max(1, sx * 0.4);
      ctx2d.strokeStyle = ringColor;
      ctx2d.stroke();
      ctx2d.restore();
    } else if (cState === "draining") {
      const pulse = Math.sin(t * 4.5 + col.id) * 0.5 + 0.5;
      if (!isMulti) ringColor = P.carryHex;
      ringWidth = Math.max(1.5, sx * (0.7 + pulse * 0.35));
    } else if (cState === "extinct") {
      ringColor = P.wallHex;
      ringWidth = Math.max(1.3, sx * 0.55);
    }

    if (col.hatchPulse > 0.02) {
      ctx2d.save();
      ctx2d.globalAlpha = col.hatchPulse * 0.65;
      ctx2d.beginPath();
      ctx2d.arc(nx, ny, nr + (1 - col.hatchPulse) * nr * 0.45, 0, Math.PI * 2);
      ctx2d.lineWidth = Math.max(1, sx * 0.45);
      ctx2d.strokeStyle = isMulti ? colorHex : P.grubHex;
      ctx2d.stroke();
      ctx2d.restore();
    }

    ctx2d.beginPath();
    ctx2d.arc(nx, ny, ringR, 0, Math.PI * 2);
    ctx2d.fillStyle = P.nestFill;
    ctx2d.fill();
    ctx2d.lineWidth = ringWidth;
    ctx2d.strokeStyle = ringColor;
    ctx2d.stroke();

    // Dual readout: population (top) / food store (bottom)
    ctx2d.strokeStyle = P.wallHex;
    ctx2d.lineWidth = Math.max(1, sx * 0.25);
    ctx2d.beginPath();
    ctx2d.moveTo(nx - nr * 0.62, ny);
    ctx2d.lineTo(nx + nr * 0.62, ny);
    ctx2d.stroke();

    ctx2d.font = `${Math.max(8, Math.round(nr * 0.46))}px font0, monospace`;
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillStyle = isMulti ? colorHex : P.antHex;
    ctx2d.fillText(String(col.count), nx, ny - nr * 0.34);
    ctx2d.fillStyle = P.grubHex;
    ctx2d.fillText(String(Math.floor(col.food)), nx, ny + nr * 0.36);
  }

  function render() {
    if (!img) return;
    const d = img.data;
    const bg = P.bg;
    const gc = P.grub;
    const wc = P.wall;
    const showHome = trailMode === "all" || trailMode === "home";
    const showFood = trailMode === "all" || trailMode === "food";
    const cols = sim.colonies;
    const nCol = cols.length;
    const gn = sim.gn;

    if (nCol === 1) {
      const hc = P.home;
      const fc = P.food;
      const hField = cols[0].homePher;
      const fField = cols[0].foodPher;
      for (let k = 0; k < gn; k++) {
        const o = k * 4;
        if (sim.wall[k]) {
          d[o] = wc[0]; d[o + 1] = wc[1]; d[o + 2] = wc[2]; d[o + 3] = 255;
          continue;
        }
        let r = bg[0], g = bg[1], b = bg[2];
        const ht = showHome ? Math.pow(Math.min(1, hField[k] * 1.1), 0.92) * 0.48 : 0;
        const ft = showFood ? Math.pow(Math.min(1, fField[k] * 1.35), 0.65) * 0.90 : 0;
        if (ht > 0.01) {
          const hEff = ht * (1 - ft * 0.85);
          r += (hc[0] - r) * hEff;
          g += (hc[1] - g) * hEff;
          b += (hc[2] - b) * hEff;
        }
        if (ft > 0.01) {
          r += (fc[0] - r) * ft;
          g += (fc[1] - g) * ft;
          b += (fc[2] - b) * ft;
        }
        if (sim.food[k] > 0) {
          const f = 0.45 + 0.55 * Math.min(1, sim.food[k] / 8);
          r = r * (1 - f) + gc[0] * f;
          g = g * (1 - f) + gc[1] * f;
          b = b * (1 - f) + gc[2] * f;
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    } else {
      for (let k = 0; k < gn; k++) {
        const o = k * 4;
        if (sim.wall[k]) {
          d[o] = wc[0]; d[o + 1] = wc[1]; d[o + 2] = wc[2]; d[o + 3] = 255;
          continue;
        }
        let r = bg[0], g = bg[1], b = bg[2];
        // Pick strongest home/food colony trail to avoid muddy grey overlap
        let bestW = 0;
        let bestC = null;
        for (let c = 0; c < nCol; c++) {
          const col = cols[c];
          const ht = showHome ? Math.pow(Math.min(1, col.homePher[k] * 1.15), 0.92) * 0.34 : 0;
          const ft = showFood ? Math.pow(Math.min(1, col.foodPher[k] * 1.45), 0.65) * 0.86 : 0;
          const w = ft > ht ? ft : ht;
          if (w > bestW) {
            bestW = w;
            bestC = P.colRgb[c % P.colRgb.length];
          }
        }
        if (bestW > 0.01 && bestC) {
          r += (bestC[0] - r) * bestW;
          g += (bestC[1] - g) * bestW;
          b += (bestC[2] - b) * bestW;
        }
        if (sim.food[k] > 0) {
          const f = 0.45 + 0.55 * Math.min(1, sim.food[k] / 8);
          r = r * (1 - f) + gc[0] * f;
          g = g * (1 - f) + gc[1] * f;
          b = b * (1 - f) + gc[2] * f;
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }

    octx.putImageData(img, 0, 0);
    const W = canvas.width;
    const H = canvas.height;
    const sx = W / sim.worldW;
    const sy = H / sim.worldH;

    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = "high";
    ctx2d.drawImage(off, 0, 0, W, H);

    // Nest rings
    for (let c = 0; c < nCol; c++) {
      drawNest(cols[c], P.colHex[c % P.colHex.length], sx, sy, nCol > 1);
    }

    // Ants: line-segment bodies + food-colored crumb dot when carrying
    const len = Math.max(2.2, sx * 1.15);
    const wid = Math.max(1.1, sx * 0.52);
    ctx2d.lineWidth = wid;
    ctx2d.lineCap = "round";

    if (nCol === 1) {
      ctx2d.strokeStyle = P.antHex;
      ctx2d.beginPath();
      for (let i = 0; i < sim.totalCount; i++) {
        if (sim.astate[i] !== 0) continue;
        const px = sim.ax[i] * sx;
        const py = sim.ay[i] * sy;
        const dx = Math.cos(sim.ah[i]) * len;
        const dy = Math.sin(sim.ah[i]) * len;
        ctx2d.moveTo(px - dx * 0.5, py - dy * 0.5);
        ctx2d.lineTo(px + dx * 0.5, py + dy * 0.5);
      }
      ctx2d.stroke();

      ctx2d.strokeStyle = P.carryHex;
      ctx2d.beginPath();
      for (let i = 0; i < sim.totalCount; i++) {
        if (sim.astate[i] !== 1) continue;
        const px = sim.ax[i] * sx;
        const py = sim.ay[i] * sy;
        const dx = Math.cos(sim.ah[i]) * len * 1.1;
        const dy = Math.sin(sim.ah[i]) * len * 1.1;
        ctx2d.moveTo(px - dx * 0.5, py - dy * 0.5);
        ctx2d.lineTo(px + dx * 0.5, py + dy * 0.5);
      }
      ctx2d.stroke();
    } else {
      for (let c = 0; c < nCol; c++) {
        ctx2d.strokeStyle = P.colHex[c % P.colHex.length];
        ctx2d.beginPath();
        for (let i = 0; i < sim.totalCount; i++) {
          if (sim.acol[i] !== c) continue;
          const mult = sim.astate[i] === 1 ? 1.1 : 1.0;
          const px = sim.ax[i] * sx;
          const py = sim.ay[i] * sy;
          const dx = Math.cos(sim.ah[i]) * len * mult;
          const dy = Math.sin(sim.ah[i]) * len * mult;
          ctx2d.moveTo(px - dx * 0.5, py - dy * 0.5);
          ctx2d.lineTo(px + dx * 0.5, py + dy * 0.5);
        }
        ctx2d.stroke();
      }
    }

    // Separate food crumb dot (theme food color)
    ctx2d.fillStyle = P.grubHex;
    const gr = Math.max(1.3, sx * 0.45);
    for (let i = 0; i < sim.totalCount; i++) {
      if (sim.astate[i] !== 1) continue;
      const px = (sim.ax[i] + Math.cos(sim.ah[i]) * 1.4) * sx;
      const py = (sim.ay[i] + Math.sin(sim.ah[i]) * 1.4) * sy;
      ctx2d.fillRect(px - gr * 0.5, py - gr * 0.5, gr, gr);
    }
  }

  const statusEl = $("ant-status");
  const countInp = $("in-count");
  const countOut = $("val-count");
  function loop(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    fpsSmooth = fpsSmooth * 0.92 + (1 / dt) * 0.08;
    if (!paused) sim.step(dt);
    render();
    if (now - statusAt > 350 && statusEl) {
      statusAt = now;
      if (sim.colonies.length === 1) {
        const foodStore = Math.floor(sim.colonyFood);
        const cState = sim.getColonyState(0);
        const arrow = cState === "growing" ? " ↑" : (cState === "draining" ? " ↓" : (cState === "starving" ? " !" : ""));
        if (sim.count === 0) {
          statusEl.textContent = `extinct · ${foodStore} food · ${fmt(sim.delivered)} home`;
        } else {
          statusEl.textContent = `${sim.count} ants · ${foodStore} food${arrow} · ${fmt(sim.delivered)} home · ${Math.round(fpsSmooth)} fps`;
        }
        if (countOut) countOut.textContent = String(sim.count);
        if (countInp && document.activeElement !== countInp) {
          countInp.value = String(sim.count);
        }
      } else {
        const parts = sim.colonies.map((c, idx) => {
          const st = sim.getColonyState(idx);
          const arrow = st === "growing" ? "↑" : (st === "draining" ? "↓" : (st === "starving" ? "!" : ""));
          const lbl = sim.colonies.length < 3 ? `${c.short} ` : "";
          return `<span style="color:${P.colHex[idx % P.colHex.length]}">${lbl}${c.count}(${Math.floor(c.food)}${arrow})</span>`;
        });
        statusEl.innerHTML = parts.join(" · ") + (sim.colonies.length < 3 ? ` · ${Math.round(fpsSmooth)} fps` : "");
        if (countOut) countOut.textContent = String(sim.totalCount);
        if (countInp && document.activeElement !== countInp) {
          countInp.value = String(sim.totalCount);
        }
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  syncBuffers();
  render();
  rafId = requestAnimationFrame(loop);
  onCleanup(() => cancelAnimationFrame(rafId));
}
