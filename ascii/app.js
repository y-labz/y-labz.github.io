// Chinese ASCII Art: SPA topic module.
//-----------------------------------------------------
import { BLOCKS } from "./blocks.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const ASCII_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Color", "color"],
  ["F4", "CRT", "crt"],
  ["F7", "Copy", "copy"],
  ["F8", "Save", "save"],
  ["F10", "Home", "home"],
];

const ASCII_TAGLINE = "convert images to Chinese character ASCII art · drop an image anywhere";

const ASCII_HELP = [
  [["USAGE", "green"]],
  [["  Upload / Drop   ", "yellow"], ["load any image file", "fg"]],
  [["  Blocks / Size   ", "yellow"], ["pick character set and width", "fg"]],
  [["  Color / YinYang ", "yellow"], ["toggle color and polarity", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Color       ", "cyan"], ["toggle color output", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Copy        ", "cyan"], ["copy ASCII text to clipboard", "fg"]],
  [["  F8  Save        ", "cyan"], ["download PNG render", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  color  yin      ", "cyan"], ["toggle color / yin-yang", "fg"]],
  [["  copy   save     ", "cyan"], ["copy text / save PNG", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const banner = `
░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█
░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒
░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀
`.trim();

const DEFAULT_IMAGE_NAME = "demo.jpg";
const DEFAULT_IMAGE_URL = new URL("./demo.jpg", import.meta.url).href;
const FONT_PX = 16;
const MEASURE_PX = 32;
const WORK_MIN = 320;
const WORK_MAX = 1024;
const SIZE_MIN = 40;
const SIZE_MAX = 160;
const INK_LIFT = 0.7;
const VARIETY = 0.03;
const DITHER = 0.8;
const MAX_ZOOM = 3;
const PNG_MAX = 2560;

const measured = {}; // cached per character set across mounts

function elNode(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function splitChars(text) {
  const parts = typeof Intl !== "undefined" && Intl.Segmenter
    ? Array.from(new Intl.Segmenter().segment(text), s => s.segment)
    : Array.from(text);
  return [...new Set(parts)];
}

function cellHash(x, y) {
  let h = (x * 73856093) ^ (y * 19349663);
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}

const hex1 = v => Math.min(15, Math.round(v / 17)).toString(16);
const escapeHtml = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

export function mount(ctx) {
  const { el, viewport, signal, onCleanup, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  let colorFlag = true;
  let yinFlag = true;
  let size = 80;
  let block = BLOCKS[0];
  let srcW = 0;
  let srcH = 0;
  let pixels = null;
  let result = null;
  let renderQueued = false;
  let rafId = 0;

  let mainWindow;
  let panel;
  let stage;
  let promptEl = null;

  if (isTiled) {
    const shell = elNode("div", { className: "topic-desk-shell" });
    mainWindow = elNode("div", { id: "main", className: "topic-tiled ascii-tiled" });
    const leftPanel = elNode("section", { className: "tui-panel ascii-ctrl-panel" });
    leftPanel.append(elNode("div", { className: "tui-panel-head" },
      elNode("span", { className: "title-box", textContent: "controls" })));
    panel = elNode("div", { id: "panel", className: "tui-scroll" });
    leftPanel.append(panel);

    const rightPanel = elNode("section", { className: "tui-panel ascii-out-panel" });
    rightPanel.append(elNode("div", { className: "tui-panel-head" },
      elNode("span", { className: "title-box", textContent: "ascii output" }),
      elNode("span", { className: "hint-box", textContent: "drop image" })));
    stage = elNode("div", { id: "stage", className: "tui-stage ascii-stage" });
    rightPanel.append(stage);

    mainWindow.append(leftPanel, rightPanel);
    promptEl = elNode("div", { className: "topic-prompt-line", id: "topic-prompt" });
    shell.append(mainWindow, promptEl);
    el.append(shell);
  } else {
    mainWindow = elNode("div", { id: "main" });
    panel = elNode("div", { id: "panel", className: "box" });
    stage = elNode("div", { id: "stage", className: "box" });
    panel.append(
      elNode("h2", { className: "tui-heading" },
        elNode("span", { className: "title-box", textContent: "controls" }))
    );
    stage.append(
      elNode("h2", { className: "tui-heading ascii-stage-head" },
        elNode("span", { className: "title-box", textContent: "ascii output" }))
    );
    mainWindow.append(panel, stage);
    el.append(mainWindow);
  }

  const upload = elNode("input", { type: "file", id: "upload", accept: "image/*" });
  const uploadLabel = elNode("label", { className: "btn", htmlFor: "upload" }, "Upload Image", upload);
  const fileName = elNode("span", { id: "file-name", textContent: DEFAULT_IMAGE_NAME });

  const work = elNode("canvas", { id: "thumb", title: "preprocessed image" });
  const workCtx = work.getContext("2d", { willReadFrequently: true });

  panel.append(
    elNode("div", { className: "row", id: "upload-row" },
      work, elNode("div", { className: "col" }, uploadLabel, fileName)),
  );

  upload.addEventListener("change", e => {
    const file = e.target.files[0];
    if (file) loadFile(file);
    upload.value = "";
  });

  document.addEventListener("dragover", e => e.preventDefault(), { signal });
  document.addEventListener("drop", e => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  }, { signal });

  const blockSelect = elNode("select", { id: "blocks" },
    ...BLOCKS.map(b => elNode("option", { value: b.id, textContent: b.name })));
  const ramp = elNode("div", { id: "ramp", title: "the chars of this set, heavy to light" });

  blockSelect.addEventListener("change", () => {
    setBlock(BLOCKS.find(b => b.id === blockSelect.value));
  });

  panel.append(
    elNode("div", { className: "col" },
      elNode("label", { htmlFor: "blocks", textContent: "Building blocks:" }),
      blockSelect, ramp),
  );

  function makeSwitch(id, text, checked, onChange) {
    const sw = elNode("input", { type: "checkbox", id, className: "fancy-switch", checked });
    const slider = elNode("label", { className: "fancy-slider", htmlFor: id });
    const comment = elNode("label", { className: "comment", htmlFor: id, textContent: text });
    sw.addEventListener("change", () => {
      onChange(sw.checked);
      requestRender();
    });
    return elNode("div", { className: "switch" }, sw, slider, comment);
  }

  const colorSwitch = makeSwitch("swColor", "Color", colorFlag, v => { colorFlag = v; });
  const yinSwitch = makeSwitch("swYin", "YinYang", yinFlag, v => { yinFlag = v; });
  panel.append(elNode("div", { className: "row" }, colorSwitch, yinSwitch));

  const sizeLabel = elNode("label", { htmlFor: "size", textContent: "Size:" });
  const sizeInput = elNode("input", {
    type: "range", id: "size", min: SIZE_MIN, max: SIZE_MAX, step: 4, value: size,
  });
  sizeInput.addEventListener("input", () => {
    size = Number(sizeInput.value);
    requestRender();
  });
  panel.append(elNode("div", { className: "col" }, sizeLabel, sizeInput));

  const copyBtn = elNode("button", { className: "btn primary", textContent: "Copy Text" });
  const saveBtn = elNode("button", { className: "btn", textContent: "Save PNG" });
  panel.append(elNode("div", { className: "row" }, copyBtn, saveBtn));

  const statusBar = elNode("span", { id: "statusbar" });
  panel.append(elNode("div", {}, statusBar));

  function setStatus(text, busy) {
    statusBar.textContent = `[ ${text} ]`;
    statusBar.classList.toggle("busy", Boolean(busy));
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch (err) {
        // fallback below
      }
    }
    const ta = elNode("textarea", { value: text });
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (!ok) throw new Error("copy failed");
  }

  copyBtn.addEventListener("click", async () => {
    if (!result) return;
    try {
      await copyText(result.text);
      setStatus(`copied ${result.cols} x ${result.rows} chars`);
    } catch (err) {
      setStatus("copy failed, select the text instead", true);
    }
  });

  saveBtn.addEventListener("click", () => {
    if (!result) return;
    const canvas = drawPNG();
    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      elNode("a", { download: "ascii-art.png", href: url }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`saved ${canvas.width} x ${canvas.height} px`);
    }, "image/png");
  });

  const art = elNode("pre", { id: "art" });
  const probe = elNode("pre", { id: "probe" });
  const artWrap = elNode("div", { id: "art-wrap" }, art, probe);
  stage.appendChild(artWrap);

  function fitArt() {
    if (!result || signal.aborted) return;
    const natW = art.offsetWidth;
    const natH = art.offsetHeight;
    if (!natW || !natH) return;
    const availW = Math.max(80, stage.clientWidth - 12);
    let availH;
    if (isTiled) {
      availH = Math.max(80, stage.clientHeight - 12);
    } else {
      const pad = 16;
      const wide = window.matchMedia("(min-width: 900px)").matches;
      const boxH = ctx.look === "desk" ? viewport.clientHeight - 28 : window.innerHeight - 16;
      availH = wide ? Math.max(240, boxH - pad) : Infinity;
    }
    const k = Math.min(availW / natW, availH / natH, MAX_ZOOM);
    art.style.transform = `scale(${k})`;
    artWrap.style.width = natW * k + "px";
    artWrap.style.height = natH * k + "px";
  }

  window.addEventListener("resize", fitArt, { signal });
  const ro = new ResizeObserver(fitArt);
  ro.observe(stage);
  onCleanup(() => ro.disconnect());

  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener("loadingdone", fitArt, { signal });
  }

  function measureWidths(b, chars) {
    probe.lang = b.lang;
    probe.style.fontFamily = b.font;
    const spans = chars.map(ch => elNode("span", { textContent: ch }));
    probe.replaceChildren(...spans);
    const fontPx = probe.getBoundingClientRect().height || FONT_PX;
    const widths = spans.map(span => span.getBoundingClientRect().width);
    probe.replaceChildren();
    return { fontPx, widths };
  }

  function measureBlock(b) {
    const font = `${MEASURE_PX}px ${b.font}`;
    const canvas = document.createElement("canvas");
    const c2 = canvas.getContext("2d", { willReadFrequently: true });
    if ("lang" in c2) c2.lang = b.lang;

    const all = splitChars(b.chars);
    const { fontPx, widths } = measureWidths(b, all);
    let glyphs = all.map((ch, i) => ({ ch, adv: widths[i] / fontPx }));

    const votes = {};
    for (const g of glyphs) {
      const key = g.adv.toFixed(2);
      (votes[key] || (votes[key] = [])).push(g);
    }
    const winners = Object.values(votes).sort((p, q) => q.length - p.length)[0];
    const common = winners[winners.length >> 1].adv;
    glyphs = glyphs.filter(g => g.adv > 0 && Math.abs(g.adv - common) < 0.004);
    if (!glyphs.length) glyphs = [{ ch: all[0], adv: 1 }];
    const adv = glyphs[0].adv;
    const lh = Math.max(1, adv);

    const w = Math.ceil(adv * MEASURE_PX);
    const h = Math.ceil(lh * MEASURE_PX);
    canvas.width = w;
    canvas.height = h;
    c2.font = font;
    c2.textAlign = "center";
    c2.textBaseline = "middle";
    c2.fillStyle = "#fff";
    let tofu = null;
    for (const g of [{ ch: "\u0378" }, ...glyphs]) {
      c2.clearRect(0, 0, w, h);
      c2.fillText(g.ch, w / 2, h / 2);
      const data = c2.getImageData(0, 0, w, h).data;
      if (!tofu) { tofu = data; continue; }
      g.missing = data.every((v, i) => v === tofu[i]);
      let a = 0;
      let r = 0;
      let gr = 0;
      let bl = 0;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        a += alpha;
        r += data[i] * alpha;
        gr += data[i + 1] * alpha;
        bl += data[i + 2] * alpha;
      }
      g.ink = a / (255 * w * h);
      g.rgb = a ? [r / a, gr / a, bl / a] : [0, 0, 0];
    }
    const usable = glyphs.filter(g => g.ink > 0 && !g.missing);
    if (usable.length) glyphs = usable;
    if (b.blank) glyphs.push({ ch: b.blank, adv, ink: 0, rgb: [0, 0, 0] });

    const m = { adv, lh, glyphs, kind: b.kind, colorCache: {}, advPx: adv * fontPx };
    if (b.kind === "ink") {
      glyphs.sort((p, q) => q.ink - p.ink);
      const max = glyphs[0].ink || 1;
      m.lut = [];
      for (let i = 0; i < 256; i++) {
        const t = i / 255;
        let best = Infinity;
        for (const g of glyphs) best = Math.min(best, Math.abs(g.ink / max - t));
        m.lut.push(glyphs
          .filter(g => Math.abs(g.ink / max - t) <= best + VARIETY * t)
          .map(g => g.ch));
      }
    }
    return m;
  }

  function emojiFor(m, paperValue, r, g, b) {
    const cache = m.colorCache[paperValue] || (m.colorCache[paperValue] = new Map());
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let list = cache.get(key);
    if (list) return list;
    let best = Infinity;
    const all = m.glyphs.map(e => {
      const on = e.rgb.map(v => v * e.ink + paperValue * (1 - e.ink));
      const dr = on[0] - r;
      const dg = on[1] - g;
      const db = on[2] - b;
      const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < best) best = d;
      return { ch: e.ch, on, d };
    });
    list = all.filter(e => e.d <= best + 60);
    cache.set(key, list);
    return list;
  }

  async function setBlock(b) {
    block = b;
    blockSelect.value = b.id;
    if (!measured[b.id]) {
      setStatus("loading font", true);
      try {
        await document.fonts.load(`${FONT_PX}px ${b.font}`, b.chars);
      } catch (err) {
        // fallback font
      }
      if (signal.aborted) return;
      if (!measured[b.id]) measured[b.id] = measureBlock(b);
    }
    if (signal.aborted || block !== b) return;
    ramp.textContent = measured[b.id].glyphs.map(g => g.ch).join("");
    ramp.style.fontFamily = b.font;
    ramp.lang = b.lang;
    colorSwitch.classList.toggle("disabled", b.kind === "emoji");
    requestRender();
  }

  function preprocess(img) {
    srcW = img.naturalWidth;
    srcH = img.naturalHeight;
    const long = Math.max(srcW, srcH);
    const target = Math.min(WORK_MAX, Math.max(WORK_MIN, long));
    const k = target / long;
    work.width = Math.max(1, Math.round(srcW * k));
    work.height = Math.max(1, Math.round(srcH * k));
    workCtx.imageSmoothingEnabled = true;
    workCtx.imageSmoothingQuality = "high";
    workCtx.drawImage(img, 0, 0, work.width, work.height);
    pixels = null;
  }

  function getPixels(paper) {
    if (pixels && pixels.paper === paper) return pixels.data;
    const tmp = elNode("canvas", { width: work.width, height: work.height });
    const c2 = tmp.getContext("2d", { willReadFrequently: true });
    c2.fillStyle = paper;
    c2.fillRect(0, 0, tmp.width, tmp.height);
    c2.drawImage(work, 0, 0);
    pixels = { paper, data: c2.getImageData(0, 0, tmp.width, tmp.height).data };
    return pixels.data;
  }

  function generateASCII() {
    if (signal.aborted) return;
    const m = measured[block.id];
    if (!m || !work.width || !srcW) return;
    const W = work.width;
    const H = work.height;
    const paper = yinFlag ? "#000000" : "#ffffff";
    const ink = yinFlag ? "#ffffff" : "#000000";
    const data = getPixels(paper);
    const emoji = m.kind === "emoji";
    const colored = colorFlag && !emoji;

    const long = size * m.lh;
    const artW = W >= H ? long : long * W / H;
    const artH = W >= H ? long * H / W : long;
    const cols = Math.max(1, Math.round(artW / m.adv));
    const rows = Math.max(1, Math.round(artH / m.lh));
    const n = cols * rows;

    const R = new Uint8ClampedArray(n);
    const G = new Uint8ClampedArray(n);
    const B = new Uint8ClampedArray(n);
    const L = new Float32Array(n);
    for (let cy = 0; cy < rows; cy++) {
      const y0 = Math.floor(cy * H / rows);
      const y1 = Math.max(y0 + 1, Math.floor((cy + 1) * H / rows));
      for (let cx = 0; cx < cols; cx++) {
        const x0 = Math.floor(cx * W / cols);
        const x1 = Math.max(x0 + 1, Math.floor((cx + 1) * W / cols));
        let r = 0;
        let g = 0;
        let b = 0;
        for (let y = y0; y < y1; y++) {
          let i = (y * W + x0) * 4;
          for (let x = x0; x < x1; x++, i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
          }
        }
        const count = (x1 - x0) * (y1 - y0);
        const c = cy * cols + cx;
        R[c] = r / count;
        G[c] = g / count;
        B[c] = b / count;
        L[c] = (0.299 * R[c] + 0.587 * G[c] + 0.114 * B[c]) / 255;
      }
    }

    const sorted = Float32Array.from(L).sort();
    let lo = sorted[Math.floor(n * 0.01)];
    let hi = sorted[Math.min(n - 1, Math.floor(n * 0.99))];
    if (hi - lo < 0.1) { lo = 0; hi = 1; }

    const chars = new Array(n);
    const colors = colored ? new Array(n) : null;
    const paperValue = yinFlag ? 0 : 255;
    const err = emoji ? new Float32Array(n * 3) : null;
    const spread = (c, k, d) => {
      err[c * 3] += d[0] * k;
      err[c * 3 + 1] += d[1] * k;
      err[c * 3 + 2] += d[2] * k;
    };

    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const c = cy * cols + cx;
        const pick = cellHash(cx, cy);
        if (emoji) {
          const want = [R[c], G[c], B[c]].map((v, i) => (
            Math.min(255, Math.max(0, Math.round(v + err[c * 3 + i])))
          ));
          const list = emojiFor(m, paperValue, want[0], want[1], want[2]);
          const e = list[pick % list.length];
          chars[c] = e.ch;
          const d = want.map((v, i) => (v - e.on[i]) * DITHER);
          if (cx + 1 < cols) spread(c + 1, 7 / 16, d);
          if (cy + 1 < rows) {
            if (cx > 0) spread(c + cols - 1, 3 / 16, d);
            spread(c + cols, 5 / 16, d);
            if (cx + 1 < cols) spread(c + cols + 1, 1 / 16, d);
          }
        } else {
          const level = Math.min(1, Math.max(0, (L[c] - lo) / (hi - lo)));
          const list = m.lut[Math.round((yinFlag ? level : 1 - level) * 255)];
          chars[c] = list[pick % list.length];
        }

        if (colored) {
          const k = yinFlag ? Math.pow(255 / Math.max(R[c], G[c], B[c], 1), INK_LIFT) : 1;
          colors[c] = "#" + hex1(R[c] * k) + hex1(G[c] * k) + hex1(B[c] * k);
        }
      }
    }

    const lines = [];
    const html = [];
    const blank = block.blank;
    for (let cy = 0; cy < rows; cy++) {
      const from = cy * cols;
      const row = chars.slice(from, from + cols);
      lines.push(row.join(""));
      let out = "";
      for (let cx = 0; cx < cols;) {
        const start = cx;
        if (row[cx] === blank) {
          while (cx < cols && row[cx] === blank) cx++;
          const width = ((cx - start) * m.advPx).toFixed(2);
          out += `<span class="gap" style="width:${width}px">${blank.repeat(cx - start)}</span>`;
        } else if (colored) {
          const color = colors[from + cx];
          while (cx < cols && colors[from + cx] === color && row[cx] !== blank) cx++;
          out += `<span style="color:${color}">${escapeHtml(row.slice(start, cx).join(""))}</span>`;
        } else {
          while (cx < cols && row[cx] !== blank) cx++;
          out += escapeHtml(row.slice(start, cx).join(""));
        }
      }
      html.push(out);
    }

    art.innerHTML = html.join("\n");
    art.lang = block.lang;
    art.style.fontFamily = block.font;
    art.style.lineHeight = m.lh;
    art.style.background = paper;
    art.style.color = ink;

    const text = block.blank
      ? lines.map(line => {
        let end = line.length;
        while (end > 0 && line[end - 1] === block.blank) end--;
        return line.slice(0, end);
      }).join("\n")
      : lines.join("\n");

    result = { text, cols, rows, chars, colors, paper, ink, m, font: block.font };
    fitArt();
    sizeLabel.textContent = `Size: ${cols} x ${rows} chars`;
    setStatus(`${srcW}x${srcH} px -> ${cols}x${rows} chars, ${yinFlag ? "yin" : "yang"}`);
  }

  function drawPNG() {
    const { cols, rows, chars, colors, paper, ink, m, font } = result;
    const px = Math.max(8, Math.min(32, Math.floor(PNG_MAX / Math.max(cols * m.adv, rows * m.lh))));
    const cw = m.adv * px;
    const ch = m.lh * px;
    const canvas = elNode("canvas", {
      width: Math.round(cols * cw),
      height: Math.round(rows * ch),
    });
    const c2 = canvas.getContext("2d");
    c2.fillStyle = paper;
    c2.fillRect(0, 0, canvas.width, canvas.height);
    c2.font = `${px}px ${font}`;
    c2.textAlign = "center";
    c2.textBaseline = "middle";
    c2.fillStyle = ink;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const c = cy * cols + cx;
        if (colors) c2.fillStyle = colors[c];
        c2.fillText(chars[c], (cx + 0.5) * cw, (cy + 0.5) * ch);
      }
    }
    return canvas;
  }

  function requestRender() {
    if (renderQueued || signal.aborted) return;
    renderQueued = true;
    rafId = requestAnimationFrame(() => {
      renderQueued = false;
      generateASCII();
    });
  }
  onCleanup(() => cancelAnimationFrame(rafId));

  function loadImage(src, name, isObjectUrl) {
    setStatus(`reading ${name}`, true);
    const img = new Image();
    img.onload = () => {
      if (isObjectUrl) URL.revokeObjectURL(src);
      if (signal.aborted) return;
      if (!img.naturalWidth || !img.naturalHeight) {
        setStatus("this image has no size", true);
        return;
      }
      fileName.textContent = name;
      preprocess(img);
      requestRender();
    };
    img.onerror = () => {
      if (isObjectUrl) URL.revokeObjectURL(src);
      if (!signal.aborted) setStatus(`cannot read ${name} as image`, true);
    };
    img.src = src;
  }

  function loadFile(file) {
    loadImage(URL.createObjectURL(file), file.name, true);
  }

  if (isTiled) {
    const toggleColor = flash => {
      colorFlag = !colorFlag;
      const sw = panel.querySelector("#swColor");
      if (sw) sw.checked = colorFlag;
      requestRender();
      flash("color: " + (colorFlag ? "on" : "off"), "green");
    };
    const toggleYin = flash => {
      yinFlag = !yinFlag;
      const sw = panel.querySelector("#swYin");
      if (sw) sw.checked = yinFlag;
      requestRender();
      flash("polarity: " + (yinFlag ? "yin" : "yang"), "cyan");
    };
    mountTopicDesk(ctx, {
      slug: "ascii",
      tagline: ASCII_TAGLINE,
      fkeys: ASCII_FKEYS,
      help: ASCII_HELP,
      promptEl,
      lsFiles: "blocks.js  demo.jpg  char2gray.py  ..",
      onAction(act, { flash }) {
        if (act === "color") toggleColor(flash);
        else if (act === "copy") { copyBtn.click(); flash("copied ASCII text", "cyan"); }
        else if (act === "save") { saveBtn.click(); flash("saving PNG...", "green"); }
      },
      commands: {
        color(_a, { flash }) { toggleColor(flash); },
        yin(_a, { flash }) { toggleYin(flash); },
        copy(_a, { flash }) { copyBtn.click(); flash("copied ASCII text", "cyan"); },
        save(_a, { flash }) { saveBtn.click(); flash("saving PNG...", "green"); },
      },
    });
  }

  loadImage(DEFAULT_IMAGE_URL, DEFAULT_IMAGE_NAME, false);
  setBlock(block);
}
