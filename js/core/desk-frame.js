// Persistent desktop 110x34 CRT terminal frame shared by the homepage
// and framed topic views (starting with /fluid/).
// Fixed top band (rows 0-5), roll-up middle viewport (rows 6-31),
// fixed bottom band (rows 32-33), plus BIOS boot and TUI dialog overlays.
//-----------------------------------------------------
import { pages } from "./pages.js";
import { KOFI, BANNER, BANNER_COLORS } from "./retro.js";

export const DESK_COLS = 110;
export const DESK_ROWS = 34;
export const MID_ROWS = 26; // rows 6..31 inclusive
const TOP_ROWS = 6;         // rows 0..5
const BOT_ROWS = 2;         // rows 32..33

const USER = "guest";
const HOST = "y-labz";
const SWEEP_GLYPHS = "░▒▓█";

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function makeBuf(cols, rows) {
  const buf = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ ch: " ", fg: "fg", bg: "", href: "", act: "" });
    }
    buf.push(row);
  }
  return buf;
}

function putText(buf, cols, rows, x, y, text, fg = "fg", bg = "", link = null) {
  if (y < 0 || y >= rows) return x;
  for (const ch of text) {
    if (x >= 0 && x < cols) {
      const c = buf[y][x];
      c.ch = ch;
      c.fg = fg;
      c.bg = bg;
      c.href = (link && link.href) || "";
      c.act = (link && link.act) || "";
    }
    x++;
  }
  return x;
}

function putSegs(buf, cols, rows, x, y, segs, link = null) {
  for (const [text, fg, bg] of segs) {
    x = putText(buf, cols, rows, x, y, text, fg, bg, link);
  }
  return x;
}

function rowToHtml(row) {
  let html = "";
  let i = 0;
  const cols = row.length;
  while (i < cols) {
    const c = row[i];
    let text = "";
    let j = i;
    while (
      j < cols &&
      row[j].fg === c.fg &&
      row[j].bg === c.bg &&
      row[j].href === c.href &&
      row[j].act === c.act
    ) {
      text += row[j].ch;
      j++;
    }
    const clsName = "f-" + c.fg + (c.bg ? " b-" + c.bg : "");
    if (c.href) {
      const ext = /^https?:/.test(c.href) ? ' target="_blank" rel="noopener"' : "";
      html += `<a class="${clsName}" href="${c.href}"${ext} tabindex="-1">${escapeHtml(text)}</a>`;
    } else if (c.act) {
      html += `<span class="${clsName} clk" data-act="${c.act}">${escapeHtml(text)}</span>`;
    } else {
      html += `<span class="${clsName}">${escapeHtml(text)}</span>`;
    }
    i = j;
  }
  return html;
}

export function promptSegs(dir = "~") {
  return [
    [USER, "green"],
    ["@", "dim"],
    [HOST, "cyan"],
    [":", "dim"],
    [dir, "blue"],
    ["$ ", "fg"],
  ];
}

export function promptHtml(dir = "~", command = "", { cursor = false } = {}) {
  const segs = promptSegs(dir);
  let html = segs
    .map(([text, fg]) => `<span class="f-${fg}">${escapeHtml(text)}</span>`)
    .join("");
  if (command) {
    html += `<span class="f-fg">${escapeHtml(command)}</span>`;
  }
  if (cursor) {
    html += `<span class="f-cursor">█</span>`;
  }
  return html;
}

