// About this lab: SPA topic module.
//-----------------------------------------------------
import { KOFI, THEME_NAMES } from "../js/core/retro.js";
import { getQuote } from "../js/core/quotes.js";
import { TerminalLog, ignoreAbort } from "../js/core/terminal.js";
import { mountTopicDesk } from "../js/core/topic-desk.js";

export const style = new URL("./style.css", import.meta.url).href;

const ABOUT_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Quote", "quote"],
  ["F4", "CRT", "crt"],
  ["F7", "Coffee", "coffee"],
  ["F10", "Home", "home"],
];

const ABOUT_TAGLINE = "math, code & magic · warm-up sessions | playground";

const ABOUT_HELP = [
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help        ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme       ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Quote       ", "cyan"], ["print another fortune", "fg"]],
  [["  F4  CRT         ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Coffee      ", "cyan"], ["buy me a coffee", "fg"]],
  [["  F10 Home        ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  quote  coffee   ", "cyan"], ["another quote / open ko-fi", "fg"]],
  [["  font [n|+|-]    ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]    ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
];

const story = `todo, maybe later...

If you're the kind of person who reads README files or cares about licenses, you’ll find them here:
`;

const lic = "https://github.com/y-labz/y-labz.github.io?tab=License-1-ov-file";

export function mount(ctx) {
  const { el, retro, signal, onCleanup, look, deskFrame } = ctx;
  const isTiled = look === "desk" && Boolean(deskFrame);

  if (isTiled) {
    el.innerHTML = `
      <div class="topic-desk-shell">
        <div class="topic-tiled about-tiled">
          <section class="tui-panel about-panel">
            <div class="tui-panel-head">
              <span class="title-box">about y-labz</span>
              <span class="hint-box">README</span>
            </div>
            <div id="log" class="tui-scroll"></div>
          </section>
        </div>
        <div class="topic-prompt-line" id="topic-prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <div class="about-box">
        <div id="log"></div>
        <footer><a href="#/">← y-labz</a></footer>
      </div>
    `;
  }

  const logEl = el.querySelector("#log");
  const term = new TerminalLog(logEl, { typeDelay: 25, cursorChar: "█", signal });

  if (!isTiled) {
    const ban = document.createElement("div");
    ban.id = "banner";
    ban.innerHTML = retro.bannerHtml();
    logEl.appendChild(ban);
  }

  if (isTiled) {
    mountTopicDesk(ctx, {
      slug: "about",
      tagline: ABOUT_TAGLINE,
      fkeys: ABOUT_FKEYS,
      help: ABOUT_HELP,
      promptEl: el.querySelector("#topic-prompt"),
      lsFiles: "README.md  LICENSE  ..",
      onAction(act, { flash }) {
        if (act === "quote") {
          term.simlog("\n" + getQuote());
          flash("fortune printed", "yellow");
        }
      },
      commands: {
        quote(_a, { flash }) {
          term.simlog("\n" + getQuote());
          flash("fortune printed", "yellow");
        },
      },
    });
  }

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
      bar.textContent = `[ guest@y-labz:~ hi ... ${spinner[index % spinner.length]} ]`;
      index++;
    };
    renderSpin();
    spinInterval = setInterval(() => {
      if (signal.aborted) { clearInterval(spinInterval); return; }
      renderSpin();
    }, 150);

    term.refreshCursor();
    await term.queueLog("\n");
    await term.queueLog(story);
    term.simloga("... license ...", lic);
  }

  run().catch(ignoreAbort);
}
