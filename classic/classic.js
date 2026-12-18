// Classic Terminal Entry: uses shared ES modules without SPA chrome.
//-----------------------------------------------------
import { pages } from "../js/core/pages.js";
import { getQuote } from "../js/core/quotes.js";
import { BANNER, KOFI } from "../js/core/retro.js";
import { TerminalLog, sleep } from "../js/core/terminal.js";

const logEl = document.getElementById("log");
const term = new TerminalLog(logEl, { typeDelay: 25, cursorChar: "█" });

const bannerEl = document.createElement("div");
bannerEl.id = "banner";
bannerEl.style.whiteSpace = "pre";
bannerEl.textContent = BANNER.join("\n");
logEl.appendChild(bannerEl);

term.refreshCursor();
term.simlog("\n[ " + new Date().toLocaleString() + " ]");

const bar = document.createElement("span");
bar.id = "statusbar";
const barWrap = document.createElement("div");
barWrap.appendChild(bar);
const cursor = logEl.querySelector(":scope > .term-cursor");
if (cursor) logEl.insertBefore(barWrap, cursor);
else logEl.appendChild(barWrap);

const spinner = ["|", "/", "-", "\\"];
let spinIdx = 0;
const renderSpin = () => {
  bar.textContent = `[ 2visitor@y-labz:~ hi ... ${spinner[spinIdx++ % spinner.length]} ]`;
};
renderSpin();
setInterval(renderSpin, 150);

async function main() {
  term.refreshCursor();
  await term.queueLog(getQuote());
  await sleep(250);
  term.simlog("\nTopics:\n");
  for (const p of pages) {
    term.simloga(`  ${p.title.padEnd(28, " ")} ${p.desc}`, `../${p.path}/`, { newTab: false });
  }
  term.simlog("");
  term.simloga("← open full SPA shell", "../", { newTab: false });
  term.simloga("☕ enjoying the lab? buy me a coffee: ko-fi.com/ylabz", KOFI);
}

main();