export function createDeskFrame(viewport, retro) {
  const root = document.documentElement;
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  viewport.innerHTML = `
    <div id="desk-stage">
      <div id="desk-top" aria-hidden="true"></div>
      <div id="desk-mid">
        <div id="desk-mid-track"></div>
      </div>
      <div id="desk-bot" aria-hidden="true"></div>
      <div id="desk-dialog" hidden aria-hidden="true"></div>
      <div id="desk-boot" hidden aria-hidden="true"></div>
    </div>
  `;

  const stageEl = viewport.querySelector("#desk-stage");
  const topEl = viewport.querySelector("#desk-top");
  const midEl = viewport.querySelector("#desk-mid");
  const trackEl = viewport.querySelector("#desk-mid-track");
  const botEl = viewport.querySelector("#desk-bot");
  const dialogEl = viewport.querySelector("#desk-dialog");
  const bootEl = viewport.querySelector("#desk-boot");

  let fs = 20;
  let cw = 10;
  let destroyed = false;
  let bottomActionHandler = null;
  let bottomSweepId = 0;
  let bottomSweepTimer = 0;
  let lastBotBuf = makeBuf(DESK_COLS, BOT_ROWS);
  let transitionCancel = null;
  let resizeTimer = 0;
  let dialogOpen = false;
  let dialogOnClose = null;
  let dialogArgs = null;
  const resizeListeners = new Set();

  const topRowEls = [];
  const topRowCache = [];
  for (let y = 0; y < TOP_ROWS; y++) {
    const r = document.createElement("div");
    r.className = "row";
    topEl.appendChild(r);
    topRowEls.push(r);
  }

  const botRowEls = [];
  const botRowCache = [];
  for (let y = 0; y < BOT_ROWS; y++) {
    const r = document.createElement("div");
    r.className = "row";
    botEl.appendChild(r);
    botRowEls.push(r);
  }

  const bootRowEls = [];
  const bootRowCache = [];
  for (let y = 0; y < DESK_ROWS; y++) {
    const r = document.createElement("div");
    r.className = "row";
    bootEl.appendChild(r);
    bootRowEls.push(r);
  }

  function flushRows(buf, els, cache) {
    for (let y = 0; y < buf.length; y++) {
      const html = rowToHtml(buf[y]);
      if (cache[y] !== html) {
        els[y].innerHTML = html;
        cache[y] = html;
      }
    }
  }

  function drawTop() {
    if (destroyed) return;
    const buf = makeBuf(DESK_COLS, TOP_ROWS);

    // Row 0: status bar
    putText(buf, DESK_COLS, TOP_ROWS, 0, 0, " ".repeat(DESK_COLS), "barfg", "bar");
    putSegs(buf, DESK_COLS, TOP_ROWS, 1, 0, [
      ["▓▒░ ", "green", "bar"],
      ["Y-LABZ OS 2.6", "barfg", "bar"],
      [" ░▒▓", "green", "bar"],
      ["  │  ", "dim", "bar"],
      [USER + "@tty1", "barfg", "bar"],
      ["  │  ", "dim", "bar"],
      [pages.length + " topics", "barfg", "bar"],
      ["  │  ", "dim", "bar"],
      [retro.label(), "barfg", "bar"],
    ]);
    const now = new Date();
    const date = now.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const time = now.toLocaleTimeString("en-GB", { hour12: false });
    const clock = date.replace(",", "") + "  " + time + " ";
    putText(buf, DESK_COLS, TOP_ROWS, DESK_COLS - clock.length, 0, clock, "barfg", "bar");

    // Rows 2-4: ASCII banner, tagline, palette bar, Ko-fi
    BANNER.forEach((line, r) => {
      [...line].forEach((ch, x) => {
        let fg = "dim";
        if (ch !== "░" && ch !== "▒") {
          for (const [from, color] of BANNER_COLORS) if (x >= from) fg = color;
        }
        putText(buf, DESK_COLS, TOP_ROWS, 2 + x, 2 + r, ch, fg);
      });
    });
    putSegs(buf, DESK_COLS, TOP_ROWS, 31, 2, [
      ["Y-LABZ", "orange"],
      ["  math, code & magic", "fg"],
    ]);
    putText(buf, DESK_COLS, TOP_ROWS, 31, 3, "warm-up sessions | playground", "dim");
    let x = 31;
    for (const color of ["red", "orange", "yellow", "green", "cyan", "blue", "magenta", "fg"]) {
      x = putText(buf, DESK_COLS, TOP_ROWS, x, 4, "███", color);
    }

    const kofi = { href: KOFI };
    const line1 = "enjoying the lab?";
    const line2 = "buy me a coffee:";
    const site = "ko-fi.com/ylabz";
    putSegs(
      buf,
      DESK_COLS,
      TOP_ROWS,
      DESK_COLS - 2 - line1.length - 2,
      2,
      [["♥ ", "red"], [line1, "fg"]],
      kofi
    );
    putSegs(
      buf,
      DESK_COLS,
      TOP_ROWS,
      DESK_COLS - 2 - line2.length - 1 - site.length,
      3,
      [[line2 + " ", "dim"], [site, "cyan"]],
      kofi
    );

    flushRows(buf, topRowEls, topRowCache);
  }

  function buildBottomBuf(hintSegs = [], fkeys = []) {
    const buf = makeBuf(DESK_COLS, BOT_ROWS);
    putSegs(buf, DESK_COLS, BOT_ROWS, 2, 0, hintSegs);
    if (fkeys && fkeys.length) {
      const width = Math.floor(DESK_COLS / fkeys.length);
      fkeys.forEach(([key, label, act], i) => {
        const x = i * width;
        const link = { act };
        putText(buf, DESK_COLS, BOT_ROWS, x, 1, key.padStart(3), "fg", "", link);
        const last = i === fkeys.length - 1;
        putText(
          buf,
          DESK_COLS,
          BOT_ROWS,
          x + 3,
          1,
          (" " + label).padEnd((last ? DESK_COLS - x : width) - 3),
          "barfg",
          "bar",
          link
        );
      });
    }
    return buf;
  }

  function stopBottomSweep() {
    bottomSweepId++;
    if (bottomSweepTimer) {
      clearTimeout(bottomSweepTimer);
      bottomSweepTimer = 0;
    }
  }

  function setBottom({ hintSegs = [], fkeys = [], onAction = null, animate = false } = {}) {
    if (destroyed) return;
    stopBottomSweep();
    bottomActionHandler = onAction;
    const targetBuf = buildBottomBuf(hintSegs, fkeys);

    if (!animate || reducedMotion()) {
      lastBotBuf = targetBuf;
      flushRows(targetBuf, botRowEls, botRowCache);
      return;
    }

    const oldBuf = lastBotBuf;
    const id = ++bottomSweepId;
    const steps = 16;
    const stepMs = 24;
    let step = 0;

    const tick = () => {
      if (destroyed || id !== bottomSweepId) return;
      step++;
      if (step >= steps) {
        lastBotBuf = targetBuf;
        flushRows(targetBuf, botRowEls, botRowCache);
        return;
      }
      const front = Math.floor((step / steps) * DESK_COLS);
      const trail = Math.max(0, front - 6);
      const frameBuf = makeBuf(DESK_COLS, BOT_ROWS);
      for (let y = 0; y < BOT_ROWS; y++) {
        for (let x = 0; x < DESK_COLS; x++) {
          const dst = frameBuf[y][x];
          if (x < trail) {
            Object.assign(dst, targetBuf[y][x]);
          } else if (x <= front) {
            const gIdx = Math.min(
              SWEEP_GLYPHS.length - 1,
              Math.floor(((x - trail) / Math.max(1, front - trail)) * SWEEP_GLYPHS.length)
            );
            dst.ch = SWEEP_GLYPHS[gIdx];
            dst.fg = y === 0 ? "green" : "orange";
            dst.bg = targetBuf[y][x].bg;
            dst.href = targetBuf[y][x].href;
            dst.act = targetBuf[y][x].act;
          } else {
            Object.assign(dst, oldBuf[y][x]);
          }
        }
      }
      flushRows(frameBuf, botRowEls, botRowCache);
      bottomSweepTimer = setTimeout(tick, stepMs);
    };

    tick();
  }

  function showDialog(title, lines, onClose = null) {
    if (destroyed) return;
    dialogOpen = true;
    dialogOnClose = onClose;
    dialogArgs = { title, lines };

    const w = 66;
    const h = lines.length + 4;
    const x0 = Math.floor((DESK_COLS - w) / 2);
    const y0 = Math.floor((DESK_ROWS - h) / 2);
    const buf = makeBuf(DESK_COLS, DESK_ROWS);

    // Shadow
    for (let y = y0 + 1; y <= y0 + h; y++) {
      for (let x = x0 + 2; x < x0 + w + 2; x++) {
        if (y < DESK_ROWS && x < DESK_COLS) {
          buf[y][x].ch = " ";
          buf[y][x].fg = "dim";
          buf[y][x].bg = "shadow";
        }
      }
    }

    // Box
    putText(buf, DESK_COLS, DESK_ROWS, x0, y0, "╔" + "═".repeat(w - 2) + "╗", "orange", "bg");
    for (let y = y0 + 1; y < y0 + h - 1; y++) {
      putText(buf, DESK_COLS, DESK_ROWS, x0, y, "║", "orange", "bg");
      putText(buf, DESK_COLS, DESK_ROWS, x0 + 1, y, " ".repeat(w - 2), "fg", "bg");
      putText(buf, DESK_COLS, DESK_ROWS, x0 + w - 1, y, "║", "orange", "bg");
    }
    putText(buf, DESK_COLS, DESK_ROWS, x0, y0 + h - 1, "╚" + "═".repeat(w - 2) + "╝", "orange", "bg");
    if (title) {
      putText(buf, DESK_COLS, DESK_ROWS, x0 + 2, y0, " " + title + " ", "orange", "bg");
    }
    lines.forEach((segs, i) => {
      if (!segs || !segs.length) return;
      let cx = x0 + 3;
      for (const [text, fg] of segs) {
        cx = putText(buf, DESK_COLS, DESK_ROWS, cx, y0 + 2 + i, text, fg, "bg");
      }
    });
    const close = " press any key ";
    putText(buf, DESK_COLS, DESK_ROWS, x0 + w - close.length - 2, y0 + h - 1, close, "orange", "bg");

    dialogEl.innerHTML = "";
    for (let y = y0; y <= Math.min(DESK_ROWS - 1, y0 + h); y++) {
      const r = document.createElement("div");
      r.className = "row";
      r.style.position = "absolute";
      r.style.top = y * fs + "px";
      r.style.left = x0 * cw + "px";
      const sliceEnd = Math.min(DESK_COLS, x0 + w + 2);
      r.innerHTML = rowToHtml(buf[y].slice(x0, sliceEnd));
      dialogEl.appendChild(r);
    }
    dialogEl.hidden = false;
  }

  function hideDialog({ notify = false } = {}) {
    if (!dialogOpen) return;
    dialogOpen = false;
    dialogEl.hidden = true;
    dialogEl.innerHTML = "";
    dialogArgs = null;
    const cb = dialogOnClose;
    dialogOnClose = null;
    if (notify && cb) cb();
  }

  function setBootLines(lines) {
    if (destroyed) return;
    topEl.style.visibility = "hidden";
    midEl.style.visibility = "hidden";
    botEl.style.visibility = "hidden";
    bootEl.hidden = false;
    const buf = makeBuf(DESK_COLS, DESK_ROWS);
    lines.forEach((segs, i) => {
      if (segs && segs.length) putSegs(buf, DESK_COLS, DESK_ROWS, 2, 1 + i, segs);
    });
    flushRows(buf, bootRowEls, bootRowCache);
  }

  function clearBoot() {
    if (destroyed) return;
    bootEl.hidden = true;
    topEl.style.visibility = "";
    midEl.style.visibility = "";
    botEl.style.visibility = "";
  }

  function fit() {
    const desk = retro.fitDesk();
    const size = desk ? desk.fs : 20;
    const maxW = (desk ? desk.winW : window.innerWidth - 48) - 32;
    const measure = s => {
      root.style.setProperty("--fs", s + "px");
      const probe = document.createElement("span");
      probe.textContent = "M".repeat(20);
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
      stageEl.appendChild(probe);
      const w = probe.getBoundingClientRect().width / 20 || s / 2;
      probe.remove();
      return w;
    };
    fs = size;
    cw = measure(fs);
    while (fs > 10 && Math.floor(DESK_COLS * cw) > maxW) {
      fs -= 2;
      cw = measure(fs);
    }
    root.style.setProperty("--cw", cw + "px");
    const stageW = DESK_COLS * cw;
    const stageH = DESK_ROWS * fs;
    stageEl.style.width = stageW + "px";
    stageEl.style.height = stageH + "px";
    topEl.style.height = TOP_ROWS * fs + "px";
    midEl.style.height = MID_ROWS * fs + "px";
    botEl.style.height = BOT_ROWS * fs + "px";
    for (const slot of trackEl.children) {
      slot.style.height = MID_ROWS * fs + "px";
      slot.style.width = stageW + "px";
    }
    return { fs, cw, stageW, stageH };
  }

  function createSlot(className = "") {
    const slot = document.createElement("div");
    slot.className = "desk-slot" + (className ? " " + className : "");
    slot.style.height = MID_ROWS * fs + "px";
    slot.style.width = DESK_COLS * cw + "px";
    return slot;
  }

  function setSlot(slot) {
    cancelTransition();
    trackEl.innerHTML = "";
    trackEl.style.transform = "translateY(0px)";
    slot.style.height = MID_ROWS * fs + "px";
    slot.style.width = DESK_COLS * cw + "px";
    trackEl.appendChild(slot);
  }

  function cancelTransition() {
    if (transitionCancel) {
      const fn = transitionCancel;
      transitionCancel = null;
      fn();
    }
  }

  function transitionSlots({ outSlot, inSlot, overlapFirstRow = false, onComplete } = {}) {
    cancelTransition();
    const finish = () => {
      if (destroyed) return;
      inSlot.classList.remove("overlap-first-row");
      if (outSlot && outSlot.parentNode === trackEl) outSlot.remove();
      if (inSlot && inSlot.parentNode !== trackEl) trackEl.appendChild(inSlot);
      trackEl.style.transform = "translateY(0px)";
      transitionCancel = null;
      if (onComplete) onComplete();
    };

    if (!outSlot || reducedMotion()) {
      setSlot(inSlot);
      if (onComplete) onComplete();
      return () => {};
    }

    inSlot.style.height = MID_ROWS * fs + "px";
    inSlot.style.width = DESK_COLS * cw + "px";
    if (overlapFirstRow) {
      inSlot.classList.add("overlap-first-row");
    }
    trackEl.appendChild(inSlot);
    trackEl.style.transform = "translateY(0px)";

    const totalSteps = overlapFirstRow ? MID_ROWS - 1 : MID_ROWS;
    const stepMs = 18;
    let step = 0;
    let timer = 0;
    let done = false;

    const cancel = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      finish();
    };
    transitionCancel = cancel;

    const tick = () => {
      if (done || destroyed) return;
      step++;
      trackEl.style.transform = `translateY(${-step * fs}px)`;
      if (step >= totalSteps) {
        done = true;
        finish();
        return;
      }
      timer = setTimeout(tick, stepMs);
    };
    timer = setTimeout(tick, stepMs);
    return cancel;
  }

  function onResize(fn) {
    resizeListeners.add(fn);
    return () => resizeListeners.delete(fn);
  }

  function handleBotClick(e) {
    if (dialogOpen) {
      e.preventDefault();
      hideDialog({ notify: true });
      return;
    }
    const hit = e.target.closest("[data-act]");
    if (hit && bottomActionHandler) {
      e.preventDefault();
      bottomActionHandler(hit.dataset.act);
    }
  }

  function handleDialogClick(e) {
    if (!dialogOpen) return;
    e.preventDefault();
    hideDialog({ notify: true });
  }

  function handleWinResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (destroyed) return;
      const metrics = fit();
      drawTop();
      for (const fn of [...resizeListeners]) {
        try { fn(metrics); } catch (err) { console.error(err); }
      }
    }, 80);
  }

  botEl.addEventListener("click", handleBotClick);
  dialogEl.addEventListener("click", handleDialogClick);
  window.addEventListener("resize", handleWinResize);

  const unsubTheme = retro.onTheme(() => {
    if (!destroyed) drawTop();
  });

  const unsubFont = retro.onFontSize(() => {
    if (destroyed) return;
    const metrics = fit();
    drawTop();
    if (dialogOpen && dialogArgs) {
      showDialog(dialogArgs.title, dialogArgs.lines, dialogOnClose);
    }
    for (const fn of [...resizeListeners]) {
      try { fn(metrics); } catch (err) { console.error(err); }
    }
  });

  const clockInterval = setInterval(() => {
    if (!destroyed && bootEl.hidden) drawTop();
  }, 1000);

  fit();
  drawTop();

  if (document.fonts && document.fonts.load && !document.fonts.check(fs + "px font0")) {
    document.fonts.load(fs + "px font0").then(() => {
      if (destroyed) return;
      const metrics = fit();
      drawTop();
      for (const fn of [...resizeListeners]) {
        try { fn(metrics); } catch (err) { console.error(err); }
      }
    }, () => {});
  }

  return {
    get fs() { return fs; },
    get cw() { return cw; },
    stageEl,
    topEl,
    midEl,
    botEl,
    fit,
    drawTop,
    setBottom,
    showDialog,
    hideDialog,
    isDialogOpen: () => dialogOpen,
    setBootLines,
    clearBoot,
    createSlot,
    setSlot,
    transitionSlots,
    cancelTransition,
    onResize,
    destroy() {
      destroyed = true;
      stopBottomSweep();
      cancelTransition();
      clearTimeout(resizeTimer);
      clearInterval(clockInterval);
      unsubTheme();
      unsubFont();
      botEl.removeEventListener("click", handleBotClick);
      dialogEl.removeEventListener("click", handleDialogClick);
      window.removeEventListener("resize", handleWinResize);
      resizeListeners.clear();
    },
  };
}
