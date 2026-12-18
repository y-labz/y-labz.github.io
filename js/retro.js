// Shared by the homepage (js/home.js on desktop, mobile/scroll.js on phones)
// and by the demo pages that dress like it (js/retro-page.js): the colour
// palettes, the pick of one palette per visit, and the code that turns a
// preview picture into a few dithered colours.
//
// Loaded in the <head>, so that the palette is set before anything is drawn.
// A visit keeps one palette across pages. The first page of a visit picks
// one at random, and a page that loads this file with data-reload="reroll"
// (the homepage) picks again when it is refreshed.
//-----------------------------------------------------
"use strict";

const KOFI = "https://ko-fi.com/ylabz";
const TAG_COLORS = { phys: "blue", math: "yellow", game: "red", art: "magenta", algo: "green", text: "cyan", info: "dim" };
const BANNER = [
  "░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█",
  "░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒",
  "░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀",
];
// one colour per letter of the banner: [first column, colour]
const BANNER_COLORS = [[0, "green"], [5, "dim"], [9, "yellow"], [12, "orange"], [17, "red"], [22, "magenta"]];

// A theme is a small palette. frame/sel/selfg/bar/barfg fall back to other
// entries. cold/hot are the two ends for data that has a sign (spin, heat):
// cyan and orange, unless a one-colour theme needs two shades further apart.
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
    cold: "#a86a00", hot: "#ffe9a8", desk: ["#0a0700", "#120c01"],
  },
  green: {
    label: "green phosphor",
    bg: "#031208", hi: "#0a2613", fg: "#3dff72", dim: "#1f8f40",
    red: "#8dffa6", orange: "#b6ffc4", yellow: "#d2ffda", green: "#3dff72",
    cyan: "#73ff97", blue: "#2bd65c", magenta: "#32e868",
    cold: "#17a544", hot: "#d2ffda", desk: ["#010703", "#031008"],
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
  "frame", "sel", "selfg", "bar", "barfg", "cold", "hot"];
const FALLBACK = { frame: "dim", sel: "orange", selfg: "bg", bar: "hi", barfg: "fg", cold: "cyan", hot: "orange" };

const retro = {
  theme: "tokyo",
  listeners: [],

  // call back after every theme change, to repaint pictures
  onTheme(fn) { retro.listeners.push(fn); },

  color(key) {
    const t = THEMES[retro.theme];
    return t[key] || t[FALLBACK[key]];
  },

  label() { return THEMES[retro.theme].label; },

  // a colour between two hex colours: t = 0 gives a, t = 1 gives b
  mix(a, b, t) {
    const ca = hexToRgb(a), cb = hexToRgb(b);
    return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, "0")).join("");
  },

  applyTheme(name) {
    if (!THEMES[name]) name = "tokyo";
    retro.theme = name;
    const root = document.documentElement;
    for (const key of COLOR_KEYS) root.style.setProperty("--c-" + key, retro.color(key));
    root.style.setProperty("--c-desk1", THEMES[name].desk[0]);
    root.style.setProperty("--c-desk2", THEMES[name].desk[1]);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = retro.color("bg");
    retro.store("theme", name);
    for (const fn of retro.listeners) fn(name);
  },

  nextTheme() {
    retro.applyTheme(THEME_NAMES[(THEME_NAMES.indexOf(retro.theme) + 1) % THEME_NAMES.length]);
  },

  // One of `names` at random, never the one picked last time. Coming back
  // with the browser's back button keeps what was there before.
  pick(key, names) {
    const last = retro.recall(key);
    if (retro.cameBack() && names.includes(last)) return last;
    const others = names.filter(name => name !== last);
    return others[Math.floor(Math.random() * others.length)];
  },

  // What this visit uses for `key` (the palette, the phone layout): what it
  // has used so far, or one of `names` at random when the visit starts here.
  // With reroll, a refresh of the page picks a new one, which the rest of the
  // visit then keeps.
  visit(key, names, reroll) {
    let current = null;
    try { current = sessionStorage.getItem("ylabz." + key); } catch (e) { /* private mode */ }
    if (names.includes(current) && !(reroll && retro.arrival() === "reload")) return current;
    return retro.pick(key, names);
  },

  // how this page was reached: navigate, reload or back_forward
  arrival() {
    try {
      const nav = performance.getEntriesByType("navigation")[0];
      return nav ? nav.type : "navigate";
    } catch (e) { return "navigate"; }
  },

  cameBack() { return retro.arrival() === "back_forward"; },

  // remembered for this visit (sessionStorage), and as the last pick so that
  // the next visit starts with another one (localStorage)
  store(key, value) {
    try {
      sessionStorage.setItem("ylabz." + key, value);
      localStorage.setItem("ylabz." + key, value);
    } catch (e) { /* private mode */ }
  },

  recall(key) {
    try { return localStorage.getItem("ylabz." + key); } catch (e) { return null; }
  },
};

