// Live view of the Gann topic: asks the demo API for a finished analysis and
// draws it. Nothing is calculated here; the server sends the levels.
//-----------------------------------------------------
const API = "https://demo-api.goofing.workers.dev/v1";
const TIMEOUT = 10000;
const FRESH = 5 * 60 * 1000; // ask again after this long
const OLD = 6 * 24 * 60 * 60 * 1000; // covers long weekends

const answers = new Map(); // path -> { at, body }

export async function ask(path, signal) {
  const known = answers.get(path);
  if (known && Date.now() - known.at < FRESH) return { body: known.body, ms: 0 };
  const began = performance.now();
  const response = await fetch(API + path, {
    credentials: "omit",
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
  });
  if (!response.ok) throw new Error("the server answered " + response.status);
  const body = await response.json();
  answers.set(path, { at: Date.now(), body });
  return { body, ms: Math.max(1, Math.round(performance.now() - began)) };
}

export const priceText = (data, value) => value.toLocaleString("en-US", {
  minimumFractionDigits: data.decimals,
  maximumFractionDigits: data.decimals,
});

const degrees = d => (d < 0 ? "−" : "") + Math.abs(d) + "°";
const away = (data, level) => {
  const pct = (level.price / data.price - 1) * 100;
  return (pct < 0 ? "−" : "+") + Math.abs(pct).toFixed(2) + "%";
};

// Text goes in as textContent, so nothing the API sends can become markup.
function line(parent, ...parts) {
  const p = document.createElement("p");
  for (const [text, cls] of parts) {
    const span = document.createElement("span");
    if (cls) span.className = cls;
    span.textContent = text;
    p.append(span);
  }
  parent.append(p);
  return p;
}

const promptLine = (parent, symbol) => line(parent, ["$ ", "dim"], ["run gann " + symbol, "cmd"]);

export function printWaiting(out, symbol) {
  out.replaceChildren();
  promptLine(out, symbol);
  line(out, ["asking the server ...", "dim"]);
}

export function printError(out, symbol, error) {
  out.replaceChildren();
  promptLine(out, symbol);
  const reason = error.name === "TimeoutError" ? "no answer in time"
    : error instanceof TypeError ? "server not reachable" : error.message;
  line(out, ["error: " + reason, "down"]);
  line(out, ["Try again in a minute. The other views work without the server.", "dim"]);
}

export function printResult(out, data, ms) {
  out.replaceChildren();
  promptLine(out, data.symbol);
  line(out, [ms ? `200 OK, ${ms} ms, calculated on the server` : "200 OK, answered a moment ago", "dim"]);
  if (data.simulated) line(out, ["SIMULATED: made-up prices, not a real index", "warn"]);
  if (Date.now() - Date.parse(data.asOf) > OLD) line(out, [`OUT OF DATE: the source has sent nothing since ${data.asOf}`, "warn"]);
  const row = (key, value, note = "") => line(out, [key.padEnd(7), "key"], [value, "val"], [note && "  " + note, "dim"]);
  row("price", priceText(data, data.price), data.asOf);
  row("start", priceText(data, data.start.close), data.start.date);
  row("turned", degrees(data.turned), "around the square since the start");

  const near = data.levels
    .map(level => ({ ...level, gap: Math.abs(level.price - data.price) }))
    .sort((a, b) => a.gap - b.gap).slice(0, 4)
    .sort((a, b) => b.price - a.price);
  const table = document.createElement("table");
  table.className = "gann-table";
  const add = (tag, cells, cls) => {
    const tr = table.insertRow();
    if (cls) tr.className = cls;
    for (const text of cells) {
      const cell = document.createElement(tag);
      cell.textContent = text;
      tr.append(cell);
    }
  };
  add("th", ["angle", "level", "away"]);
  let shown = false;
  const priceRow = () => { add("td", ["► price", priceText(data, data.price), ""], "now"); shown = true; };
  for (const level of near) {
    if (!shown && level.price < data.price) priceRow();
    add("td", [degrees(level.degrees), priceText(data, level.price), away(data, level)]);
  }
  if (!shown) priceRow();
  out.append(table);

  const source = line(out, [data.simulated ? data.source.text : `${data.source.text} · ${data.source.licence} · `, "dim"]);
  if (!data.simulated && /^https:\/\//.test(data.source.url)) {
    const a = document.createElement("a");
    a.href = data.source.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "source";
    source.append(a);
  }
  line(out, [`start: ${data.start.rule}. One step on the square = ${data.unit.text}.`, "dim"]);
  line(out, ["Levels from a formula, not a forecast or advice.", "dim"]);
}

