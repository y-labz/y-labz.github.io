// Homepage: a vintage terminal, drawn as a fixed grid of characters.
//
// Everything on the screen is a cell in a COLS x ROWS buffer: a character,
// a foreground colour, a background colour, and sometimes a link. draw()
// rebuilds the buffer from `state`, render() turns it into DOM rows and
// only touches the rows that changed. The one exception is the preview
// picture, a small canvas laid over the grid and dithered down to the
// colours of the current theme.
//
// The topics come from js/pages.js, the quotes from js/quotes.js.
//-----------------------------------------------------
(() => {
  "use strict";

  const COLS = 110;
  const ROWS = 34;

  // where things sit on the grid
  const LIST = { x: 1, y: 7, w: 68, h: 19 };      // topics panel
  const VIEW = { x: 70, y: 7, w: 39, h: 19 };     // preview panel
  const IMG = { x: 72, y: 8, cols: 35, rows: 9 }; // picture inside the preview panel
  const MSG_Y = 27;                               // three rows of command output
  const INPUT_Y = 31;
  const LIST_ROWS = LIST.h - 3;

  const BANNER = [
    "░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█",
    "░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒",
    "░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀",
  ];
  // one colour per letter of the banner: [first column, colour]
  const BANNER_COLORS = [[0, "green"], [5, "dim"], [9, "yellow"], [12, "orange"], [17, "red"], [22, "magenta"]];

  const TAG_COLORS = { phys: "blue", math: "yellow", game: "red", art: "magenta", algo: "green", text: "cyan", info: "dim" };

  // A theme is a small palette. frame/sel/selfg/bar/barfg fall back to other entries.
  const THEMES = {
    tokyo: {
      label: "tokyo night",
      bg: "#1a1b26", hi: "#24283b", fg: "#c0caf5", dim: "#565f89",
      red: "#f7768e", orange: "#ff9e64", yellow: "#e0af68", green: "#9ece6a",
      cyan: "#2ac3de", blue: "#7aa2f7", magenta: "#bb9af7",
      bar: "#343b58", desk: ["#0d0e14", "#16171f"],
    },
    c64: {
      label: "commodore",
      bg: "#352879", hi: "#4838a0", fg: "#cfc8ff", dim: "#8076d6",
      red: "#e9907f", orange: "#e0aa6a", yellow: "#d6e08a", green: "#9ad284",
      cyan: "#7fd0dc", blue: "#a59cf5", magenta: "#d79aea",
      sel: "#cfc8ff", desk: ["#5a4fc0", "#6c5eb5"],
    },
    amber: {
      label: "amber monitor",
      bg: "#160f02", hi: "#2a1d05", fg: "#ffb000", dim: "#946500",
      red: "#ff8c1a", orange: "#ffc740", yellow: "#ffd978", green: "#ffb000",
      cyan: "#ffcc55", blue: "#d99a00", magenta: "#e8a800",
      desk: ["#0a0700", "#120c01"],
    },
    green: {
      label: "green phosphor",
      bg: "#031208", hi: "#0a2613", fg: "#3dff72", dim: "#1f8f40",
      red: "#8dffa6", orange: "#b6ffc4", yellow: "#d2ffda", green: "#3dff72",
      cyan: "#73ff97", blue: "#2bd65c", magenta: "#32e868",
      desk: ["#010703", "#031008"],
    },
    dos: {
      label: "blue commander",
      bg: "#0000a8", hi: "#0a0ac8", fg: "#d8d8d8", dim: "#6c8cfc",
      red: "#fc7c7c", orange: "#fca854", yellow: "#fcfc54", green: "#54fc54",
      cyan: "#54fcfc", blue: "#a8c0fc", magenta: "#fc9cfc",
      frame: "#54fcfc", sel: "#00a8a8", selfg: "#fcfcfc", bar: "#00a8a8", barfg: "#000000",
      desk: ["#000040", "#000058"],
    },
  };
  const THEME_NAMES = Object.keys(THEMES);
  const COLOR_KEYS = ["bg", "hi", "fg", "dim", "red", "orange", "yellow", "green", "cyan", "blue", "magenta",
    "frame", "sel", "selfg", "bar", "barfg"];
  const FALLBACK = { frame: "dim", sel: "orange", selfg: "bg", bar: "hi", barfg: "fg" };

  const KOFI = "https://ko-fi.com/ylabz";
  const USER = "guest";
  const HOST = "y-labz";
  const LS_COMMAND = "ls -l /topics";

  // function keys: also clickable in the bottom bar. F5 is left to the browser.
  const FKEYS = [
    ["F1", "Help", "help"], ["F2", "Theme", "theme"], ["F3", "Lucky", "lucky"], ["F4", "CRT", "crt"],
    ["F7", "Coffee", "coffee"], ["F8", "About", "about"], ["F9", "Classic", "classic"], ["F10", "Reboot", "reboot"],
  ];

  const root = document.documentElement;
  const screenEl = document.getElementById("screen");
  const crtEl = document.getElementById("crt");
  const pic = document.getElementById("pic");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    mode: "boot",      // boot | main | off
    sel: 0,            // selected topic
    top: 0,            // first topic shown in the list
    revealed: 0,       // how many topics the listing has printed so far
    typed: 0,          // how much of LS_COMMAND has been typed so far
    input: "",
    msg: [],           // [{ text, fg }], at most three rows
    dialog: false,     // help box open
    theme: "tokyo",
    crt: true,
    bootLines: [],
  };

  let fs = 20;         // font size = cell height, in px
  let cw = 10;         // cell width, in px

  // ---------- small helpers ----------
  function store(key, value) {
    try { localStorage.setItem("ylabz." + key, value); } catch (e) { /* private mode */ }
  }

  function recall(key) {
    try { return localStorage.getItem("ylabz." + key); } catch (e) { return null; }
  }

  function wrap(text, width) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += " " + word;
      else { lines.push(line); line = word; }
      while (line.length > width) { lines.push(line.slice(0, width)); line = line.slice(width); }
    }
    if (line) lines.push(line);
    return lines;
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // ---------- the character buffer ----------
  let buf = [];
  const rowEls = [];
  const rowCache = [];

  function cls() {
    buf = [];
    for (let y = 0; y < ROWS; y++) {
      const row = [];
      for (let x = 0; x < COLS; x++) row.push({ ch: " ", fg: "fg", bg: "", href: "", act: "", idx: -1 });
      buf.push(row);
    }
  }

  // write text at (x, y); `link` may carry { href, idx } or { act }
  function put(x, y, text, fg = "fg", bg = "", link = null) {
    if (y < 0 || y >= ROWS) return x;
    for (const ch of text) {
      if (x >= 0 && x < COLS) {
        const c = buf[y][x];
        c.ch = ch; c.fg = fg; c.bg = bg;
        c.href = (link && link.href) || "";
        c.act = (link && link.act) || "";
        c.idx = link && link.idx !== undefined ? link.idx : -1;
      }
      x++;
    }
    return x;
  }

  // write a run of [text, fg, bg] pieces, return the column after the last one
  function putSegs(x, y, segs, link = null) {
    for (const [text, fg, bg] of segs) x = put(x, y, text, fg, bg, link);
    return x;
  }

  function box(b, fg, title, titleFg, double = false) {
    const [tl, tr, bl, br, h, v] = double ? "╔╗╚╝═║" : "┌┐└┘─│";
    put(b.x, b.y, tl + h.repeat(b.w - 2) + tr, fg);
    for (let y = b.y + 1; y < b.y + b.h - 1; y++) {
      put(b.x, y, v, fg);
      put(b.x + 1, y, " ".repeat(b.w - 2));
      put(b.x + b.w - 1, y, v, fg);
    }
    put(b.x, b.y + b.h - 1, bl + h.repeat(b.w - 2) + br, fg);
    if (title) put(b.x + 2, b.y, " " + title + " ", titleFg || fg);
  }

  function render() {
    for (let y = 0; y < ROWS; y++) {
      const row = buf[y];
      let html = "";
      let i = 0;
      while (i < COLS) {
        const c = row[i];
        let text = "";
        let j = i;
        while (j < COLS && row[j].fg === c.fg && row[j].bg === c.bg && row[j].href === c.href &&
               row[j].act === c.act && row[j].idx === c.idx) {
          text += row[j].ch;
          j++;
        }
        const cls = "f-" + c.fg + (c.bg ? " b-" + c.bg : "");
        if (c.href) {
          // links that leave the site open in a new tab; topic rows carry their index
          const ext = /^https?:/.test(c.href) ? ' target="_blank" rel="noopener"' : "";
          const idx = c.idx >= 0 ? ` data-i="${c.idx}"` : "";
          html += `<a class="${cls}" href="${c.href}"${ext}${idx} tabindex="-1">${escapeHtml(text)}</a>`;
        } else if (c.act) {
          html += `<span class="${cls} clk" data-act="${c.act}">${escapeHtml(text)}</span>`;
        } else {
          html += `<span class="${cls}">${escapeHtml(text)}</span>`;
        }
        i = j;
      }
      if (rowCache[y] !== html) {
        rowEls[y].innerHTML = html;
        rowCache[y] = html;
      }
    }
  }

  // ---------- drawing the screen ----------
  function drawTopBar() {
    put(0, 0, " ".repeat(COLS), "barfg", "bar");
    putSegs(1, 0, [
      ["▓▒░ ", "green", "bar"], ["Y-LABZ OS 2.6", "barfg", "bar"], [" ░▒▓", "green", "bar"],
      ["  │  ", "dim", "bar"], [USER + "@tty1", "barfg", "bar"],
      ["  │  ", "dim", "bar"], [pages.length + " topics", "barfg", "bar"],
      ["  │  ", "dim", "bar"], [THEMES[state.theme].label, "barfg", "bar"],
    ]);
    const now = new Date();
    const date = now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    const time = now.toLocaleTimeString("en-GB", { hour12: false });
    const clock = date.replace(",", "") + "  " + time + " ";
    put(COLS - clock.length, 0, clock, "barfg", "bar");
  }

  function drawBanner() {
    BANNER.forEach((line, r) => {
      [...line].forEach((ch, x) => {
        let fg = "dim";
        if (ch !== "░" && ch !== "▒") {
          for (const [from, color] of BANNER_COLORS) if (x >= from) fg = color;
        }
        put(2 + x, 2 + r, ch, fg);
      });
    });
    putSegs(31, 2, [["Y-LABZ", "orange"], ["  math, code & magic", "fg"]]);
    put(31, 3, "warm-up sessions | playground", "dim");
    // the palette, the way neofetch shows it
    let x = 31;
    for (const color of ["red", "orange", "yellow", "green", "cyan", "blue", "magenta", "fg"]) x = put(x, 4, "███", color);

    // a tip jar, top right
    const kofi = { href: KOFI };
    const line1 = "enjoying the lab?";
    const line2 = "buy me a coffee:";
    const site = "ko-fi.com/ylabz";
    putSegs(COLS - 2 - line1.length - 2, 2, [["♥ ", "red"], [line1, "fg"]], kofi);
    putSegs(COLS - 2 - line2.length - 1 - site.length, 3, [[line2 + " ", "dim"], [site, "cyan"]], kofi);
  }

  function promptSegs() {
    return [[USER, "green"], ["@", "dim"], [HOST, "cyan"], [":", "dim"], ["~", "blue"], ["$ ", "fg"]];
  }

  function drawListing() {
    const x = putSegs(1, 6, promptSegs());
    put(x, 6, LS_COMMAND.slice(0, state.typed), "fg");

    const n = pages.length;
    box(LIST, "frame", "TOPICS", "green");
    const count = ` ${String(state.sel + 1).padStart(2, "0")}/${String(n).padStart(2, "0")} `;
    put(LIST.x + LIST.w - count.length - 2, LIST.y + LIST.h - 1, count, "dim");
    put(LIST.x + 2, LIST.y + 1, "##  TYPE  PATH                TITLE", "dim");
    if (state.top > 0) put(LIST.x + LIST.w - 3, LIST.y + 1, "↑", "dim");
    if (state.top + LIST_ROWS < n) put(LIST.x + LIST.w - 3, LIST.y + LIST.h - 2, "↓", "dim");

    const shown = Math.min(n, state.revealed);
    for (let r = 0; r < LIST_ROWS; r++) {
      const i = state.top + r;
      if (i >= shown) break;
      const p = pages[i];
      const y = LIST.y + 2 + r;
      const link = { href: p.path + "/", idx: i };
      const num = String(i + 1).padStart(2, "0");
      const tag = (p.tag || "").padEnd(4);
      const path = (p.path + "/").padEnd(18);
      const title = p.title.slice(0, 34).padEnd(34);
      if (i === state.sel) {
        put(LIST.x + 1, y, ` ${num}  ${tag}  ${path}  ${title} `, "selfg", "sel", link);
      } else {
        putSegs(LIST.x + 1, y, [
          [` ${num}  `, "dim"], [tag + "  ", TAG_COLORS[p.tag] || "dim"],
          [path + "  ", "cyan"], [title + " ", "fg"],
        ], link);
      }
    }
  }

  function drawPreview() {
    const p = pages[state.sel];
    box(VIEW, "frame", "/" + p.path + "/", "cyan");
    const tag = " " + p.tag + " ";
    put(VIEW.x + VIEW.w - tag.length - 2, VIEW.y, tag, TAG_COLORS[p.tag] || "dim");
    put(VIEW.x + 2, VIEW.y + VIEW.h - 1, " " + p.date + " ", "dim");
    const hint = " ENTER: open ";
    put(VIEW.x + VIEW.w - hint.length - 2, VIEW.y + VIEW.h - 1, hint, "orange");

    let y = IMG.y + IMG.rows + 1;
    const last = VIEW.y + VIEW.h - 2;
    for (const line of wrap(p.title, IMG.cols)) {
      if (y > last) break;
      put(IMG.x, y++, line, "orange");
    }
    for (const line of wrap(p.desc, IMG.cols)) {
      if (y > last) break;
      put(IMG.x, y++, line, "fg");
    }
  }

  function drawMessages() {
    state.msg.slice(0, 3).forEach((m, i) => put(2, MSG_Y + i, m.text.slice(0, COLS - 4), m.fg));
  }

  function drawInput() {
    const x = putSegs(1, INPUT_Y, promptSegs());
    const end = put(x, INPUT_Y, state.input, "fg");
    put(end, INPUT_Y, "█", "cursor");
    put(2, INPUT_Y + 1, "↑↓ select    ENTER open    TAB complete    type 'help' to see the commands", "dim");
  }

  function drawKeys() {
    const y = ROWS - 1;
    put(0, y, " ".repeat(COLS), "fg", "");
    const width = Math.floor(COLS / FKEYS.length);
    FKEYS.forEach(([key, label, act], i) => {
      const x = i * width;
      const link = { act };
      put(x, y, key.padStart(3), "fg", "", link);
      const last = i === FKEYS.length - 1;
      put(x + 3, y, (" " + label).padEnd((last ? COLS - x : width) - 3), "barfg", "bar", link);
    });
  }

  const HELP = [
    [["KEYS", "green"]],
    [["  ↑ ↓  PgUp PgDn  ", "yellow"], ["move through the topics", "fg"]],
    [["  ENTER           ", "yellow"], ["open the selected topic", "fg"]],
    [["  TAB             ", "yellow"], ["complete what you are typing", "fg"]],
    [["  ESC             ", "yellow"], ["clear the line", "fg"]],
    [],
    [["COMMANDS", "green"]],
    [["  open <name|nr>  ", "cyan"], ["open a topic (cd works too)", "fg"]],
    [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
    [["  crt             ", "cyan"], ["scanlines and glow on / off", "fg"]],
    [["  lucky           ", "cyan"], ["open a random topic", "fg"]],
    [["  quote           ", "cyan"], ["another fortune", "fg"]],
    [["  about  classic  ", "cyan"], ["about this lab / the old homepage", "fg"]],
    [["  coffee          ", "cyan"], ["buy me a coffee at ko-fi.com/ylabz", "fg"]],
    [["  reboot  off     ", "cyan"], ["restart / power off", "fg"]],
    [],
    [["  ...and a terminal always has a few secrets.", "dim"]],
  ];

  function drawDialog() {
    const w = 62;
    const h = HELP.length + 4;
    const b = { x: Math.floor((COLS - w) / 2), y: Math.floor((ROWS - h) / 2), w, h };
    // hard shadow, one row down and two columns right
    for (let y = b.y + 1; y <= b.y + b.h; y++) {
      for (let x = b.x + 2; x < b.x + b.w + 2; x++) {
        if (y < ROWS && x < COLS) { const c = buf[y][x]; c.fg = "dim"; c.bg = "shadow"; c.href = ""; c.act = ""; c.idx = -1; }
      }
    }
    box(b, "orange", "HELP", "orange", true);
    HELP.forEach((segs, i) => putSegs(b.x + 3, b.y + 2 + i, segs));
    const close = " press any key ";
    put(b.x + b.w - close.length - 2, b.y + b.h - 1, close, "orange");
  }

  function draw() {
    cls();
    if (state.mode === "boot") {
      state.bootLines.forEach((segs, i) => putSegs(2, 1 + i, segs));
    } else if (state.mode === "main") {
      drawTopBar();
      drawBanner();
      drawListing();
      drawPreview();
      drawMessages();
      drawInput();
      drawKeys();
      if (state.dialog) drawDialog();
    }
    render();
  }

  // ---------- the preview picture ----------
  const images = {};
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function themeColor(key) {
    const t = THEMES[state.theme];
    return t[key] || t[FALLBACK[key]];
  }

  // reduce the canvas to the theme's palette with an ordered (Bayer) dither
  function dither(g, w, h) {
    const seen = new Set();
    const palette = [];
    for (const key of ["bg", "hi", "dim", "fg", "red", "orange", "yellow", "green", "cyan", "blue", "magenta"]) {
      const hex = themeColor(key);
      if (!seen.has(hex)) { seen.add(hex); palette.push(hexToRgb(hex)); }
    }
    const image = g.getImageData(0, 0, w, h);
    const a = image.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const t = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 72;
        const r = a[i] + t, gg = a[i + 1] + t, b = a[i + 2] + t;
        let best = 0, bestD = Infinity;
        for (let k = 0; k < palette.length; k++) {
          const dr = r - palette[k][0], dg = gg - palette[k][1], db = b - palette[k][2];
          const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
          if (d < bestD) { bestD = d; best = k; }
        }
        a[i] = palette[best][0]; a[i + 1] = palette[best][1]; a[i + 2] = palette[best][2]; a[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }

  // Shrink a picture to w x h (filling the frame) so that fine detail survives. Most previews
  // are thin bright lines on a dark ground, which plain averaging would wash
  // away: so each output pixel takes the brightest of its SHRINK x SHRINK
  // block (the darkest, for a light picture). A dark ground is then pulled
  // down to black, so that it lands on the theme's background colour.
  const SHRINK = 4;
  const scratch = document.createElement("canvas");

  function shrink(im, w, h) {
    const bw = w * SHRINK, bh = h * SHRINK;
    scratch.width = bw;
    scratch.height = bh;
    const g = scratch.getContext("2d", { willReadFrequently: true });
    const scale = Math.max(bw / im.naturalWidth, bh / im.naturalHeight);   // fill the frame
    const dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    g.imageSmoothingQuality = "high";
    g.drawImage(im, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
    const src = g.getImageData(0, 0, bw, bh).data;

    let sum = 0;
    for (let i = 0; i < src.length; i += 16) sum += src[i] + src[i + 1] + src[i + 2];
    const dark = sum / (src.length / 16) / 3 < 110;

    const out = new ImageData(w, h);
    const o = out.data;
    const hist = new Uint32Array(256);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let pick = 0, pickLum = dark ? -1 : 1e9;
        for (let v = 0; v < SHRINK; v++) {
          for (let u = 0; u < SHRINK; u++) {
            const i = ((y * SHRINK + v) * bw + x * SHRINK + u) * 4;
            const lum = src[i] * 2 + src[i + 1] * 4 + src[i + 2];
            if (dark ? lum > pickLum : lum < pickLum) { pickLum = lum; pick = i; }
          }
        }
        const k = (y * w + x) * 4;
        o[k] = src[pick]; o[k + 1] = src[pick + 1]; o[k + 2] = src[pick + 2]; o[k + 3] = 255;
        hist[Math.round(pickLum / 7)]++;
      }
    }
    if (dark) {
      // black point at the 25th percentile, white point near the top
      const level = share => {
        let count = 0;
        for (let v = 0; v < 256; v++) { count += hist[v]; if (count >= share * w * h) return v; }
        return 255;
      };
      const lo = level(0.25), hi = Math.max(lo + 40, level(0.995));
      const gain = 255 / (hi - lo);
      for (let k = 0; k < o.length; k += 4) {
        for (let c = 0; c < 3; c++) o[k + c] = Math.max(0, Math.min(255, (o[k + c] - lo) * gain));
      }
    } else {
      // paper white becomes the theme's text colour
      const paper = hexToRgb(themeColor("fg"));
      for (let k = 0; k < o.length; k += 4) {
        for (let c = 0; c < 3; c++) o[k + c] = o[k + c] * paper[c] / 255;
      }
    }
    return out;
  }

  function paintPreview() {
    if (state.mode !== "main" || state.dialog) { pic.style.display = "none"; return; }
    const p = pages[state.sel];
    const src = p.img || p.path + "/preview.jpg";
    let im = images[src];
    if (!im) {
      im = images[src] = new Image();
      im.onload = im.onerror = () => { if (pages[state.sel] === p) paintPreview(); };
      im.src = src;
    }

    // whole screen pixels per picture pixel, so the picture stays crisp
    const px = Math.max(2, Math.round(fs / 8));
    const w = Math.floor(IMG.cols * cw / px);
    const h = Math.floor(IMG.rows * fs / px);
    pic.width = w;
    pic.height = h;
    pic.style.width = w * px + "px";
    pic.style.height = h * px + "px";
    pic.style.left = Math.round(IMG.x * cw + (IMG.cols * cw - w * px) / 2) + "px";
    pic.style.top = Math.round(IMG.y * fs + (IMG.rows * fs - h * px) / 2) + "px";
    pic.style.display = "block";

    const g = pic.getContext("2d", { willReadFrequently: true });
    g.fillStyle = themeColor("bg");
    g.fillRect(0, 0, w, h);
    if (im.complete && im.naturalWidth) {
      try {
        g.putImageData(shrink(im, w, h), 0, 0);
        dither(g, w, h);
      } catch (e) { /* file:// pages cannot read pixels back */ }
    } else {
      // no signal yet: static
      const shades = [themeColor("bg"), themeColor("hi"), themeColor("dim")];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          g.fillStyle = shades[Math.floor(Math.random() * Math.random() * 3)];
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  // ---------- themes and size ----------
  function applyTheme(name) {
    if (!THEMES[name]) name = "tokyo";
    state.theme = name;
    for (const key of COLOR_KEYS) root.style.setProperty("--c-" + key, themeColor(key));
    root.style.setProperty("--c-desk1", THEMES[name].desk[0]);
    root.style.setProperty("--c-desk2", THEMES[name].desk[1]);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = themeColor("bg");
    store("theme", name);
  }

  function applyCrt(on) {
    state.crt = on;
    root.classList.toggle("crt-on", on);
    store("crt", on ? "1" : "0");
  }

  // the largest even font size at which the whole grid fits in the window
  function fit() {
    const chromeW = 2 * 2 + 2 * 14 + 16 + 24 + 8;
    const chromeH = 2 * 2 + 26 + 2 * 14 + 16 + 24 + 8;
    let size = Math.floor(Math.min((window.innerWidth - chromeW) / (COLS / 2), (window.innerHeight - chromeH) / ROWS));
    size -= size % 2;
    fs = Math.max(10, Math.min(40, size));
    root.style.setProperty("--fs", fs + "px");
    const probe = document.createElement("span");
    probe.textContent = "M".repeat(20);
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    screenEl.appendChild(probe);
    cw = probe.getBoundingClientRect().width / 20 || fs / 2;
    probe.remove();
    screenEl.style.width = COLS * cw + "px";
    screenEl.style.height = ROWS * fs + "px";
    document.getElementById("wintitle").textContent = `y-labz — ${USER}@tty1 — ${COLS}×${ROWS}`;
  }

  // ---------- moving around ----------
  function select(i) {
    const n = pages.length;
    state.sel = Math.max(0, Math.min(n - 1, i));
    if (state.sel < state.top) state.top = state.sel;
    if (state.sel >= state.top + LIST_ROWS) state.top = state.sel - LIST_ROWS + 1;
    draw();
    paintPreview();
  }

  function go(url) {
    window.location.href = url;
  }

  function openTab(url) {
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function say(text, fg = "fg") {
    state.msg = wrap(text, COLS - 4).slice(0, 3).map(line => ({ text: line, fg }));
  }

  function sayQuote() {
    const lines = wrap("“" + getQuote() + "”", COLS - 4).slice(0, 3);
    state.msg = lines.map(line => ({ text: line, fg: "yellow" }));
  }

  // a topic by number, exact path, or unique beginning of its path
  function findTopic(word) {
    const name = word.toLowerCase().replace(/^\.?\/+/, "").replace(/^topics\//, "").replace(/\/+$/, "");
    if (!name) return -1;
    if (/^\d+$/.test(name)) {
      const i = parseInt(name, 10) - 1;
      return i >= 0 && i < pages.length ? i : -1;
    }
    const exact = pages.findIndex(p => p.path === name);
    if (exact >= 0) return exact;
    const starts = pages.map((p, i) => (p.path.startsWith(name) ? i : -1)).filter(i => i >= 0);
    return starts.length === 1 ? starts[0] : -1;
  }

  // ---------- commands ----------
  const COMMANDS = {
    help() { state.dialog = true; },
    ls() { say(pages.map(p => p.path + "/").join("  "), "cyan"); },
    open(args) {
      if (!args.length) return say("open what? try 'open " + pages[state.sel].path + "' or a number", "red");
      const i = findTopic(args[0]);
      if (i < 0) return say("open: " + args[0] + ": no such topic", "red");
      state.sel = i;
      say("launching /" + pages[i].path + "/ ...", "green");
      go(pages[i].path + "/");
    },
    theme(args) {
      let name = args[0];
      if (!name) name = THEME_NAMES[(THEME_NAMES.indexOf(state.theme) + 1) % THEME_NAMES.length];
      if (!THEMES[name]) return say("theme: pick one of " + THEME_NAMES.join(", "), "red");
      applyTheme(name);
      say("theme: " + THEMES[name].label, "green");
    },
    crt() {
      applyCrt(!state.crt);
      say("crt effects " + (state.crt ? "on" : "off"), "green");
    },
    lucky() {
      const demos = pages.filter(p => p.path !== "about");
      COMMANDS.open([demos[Math.floor(Math.random() * demos.length)].path]);
    },
    quote() { sayQuote(); },
    coffee() {
      say("opening ko-fi.com/ylabz in a new tab ... thank you ♥", "magenta");
      openTab(KOFI);
    },
    about() { go("about/"); },
    classic() { go("classic/"); },
    reboot() { boot(true); },
    off() { powerOff(); },
    clear() { state.msg = []; },
    date() { say(new Date().toString(), "fg"); },
    whoami() { say(USER + " (a curious human, presumably)", "fg"); },
    echo(args) { say(args.join(" ") || " ", "fg"); },
    pwd() { say("/home/" + USER, "fg"); },
    sudo() { say(USER + " is not in the sudoers file. This incident will be reported.", "red"); },
    rm() { say("rm: nice try. the lab is mounted read-only.", "red"); },
    exit() { say("there is no exit, only more math. (try 'off')", "magenta"); },
    vim() { say("you are now stuck in vim. just kidding: press ESC.", "magenta"); },
    emacs() { say("emacs: a fine operating system, but it does not fit in 640K.", "magenta"); },
    matrix() { applyTheme("green"); say("Wake up, Neo...", "green"); },
    hello() { say("hello, world.", "green"); },
    42() { say("the answer. but what was the question?", "magenta"); },
  };
  const ALIASES = {
    "?": "help", man: "help", dir: "ls", ll: "ls", cd: "open", cat: "open", run: "open",
    random: "lucky", fortune: "quote", cls: "clear", poweroff: "off", shutdown: "off", halt: "off",
    restart: "reboot", themes: "theme", hi: "hello", vi: "vim",
    kofi: "coffee", "ko-fi": "coffee", donate: "coffee", tip: "coffee", tea: "coffee", beer: "coffee",
  };
  const VISIBLE_COMMANDS = ["help", "ls", "open", "theme", "crt", "lucky", "quote", "coffee", "about", "classic", "reboot", "off", "clear"];

  function exec(line) {
    const words = line.trim().split(/\s+/);
    const name = words[0].toLowerCase();
    const cmd = COMMANDS[ALIASES[name] || name];
    if (cmd && Object.prototype.hasOwnProperty.call(COMMANDS, ALIASES[name] || name)) {
      cmd(words.slice(1));
      return;
    }
    // a bare topic name or number opens it
    const i = words.length === 1 ? findTopic(name) : -1;
    if (i >= 0) return COMMANDS.open([name]);
    say("sh: " + words[0] + ": command not found. type 'help'", "red");
  }

  function complete() {
    const words = state.input.split(" ");
    const last = words[words.length - 1].toLowerCase();
    const topics = pages.map(p => p.path);
    const pool = words.length === 1 ? VISIBLE_COMMANDS.concat(topics) : topics;
    const hits = pool.filter(w => w.startsWith(last));
    if (!hits.length) return;
    if (hits.length === 1) {
      words[words.length - 1] = hits[0];
      state.input = words.join(" ") + (words.length === 1 && (hits[0] === "open" || hits[0] === "theme") ? " " : "");
      return;
    }
    // several: fill in what they share and list them
    let common = hits[0];
    for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
    words[words.length - 1] = common;
    state.input = words.join(" ");
    say(hits.join("  "), "dim");
  }

  // while a topic name is being typed, the list follows it
  function followInput() {
    const words = state.input.trim().split(/\s+/);
    const word = words[words.length - 1];
    if (!word || /^\d+$/.test(word)) return;
    const i = pages.findIndex(p => p.path.startsWith(word.toLowerCase()));
    // not while the word could still become a command, such as the c of clear
    if (i >= 0 && (words.length > 1 || !VISIBLE_COMMANDS.some(c => c.startsWith(word.toLowerCase())))) {
      state.sel = i;
      if (state.sel < state.top) state.top = state.sel;
      if (state.sel >= state.top + LIST_ROWS) state.top = state.sel - LIST_ROWS + 1;
    }
  }

  // ---------- boot and power ----------
  let bootId = 0;
  let skip = false;

  function nap(ms) {
    return skip ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, ms));
  }

  async function boot(full) {
    const id = ++bootId;
    crtEl.classList.remove("off");
    skip = !full || reducedMotion;
    state.mode = "boot";
    state.dialog = false;
    state.input = "";
    state.bootLines = [];
    state.revealed = 0;
    state.typed = 0;
    paintPreview();

    const say1 = async (segs, ms) => {
      state.bootLines.push(segs);
      draw();
      await nap(ms);
      return id === bootId;
    };
    if (!skip) {
      if (!await say1([["Y-LABZ BIOS v2.6", "fg"]], 120)) return;
      if (!await say1([["(c) 2025-" + new Date().getFullYear() + " y-labz. math, code & magic", "dim"]], 160)) return;
      if (!await say1([], 60)) return;
      if (!await say1([["CPU   ", "cyan"], ["curiosity, 1 core @ 4.77 MHz", "fg"]], 160)) return;
      const mem = [["MEM   ", "cyan"], ["0K", "fg"]];
      state.bootLines.push(mem);
      for (let k = 0; k <= 640; k += 64) {
        mem[1] = [k + "K", "fg"];
        draw();
        await nap(28);
        if (id !== bootId) return;
      }
      mem.push([" OK", "green"]);
      if (!await say1([["DISK  ", "cyan"], ["/topics, " + pages.length + " entries", "fg"], [" OK", "green"]], 160)) return;
      if (!await say1([["TTY   ", "cyan"], [COLS + "x" + ROWS + ", 8 colours", "fg"], [" OK", "green"]], 160)) return;
      if (!await say1([], 60)) return;
      if (!await say1([["starting shell ...", "yellow"]], 320)) return;
    }

    state.mode = "main";
    if (!state.msg.length) sayQuote();
    draw();
    paintPreview();
    await nap(250);
    for (let k = 1; k <= LS_COMMAND.length; k++) {
      if (id !== bootId) return;
      state.typed = k;
      draw();
      await nap(32);
    }
    await nap(180);
    for (let k = 1; k <= pages.length; k++) {
      if (id !== bootId) return;
      state.revealed = k;
      draw();
      await nap(45);
    }
    try { sessionStorage.setItem("ylabz.booted", "1"); } catch (e) { /* private mode */ }
  }

  function powerOff() {
    bootId++;
    state.mode = "off";
    state.dialog = false;
    pic.style.display = "none";
    crtEl.classList.add("off");
  }

  // ---------- input ----------
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.mode === "off") { e.preventDefault(); boot(true); return; }
    if (state.mode === "boot") { skip = true; return; }
    skip = true;   // any key finishes the listing animation
    if (state.dialog) {
      e.preventDefault();
      state.dialog = false;
      draw();
      paintPreview();
      return;
    }
    const fkey = FKEYS.find(f => f[0] === e.key);
    if (fkey) { e.preventDefault(); runAction(fkey[2]); return; }

    const k = e.key;
    if (k === "ArrowUp") select(state.sel - 1);
    else if (k === "ArrowDown") select(state.sel + 1);
    else if (k === "PageUp") select(state.sel - LIST_ROWS + 1);
    else if (k === "PageDown") select(state.sel + LIST_ROWS - 1);
    else if (k === "Home" && !state.input) select(0);
    else if (k === "End" && !state.input) select(pages.length - 1);
    else if (k === "Enter") {
      const line = state.input.trim();
      state.input = "";
      if (line) exec(line);
      else COMMANDS.open([pages[state.sel].path]);
    }
    else if (k === "Backspace") state.input = state.input.slice(0, -1);
    else if (k === "Escape") state.input = "";
    else if (k === "Tab") {
      if (!state.input) return;   // an empty line leaves Tab to the browser
      complete();
      followInput();
    }
    else if (k.length === 1) {
      if (state.input.length < 70) state.input += k;
      followInput();
    }
    else return;
    e.preventDefault();
    if (state.mode === "main") { draw(); paintPreview(); }
  }

  function runAction(act) {
    exec(act);
    if (state.mode === "main") { draw(); paintPreview(); }
  }

  function onClick(e) {
    if (state.mode === "off") { boot(true); return; }
    if (state.mode === "boot") { skip = true; return; }
    if (state.dialog) {
      e.preventDefault();
      state.dialog = false;
      draw();
      paintPreview();
      return;
    }
    const hit = e.target.closest("[data-act]");
    if (hit) { e.preventDefault(); runAction(hit.dataset.act); }
  }

  function onMove(e) {
    if (state.mode !== "main" || state.dialog) return;
    const hit = e.target.closest("[data-i]");
    if (!hit) return;
    const i = parseInt(hit.dataset.i, 10);
    if (i !== state.sel) select(i);
  }

  // ---------- start ----------
  function start() {
    for (let y = 0; y < ROWS; y++) {
      const row = document.createElement("div");
      row.className = "row";
      screenEl.appendChild(row);
      rowEls.push(row);
    }
    const plain = document.getElementById("plain");
    for (const p of pages) {
      const a = document.createElement("a");
      a.href = p.path + "/";
      a.textContent = p.title;
      plain.appendChild(a);
    }
    const tip = document.createElement("a");
    tip.href = KOFI;
    tip.textContent = "Buy me a coffee on Ko-fi";
    plain.appendChild(tip);

    fit();

    document.addEventListener("keydown", onKey);
    crtEl.addEventListener("click", onClick);
    screenEl.addEventListener("mousemove", onMove);
    document.getElementById("closebox").addEventListener("click", e => { e.currentTarget.blur(); powerOff(); });
    document.getElementById("zoombox").addEventListener("click", e => {
      e.currentTarget.blur();
      if (document.fullscreenElement) document.exitFullscreen();
      else if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
    });
    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { fit(); draw(); paintPreview(); }, 80);
    });
    // coming back from a topic with the back button
    window.addEventListener("pageshow", e => { if (e.persisted && state.mode === "main") { draw(); paintPreview(); } });
    setInterval(() => { if (state.mode === "main") draw(); }, 1000);

    let booted = false;
    try { booted = sessionStorage.getItem("ylabz.booted") === "1"; } catch (e) { /* private mode */ }
    boot(!booted);
  }

  // Every load of the page gets a random palette, never the same one twice
  // in a row. It is set before anything is drawn, so there is no flash of
  // another theme. F2 or the theme command still switch it during a visit.
  function randomTheme() {
    const last = recall("theme");
    const others = THEME_NAMES.filter(name => name !== last);
    return others[Math.floor(Math.random() * others.length)];
  }
  applyTheme(randomTheme());
  applyCrt(recall("crt") !== "0");

  // wait for the pixel font, so the grid is measured with the right glyphs
  const fontReady = document.fonts && document.fonts.load ? document.fonts.load("20px font0") : Promise.resolve();
  Promise.race([fontReady, new Promise(resolve => setTimeout(resolve, 1500))]).then(start, start);
})();
