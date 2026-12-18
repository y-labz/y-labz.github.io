// Vertical Chinese Reader Demo: SPA topic module.
// Paginates Lu Xun's text into vertical-rl traditional columns sized to .paper.
//-----------------------------------------------------
import { ignoreAbort } from "../js/core/terminal.js";

export const style = new URL("./style.css", import.meta.url).href;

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
  const { el, signal, onCleanup } = ctx;

  el.innerHTML = `
    <div class="reader-wrap" lang="zh-Hant">
      <div class="paper" id="paper">
        <div class="page" id="page">讀取中…</div>
        <button class="nav-button left" id="btn-next" aria-label="下一頁 (Next page)"></button>
        <button class="nav-button right" id="btn-prev" aria-label="上一頁 (Previous page)"></button>
      </div>
      <div class="reader-bar">
        <button id="bar-prev" class="bar-btn">→ 上一頁</button>
        <span id="page-info">1 / 1</span>
        <button id="bar-next" class="bar-btn">下一頁 ←</button>
      </div>
      <footer><a href="#/">← y-labz</a></footer>
    </div>
  `;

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

  window.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft" || e.key === "PageDown" || e.key === " ") {
      e.preventDefault();
      nextPage();
    } else if (e.key === "ArrowRight" || e.key === "PageUp") {
      e.preventDefault();
      prevPage();
    }
  }, { signal });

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
