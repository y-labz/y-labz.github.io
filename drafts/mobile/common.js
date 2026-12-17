// Shared by the mobile homepage drafts: the palettes, the dithered
// pictures and a few small helpers. The palettes and the picture code are
// copies of what js/home.js uses on the desktop homepage; once a draft is
// picked they should move into one shared file.
//
// Needs config.js (where the site lives), ../../js/pages.js and
// ../../js/quotes.js to be loaded first.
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

const retro = {
  theme: "tokyo",
  listeners: [],

  // call back after every theme change, to repaint pictures
  onTheme(fn) { retro.listeners.push(fn); },

  applyTheme(name) {
    if (!THEMES[name]) name = "tokyo";
    retro.theme = name;
    const root = document.documentElement;
    for (const key of COLOR_KEYS) root.style.setProperty("--c-" + key, themeColor(key));
    root.style.setProperty("--c-desk1", THEMES[name].desk[0]);
    root.style.setProperty("--c-desk2", THEMES[name].desk[1]);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = themeColor("bg");
    try { localStorage.setItem("ylabz.theme", name); } catch (e) { /* private mode */ }
    for (const fn of retro.listeners) fn(name);
  },

  // every load gets a random palette, never the same one twice in a row
  randomTheme() {
    let last = null;
    try { last = localStorage.getItem("ylabz.theme"); } catch (e) { /* private mode */ }
    const others = THEME_NAMES.filter(name => name !== last);
    return others[Math.floor(Math.random() * others.length)];
  },

  nextTheme() {
    retro.applyTheme(THEME_NAMES[(THEME_NAMES.indexOf(retro.theme) + 1) % THEME_NAMES.length]);
  },

  label() { return THEMES[retro.theme].label; },

  // where a topic lives, and how its link should open
  url(p) { return DRAFT.site + p.path + "/"; },
  link(a, url) {
    a.href = url;
    if (DRAFT.newTab || /^https?:/.test(url)) { a.target = "_blank"; a.rel = "noopener"; }
    return a;
  },
  open(url) {
    if (DRAFT.newTab || /^https?:/.test(url)) {
      const a = retro.link(document.createElement("a"), url);
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      window.location.href = url;
    }
  },
  lucky() {
    const demos = pages.filter(p => p.path !== "about");
    return demos[Math.floor(Math.random() * demos.length)];
  },

  // the banner as coloured spans
  bannerHtml() {
    return BANNER.map(line => [...line].map((ch, x) => {
      let fg = "dim";
      if (ch !== "░" && ch !== "▒") for (const [from, color] of BANNER_COLORS) if (x >= from) fg = color;
      return `<span class="f-${fg}">${ch}</span>`;
    }).join("")).join("\n");
  },

  // Draw a topic's preview picture into a canvas, w x h picture pixels,
  // each shown as px screen pixels, in the colours of the theme.
  paint(canvas, p, w, h, px) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = w * px + "px";
    canvas.style.height = h * px + "px";
    const src = DRAFT.files + (p.img || p.path + "/preview.jpg");
    const want = src + " " + w + "x" + h + " " + retro.theme;
    canvas.dataset.want = want;
    let im = retro.images[src];
    if (!im) {
      im = retro.images[src] = new Image();
      im.src = src;
    }
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const draw = () => {
      if (canvas.dataset.want !== want) return;   // repainted for something else meanwhile
      try {
        g.putImageData(shrink(im, w, h), 0, 0);
        dither(g, w, h);
      } catch (e) { /* file:// pages cannot read pixels back */ }
    };
    if (im.complete && im.naturalWidth) { draw(); return; }
    // no signal yet: static
    const shades = [themeColor("bg"), themeColor("hi"), themeColor("dim")];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        g.fillStyle = shades[Math.floor(Math.random() * Math.random() * 3)];
        g.fillRect(x, y, 1, 1);
      }
    }
    im.addEventListener("load", draw, { once: true });
  },
  images: {},
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

function themeColor(key) {
  const t = THEMES[retro.theme];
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

// Shrink a picture to w x h (filling the frame) so that fine detail survives.
// Most previews are thin bright lines on a dark ground, which plain averaging
// would wash away: so each output pixel takes the brightest of its block (the
// darkest, for a light picture). A dark ground is then pulled down to black,
// so that it lands on the theme's background colour.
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

retro.applyTheme(retro.randomTheme());
