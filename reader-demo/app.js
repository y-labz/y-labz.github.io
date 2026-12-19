// Vertical Chinese Reader Demo: SPA topic module.
// Paginates Lu Xun's text into vertical-rl traditional columns sized to .paper.
//-----------------------------------------------------
import { ignoreAbort } from "../js/core/terminal.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";
import { THEME_NAMES } from "../js/core/retro.js";

export const style = new URL("./style.css", import.meta.url).href;

const READER_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Prev", "prev"],
  ["F4", "CRT", "crt"],
  ["F7", "Next", "next"],
  ["F10", "Home", "home"],
];

const READER_TAGLINE = "vertical-rl traditional Chinese reader · ← / → or click edges to turn pages";

const READER_HELP = [
  [["NAVIGATION", "green"]],
  [["  ← / PgDn / F7   ", "yellow"], ["next page (reads right to left)", "fg"]],
  [["  → / PgUp / F3   ", "yellow"], ["previous page", "fg"]],
  [["  click left/right", "yellow"], ["turn page on the paper edges", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Prev        ", "cyan"], ["previous page", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Next        ", "cyan"], ["next page", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  next  prev      ", "cyan"], ["turn pages", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

function buildColumns(text, charsPerColumn) {
  const cols = [];
  const paragraphs = text.replace(/\r/g, "").split("\n");
  for (const rawLine of paragraphs) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const titleText = line.slice(1).trim();
      if (!titleText) {
        cols.push({ text: "\u00a0", title: true });
      } else {
        for (let i = 0; i < titleText.length; i += charsPerColumn) {
          cols.push({ text: titleText.slice(i, i + charsPerColumn), title: true });
        }
      }
      continue;
    }
    for (let i = 0; i < line.length; i += charsPerColumn) {
      cols.push({ text: line.slice(i, i + charsPerColumn), title: false });
    }
  }
  return cols;
}

export function mount(ctx) {
  const { el, signal, onCleanup, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled reader-tiled">
          <section class="tui-panel reader-panel">
            <div class="tui-panel-head">
              <span class="title-box">vertical reader</span>
              <span class="hint-box" id="page-info">1 / 1</span>
            </div>
            <div class="paper" id="paper" lang="zh-Hant">
              <div class="page" id="page">讀取中…</div>
              <button class="nav-button left" id="btn-next" aria-label="Next page"></button>
              <button class="nav-button right" id="btn-prev" aria-label="Previous page"></button>
            </div>
            <div class="tui-actions reader-actions">
              <button id="bar-prev">→ prev</button>
              <button id="bar-next" class="push-right">next ←</button>
            </div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <div class="reader-wrap" lang="zh-Hant">
        <section class="panel reader-mob-panel">
          <h2 class="tui-heading">
            <span class="title-box">vertical reader</span>
            <span class="hint-box" id="page-info">1 / 1</span>
          </h2>
          <div class="paper" id="paper">
            <div class="page" id="page">讀取中…</div>
            <button class="nav-button left" id="btn-next" aria-label="下一頁 (Next page)"></button>
            <button class="nav-button right" id="btn-prev" aria-label="上一頁 (Previous page)"></button>
          </div>
          <div class="reader-bar">
            <button id="bar-prev" class="bar-btn">→ prev</button>
            <button id="bar-next" class="bar-btn">next ←</button>
          </div>
        </section>
        <footer><a href="#/">← y-labz</a></footer>
      </div>
    `;
  }

  const paperEl = el.querySelector("#paper");
  const pageEl = el.querySelector("#page");
  const infoEl = el.querySelector("#page-info");

  let rawText = "";
  let pages = [];
  let pageIndex = 0;

  function renderPage() {
    if (!pages.length) return;
    pageIndex = Math.max(0, Math.min(pages.length - 1, pageIndex));
    const slice = pages[pageIndex];
    pageEl.innerHTML = "";
    for (const col of slice) {
      const div = document.createElement("div");
      div.className = col.title ? "column title" : "column";
      div.textContent = col.text;
      pageEl.appendChild(div);
    }
    infoEl.textContent = `${pageIndex + 1} / ${pages.length}`;
  }

  function paginate() {
    if (!rawText) return;
    const cs = getComputedStyle(pageEl);
    const fs = parseFloat(cs.fontSize) || 26;
    const colH = Math.max(120, pageEl.clientHeight - 8);
    const colW = Math.max(120, pageEl.clientWidth - 8);
    const charsPerColumn = Math.max(8, Math.floor(colH / (fs * 1.18)));
    const columnsPerPage = Math.max(3, Math.floor(colW / (fs * 2.05)));

    const prevRatio = pages.length > 0 ? pageIndex / Math.max(1, pages.length) : 0;
    const cols = buildColumns(rawText, charsPerColumn);
    pages = [];
    for (let i = 0; i < cols.length; i += columnsPerPage) {
      pages.push(cols.slice(i, i + columnsPerPage));
    }
    pageIndex = Math.min(pages.length - 1, Math.round(prevRatio * pages.length));
    renderPage();
  }

  function nextPage() {
    if (pageIndex < pages.length - 1) {
      pageIndex++;
      renderPage();
    }
  }

  function prevPage() {
    if (pageIndex > 0) {
      pageIndex--;
      renderPage();
    }
  }

  el.querySelector("#btn-next").addEventListener("click", nextPage, { signal });
  el.querySelector("#bar-next").addEventListener("click", nextPage, { signal });
  el.querySelector("#btn-prev").addEventListener("click", prevPage, { signal });
  el.querySelector("#bar-prev").addEventListener("click", prevPage, { signal });

  if (isTiled) {
    mountTopicDesk(ctx, {
      slug: "reader-demo",
      tagline: READER_TAGLINE,
      fkeys: READER_FKEYS,
      help: READER_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "raw.txt  ..",
      extraKeys(e) {
        if (e.key === "ArrowLeft" || e.key === "PageDown" || e.key === " ") {
          e.preventDefault();
          nextPage();
          return true;
        }
        if (e.key === "ArrowRight" || e.key === "PageUp") {
          e.preventDefault();
          prevPage();
          return true;
        }
        return false;
      },
      onAction(act, { flash }) {
        if (act === "prev") { prevPage(); flash(`page ${pageIndex + 1} / ${pages.length}`, "cyan"); }
        else if (act === "next") { nextPage(); flash(`page ${pageIndex + 1} / ${pages.length}`, "cyan"); }
      },
      commands: {
        prev(_a, { flash }) { prevPage(); flash(`page ${pageIndex + 1} / ${pages.length}`, "cyan"); },
        next(_a, { flash }) { nextPage(); flash(`page ${pageIndex + 1} / ${pages.length}`, "cyan"); },
      },
    });
  } else {
    window.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        nextPage();
      } else if (e.key === "ArrowRight" || e.key === "PageUp") {
        e.preventDefault();
        prevPage();
      }
    }, { signal });
  }

  const ro = new ResizeObserver(paginate);
  ro.observe(paperEl);
  onCleanup(() => ro.disconnect());

  fetch(new URL("./raw.txt", import.meta.url), { signal })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    })
    .then(txt => {
      if (signal.aborted) return;
      rawText = txt;
      paginate();
    })
    .catch(err => {
      ignoreAbort(err);
      pageEl.textContent = "Failed to load text.";
    });
}