// ---------- chart ----------

function layout(data, size) {
  const font = Math.max(12, Math.round(size * 0.032));
  const pad = { left: font * 3, right: font * 0.62 * (priceText(data, data.above.price).length + 1), top: font * 1.2, bottom: font * 2.9 };
  const values = [...data.history.map(d => d.close), ...data.levels.map(l => l.price)];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const last = data.history.length - 1;
  return {
    font, pad, last,
    x: i => pad.left + (i / last) * (size - pad.left - pad.right),
    y: v => size - pad.bottom - ((v - low) / (high - low)) * (size - pad.top - pad.bottom),
  };
}

export function dayAt(data, size, px) {
  const { x, last } = layout(data, size);
  return Math.max(0, Math.min(last, Math.round(((px - x(0)) / (x(last) - x(0))) * last)));
}

export function drawLive(g, size, data, colors, mix, hover) {
  const { font, pad, last, x, y } = layout(data, size);
  const ink = mix(colors.dim, colors.fg, 0.4);
  g.font = `${font}px "font0", monospace`;
  g.textBaseline = "middle";
  g.lineJoin = "round";

  // Levels: the two around the price stand out; labels that would touch are left out
  const beside = l => l.degrees === data.above.degrees || (data.below && l.degrees === data.below.degrees);
  const taken = [];
  for (const level of [...data.levels].sort((a, b) => beside(b) - beside(a))) {
    const ly = Math.round(y(level.price)) + 0.5;
    const on = beside(level);
    g.strokeStyle = on ? (level.price < data.price ? colors.hot : colors.cold) : mix(colors.bg, colors.dim, 0.55);
    g.lineWidth = 1;
    g.setLineDash(on ? [] : [2, 4]);
    g.beginPath();
    g.moveTo(pad.left, ly);
    g.lineTo(size - pad.right, ly);
    g.stroke();
    if (taken.some(t => Math.abs(t - ly) < font * 1.05)) continue;
    taken.push(ly);
    g.fillStyle = on ? colors.fg : ink;
    g.textAlign = "right";
    g.fillText(degrees(level.degrees), pad.left - 5, ly);
    g.textAlign = "left";
    g.fillText(priceText(data, level.price), size - pad.right + 5, ly);
  }
  g.setLineDash([]);

  g.strokeStyle = colors.fg;
  g.lineWidth = 2;
  g.beginPath();
  data.history.forEach((d, i) => g.lineTo(x(i), y(d.close)));
  g.stroke();

  const dot = (i, fill) => {
    g.fillStyle = fill;
    g.strokeStyle = colors.bg;
    g.lineWidth = 2;
    g.beginPath();
    g.rect(x(i) - 5, y(data.history[i].close) - 5, 10, 10);
    g.fill();
    g.stroke();
  };
  const start = data.history.findIndex(d => d.date === data.start.date);
  if (start >= 0) {
    dot(start, colors.sel);
    g.fillStyle = colors.fg;
    g.textAlign = start > last * 0.8 ? "right" : start < last * 0.2 ? "left" : "center";
    g.fillText("start", x(start), y(data.history[start].close) + font);
  }
  dot(last, colors.fg);

  if (hover !== null) {
    g.strokeStyle = ink;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.round(x(hover)) + 0.5, pad.top);
    g.lineTo(Math.round(x(hover)) + 0.5, size - pad.bottom);
    g.stroke();
    dot(hover, colors.fg);
  }

  g.fillStyle = ink;
  g.textAlign = "left";
  g.fillText(data.history[0].date, pad.left, size - font * 0.75);
  g.textAlign = "right";
  g.fillText(data.asOf, size - pad.right, size - font * 0.75);
  if (data.simulated) {
    g.fillStyle = colors.fg;
    g.textAlign = "center";
    g.fillText("SIMULATED", (pad.left + size - pad.right) / 2, font * 0.6);
  }
}
