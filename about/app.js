// About this lab: SPA topic module.
//-----------------------------------------------------
import { KOFI } from "../js/core/retro.js";
import { getQuote } from "../js/core/quotes.js";
import { TerminalLog, ignoreAbort } from "../js/core/terminal.js";

export const style = new URL("./style.css", import.meta.url).href;

const story = `Once upon a time, I enjoyed Brilliant’s daily challenges — crisp little puzzles that tickled my neurons and made morning coffee taste smarter. Then they axed that feature and slapped on a new logo that looked like it lost a fight with Clipart. Naturally, I rage-quit my subscription. Aesthetic crimes have consequences.

Left wandering the digital wilderness, I stumbled upon Project Euler and a few other mathy wonderlands where I could still get my daily dose of mental gymnastics — the kind that don’t require a PhD, a time machine, or selling my soul to understand. Just me, some clean code, and a few elegant problems that flirt with logic and dance with numbers.

This page? It’s a growing collection of selected warm-up sessions. Tiny projects. Quick dives. Beautiful brain candy that lives at the intersection of math and code — not too heavy, not too long, just enough to keep the gears turning and the circuits humming.

If you're the kind of person who reads README files or cares about licenses, you’ll find them here:
`;

const lic = "https://github.com/y-labz/y-labz.github.io?tab=License-1-ov-file";

export function mount(ctx) {
  const { el, retro, signal, onCleanup } = ctx;

  el.innerHTML = `
    <div class="about-box">
      <div id="log"></div>
      <footer><a href="#/">← y-labz</a></footer>
    </div>
  `;

  const logEl = el.querySelector("#log");
  const term = new TerminalLog(logEl, { typeDelay: 25, cursorChar: "█", signal });

  const ban = document.createElement("div");
  ban.id = "banner";
  ban.innerHTML = retro.bannerHtml();
  logEl.appendChild(ban);

  term.refreshCursor();
  const now = new Date().toLocaleString();
  term.simlog("\n[ " + now + " ]");

  let spinInterval = 0;
  onCleanup(() => clearInterval(spinInterval));

  async function run() {
    await term.queueLog(getQuote());
    await term.queueLog("\n");

    const bar = document.createElement("span");
    bar.id = "statusbar";
    const barWrap = document.createElement("div");
    barWrap.appendChild(bar);

    const cursor = logEl.querySelector(":scope > .term-cursor");
    if (cursor) logEl.insertBefore(barWrap, cursor);
    else logEl.appendChild(barWrap);

    const spinner = ["|", "/", "-", "\\"];
    let index = 0;
    const renderSpin = () => {
      bar.textContent = `[ 2visitor@y-labz:~ hi ... ${spinner[index % spinner.length]} ]`;
      index++;
    };
    renderSpin();
    spinInterval = setInterval(() => {
      if (signal.aborted) { clearInterval(spinInterval); return; }
      renderSpin();
    }, 150);

    term.refreshCursor();
    await term.queueLog("\n");
    await term.queueLog("💭 " + story);
    term.simloga("... license ...", lic);
    term.simloga("☕ enjoying the lab? buy me a coffee: ko-fi.com/ylabz", KOFI);
  }

  run().catch(ignoreAbort);
}