// ---------- pictures ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

// reduce the canvas g (w x h) to the theme's palette with an ordered (Bayer) dither
retro.dither = function (g, w, h) {
  const seen = new Set();
  const palette = [];
  for (const key of ["bg", "hi", "dim", "fg", "red", "orange", "yellow", "green", "cyan", "blue", "magenta"]) {
    const hex = retro.color(key);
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
};

// Shrink a picture to w x h (filling the frame) so that fine detail survives.
// Most previews are thin bright lines on a dark ground, which plain averaging
// would wash away: so each output pixel takes the brightest of its block (the
// darkest, for a light picture). A dark ground is then pulled down to black,
// so that it lands on the theme's background colour.
const SHRINK = 4;
const scratch = document.createElement("canvas");

retro.shrink = function (im, w, h) {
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
    const paper = hexToRgb(retro.color("fg"));
    for (let k = 0; k < o.length; k += 4) {
      for (let c = 0; c < 3; c++) o[k + c] = o[k + c] * paper[c] / 255;
    }
  }
  return out;
};


// <script src="js/retro.js" data-reload="reroll">: a refresh of this page picks again
retro.reroll = !!document.currentScript && document.currentScript.dataset.reload === "reroll";
retro.applyTheme(retro.visit("theme", THEME_NAMES, retro.reroll));

// ---------- the look ----------
// A wide screen gets the desktop look (desk). A phone gets the scroll
// terminal (scroll). The homepage and the pages that dress like it read it
// from <html data-look="...">: desk or scroll. (This file must come after
// the viewport meta.)
retro.setLook = function (name) {
  retro.look = name;   // "" on a wide screen
  document.documentElement.dataset.look = name || "desk";
};
retro.setLook(window.matchMedia("(max-width: 760px), (max-height: 440px)").matches ? "scroll" : "");

// Desktop window geometry shared by the homepage and every dressed subpage
// so the window frame stays the exact same size and position across pages.
const DESK_COLS = 110;
const DESK_ROWS = 34;
retro.fitDesk = function () {
  if (retro.look) return null;
  const chromeW = 80;    // 2*2 border + 2*14 padding + 16+24 body padding + 8
  const chromeH = 106;   // 2*2 border + 26 titlebar + 2*14 padding + 16+24 body padding + 8
  let fs = Math.floor(Math.min(
    (window.innerWidth - chromeW) / (DESK_COLS / 2),
    (window.innerHeight - chromeH) / DESK_ROWS
  ));
  fs -= fs % 2;
  fs = Math.max(10, Math.min(40, fs));
  const winW = DESK_COLS * (fs / 2) + 28 + 4;
  const winH = DESK_ROWS * fs + 26 + 28 + 4;
  const root = document.documentElement;
  root.style.setProperty("--desk-fs", fs + "px");
  root.style.setProperty("--win-w", winW + "px");
  root.style.setProperty("--win-h", winH + "px");
  return { fs, winW, winH };
};
retro.fitDesk();
{
  let deskResizeTimer = 0;
  window.addEventListener("resize", () => {
    if (retro.look) return;
    clearTimeout(deskResizeTimer);
    deskResizeTimer = setTimeout(() => retro.fitDesk(), 60);
  });
}

// A page that the browser's back button brings back as it was did not run
// this file again: catch up if the palette changed on the page in between.
window.addEventListener("pageshow", event => {
  if (!event.persisted) return;
  let name = null;
  try { name = sessionStorage.getItem("ylabz.theme"); } catch (e) { /* private mode */ }
  if (THEMES[name] && name !== retro.theme) retro.applyTheme(name);
});

// Page transitions (css/retro-transition.css) need both pages to take part.
// On the way to a page that does not, call the transition off here: left to
// find out for itself, the browser logs an error on that page.
retro.DRESSED = ["fluid", "cube"];   // the topics that take part, besides the homepage
window.addEventListener("pageswap", event => {
  const vt = event.viewTransition;
  const to = event.activation && event.activation.entry && event.activation.entry.url;
  if (!vt || !to) return;
  const folder = new URL(to).pathname.split("/")[1];
  if (folder && folder !== "index.html" && !retro.DRESSED.includes(folder)) vt.skipTransition();
});
