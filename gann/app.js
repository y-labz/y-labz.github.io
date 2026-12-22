// Gann's Square of Nine: SPA topic module. Two views on one canvas: the number
// square with levels around a chosen price, and a random stock walking between
// those levels. All prices are simulated.
//-----------------------------------------------------
import { ANGLES, LEVELS, START, angleOf, angleTest, cellOf, level, numberAt, randomStock } from "./square.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const SIDE = 15;               // cells per side of the drawn square
const MAX_PRICE = SIDE * SIDE; // 225, its last number
const START_PRICE = 100;
const BATCH = 100;             // stocks per click on "+100 stocks"

const GANN_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Stock", "stock"],
  ["F4", "CRT", "crt"],
  ["F7", "View", "view"],
  ["F8", "Reset", "reset"],
  ["F10", "Home", "home"],
];

const GANN_TAGLINE = "pick a number, read its levels, then test the angles on random prices";

const GANN_HELP = [
  [["USAGE", "green"]],
  [["  click a number  ", "yellow"], ["use it as the start price", "fg"]],
  [["  levels / random ", "yellow"], ["switch between the two views", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Stock       ", "cyan"], ["simulate a new random stock", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  View        ", "cyan"], ["cycle levels / random / notes", "fg"]],
  [["  F8  Reset       ", "cyan"], [`start price ${START_PRICE}, clear the tally`, "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  price <n>       ", "cyan"], [`start price, 1 to ${MAX_PRICE}`, "fg"]],
  [["  cents           ", "cyan"], ["quote the price in cents / dollars", "fg"]],
  [["  stock  batch    ", "cyan"], [`simulate one stock / ${BATCH} stocks`, "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const LEVELS_HTML = `
  <label class="slider-row">
    <span>Start price <b id="val-price"></b></span>
    <input type="range" id="in-price" min="1" max="${MAX_PRICE}" step="1" />
  </label>
  <table class="gann-table">
    <thead><tr><th>angle</th><th class="up">level up</th><th class="down">level down</th></tr></thead>
    <tbody id="level-rows"></tbody>
  </table>
  <div class="gann-row"><button type="button" class="tui-btn" id="btn-unit">quote in cents</button></div>
  <p class="dim" id="unit-note"></p>
`;

const RANDOM_HTML = `
  <p>Ten years of coin-flip prices. How often did they bounce at each angle, compared with chance?</p>
  <table class="gann-table">
    <thead><tr><th>angle</th><th>years 1–5</th><th>years 6–10</th></tr></thead>
    <tbody id="test-rows"></tbody>
  </table>
  <div class="gann-row">
    <button type="button" class="tui-btn primary" id="btn-stock">new stock</button>
    <button type="button" class="tui-btn" id="btn-batch">+${BATCH} stocks</button>
  </div>
  <p id="tally"></p>
`;

const NOTES_HTML = `
  <p>
    The <b>Square of Nine</b> is a number spiral named after the trader
    W. D. Gann. Fans of it read support and resistance levels off its angles.
  </p>
  <h3>it is all square roots</h3>
  <p>
    One full turn outward adds 2 to the square root. So a level is
    <i>(√price ± angle / 180)²</i>, and 360° above 100 is 12² = 144.
    The square only holds whole numbers, so it marks the nearest cell.
  </p>
  <h3>dollars or cents?</h3>
  <p>
    Quote the same stock in cents and every level moves. A real force in
    the market should not care which unit you write the price in.
  </p>
  <h3>the lucky angle</h3>
  <p>
    The random view has no pattern to find, yet one of eight angles always
    looks best. Pick it from years 1–5 (at least 5 visits), check it in years 6–10, and on
    average nothing is left. Test any trading idea on data it has not seen.
  </p>
  <h3>small print</h3>
  <p>
    Every price here is simulated: 1.5% daily moves, no trend, gaps or fees.
    This page does not test Gann on real markets, and it is not financial
    advice.
  </p>
`;

const signed = v => {
  if (v === null) return "–";
  const n = Math.round(v);
  return n === 0 ? "0" : (n < 0 ? "−" : "+") + Math.abs(n);
};
const money = v => (v === null ? "–" : v.toFixed(2));

export function mount(ctx) {
  const { el, retro, signal, onCleanup, onTheme, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);
  const canvasHtml = `<canvas id="gann-canvas" role="img"></canvas>`;

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled gann-tiled">
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box" id="gann-title"></span>
              <span class="hint-box" id="gann-hint"></span>
            </div>
            <div class="tui-stage">${canvasHtml}</div>
            <p class="tui-meta" id="gann-status" aria-live="polite"></p>
          </section>
          <section class="tui-panel">
            <div class="tui-panel-head">
              <span class="title-box">gann</span>
              <span class="tabs">
                <button type="button" class="tab" data-view="levels">Levels</button>
                <button type="button" class="tab" data-view="random">Random</button>
                <button type="button" class="tab" data-view="notes">Notes</button>
              </span>
            </div>
            <div class="gann-pane tui-scroll" data-pane="levels">${LEVELS_HTML}</div>
            <div class="gann-pane tui-scroll" data-pane="random" hidden>${RANDOM_HTML}</div>
            <div class="gann-pane gann-notes tui-scroll" data-pane="notes" hidden>${NOTES_HTML}</div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1>Gann's Square of Nine</h1>
        <p class="tagline">tap a number, read its levels, then test the angles on random prices</p>
      </header>
      <main>
        <section class="panel">
          <h2 class="tui-heading"><span class="title-box" id="gann-title"></span><span class="hint-box" id="gann-hint"></span></h2>
          <div class="gann-row gann-views">
            <button type="button" class="tui-btn" data-view="levels">Levels</button>
            <button type="button" class="tui-btn" data-view="random">Random</button>
          </div>
          <div class="stage">${canvasHtml}</div>
          <p class="status" id="gann-status" aria-live="polite"></p>
          <div class="gann-pane" data-pane="levels">${LEVELS_HTML}</div>
          <div class="gann-pane" data-pane="random" hidden>${RANDOM_HTML}</div>
        </section>
        <section class="panel gann-notes">
          <h2 class="tui-heading"><span class="title-box">how it works</span></h2>
          ${NOTES_HTML}
        </section>
      </main>
      <footer><a href="/">← y-labz</a></footer>
    `;
  }

  const $ = id => el.querySelector("#" + id);
  const canvas = $("gann-canvas");
  const g = canvas.getContext("2d");
  const priceInput = $("in-price");

  let view = "levels";    // open pane
  let picture = "levels"; // what the canvas shows; notes keep the last one
  let price = START_PRICE;
  let cents = false;
  let stock = null;       // { moves, rows, best }
  let tally = { n: 0, first: 0, later: 0 };
  let size = 300;
  let dpr = 1;
  let rafId = 0;
  let batchTimer = 0;
  let colors = {};

  function syncColors() {
    colors = Object.fromEntries(["bg", "hi", "fg", "dim", "cold", "hot", "sel", "selfg"]
      .map(k => [k, retro.color(k)]));
    scheduleDraw();
  }

  // ---------- drawing ----------

  // Cells to mark: number -> { deg, value }. The start price itself is not in it.
  function marks() {
    const out = new Map();
    for (const a of ANGLES) {
      for (const deg of [a, -a]) {
        const value = level(price, deg);
        const n = value === null ? 0 : Math.round(value);
        if (n >= 1 && n <= MAX_PRICE && n !== price && !out.has(n)) out.set(n, { deg, value });
      }
    }
    return out;
  }

  const degColor = deg => (deg > 0 ? colors.cold : colors.hot);

  function drawSquare() {
    const cell = size / SIDE;
    const half = (SIDE - 1) / 2;
    const at = n => {
      const [x, y] = cellOf(n);
      return [(x + half) * cell, (y + half) * cell];
    };

    // One full turn each way, as a faint band along the spiral
    g.lineWidth = cell * 0.7;
    g.lineJoin = "round";
    for (const dir of [1, -1]) {
      const turn = level(price, dir * 360);
      const end = dir > 0
        ? Math.min(MAX_PRICE, Math.round(turn))
        : Math.max(1, turn === null ? 1 : Math.round(turn));
      g.strokeStyle = retro.mix(colors.bg, degColor(dir), 0.18);
      g.beginPath();
      for (let n = price; dir > 0 ? n <= end : n >= end; n += dir) {
        const [x, y] = at(n);
        g.lineTo(x + cell / 2, y + cell / 2);
      }
      g.stroke();
    }

    const marked = marks();
    g.font = `${Math.max(9, Math.round(cell * 0.5))}px "font0", monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let n = 1; n <= MAX_PRICE; n++) {
      const [x, y] = at(n);
      const m = marked.get(n);
      let ink = retro.mix(colors.dim, colors.fg, 0.35);
      if (n === price) {
        g.fillStyle = colors.fg;
        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        ink = colors.bg;
      } else if (m && m.deg % 90 === 0) {
        g.fillStyle = degColor(m.deg);
        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        ink = colors.bg;
      } else if (m) {
        ink = degColor(m.deg);
        g.fillStyle = colors.bg;
        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        g.strokeStyle = ink;
        g.lineWidth = 1;
        g.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
      }
      g.fillStyle = ink;
      g.fillText(String(n), x + cell / 2, y + cell / 2 + 0.5);
    }
  }

  function drawStock() {
    const mid = size / 2;
    const room = mid - Math.max(26, size * 0.075);
    const visits = new Map();
    const edges = new Map();
    for (const m of stock.moves) {
      visits.set(m.k, (visits.get(m.k) || 0) + 1);
      if (!visits.has(m.to)) visits.set(m.to, 0);
      const e = Math.min(m.k, m.to);
      edges.set(e, (edges.get(e) || 0) + 1);
    }
    const far = Math.sqrt(LEVELS[Math.max(START, ...visits.keys())]);
    const spot = (deg, r) => {
      const a = (deg * Math.PI) / 180;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = r / Math.max(Math.abs(c), Math.abs(s)); // square, not round
      return [mid + k * c, mid - k * s];
    };
    const node = k => spot(angleOf(k), (Math.sqrt(LEVELS[k]) / far) * room);
    const best = stock.best ? stock.best.deg : -1;

    g.font = `${Math.max(12, Math.round(size * 0.036))}px "font0", monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let deg = 0; deg < 360; deg += 45) {
      const on = deg === best;
      const [x, y] = spot(deg, room);
      const [tx, ty] = spot(deg, room + Math.max(13, size * 0.037));
      g.strokeStyle = on ? colors.hot : retro.mix(colors.bg, colors.dim, 0.6);
      g.lineWidth = on ? 2 : 1;
      g.beginPath();
      g.moveTo(mid, mid);
      g.lineTo(x, y);
      g.stroke();
      g.fillStyle = on ? colors.hot : retro.mix(colors.dim, colors.fg, 0.4);
      g.fillText(deg + "°", tx, ty);
    }

    const most = Math.max(1, ...edges.values());
    g.lineCap = "round";
    g.strokeStyle = retro.mix(colors.bg, colors.cold, 0.75);
    for (const [k, count] of edges) {
      g.lineWidth = 1 + (6 * count) / most;
      g.beginPath();
      g.moveTo(...node(k));
      g.lineTo(...node(k + 1));
      g.stroke();
    }
    g.lineCap = "butt";
    for (const k of visits.keys()) {
      const [x, y] = node(k);
      const s = k === START ? 6 : 3.5;
      g.fillStyle = k === START ? colors.fg : colors.bg;
      g.strokeStyle = k === START ? colors.fg : colors.cold;
      g.lineWidth = 1.5;
      g.fillRect(x - s, y - s, 2 * s, 2 * s);
      g.strokeRect(x - s, y - s, 2 * s, 2 * s);
    }
  }

  function draw() {
    rafId = 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = colors.bg;
    g.fillRect(0, 0, size, size);
    if (picture === "levels") drawSquare();
    else drawStock();
  }

  function scheduleDraw() {
    if (!rafId && !signal.aborted) rafId = requestAnimationFrame(draw);
  }

  function resize() {
    const box = canvas.parentElement;
    size = Math.max(200, Math.floor(isTiled ? Math.min(box.clientWidth, box.clientHeight) : box.clientWidth));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = canvas.style.height = size + "px";
    canvas.width = canvas.height = Math.round(size * dpr);
    scheduleDraw();
  }

  // ---------- levels view ----------

  function describe(n) {
    if (n === price) return `${n}: start price`;
    const m = marks().get(n);
    if (!m) return `${n}: click to start here`;
    return `${n}: ${Math.abs(m.deg)}° ${m.deg > 0 ? "up" : "down"} from ${price} (exactly ${money(m.value)})`;
  }

  function showStatus(text) {
    $("gann-status").textContent = text;
  }

  function idleStatus() {
    if (picture === "levels") {
      showStatus(`start ${price} · filled: 90° steps · outlined: 45°`);
    } else {
      showStatus("squares are levels · thicker line = more trips");
    }
  }

  function renderLevels() {
    const unit = cents ? 100 : 1;
    $("val-price").textContent = cents ? `${price * 100}¢` : `$${price}`;
    priceInput.value = String(price);
    $("level-rows").innerHTML = ANGLES.map(a => `
      <tr><td>${a}°</td><td class="up">${money(level(price, a, unit))}</td><td class="down">${money(level(price, -a, unit))}</td></tr>
    `).join("");
    const btn = $("btn-unit");
    btn.textContent = cents ? "quote in dollars" : "quote in cents";
    $("unit-note").textContent = cents
      ? `Same stock, worked out in cents and shown in dollars: every level moved. The square on the ${isTiled ? "left" : "screen"} still uses dollars.`
      : "Levels in dollars. What happens if you quote the same stock in cents?";
  }

  function setPrice(n) {
    price = Math.max(1, Math.min(MAX_PRICE, Math.round(n)));
    renderLevels();
    idleStatus();
    scheduleDraw();
  }

  function toggleCents() {
    cents = !cents;
    renderLevels();
  }

  // ---------- random view ----------

  function simulate() {
    const moves = randomStock((Math.random() * 2 ** 32) >>> 0);
    stock = { moves, ...angleTest(moves) };
    if (stock.best && stock.best.later !== null) {
      tally.n++;
      tally.first += stock.best.first;
      tally.later += stock.best.later;
    }
  }

  function renderStock() {
    if (!stock) return;
    const best = stock.best ? stock.best.deg : -1;
    $("test-rows").innerHTML = stock.rows.map(r => `
      <tr class="${r.deg === best ? "best" : ""}"><td>${r.deg}°${r.deg === best ? " best" : ""}</td><td>${signed(r.first)}</td><td>${signed(r.later)}</td></tr>
    `).join("");
    $("tally").innerHTML = tally.n
      ? `After ${tally.n} stock${tally.n > 1 ? "s" : ""}, the best angle averages <b>${signed(tally.first / tally.n)}</b> points above chance in years 1–5, then <b>${signed(tally.later / tally.n)}</b> in years 6–10.`
      : "";
    if (picture === "random") scheduleDraw();
  }

  function stopBatch() {
    clearTimeout(batchTimer);
    batchTimer = 0;
    $("btn-batch").disabled = false;
  }

  function newStock() {
    simulate();
    renderStock();
  }

  // A few stocks per timer tick, so the page keeps responding
  function runBatch() {
    if (batchTimer) return;
    $("btn-batch").disabled = true;
    let left = BATCH;
    const tick = () => {
      for (let i = 0; i < 4 && left > 0; i++, left--) simulate();
      renderStock();
      if (left > 0) batchTimer = setTimeout(tick, 0);
      else stopBatch();
    };
    batchTimer = setTimeout(tick, 0);
  }

  // ---------- views and input ----------

  function setView(name) {
    view = name;
    if (name !== "notes") picture = name;
    if (picture === "random" && !stock) newStock();
    for (const pane of el.querySelectorAll("[data-pane]")) pane.hidden = pane.dataset.pane !== view;
    for (const btn of el.querySelectorAll("[data-view]")) {
      const on = btn.dataset.view === view;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    $("gann-title").textContent = picture === "levels" ? "square of nine" : "random stock";
    $("gann-hint").textContent = picture === "levels" ? "(√p ± angle/180)²" : "start: 100";
    canvas.style.cursor = picture === "levels" ? "pointer" : "default";
    canvas.setAttribute("aria-label", picture === "levels"
      ? "Square of Nine number spiral with levels marked around the start price"
      : "Moves of a random stock between levels on the spiral");
    idleStatus();
    scheduleDraw();
  }

  function cycleView() {
    const names = isTiled ? ["levels", "random", "notes"] : ["levels", "random"];
    setView(names[(names.indexOf(view) + 1) % names.length]);
  }

  function reset() {
    stopBatch();
    tally = { n: 0, first: 0, later: 0 };
    stock = null;
    cents = false;
    setPrice(START_PRICE);
    if (picture === "random") newStock();
  }

  function numberUnder(e) {
    const r = canvas.getBoundingClientRect();
    const half = (SIDE - 1) / 2;
    const x = Math.floor(((e.clientX - r.left) / r.width) * SIDE) - half;
    const y = Math.floor(((e.clientY - r.top) / r.height) * SIDE) - half;
    return Math.max(Math.abs(x), Math.abs(y)) > half ? null : numberAt(x, y);
  }

  canvas.addEventListener("click", e => {
    const n = picture === "levels" ? numberUnder(e) : null;
    if (n !== null) setPrice(n);
  }, { signal });
  canvas.addEventListener("pointermove", e => {
    if (picture !== "levels" || e.pointerType !== "mouse") return;
    const n = numberUnder(e);
    if (n !== null) showStatus(describe(n));
  }, { signal });
  canvas.addEventListener("pointerleave", idleStatus, { signal });
  priceInput.addEventListener("input", () => setPrice(Number(priceInput.value)), { signal });

  // Drop focus after a mouse click so typing goes back to the desktop prompt
  const onClick = (node, fn) => node.addEventListener("click", e => {
    if (e.detail) node.blur();
    fn();
  }, { signal });
  onClick($("btn-unit"), toggleCents);
  onClick($("btn-stock"), newStock);
  onClick($("btn-batch"), runBatch);
  for (const btn of el.querySelectorAll("[data-view]")) onClick(btn, () => setView(btn.dataset.view));

  onTheme(syncColors);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement);
  onCleanup(() => {
    ro.disconnect();
    clearTimeout(batchTimer);
    if (rafId) cancelAnimationFrame(rafId);
  });

  if (isTiled) {
    const stockCmd = flash => {
      setView("random");
      newStock();
      flash("new random stock", "green");
    };
    mountTopicDesk(ctx, {
      slug: "gann",
      tagline: GANN_TAGLINE,
      fkeys: GANN_FKEYS,
      help: GANN_HELP,
      promptEl: $("topic-prompt"),
      lsFiles: "square.js  bench.mjs  ..",
      onAction(act, { flash }) {
        if (act === "stock") stockCmd(flash);
        else if (act === "view") { cycleView(); flash("view: " + view, "cyan"); }
        else if (act === "reset") { reset(); flash("reset", "cyan"); }
      },
      commands: {
        price(args, { flash }) {
          const n = Number(args[0]);
          if (!args[0] || !Number.isInteger(n) || n < 1 || n > MAX_PRICE) {
            flash(`price: use a whole number from 1 to ${MAX_PRICE}`, "red");
            return;
          }
          setView("levels");
          setPrice(n);
          flash("start price: " + n, "green");
        },
        cents(_a, { flash }) {
          setView("levels");
          toggleCents();
          flash("quoted in " + (cents ? "cents" : "dollars"), "green");
        },
        stock(_a, { flash }) { stockCmd(flash); },
        batch(_a, { flash }) {
          setView("random");
          runBatch();
          flash(`simulating ${BATCH} stocks ...`, "green");
        },
        reset(_a, { flash }) { reset(); flash("reset", "cyan"); },
      },
    });
  }

  syncColors();
  renderLevels();
  setView("levels");
  resize();
}
