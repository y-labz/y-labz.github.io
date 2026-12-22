// Shared palette, desktop window geometry, CRT mode, banner HTML, and
// Bayer-dithered image utilities for the SPA shell and all topic views.
//-----------------------------------------------------
export const KOFI = "https://ko-fi.com/ylabz";
// Tip addresses, also in index.html and llms.txt. ETH is for Ethereum mainnet.
export const ETH = "0x8a37462e1d12c5dde985dc7f84072db18010891f";
export const BTC = "bc1qa8ayvk5qxv95x83g039ya2zawz6nq95tky7ky4";
export const TAG_COLORS = {
  phys: "blue",
  math: "yellow",
  game: "red",
  art: "magenta",
  algo: "green",
  text: "cyan",
  info: "dim",
};

export const BANNER = [
  "░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█",
  "░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒",
  "░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀",
];
export const BANNER_COLORS = [[0, "green"], [5, "dim"], [9, "yellow"], [12, "orange"], [17, "red"], [22, "magenta"]];

export const THEMES = {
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

export const THEME_NAMES = Object.keys(THEMES);
const COLOR_KEYS = [
  "bg", "hi", "fg", "dim", "red", "orange", "yellow", "green", "cyan", "blue", "magenta",
  "frame", "sel", "selfg", "bar", "barfg", "cold", "hot",
];
const FALLBACK = { frame: "dim", sel: "orange", selfg: "bg", bar: "hi", barfg: "fg", cold: "cyan", hot: "orange" };
const DESK_COLS = 110;
const DESK_ROWS = 34;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SHRINK = 4;
const scratch = document.createElement("canvas");

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

const listeners = new Set();
const fontListeners = new Set();
const images = {};

export const retro = {
  theme: "tokyo",
  look: "",      // "" on desktop, "scroll" on phone
  crt: true,
  fontSize: null, // null = auto (~88% fill, [12, 24]), or even integer in [10, 32]

  // Subscribe to palette changes; returns an unsubscribe function.
  onTheme(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  // Subscribe to font size changes; returns an unsubscribe function.
  onFontSize(fn) {
    fontListeners.add(fn);
    return () => fontListeners.delete(fn);
  },

  color(key) {
    const t = THEMES[retro.theme];
    return t[key] || t[FALLBACK[key]];
  },

  label() {
    return THEMES[retro.theme].label;
  },

  mix(a, b, t) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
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
    for (const fn of [...listeners]) fn(name);
  },

  nextTheme() {
    retro.applyTheme(THEME_NAMES[(THEME_NAMES.indexOf(retro.theme) + 1) % THEME_NAMES.length]);
  },

  applyCrt(on) {
    retro.crt = Boolean(on);
    document.documentElement.classList.toggle("crt-on", retro.crt);
    try { localStorage.setItem("ylabz.crt", retro.crt ? "1" : "0"); } catch (e) { /* private mode */ }
  },

  setLook(name) {
    retro.look = name;
    document.documentElement.dataset.look = name || "desk";
    if (!name) retro.fitDesk();
  },

  detectLook() {
    try {
      const q = new URLSearchParams(location.search).get("look");
      if (q === "scroll") return "scroll";
      if (q === "desk") return "";
    } catch (e) { /* ignore */ }
    if (location.hash === "#scroll") return "scroll";
    return window.matchMedia("(max-width: 760px), (max-height: 440px)").matches ? "scroll" : "";
  },

  maxDeskFs() {
    const chromeW = 80;
    const chromeH = 106;
    let fs = Math.floor(Math.min(
      (window.innerWidth - chromeW) / (DESK_COLS / 2),
      (window.innerHeight - chromeH) / DESK_ROWS
    ));
    fs -= fs % 2;
    return Math.max(10, Math.min(40, fs));
  },

  autoDeskFs(maxFs = retro.maxDeskFs()) {
    const targetW = window.innerWidth * 0.88 - 32;
    const targetH = window.innerHeight * 0.88 - 58;
    let fs = Math.floor(Math.min(
      targetW / (DESK_COLS / 2),
      targetH / DESK_ROWS
    ));
    fs -= fs % 2;
    return Math.min(maxFs, Math.max(12, Math.min(24, fs)));
  },

  fitDesk() {
    if (retro.look) return null;
    const maxFs = retro.maxDeskFs();
    let fs;
    if (retro.fontSize !== null && Number.isFinite(retro.fontSize)) {
      fs = Math.round(retro.fontSize);
      fs -= fs % 2;
      fs = Math.max(10, Math.min(32, maxFs, fs));
    } else {
      fs = retro.autoDeskFs(maxFs);
    }
    const winW = DESK_COLS * (fs / 2) + 28 + 4;
    const winH = DESK_ROWS * fs + 26 + 28 + 4;
    const root = document.documentElement;
    root.style.setProperty("--desk-fs", fs + "px");
    root.style.setProperty("--win-w", winW + "px");
    root.style.setProperty("--win-h", winH + "px");
    return { fs, winW, winH, maxFs };
  },

  setFontSize(arg) {
    const maxFs = retro.maxDeskFs();
    const cur = retro.fontSize !== null ? Math.min(32, maxFs, retro.fontSize) : retro.autoDeskFs(maxFs);
    const raw = arg === null || arg === undefined ? "" : String(arg).trim().toLowerCase();
    let next = null;
    let mode = "custom";

    if (!raw || raw === "auto" || raw === "reset" || raw === "default") {
      next = null;
      mode = "auto";
    } else if (raw === "+" || raw === "up" || raw === "bigger" || raw === "inc") {
      next = Math.min(32, maxFs, cur + 2);
    } else if (raw === "-" || raw === "down" || raw === "smaller" || raw === "dec") {
      next = Math.max(10, cur - 2);
    } else if (/^\d+(px)?$/.test(raw)) {
      let n = parseInt(raw, 10);
      n = Math.round(n / 2) * 2;
      next = Math.max(10, Math.min(32, maxFs, n));
    } else {
      return { ok: false, fs: cur, mode: retro.fontSize === null ? "auto" : "custom", maxFs };
    }

    retro.fontSize = next;
    try {
      if (next === null) localStorage.removeItem("ylabz.fs");
      else localStorage.setItem("ylabz.fs", String(next));
    } catch (e) { /* private mode */ }

    const fitted = retro.fitDesk();
    const appliedFs = fitted ? fitted.fs : (next !== null ? next : retro.autoDeskFs(maxFs));
    for (const fn of [...fontListeners]) fn(appliedFs, mode);
    return { ok: true, fs: appliedFs, mode, maxFs };
  },

  arrival() {
    try {
      const nav = performance.getEntriesByType("navigation")[0];
      return nav ? nav.type : "navigate";
    } catch (e) {
      return "navigate";
    }
  },

  cameBack() {
    return retro.arrival() === "back_forward";
  },

  pick(key, names) {
    const last = retro.recall(key);
    if (retro.cameBack() && names.includes(last)) return last;
    const others = names.filter(name => name !== last);
    return others[Math.floor(Math.random() * others.length)];
  },

  visit(key, names, reroll) {
    let current = null;
    try { current = sessionStorage.getItem("ylabz." + key); } catch (e) { /* private mode */ }
    if (names.includes(current) && !(reroll && retro.arrival() === "reload")) return current;
    return retro.pick(key, names);
  },

  store(key, value) {
    try {
      sessionStorage.setItem("ylabz." + key, value);
      localStorage.setItem("ylabz." + key, value);
    } catch (e) { /* private mode */ }
  },

  recall(key) {
    try { return localStorage.getItem("ylabz." + key); } catch (e) { return null; }
  },

  bannerHtml() {
    return BANNER.map(line => [...line].map((ch, x) => {
      let fg = "dim";
      if (ch !== "░" && ch !== "▒") {
        for (const [from, color] of BANNER_COLORS) if (x >= from) fg = color;
      }
      return `<span class="f-${fg}">${ch}</span>`;
    }).join("")).join("\n");
  },

  dither(g, w, h) {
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
        const r = a[i] + t;
        const gg = a[i + 1] + t;
        const b = a[i + 2] + t;
        let best = 0;
        let bestD = Infinity;
        for (let k = 0; k < palette.length; k++) {
          const dr = r - palette[k][0];
          const dg = gg - palette[k][1];
          const db = b - palette[k][2];
          const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
          if (d < bestD) { bestD = d; best = k; }
        }
        a[i] = palette[best][0];
        a[i + 1] = palette[best][1];
        a[i + 2] = palette[best][2];
        a[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  },

  shrink(im, w, h) {
    const bw = w * SHRINK;
    const bh = h * SHRINK;
    scratch.width = bw;
    scratch.height = bh;
    const g = scratch.getContext("2d", { willReadFrequently: true });
    const scale = Math.max(bw / im.naturalWidth, bh / im.naturalHeight);
    const dw = im.naturalWidth * scale;
    const dh = im.naturalHeight * scale;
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
        let pick = 0;
        let pickLum = dark ? -1 : 1e9;
        for (let v = 0; v < SHRINK; v++) {
          for (let u = 0; u < SHRINK; u++) {
            const i = ((y * SHRINK + v) * bw + x * SHRINK + u) * 4;
            const lum = src[i] * 2 + src[i + 1] * 4 + src[i + 2];
            if (dark ? lum > pickLum : lum < pickLum) { pickLum = lum; pick = i; }
          }
        }
        const k = (y * w + x) * 4;
        o[k] = src[pick];
        o[k + 1] = src[pick + 1];
        o[k + 2] = src[pick + 2];
        o[k + 3] = 255;
        hist[Math.round(pickLum / 7)]++;
      }
    }
    if (dark) {
      const level = share => {
        let count = 0;
        for (let v = 0; v < 256; v++) {
          count += hist[v];
          if (count >= share * w * h) return v;
        }
        return 255;
      };
      const lo = level(0.25);
      const hi = Math.max(lo + 40, level(0.995));
      const gain = 255 / (hi - lo);
      for (let k = 0; k < o.length; k += 4) {
        for (let c = 0; c < 3; c++) o[k + c] = Math.max(0, Math.min(255, (o[k + c] - lo) * gain));
      }
    } else {
      const paper = hexToRgb(retro.color("fg"));
      for (let k = 0; k < o.length; k += 4) {
        for (let c = 0; c < 3; c++) o[k + c] = o[k + c] * paper[c] / 255;
      }
    }
    return out;
  },

  paintPreview(canvas, page, w, h, px) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = w * px + "px";
    canvas.style.height = h * px + "px";
    const src = page.img || page.path + "/preview.jpg";
    const resolvedSrc = new URL("../../" + src, import.meta.url).href;
    const want = resolvedSrc + " " + w + "x" + h + " " + retro.theme;
    canvas.dataset.want = want;
    let im = images[resolvedSrc];
    if (!im) {
      im = images[resolvedSrc] = new Image();
      im.src = resolvedSrc;
    }
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const draw = () => {
      if (canvas.dataset.want !== want) return;
      try {
        g.putImageData(retro.shrink(im, w, h), 0, 0);
        retro.dither(g, w, h);
      } catch (e) { /* file:// pages cannot read pixels back */ }
    };
    if (im.complete && im.naturalWidth) { draw(); return; }
    const shades = [retro.color("bg"), retro.color("hi"), retro.color("dim")];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        g.fillStyle = shades[Math.floor(Math.random() * Math.random() * 3)];
        g.fillRect(x, y, 1, 1);
      }
    }
    im.addEventListener("load", draw, { once: true });
  },

  init() {
    let qTheme = null;
    let qFs = null;
    try {
      const sp = new URLSearchParams(location.search);
      qTheme = sp.get("theme");
      qFs = sp.get("fs");
    } catch (e) { /* ignore */ }

    if (qTheme && THEMES[qTheme]) {
      retro.applyTheme(qTheme);
    } else {
      retro.applyTheme(retro.visit("theme", THEME_NAMES, true));
    }
    retro.applyCrt(retro.recall("crt") !== "0");
    if (qFs && /^\d+$/.test(qFs)) {
      const n = Math.round(parseInt(qFs, 10) / 2) * 2;
      retro.fontSize = Math.max(10, Math.min(32, n));
    } else {
      const savedFs = retro.recall("fs");
      if (savedFs && /^\d+$/.test(savedFs)) {
        const n = Math.round(parseInt(savedFs, 10) / 2) * 2;
        retro.fontSize = Math.max(10, Math.min(32, n));
      }
    }
    retro.setLook(retro.detectLook());

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      if (retro.look) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => retro.fitDesk(), 60);
    });
  },
};
